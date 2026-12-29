package main

import (
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"os"
	"path/filepath"
	"sort"
	"strings"
)

// Sans espace, accent ni majuscule : ce nom se lit de la même façon sur tous les systèmes.
const sousDossierInitial = "ebauchoir"

// Le dossier d’Ébauchoir, à la racine de celui de l’utilisateur. Il sert quand l’ordinateur n’a pas de coffre Obsidian.
func dossierMaison() string {
	perso, err := os.UserHomeDir()
	if err != nil {
		return ""
	}
	return filepath.Join(perso, sousDossierInitial)
}

// Réglages gardés dans le profil de l’utilisateur : ils survivent à une mise à jour du programme.
type reglages struct {
	fichier string

	Coffre string `json:"coffre"`
	// Le dossier par défaut de chaque coffre, depuis sa racine.
	Dossiers    map[string]string `json:"dossiers"`
	SousDossier string            `json:"sousDossier"`
	// Le dernier dossier ouvert hors d’un coffre.
	Dernier string `json:"dernier"`
}

func lireReglages(fichier string) *reglages {
	r := &reglages{fichier: fichier}
	if t, err := os.ReadFile(fichier); err == nil {
		// Un éditeur de texte peut ajouter une marque au début du fichier.
		if err := json.Unmarshal([]byte(strings.TrimPrefix(string(t), "\ufeff")), r); err != nil {
			fmt.Println("Réglages illisibles, ils seront redemandés :", err)
		}
	} else if !errors.Is(err, os.ErrNotExist) {
		fmt.Println("Réglages illisibles, ils seront redemandés :", err)
	}
	if r.Dossiers == nil {
		r.Dossiers = map[string]string{}
	}
	if r.SousDossier == "" {
		r.SousDossier = sousDossierInitial
	}
	return r
}

func (r *reglages) garder() error {
	t, err := json.MarshalIndent(r, "", "\t")
	if err != nil {
		return err
	}
	if err := os.MkdirAll(filepath.Dir(r.fichier), 0o700); err != nil {
		return err
	}
	return ecrire(r.fichier, t)
}

func dossierReglages(nom ...string) string {
	base, err := os.UserConfigDir()
	if err != nil {
		return ""
	}
	return filepath.Join(append([]string{base}, nom...)...)
}

// Copie les réglages de l’ancien nom de l’outil, si le nouveau n’en a pas encore. L’ancien fichier reste en place.
func reprendreReglages(ancien, nouveau string) {
	if _, err := os.Stat(nouveau); !errors.Is(err, os.ErrNotExist) {
		return
	}
	t, err := os.ReadFile(ancien)
	if err != nil {
		return
	}
	if err = os.MkdirAll(filepath.Dir(nouveau), 0o700); err == nil {
		err = os.WriteFile(nouveau, t, 0o600)
	}
	if err != nil {
		fmt.Println("Les anciens réglages n’ont pas été repris, ils seront redemandés :", err)
	}
}

type coffre struct {
	Nom    string `json:"nom"`
	Chemin string `json:"chemin"`
}

// Lit la liste des coffres que tient Obsidian. Le coffre ouvert, puis le plus récent, passent en tête.
func coffresObsidian() []coffre {
	liste := []coffre{}
	t, err := os.ReadFile(dossierReglages("obsidian", "obsidian.json"))
	if err != nil {
		return liste
	}
	type entree struct {
		Path string `json:"path"`
		Ts   int64  `json:"ts"`
		Open bool   `json:"open"`
	}
	var lu struct {
		Vaults map[string]entree `json:"vaults"`
	}
	if json.Unmarshal(t, &lu) != nil {
		return liste
	}
	entrees := []entree{}
	for _, e := range lu.Vaults {
		if _, ok := dossierChoisi(e.Path); ok {
			entrees = append(entrees, e)
		}
	}
	sort.Slice(entrees, func(i, j int) bool {
		if entrees[i].Open != entrees[j].Open {
			return entrees[i].Open
		}
		return entrees[i].Ts > entrees[j].Ts
	})
	for _, e := range entrees {
		liste = append(liste, coffre{filepath.Base(e.Path), filepath.Clean(e.Path)})
	}
	return liste
}

func (s *service) emplacements(w http.ResponseWriter) {
	coffres := coffresObsidian()
	defaut := s.reglages.Coffre
	if _, ok := dossierChoisi(defaut); ok {
		connu := false
		for _, c := range coffres {
			connu = connu || c.Chemin == defaut
		}
		if !connu {
			coffres = append([]coffre{{filepath.Base(defaut), defaut}}, coffres...)
		}
	}
	repondre(w, map[string]any{"coffres": coffres, "coffre": defaut, "dossiers": s.reglages.Dossiers, "sousDossier": s.reglages.SousDossier})
}

// Liste les dossiers d’un coffre sur trois niveaux, et propose celui qui contient les modèles de l’atelier.
func (s *service) dossiersCoffre(w http.ResponseWriter, chemin string) {
	racine, ok := dossierChoisi(chemin)
	if !ok {
		refuser(w, http.StatusNotFound, "Coffre introuvable.")
		return
	}
	liste := []string{}
	propose := ""
	var visiter func(relatif string, niveau int)
	visiter = func(relatif string, niveau int) {
		ici := filepath.Join(racine, filepath.FromSlash(relatif))
		if propose == "" && estDossier(filepath.Join(ici, "Modèles", "Nouvelle à copier")) {
			propose = relatif
		}
		elements, err := os.ReadDir(ici)
		if err != nil || niveau == 3 {
			return
		}
		for _, e := range elements {
			complet := filepath.Join(ici, e.Name())
			if !e.IsDir() || strings.HasPrefix(e.Name(), ".") || estLien(complet) || estTexte(complet) || len(liste) >= 2000 {
				continue
			}
			sous := strings.TrimPrefix(relatif+"/"+e.Name(), "/")
			liste = append(liste, sous)
			visiter(sous, niveau+1)
		}
	}
	visiter("", 0)
	repondre(w, map[string]any{"dossiers": liste, "propose": propose})
}

type choixEmplacement struct {
	Coffre        string `json:"coffre"`
	Dossier       string `json:"dossier"`
	CoffreDefaut  bool   `json:"coffreDefaut"`
	DossierDefaut bool   `json:"dossierDefaut"`
	SousDossier   string `json:"sousDossier"`
}

func (s *service) choisirEmplacement(w http.ResponseWriter, q *http.Request) {
	var c choixEmplacement
	if err := json.NewDecoder(http.MaxBytesReader(w, q.Body, 1<<16)).Decode(&c); err != nil {
		refuser(w, http.StatusBadRequest, "Demande illisible.")
		return
	}
	racine, ok := dossierChoisi(c.Coffre)
	if !ok {
		refuser(w, http.StatusNotFound, "Coffre introuvable.")
		return
	}
	complet, ok := resoudre(racine, c.Dossier)
	if !ok || !estDossier(complet) {
		refuser(w, http.StatusNotFound, "Dossier introuvable dans ce coffre.")
		return
	}
	if _, ok := resoudre(racine, c.SousDossier); !ok || c.SousDossier == "" || strings.Contains(c.SousDossier, "/") || strings.HasPrefix(c.SousDossier, ".") {
		refuser(w, http.StatusBadRequest, "Le nom du sous-dossier ne convient pas. Retirez les signes / \\ : * ? \" < > | et le point au début ou à la fin.")
		return
	}
	r := s.reglages
	if c.CoffreDefaut {
		r.Coffre = racine
	} else if r.Coffre == racine {
		r.Coffre = ""
	}
	if c.DossierDefaut {
		r.Dossiers[racine] = c.Dossier
	} else if d, ok := r.Dossiers[racine]; ok && d == c.Dossier {
		delete(r.Dossiers, racine)
	}
	r.SousDossier = c.SousDossier
	if err := r.garder(); err != nil {
		echouer(w, err)
		return
	}
	s.atelier = s.ajouter(complet)
	repondre(w, map[string]any{"dossier": s.decrire(s.atelier), "sousDossier": r.SousDossier})
}
