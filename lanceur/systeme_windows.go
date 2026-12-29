package main

import (
	"os"
	"os/exec"
	"syscall"
	"time"
	"unsafe"
)

func estCache(chemin string) bool {
	p, err := syscall.UTF16PtrFromString(chemin)
	if err != nil {
		return false
	}
	a, err := syscall.GetFileAttributes(p)
	return err == nil && a&syscall.FILE_ATTRIBUTE_HIDDEN != 0
}

// Le programme n’a pas de fenêtre : un message est le seul moyen de dire pourquoi il s’arrête.
func avertir(message string) {
	texte, err := syscall.UTF16PtrFromString(message)
	if err != nil {
		return
	}
	titre, _ := syscall.UTF16PtrFromString("Ébauchoir")
	const iconeAvertissement = 0x30
	syscall.NewLazyDLL("user32.dll").NewProc("MessageBoxW").Call(0, uintptr(unsafe.Pointer(texte)), uintptr(unsafe.Pointer(titre)), iconeAvertissement)
}

// L’installateur travaille sans fenêtre, puis relance le programme sans rouvrir le navigateur : la page attend son retour.
func lancerInstalleur(chemin string) error {
	return exec.Command(chemin, "/S", "/MAJ").Start()
}

// Sans cela, chaque commande Git ouvrirait une fenêtre noire.
func sansFenetre(c *exec.Cmd) {
	const sansConsole = 0x08000000
	c.SysProcAttr = &syscall.SysProcAttr{HideWindow: true, CreationFlags: sansConsole}
}

func disques() []string {
	liste := []string{}
	for lettre := 'C'; lettre <= 'Z'; lettre++ {
		if d := string(lettre) + `:\`; estDossier(d) {
			liste = append(liste, d)
		}
	}
	return liste
}

// Un antivirus ou une synchronisation peut tenir le fichier un instant.
func remplacer(attente, complet string) error {
	var err error
	for range 10 {
		if err = os.Rename(attente, complet); err == nil {
			return nil
		}
		time.Sleep(50 * time.Millisecond)
	}
	return err
}
