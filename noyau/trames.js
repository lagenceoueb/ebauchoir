/**
 * Les trames intégrées : elles servent quand le dossier choisi n’a pas les modèles de l’atelier.
 */
export const TRAMES = {
	nouvelle: `---
type: texte
titre: "{{texte}}"
etape: Fin à trouver
repos_jusqu_au:
passage:
objectif:
---

%% etape : Fin à trouver, Plan, Documentation, Premier jet, Repos, Reprise, Relecture, Publié. passage, pendant la reprise : Structure, Coupes, Point de vue, Phrase. %%

## La fin et l’effet

Qu’est-ce qui a changé entre le début et la fin ?

À décider

Que doit ressentir le lecteur en refermant le texte ?

À décider

Que comprend-il sans que le texte le dise ?

À décider

## La fiche

**Le concept** (l’idée de forme qui porte le texte) : à décider

**Narrateur (qui parle, à quelle personne)** : à décider

**Temps du récit** : à décider

**Voix** : à décider

**Ce qu’il perçoit** : à décider

**Ce qu’il ignore** : à décider

**Image d’ouverture** : à décider

**Image de fin** : à décider

**Longueur visée** : à décider

**Interdits** : à décider

## La reprise

- [ ] Structure
- [ ] Coupes
- [ ] Point de vue
- [ ] Phrase
`,
	article: `---
type: texte
forme: article
titre: "{{texte}}"
contexte:
etape: Fin à trouver
repos_jusqu_au:
passage:
objectif:
---

%% etape : Fin à trouver, Plan, Documentation, Premier jet, Repos, Reprise, Relecture, Publié. Pour un article, « Fin à trouver » veut dire que la thèse manque. %%

%% contexte : Billet, Carnet, Substack, Agence, Tutoriel, Page de vente ou Client. Il décide de la voix et de la longueur. %%

## La matière

%% Répondre avant de chercher des sources, pour que mon avis existe avant celui des autres. %%

Ce qui s’est passé, m’a agacé ou appris quelque chose :

À qui je le raconte :

Ce que j’en pense :

Le détail que je suis seul à connaître :

Ce que le lecteur saura ou fera à la fin :

## À vérifier

%% Ce que j’affirme sans en être sûr, et ce qui me ferait changer d’avis. Une fiche « Source » par réponse trouvée. %%

- [ ] 

## L’angle

**L’angle** (mon point de vue sur le sujet) : à décider

**Le concept** (l’idée de forme qui le porte) : à décider

**Ce que je laisse dehors** : à décider

## La thèse

%% Une phrase que l’on peut contester, appuyée par un fait. Pour un tutoriel : ce que le lecteur saura faire. %%

À décider

## Le plan

%% Trois à six lignes. Statut : vécu, calculé, sourcé ou à vérifier. Un fait à vérifier n’entre pas comme une certitude. %%

| Partie | Le fait qui l’appuie | Statut |
| --- | --- | --- |
|  |  |  |

## La reprise

- [ ] La thèse se comprend sans explication
- [ ] Structure
- [ ] Coupes
- [ ] Phrase
`,
	fond: `---
type: texte
forme: article de fond
titre: "{{texte}}"
contexte:
etape: Fin à trouver
repos_jusqu_au:
passage:
objectif:
---

%% etape : Fin à trouver, Plan, Documentation, Premier jet, Repos, Reprise, Relecture, Publié. Pour un article de fond, « Fin à trouver » veut dire que la thèse manque. %%

%% contexte : Billet, Carnet, Substack, Agence, Tutoriel, Page de vente ou Client. Il décide de la voix et de la longueur. %%

## La question

%% Celle à laquelle l’article répond. Une seule. Elle finit par un point d’interrogation. %%

À décider

## La matière

%% Répondre avant de chercher des sources, pour que mon avis existe avant celui des autres. %%

Ce qui s’est passé, m’a agacé ou appris quelque chose :

À qui je le raconte :

Ce que j’en pense :

Ce qui me ferait changer d’avis :

Le détail que je suis seul à connaître :

Ce que le lecteur saura ou fera à la fin :

## À vérifier

%% Les faits isolés : un chiffre, une date, une citation. Une question plus large devient une fiche « Recherche ». %%

- [ ] 

## L’angle

**L’angle** (mon point de vue sur le sujet) : à décider

**Le concept** (l’idée de forme qui le porte) : à décider

**Ce que je laisse dehors** : à décider

## La thèse

%% La réponse à la question, en une phrase que l’on peut contester. Elle peut changer pendant les recherches. %%

À décider

## L’objection

%% La plus forte, écrite comme la dirait celui qui la tient. %%

**L’objection** : à décider

**Qui la tient** : à décider

**Ce que je réponds** : à décider

## Le plan

%% Une ligne par partie. Statut : vécu, calculé, sourcé ou à vérifier. Un fait à vérifier n’entre pas comme une certitude. %%

| Partie | Ce qu’elle démontre | Recherche ou source | Statut |
| --- | --- | --- | --- |
|  |  |  |  |

## Avant d’écrire

%% Quand tout est coché, j’arrête de chercher. %%

- [ ] Chaque partie du plan a de quoi s’appuyer
- [ ] J’ai lu les sources que je vais citer
- [ ] L’objection a une réponse

## La reprise

- [ ] La thèse se comprend sans explication
- [ ] Chaque affirmation a sa source, ou dit qu’elle est un avis
- [ ] Structure
- [ ] Coupes
- [ ] Phrase
`,
	// Les fiches d’un article de fond.
	recherche: `---
type: recherche
etat: À chercher
reponse:
sources: []
---

# {{title}}

%% etat : À chercher, En cours, Répondue ou Sans réponse. reponse : une ligne, à la fin. sources : un lien par fiche de source. %%

## Avant de chercher

Ce que je crois :

Où chercher, avec quels mots :

## Ce que j’ai trouvé

%% Noter la source à chaque ligne. %%

Ce qui va dans mon sens :

Ce qui me contredit :

Ce qui reste incertain :

## Ma réponse

%% Fiches fermées, avec mes mots. « Je n’ai pas trouvé » est une réponse. %%
`,
	source: `---
type: source
etat: À lire
auteur:
date_source:
lien:
dit:
effet:
limite:
---

# {{title}}

%% etat : À lire, Lue ou Écartée. auteur : le nom avant le prénom, pour la liste des sources. dit : une ligne. effet : appuie, nuance ou contredit. limite : date, échantillon, pays, version. %%

Quoi y chercher :

Comment l’auteur le sait (mesure, enquête, témoignage, opinion) :

Son intérêt dans l’affaire :

La phrase qui me sert :

La phrase qui me gêne :

La citation à garder, courte, avec sa page :

## Ce que j’en retiens

%% Source fermée, avec mes mots. Rouvrir ensuite et corriger les erreurs de sens. %%
`,
	continuite: `---
type: continuité
texte: "{{texte}}"
a_jour_au: "{{date}}"
---

# Continuité

%% Une seule par nouvelle, à la racine de son dossier. La relire avant une scène, la compléter après. Y noter ce que le texte fixe, en peu de mots. Les personnages et les lieux ont leurs fiches. Les faits et les sources restent dans « Dossier ». %%

%% Écrire « ouvert » quand rien n’est décidé. Un choix qui change se corrige ici d’abord, puis dans les scènes. %%

## Dates et durées

| Quand | Ce qui arrive | Scène | État |
| --- | --- | --- | --- |
|  |  |  |  |

## Ce qui revient

%% Un objet, un geste, un son, un mot. Noter chaque passage : le détail doit rester le même, ou changer exprès. %%

| Détail | Scènes | Ce qui change à la dernière reprise |
| --- | --- | --- |
|  |  |  |

## Fixé en écrivant

%% Après chaque scène : ce qu’elle vient d’établir et que les suivantes doivent respecter. %%

| Scène | Ce qui est fixé |
| --- | --- |
|  |  |

## À trancher

- [ ] 
`,
	roman: `---
type: texte
forme: roman
titre: "{{texte}}"
etape: Fin à trouver
repos_jusqu_au:
passage:
objectif:
---

%% etape : Fin à trouver, Plan, Documentation, Premier jet, Repos, Reprise, Relecture, Publié. passage, pendant la reprise : Structure, Coupes, Point de vue, Phrase. %%

## Le roman en une phrase

%% Moins de quinze mots, sans nom de personnage. %%

À décider

## La fin et l’effet

Qu’est-ce qui a changé entre le début et la fin ?

À décider

Que doit ressentir le lecteur en refermant le livre ?

À décider

Que comprend-il sans que le texte le dise ?

À décider

## Les fils

%% Deux ou trois histoires qui avancent ensemble. Un fil sans fin est un fil à couper. %%

**Fil 1** (de quoi à quoi) : à décider

**Fil 2** (de quoi à quoi) : à décider

**Fil 3**, s’il existe : à décider

## La voix

**Le concept** (l’idée de forme qui porte le texte) : à décider

**Narrateur (qui parle, à quelle personne)** : à décider

**Temps du récit** : à décider

**Voix** : à décider

**Ce qu’il perçoit** : à décider

**Ce qu’il ignore** : à décider

**Interdits** : à décider

## Le cadre

**Époque, durée de l’histoire** : à décider

**Image d’ouverture** : à décider

**Image de fin** : à décider

**Longueur visée** : à décider

## La reprise

- [ ] Structure
- [ ] Coupes
- [ ] Point de vue
- [ ] Phrase
`,
	essai: `---
type: texte
forme: essai
titre: "{{texte}}"
etape: Fin à trouver
repos_jusqu_au:
passage:
objectif:
---

%% etape : Fin à trouver, Plan, Documentation, Premier jet, Repos, Reprise, Relecture, Publié. Pour un essai, « Fin à trouver » veut dire que la thèse manque. %%

## La question

%% Celle à laquelle l’essai répond. Une seule. %%

À décider

## La thèse

%% La réponse, en une phrase que l’on peut contester. %%

À décider

## Avant les sources

%% Répondre avant de lire les autres, pour que mon avis existe avant le leur. %%

**Ce que j’en pense aujourd’hui** : à décider

**Ce qui m’a mis sur cette question** : à décider

**Ce qui me ferait changer d’avis** : à décider

## Le lecteur

**À qui je m’adresse** : à décider

**Ce qu’il croit avant de lire** : à décider

**Ce qu’il saura ou pensera après** : à décider

## La voix

**Le concept** (l’idée de forme qui porte le texte) : à décider

**Je, nous, ou sans personne** : à décider

**Ton** : à décider

**Ce que je laisse dehors** : à décider

**Longueur visée** : à décider

## Le plan

%% Une ligne par chapitre. Un chapitre qui ne démontre rien est à couper ou à fondre dans un autre. %%

| Chapitre | Ce qu’il démontre | Sur quoi il s’appuie |
| --- | --- | --- |
|  |  |  |

## Les objections

%% La plus forte d’abord, écrite comme la dirait celui qui la tient. %%

| Objection | Qui la tient | Ce que je réponds, et dans quel chapitre |
| --- | --- | --- |
|  |  |  |

## La reprise

- [ ] La thèse se comprend sans explication
- [ ] Chaque chapitre la fait avancer
- [ ] Chaque affirmation a sa source, ou dit qu’elle est un avis
- [ ] Coupes
- [ ] Phrase
`,
	// Les fiches d’un roman.
	personnage: `---
type: personnage
role:
veut:
ignore:
change:
premiere_scene:
---

# {{title}}

## Ce qui le fait agir

Ce qu’il veut :

Ce qui l’en empêche :

Ce qu’il cache ou se cache :

## Ce que l’on voit et que l’on entend

%% Un détail précis pour chacun. Le reste s’invente en écrivant. %%

Un geste à lui :

Sa façon de parler (un mot qu’il dit, un mot qu’il ne dirait jamais) :

Un objet, un vêtement, une marque :

## Son temps

%% Les dates qui comptent dans l’histoire. Elles évitent les contradictions d’âge. %%

Né en :

Avant le début du roman :

## Son trajet

Au début :

À la fin :

La scène où il bascule :

## Le roman vu par lui

%% L’histoire racontée de son côté, en cinq lignes. Si elle n’existe pas, il est peut-être en trop. %%
`,
	lieu: `---
type: lieu
reel_ou_invente:
modele:
---

# {{title}}

%% Deux ou trois détails suffisent dans une scène. Noter ici de quoi choisir. %%

La lumière, selon l’heure :

Les bruits :

L’odeur, la matière sous la main :

Ce que l’on y fait, qui y vient :

Ce qui a changé entre le début et la fin du roman :

## Sources

%% Lien vers le dossier, ou « invention ». %%
`,
	// Celles d’une nouvelle. « Continuité » portait ces questions avant la version 0.19.0.
	personnage_de_nouvelle: `---
type: personnage
role:
veut:
ignore:
change:
premiere_scene:
---

# {{title}}

## Ce qui le fait agir

Ce qu’il veut :

Ce qui l’en empêche :

Ce qu’il cache ou se cache :

## Ce que l’on voit et que l’on entend

%% Un ou deux traits, toujours les mêmes. Le reste s’invente en écrivant. %%

Un geste à lui :

Sa façon de parler (un mot qu’il dit, un mot qu’il ne dirait jamais) :

Un objet, un vêtement, une marque :

## Ce qu’il sait

Ce qu’il perçoit :

Ce qu’il ignore, et jusqu’à quelle scène :

## Son temps

%% Les dates qui comptent dans l’histoire. Elles évitent les contradictions d’âge. %%

Né en, âge pendant le récit :

Avant le début du récit :

## Son trajet

Au début :

À la fin :

La scène où il bascule :

## Le récit vu par lui

%% L’histoire racontée de son côté, en cinq lignes. Si elle n’existe pas, il est peut-être en trop. %%
`,
	lieu_de_nouvelle: `---
type: lieu
reel_ou_invente:
modele:
---

# {{title}}

%% Deux ou trois détails suffisent dans une scène. Noter ici de quoi choisir. %%

La lumière, selon l’heure :

Les bruits :

L’odeur, la matière sous la main :

Ce que l’on y fait, qui y vient :

Ce qui ne change pas :

Ce qui change, et dans quelle scène :

## Sources

%% Lien vers le dossier, ou « invention ». %%
`,
	animation: `---
type: texte
forme: animation
titre: "{{texte}}"
etape: Fin à trouver
repos_jusqu_au:
passage:
---

%% etape : Fin à trouver, Plan, Documentation, Premier jet, Repos, Reprise, Relecture, Dessins, Assemblage, Publié. passage, pendant la reprise : Structure, Coupes, Phrase, Passage muet. %%

## L’histoire en une phrase

%% Qui veut quoi, et qu’est-ce qui l’en empêche ? S’il faut deux « et », il y a deux histoires. %%

À décider

## La fin et le message

**La dernière image** (qui est là, que fait-il) : à décider

**Ce qui a changé depuis la première image** : à décider

**Ce que le spectateur comprend sans que le texte le dise** : à décider

## La fiche

**Le concept** (l’objet, le geste ou la règle de dessin qui revient) : à décider

**Ce que l’histoire perdrait si elle était écrite** : à décider

**Narrateur (qui parle, ou l’image seule)** : à décider

**Ce qu’il voit** : à décider

**Ce qu’il ignore** : à décider

**Interdits** (un mot, un nom, une explication) : à décider

**Durée visée** : à décider

## Le plan

%% Quatre à six lignes, une par scène. Si l’histoire tient sans une scène, la retirer : ses dessins aussi étaient en trop. %%

| Scène | Qui est là | Le geste | Ce qui est différent à la fin |
| --- | --- | --- | --- |
|  |  |  |  |

## La reprise

- [ ] Structure
- [ ] Coupes
- [ ] Phrase
- [ ] Passage muet
`,
	// Les fiches d’une animation.
	dessin: `---
type: dessin
personnage:
pose:
fichier:
etat: À dessiner
scene:
---

# {{title}}

%% etat : Existe, À dessiner, Dessiné ou Assemblé. fichier : le nom du fichier du dessin. %%

Ce que le dessin doit montrer :
`,
	personnage_d_animation: `---
type: personnage
role:
veut:
ignore:
change:
premiere_scene:
---

# {{title}}

## Ce qui le fait agir

Ce qu’il veut :

Ce qui l’en empêche :

## Ce que l’on voit

%% Un ou deux traits, les mêmes sur chaque dessin. %%

Un geste à lui :

Un objet, un vêtement, une marque :

Son visage ou sa posture quand il a peur, quand il est surpris :

Les poses déjà dessinées :

## Son trajet

Au début :

À la fin :

La scène où il bascule :
`,
	lieu_d_animation: `---
type: lieu
reel_ou_invente:
modele:
---

# {{title}}

%% Deux ou trois détails suffisent dans un dessin. Noter ici de quoi choisir. %%

La lumière, selon l’heure :

Les détails à dessiner juste :

Ce qui ne change pas :

Ce qui change, et dans quelle scène :

## Sources

%% Lien vers le dossier, ou « invention ». %%
`,
};

/* Une scène d’animation : son script est un tableau, un écran par ligne. */
export const SCENE_D_ANIMATION = `---
type: scène
texte: "{{texte}}"
ordre:
duree:
etat: À écrire
personnages: []
lieu:
fil_1:
fil_2:
a_trancher:
dossier: []
---

## Le script

%% Un écran par ligne, un seul geste par écran. Douze mots au plus, affichés 6 à 8 secondes. Un écran muet dure moins. Le texte ne décrit pas ce que le dessin montre. %%

| N° | Texte à l’écran | Dessin et mouvement | Durée |
| --- | --- | --- | --- |
| 1 |  |  |  |
`;

/* L’en-tête d’une scène de roman. Son texte s’écrit au centre. */
export const SCENE_DE_ROMAN = `---
type: scène
chapitre:
ordre:
etat: À écrire
qui_percoit:
personnages: []
lieu:
moment:
fil_1:
fil_2:
fil_3:
a_trancher:
dossier: []
---
`;

/* L’en-tête d’une section d’essai. */
export const SECTION_D_ESSAI = `---
type: section
chapitre:
ordre:
etat: À écrire
idee:
a_trancher:
dossier: []
---
`;

/* Une question retirée des trames, que les « Continuité » déjà écrites posent encore. */
export const ANCIENNES_QUESTIONS = [ 'Ce que l’on voit de lui (un ou deux traits, toujours les mêmes) :' ];
