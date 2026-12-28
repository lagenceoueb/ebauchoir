package main

import (
	"context"
	"crypto/sha256"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"
)

func TestComparerLesVersions(t *testing.T) {
	for _, essai := range []struct {
		a, b string
		oui  bool
	}{{"v0.14.0", "0.13.1", true}, {"0.10.0", "0.9.9", true}, {"0.14.0", "0.14.0", false}, {"0.13.9", "0.14.0", false}, {"1.0.0", "essai", false}, {"v1.0", "0.1.0", false}} {
		if plusRecente(essai.a, essai.b) != essai.oui {
			t.Errorf("%s et %s", essai.a, essai.b)
		}
	}
}

func TestInstallerLaVersionPubliee(t *testing.T) {
	avant := version
	version = "0.13.1"
	t.Setenv("TMPDIR", t.TempDir())
	defer func() { version = avant }()
	const contenu = "installateur"
	for _, essai := range []struct {
		nom, etiquette, empreinte, chemin string
		lance                             bool
	}{
		{"conforme", "v0.14.0", fmt.Sprintf("sha256:%x", sha256.Sum256([]byte(contenu))), "/f/download/v0.14.0/", true},
		{"modifié", "v0.14.0", fmt.Sprintf("sha256:%x", sha256.Sum256([]byte("autre"))), "/f/download/v0.14.0/", false},
		{"sans empreinte", "v0.14.0", "", "/f/download/v0.14.0/", false},
		{"venu d’ailleurs", "v0.14.0", fmt.Sprintf("sha256:%x", sha256.Sum256([]byte(contenu))), "/ailleurs/", false},
		{"ancien", "v0.13.1", fmt.Sprintf("sha256:%x", sha256.Sum256([]byte(contenu))), "/f/download/v0.13.1/", false},
	} {
		var site *httptest.Server
		site = httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, q *http.Request) {
			nom := "Installer-Ebauchoir-" + essai.etiquette[1:] + ".exe"
			if q.URL.Path == "/api" {
				fmt.Fprintf(w, `{"tag_name":%q,"assets":[{"name":%q,"browser_download_url":%q,"digest":%q}]}`, essai.etiquette, nom, site.URL+essai.chemin+nom, essai.empreinte)
				return
			}
			fmt.Fprint(w, contenu)
		}))
		lance := ""
		m := &miseAJour{api: site.URL + "/api", fichiers: site.URL + "/f/", client: site.Client(), installable: true, executer: func(c string) error { lance = c; return nil }}
		err := m.installer(context.Background())
		if (lance != "") != essai.lance || (err == nil) != essai.lance {
			t.Errorf("%s : lancé %q, %v", essai.nom, lance, err)
		}
		if restes, _ := filepath.Glob(filepath.Join(os.TempDir(), "ebauchoir-*")); !essai.lance && len(restes) > 1 {
			t.Errorf("%s : fichiers restants %v", essai.nom, restes)
		}
		site.Close()
	}
}

func TestRedemanderAGitHub(t *testing.T) {
	avant := version
	version = "0.13.1"
	defer func() { version = avant }()
	etiquette, demandes := "v0.13.1", 0
	site := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, q *http.Request) {
		demandes++
		if etiquette == "" {
			w.WriteHeader(http.StatusForbidden)
			return
		}
		fmt.Fprintf(w, `{"tag_name":%q}`, etiquette)
	}))
	defer site.Close()
	m := &miseAJour{api: site.URL, client: site.Client()}
	trouver := func(maintenant bool) string {
		p, err := m.chercher(context.Background(), maintenant)
		if err != nil {
			return "erreur"
		}
		if p == nil {
			return ""
		}
		return p.Version
	}
	for _, etape := range []struct {
		publiee    string
		maintenant bool
		reponse    string
		demandes   int
	}{
		{"v0.13.1", false, "", 1},
		{"v0.14.0", false, "", 1},
		{"v0.14.0", true, "0.14.0", 2},
		{"", true, "erreur", 3},
		{"", false, "0.14.0", 3},
	} {
		etiquette = etape.publiee
		if r := trouver(etape.maintenant); r != etape.reponse || demandes != etape.demandes {
			t.Errorf("%+v : %q, %d demandes", etape, r, demandes)
		}
	}
}

func TestResterChezGitHub(t *testing.T) {
	for adresse, oui := range map[string]bool{"https://release-assets.githubusercontent.com/a": true, "http://github.com/a": false, "https://githubusercontent.com.exemple.test/a": false} {
		q, _ := http.NewRequest("GET", adresse, nil)
		if (suivreGitHub(q, nil) == nil) != oui {
			t.Error(adresse)
		}
	}
}
