package main

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"regexp"
	"runtime"
	"strconv"
	"strings"
	"sync"
	"time"
)

const (
	depot          = "lagenceoueb/ebauchoir"
	installeurMax  = 100 << 20
	validiteReussi = 6 * time.Hour
	validiteEchec  = 10 * time.Minute
)

// Une version publiée sur le dépôt.
type publication struct {
	Version    string `json:"version"`
	Page       string `json:"page"`
	Installer  bool   `json:"installer"`
	adresse    string
	empreinte  string
	nomFichier string
}

type miseAJour struct {
	api         string
	fichiers    string
	client      *http.Client
	installable bool
	executer    func(string) error

	verrou  sync.Mutex
	lue     *publication
	jusque  time.Time
	enCours bool
}

var numeroVersion = regexp.MustCompile(`^v?(\d{1,4})\.(\d{1,4})\.(\d{1,4})$`)

func nouvelleMiseAJour() *miseAJour {
	return &miseAJour{
		api:         "https://api.github.com/repos/" + depot + "/releases/latest",
		fichiers:    "https://github.com/" + depot + "/releases/",
		client:      &http.Client{Timeout: 5 * time.Minute, CheckRedirect: suivreGitHub},
		installable: runtime.GOOS == "windows",
		executer:    lancerInstalleur,
	}
}

// GitHub range ses fichiers sur un autre de ses domaines : la redirection ne sort pas de chez lui, ni de HTTPS.
func suivreGitHub(q *http.Request, avant []*http.Request) error {
	hote := q.URL.Hostname()
	if len(avant) > 4 || q.URL.Scheme != "https" || (hote != "github.com" && hote != "api.github.com" && !strings.HasSuffix(hote, ".githubusercontent.com")) {
		return errors.New("GitHub renvoie vers une autre adresse")
	}
	return nil
}

// Dit si a est plus récente que b. Un numéro illisible, comme « essai », n’est jamais dépassé.
func plusRecente(a, b string) bool {
	na, nb := numeroVersion.FindStringSubmatch(a), numeroVersion.FindStringSubmatch(b)
	if na == nil || nb == nil {
		return false
	}
	for i := 1; i < 4; i++ {
		x, _ := strconv.Atoi(na[i])
		y, _ := strconv.Atoi(nb[i])
		if x != y {
			return x > y
		}
	}
	return false
}

func (m *miseAJour) demander(ctx context.Context, adresse string) (*http.Response, error) {
	q, err := http.NewRequestWithContext(ctx, "GET", adresse, nil)
	if err != nil {
		return nil, err
	}
	q.Header.Set("User-Agent", "Ebauchoir/"+version)
	r, err := m.client.Do(q)
	if err != nil {
		return nil, errors.New("GitHub ne répond pas")
	}
	return r, nil
}

// Donne la version publiée si elle est plus récente que celle-ci, sinon rien. La réponse sert six heures, sauf si la page redemande.
func (m *miseAJour) chercher(ctx context.Context, maintenant bool) (*publication, error) {
	m.verrou.Lock()
	defer m.verrou.Unlock()
	if numeroVersion.FindString(version) == "" || !maintenant && time.Now().Before(m.jusque) {
		return m.lue, nil
	}
	// Si GitHub ne répond pas, une version déjà connue reste proposée.
	m.jusque = time.Now().Add(validiteEchec)
	ctx, fin := context.WithTimeout(ctx, 10*time.Second)
	defer fin()
	r, err := m.demander(ctx, m.api)
	if err != nil {
		return nil, err
	}
	defer r.Body.Close()
	// Aucune version publiée.
	if r.StatusCode == http.StatusNotFound {
		m.lue = nil
		return nil, nil
	}
	contenu, err := io.ReadAll(io.LimitReader(r.Body, 2<<20))
	if err != nil || r.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("GitHub a répondu %d", r.StatusCode)
	}
	p, err := m.lire(contenu)
	if err != nil {
		return nil, err
	}
	m.lue, m.jusque = nil, time.Now().Add(validiteReussi)
	if plusRecente(p.Version, version) {
		m.lue = p
	}
	return m.lue, nil
}

func (m *miseAJour) lire(contenu []byte) (*publication, error) {
	var lu struct {
		Etiquette string `json:"tag_name"`
		Fichiers  []struct {
			Nom       string `json:"name"`
			Adresse   string `json:"browser_download_url"`
			Empreinte string `json:"digest"`
		} `json:"assets"`
	}
	if json.Unmarshal(contenu, &lu) != nil || numeroVersion.FindString(lu.Etiquette) == "" {
		return nil, errors.New("la réponse de GitHub est illisible")
	}
	numero := strings.TrimPrefix(lu.Etiquette, "v")
	p := &publication{Version: numero, Page: m.fichiers + "tag/" + lu.Etiquette, nomFichier: "Installer-Ebauchoir-" + numero + ".exe"}
	for _, f := range lu.Fichiers {
		somme, connue := strings.CutPrefix(f.Empreinte, "sha256:")
		if f.Nom == p.nomFichier && connue && len(somme) == 64 && f.Adresse == m.fichiers+"download/"+lu.Etiquette+"/"+p.nomFichier {
			p.adresse, p.empreinte = f.Adresse, strings.ToLower(somme)
			p.Installer = m.installable
		}
	}
	return p, nil
}

// Télécharge l’installateur, compare son empreinte à celle que GitHub publie, puis le lance. Il arrêtera ce programme.
func (m *miseAJour) installer(ctx context.Context) error {
	p, err := m.chercher(ctx, false)
	if err != nil {
		return err
	}
	if p == nil || !p.Installer {
		return errors.New("aucune mise à jour à installer")
	}
	m.verrou.Lock()
	if m.enCours {
		m.verrou.Unlock()
		return errors.New("la mise à jour est déjà en cours")
	}
	m.enCours = true
	m.verrou.Unlock()
	defer func() {
		m.verrou.Lock()
		m.enCours = false
		m.verrou.Unlock()
	}()

	r, err := m.demander(ctx, p.adresse)
	if err != nil {
		return err
	}
	defer r.Body.Close()
	if r.StatusCode != http.StatusOK {
		return fmt.Errorf("GitHub a répondu %d", r.StatusCode)
	}
	// Un dossier neuf, dont le nom ne se devine pas : aucun autre fichier ne s’y glisse avant le lancement.
	dossier, err := os.MkdirTemp("", "ebauchoir-")
	if err != nil {
		return err
	}
	chemin := filepath.Join(dossier, p.nomFichier)
	if err := telecharger(r.Body, chemin, p.empreinte); err != nil {
		os.Remove(chemin)
		os.Remove(dossier)
		return err
	}
	return m.executer(chemin)
}

func telecharger(source io.Reader, chemin, empreinte string) error {
	f, err := os.OpenFile(chemin, os.O_CREATE|os.O_EXCL|os.O_WRONLY, 0o700)
	if err != nil {
		return err
	}
	somme := sha256.New()
	taille, err := io.Copy(io.MultiWriter(f, somme), io.LimitReader(source, installeurMax+1))
	if fermeture := f.Close(); err == nil {
		err = fermeture
	}
	if err != nil {
		return errors.New("le téléchargement s’est interrompu")
	}
	if taille > installeurMax || hex.EncodeToString(somme.Sum(nil)) != empreinte {
		return errors.New("le fichier reçu n’est pas celui qui a été publié")
	}
	return nil
}

func (m *miseAJour) servir(w http.ResponseWriter, q *http.Request) {
	switch q.Method + " " + q.URL.Path {
	case "GET /api/mise-a-jour":
		p, err := m.chercher(q.Context(), q.URL.Query().Has("maintenant"))
		if err != nil {
			refuser(w, http.StatusBadGateway, err.Error())
			return
		}
		repondre(w, map[string]any{"nouvelle": p})
	case "POST /api/mise-a-jour":
		if err := m.installer(q.Context()); err != nil {
			refuser(w, http.StatusBadGateway, err.Error())
			return
		}
		repondre(w, struct{}{})
	default:
		refuser(w, http.StatusNotFound, "Demande inconnue.")
	}
}
