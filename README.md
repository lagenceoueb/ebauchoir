# Ébauchoir

*De Croisset à Médan, un atelier pour écrire*

Logiciel d’écriture polyvalent : nouvelles, articles, romans, essais, animations. Documentation et tableau blanc inclus. Compatible Markdown, options de synchronisation avec Obsidian, Quillpad et QuillNotePad.

Une fenêtre d’écriture dans votre navigateur. Elle lit les nouvelles, les articles, les romans, les essais et les animations de l’atelier, enregistre les textes en Markdown et le tableau blanc en .canvas. Elle exporte un tapuscrit DOCX, prépare les articles pour WordPress et les animations pour YouTube.

## Ce que l’on va faire

Installer Ébauchoir, choisir le coffre et le dossier, créer un texte d’essai et le retrouver dans Obsidian.

## Pourquoi

Une page seule n’a pas le droit d’enregistrer dans un dossier avec Firefox. Un lanceur le fait à sa place, sur l’ordinateur. Il ouvre la page dans le navigateur par défaut.

## Prérequis

- Windows, avec le fichier « Installer-Ebauchoir ». Ou macOS, ou Linux, avec l’archive qui correspond.
- À partir de la 0.7.1, une nouvelle version arrête celle qui était ouverte. Enregistrer d’abord le texte en cours, puis fermer l’ancien onglet.
- Sous macOS et Linux, l’archive extraite hors du coffre Obsidian : dans « Documents » par exemple.
- Une copie récente du coffre. L’outil est neuf et ouvre le vrai atelier.

## Comment

1. Sous Windows, double-cliquer sur « Installer-Ebauchoir ». La page s’ouvre dans le navigateur à la fin de l’installation. Sous macOS et Linux, extraire l’archive et ouvrir le dossier « Ebauchoir ».
2. Les fois suivantes, sous Windows, double-cliquer sur l’icône « Ébauchoir », sur le bureau ou dans le menu Démarrer. Sous macOS et Linux, double-cliquer sur « Ebauchoir » dans son dossier, et laisser la petite fenêtre ouverte pendant l’écriture.
3. Sans Obsidian, passer à l’étape suivante. Avec Obsidian, choisir le coffre au premier lancement, puis le dossier. Laisser cochées les cases « par défaut » pour retrouver ces choix la fois suivante. Cliquer sur « Voir mes textes ».
4. Cliquer sur « Créer un texte... », donner un titre et choisir le format.
5. Remplir la fiche qui s’affiche, en tout ou en partie. Créer ensuite une scène, ou cliquer sur « Chapô » pour un article.
6. Écrire. L’enregistrement se fait deux secondes après la dernière touche, ou avec Ctrl + S.
7. Pour passer à un autre texte, cliquer sur « Changer de texte », à côté du titre, choisir dans la liste, puis « Ouvrir ».
8. À la fin, cliquer sur « Changer de texte », sur « Aller à l’accueil », puis sur « Quitter ».

Sous Windows, fermer l’onglet n’arrête pas Ébauchoir : l’icône rouvre la page, « Quitter » arrête le programme.

À partir de la 0.14.0, l’accueil signale chaque nouvelle version publiée sur GitHub. Il pose la question toutes les six heures au plus : « Rechercher une mise à jour », en haut de l’écran, la pose tout de suite. Sous Windows, « Mettre à jour » enregistre les textes ouverts, télécharge l’installateur, compare son empreinte SHA-256 à celle que GitHub publie, puis l’installe. Sous macOS et Linux, un lien mène au téléchargement.

Pour mettre à jour à la main sous Windows, double-cliquer sur le nouveau fichier « Installer-Ebauchoir ». Il arrête l’ancienne version et la remplace. Les textes et les réglages ne bougent pas. Pour désinstaller : « Paramètres », « Applications », « Applications installées », « Ébauchoir ».

Le programme n’est pas signé : le système peut le bloquer au premier lancement. Sous Windows, cliquer sur « Informations complémentaires », puis « Exécuter quand même ». Sous macOS, ouvrir « Réglages Système », « Confidentialité et sécurité », puis « Ouvrir quand même ». L’archive Mac contient deux programmes : un pour les puces Apple, un pour les puces Intel. Sous Linux, si rien ne se passe, autoriser l’exécution dans les propriétés du fichier.

Le mode d’emploi s’affiche à l’ouverture. Pendant l’écriture, il reste accessible par le bouton du même nom.

Pour savoir à quoi sert un bouton, y laisser la souris ou y aller avec la touche Tab : une phrase s’affiche. N’importe quelle touche la referme.

## Où vont les textes

Le lanceur les écrit sur le disque, dans des fichiers Markdown. La page les affiche, elle ne garde rien. L’accueil montre l’adresse du dossier ouvert.

Sans Obsidian, ils vont dans « ebauchoir », à la racine du dossier personnel : `C:\Users\nom\ebauchoir` sous Windows, `/Users/nom/ebauchoir` sous macOS, `/home/nom/ebauchoir` sous Linux. Ébauchoir crée ce dossier au premier lancement et ne pose aucune question. Avec un coffre Obsidian, il demande où les ranger et propose « ebauchoir », dans l’atelier du coffre. Obsidian et Ébauchoir ouvrent alors les mêmes fichiers.

Chaque texte a son dossier, avec un nom simple : « L’été à Sète » devient `l-ete-a-sete`. Ce nom passe d’un système à l’autre sans erreur. L’outil affiche le vrai titre, lu dans la fiche. Le dossier reprend le modèle « Nouvelle à copier », « Roman à copier », « Essai à copier », « Article à copier », « Article de fond à copier » ou « Animation à copier », s’il se trouve dans « Modèles ».

Les textes déjà présents restent à leur place, gardent leur nom et figurent dans la liste, ceux de l’ancien sous-dossier « Outil d'écriture » compris. Un texte ouvert s’enregistre là où il est : essayer d’abord avec une copie de son dossier.

« Changer d’emplacement... », à l’accueil, sert à choisir un autre coffre, un autre dossier ou le nom du sous-dossier. Si le sous-dossier existe déjà, le renommer aussi dans Obsidian.

La liste des coffres vient du fichier où Obsidian la garde. Les choix par défaut sont dans « ebauchoir/reglages.json », dans le dossier de configuration de l’utilisateur (sous Windows : %AppData%). Une nouvelle version les retrouve.

## Continuer un texte sur un autre ordinateur

**Ce que l’on va faire.** Relier le dossier des textes à un dépôt Git, puis cliquer sur « Synchroniser » en arrivant et en partant.

**Pourquoi.** Le texte passe d’un ordinateur sans Obsidian à un autre qui a un coffre, et Git garde chaque version envoyée.

**Prérequis.** Git installé sur chaque ordinateur ([git-scm.com](https://git-scm.com/downloads)), et un dépôt privé et vide chez l’hébergeur de son choix.

**Comment.**

1. Sur le premier ordinateur, à l’accueil, cliquer sur « Relier à un dépôt Git... », coller l’adresse du dépôt, puis « Relier le dépôt ». L’hébergeur peut demander de se connecter. Git garde cet accès, Ébauchoir ne voit pas le mot de passe.
2. Écrire, puis cliquer sur « Synchroniser » avant de partir.
3. Sur le second, installer Ébauchoir, choisir le coffre s’il y en a un, et relier la même adresse. Les textes arrivent.
4. Ensuite, « Synchroniser » suffit, d’un côté comme de l’autre. Il reçoit d’abord, il envoie après.

Si le même passage a changé sur les deux ordinateurs, la version de celui où l’on se trouve reste en place. L’autre va dans « Versions », et l’outil le dit. Pour le tableau blanc, un fichier entier l’emporte de la même façon.

Dans un coffre, seul le sous-dossier des textes est relié : le reste du coffre n’entre pas dans le dépôt. Les liens et les cartes du tableau blanc suivent le texte à sa nouvelle place.

## Avec QuillNotePad

Une note prise dans QuillNotePad peut rejoindre la documentation d’un texte. Dans QuillNotePad, ajouter le dossier du texte dans « Autre dossier », avec `Dossier` comme sous-dossier des nouveaux fichiers. Une note qui y est rangée s’affiche ensuite dans « Documentation ». QuillNotePad 1.0.0 n’affiche pas les scènes déjà écrites.

## Ce que le lanceur peut faire

Il lit et écrit dans les dossiers choisis avec « Changer d’emplacement... ». Pour ce choix, il montre à la page le nom des dossiers de l’ordinateur. Il lit aussi, sans pouvoir les modifier, les notes du coffre qui contient ce dossier. Il ne supprime aucun texte. Il répond seulement à sa propre page, sur cet ordinateur, et refuse les autres sites. Il n’envoie rien des textes sur Internet, sauf les mots cherchés, vers les sites cochés, quand on clique sur « Chercher sur ces sites », et les textes eux-mêmes, si leur dossier est relié à un dépôt Git, quand on clique sur « Synchroniser ». À l’accueil, il demande à GitHub le numéro de la dernière version, au plus toutes les six heures.

S’il s’arrête pendant l’écriture, le texte reste dans la page. Relancer Ébauchoir, fermer la nouvelle page, revenir à la première et enregistrer avec Ctrl + S.

## Remplir la fiche

Un texte neuf s’ouvre sur sa trame : la fin et l’effet, le narrateur, la voix, ou la thèse et le plan pour un article. Un texte sans scène s’ouvre aussi sur sa fiche. La colonne de gauche, sous « Préparation », donne le nombre de réponses qui manquent.

Les réponses vont dans « Fiche du texte.md » et « Continuité.md ». Un champ vidé redevient « à décider ». Les consignes de la note sont gardées.

Si le dossier choisi n’a pas les modèles de l’atelier, l’outil utilise sa propre trame.

## Ce que fait chaque geste

« Rang », « Monter », « Descendre », « Placer dans le plan » et « Retirer du plan » changent la propriété « ordre » des scènes. Glisser une scène dans le plan, avec la souris, fait la même chose. Le nom des fichiers ne bouge pas.

Un déplacement renumérote toutes les scènes situées entre le départ et l’arrivée. L’outil les vérifie avant d’écrire : si l’une d’elles a changé ailleurs, il relit le plan et n’en modifie aucune.

« État » change la propriété « etat » : « À écrire », « En cours », « Écrit » ou « Relu ». Dans Obsidian, un tableau « Suivi » créé avant la version 0.19.0 n’a pas de colonne « Relu » : l’ajouter sous « Écrit », dans « groupOrder ».

« Mettre en chute » copie le passage sélectionné dans « Chutes », puis le retire de la scène. Ctrl + Z le remet.

« Versions » reçoit une copie de chaque scène avant la première modification de la séance. Ces copies sont en .txt, pour que les tableaux d’Obsidian les ignorent.

Si une scène a changé dans Obsidian pendant l’écriture, la page demande quel texte garder. L’autre va dans « Versions ».

## L’objectif et les signes du jour

« Objectif », en haut de la fiche du texte, écrit la propriété « objectif » : `objectif: 12000`. Elle se modifie aussi dans Obsidian. La barre compte les scènes du plan, espaces comprises. Pour un roman ou un essai, l’objectif porte sur le texte entier.

« Aujourd’hui » compare le texte à ce qu’il était à sa première ouverture de la journée. Ce compte baisse quand on coupe. Il reste dans le navigateur de cet ordinateur : ce qui a été écrit sur un téléphone avant cette ouverture n’y figure pas.

## Les personnages et les lieux

Une nouvelle, un roman et une animation ont des fiches dans « Personnages » et « Lieux ». La scène garde un lien vers elles, dans « personnages » et « lieu ». Les dossiers se créent avec la première fiche.

Dans une nouvelle créée avant la version 0.19.0, « Continuité » garde ses rubriques « Personnages » et « Lieux ». Choisir alors un seul endroit pour chaque information.

## Garder des passages

Dans la documentation, sélectionner une phrase d’une note, ajouter une remarque si besoin, puis cliquer sur « Garder ce passage ». Le surlignage revient à chaque lecture dans Ébauchoir. La note d’origine n’est pas modifiée.

Les passages vont dans « Passages, » suivi du titre du document, une note par document. Elle est dans « Dossier », ou dans « Sources » pour un article ou un essai. Chaque passage est une citation Markdown (>), et la remarque est le texte en dessous. Cette note se corrige aussi dans Obsidian. Sa propriété « document » porte le lien vers l’original.

« Mettre dans le texte », ou « Citer », écrit le passage au curseur. Son origine suit : une note de bas de page dans un essai ou un article de fond, un lien dans un article si le document a une adresse, un commentaire %% %% dans un récit.

« Retirer » enlève le passage et en laisse une copie dans « Versions ».

Si le document change, un passage qui n’y figure plus reste gardé, et la page le signale. Si la même phrase revient plusieurs fois dans un document, seule la première est surlignée. Une page web ou un PDF ouvert dans un autre onglet ne se surligne pas encore : coller l’extrait dans « Créer une fiche », puis le garder depuis cette fiche.

## Écrire un roman

Un texte est un roman quand sa fiche porte « forme: roman ». Le plan range alors les scènes par chapitre, d’après deux propriétés de leur en-tête : « chapitre », puis « ordre », qui repart de 1 à chaque chapitre.

Le chapitre s’écrit « 3 », « 3. La haie » ou « Prologue ». Un prologue passe avant les numéros, un épilogue après. « Modifier le chapitre » change le titre, le numéro ou la place : l’outil réécrit la propriété « chapitre » de toutes les scènes concernées.

Sur le tableau blanc, chaque chapitre a son étage. Une scène qui change de chapitre y emporte ses cartes, sauf si vous les avez déplacées. Un chapitre qui change de place garde son étage : les flèches donnent l’ordre de lecture.

Le tapuscrit commence chaque chapitre sur une page neuve. « Chapitres », dans la fenêtre d’export, permet d’en sortir un seul.

## Écrire un essai

Ses textes sont dans « Sections », avec les mêmes propriétés « chapitre » et « ordre » que les scènes d’un roman. « idee » dit ce que la section démontre. Les sources sont dans « Sources », comme pour un article.

« Citer » écrit une note en ligne, que lit aussi Obsidian : `^[[[Nom de la fiche]], p. 12]`. À l’export, l’outil remplace le lien par l’auteur, le titre et la date de la fiche. Les notes numérotées de Markdown, `[^1]` et `[^1]: texte`, sortent aussi en bas de page.

La bibliographie suit l’ordre alphabétique du champ « Auteur » : y écrire le nom avant le prénom. Les notes ne comptent pas dans le nombre de signes.

## Écrire un article

L’article tient dans une seule note, « Article.md ». Une ligne qui commence par `##` ouvre une partie. Le plan suit les intertitres et donne le nombre de signes de chaque partie. « Contexte » et « Étape » changent la fiche du texte : le tableau « Textes » d’Obsidian les lit.

Chaque source est une fiche du dossier « Sources ». « Citer » pose un lien vers sa page, à l’endroit du curseur ; si des mots sont sélectionnés, le lien se pose sur eux. Ses champs (auteur, date, ce qu’elle dit, effet, limite) se remplissent à droite.

« Sortir pour le blog... » retire les commentaires et les liens internes, puis corrige la typographie. « Copier pour WordPress » met l’article dans le presse-papiers, avec ses intertitres et ses liens. « Enregistrer en Markdown » écrit un fichier dans « Sorties ». Les images du coffre ne suivent pas. Rien n’est publié.

## Écrire un article de fond

Un article devient un article de fond quand sa fiche porte « forme: article de fond ». Le texte reste dans une seule note, « Article.md », et le dossier « Recherches » s’ajoute à côté.

Une recherche est une question. Sa fiche dit ce que l’on croit avant de chercher, ce que l’on trouve pour et contre, puis la réponse. Son état (« À chercher », « En cours », « Répondue », « Sans réponse ») s’affiche dans la colonne de gauche.

Les sources vont dans « Sources ». La recherche garde un lien vers elles, dans la propriété « sources ». Quand une recherche est ouverte, une source créée ou trouvée hors du coffre peut s’y rattacher. « Rattacher » et « Détacher » changent ce lien plus tard.

« Citer » écrit une note en ligne, comme dans un essai. « Sortir pour le blog... » numérote les notes, les place à la fin avec un lien de retour, puis ajoute la liste des sources. Avant la copie, la fenêtre signale les recherches encore ouvertes, les sources citées à lire et celles qui n’ont pas d’auteur.

## Écrire une animation

Un texte est une animation quand sa fiche porte « forme: animation ». Il s’écrit par scènes. Le script d’une scène est un tableau Markdown, avec une colonne « Durée » : `6`, `6 s`, `6,5 s`, `1:10` ou `1 min 10 s`. Une fourchette comme « 6 à 8 s » ne se lit pas.

La durée visée s’écrit dans la fiche du texte. Quand tous les écrans d’une scène ont une durée, l’outil en écrit la somme dans la propriété « duree » de la scène, en secondes : le tableau « Suivi » d’Obsidian l’additionne. Avant cela, « duree » sert d’estimation et l’outil ne la change pas.

Chaque dessin est une fiche de « Dessins ». Sa propriété « scene » le relie à sa scène, « etat » vaut « Existe », « À dessiner », « Dessiné » ou « Assemblé », « fichier » donne le nom du fichier.

« Sortir pour YouTube... » copie ou enregistre deux textes : les notes « Sourcé » de « Dossier », avec leur source, et la transcription. Si un écran n’a pas de durée, la transcription sort sans minutage. Ce format n’a pas de tapuscrit.

Dans Obsidian, un tableau « Textes » créé avant la version 0.20.0 cache une animation à l’étape « Dessins » ou « Assemblage » : ajouter ces deux étapes sous « Relecture », dans « groupOrder ».

## La documentation

Le bouton « Documentation » cherche dans toutes les notes du coffre, sans tenir compte des accents ni des majuscules. « Parcourir le coffre » suit les dossiers. La note s’affiche à côté du texte et ne s’y modifie pas : elle se corrige dans Obsidian.

« Rattacher à ce texte » garde la note sous la main pour tout le texte. « Rattacher à cette scène » la montre aussi dans les repères de cette scène. « Poser sur le tableau blanc » ajoute une carte qui affiche la note. L’outil écrit un lien Obsidian, dans « documentation » (fiche du texte) ou « dossier » (scène). Une note renommée dans Obsidian garde son lien si Obsidian met les liens à jour ; sinon l’outil écrit qu’elle est introuvable.

La recherche passe les dossiers cachés, « Modèles », « Versions » et « Sorties ». Si le dossier ouvert n’est pas dans un coffre Obsidian, elle se limite à ce dossier.

« Chercher hors du coffre » lance les mots de la recherche sur les sites cochés. Le lanceur lit les résultats de Gallica, de HAL, de Wikipédia, du catalogue de la BnF et de theses.fr, dix au plus par site. Chaque résultat coché devient une note « À vérifier », avec son titre, son auteur, sa date, son lien et le résumé donné par le site. Persée, Isidore et OpenEdition s’ouvrent dans un onglet. Gallica accepte dix recherches par minute.

« Créer une fiche... » garde ce qui a été trouvé dans un onglet : titre, auteur, lien ou cote, extrait, ce que l’on en retient, état. La fiche va dans « Dossier », et peut se rattacher à la scène ouverte. Pour un article, elle suit le modèle « Source » et va dans « Sources ».

## Le tableau blanc

Le bouton « Tableau blanc » affiche en entier le fichier .canvas du texte. C’est un format ouvert, JSON Canvas : Obsidian lit et modifie le même fichier. « Mettre à côté du texte » le garde près du texte, et l’outil s’en souvient. « Fermer le tableau » le range.

Le tableau blanc se construit pendant l’écriture. Une scène créée, un fil, un point à trancher, une note de « Dossier » ou une note rattachée reçoit sa carte au moment de l’enregistrement. Pour un article : la thèse, les intertitres et les sources. Un fil corrigé corrige sa carte, un point à trancher effacé retire la sienne, les flèches suivent l’ordre du plan.

Une carte déplacée reste où elle est. Une carte dont le texte a été modifié sur le tableau blanc n’est plus réécrite. Une carte supprimée ne revient pas, sauf avec « Ajouter ce qui manque ». Pour s’en souvenir, l’outil tient « Suivi du tableau blanc.json » à côté du tableau. Dans les textes commencés avant la version 0.12.1, ces fichiers gardent leur ancien nom, « Suivi du mur.json » et « Mur, titre.canvas ». Sur un tableau blanc composé ailleurs, seules les nouveautés s’ajoutent.

Le premier tableau blanc se crée à la première modification du texte. Un tableau blanc effacé dans le dossier n’est pas recréé sans demande.

Glisser une carte la déplace. Un groupe emporte les cartes posées dedans. Un double-clic ouvre la scène ou modifie la carte. « Relier » trace un lien de la carte choisie vers la suivante. « Supprimer » retire une carte du tableau blanc, jamais le fichier de la scène.

Déplacer une scène sur le tableau blanc ne change pas son rang dans le plan.

## Comment le texte devient un tapuscrit

Chaque ligne non vide est un paragraphe. Un tiret en début de ligne devient un tiret de dialogue. Une ligne `***` sépare deux passages. L’italique et le gras sont gardés.

Les commentaires %% et les propriétés sont retirés. Les espaces insécables, les apostrophes et les points de suspension sont corrigés dans le DOCX seulement : le Markdown reste tel qu’il a été écrit.

## Ce qui manque

La relecture, le scénario, l’adaptation et la réécriture. Le téléphone aussi. Pour un PDF, ouvrir le DOCX et l’enregistrer en PDF.

## Pour le code

Les dessins de « fenetre/dessins » sont de JmS et portent sa signature. Ils sont décoratifs : un lecteur d’écran les passe.

« noyau » lit et écrit les textes, « fenetre » les affiche, « lanceur » (en Go) sert la page et touche aux fichiers. Aucune dépendance.

`node construire.mjs` prépare dans « sorties » l’installateur Windows et les archives Mac et Linux. Il faut Node.js, Go, NSIS et la commande zip. L’installateur est décrit dans « installateur/ebauchoir.nsi ». `node --test essais/noyau.test.mjs` vérifie le noyau, `go test` (dans « lanceur ») la lecture des sites. Les essais de la page (« fenetre.mjs », « mur.mjs », « atelier.mjs », « article.mjs », « fiche.mjs » et « documentation.mjs », « suivi.mjs », « roman.mjs », « essai.mjs », « fond.mjs » et « luminosite.mjs », « ecran.mjs », « plan.mjs », « animation.mjs », « bulle.mjs ») demandent aussi Playwright. « deuxpostes.mjs » fait passer un texte entre deux ordinateurs et demande Git en plus.

Pour publier une version, changer son numéro dans « package.json » et la décrire dans « JOURNAL.md », puis fusionner dans « main ». « .github/workflows/publier.yml » lance les essais du noyau et du lanceur, construit les fichiers et crée la publication, étiquette comprise.

## Licence

Copyright (C) 2026 Jm Silone.

Le code d’Ébauchoir est un logiciel libre, sous licence GNU GPL version 3. Le texte complet est dans le fichier « LICENSE ». Il est fourni sans aucune garantie.

Les dessins du dossier « fenetre/dessins » sont exclus de cette licence : tous droits réservés, JmS. Pour distribuer une version modifiée, il faut les retirer ou demander l’accord de leur auteur.
