package main

import (
	"net/http"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"unicode"
)

const (
	noteMax      = 2 << 20
	resultatsMax = 60
)

// Dossiers sans intérêt pour une recherche : modèles, copies et sorties de l’outil.
var horsRecherche = map[string]bool{"Modèles": true, "Versions": true, "Sorties": true}

type noteTrouvee struct {
	Chemin  string `json:"chemin"`
	Titre   string `json:"titre"`
	Extrait string `json:"extrait"`
	rang    int
}

// Lit les notes du coffre qui contient le dossier ouvert. Rien n’est écrit ici.
func (s *service) documentation(w http.ResponseWriter, q *http.Request) {
	s.verrou.Lock()
	ouvert, connue := s.racines[q.Header.Get("X-Dossier")]
	s.verrou.Unlock()
	if !connue {
		refuser(w, http.StatusConflict, "Le lanceur a redémarré et ne connaît plus ce dossier. Revenez à l’accueil et choisissez-le de nouveau.")
		return
	}
	racine := racineCoffre(ouvert)
	if racine == "" {
		racine = ouvert
	}
	demande := q.URL.Query().Get("chemin")
	switch q.Method + " " + q.URL.Path {
	case "GET /api/documentation/chercher":
		chercherNotes(w, q, racine, demande)
	case "GET /api/documentation/liste":
		listerNotes(w, racine, demande)
	case "GET /api/documentation/note":
		lireNote(w, racine, demande)
	default:
		refuser(w, http.StatusNotFound, "Demande inconnue.")
	}
}

func estNote(nom string) bool {
	return strings.EqualFold(filepath.Ext(nom), ".md") && !strings.HasPrefix(nom, ".")
}

// Parcourt les notes visibles, sans suivre les liens. « visiter » rend faux pour tout arrêter.
func parcourirNotes(racine string, exclure map[string]bool, visiter func(relatif, complet string) bool) {
	var descendre func(relatif string) bool
	descendre = func(relatif string) bool {
		elements, err := os.ReadDir(filepath.Join(racine, filepath.FromSlash(relatif)))
		if err != nil {
			return true
		}
		for _, e := range elements {
			sous := strings.TrimPrefix(relatif+"/"+e.Name(), "/")
			complet := filepath.Join(racine, filepath.FromSlash(sous))
			if strings.HasPrefix(e.Name(), ".") || estLien(complet) {
				continue
			}
			if e.IsDir() {
				if !exclure[e.Name()] && !descendre(sous) {
					return false
				}
			} else if estNote(e.Name()) && !visiter(sous, complet) {
				return false
			}
		}
		return true
	}
	descendre("")
}

func chercherNotes(w http.ResponseWriter, q *http.Request, racine, demande string) {
	mots := strings.Fields(simplifier(demande))
	trouvees := []noteTrouvee{}
	if len(mots) == 0 {
		repondre(w, map[string]any{"notes": trouvees, "total": 0})
		return
	}
	parcourirNotes(racine, horsRecherche, func(relatif, complet string) bool {
		if q.Context().Err() != nil {
			return false
		}
		titre := strings.TrimSuffix(filepath.Base(complet), filepath.Ext(complet))
		nom := simplifier(titre)
		texte := ""
		if i, err := os.Stat(complet); err == nil && i.Size() <= noteMax {
			if t, err := os.ReadFile(complet); err == nil {
				texte = string(t)
			}
		}
		simple := simplifier(texte)
		chemin := simplifier(relatif)
		rang := 0
		for _, m := range mots {
			dansTitre, fois := strings.Contains(nom, m), strings.Count(simple, m)
			if !dansTitre && fois == 0 && !strings.Contains(chemin, m) {
				return true
			}
			if dansTitre {
				rang += 1000
			}
			rang += min(fois, 100)
		}
		trouvees = append(trouvees, noteTrouvee{relatif, titre, extraire(texte, mots), rang})
		return true
	})
	sort.SliceStable(trouvees, func(i, j int) bool { return trouvees[i].rang > trouvees[j].rang })
	total := len(trouvees)
	repondre(w, map[string]any{"notes": trouvees[:min(total, resultatsMax)], "total": total})
}

// Rend la première ligne qui contient un des mots, raccourcie autour de lui.
func extraire(texte string, mots []string) string {
	for _, ligne := range strings.Split(texte, "\n") {
		simple := simplifier(ligne)
		for _, m := range mots {
			i := strings.Index(simple, m)
			if i < 0 {
				continue
			}
			lettres := []rune(strings.TrimSpace(ligne))
			debut := max(0, len([]rune(simple[:i]))-60)
			if debut >= len(lettres) {
				debut = 0
			}
			fin := min(len(lettres), debut+160)
			extrait := string(lettres[debut:fin])
			if debut > 0 {
				extrait = "…" + extrait
			}
			if fin < len(lettres) {
				extrait += "…"
			}
			return extrait
		}
	}
	return ""
}

func listerNotes(w http.ResponseWriter, racine, relatif string) {
	complet, ok := resoudre(racine, relatif)
	if !ok || strings.HasPrefix(relatif, ".") || strings.Contains(relatif, "/.") {
		refuser(w, http.StatusForbidden, "Ce chemin est refusé.")
		return
	}
	elements, err := os.ReadDir(complet)
	if err != nil {
		echouer(w, err)
		return
	}
	dossiers, notes := []string{}, []string{}
	for _, e := range elements {
		ici := filepath.Join(complet, e.Name())
		if strings.HasPrefix(e.Name(), ".") || estLien(ici) || estCache(ici) {
			continue
		}
		if e.IsDir() {
			dossiers = append(dossiers, e.Name())
		} else if estNote(e.Name()) {
			notes = append(notes, e.Name())
		}
	}
	repondre(w, map[string]any{"nom": filepath.Base(racine), "dossiers": dossiers, "notes": notes})
}

// Ouvre une note par son chemin ou par son seul nom, comme un lien d’Obsidian.
func lireNote(w http.ResponseWriter, racine, lien string) {
	relatif := lien
	if !estNote(filepath.Base(relatif)) {
		relatif += ".md"
	}
	complet, ok := resoudre(racine, relatif)
	if !ok || strings.HasPrefix(relatif, ".") || strings.Contains(relatif, "/.") {
		refuser(w, http.StatusForbidden, "Ce chemin est refusé.")
		return
	}
	if i, err := os.Stat(complet); err != nil || i.IsDir() {
		complet = ""
		if !strings.Contains(relatif, "/") {
			nom := simplifier(relatif)
			parcourirNotes(racine, nil, func(r, c string) bool {
				if simplifier(filepath.Base(c)) == nom {
					relatif, complet = r, c
				}
				return complet == ""
			})
		}
	}
	if complet == "" {
		repondre(w, map[string]any{"chemin": nil})
		return
	}
	contenu, err := os.ReadFile(complet)
	if err != nil {
		echouer(w, err)
		return
	}
	repondre(w, map[string]any{"chemin": relatif, "contenu": string(contenu)})
}

var sansAccent = strings.NewReplacer(
	"à", "a", "â", "a", "ä", "a", "á", "a", "ã", "a", "å", "a", "ç", "c", "é", "e", "è", "e", "ê", "e", "ë", "e",
	"î", "i", "ï", "i", "í", "i", "ì", "i", "ñ", "n", "ô", "o", "ö", "o", "ó", "o", "ò", "o", "õ", "o",
	"ù", "u", "û", "u", "ü", "u", "ú", "u", "ÿ", "y", "œ", "oe", "æ", "ae", "’", "'",
)

// Met un texte en minuscules et sans accent, pour que « chene » trouve « Chêne ».
func simplifier(texte string) string {
	return sansAccent.Replace(strings.Map(func(c rune) rune {
		if unicode.Is(unicode.Mn, c) {
			return -1
		}
		return unicode.ToLower(c)
	}, texte))
}
