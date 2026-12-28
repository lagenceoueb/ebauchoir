package main

import "testing"

func TestLireLesReponsesDesSites(t *testing.T) {
	const notice = `<?xml version="1.0"?><srw:searchRetrieveResponse xmlns:srw="s" xmlns:o="o" xmlns:dc="dc"><srw:numberOfRecords>257</srw:numberOfRecords><srw:records><srw:record><srw:recordData><o:dc>
<dc:identifier>http://catalogue.bnf.fr/ark:/12148/cb1</dc:identifier><dc:identifier>ISBN 2</dc:identifier><dc:title>Histoire du chêne &amp; du bois / par A. Coutance,..</dc:title>
<dc:creator>Coutance, Amédée (1824-1895). Auteur du texte</dc:creator><dc:date>1873</dc:date><dc:publisher> (Paris)</dc:publisher><dc:type>text</dc:type><dc:type>monographie imprimée</dc:type></o:dc></srw:recordData></srw:record></srw:records></srw:searchRetrieveResponse>`
	for _, essai := range []struct {
		nom, contenu string
		lire         func([]byte) ([]document, int, error)
		attendu      document
		total        int
	}{
		{"bnf", notice, lireBnF, document{Titre: "Histoire du chêne & du bois", Auteur: "Coutance, Amédée (1824-1895)", Date: "1873", Nature: "monographie imprimée, (Paris)", Lien: "https://catalogue.bnf.fr/ark:/12148/cb1"}, 257},
		{"hal", `{"response":{"numFound":2,"docs":[{"title_s":["Le <i>chêne</i>"],"authFullName_s":["A","B","C","D"],"uri_s":"https://hal.science/hal-1","producedDateY_i":2005,"abstract_s":["Un\n résumé"]}]}}`, lireHAL, document{Titre: "Le chêne", Auteur: "A et al.", Date: "2005", Lien: "https://hal.science/hal-1", Resume: "Un résumé"}, 2},
		{"wikipedia", `{"query":{"searchinfo":{"totalhits":42},"search":[{"ns":0,"title":"Chêne têtard","snippet":"un <span class=\"searchmatch\">chêne</span> &amp; bois"}]}}`, lireWikipedia, document{Titre: "Chêne têtard", Nature: "encyclopédie, à recouper", Lien: "https://fr.wikipedia.org/wiki/Ch%C3%AAne_t%C3%AAtard", Resume: "un chêne & bois"}, 42},
		{"theses", `{"totalHits":3,"took":5,"theses":[{"id":"2010X","nnt":"2010X","titrePrincipal":"Bocage","dateSoutenance":"01/02/2010","discipline":"Histoire","etabSoutenanceN":"Rennes 2","auteurs":[{"nom":"Le Goff","prenom":"Anne"}]}]}`, lireTheses, document{Titre: "Bocage", Auteur: "Anne Le Goff", Date: "01/02/2010", Nature: "thèse, Histoire, Rennes 2", Lien: "https://theses.fr/2010X"}, 3},
	} {
		d, total, err := essai.lire([]byte(essai.contenu))
		if err != nil || len(d) != 1 || d[0] != essai.attendu || total != essai.total {
			t.Errorf("%s : %+v, %d, %v", essai.nom, d, total, err)
		}
		if _, _, err := essai.lire([]byte(`{}`)); err == nil {
			t.Errorf("%s : une réponse vide doit être refusée", essai.nom)
		}
	}
	if m := motsSimples(`"chêne" -bois AND têtard* mi-bois l’eau`); m != "chêne bois AND têtard mi-bois l’eau" {
		t.Error(m)
	}
}
