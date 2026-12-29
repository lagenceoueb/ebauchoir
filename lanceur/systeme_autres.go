//go:build !windows

package main

import (
	"errors"
	"os"
	"os/exec"
)

func estCache(string) bool { return false }

func sansFenetre(*exec.Cmd) {}

// Le terminal affiche déjà le message.
func avertir(string) {}

func lancerInstalleur(string) error {
	return errors.New("la mise à jour se fait à la main sur ce système")
}

func disques() []string { return []string{"/"} }

func remplacer(attente, complet string) error { return os.Rename(attente, complet) }
