package main

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"os"
	"os/exec"
	"path"
	"path/filepath"
	"regexp"
	"slices"
	"strings"
	"sync"
	"time"
)

// Assez pour se connecter à l’hébergeur dans la fenêtre qu’ouvre Git.
const attenteGit = 4 * time.Minute

// Une seule opération Git à la fois.
var verrouGit sync.Mutex

// Le tableau blanc et son suivi vont ensemble : Git ne mélange pas deux versions de ces fichiers.
const sansFusion = "*.canvas -merge\n*.json -merge\n*.base -merge\n"

const exclusions = "\n.ecriture-*.tmp\n.DS_Store\nThumbs.db\ndesktop.ini\n"

type depotGit struct {
	racine string
	// Le dossier ouvert, ou le dépôt s’il est plus bas : rien n’est envoyé en dehors.
	portee string
}

type gardee struct {
	Fichier string `json:"fichier"`
	Copie   string `json:"copie"`
}

type bilan struct {
	Recus   int      `json:"recus"`
	Envoyes int      `json:"envoyes"`
	Gardees []gardee `json:"gardees"`
}

// Une erreur que l’auteur peut comprendre et corriger.
type erreurGit struct{ message string }

func (e erreurGit) Error() string { return e.message }

func (s *service) git(w http.ResponseWriter, q *http.Request) {
	s.verrou.Lock()
	ouvert, connue := s.racines[q.Header.Get("X-Dossier")]
	s.verrou.Unlock()
	if !connue {
		refuser(w, http.StatusConflict, "Le lanceur a redémarré et ne connaît plus ce dossier. Revenez à l’accueil et choisissez-le de nouveau.")
		return
	}
	complet, ok := resoudre(ouvert, q.URL.Query().Get("chemin"))
	if !ok {
		refuser(w, http.StatusForbidden, "Ce chemin est refusé.")
		return
	}
	_, absent := exec.LookPath("git")
	d := chercherDepot(ouvert, complet)
	switch q.Method + " " + q.URL.Path {
	case "GET /api/git":
		adresse := ""
		if absent == nil && d != nil {
			adresse = d.adresse(q.Context())
		}
		repondre(w, map[string]any{"installe": absent == nil, "depot": d != nil, "adresse": adresse})
	case "POST /api/git/relier":
		var c struct{ Adresse string }
		if err := json.NewDecoder(http.MaxBytesReader(w, q.Body, 1<<14)).Decode(&c); err != nil {
			refuser(w, http.StatusBadRequest, "Demande illisible.")
			return
		}
		repondreGit(w, func(ctx context.Context) (*bilan, error) {
			return relier(ctx, ouvert, complet, d, strings.TrimSpace(c.Adresse))
		})
	case "POST /api/git/synchroniser":
		if d == nil {
			refuser(w, http.StatusNotFound, "Ce dossier n’est pas relié à un dépôt.")
			return
		}
		repondreGit(w, d.synchroniser)
	default:
		refuser(w, http.StatusNotFound, "Demande inconnue.")
	}
}

func repondreGit(w http.ResponseWriter, action func(context.Context) (*bilan, error)) {
	verrouGit.Lock()
	defer verrouGit.Unlock()
	// Fermer la page n’interrompt pas une fusion.
	ctx, fin := context.WithTimeout(context.Background(), attenteGit)
	defer fin()
	b, err := action(ctx)
	if err == nil {
		repondre(w, b)
		return
	}
	if ctx.Err() != nil {
		err = erreurGit{"Le dépôt n’a pas répondu à temps. Vérifiez votre connexion, puis recommencez."}
	}
	refuser(w, http.StatusBadGateway, err.Error())
}

// Cherche le dépôt du dossier, sans sortir du dossier ouvert ni du coffre : un dépôt placé plus haut sert à autre chose.
func chercherDepot(ouvert, complet string) *depotGit {
	limite := ouvert
	if coffre := racineCoffre(ouvert); coffre != "" {
		limite = coffre
	}
	for ici := complet; ; ici = filepath.Dir(ici) {
		if _, err := os.Stat(filepath.Join(ici, ".git")); err == nil {
			portee := ouvert
			if dansDossier(ici, ouvert) {
				portee = ici
			}
			return &depotGit{ici, portee}
		}
		if ici == limite || filepath.Dir(ici) == ici {
			return nil
		}
	}
}

func dansDossier(chemin, dossier string) bool {
	r, err := filepath.Rel(dossier, chemin)
	return err == nil && r != ".." && !strings.HasPrefix(r, ".."+string(filepath.Separator))
}

// Lance Git dans un dossier. Rend ce qu’il écrit, sans les messages.
func lancerGit(ctx context.Context, dossier string, args ...string) ([]byte, error) {
	c := exec.CommandContext(ctx, "git", append([]string{"-c", "core.longpaths=true", "-c", "commit.gpgsign=false", "-c", "core.quotepath=false"}, args...)...)
	c.Dir = dossier
	c.Env = append(os.Environ(), "LC_ALL=C", "GIT_TERMINAL_PROMPT=0", "GIT_MERGE_AUTOEDIT=no", "GIT_EDITOR=true", "GIT_ALLOW_PROTOCOL=https:http:ssh:file")
	c.WaitDelay = 5 * time.Second
	sansFenetre(c)
	var sortie, messages bytes.Buffer
	c.Stdout, c.Stderr = &sortie, &messages
	if err := c.Run(); err != nil {
		return sortie.Bytes(), traduireGit(messages.String()+"\n"+sortie.String(), err)
	}
	return sortie.Bytes(), nil
}

func (d *depotGit) git(ctx context.Context, args ...string) (string, error) {
	t, err := lancerGit(ctx, d.racine, args...)
	return strings.TrimSpace(string(t)), err
}

func traduireGit(messages string, err error) error {
	for _, cas := range []struct{ motif, message string }{
		{`(?i)could not resolve host|could not connect|connection (refused|timed out|reset)|network is unreachable|no route to host`, "Le dépôt ne répond pas. Vérifiez votre connexion Internet, puis recommencez."},
		{`(?i)authentication failed|could not read (username|password)|permission denied|access denied|error: 40[13]|host key verification failed|terminal prompts disabled`, "L’hébergeur refuse l’accès. Connectez d’abord Git à votre compte sur cet ordinateur, puis recommencez."},
		{`(?i)repository .*not found|does not appear to be a git repository|does not exist|error: 404`, "Le dépôt est introuvable. Vérifiez son adresse et votre droit d’y accéder."},
		{`(?i)dubious ownership`, "Git refuse ce dossier, car il appartient à un autre utilisateur de l’ordinateur."},
		{`(?i)index\.lock|another git process`, "Git travaille déjà dans ce dossier. Attendez un instant, puis recommencez."},
		{`(?i)would be overwritten by merge`, "Des fichiers du dépôt, hors de vos textes, ont des changements à enregistrer. Enregistrez-les avec Git, puis recommencez."},
		{`(?i)\[rejected\]|\[remote rejected\]|failed to push`, "Le dépôt a refusé l’envoi. Un autre ordinateur vient peut-être d’envoyer ses textes : recommencez."},
	} {
		if regexp.MustCompile(cas.motif).MatchString(messages) {
			return erreurGit{cas.message}
		}
	}
	lignes := strings.Split(strings.TrimSpace(messages), "\n")
	dernier := strings.TrimSpace(lignes[len(lignes)-1])
	if dernier == "" {
		dernier = err.Error()
	}
	return erreurGit{"Git n’a pas terminé : " + dernier}
}

func (d *depotGit) adresse(ctx context.Context) string {
	a, _ := d.git(ctx, "config", "--get", "remote."+d.distant(ctx)+".url")
	// Un mot de passe écrit dans l’adresse ne s’affiche pas.
	return regexp.MustCompile(`://[^/@]*@`).ReplaceAllString(a, "://")
}

// Rend le nom du dépôt distant : celui de la branche, sinon « origin », sinon le premier.
func (d *depotGit) distant(ctx context.Context) string {
	branche, _ := d.git(ctx, "symbolic-ref", "--short", "-q", "HEAD")
	if nom, err := d.git(ctx, "config", "--get", "branch."+branche+".remote"); err == nil && nom != "" && nom != "." {
		return nom
	}
	liste, _ := d.git(ctx, "remote")
	noms := strings.Fields(liste)
	if len(noms) > 0 && !slices.Contains(noms, "origin") {
		return noms[0]
	}
	return "origin"
}

var adresseGit = regexp.MustCompile(`^(https?://|ssh://)[^\s/]+/\S+$|^[\w.-]+@[\w.-]+:\S+$`)

// Relie un dossier au dépôt choisi par l’auteur, vide ou déjà rempli depuis un autre ordinateur.
func relier(ctx context.Context, ouvert, complet string, d *depotGit, adresse string) (*bilan, error) {
	if d != nil {
		return nil, erreurGit{"Ce dossier est déjà relié à un dépôt."}
	}
	if !adresseGit.MatchString(adresse) && !(filepath.IsAbs(adresse) && estDossier(adresse)) {
		return nil, erreurGit{"Cette adresse ne convient pas. Copiez celle que donne votre hébergeur. Elle commence par https:// ou git@."}
	}
	if regexp.MustCompile(`://[^/@]*:[^/@]*@`).MatchString(adresse) {
		return nil, erreurGit{"Cette adresse contient un mot de passe. Retirez-le : Git vous le demandera."}
	}
	if err := os.MkdirAll(complet, 0o755); err != nil {
		return nil, err
	}
	// Le dépôt répond-il ? Rien n’est encore écrit s’il refuse.
	t, err := lancerGit(ctx, complet, "ls-remote", "--symref", "--", adresse, "HEAD")
	if err != nil {
		return nil, err
	}
	branche := "main"
	if m := regexp.MustCompile(`ref: refs/heads/(\S+)\s+HEAD`).FindSubmatch(t); m != nil {
		branche = string(m[1])
	}
	d = &depotGit{complet, complet}
	b, err := func() (*bilan, error) {
		for _, args := range [][]string{
			{"init", "-q"},
			{"symbolic-ref", "HEAD", "refs/heads/" + branche},
			// Les fichiers restent identiques à l’octet près sur tous les systèmes.
			{"config", "core.autocrlf", "false"},
			{"config", "core.longpaths", "true"},
			{"remote", "add", "origin", adresse},
			{"config", "branch." + branche + ".remote", "origin"},
			{"config", "branch." + branche + ".merge", "refs/heads/" + branche},
		} {
			if _, err := d.git(ctx, args...); err != nil {
				return nil, err
			}
		}
		f, err := os.OpenFile(filepath.Join(complet, ".git", "info", "exclude"), os.O_APPEND|os.O_CREATE|os.O_WRONLY, 0o644)
		if err == nil {
			_, err = f.WriteString(exclusions)
			f.Close()
		}
		if err != nil {
			return nil, err
		}
		return d.synchroniser(ctx)
	}()
	if err != nil {
		// Le dossier redevient ce qu’il était : l’auteur peut corriger l’adresse. Ce « .git » vient d’être créé ici.
		_ = os.RemoveAll(filepath.Join(complet, ".git"))
	}
	return b, err
}

// Enregistre les changements d’ici, prend ceux des autres ordinateurs, puis envoie le tout.
func (d *depotGit) synchroniser(ctx context.Context) (*bilan, error) {
	b := &bilan{Gardees: []gardee{}}
	branche, err := d.git(ctx, "symbolic-ref", "--short", "-q", "HEAD")
	if err != nil {
		return nil, erreurGit{"Ce dépôt n’est sur aucune branche. Choisissez-en une avec Git, puis recommencez."}
	}
	dossierGit, err := d.git(ctx, "rev-parse", "--absolute-git-dir")
	if err != nil {
		return nil, err
	}
	for _, signe := range []string{"MERGE_HEAD", "rebase-merge", "rebase-apply", "CHERRY_PICK_HEAD"} {
		if _, err := os.Stat(filepath.Join(dossierGit, signe)); err == nil {
			return nil, erreurGit{"Une opération Git attend déjà dans ce dépôt. Terminez-la avec Git, puis recommencez."}
		}
	}
	distant := d.distant(ctx)
	if _, err := d.git(ctx, "config", "--get", "remote."+distant+".url"); err != nil {
		return nil, erreurGit{"Ce dossier est un dépôt Git, mais il n’a pas d’adresse où envoyer vos textes. Ajoutez-la avec Git."}
	}
	cible, err := d.git(ctx, "config", "--get", "branch."+branche+".merge")
	if err != nil || cible == "" {
		cible = "refs/heads/" + branche
	}

	if err := d.enregistrer(ctx); err != nil {
		return nil, err
	}
	autre, err := d.git(ctx, "ls-remote", distant, cible)
	if err != nil {
		return nil, err
	}
	avant, _ := d.git(ctx, "rev-parse", "-q", "--verify", "HEAD")
	envoi := []string{"rev-list", "--count", "HEAD"}
	if autre != "" {
		if _, err := d.git(ctx, "fetch", "-q", distant, cible); err != nil {
			return nil, err
		}
		autre, err = d.git(ctx, "rev-parse", "FETCH_HEAD")
		if err != nil {
			return nil, err
		}
		// Ce que l’autre côté n’a pas encore, avant la fusion.
		if avant != "" {
			b.Envoyes = d.compter(ctx, "diff", "--name-only", "-z", "--no-renames", autre+"..."+avant)
			if _, err := d.git(ctx, "merge-base", avant, autre); err != nil {
				b.Envoyes = d.compter(ctx, "ls-tree", "-r", "--name-only", "-z", avant)
			}
		}
		if b.Gardees, err = d.fusionner(ctx, avant, autre); err != nil {
			return nil, err
		}
		if avant != "" {
			b.Recus = d.compter(ctx, "diff", "--name-only", "-z", "--no-renames", avant, "HEAD")
		} else {
			b.Recus = d.compter(ctx, "ls-tree", "-r", "--name-only", "-z", "HEAD")
		}
		envoi = append(envoi, "^"+autre)
	} else if avant == "" {
		// Un dépôt vide et un dossier vide : rien à faire.
		return b, nil
	} else {
		b.Envoyes = d.compter(ctx, "ls-tree", "-r", "--name-only", "-z", avant)
	}
	reste, err := d.git(ctx, envoi...)
	if err != nil {
		return nil, err
	}
	if reste != "0" {
		if _, err := d.git(ctx, "push", "-q", distant, "HEAD:"+cible); err != nil {
			return nil, err
		}
	}
	return b, nil
}

func (d *depotGit) compter(ctx context.Context, args ...string) int {
	t, _ := lancerGit(ctx, d.racine, args...)
	return bytes.Count(t, []byte{0})
}

// Sans nom réglé dans Git, l’outil signe à la place de l’auteur : Git refuserait sinon d’enregistrer.
func (d *depotGit) signature(ctx context.Context) []string {
	if t, err := d.git(ctx, "config", "--get", "user.email"); err == nil && t != "" {
		return nil
	}
	return []string{"-c", "user.name=Ébauchoir", "-c", "user.email=ebauchoir@localhost"}
}

func (d *depotGit) enregistrer(ctx context.Context) error {
	if _, err := lancerGit(ctx, d.portee, "add", "-A", "--", "."); err != nil {
		return err
	}
	if t, err := lancerGit(ctx, d.portee, "diff", "--cached", "--name-only", "--", "."); err != nil || len(t) == 0 {
		return err
	}
	message := "Textes du " + time.Now().Format("2006-01-02, 15 h 04")
	_, err := lancerGit(ctx, d.portee, append(d.signature(ctx), "commit", "-q", "-m", message, "--", ".")...)
	return err
}

// Réunit les deux côtés. Si un même passage a changé des deux côtés, la version d’ici reste en place et l’autre va dans « Versions ».
func (d *depotGit) fusionner(ctx context.Context, avant, autre string) ([]gardee, error) {
	gardees := []gardee{}
	attributs, err := os.CreateTemp("", "ebauchoir-*")
	if err != nil {
		return gardees, err
	}
	defer os.Remove(attributs.Name())
	_, err = attributs.WriteString(sansFusion)
	if e := attributs.Close(); err == nil {
		err = e
	}
	if err != nil {
		return gardees, err
	}
	args := append(d.signature(ctx), "-c", "core.attributesFile="+attributs.Name(), "merge", "-q", "--no-commit", "--no-stat", "-X", "no-renames")
	if avant != "" {
		args = append(args, "--allow-unrelated-histories")
	}
	_, erreur := d.git(ctx, append(args, autre)...)
	if _, err := d.git(ctx, "rev-parse", "-q", "--verify", "MERGE_HEAD"); err != nil {
		// Rien à réunir, ou une fusion refusée avant de commencer.
		return gardees, erreur
	}
	gardees, err = d.trancher(ctx, autre)
	if err == nil {
		_, err = d.git(ctx, append(d.signature(ctx), "commit", "-q", "--no-edit")...)
	}
	if err != nil {
		annuler, fin := context.WithTimeout(context.Background(), 30*time.Second)
		defer fin()
		_, _ = d.git(annuler, "merge", "--abort")
		return []gardee{}, err
	}
	return gardees, nil
}

func (d *depotGit) trancher(ctx context.Context, autre string) ([]gardee, error) {
	gardees := []gardee{}
	t, err := lancerGit(ctx, d.racine, "ls-files", "-u", "-z")
	if err != nil {
		return gardees, err
	}
	// Pour chaque fichier en désaccord, les côtés qui le possèdent : 2 ici, 3 en face.
	cotes := map[string]map[string]bool{}
	ordre := []string{}
	for _, ligne := range strings.Split(string(t), "\x00") {
		infos, fichier, ok := strings.Cut(ligne, "\t")
		champs := strings.Fields(infos)
		if !ok || len(champs) != 3 {
			continue
		}
		if cotes[fichier] == nil {
			cotes[fichier] = map[string]bool{}
			ordre = append(ordre, fichier)
		}
		cotes[fichier][champs[2]] = true
	}
	// Un tableau blanc gardé ici garde aussi son suivi d’ici, et l’inverse.
	for _, fichier := range slices.Clone(ordre) {
		if !duTableau(fichier) {
			continue
		}
		t, err := lancerGit(ctx, d.racine, "diff", "--name-only", "-z", "--no-renames", "HEAD", autre)
		if err != nil {
			return gardees, err
		}
		for _, voisin := range strings.Split(string(t), "\x00") {
			if voisin == "" || cotes[voisin] != nil || !duTableau(voisin) || path.Dir(voisin) != path.Dir(fichier) || !d.existe(ctx, "HEAD", voisin) {
				continue
			}
			cotes[voisin] = map[string]bool{"2": true, "3": d.existe(ctx, autre, voisin)}
			ordre = append(ordre, voisin)
		}
	}
	for _, fichier := range ordre {
		switch {
		case cotes[fichier]["2"]:
			if cotes[fichier]["3"] {
				copie, err := d.garder(ctx, autre, fichier)
				if err != nil {
					return gardees, err
				}
				if copie != "" {
					gardees = append(gardees, gardee{path.Base(fichier), copie})
				}
			}
			_, err = d.git(ctx, "checkout", "-q", "HEAD", "--", litteral(fichier))
		case cotes[fichier]["3"]:
			// Effacé ici, modifié là-bas : le texte revient.
			_, err = d.git(ctx, "checkout", "-q", autre, "--", litteral(fichier))
		default:
			_, err = d.git(ctx, "rm", "-q", "--cached", "--ignore-unmatch", "--", litteral(fichier))
		}
		if err != nil {
			return gardees, err
		}
	}
	return gardees, nil
}

// Un nom de fichier peut contenir des signes que Git lirait comme un motif.
func litteral(fichier string) string { return ":(literal)" + fichier }

func duTableau(fichier string) bool {
	nom := path.Base(fichier)
	return strings.HasSuffix(nom, ".canvas") || strings.HasPrefix(nom, "Suivi du ") && strings.HasSuffix(nom, ".json")
}

func (d *depotGit) existe(ctx context.Context, version, fichier string) bool {
	_, err := d.git(ctx, "cat-file", "-e", version+":"+fichier)
	return err == nil
}

// Copie dans « Versions » la version de l’autre ordinateur. Rend son nom, ou rien si le fichier n’est pas de l’auteur.
func (d *depotGit) garder(ctx context.Context, autre, fichier string) (string, error) {
	nom := path.Base(fichier)
	if strings.HasPrefix(fichier, ".") || strings.Contains(fichier, "/.") || strings.HasPrefix(nom, "Suivi du ") && strings.HasSuffix(nom, ".json") {
		return "", nil
	}
	contenu, err := lancerGit(ctx, d.racine, "cat-file", "blob", autre+":"+fichier)
	if err != nil {
		return "", err
	}
	texte := path.Dir(fichier)
	for ici := texte; ici != "."; ici = path.Dir(ici) {
		if estTexte(filepath.Join(d.racine, filepath.FromSlash(ici))) {
			texte = ici
			break
		}
	}
	if estTexte(d.racine) {
		texte = "."
	}
	relatif := strings.TrimPrefix(fichier, texte+"/")
	extension := path.Ext(relatif)
	base := strings.ReplaceAll(strings.TrimSuffix(relatif, extension), "/", ", ")
	// En .txt, comme les autres copies : les tableaux d’Obsidian les ignorent.
	if slices.Contains([]string{".md", ".canvas", ".base", ".json"}, extension) {
		extension = ".txt"
	}
	dossier := filepath.Join(d.racine, filepath.FromSlash(texte), "Versions")
	if err := os.MkdirAll(dossier, 0o755); err != nil {
		return "", err
	}
	base += time.Now().Format(", 2006-01-02 15h04") + ", version de l’autre ordinateur"
	copie := base + extension
	for n := 2; ; n++ {
		if _, err := os.Lstat(filepath.Join(dossier, copie)); errors.Is(err, os.ErrNotExist) {
			break
		}
		copie = fmt.Sprintf("%s (%d)%s", base, n, extension)
	}
	if err := ecrire(filepath.Join(dossier, copie), contenu); err != nil {
		return "", err
	}
	_, err = d.git(ctx, "add", "-f", "--", litteral(path.Join(texte, "Versions", copie)))
	return copie, err
}
