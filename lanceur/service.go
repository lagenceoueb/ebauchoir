package main

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"io"
	"io/fs"
	"net/http"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"sync"
)

const tailleMax = 200 << 20

type service struct {
	hote     string
	reglages *reglages
	arreter  func()
	maj      *miseAJour

	verrou sync.Mutex
	// Les dossiers ouverts, chacun sous un identifiant. La page dit à chaque demande lequel elle vise.
	racines map[string]string
	atelier string
	dernier string
	maison  string
}

type description struct {
	ID      string  `json:"id"`
	Nom     string  `json:"nom"`
	Coffre  *string `json:"coffre"`
	Atelier bool    `json:"atelier"`
	Maison  bool    `json:"maison"`
	Complet string  `json:"complet"`
}

func nouveauService(hote string, r *reglages) *service {
	return &service{hote: hote, reglages: r, racines: map[string]string{}, arreter: func() {}, maj: nouvelleMiseAJour()}
}

func (s *service) ajouter(chemin string) string {
	if absolu, err := filepath.Abs(chemin); err == nil {
		chemin = absolu
	}
	somme := sha256.Sum256([]byte(chemin))
	id := hex.EncodeToString(somme[:])
	s.racines[id] = chemin
	return id
}

func (s *service) decrire(id string) *description {
	chemin, connu := s.racines[id]
	if !connu || !estDossier(chemin) {
		return nil
	}
	return &description{ID: id, Nom: filepath.Base(chemin), Coffre: cheminCoffre(chemin), Atelier: id == s.atelier, Maison: chemin == dossierMaison(), Complet: chemin}
}

func (s *service) ServeHTTP(w http.ResponseWriter, q *http.Request) {
	h := w.Header()
	h.Set("X-Content-Type-Options", "nosniff")
	h.Set("X-Frame-Options", "DENY")
	h.Set("Cross-Origin-Resource-Policy", "same-origin")
	h.Set("Cache-Control", "no-store")
	h.Set("Referrer-Policy", "no-referrer")

	if q.Host != s.hote {
		refuser(w, http.StatusForbidden, "Adresse refusée.")
		return
	}
	geste := q.Method + " " + q.URL.Path
	if geste == "GET /" {
		h.Set("Content-Type", "text/html; charset=utf-8")
		w.Write(page)
		return
	}
	// Un autre site ne peut ni envoyer cet en-tête, ni passer pour cette page.
	origine := q.Header.Get("Origin")
	if q.Header.Get("X-Relais") != "1" || (origine != "" && origine != "http://"+s.hote) {
		refuser(w, http.StatusForbidden, "Demande refusée.")
		return
	}

	// Une longue recherche ne doit pas retenir un enregistrement : elle se fait hors du verrou.
	if strings.HasPrefix(q.URL.Path, "/api/documentation/") {
		s.documentation(w, q)
		return
	}

	if strings.HasPrefix(q.URL.Path, "/api/recherche/") {
		rechercher(w, q)
		return
	}

	// Un échange avec le dépôt non plus.
	if q.URL.Path == "/api/git" || strings.HasPrefix(q.URL.Path, "/api/git/") {
		s.git(w, q)
		return
	}

	// Un téléchargement non plus.
	if q.URL.Path == "/api/mise-a-jour" {
		s.maj.servir(w, q)
		return
	}

	s.verrou.Lock()
	defer s.verrou.Unlock()
	chemin := q.URL.Query().Get("chemin")
	switch geste {
	case "GET /api/etat":
		repondre(w, map[string]any{"version": version, "atelier": s.decrire(s.atelier), "dernier": s.decrire(s.dernier), "maison": s.decrire(s.maison), "sousDossier": s.reglages.SousDossier})
	case "POST /api/arreter":
		repondre(w, struct{}{})
		s.arreter()
	case "GET /api/emplacements":
		s.emplacements(w)
	case "GET /api/coffre":
		s.dossiersCoffre(w, chemin)
	case "POST /api/emplacement":
		s.choisirEmplacement(w, q)
	case "GET /api/parcourir":
		s.parcourir(w, chemin)
	case "POST /api/choisir":
		complet, ok := dossierChoisi(chemin)
		if !ok || filepath.Dir(complet) == complet {
			refuser(w, http.StatusNotFound, "Dossier introuvable.")
			return
		}
		s.dernier = s.ajouter(complet)
		s.reglages.Dernier = complet
		// Sans cette note, seul le bouton « Rouvrir » manquera la fois suivante.
		_ = s.reglages.garder()
		repondre(w, map[string]any{"dossier": s.decrire(s.dernier)})
	default:
		s.fichiers(w, q, geste, chemin)
	}
}

func (s *service) fichiers(w http.ResponseWriter, q *http.Request, geste, chemin string) {
	racine, connue := s.racines[q.Header.Get("X-Dossier")]
	if !connue {
		refuser(w, http.StatusConflict, "Le lanceur a redémarré et ne connaît plus ce dossier. Choisissez-le de nouveau dans un autre onglet, puis revenez ici.")
		return
	}
	complet, ok := resoudre(racine, chemin)
	if !ok {
		refuser(w, http.StatusForbidden, "Ce chemin est refusé.")
		return
	}
	switch geste {
	case "GET /api/liste":
		elements, err := os.ReadDir(complet)
		if errors.Is(err, fs.ErrNotExist) {
			// La page cherche souvent un dossier facultatif : son absence n’est pas une erreur.
			repondre(w, map[string]any{"elements": nil})
			return
		}
		if err != nil {
			echouer(w, err)
			return
		}
		type element struct {
			Nom     string `json:"nom"`
			Dossier bool   `json:"dossier"`
		}
		liste := []element{}
		for _, e := range elements {
			if !estLien(filepath.Join(complet, e.Name())) {
				liste = append(liste, element{e.Name(), e.IsDir()})
			}
		}
		repondre(w, map[string]any{"elements": liste})
	case "POST /api/dossier":
		if err := os.MkdirAll(complet, 0o755); err != nil {
			echouer(w, err)
			return
		}
		repondre(w, struct{}{})
	case "GET /api/fichier":
		contenu, err := os.ReadFile(complet)
		if err != nil {
			echouer(w, err)
			return
		}
		w.Header().Set("Content-Type", "application/octet-stream")
		w.Write(contenu)
	case "PUT /api/fichier":
		if chemin == "" || !estDossier(filepath.Dir(complet)) {
			refuser(w, http.StatusNotFound, "Dossier introuvable.")
			return
		}
		// Un envoi coupé donne une erreur ici : l’ancien fichier reste entier.
		contenu, err := io.ReadAll(http.MaxBytesReader(w, q.Body, tailleMax))
		if err == nil {
			err = ecrire(complet, contenu)
		}
		if err != nil {
			echouer(w, err)
			return
		}
		repondre(w, struct{}{})
	default:
		refuser(w, http.StatusNotFound, "Demande inconnue.")
	}
}

func (s *service) parcourir(w http.ResponseWriter, chemin string) {
	if chemin == "" {
		for _, id := range []string{s.dernier, s.atelier, s.maison} {
			if racine, ok := s.racines[id]; ok && estDossier(racine) {
				chemin = racine
				break
			}
		}
	}
	if chemin == "" {
		if perso, err := os.UserHomeDir(); err == nil {
			chemin = perso
			if documents := filepath.Join(perso, "Documents"); estDossier(documents) {
				chemin = documents
			}
		}
	}
	complet, ok := dossierChoisi(chemin)
	if !ok {
		refuser(w, http.StatusNotFound, "Dossier introuvable.")
		return
	}
	elements, err := os.ReadDir(complet)
	if err != nil {
		echouer(w, err)
		return
	}
	type dossier struct {
		Nom    string `json:"nom"`
		Chemin string `json:"chemin"`
		Texte  bool   `json:"texte"`
	}
	dossiers := []dossier{}
	for _, e := range elements {
		ici := filepath.Join(complet, e.Name())
		if e.IsDir() && !strings.HasPrefix(e.Name(), ".") && !estCache(ici) && !estLien(ici) {
			dossiers = append(dossiers, dossier{e.Name(), ici, estTexte(ici)})
		}
	}
	raccourcis := []dossier{}
	if racine, ok := s.racines[s.maison]; ok {
		raccourcis = append(raccourcis, dossier{Nom: filepath.Base(racine), Chemin: racine})
	}
	if racine, ok := s.racines[s.atelier]; ok {
		raccourcis = append(raccourcis, dossier{Nom: filepath.Base(racine), Chemin: racine})
	}
	if perso, err := os.UserHomeDir(); err == nil {
		raccourcis = append(raccourcis, dossier{Nom: "Dossier personnel", Chemin: perso})
		if documents := filepath.Join(perso, "Documents"); estDossier(documents) {
			raccourcis = append(raccourcis, dossier{Nom: "Documents", Chemin: documents})
		}
	}
	for _, d := range disques() {
		raccourcis = append(raccourcis, dossier{Nom: "Disque " + strings.TrimRight(d, `\`), Chemin: d})
	}
	parent := filepath.Dir(complet)
	if parent == complet {
		parent = ""
	}
	repondre(w, map[string]any{"nom": filepath.Base(complet), "chemin": complet, "parent": parent, "dossiers": dossiers, "raccourcis": raccourcis})
}

// Rend le chemin d’un dossier de cet ordinateur. Les adresses réseau sont refusées.
func dossierChoisi(chemin string) (string, bool) {
	if !filepath.IsAbs(chemin) || strings.HasPrefix(chemin, `\\`) || strings.HasPrefix(chemin, "//") {
		return "", false
	}
	complet := filepath.Clean(chemin)
	return complet, estDossier(complet)
}

var reserve = regexp.MustCompile(`(?i)^(con|prn|aux|nul|com\d|lpt\d)(\.|$)`)

// Rend le chemin complet, s’il reste dans le dossier ouvert.
func resoudre(racine, chemin string) (string, bool) {
	if chemin == "" {
		return racine, true
	}
	complet := racine
	for _, partie := range strings.Split(chemin, "/") {
		if partie == "" || strings.ContainsAny(partie, `\:*?"<>|`) || strings.ContainsFunc(partie, func(c rune) bool { return c < 32 }) ||
			strings.HasSuffix(partie, ".") || strings.HasSuffix(partie, " ") || reserve.MatchString(partie) {
			return "", false
		}
		complet = filepath.Join(complet, partie)
		if estLien(complet) {
			return "", false
		}
	}
	return complet, true
}

// Un lien, ou une jonction de Windows, ferait sortir du dossier ouvert.
func estLien(chemin string) bool {
	_, err := os.Readlink(chemin)
	return err == nil
}

func estDossier(chemin string) bool {
	i, err := os.Stat(chemin)
	return err == nil && i.IsDir()
}

// Un texte est un dossier qui contient « Scènes » (récit), « Sections » (essai) ou « Article.md ».
func estTexte(chemin string) bool {
	if estDossier(filepath.Join(chemin, "Scènes")) || estDossier(filepath.Join(chemin, "Sections")) {
		return true
	}
	// Git ne garde pas les dossiers vides : un texte sans scène n’a que sa fiche.
	for _, nom := range []string{"Article.md", "Fiche du texte.md"} {
		if i, err := os.Stat(filepath.Join(chemin, nom)); err == nil && !i.IsDir() {
			return true
		}
	}
	return false
}

// Rend le chemin depuis la racine du coffre Obsidian, ou nil hors d’un coffre.
func cheminCoffre(complet string) *string {
	racine := racineCoffre(complet)
	if racine == "" {
		return nil
	}
	relatif, err := filepath.Rel(racine, complet)
	if err != nil {
		return nil
	}
	if relatif == "." {
		relatif = ""
	}
	relatif = filepath.ToSlash(relatif)
	return &relatif
}

// Rend le coffre Obsidian qui contient ce dossier, ou une chaîne vide.
func racineCoffre(complet string) string {
	for ici := complet; ; ici = filepath.Dir(ici) {
		if estDossier(filepath.Join(ici, ".obsidian")) {
			return ici
		}
		if filepath.Dir(ici) == ici {
			return ""
		}
	}
}

// Écrit à côté, puis remplace : une coupure laisse l’ancien fichier entier.
func ecrire(complet string, contenu []byte) error {
	droits := fs.FileMode(0o644)
	if i, err := os.Stat(complet); err == nil {
		if i.IsDir() {
			return errors.New("un dossier porte ce nom")
		}
		droits = i.Mode().Perm()
	}
	f, err := os.CreateTemp(filepath.Dir(complet), ".ecriture-*.tmp")
	if err != nil {
		return err
	}
	defer os.Remove(f.Name())
	_, err = f.Write(contenu)
	if err == nil {
		err = f.Chmod(droits)
	}
	if err == nil {
		err = f.Sync()
	}
	if e := f.Close(); err == nil {
		err = e
	}
	if err != nil {
		return err
	}
	return remplacer(f.Name(), complet)
}

func repondre(w http.ResponseWriter, valeur any) {
	envoyer(w, http.StatusOK, valeur)
}

func refuser(w http.ResponseWriter, code int, message string) {
	envoyer(w, code, map[string]string{"erreur": message})
}

func echouer(w http.ResponseWriter, err error) {
	switch {
	case errors.Is(err, fs.ErrNotExist):
		refuser(w, http.StatusNotFound, "Fichier ou dossier introuvable.")
	case errors.Is(err, fs.ErrPermission):
		refuser(w, http.StatusForbidden, "Le système refuse l’accès à ce fichier ou à ce dossier.")
	default:
		refuser(w, http.StatusInternalServerError, err.Error())
	}
}

func envoyer(w http.ResponseWriter, code int, valeur any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(code)
	_ = json.NewEncoder(w).Encode(valeur)
}
