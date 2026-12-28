package main

import (
	"encoding/json"
	"encoding/xml"
	"errors"
	"fmt"
	"html"
	"io"
	"net/http"
	"net/url"
	"regexp"
	"strconv"
	"strings"
	"time"
)

const (
	parSite    = 10
	reponseMax = 4 << 20
)

// Ce que l’on garde d’un document trouvé sur un site.
type document struct {
	Titre  string `json:"titre"`
	Auteur string `json:"auteur"`
	Date   string `json:"date"`
	Nature string `json:"nature"`
	Lien   string `json:"lien"`
	Resume string `json:"resume"`
}

// Un site que le lanceur sait interroger. L’adresse est fixe : la page choisit un nom, jamais une adresse.
type site struct {
	adresse func(mots string) string
	lire    func([]byte) ([]document, int, error)
}

var sitesConnus = map[string]site{
	"gallica": {func(mots string) string {
		return "https://openapi.bnf.fr/recherche/sru/gallica/1.0.0/sru?" + url.Values{
			"version": {"1.2"}, "operation": {"searchRetrieve"}, "maximumRecords": {strconv.Itoa(parSite)}, "query": {`gallica all "` + motsSimples(mots) + `"`},
		}.Encode()
	}, lireBnF},
	"bnf": {func(mots string) string {
		return "https://catalogue.bnf.fr/api/SRU?" + url.Values{
			"version": {"1.2"}, "operation": {"searchRetrieve"}, "maximumRecords": {strconv.Itoa(parSite)}, "recordSchema": {"dublincore"}, "query": {`bib.anywhere all "` + motsSimples(mots) + `"`},
		}.Encode()
	}, lireBnF},
	"hal": {func(mots string) string {
		return "https://api.archives-ouvertes.fr/search/?" + url.Values{
			"wt": {"json"}, "rows": {strconv.Itoa(parSite)}, "fl": {"title_s,authFullName_s,producedDateY_i,uri_s,abstract_s"}, "q": {strings.Join(strings.Fields(motsSimples(mots)), " AND ")},
		}.Encode()
	}, lireHAL},
	"wikipedia": {func(mots string) string {
		return "https://fr.wikipedia.org/w/api.php?" + url.Values{
			"action": {"query"}, "list": {"search"}, "format": {"json"}, "srlimit": {strconv.Itoa(parSite)}, "srsearch": {motsSimples(mots)},
		}.Encode()
	}, lireWikipedia},
	"theses": {func(mots string) string {
		return "https://theses.fr/api/v1/theses/recherche/?" + url.Values{
			"debut": {"0"}, "nombre": {strconv.Itoa(parSite)}, "q": {motsSimples(mots)},
		}.Encode()
	}, lireTheses},
}

var clientSites = &http.Client{
	Timeout: 20 * time.Second,
	CheckRedirect: func(q *http.Request, avant []*http.Request) error {
		if len(avant) > 3 || q.URL.Scheme != "https" || q.URL.Host != avant[0].URL.Host {
			return errors.New("le site renvoie vers une autre adresse")
		}
		return nil
	},
}

// Interroge un site, à la demande de la page. Seuls les mots cherchés partent.
func rechercher(w http.ResponseWriter, q *http.Request) {
	s, connu := sitesConnus[strings.TrimPrefix(q.URL.Path, "/api/recherche/")]
	mots := strings.Join(strings.Fields(q.URL.Query().Get("chemin")), " ")
	if !connu || q.Method != "GET" {
		refuser(w, http.StatusNotFound, "Site inconnu.")
		return
	}
	if len(strings.Fields(motsSimples(mots))) == 0 || len(mots) > 300 {
		refuser(w, http.StatusBadRequest, "Écrivez un ou plusieurs mots.")
		return
	}
	demande, err := http.NewRequestWithContext(q.Context(), "GET", s.adresse(mots), nil)
	if err != nil {
		refuser(w, http.StatusBadGateway, err.Error())
		return
	}
	demande.Header.Set("User-Agent", "Ebauchoir/"+version+" (recherche lancee a la main)")
	r, err := clientSites.Do(demande)
	if err != nil {
		refuser(w, http.StatusBadGateway, "Le site ne répond pas.")
		return
	}
	defer r.Body.Close()
	if r.StatusCode == http.StatusTooManyRequests {
		refuser(w, http.StatusBadGateway, "Le site a reçu trop de demandes. Attendez une minute.")
		return
	}
	contenu, err := io.ReadAll(io.LimitReader(r.Body, reponseMax))
	if err != nil || r.StatusCode != http.StatusOK {
		refuser(w, http.StatusBadGateway, fmt.Sprintf("Le site a refusé la demande (%d).", r.StatusCode))
		return
	}
	trouves, total, err := s.lire(contenu)
	if err != nil {
		refuser(w, http.StatusBadGateway, "La réponse du site n’a pas la forme attendue.")
		return
	}
	documents := []document{}
	for _, d := range trouves {
		if d.Titre != "" && strings.HasPrefix(d.Lien, "https://") {
			documents = append(documents, d)
		}
	}
	repondre(w, map[string]any{"documents": documents, "total": total})
}

// Retire les signes qui ont un sens dans le langage de recherche des sites.
func motsSimples(mots string) string {
	return strings.Join(strings.Fields(signes.ReplaceAllString(mots, " ")), " ")
}

var (
	signes   = regexp.MustCompile(`["\\+!(){}\[\]^~*?:/|&<>=]|(?:^|\s)-+`)
	fonction = regexp.MustCompile(`\. (Auteur|Éditeur|Traducteur|Illustrateur|Préfacier|Directeur|Collaborateur|Compositeur|Photographe|Graveur|Dessinateur|Imprimeur)[^.]*$`)
	balise   = regexp.MustCompile(`<[^>]*>`)
)

// Gallica et le catalogue de la BnF répondent tous deux en Dublin Core.
func lireBnF(contenu []byte) ([]document, int, error) {
	var r struct {
		XMLName xml.Name
		Total   int `xml:"numberOfRecords"`
		Notices []struct {
			Titres   []string `xml:"title"`
			Auteurs  []string `xml:"creator"`
			Dates    []string `xml:"date"`
			Natures  []string `xml:"type"`
			Editeurs []string `xml:"publisher"`
			Adresses []string `xml:"identifier"`
		} `xml:"records>record>recordData>dc"`
	}
	if err := xml.Unmarshal(contenu, &r); err != nil {
		return nil, 0, err
	}
	if r.XMLName.Local != "searchRetrieveResponse" {
		return nil, 0, errors.New("réponse inattendue")
	}
	documents := []document{}
	for _, n := range r.Notices {
		d := document{Titre: premier(n.Titres), Date: premier(n.Dates)}
		d.Titre, _, _ = strings.Cut(d.Titre, " / ")
		auteurs := []string{}
		for _, a := range n.Auteurs {
			auteurs = append(auteurs, fonction.ReplaceAllString(strings.TrimSpace(a), ""))
		}
		d.Auteur = reunir(auteurs)
		for _, t := range n.Natures {
			// Le premier type est en anglais, parfois suivi d’un doublon.
			if t != "text" && t != "printed text" && d.Nature == "" {
				d.Nature = t
			}
		}
		if e := strings.TrimSpace(premier(n.Editeurs)); e != "" {
			d.Nature = strings.TrimPrefix(d.Nature+", "+e, ", ")
		}
		for _, a := range n.Adresses {
			if _, ark, ok := strings.Cut(a, "bnf.fr/ark:/"); ok && d.Lien == "" {
				debut, _, _ := strings.Cut(a, "bnf.fr/ark:/")
				d.Lien = "https://" + strings.TrimPrefix(strings.TrimPrefix(debut, "https://"), "http://") + "bnf.fr/ark:/" + ark
			}
		}
		documents = append(documents, d)
	}
	return documents, r.Total, nil
}

func lireHAL(contenu []byte) ([]document, int, error) {
	var r struct {
		Response *struct {
			NumFound int
			Docs     []struct {
				Titres  []string `json:"title_s"`
				Auteurs []string `json:"authFullName_s"`
				Annee   int      `json:"producedDateY_i"`
				Lien    string   `json:"uri_s"`
				Resumes []string `json:"abstract_s"`
			}
		}
	}
	if err := json.Unmarshal(contenu, &r); err != nil {
		return nil, 0, err
	}
	if r.Response == nil {
		return nil, 0, errors.New("réponse inattendue")
	}
	documents := []document{}
	for _, n := range r.Response.Docs {
		d := document{Titre: nettoyer(premier(n.Titres)), Auteur: reunir(n.Auteurs), Lien: n.Lien, Resume: nettoyer(premier(n.Resumes))}
		if n.Annee != 0 {
			d.Date = strconv.Itoa(n.Annee)
		}
		documents = append(documents, d)
	}
	return documents, r.Response.NumFound, nil
}

func lireWikipedia(contenu []byte) ([]document, int, error) {
	var r struct {
		Query *struct {
			SearchInfo struct{ TotalHits int }
			Search     []struct{ Title, Snippet string }
		}
	}
	if err := json.Unmarshal(contenu, &r); err != nil {
		return nil, 0, err
	}
	if r.Query == nil {
		return nil, 0, errors.New("réponse inattendue")
	}
	documents := []document{}
	for _, n := range r.Query.Search {
		documents = append(documents, document{
			Titre:  n.Title,
			Nature: "encyclopédie, à recouper",
			Lien:   (&url.URL{Scheme: "https", Host: "fr.wikipedia.org", Path: "/wiki/" + strings.ReplaceAll(n.Title, " ", "_")}).String(),
			Resume: nettoyer(n.Snippet),
		})
	}
	return documents, r.Query.SearchInfo.TotalHits, nil
}

func lireTheses(contenu []byte) ([]document, int, error) {
	var r struct {
		TotalHits int
		Theses    *[]struct {
			ID, Nnt, TitrePrincipal, DateSoutenance, Discipline, EtabSoutenanceN string
			Auteurs                                                              []struct{ Nom, Prenom string }
		}
	}
	if err := json.Unmarshal(contenu, &r); err != nil {
		return nil, 0, err
	}
	if r.Theses == nil {
		return nil, 0, errors.New("réponse inattendue")
	}
	documents := []document{}
	for _, n := range *r.Theses {
		auteurs := []string{}
		for _, a := range n.Auteurs {
			auteurs = append(auteurs, strings.TrimSpace(a.Prenom+" "+a.Nom))
		}
		cle := n.Nnt
		if cle == "" {
			cle = n.ID
		}
		nature := "thèse"
		for _, t := range []string{n.Discipline, n.EtabSoutenanceN} {
			if t != "" {
				nature += ", " + t
			}
		}
		documents = append(documents, document{Titre: nettoyer(n.TitrePrincipal), Auteur: reunir(auteurs), Date: n.DateSoutenance, Nature: nature, Lien: "https://theses.fr/" + url.PathEscape(cle)})
	}
	return documents, r.TotalHits, nil
}

func premier(liste []string) string {
	if len(liste) == 0 {
		return ""
	}
	return strings.TrimSpace(liste[0])
}

func nettoyer(texte string) string {
	return strings.Join(strings.Fields(html.UnescapeString(balise.ReplaceAllString(texte, ""))), " ")
}

// Au-delà de trois noms, garde le premier.
func reunir(noms []string) string {
	if len(noms) > 3 {
		return noms[0] + " et al."
	}
	return strings.Join(noms, ", ")
}
