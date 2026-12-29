// Lanceur d’Ébauchoir.
//
// Il sert la page au navigateur par défaut, puis lit et écrit dans l’atelier et dans les dossiers choisis.
// Il répond seulement à sa page, sur cet ordinateur. Il ne supprime aucun texte et ne contacte que les sites de recherche cochés, à la demande, et GitHub, pour savoir si une version est sortie.
package main

import (
	_ "embed"
	"encoding/json"
	"flag"
	"fmt"
	"net"
	"net/http"
	"os"
	"os/exec"
	"runtime"
	"time"
)

//go:embed page.html
var page []byte

// Remplacée à la construction par le numéro de package.json.
var version = "essai"

func main() {
	depart := flag.String("dossier", "", "dossier proposé à la place du dernier choisi")
	fichierReglages := flag.String("reglages", "", "fichier de réglages (par défaut : dans le profil de l’utilisateur)")
	port := flag.Int("port", 47615, "port local")
	sansNavigateur := flag.Bool("sans-navigateur", false, "ne pas ouvrir le navigateur")
	arreter := flag.Bool("arreter", false, "arrêter Ébauchoir s’il est ouvert, sans le relancer")
	flag.Parse()

	if *arreter {
		if err := arreterVersion(*port); err != nil {
			fmt.Println(err)
			os.Exit(1)
		}
		return
	}
	if err := lancer(*depart, *fichierReglages, *port, *sansNavigateur); err != nil {
		fmt.Println(err)
		if !*sansNavigateur {
			avertir(err.Error())
		}
		os.Exit(1)
	}
}

func lancer(depart, fichierReglages string, port int, sansNavigateur bool) error {
	hote := fmt.Sprintf("localhost:%d", port)
	adresse := "http://" + hote + "/"

	ecoutes, err := ecouter(port)
	active := ""
	if err != nil {
		active = versionActive(adresse)
	}
	if active != "" && active != version {
		fmt.Println("La version", active, "était ouverte. Elle s’arrête et la version", version, "la remplace.")
		ecoutes, err = remplacerVersion(adresse, port)
	}
	if err != nil {
		if active == version {
			fmt.Println("Ébauchoir est déjà lancé :", adresse)
			if !sansNavigateur {
				return ouvrirNavigateur(adresse)
			}
			return nil
		}
		return fmt.Errorf("Ébauchoir n’a pas démarré. Une autre version est peut-être ouverte : fermez-la, puis recommencez. (%w)", err)
	}

	if fichierReglages == "" {
		fichierReglages = dossierReglages("ebauchoir", "reglages.json")
		reprendreReglages(dossierReglages("prototype-ecriture", "reglages.json"), fichierReglages)
	}
	r := lireReglages(fichierReglages)
	s := nouveauService(hote, r)
	// Sans coffre et dossier par défaut, la page demande l’emplacement.
	if dossier, ok := r.Dossiers[r.Coffre]; ok && r.Coffre != "" {
		if complet, ok := resoudre(r.Coffre, dossier); ok && estDossier(complet) {
			s.atelier = s.ajouter(complet)
		} else {
			fmt.Println("Le dossier par défaut est introuvable. La page va demander où sont vos textes.")
		}
	}
	if depart != "" {
		s.dernier = s.ajouter(depart)
	} else if _, ok := dossierChoisi(r.Dernier); ok {
		s.dernier = s.ajouter(r.Dernier)
	}

	// Sans coffre ni dossier choisi, l’outil range les textes chez lui. Avec un coffre, la page demande où.
	if maison := dossierMaison(); s.atelier == "" && maison != "" {
		if depart == "" && s.dernier == "" && len(coffresObsidian()) == 0 {
			if err := os.MkdirAll(maison, 0o755); err != nil {
				fmt.Println("Le dossier", maison, "n’a pas été créé :", err)
			}
		}
		if estDossier(maison) {
			s.maison = s.ajouter(maison)
		}
	}

	serveur := &http.Server{Handler: s, ReadHeaderTimeout: 10 * time.Second}
	fin := make(chan error, len(ecoutes)+1)
	s.arreter = func() {
		// Laisse partir la réponse avant de fermer.
		time.AfterFunc(300*time.Millisecond, func() { fin <- nil })
	}
	for _, e := range ecoutes {
		go func() { fin <- serveur.Serve(e) }()
	}
	fmt.Println("Ébauchoir", version, ":", adresse)
	fmt.Println("Laissez Ébauchoir ouvert pendant que vous écrivez. À la fin, cliquez sur « Quitter », à l’accueil.")
	if !sansNavigateur {
		if err := ouvrirNavigateur(adresse); err != nil {
			fmt.Println("Le navigateur ne s’est pas ouvert. Copiez cette adresse dans Firefox :", adresse)
			avertir("Le navigateur ne s’est pas ouvert. Copiez cette adresse dans Firefox : " + adresse)
		}
	}
	return <-fin
}

// Écoute sur cet ordinateur seulement. « localhost » désigne l’une ou l’autre adresse selon le système.
func ecouter(port int) ([]net.Listener, error) {
	e, err := net.Listen("tcp4", fmt.Sprintf("127.0.0.1:%d", port))
	if err != nil {
		return nil, err
	}
	ecoutes := []net.Listener{e}
	if e6, err := net.Listen("tcp6", fmt.Sprintf("[::1]:%d", port)); err == nil {
		ecoutes = append(ecoutes, e6)
	}
	return ecoutes, nil
}

// Arrête l’autre version d’Ébauchoir, puis prend sa place.
func remplacerVersion(adresse string, port int) ([]net.Listener, error) {
	r, err := demander("POST", adresse+"api/arreter")
	if err != nil {
		return nil, err
	}
	r.Body.Close()
	var ecoutes []net.Listener
	for range 30 {
		time.Sleep(100 * time.Millisecond)
		if ecoutes, err = ecouter(port); err == nil {
			return ecoutes, nil
		}
	}
	return nil, err
}

// Sert à l’installateur : le fichier d’un programme ouvert ne se remplace pas.
func arreterVersion(port int) error {
	adresse := fmt.Sprintf("http://localhost:%d/", port)
	if versionActive(adresse) == "" {
		return nil
	}
	ecoutes, err := remplacerVersion(adresse, port)
	for _, e := range ecoutes {
		e.Close()
	}
	return err
}

func demander(methode, adresse string) (*http.Response, error) {
	q, err := http.NewRequest(methode, adresse, nil)
	if err != nil {
		return nil, err
	}
	q.Header.Set("X-Relais", "1")
	return (&http.Client{Timeout: 2 * time.Second}).Do(q)
}

func versionActive(adresse string) string {
	r, err := demander("GET", adresse+"api/etat")
	if err != nil {
		return ""
	}
	defer r.Body.Close()
	var etat struct{ Version string }
	if json.NewDecoder(r.Body).Decode(&etat) != nil {
		return ""
	}
	return etat.Version
}

func ouvrirNavigateur(adresse string) error {
	switch runtime.GOOS {
	case "windows":
		return exec.Command("rundll32", "url.dll,FileProtocolHandler", adresse).Start()
	case "darwin":
		return exec.Command("open", adresse).Start()
	default:
		return exec.Command("xdg-open", adresse).Start()
	}
}
