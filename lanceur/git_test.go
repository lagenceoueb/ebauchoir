package main

import (
	"context"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"testing"
)

type poste struct {
	t *testing.T
	d *depotGit
}

func (p poste) ecrire(nom, contenu string) {
	p.t.Helper()
	complet := filepath.Join(p.d.racine, filepath.FromSlash(nom))
	if err := os.MkdirAll(filepath.Dir(complet), 0o755); err != nil {
		p.t.Fatal(err)
	}
	if err := os.WriteFile(complet, []byte(contenu), 0o644); err != nil {
		p.t.Fatal(err)
	}
}

func (p poste) lire(nom string) string {
	p.t.Helper()
	c, err := os.ReadFile(filepath.Join(p.d.racine, filepath.FromSlash(nom)))
	if err != nil {
		p.t.Fatal(err)
	}
	return string(c)
}

func (p poste) synchroniser(recus, envoyes, gardees int) *bilan {
	p.t.Helper()
	b, err := p.d.synchroniser(context.Background())
	if err != nil {
		p.t.Fatal(err)
	}
	if b.Recus != recus || b.Envoyes != envoyes || len(b.Gardees) != gardees {
		p.t.Fatalf("bilan inattendu : %+v", b)
	}
	return b
}

func neuf(t *testing.T, distant string) poste {
	t.Helper()
	dossier := t.TempDir()
	if _, err := relier(context.Background(), dossier, dossier, nil, distant); err != nil {
		t.Fatal(err)
	}
	return poste{t, &depotGit{dossier, dossier}}
}

func preparerGit(t *testing.T) string {
	t.Helper()
	if _, err := exec.LookPath("git"); err != nil {
		t.Skip("Git absent")
	}
	// Ni les réglages ni le nom de la personne qui lance les essais.
	t.Setenv("GIT_CONFIG_GLOBAL", filepath.Join(t.TempDir(), "vide"))
	t.Setenv("GIT_CONFIG_NOSYSTEM", "1")
	distant := filepath.Join(t.TempDir(), "distant.git")
	if out, err := exec.Command("git", "init", "-q", "--bare", "-b", "main", distant).CombinedOutput(); err != nil {
		t.Fatal(string(out))
	}
	return distant
}

const cave = "la-lampe/Scènes/01 L’été à la cave.md"

func TestAllerRetour(t *testing.T) {
	distant := preparerGit(t)
	a := neuf(t, distant)
	texte := "---\nordre: 1\n---\n\nUn œuf, déjà.\n\nDeux.\n\nTrois.\n"
	a.ecrire(cave, texte)
	a.ecrire("la-lampe/Fiche du texte.md", "titre")
	a.synchroniser(0, 2, 0)

	b := neuf(t, distant)
	if b.lire(cave) != texte {
		t.Fatal("le texte a changé en route")
	}
	b.synchroniser(0, 0, 0)

	// Deux passages éloignés changés de chaque côté se réunissent.
	a.ecrire(cave, strings.Replace(texte, "Un œuf", "Un bœuf", 1))
	b.ecrire(cave, strings.Replace(texte, "Trois", "Quatre", 1))
	a.synchroniser(0, 1, 0)
	b.synchroniser(1, 1, 0)
	a.synchroniser(1, 0, 0)
	if voulu := strings.Replace(strings.Replace(texte, "Un œuf", "Un bœuf", 1), "Trois", "Quatre", 1); a.lire(cave) != voulu || b.lire(cave) != voulu {
		t.Fatal("la réunion est incomplète :", a.lire(cave))
	}

	// Le même passage : la version d’ici reste, l’autre est gardée.
	a.ecrire(cave, "version A\n")
	b.ecrire(cave, "version B\n")
	a.synchroniser(0, 1, 0)
	r := b.synchroniser(1, 1, 1)
	if b.lire(cave) != "version B\n" || b.lire("la-lampe/Versions/"+r.Gardees[0].Copie) != "version A\n" {
		t.Fatal("une version est perdue", r.Gardees)
	}
	if !strings.HasPrefix(r.Gardees[0].Copie, "Scènes, 01 L’été à la cave, ") || !strings.HasSuffix(r.Gardees[0].Copie, ".txt") {
		t.Fatal(r.Gardees[0].Copie)
	}
	a.synchroniser(2, 0, 0)
	if a.lire(cave) != "version B\n" || a.lire("la-lampe/Versions/"+r.Gardees[0].Copie) != "version A\n" {
		t.Fatal("l’autre ordinateur n’a pas reçu les deux versions")
	}

	// Effacé d’un côté, modifié de l’autre : le texte reste, dans les deux sens.
	for _, c := range [][2]poste{{a, b}, {b, a}} {
		if err := os.Remove(filepath.Join(c[0].d.racine, filepath.FromSlash(cave))); err != nil {
			t.Fatal(err)
		}
		neuve := c[1].lire(cave) + "suite\n"
		c[1].ecrire(cave, neuve)
		c[0].synchroniser(0, 1, 0)
		c[1].synchroniser(0, 1, 0)
		c[0].synchroniser(1, 0, 0)
		if c[0].lire(cave) != neuve || c[1].lire(cave) != neuve {
			t.Fatal("un texte modifié a été effacé")
		}
	}
	a.ecrire(cave, "effacé là-bas, modifié ici\n")
	if err := os.Remove(filepath.Join(b.d.racine, filepath.FromSlash(cave))); err != nil {
		t.Fatal(err)
	}
	a.synchroniser(0, 1, 0)
	if _, err := b.d.synchroniser(context.Background()); err != nil {
		t.Fatal(err)
	}
	if b.lire(cave) != "effacé là-bas, modifié ici\n" {
		t.Fatal("un texte modifié a été effacé")
	}
	etat, _ := b.d.git(context.Background(), "status", "--porcelain")
	if etat != "" {
		t.Fatal("il reste des changements :", etat)
	}
}

// Le tableau blanc et son suivi viennent du même côté.
func TestTableauEtSuivi(t *testing.T) {
	distant := preparerGit(t)
	const tableau, suivi = "la-lampe/Tableau blanc, La lampe.canvas", "la-lampe/Suivi du tableau blanc.json"
	a := neuf(t, distant)
	a.ecrire("la-lampe/Scènes/A.md", "a")
	a.ecrire(tableau, "{\n\"nodes\": [\n1,\n2,\n3,\n4,\n5\n]\n}\n")
	a.ecrire(suivi, "0")
	a.synchroniser(0, 3, 0)
	b := neuf(t, distant)
	a.ecrire(tableau, "{\n\"nodes\": [\n10,\n2,\n3,\n4,\n5\n]\n}\n")
	a.ecrire(suivi, "a")
	a.synchroniser(0, 2, 0)
	b.ecrire(tableau, "{\n\"nodes\": [\n1,\n2,\n3,\n4,\n50\n]\n}\n")
	r := b.synchroniser(1, 1, 1)
	if b.lire(suivi) != "0" || !strings.Contains(b.lire(tableau), "50") || !strings.Contains(b.lire("la-lampe/Versions/"+r.Gardees[0].Copie), "10,") {
		t.Fatal("le tableau et son suivi ne vont plus ensemble")
	}
}

// Deux dossiers déjà remplis, reliés au même dépôt.
func TestDeuxDossiersRemplis(t *testing.T) {
	distant := preparerGit(t)
	a := neuf(t, distant)
	a.ecrire("un/Scènes/Même.md", "A\n")
	a.synchroniser(0, 1, 0)
	dossier := t.TempDir()
	b := poste{t, &depotGit{dossier, dossier}}
	b.ecrire("un/Scènes/Même.md", "B\n")
	b.ecrire("deux/Scènes/Seule.md", "S\n")
	r, err := relier(context.Background(), dossier, dossier, nil, distant)
	if err != nil {
		t.Fatal(err)
	}
	if len(r.Gardees) != 1 || b.lire("un/Scènes/Même.md") != "B\n" || b.lire("un/Versions/"+r.Gardees[0].Copie) != "A\n" {
		t.Fatalf("%+v", r)
	}
	a.synchroniser(3, 0, 0)
}

// Un dépôt plus large que les textes : rien n’est envoyé en dehors du dossier ouvert.
func TestPortee(t *testing.T) {
	distant := preparerGit(t)
	coffre := neuf(t, distant)
	coffre.ecrire("atelier/la-lampe/Scènes/A.md", "a")
	coffre.ecrire("Journal intime.md", "privé")
	atelier := filepath.Join(coffre.d.racine, "atelier")
	if chercherDepot(atelier, atelier) != nil {
		t.Fatal("un dépôt au-dessus du dossier ouvert ne doit pas servir")
	}
	if err := os.Mkdir(filepath.Join(coffre.d.racine, ".obsidian"), 0o755); err != nil {
		t.Fatal(err)
	}
	d := chercherDepot(atelier, filepath.Join(atelier, "la-lampe"))
	if d == nil || d.portee != atelier {
		t.Fatalf("%+v", d)
	}
	if _, err := d.synchroniser(context.Background()); err != nil {
		t.Fatal(err)
	}
	envoyes, _ := d.git(context.Background(), "ls-tree", "-r", "--name-only", "-z", "origin/main")
	if strings.Contains(envoyes, "Journal") || !strings.Contains(envoyes, "A.md") {
		t.Fatal(envoyes)
	}
}

func TestRelierRefuse(t *testing.T) {
	preparerGit(t)
	dossier := t.TempDir()
	for _, adresse := range []string{"", "--upload-pack=x", "ext::sh -c x", "https://moi:secret@exemple.fr/a.git", filepath.Join(dossier, "absent"), dossier} {
		if _, err := relier(context.Background(), dossier, dossier, nil, adresse); err == nil {
			t.Fatal("adresse acceptée :", adresse)
		}
		if _, err := os.Stat(filepath.Join(dossier, ".git")); err == nil {
			t.Fatal("un essai manqué laisse un dépôt :", adresse)
		}
	}
}
