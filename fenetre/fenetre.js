/**
 * La fenêtre d’écriture : elle affiche un Projet et lui transmet les gestes.
 */
import { compterCommentaires, decouper, proprietes, sansCommentaires } from '../noyau/lire.js';
import { compter } from '../noyau/texte.js';
import { tapuscrire } from '../noyau/tapuscrit.js';
import { expliquer, suivreExplications } from './bulle.js';
import { ajuster, dessinerFiche } from './fiche.js';
import { suivreGlisser } from './glisser.js';
import { Documentation } from './documentation.js';
import { MurAffiche } from './mur.js';
import { compterChamps, ecrireFiche, lireFiche } from '../noyau/fiche.js';
import { enHtml, enMarkdown, parties } from '../noyau/article.js';
import { intituler, lireChapitre } from '../noyau/roman.js';
import { bibliographie, citations, deployer, ecrireCitation } from '../noyau/essai.js';
import { compterJour, lireObjectif } from '../noyau/objectif.js';
import { SIGNES_DESCRIPTION, direDuree, dureeDe, dureeVisee, ecransDe, estScript, lireEcrans, listerFaits, remarquesEcrans, transcrire } from '../noyau/animation.js';
import { enUneLigne } from '../noyau/passages.js';
import { Conflit, Projet, creerTexte, modele, trouverTextes } from '../noyau/projet.js';
import { arreter, choisirDossier, choisirEmplacement, dossiersDuCoffre, emplacements, etatDepot, etatRelais, installerVersion, lireNote, listerNotes, parcourir, relierDepot, synchroniserDepot, versionPubliee } from '../noyau/relais.js';

const ETATS = [ 'À écrire', 'En cours', 'Écrit', 'Relu' ];
const PASTILLES = { 'À écrire': 'vide', 'En cours': 'moitie', Écrit: 'pleine', Relu: 'relue' };
// L’export « terminées » prend ces deux états.
const TERMINES = [ 'Écrit', 'Relu' ];
const DELAI = 2000;
const CONTEXTES = [ 'Billet', 'Carnet', 'Substack', 'Agence', 'Tutoriel', 'Page de vente', 'Client' ];
const ETAPES = [ 'Fin à trouver', 'Plan', 'Documentation', 'Premier jet', 'Repos', 'Reprise', 'Relecture', 'Publié' ];
const ETAPES_ANIMATION = [ ...ETAPES.slice( 0, -1 ), 'Dessins', 'Assemblage', 'Publié' ];
const ETATS_DESSIN = [ 'Existe', 'À dessiner', 'Dessiné', 'Assemblé' ];
const EFFETS_POSSIBLES = [ 'appuie', 'nuance', 'contredit' ];
const FAITS = [ 'À vérifier', 'Sourcé', 'À trancher' ];
const ETATS_RECHERCHE = [ 'À chercher', 'En cours', 'Répondue', 'Sans réponse' ];
// Ce que montre le tableau de suivi du texte, dans Obsidian.
const EN_BREF = {
	Personnages: [ [ 'role', 'Rôle' ], [ 'veut', 'Ce qu’il veut, en quelques mots' ], [ 'ignore', 'Ce qu’il ignore' ], [ 'change', 'Ce qui change pour lui' ], [ 'premiere_scene', 'Première scène' ] ],
	Lieux: [ [ 'reel_ou_invente', 'Réel ou inventé' ], [ 'modele', 'Modèle' ] ],
	Recherches: [ [ 'etat', 'État', ETATS_RECHERCHE ], [ 'reponse', 'Réponse, en une ligne' ] ],
	Dessins: [ [ 'etat', 'État', ETATS_DESSIN ], [ 'scene', 'Scène', () => projet.scenes.map( ( s ) => projet.lienScene( s.nom ) ) ], [ 'personnage', 'Personnage', () => projet.fichesDe( 'Personnages' ).map( ( f ) => `[[${ f.titre }]]` ) ], [ 'pose', 'Pose' ], [ 'fichier', 'Fichier du dessin' ] ],
};
const NOUVEAU = '\u0000nouveau';
const LECTURES = [ 'À lire', 'Lue', 'Écartée' ];
const $ = ( id ) => document.getElementById( id );
const nombre = ( n ) => n.toLocaleString( 'fr-FR' );
const pluriel = ( n, mot ) => `${ nombre( n ) } ${ mot }${ n > 1 ? 's' : '' }`;

let outil = 'ebauchoir';
let racine = null;
let atelier = false;
let parDefaut = null;
let projet = null;
let ouverte = null;
// La fiche ouverte, découpée en champs.
let morceaux = [];
let propriete = 0;
// Champs de repères tapés, pas encore enregistrés.
const enAttente = new Set();
const enNote = () => Boolean( ouverte?.startsWith( '/' ) );
/* Une fiche et le script d’une animation se remplissent champ par champ. */
const enFormulaire = () => Boolean( ouverte ) && ( enNote() || projet.animation );
let modifiee = false;
// Le dossier du texte ouvert, depuis la racine.
let cheminOuvert = '';
let trouves = [];
let minuteur = 0;
let mur = null;
let attenteMur = 0;
let conflitDuMur = false;
// Chapitres repliés dans le plan.
let replies = new Set();
let chapitreModifie = null;
let genreFiche = '';
let sceneDuDessin = '';
let file = Promise.resolve();

/* Les écritures passent l’une après l’autre. */
function enFile( action ) {
	const suite = file.then( action );
	file = suite.catch( () => {} ).finally( prevoirMur );
	return suite;
}

/* Après une écriture, le mur suit ce que le texte a gagné. */
function prevoirMur() {
	clearTimeout( attenteMur );
	if ( mur?.aSuivre || ( mur && enCote() ) ) {
		attenteMur = setTimeout( suivreMur, 300 );
	}
}

async function suivreMur() {
	clearTimeout( attenteMur );
	const actuel = mur;
	const suite = file.then( async () => {
		if ( ! actuel || actuel !== mur ) {
			return;
		}
		if ( ! mur.aSuivre ) {
			// Le texte seul a changé : la carte de la scène se met à jour.
			if ( enCote() ) {
				await mur.rafraichir();
			}
			return;
		}
		const neuf = ! mur.nom;
		const ajoutees = await mur.construire( { creer: true } );
		if ( ajoutees ) {
			$( 'annonce' ).textContent = `Tableau blanc : ${ ajoutees } carte${ ajoutees > 1 ? 's ajoutées' : ' ajoutée' }`;
		}
		return neuf && ajoutees > 0;
	} );
	file = suite.catch( () => {} );
	try {
		if ( await suite && murOuvert() ) {
			await mur.montrer();
		}
	} catch ( erreur ) {
		$( 'alerte' ).textContent = `Le tableau blanc n’a pas suivi. Votre texte est enregistré. Ouvrez le tableau pour recommencer. (${ erreur.message })`;
	}
}

function element( balise, texte = '', classe = '' ) {
	const e = document.createElement( balise );
	e.textContent = texte;
	if ( classe ) {
		e.className = classe;
	}
	return e;
}

/* Un essai a des sections là où un récit a des scènes. Les deux mots sont féminins. */
const dire = ( t ) => projet?.essai ? t.replace( /scène/g, 'section' ).replace( /Scène/g, 'Section' ) : t;

/* Dit aussi « section » dans les textes fixes de la page, sauf dans le mode d’emploi. */
const textesFixes = new Map();
function direPartout() {
	if ( ! textesFixes.size ) {
		for ( const zone of document.querySelectorAll( '#atelier, #explications, dialog:not(#dialogue-guide)' ) ) {
			const marche = document.createTreeWalker( zone, NodeFilter.SHOW_TEXT );
			while ( marche.nextNode() ) {
				if ( /scène/i.test( marche.currentNode.data ) ) {
					textesFixes.set( marche.currentNode, marche.currentNode.data );
				}
			}
		}
	}
	for ( const [ noeud, texte ] of textesFixes ) {
		noeud.data = dire( texte );
	}
}

/* Écran : page claire et plein écran, sauf choix contraire gardé par le navigateur. */

function choixGarde( cle ) {
	try {
		return localStorage.getItem( cle );
	} catch {
		return null;
	}
}

function garderChoix( cle, valeur ) {
	try {
		localStorage.setItem( cle, valeur );
	} catch {}
}

/* Luminosité : cinq tons, choisis à l’accueil ou au-dessus du texte. */
const tons = [ ...document.querySelectorAll( '.tons input' ) ];

function changerTheme( voulu ) {
	const theme = tons.some( ( t ) => t.value === voulu ) ? voulu : 'clair';
	document.documentElement.dataset.theme = theme;
	for ( const ton of tons.filter( ( t ) => t.value === theme ) ) {
		ton.checked = true;
		ton.closest( '.tons' ).querySelector( '.nom' ).textContent = ton.parentElement.title;
	}
}
changerTheme( choixGarde( 'theme' ) );
for ( const ton of tons ) {
	ton.addEventListener( 'change', () => {
		changerTheme( ton.value );
		garderChoix( 'theme', ton.value );
	} );
}

function changerPoints( oui ) {
	document.documentElement.dataset.points = oui ? 'oui' : 'non';
	$( 'points' ).setAttribute( 'aria-pressed', String( oui ) );
}
changerPoints( choixGarde( 'points' ) !== 'non' );
$( 'points' ).addEventListener( 'click', () => {
	const oui = document.documentElement.dataset.points !== 'oui';
	changerPoints( oui );
	garderChoix( 'points', oui ? 'oui' : 'non' );
} );

/* Le navigateur ne l’accepte qu’à la suite d’un clic ou d’une touche. S’il refuse, la page reste comme elle est. */
async function pleinEcran() {
	if ( document.fullscreenEnabled && ! document.fullscreenElement ) {
		await document.documentElement.requestFullscreen( { navigationUI: 'hide' } ).catch( () => {} );
	}
}

/* À l’ouverture d’un texte, sauf si l’auteur a quitté le plein écran par le bouton. */
const ouvrirEnGrand = () => choixGarde( 'plein-ecran' ) === 'non' ? null : pleinEcran();

$( 'plein-ecran' ).hidden = ! document.fullscreenEnabled;
$( 'plein-ecran' ).addEventListener( 'click', async () => {
	const sortir = Boolean( document.fullscreenElement );
	garderChoix( 'plein-ecran', sortir ? 'non' : 'oui' );
	await ( sortir ? document.exitFullscreen() : pleinEcran() );
} );
document.addEventListener( 'fullscreenchange', () => $( 'plein-ecran' ).setAttribute( 'aria-pressed', String( Boolean( document.fullscreenElement ) ) ) );

/* Accueil */

async function recevoir( dossier ) {
	$( 'accueil-erreur' ).textContent = '';
	$( 'choix' ).hidden = true;
	const textes = await trouverTextes( dossier, outil );
	racine = dossier;
	atelier = dossier.atelier || !! await modele( dossier );
	$( 'lieu-ouvert' ).textContent = `Dossier ouvert : ${ dossier.complet }`;
	$( 'lieu-ouvert' ).hidden = false;
	$( 'revenir' ).hidden = ! parDefaut || parDefaut.id === dossier.id;
	montrerDepot();
	if ( textes.length === 1 && ! atelier && ! dossier.maison ) {
		await ouvrirTexte( textes[ 0 ] );
		return;
	}
	listerTextes( textes );
	$( 'choix' ).hidden = false;
	$( textes.length ? 'choix-texte' : 'nouveau-texte' ).focus();
}

/* Les textes, rangés par dossier, dans la liste de l’accueil et dans celle de « Changer de texte ». */
function listerTextes( textes ) {
	const groupes = [ ...new Set( textes.map( ( t ) => t.outil ) ) ].map( ( nom ) => [ nom || racine.name, textes.filter( ( t ) => t.outil === nom ) ] );
	for ( const liste of [ $( 'choix-texte' ), $( 'dx-texte' ) ] ) {
		const choisi = liste.value || cheminOuvert;
		liste.replaceChildren( ...groupes.map( ( [ nom, ranges ] ) => {
			const groupe = element( 'optgroup' );
			groupe.label = nom;
			groupe.append( ...ranges.map( ( t ) => new Option( projet && t.chemin === cheminOuvert ? `${ t.titre } (ouvert)` : t.titre, t.chemin ) ) );
			return groupe;
		} ) );
		if ( textes.some( ( t ) => t.chemin === choisi ) ) {
			liste.value = choisi;
		}
	}
	$( 'choix-liste' ).hidden = ! textes.length;
	$( 'choix-vide' ).hidden = textes.length > 0;
	trouves = textes;
}

$( 'choix-ouvrir' ).addEventListener( 'click', () => {
	const t = trouves.find( ( x ) => x.chemin === $( 'choix-texte' ).value );
	ouvrirEnGrand();
	essayer( () => ouvrirTexte( t ) );
} );

/* Au retour sur la page, un texte ajouté ou retiré dans Obsidian change la liste. */
window.addEventListener( 'focus', async () => {
	const visible = () => $( 'dialogue-textes' ).open || ! projet && ! $( 'choix' ).hidden;
	if ( ! visible() ) {
		return;
	}
	const dossier = racine;
	const textes = await trouverTextes( dossier, outil ).catch( () => null );
	const chemins = ( liste ) => JSON.stringify( liste.map( ( t ) => [ t.chemin, t.titre ] ) );
	if ( textes && dossier === racine && visible() && chemins( textes ) !== chemins( trouves ) ) {
		listerTextes( textes );
	}
} );

async function essayer( action ) {
	try {
		await action();
	} catch ( erreur ) {
		$( 'accueil-erreur' ).textContent = `Le dossier ne s’ouvre pas. Vérifiez qu’il existe encore, puis choisissez-le de nouveau. (${ erreur.message })`;
	}
}

async function ouvrirTexte( { dossier, chemin }, neuf = false ) {
	const texte = new Projet( dossier, chemin );
	const base = racine;
	texte.lireAilleurs = ( lien ) => lireNote( base, texte.actuel( lien ) );
	texte.lieuCoffre = [ base.coffre ?? '', chemin ].filter( Boolean ).join( '/' );
	await texte.charger();
	const remise = await remettreLiens( texte, base );
	projet = texte;
	cheminOuvert = chemin;
	documentation.vider();
	viderFiche();
	mur = new MurAffiche( projet, HOTE );
	montrerMur( '' );
	$( 'alerte' ).textContent = remise;
	montrerDepot();
	ouverte = null;
	modifiee = false;
	$( 'accueil' ).hidden = true;
	for ( const e of document.querySelectorAll( '.recit-seul' ) ) {
		e.hidden = projet.article;
	}
	for ( const e of document.querySelectorAll( '.article-seul' ) ) {
		e.hidden = ! projet.article;
	}
	for ( const [ classe, oui ] of [ [ 'fiction-seule', projet.recit ], [ 'essai-seul', projet.essai ], [ 'fond-seul', projet.fond ], [ 'animation-seule', projet.animation ], [ 'notes-seul', projet.avecNotes ], [ 'chapitres-seul', projet.parChapitres ], [ 'sources-seul', projet.avecSources ] ] ) {
		for ( const e of document.querySelectorAll( `.${ classe }` ) ) {
			e.hidden = ! oui;
		}
	}
	direPartout();
	$( 'exporter' ).classList.toggle( 'principal', ! projet.article );
	// Un script en tableau ne fait pas un tapuscrit.
	$( 'exporter' ).hidden = projet.animation;
	$( 'texte-nom' ).textContent = projet.article ? 'Texte de l’article' : dire( 'Texte de la scène' );
	$( 'mur-vide-aide' ).textContent = projet.fond ? 'Il se construit avec votre article : la thèse, les parties, les recherches et leurs sources.' : projet.article ? 'Il se construit avec votre article : la thèse, les parties, les sources.' : projet.essai ? 'Il se construit avec votre essai : la thèse, les chapitres, les sections, les sources qu’elles citent.' : projet.animation ? 'Il se construit avec vos scènes, leurs dessins, leurs points à trancher et vos notes.' : 'Il se construit avec vos scènes, leurs fils, leurs points à trancher et vos notes.';
	$( 'guide-place' ).append( $( 'guide' ) );
	$( 'atelier' ).hidden = false;
	const premiere = projet.placees.find( ( s ) => s.p.etat === 'En cours' ) ?? projet.placees[ 0 ];
	// Un long roman s’ouvre sur le seul chapitre en cours.
	replies = new Set( projet.placees.length > 30 ? projet.chapitres.filter( ( c ) => ! c.scenes.includes( premiere ) ).map( ( c ) => c.cle ) : [] );
	const commence = premiere && ! neuf && ( ! projet.article || sansCommentaires( premiere.corps ).trim() );
	afficher();
	// Tant que rien n’est écrit, le texte s’ouvre sur sa trame à remplir.
	if ( ! commence && projet.nomFiche ) {
		montrerScene( projet.nomFiche );
		entrerDansFiche();
	} else if ( premiere ) {
		montrerScene( premiere.nom );
		ecrireIci();
	} else {
		$( projet.nomFiche ? 'nouvelle-scene' : 'creer-fiche' ).focus();
	}
	// Avant toute écriture : ce que l’auteur a laissé hors d’un mur existant n’y sera pas ajouté.
	const actuel = mur;
	enFile( () => actuel.adopter() ).catch( alerter );
	if ( coteGarde() ) {
		montrerMur( 'cote' );
		await mur.montrer();
	}
}

/* Un texte venu d’un autre dossier, ou d’un autre ordinateur, nomme encore son ancien endroit. */
async function remettreLiens( texte, base ) {
	try {
		const listes = new Map();
		const dossiersDe = ( chemin ) => {
			if ( ! listes.has( chemin ) ) {
				listes.set( chemin, listerNotes( base, chemin ).then( ( l ) => l.dossiers ) );
			}
			return listes.get( chemin );
		};
		// Depuis la racine, un dossier après l’autre : aucune demande ne porte sur un dossier absent.
		const lus = await texte.retrouverLieux( async ( dossier ) => {
			let ici = '';
			for ( const partie of dossier.split( '/' ) ) {
				const nom = ( await dossiersDe( ici ) ).find( ( n ) => n.normalize() === partie.normalize() );
				if ( ! nom ) {
					return false;
				}
				ici = ici ? `${ ici }/${ nom }` : nom;
			}
			return true;
		} );
		// Hors d’un coffre, seul Ébauchoir lit ces chemins, et il les retrouve : les réécrire à chaque changement d’ordinateur ne servirait à rien.
		if ( base.coffre !== null && base.coffre !== undefined ) {
			await texte.remettreLiens( lus );
		}
	} catch ( erreur ) {
		return `Des liens de ce texte nomment encore son ancien dossier. Le texte est intact : rouvrez-le pour recommencer. (${ erreur.message })`;
	}
	return '';
}

/* Dépôt Git : facultatif, choisi par l’auteur. */

/* Le dossier où l’outil range les nouveaux textes, depuis le dossier ouvert. */
const rangement = () => ! racine.maison && ( atelier || racine.id === parDefaut?.id ) ? outil : '';

const direSynchro = ( t ) => document.querySelectorAll( '.synchro-etat' ).forEach( ( e ) => {
	e.textContent = t;
} );

/* Montre « Synchroniser » dans un dépôt, « Relier » ailleurs si Git est installé. */
async function montrerDepot() {
	const dossier = racine;
	const chemin = projet ? cheminOuvert : rangement();
	const etat = await etatDepot( dossier, chemin ).catch( () => ( {} ) );
	if ( dossier !== racine || chemin !== ( projet ? cheminOuvert : rangement() ) ) {
		return;
	}
	for ( const b of document.querySelectorAll( '.synchroniser' ) ) {
		b.hidden = ! ( etat.installe && etat.depot );
	}
	$( 'relier-depot' ).hidden = ! etat.installe || etat.depot;
}

/* Fait un échange avec le dépôt, puis montre ce qui est arrivé. */
async function echanger( action ) {
	const boutons = document.querySelectorAll( '.synchroniser' );
	boutons.forEach( ( b ) => {
		b.disabled = true;
	} );
	direSynchro( 'Synchronisation...' );
	try {
		// Les enregistrements attendent la fin : Git et l’outil n’écrivent pas en même temps.
		const { recus, envoyes, gardees } = await enFile( action );
		const heure = new Date().toLocaleTimeString( 'fr-FR', { hour: '2-digit', minute: '2-digit' } ).replace( ':', '\u00A0h\u00A0' );
		const bilan = [ recus && pluriel( recus, 'fichier' ) + ( recus > 1 ? ' reçus' : ' reçu' ), envoyes && pluriel( envoyes, 'fichier' ) + ( envoyes > 1 ? ' envoyés' : ' envoyé' ) ].filter( Boolean ).join( ', ' );
		if ( recus ) {
			await relireRecu();
		}
		direSynchro( [
			`Synchronisé à ${ heure }. ${ bilan || 'Rien de nouveau' }.`,
			gardees.length && `Changé sur deux ordinateurs : ${ gardees.map( ( g ) => `«\u00A0${ g.fichier.replace( /\.[^.]+$/, '' ) }\u00A0»` ).join( ', ' ) }. La version de cet ordinateur est en place, l’autre est dans «\u00A0Versions\u00A0».`,
		].filter( Boolean ).join( ' ' ) );
	} finally {
		boutons.forEach( ( b ) => {
			b.disabled = false;
		} );
	}
}

/* Des fichiers sont arrivés : la page les relit. */
async function relireRecu() {
	const textes = await trouverTextes( racine, outil );
	listerTextes( textes );
	if ( ! projet ) {
		return;
	}
	// Ce qui a été tapé pendant l’échange s’enregistre d’abord, ou demande quel texte garder.
	if ( ! await toutEnregistrer() ) {
		return;
	}
	const ici = textes.find( ( t ) => t.chemin === cheminOuvert );
	if ( ! ici ) {
		$( 'alerte' ).textContent = 'Ce texte a été retiré depuis un autre ordinateur. Choisissez-en un autre avec « Changer de texte ».';
		return;
	}
	const scene = ouverte;
	const mode = ! murOuvert() ? '' : enCote() ? 'cote' : 'seul';
	await ouvrirTexte( ici );
	if ( scene && scene !== ouverte && projet.trouver( scene ) ) {
		montrerScene( scene );
	}
	if ( mode === 'seul' ) {
		montrerMur( mode );
		await mur.montrer();
	}
}

for ( const bouton of document.querySelectorAll( '.synchroniser' ) ) {
	bouton.addEventListener( 'click', async () => {
		if ( projet && ! await quitterTexte() ) {
			return;
		}
		try {
			await echanger( () => synchroniserDepot( racine, projet ? cheminOuvert : rangement() ) );
		} catch ( erreur ) {
			direSynchro( `Pas de synchronisation. Vos textes sont enregistrés sur cet ordinateur. ${ erreur.message }` );
		}
		bouton.focus();
	} );
}

$( 'relier-depot' ).addEventListener( 'click', () => {
	$( 'dg-erreur' ).textContent = '';
	$( 'dg-lieu' ).textContent = `Dossier relié : ${ [ racine.complet, rangement() ].filter( Boolean ).join( racine.complet.includes( '\\' ) ? '\\' : '/' ) }`;
	$( 'dialogue-depot' ).showModal();
} );

$( 'dialogue-depot' ).querySelector( 'form' ).addEventListener( 'submit', async ( e ) => {
	e.preventDefault();
	$( 'dg-erreur' ).textContent = '';
	$( 'dg-relier' ).disabled = true;
	try {
		await echanger( () => relierDepot( racine, rangement(), $( 'dg-adresse' ).value.trim() ) );
		$( 'dialogue-depot' ).close();
		await montrerDepot();
		document.querySelector( '#choix .synchroniser' ).focus();
	} catch ( erreur ) {
		direSynchro( '' );
		$( 'dg-erreur' ).textContent = `Le dépôt n’est pas relié. ${ erreur.message }`;
		$( 'dg-adresse' ).focus();
	} finally {
		$( 'dg-relier' ).disabled = false;
	}
} );

/* Mur */

const murOuvert = () => ! $( 'mur' ).hidden;

const enCote = () => murOuvert() && $( 'atelier' ).classList.contains( 'cote' );

function coteGarde() {
	try {
		return localStorage.getItem( 'mur' ) === 'cote';
	} catch {
		return false;
	}
}

/* Le mur : fermé (''), seul à l’écran ('seul') ou à côté du texte ('cote'). */
function montrerMur( mode ) {
	HOTE.murCree = null;
	const seul = mode === 'seul';
	$( 'mur' ).hidden = ! mode;
	$( 'mur' ).setAttribute( 'role', seul ? 'main' : 'region' );
	$( 'atelier' ).classList.toggle( 'cote', mode === 'cote' );
	$( 'colonnes' ).hidden = seul;
	for ( const id of [ 'voir-plan', 'voir-reperes', 'voir-documentation' ] ) {
		$( id ).disabled = seul;
	}
	$( 'voir-mur' ).setAttribute( 'aria-pressed', String( seul ) );
	$( 'mur-cote' ).textContent = seul ? 'Mettre à côté du texte' : 'Afficher en entier';
	if ( mode === 'cote' ) {
		// Le mur prend la place du panneau de droite.
		ouvrirPanneau( '' );
	} else if ( ! mode && $( 'reperes' ).hidden && $( 'documentation' ).hidden ) {
		ouvrirPanneau( 'reperes' );
	}
}

const HOTE = {
	enFile,
	alerter,
	annoncer: ( t ) => {
		$( 'annonce' ).textContent = t;
	},
	conflit: () => ouvrirConflit( true ),
	ouvrirScene: async ( nom ) => {
		if ( ! await toutEnregistrer() ) {
			return;
		}
		if ( ! enCote() ) {
			montrerMur( '' );
		}
		if ( nom !== ouverte || ! enCote() ) {
			montrerScene( nom );
		}
		ecrireIci();
	},
	racine: () => racine,
	visible: () => murOuvert(),
	cote: () => enCote(),
	sceneOuverte: () => ouverte,
	lireNote: async ( chemin ) => {
		if ( await mur.enregistrer() ) {
			montrerMur( '' );
			ouvrirPanneau( 'documentation' );
			await documentation.lire( chemin );
		}
	},
};

const documentation = new Documentation( {
	racine: () => racine,
	projet: () => projet,
	creerFiche: () => demanderFiche(),
	liensGardes: () => projet.liensGardes(),
	garder: async ( d, pourScene ) => {
		let chemin;
		const fiche = { auteur: d.auteur, lien: d.lien, site: d.site, date: d.date, nature: d.nature, extrait: d.resume, etat: projet.avecSources ? LECTURES[ 0 ] : FAITS[ 0 ] };
		if ( projet.avecSources ) {
			const nom = await enFile( () => projet.creerSource( d.titre, fiche ) );
			if ( pourScene ) {
				await rattacherSource( nom );
			}
			chemin = projet.dansCoffre( `Sources/${ nom }` );
			await relireSources();
		} else {
			chemin = await enFile( () => projet.creerFait( d.titre, fiche ) );
			if ( pourScene ) {
				await relierNote( () => projet.rattacher( projet.trouver( ouverte ), 'dossier', chemin ), 'Note rattachée' );
			}
		}
		$( 'annonce' ).textContent = `Note créée : ${ d.titre }`;
		return chemin;
	},
	garderPassage: ( chemin, texte, remarque ) => enFile( () => projet.garderPassage( chemin, texte, remarque ) ),
	changerPassage: ( nom, texte, remarque ) => enFile( () => projet.changerPassage( nom, texte, remarque ) ),
	enAttente,
	annoncer: ( t ) => {
		$( 'annonce' ).textContent = t;
	},
	alerter,
	placerPassage,
	passageSurMur: ( { texte, remarque }, titre ) => surTableau( 'le passage', () => mur.poserTexte( `« ${ enUneLigne( texte ) } »\n\n${ remarque && `${ remarque }\n\n` }*${ enUneLigne( titre ) }*` ), 'Passage posé sur le tableau blanc' ),
	projet: () => projet,
	dire,
	recherche: () => rechercheOuverte(),
	scene: () => ouverte && ! enNote() && ! projet.article ? projet.trouver( ouverte ) : null,
	rattacher: ( note, cle, chemin ) => relierNote( () => projet.rattacher( projet.trouver( note.nom ), cle, chemin ), 'Note rattachée' ),
	detacher: ( note, cle, lien ) => relierNote( () => projet.detacher( projet.trouver( note.nom ), cle, lien ), 'Note détachée' ),
	poserSurMur: ( chemin ) => surTableau( 'la note', () => mur.poserNote( chemin ), 'Note posée sur le tableau blanc' ),
} );

/* Affiche le tableau blanc et y pose une carte. S’il manque, la carte attend sa création. */
async function surTableau( quoi, poser, annonce ) {
	if ( ! await toutEnregistrer() ) {
		return;
	}
	const finir = async () => {
		HOTE.murCree = null;
		$( 'alerte' ).textContent = '';
		await poser();
		$( 'annonce' ).textContent = annonce;
	};
	montrerMur( 'seul' );
	await mur.montrer();
	if ( ! mur.nom ) {
		$( 'alerte' ).textContent = `Ce texte n’a pas encore de tableau blanc. Créez-le pour y poser ${ quoi }.`;
		HOTE.murCree = finir;
		return;
	}
	await finir();
}

/**
 * Écrit un passage au curseur, avec son document : en note de bas de page, en lien, ou en commentaire dans un récit.
 *
 * @param {string} texte Passage.
 * @param {Object} d     Document : cible du lien, titre, adresse.
 */
async function placerPassage( texte, { cible, titre, lien } ) {
	if ( projet.animation ) {
		$( 'alerte' ).textContent = 'Le script d’une animation ne reçoit pas de passage. Posez-le sur le tableau blanc.';
		return;
	}
	if ( projet.article ? ! await ouvrirArticle() : ! ouverte || enNote() ) {
		if ( ! projet.article ) {
			$( 'alerte' ).textContent = dire( 'Ouvrez d’abord la scène qui recevra le passage.' );
		}
		return;
	}
	$( 'alerte' ).textContent = '';
	const zone = $( 'texte' );
	// Le passage suit ce qui est sélectionné, sans le remplacer.
	zone.setSelectionRange( zone.selectionEnd, zone.selectionEnd );
	const interne = [ 'Dossier', 'Sources' ].some( ( n ) => projet.dansTexte( cible ) === `${ n }/${ titre }`.normalize() );
	const note = interne ? titre : `${ cible }|${ titre }`;
	const renvoi = projet.avecNotes ? ecrireCitation( note, '' )
		: projet.article && /^https?:\/\/\S+$/i.test( lien ) ? ` ([${ enUneLigne( titre ) }](${ lien.replace( /\(/g, '%28' ).replace( /\)/g, '%29' ) }))`
			: ` %%[[${ note }]]%%`;
	inserer( `«\u00A0${ enUneLigne( texte ) }\u00A0»${ renvoi }` );
	$( 'annonce' ).textContent = `Passage ajouté : ${ titre }`;
}

/* La recherche ouverte, dans un article de fond. */
const rechercheOuverte = () => projet?.fond && ouverte?.startsWith( '/Recherches/' ) ? projet.trouver( ouverte ) : null;

/* Rattache une source à la recherche ouverte. */
async function rattacherSource( nom ) {
	const recherche = rechercheOuverte();
	if ( recherche && ! projet.sourcesDe( recherche ).includes( nom.replace( /\.md$/, '' ).normalize() ) ) {
		await agir( () => projet.rattacher( projet.trouver( recherche.nom ), 'sources', projet.dansCoffre( `Sources/${ nom }` ) ), 'Source rattachée' );
	}
}

async function relierNote( action, annonce ) {
	await agir( action, annonce );
	if ( ouverte ) {
		await montrerReperes( projet.trouver( ouverte ) );
	}
}

async function changerMur( mode ) {
	if ( ! await toutEnregistrer() ) {
		return;
	}
	try {
		localStorage.setItem( 'mur', mode === 'cote' ? 'cote' : '' );
	} catch {
		// Le choix vaut alors pour cette fois.
	}
	montrerMur( mode );
	if ( mode ) {
		// En entier, toutes les cartes sont à l’écran.
		mur.vueCote = null;
		await mur.montrer();
	} else {
		$( 'voir-mur' ).focus();
	}
}
$( 'voir-mur' ).addEventListener( 'click', () => changerMur( murOuvert() && ! enCote() ? '' : 'seul' ) );
$( 'mur-cote' ).addEventListener( 'click', () => changerMur( enCote() ? 'seul' : 'cote' ) );
$( 'mur-fermer' ).addEventListener( 'click', () => changerMur( '' ) );

/* Affichage */

function boutonScene( scene, rang ) {
	const li = element( 'li' );
	const b = element( 'button' );
	b.type = 'button';
	b.dataset.scene = scene.nom;
	const etat = String( scene.p.etat || 'Sans état' );
	b.append( element( 'span', rang ? `${ rang }. ${ scene.titre }` : scene.titre ), element( 'span', etat, PASTILLES[ etat ] ? `etat pastille ${ PASTILLES[ etat ] }` : 'etat' ) );
	if ( scene.nom === ouverte ) {
		b.setAttribute( 'aria-current', 'true' );
	}
	b.addEventListener( 'click', () => ouvrirScene( scene.nom ) );
	li.append( b );
	return li;
}

function afficher() {
	document.title = `${ projet.titre }, Ébauchoir`;
	$( 'titre-texte' ).textContent = projet.titre;
	if ( projet.article ) {
		afficherParties();
	}
	const p = proprietes( projet.fiche );
	remplirChoix( $( 'contexte' ), CONTEXTES, p.contexte, 'À choisir' );
	remplirChoix( $( 'etape' ), projet.animation ? ETAPES_ANIMATION : ETAPES, p.etape, 'Sans étape' );
	const note = enNote();
	const montrer = ( oui, ...ids ) => ids.forEach( ( id ) => {
		$( id ).hidden = ! oui;
	} );
	montrer( ! note && ! projet.article, 'monter', 'descendre', 'placer', 'etat', 'etat-nom', 'rang', 'rang-nom' );
	montrer( ! note && projet.parChapitres, 'chapitre', 'chapitre-nom' );
	montrer( projet.article && projet.nomFiche, 'contexte', 'contexte-nom' );
	montrer( projet.nomFiche && ( projet.article || ouverte === projet.nomFiche ), 'etape', 'etape-nom' );
	montrer( ! enFormulaire(), 'couper', 'texte' );
	montrer( enFormulaire(), 'formulaire' );
	const focus = document.activeElement?.closest( '#plan li' ) ? true : false;
	afficherNotes();
	if ( ! projet.article ) {
		$( 'plan-liste' ).replaceChildren( ...( projet.parChapitres ? projet.chapitres.map( blocChapitre ) : projet.placees.map( ( s, i ) => boutonScene( s, i + 1 ) ) ) );
		$( 'sans-place-liste' ).replaceChildren( ...projet.sansPlace.map( ( s ) => boutonScene( s ) ) );
	}
	$( 'sans-place' ).hidden = projet.article || ! projet.sansPlace.length;
	if ( focus ) {
		$( 'plan' ).querySelector( '[aria-current]' )?.focus();
	}
	const fiche = sansCommentaires( decouper( projet.fiche ).corps ).replace( /\*\*/g, '' ).replace( /^#+ /gm, '' ).replace( /\n{3,}/g, '\n\n' ).trim();
	$( 'fiche-texte' ).textContent = fiche;
	$( 'fiche' ).hidden = ! fiche || ouverte === projet.nomFiche;
	$( 'page-vide' ).hidden = Boolean( ouverte );
	$( 'page-scene' ).hidden = ! ouverte;
	afficherGestes();
	afficherComptes();
}

/* Un chapitre du plan : ses scènes, repliables. */
function blocChapitre( c ) {
	const li = element( 'li' );
	const d = element( 'details', '', 'chapitre' );
	d.open = ! replies.has( c.cle ) || c.scenes.some( ( s ) => s.nom === ouverte );
	const tete = element( 'summary' );
	d.dataset.chapitre = c.valeur;
	tete.append( element( 'span', intituler( c ) ), element( 'span', nombre( c.scenes.reduce( ( t, s ) => t + signesDe( s ), 0 ) ), 'etat' ) );
	tete.lastChild.setAttribute( 'aria-label', pluriel( c.scenes.reduce( ( t, s ) => t + signesDe( s ), 0 ), 'signe' ) );
	const ol = element( 'ol' );
	ol.append( ...c.scenes.map( ( s, i ) => boutonScene( s, i + 1 ) ) );
	d.append( tete, ol );
	if ( c.valeur ) {
		const b = element( 'button', 'Modifier le chapitre...', 'discret' );
		b.type = 'button';
		b.setAttribute( 'aria-label', `Modifier le chapitre « ${ intituler( c ) } »...` );
		b.addEventListener( 'click', () => demanderChapitre( c.cle ) );
		d.append( b );
	}
	d.addEventListener( 'toggle', () => replies[ d.open ? 'delete' : 'add' ]( c.cle ) );
	li.append( d );
	return li;
}

/* Les signes d’une scène, comptés une fois par version de son texte. */
const comptesGardes = new WeakMap();
function signesDe( s ) {
	const garde = comptesGardes.get( s );
	if ( garde?.corps === s.corps ) {
		return garde.signes;
	}
	const { signes } = compter( s.corps );
	comptesGardes.set( s, { corps: s.corps, signes } );
	return signes;
}

/* La liste des chapitres, avec de quoi en ouvrir un. */
function remplirChapitres( liste, cle ) {
	const chapitres = projet.chapitres.filter( ( c ) => c.valeur );
	const absent = cle && ! chapitres.some( ( c ) => c.cle === cle );
	liste.replaceChildren(
		...chapitres.map( ( c ) => new Option( intituler( c ), c.valeur, false, c.cle === cle ) ),
		...( absent ? [ new Option( intituler( lireChapitre( cle ) ), cle, false, true ) ] : [] ),
		new Option( 'Nouveau chapitre', NOUVEAU ),
		new Option( 'Sans chapitre', '', false, cle === '' ),
	);
}

function remplirChoix( liste, valeurs, actuelle, vide ) {
	const v = String( actuelle || '' );
	liste.replaceChildren( ...( valeurs.includes( v ) ? valeurs : [ v, ...valeurs ] ).map( ( e ) => new Option( /^\[\[.*\]\]$/.test( e ) ? nomDuLien( e ) : e || vide, e, false, e === v ) ) );
}

/* Ces fiches montrent leur état dans le plan, les autres ce qui reste à remplir. */
const PAR_ETAT = [ 'Recherches', 'Dessins' ];

const resteARemplir = ( vides ) => vides ? `${ nombre( vides ) } à remplir` : '';

/* Les notes à remplir, avec le nombre de réponses qui manquent. */
function afficherNotes() {
	$( 'notes-liste' ).replaceChildren( ...projet.notes.map( ( n ) => {
		const li = element( 'li' );
		const b = element( 'button' );
		b.type = 'button';
		const { vides } = compterChamps( n.nom === ouverte ? morceaux : lireFiche( n.corps ) );
		b.append( element( 'span', n.nom === projet.nomFiche ? 'Fiche du texte' : n.titre ), element( 'span', resteARemplir( vides ), 'etat' ) );
		if ( n.nom === ouverte ) {
			b.setAttribute( 'aria-current', 'true' );
		}
		b.addEventListener( 'click', () => ouvrirScene( n.nom ) );
		li.append( b );
		return li;
	} ) );
	$( 'creer-fiche' ).hidden = Boolean( projet.nomFiche );
	for ( const [ id, genre ] of [ [ 'personnages-liste', 'Personnages' ], [ 'lieux-liste', 'Lieux' ], [ 'recherches-liste', 'Recherches' ], [ 'dessins-liste', 'Dessins' ] ] ) {
		$( id ).replaceChildren( ...projet.fichesDe( genre ).map( ( f ) => {
			const li = element( 'li' );
			const b = element( 'button' );
			b.type = 'button';
			b.append( element( 'span', f.titre ), element( 'span', PAR_ETAT.includes( genre ) ? String( f.p.etat || 'Sans état' ) : resteARemplir( compterChamps( f.nom === ouverte ? morceaux : lireFiche( f.corps ) ).vides ), 'etat' ) );
			if ( f.nom === ouverte ) {
				b.setAttribute( 'aria-current', 'true' );
			}
			b.addEventListener( 'click', () => ouvrirScene( f.nom ) );
			li.append( b );
			return li;
		} ) );
	}
	const dessins = projet.fichesDe( 'Dessins' );
	const aDessiner = dessins.filter( ( d ) => d.p.etat === ETATS_DESSIN[ 1 ] ).length;
	$( 'dessins-bilan' ).textContent = dessins.length ? `${ nombre( aDessiner ) } à dessiner sur ${ nombre( dessins.length ) }` : '';
}

/* Le contenu complet de la fiche reste dans « texte », qui sert à l’enregistrement. */
function montrerFiche( note ) {
	morceaux = lireFiche( note.corps );
	const genre = note.nom.split( '/' )[ 2 ] && note.nom.split( '/' )[ 1 ];
	$( 'trame' ).textContent = enNote() ? 'Ajouter la trame à remplir' : 'Ajouter le tableau du script';
	$( 'trame' ).hidden = enNote() ? note.nom !== projet.nomFiche || morceaux.some( ( m ) => m.type === 'titre' && m.niveau > 1 ) : morceaux.some( estScript );
	$( 'formulaire-champs' ).replaceChildren( ...dessinerFiche( morceaux, () => {
		$( 'texte' ).value = ecrireFiche( morceaux );
		signalerSaisie();
		if ( ! enNote() || PAR_ETAT.includes( genre ) ) {
			return;
		}
		$( 'plan' ).querySelector( '[aria-current] .etat' ).textContent = resteARemplir( compterChamps( morceaux ).vides );
	}, enNote() ? null : mettreEcranEnChute ) );
	if ( note.nom === projet.nomFiche && ! projet.animation ) {
		$( 'formulaire-champs' ).prepend( champObjectif( note ) );
	}
	if ( genre ) {
		$( 'formulaire-champs' ).prepend(
			element( 'h3', 'En bref' ),
			...EN_BREF[ genre ].map( ( [ cle, nom, choix ] ) => champPropriete( nom, note.p[ cle ], ( v ) => projet.changer( note.nom, cle, v ), typeof choix === 'function' ? choix() : choix ) ),
		);
	}
	$( 'formulaire' ).scrollTop = 0;
}

/* Garde dans « Chutes » le texte d’un écran que l’on retire. */
async function mettreEcranEnChute( texte ) {
	try {
		await enFile( () => projet.couper( ouverte, texte ) );
	} catch ( erreur ) {
		alerter( erreur );
		return false;
	}
	$( 'annonce' ).textContent = 'Écran retiré. Une copie est dans « Chutes ».';
	return true;
}

/* Place le curseur là où l’on écrit : la page, ou le premier champ. */
function ecrireIci() {
	if ( enFormulaire() ) {
		entrerDansFiche();
	} else {
		$( 'texte' ).focus();
	}
}

function entrerDansFiche() {
	( $( 'formulaire-champs' ).querySelector( 'textarea' ) ?? $( 'trame' ) ).focus();
	$( 'formulaire' ).scrollTop = 0;
}

/* Le plan d’un article : ses intertitres. */
function afficherParties() {
	const liste = parties( ouverte && ! enNote() ? $( 'texte' ).value : projet.scenes[ 0 ].corps );
	const actif = [ ...$( 'plan-liste' ).children ].indexOf( document.activeElement?.closest( '#plan-liste li' ) );
	$( 'plan-liste' ).replaceChildren( ...liste.map( ( p, i ) => {
		const li = element( 'li' );
		const b = element( 'button' );
		b.type = 'button';
		b.append( element( 'span', p.titre, p.niveau > 2 ? 'retrait' : '' ), element( 'span', nombre( p.signes ), 'etat' ) );
		b.setAttribute( 'aria-label', `${ p.titre }, ${ pluriel( p.signes, 'signe' ) }` );
		b.addEventListener( 'click', async () => {
			if ( await ouvrirArticle() ) {
				allerA( parties( $( 'texte' ).value )[ i ]?.position ?? 0 );
			}
		} );
		li.append( b );
		return li;
	} ) );
	if ( actif >= 0 ) {
		$( 'plan-liste' ).children[ Math.min( actif, liste.length - 1 ) ].firstChild.focus();
	}
}

/* Revient au texte de l’article depuis une fiche. */
async function ouvrirArticle() {
	await ouvrirScene( projet.scenes[ 0 ].nom );
	return ! enNote();
}

/* Place le curseur et fait défiler. Une copie cachée donne la hauteur du texte qui précède. */
function allerA( position ) {
	const zone = $( 'texte' );
	const copie = zone.cloneNode();
	copie.removeAttribute( 'id' );
	copie.className = 'mesure';
	copie.style.width = `${ zone.offsetWidth }px`;
	copie.value = zone.value.slice( 0, position );
	zone.after( copie );
	const haut = copie.scrollHeight;
	copie.remove();
	zone.focus();
	zone.setSelectionRange( position, position );
	zone.scrollTop = position ? haut - 70 : 0;
}

function afficherGestes() {
	const scene = ouverte && projet.trouver( ouverte );
	if ( ! scene || enNote() ) {
		return;
	}
	const rang = projet.placees.indexOf( scene );
	$( 'monter' ).disabled = rang < 1;
	$( 'descendre' ).disabled = rang < 0 || rang === projet.placees.length - 1;
	if ( projet.parChapitres ) {
		remplirChapitres( $( 'chapitre' ), lireChapitre( scene.p.chapitre ).cle );
	}
	const voisines = voisinesDe( scene );
	montrerRangs( voisines.indexOf( scene ), voisines.length );
	$( 'placer' ).textContent = rang < 0 ? 'Placer dans le plan' : 'Retirer du plan';
	expliquer( $( 'placer' ), rang < 0 ? 'explique-placer' : 'explique-retirer-plan' );
}

/* Les scènes qui se numérotent avec celle-ci : tout le plan, ou son chapitre. */
function voisinesDe( scene ) {
	return projet.parChapitres ? projet.chapitres.find( ( c ) => c.scenes.includes( scene ) )?.scenes ?? [] : projet.placees;
}

function montrerRangs( rang, combien ) {
	$( 'rang' ).hidden = $( 'rang-nom' ).hidden = rang < 0 || projet.article;
	$( 'rang' ).replaceChildren( ...Array.from( { length: combien }, ( _, i ) => new Option( `${ i + 1 } sur ${ combien }`, String( i ), false, i === rang ) ) );
}

/* Le compte du jour reste dans ce navigateur. « connus » : le dernier total vu, d’où part une nouvelle journée. */
let connus = null;
let departs = null;
function signesDuJour( total ) {
	const cle = `${ racine.id }/${ cheminOuvert }`;
	const d = new Date();
	if ( ! departs ) {
		try {
			departs = JSON.parse( choixGarde( 'signes-du-jour' ) );
		} catch {}
	}
	const { garde, neuf, ecrits } = compterJour( departs, `${ d.getFullYear() }-${ d.getMonth() + 1 }-${ d.getDate() }`, cle, total, connus?.cle === cle ? connus.total : total );
	departs = garde;
	connus = { cle, total };
	if ( neuf ) {
		garderChoix( 'signes-du-jour', JSON.stringify( garde ) );
	}
	return ecrits;
}

/* Les écrans d’une scène, tels qu’ils sont dans la fenêtre. */
const ecransIci = ( s ) => s.nom === ouverte ? lireEcrans( morceaux ) : ecransDe( s );

/* La durée d’une animation, comparée à celle de sa fiche, et les écrans à revoir. */
function afficherDuree() {
	const total = projet.placees.reduce( ( t, s ) => t + dureeDe( s, ecransIci( s ) ), 0 );
	const visee = dureeVisee( projet.fiche );
	$( 'objectif' ).hidden = $( 'objectif-texte' ).hidden = $( 'objectif-barre' ).hidden = ! visee;
	$( 'objectif-texte' ).textContent = visee ? `Durée : ${ direDuree( total ) } sur ${ direDuree( visee ) }${ total > visee ? `, ${ direDuree( total - visee ) } de trop` : '' }` : '';
	$( 'objectif-barre' ).value = visee && Math.min( total * 100 / visee, 100 );
	$( 'jour' ).textContent = '';
	const aRevoir = ouverte && ! enNote() ? remarquesEcrans( lireEcrans( morceaux ) ) : [];
	$( 'ecrans' ).textContent = aRevoir.length ? `À revoir : ${ aRevoir.join( ' ; ' ) }.` : '';
}

/* L’objectif du texte, sa barre et les signes du jour. */
function afficherObjectif() {
	$( 'ecrans' ).hidden = ! projet.animation;
	if ( projet.animation ) {
		afficherDuree();
		return;
	}
	const ici = ouverte && ! enNote() ? compter( $( 'texte' ).value ).signes : 0;
	const compte = ( scenes ) => scenes.reduce( ( t, s ) => t + ( s.nom === ouverte ? ici : signesDe( s ) ), 0 );
	const total = compte( projet.placees );
	// Une scène retirée du plan n’est pas effacée : le compte du jour la garde.
	const jour = signesDuJour( compte( projet.scenes ) );
	const voulu = lireObjectif( proprietes( projet.fiche ).objectif );
	const part = voulu && Math.floor( total * 100 / voulu );
	$( 'objectif' ).hidden = ! voulu && ! jour;
	$( 'objectif-texte' ).hidden = $( 'objectif-barre' ).hidden = ! voulu;
	$( 'objectif-texte' ).textContent = voulu ? `Objectif : ${ nombre( total ) } sur ${ pluriel( voulu, 'signe' ) }, ${ nombre( part ) } %` : '';
	$( 'objectif-barre' ).value = Math.min( part, 100 );
	$( 'jour' ).textContent = `Aujourd’hui : ${ jour > 0 ? '+ ' : jour < 0 ? '− ' : '' }${ pluriel( Math.abs( jour ), 'signe' ) }`;
}

function afficherComptes() {
	afficherObjectif();
	if ( ! ouverte || enNote() ) {
		$( 'comptes' ).textContent = '';
		return;
	}
	if ( projet.animation ) {
		const resumer = ( scenes ) => `${ pluriel( scenes.reduce( ( t, s ) => t + ecransIci( s ).length, 0 ), 'écran' ) }, ${ direDuree( scenes.reduce( ( t, s ) => t + dureeDe( s, ecransIci( s ) ), 0 ) ) }`;
		$( 'comptes' ).textContent = `Scène : ${ resumer( [ projet.trouver( ouverte ) ] ) }. Animation : ${ resumer( projet.placees ) }.`;
		return;
	}
	const ici = compter( $( 'texte' ).value );
	let total = 0;
	for ( const s of projet.placees ) {
		total += s.nom === ouverte ? ici.signes : signesDe( s );
	}
	const chapitre = projet.parChapitres && projet.chapitres.find( ( c ) => c.valeur && c.scenes.some( ( s ) => s.nom === ouverte ) );
	const duChapitre = chapitre ? ` Chapitre : ${ pluriel( chapitre.scenes.reduce( ( t, s ) => t + ( s.nom === ouverte ? ici.signes : signesDe( s ) ), 0 ), 'signe' ) }.` : '';
	$( 'comptes' ).textContent = projet.article ? `Article : ${ pluriel( ici.signes, 'signe' ) }, ${ pluriel( ici.mots, 'mot' ) }.` : `${ dire( 'Scène' ) } : ${ pluriel( ici.signes, 'signe' ) }, ${ pluriel( ici.mots, 'mot' ) }.${ duChapitre } ${ projet.roman ? 'Roman' : projet.essai ? 'Essai' : 'Texte entier' } : ${ pluriel( total, 'signe' ) }.`;
}

function montrerScene( nom ) {
	const scene = projet.trouver( nom );
	ouverte = nom;
	modifiee = false;
	$( 'scene-titre' ).textContent = nom === projet.nomFiche ? 'Fiche du texte' : scene.titre;
	$( 'texte' ).value = scene.corps;
	$( 'texte' ).scrollTop = 0;
	$( 'texte' ).setSelectionRange( scene.corps.length, scene.corps.length );
	$( 'enregistrement' ).textContent = '';
	remplirChoix( $( 'etat' ), ETATS, scene.p.etat, 'Sans état' );
	if ( enFormulaire() ) {
		montrerFiche( scene );
	}
	afficher();
	$( 'formulaire' ).querySelectorAll( 'textarea' ).forEach( ajuster );
	montrerReperes( scene );
	if ( documentation.ouverte ) {
		documentation.montrer();
	}
	// Le mur vient sur la carte de la scène, sauf si l’on y travaille.
	if ( enCote() && ! $( 'mur' ).contains( document.activeElement ) ) {
		mur.centrer( nom );
	}
}

/* Écrit au curseur, en gardant l’annulation par Ctrl + Z. */
function inserer( texte ) {
	$( 'texte' ).focus();
	document.execCommand( 'insertText', false, texte );
}

/* Un champ lié à une propriété de l’en-tête. Une liste sur plusieurs lignes se lit seulement : elle se modifie dans Obsidian. */
function champPropriete( nom, valeur, changer, choix ) {
	const p = element( 'p', '', 'champ' );
	if ( Array.isArray( valeur ) ? valeur.length : /^[|>]/.test( valeur ?? '' ) ) {
		p.append( element( 'span', nom, 'nom' ), element( 'span', [].concat( valeur ).join( '\n' ), 'note' ) );
		return p;
	}
	const l = element( 'label', nom );
	const e = element( choix ? 'select' : 'textarea' );
	e.id = `propriete-${ ++propriete }`;
	l.htmlFor = e.id;
	let connue = String( valeur ?? '' );
	if ( choix ) {
		remplirChoix( e, choix, connue, 'À choisir' );
	} else {
		e.rows = 1;
		e.value = connue;
		e.lang = 'fr';
	}
	let attente;
	const garder = async () => {
		clearTimeout( attente );
		enAttente.delete( garder );
		const v = e.value.replace( /\s+/g, ' ' ).trim();
		if ( v !== connue ) {
			connue = v;
			await agir( () => changer( v && JSON.stringify( v ) ), `${ nom } : enregistré` );
		}
	};
	e.addEventListener( 'input', () => {
		if ( ! choix ) {
			ajuster( e );
		}
		enAttente.add( garder );
		clearTimeout( attente );
		attente = setTimeout( garder, DELAI );
	} );
	e.addEventListener( 'change', garder );
	p.append( l, e );
	return p;
}

/* L’objectif, dans la fiche du texte. Une réponse sans nombre est refusée. */
function champObjectif( fiche ) {
	const p = element( 'div', '', 'champ' );
	const l = element( 'label', 'Objectif, en signes (facultatif)' );
	const e = element( 'input' );
	const aide = element( 'p', 'Espaces comprises. La barre s’affiche sous le texte.', 'aide' );
	const refus = element( 'p', '', 'erreur' );
	e.id = l.htmlFor = `propriete-${ ++propriete }`;
	e.type = 'text';
	e.inputMode = 'numeric';
	e.autocomplete = 'off';
	aide.id = `${ e.id }-aide`;
	refus.id = `${ e.id }-erreur`;
	refus.setAttribute( 'role', 'alert' );
	e.setAttribute( 'aria-describedby', `${ aide.id } ${ refus.id }` );
	let connu = lireObjectif( fiche.p.objectif );
	const ecrit = [].concat( fiche.p.objectif ?? '' ).join( ' ' );
	e.value = connu ? nombre( connu ) : ecrit;
	const garder = async () => {
		clearTimeout( attente );
		enAttente.delete( garder );
		const voulu = lireObjectif( e.value );
		const faux = Boolean( e.value.trim() ) && ! voulu;
		refus.textContent = faux ? 'Il faut un nombre de signes, par exemple 12 000. L’objectif n’a pas changé.' : '';
		e.setAttribute( 'aria-invalid', String( faux ) );
		if ( ! faux && voulu !== connu ) {
			connu = voulu;
			await agir( () => projet.changerFiche( 'objectif', voulu ? String( voulu ) : '' ), voulu ? `Objectif : ${ pluriel( voulu, 'signe' ) }` : 'Objectif retiré' );
		}
	};
	let attente;
	e.addEventListener( 'input', () => {
		enAttente.add( garder );
		clearTimeout( attente );
		attente = setTimeout( garder, DELAI );
	} );
	e.addEventListener( 'change', garder );
	p.append( l, e, aide, refus );
	return p;
}

function blocSource( source ) {
	const d = element( 'details', '', 'fait' );
	d.append( element( 'summary', source.titre ) );
	const etat = element( 'select' );
	etat.setAttribute( 'aria-label', `État de « ${ source.titre } »` );
	remplirChoix( etat, LECTURES, source.p.etat, 'Sans état' );
	etat.addEventListener( 'change', () => agir( () => projet.changerSource( source.nom, 'etat', etat.value ), `État : ${ etat.value }` ) );
	const lien = String( source.p.lien || '' );
	const sur = /^https?:\/\//i.test( lien );
	const gestes = element( 'p', '', 'actions' );
	const citer = element( 'button', 'Citer' );
	citer.type = 'button';
	expliquer( citer, 'explique-citer' );
	const page = element( 'input' );
	page.type = 'text';
	page.autocomplete = 'off';
	page.id = `page-${ source.nom }`;
	citer.addEventListener( 'click', async () => {
		if ( projet.avecNotes ) {
			if ( projet.article && ! await ouvrirArticle() ) {
				return;
			}
			const zone = $( 'texte' );
			// La note suit le passage sélectionné, sans le remplacer.
			zone.setSelectionRange( zone.selectionEnd, zone.selectionEnd );
			inserer( ecrireCitation( source.titre, page.value ) );
			page.value = '';
			$( 'annonce' ).textContent = `Note ajoutée : ${ source.titre }`;
			return;
		}
		if ( ! await ouvrirArticle() ) {
			return;
		}
		const zone = $( 'texte' );
		const mots = zone.value.slice( zone.selectionStart, zone.selectionEnd ) || source.titre;
		inserer( sur ? `[${ mots }](${ lien.replace( /[()\s]/g, encodeURIComponent ).replace( /\(/g, '%28' ).replace( /\)/g, '%29' ) })` : mots );
	} );
	gestes.append( etat, citer, boutonLire( source.titre, projet.dansCoffre( `Sources/${ source.nom }` ) ) );
	d.append( gestes );
	const recherche = rechercheOuverte();
	if ( recherche ) {
		const liee = projet.sourcesDe( recherche ).includes( source.titre.normalize() );
		const b = element( 'button', liee ? 'Détacher' : 'Rattacher' );
		b.type = 'button';
		expliquer( b, liee ? 'explique-detacher' : 'explique-rattacher' );
		b.setAttribute( 'aria-label', `${ b.textContent } « ${ source.titre } » ${ liee ? 'de' : 'à' } la recherche ouverte` );
		b.addEventListener( 'click', async () => {
			if ( liee ) {
				const lien = [].concat( recherche.p.sources )[ projet.sourcesDe( recherche ).indexOf( source.titre.normalize() ) ];
				await agir( () => projet.detacher( projet.trouver( recherche.nom ), 'sources', lien ), 'Source détachée' );
			} else {
				await rattacherSource( source.nom );
			}
			await montrerSources();
			[ ...$( 'reperes-scene' ).querySelectorAll( 'details' ) ].find( ( e ) => e.firstChild.textContent === source.titre )?.querySelector( 'summary' ).focus();
		} );
		gestes.append( b );
	}
	if ( projet.avecNotes ) {
		const p = element( 'p', '', 'champ' );
		const l = element( 'label', 'Page à citer (facultatif)' );
		l.htmlFor = page.id;
		p.append( l, page );
		d.append( p );
	}
	for ( const [ cle, nom, choix ] of [ [ 'auteur', 'Auteur' ], [ 'date_source', 'Date' ], [ 'dit', 'Ce qu’elle dit' ], [ 'effet', 'Effet sur la thèse', EFFETS_POSSIBLES ], [ 'limite', 'Limite' ] ] ) {
		d.append( champPropriete( nom, source.p[ cle ], ( v ) => projet.changerSource( source.nom, cle, v ), choix ) );
	}
	if ( sur ) {
		const a = element( 'a', 'Voir la page' );
		a.href = lien;
		a.target = '_blank';
		a.rel = 'noreferrer';
		a.setAttribute( 'aria-label', `Voir la page de « ${ source.titre } » (nouvel onglet)` );
		d.append( a );
	}
	// Une zone fermée n’a pas de hauteur : elle se règle à l’ouverture.
	d.addEventListener( 'toggle', () => d.querySelectorAll( 'textarea' ).forEach( ajuster ) );
	return d;
}

/* Ouvre une note dans la documentation, où l’on peut en garder des passages. */
function boutonLire( titre, chemin ) {
	const b = element( 'button', 'Lire et surligner' );
	b.type = 'button';
	expliquer( b, 'explique-lire' );
	b.setAttribute( 'aria-label', `Lire et surligner « ${ titre } »` );
	b.addEventListener( 'click', () => {
		ouvrirPanneau( 'documentation' );
		documentation.lire( chemin );
	} );
	return b;
}

/* Les fiches de source ont changé. */
function relireSources() {
	return projet.article ? montrerSources() : ouverte && ! enNote() && montrerReperes( projet.trouver( ouverte ) );
}

async function blocsSources() {
	const sources = await projet.sources().catch( () => [] );
	const ouvertes = new Set( [ ...$( 'reperes-scene' ).querySelectorAll( 'details[open] summary' ) ].map( ( e ) => e.textContent ) );
	const blocs = sources.map( blocSource );
	for ( const b of blocs ) {
		b.open = ouvertes.has( b.firstChild.textContent );
	}
	const recherche = rechercheOuverte();
	if ( recherche && blocs.length ) {
		// Les sources de la question d’abord, les autres ensuite.
		const siennes = new Set( projet.sourcesDe( recherche ) );
		const [ dedans, dehors ] = [ true, false ].map( ( oui ) => blocs.filter( ( b, i ) => siennes.has( sources[ i ].titre.normalize() ) === oui ) );
		return [
			element( 'h3', 'Sources de cette recherche' ),
			...( dedans.length ? dedans : [ element( 'p', 'Aucune source rattachée.' ) ] ),
			...( dehors.length ? [ element( 'h3', 'Autres sources' ), ...dehors ] : [] ),
		];
	}
	return [ element( 'h3', 'Sources' ), ...( blocs.length ? blocs : [ element( 'p', 'Aucune source pour l’instant.' ) ] ) ];
}

async function montrerSources() {
	const texte = projet;
	const note = ouverte;
	const blocs = await blocsSources();
	if ( projet === texte && ouverte === note ) {
		$( 'reperes-scene' ).replaceChildren( ...blocs );
	}
}

const nomDuLien = ( lien ) => String( lien ).replace( /^\[\[|\]\]$/g, '' ).split( '|' ).at( -1 ).split( '/' ).at( -1 );

/* Qui est là et où. Un roman dit aussi qui perçoit et quand. */
function blocsPresence( scene ) {
	const champ = ( nom, cle ) => champPropriete( nom, scene.p[ cle ], ( v ) => projet.changer( scene.nom, cle, v ) );
	const relire = async ( action, annonce ) => {
		await agir( action, annonce );
		if ( ouverte === scene.nom ) {
			await montrerReperes( projet.trouver( scene.nom ) );
		}
	};
	const personnages = projet.fichesDe( 'Personnages' );
	const presents = [].concat( scene.p.personnages || [] );
	const ici = new Set( presents.map( ( l ) => nomDuLien( l ).normalize() ) );
	const groupe = element( 'div', '', 'presents' );
	groupe.append( element( 'h3', 'Personnages' ) );
	const ul = element( 'ul' );
	ul.append( ...presents.map( ( lien ) => {
		const nom = nomDuLien( lien );
		const fiche = personnages.find( ( f ) => f.titre.normalize() === nom.normalize() );
		const li = element( 'li' );
		const ouvrir = element( fiche ? 'button' : 'span', nom );
		const retirer = element( 'button', 'Retirer' );
		retirer.type = 'button';
		expliquer( retirer, 'explique-retirer-personnage' );
		retirer.setAttribute( 'aria-label', `Retirer ${ nom } de la scène` );
		retirer.addEventListener( 'click', async () => {
			await relire( () => projet.detacher( projet.trouver( scene.nom ), 'personnages', lien ), `${ nom } : retiré de la scène` );
			$( 'reperes-scene' ).querySelector( '.presents button, .presents select' )?.focus();
		} );
		if ( fiche ) {
			ouvrir.type = 'button';
			ouvrir.setAttribute( 'aria-label', `Ouvrir la fiche de ${ nom }` );
			ouvrir.addEventListener( 'click', () => ouvrirScene( fiche.nom ) );
		}
		li.append( ouvrir, retirer );
		return li;
	} ) );
	const absents = personnages.filter( ( f ) => ! ici.has( f.titre.normalize() ) );
	if ( presents.length ) {
		groupe.append( ul );
	}
	if ( absents.length ) {
		const p = element( 'p', '', 'ligne' );
		const choix = element( 'select' );
		choix.setAttribute( 'aria-label', 'Personnage à ajouter' );
		choix.append( ...absents.map( ( f ) => new Option( f.titre, f.nom ) ) );
		const ajouter = element( 'button', 'Ajouter' );
		ajouter.type = 'button';
		ajouter.setAttribute( 'aria-label', 'Ajouter ce personnage à la scène' );
		ajouter.addEventListener( 'click', async () => {
			const fiche = projet.trouver( choix.value );
			await relire( () => projet.rattacher( projet.trouver( scene.nom ), 'personnages', projet.dansCoffre( fiche.nom.slice( 1 ) ) ), `${ fiche.titre } : ajouté à la scène` );
			$( 'reperes-scene' ).querySelector( '.presents .ligne select, .presents button' )?.focus();
		} );
		p.append( choix, ajouter );
		groupe.append( p );
	} else if ( ! personnages.length ) {
		groupe.append( element( 'p', 'Aucune fiche pour l’instant. Créez un personnage sous le plan.', 'aide' ) );
	}
	const lieux = projet.fichesDe( 'Lieux' );
	const p = element( 'p', '', 'champ' );
	const lieu = [].concat( scene.p.lieu || [] )[ 0 ] ?? '';
	if ( lieux.length ) {
		const l = element( 'label', 'Lieu' );
		const e = element( 'select' );
		e.id = `propriete-${ ++propriete }`;
		l.htmlFor = e.id;
		const connu = lieux.find( ( f ) => f.titre.normalize() === nomDuLien( lieu ).normalize() );
		e.append( new Option( 'À choisir', '' ), ...( lieu && ! connu ? [ new Option( nomDuLien( lieu ), lieu, false, true ) ] : [] ), ...lieux.map( ( f ) => new Option( f.titre, `[[${ f.titre }]]`, false, f === connu ) ) );
		e.addEventListener( 'change', () => agir( () => projet.changer( scene.nom, 'lieu', e.value && JSON.stringify( e.value ) ), 'Lieu : enregistré' ) );
		p.append( l, e );
	}
	const ou = lieux.length ? p : champ( 'Lieu', 'lieu' );
	return projet.roman ? [ champ( 'Qui perçoit', 'qui_percoit' ), groupe, ou, champ( 'Moment', 'moment' ) ] : [ groupe, ou ];
}

/* Les dessins dont une scène d’animation a besoin. */
function blocsDessins( scene ) {
	const dessins = projet.dessinsDe( scene );
	const ul = element( 'ul', '', 'dessins' );
	ul.append( ...dessins.map( ( d ) => {
		const li = element( 'li' );
		const b = element( 'button', d.titre );
		b.type = 'button';
		b.addEventListener( 'click', () => ouvrirScene( d.nom ) );
		li.append( b, element( 'span', String( d.p.etat || 'Sans état' ), 'etat' ) );
		return li;
	} ) );
	return [ element( 'h3', 'Dessins de la scène' ), dessins.length ? ul : element( 'p', 'Aucun dessin pour l’instant. Créez-en un sous le plan.', 'aide' ) ];
}

async function montrerReperes( scene ) {
	if ( projet.article ) {
		return montrerSources();
	}
	const zone = $( 'reperes-scene' );
	if ( enNote() ) {
		zone.replaceChildren( element( 'p', projet.essai ? 'Ouvrez une section pour voir son idée, ses points à trancher et les sources à citer.' : 'Ouvrez une scène pour voir ses fils, ses points à trancher et ses faits.' ) );
		return;
	}
	const blocs = projet.recit ? blocsPresence( scene ) : [];
	blocs.push( ...( projet.essai ? [ [ 'idee', 'Ce que la section démontre' ], [ 'a_trancher', 'À trancher' ] ] : [ [ 'fil_1', 'Fil 1' ], [ 'fil_2', 'Fil 2' ], ...( projet.roman ? [ [ 'fil_3', 'Fil 3' ] ] : [] ), [ 'a_trancher', 'À trancher' ] ] )
		.map( ( [ cle, titre ] ) => champPropriete( titre, scene.p[ cle ], ( v ) => projet.changer( scene.nom, cle, v ) ) ) );
	if ( projet.animation ) {
		// Dès qu’un écran a sa durée, le script fait foi.
		if ( ! ecransDe( scene ).some( ( e ) => e.secondes ) ) {
			blocs.push( champPropriete( 'Durée prévue, en secondes', scene.p.duree, ( v ) => projet.changer( scene.nom, 'duree', v && ( /^\d+$/.test( JSON.parse( v ) ) ? JSON.parse( v ) : v ) ) ) );
		}
		blocs.push( ...blocsDessins( scene ) );
	}
	const faits = await projet.documents( scene ).catch( () => [] );
	if ( ouverte !== scene.nom ) {
		return;
	}
	if ( faits.length ) {
		blocs.push( element( 'h3', dire( 'Faits de la scène' ) ) );
		for ( const fait of faits ) {
			const d = element( 'details', '', 'fait' );
			d.append( element( 'summary', fait.titre ), element( 'p', fait.etat, 'etat' ), element( 'p', sansCommentaires( fait.corps ).trim(), 'note' ) );
			if ( ! fait.chemin ) {
				const b = element( 'button', 'Détacher' );
				b.type = 'button';
				expliquer( b, 'explique-detacher' );
				b.addEventListener( 'click', () => relierNote( () => projet.detacher( projet.trouver( scene.nom ), 'dossier', fait.lien ), 'Note détachée' ) );
				d.append( b );
			} else {
				d.append( boutonLire( fait.titre, fait.chemin ) );
			}
			blocs.push( d );
		}
	}
	const chercher = element( 'button', 'Chercher de la documentation' );
	chercher.type = 'button';
	chercher.addEventListener( 'click', () => {
		ouvrirPanneau( 'documentation' );
		$( 'doc-mots' ).focus();
	} );
	blocs.push( chercher );
	if ( projet.essai ) {
		blocs.push( ...await blocsSources() );
		if ( ouverte !== scene.nom ) {
			return;
		}
	}
	zone.replaceChildren( ...blocs );
	zone.querySelectorAll( 'textarea' ).forEach( ajuster );
}

/* Enregistrement */

function alerter( erreur ) {
	$( 'alerte' ).textContent = erreur
		? `Enregistrement impossible. Votre travail est toujours dans cette fenêtre. Vérifiez que le dossier existe encore, puis enregistrez avec Ctrl + S. (${ erreur.message })`
		: '';
}

/**
 * Enregistre la scène ouverte.
 *
 * @return {Promise<boolean>} Faux si le texte n’est pas sur le disque.
 */
function enregistrer() {
	clearTimeout( minuteur );
	return enFile( async () => {
		if ( ! ouverte || ! modifiee ) {
			return true;
		}
		const nom = ouverte;
		const texte = $( 'texte' ).value;
		try {
			await projet.enregistrerCorps( nom, texte );
		} catch ( erreur ) {
			if ( erreur instanceof Conflit ) {
				ouvrirConflit();
			} else {
				$( 'enregistrement' ).textContent = 'Non enregistré';
				alerter( erreur );
			}
			return false;
		}
		alerter( null );
		if ( ouverte === nom && $( 'texte' ).value === texte ) {
			modifiee = false;
			$( 'enregistrement' ).textContent = `Enregistré à ${ new Date().toLocaleTimeString( 'fr-FR', { hour: '2-digit', minute: '2-digit' } ).replace( ':', ' h ' ) }`;
		}
		return true;
	} );
}

function ouvrirConflit( duMur = false ) {
	conflitDuMur = duMur;
	$( 'dc-erreur' ).textContent = '';
	if ( ! $( 'dialogue-conflit' ).open ) {
		$( 'dialogue-conflit' ).showModal();
	}
}

/* Vrai quand tout ce qui est à l’écran est sur le disque. */
async function toutEnregistrer() {
	for ( const garder of [ ...enAttente ] ) {
		await garder();
	}
	if ( ! ( ! mur || await mur.enregistrer() ) || ! await enregistrer() || modifiee ) {
		return false;
	}
	if ( mur?.aSuivre ) {
		await suivreMur();
	}
	return true;
}

async function ouvrirScene( nom ) {
	if ( nom !== ouverte && await enregistrer() && ! modifiee ) {
		montrerScene( nom );
		$( 'annonce' ).textContent = `${ $( 'scene-titre' ).textContent } : ouvert`;
	}
}

/* Un geste sur la scène ouverte : on enregistre d’abord le texte, puis on agit. */
async function agir( action, annonce ) {
	if ( ! await enregistrer() ) {
		return;
	}
	try {
		await enFile( action );
		alerter( null );
		$( 'annonce' ).textContent = annonce;
	} catch ( erreur ) {
		if ( erreur instanceof Conflit ) {
			await relireTout();
			$( 'alerte' ).textContent = 'Un fichier a changé dans un autre logiciel. Le plan vient d’être relu : refaites votre geste.';
		} else {
			alerter( erreur );
		}
	}
	afficher();
}

async function relireTout() {
	await enFile( async () => {
		if ( ! projet || modifiee || enAttente.size || mur?.modifie || document.querySelector( 'dialog[open]' ) ) {
			return;
		}
		const scene = ouverte && projet.trouver( ouverte );
		const avant = scene && scene.brut;
		try {
			await projet.charger();
		} catch ( erreur ) {
			alerter( erreur );
			return;
		}
		if ( modifiee ) {
			// Du texte a été tapé pendant la relecture : garder l’ancien repère, pour qu’un changement extérieur soit signalé à l’enregistrement.
			const relue = projet.trouver( ouverte );
			if ( relue ) {
				Object.assign( relue, scene );
			} else {
				( ! enNote() ? projet.scenes : scene.nom.split( '/' )[ 2 ] ? projet.fiches : projet.notes ).push( scene );
			}
			return;
		}
		if ( ouverte && ! projet.trouver( ouverte ) ) {
			ouverte = null;
			afficher();
		} else if ( ouverte && projet.trouver( ouverte ).brut !== avant ) {
			montrerScene( ouverte );
		} else {
			afficher();
			if ( projet.avecSources ) {
				await relireSources();
			}
		}
		if ( murOuvert() ) {
			await mur.relire();
		}
	} );
}

/* Export */

function choixExport() {
	const f = new FormData( $( 'dialogue-export' ).querySelector( 'form' ) );
	const [ police, corps ] = f.get( 'police' ).split( '|' );
	return {
		scenes: f.get( 'scenes' ),
		nom: f.get( 'nom' ),
		anonyme: f.has( 'anonyme' ),
		police,
		corps: Number( corps ),
		interligne: Number( f.get( 'interligne' ) ),
		separation: f.get( 'separation' ),
		afficherCompte: f.has( 'afficherCompte' ),
	};
}

function scenesExportees( choix ) {
	const chapitre = projet.parChapitres ? $( 'de-chapitre' ).value : '';
	return projet.placees.filter( ( s ) => ( ! chapitre || lireChapitre( s.p.chapitre ).cle === chapitre ) && signesDe( s ) && ( projet.article || choix.scenes === 'toutes' || TERMINES.includes( s.p.etat ) ) );
}

/* Les fiches de source, lues à l’ouverture de l’export. */
let sourcesExport = [];

function remarquesSources( cites ) {
	const noms = new Set( sourcesExport.map( ( s ) => s.titre.normalize() ) );
	const citees = sourcesExport.filter( ( s ) => cites.has( s.titre.normalize() ) );
	const nommer = ( liste ) => liste.map( ( s ) => s.titre ).join( ', ' );
	const manque = [ ...cites ].filter( ( c ) => ! noms.has( c ) );
	const aLire = citees.filter( ( s ) => s.p.etat === 'À lire' );
	const sansAuteur = citees.filter( ( s ) => ! s.p.auteur?.length );
	return [
		manque.length && `Notes citées sans fiche dans « Sources » : ${ manque.join( ', ' ) }.`,
		aLire.length && `Sources citées, mais encore à lire : ${ nommer( aLire ) }.`,
		sansAuteur.length && `Sources citées sans auteur : ${ nommer( sansAuteur ) }.`,
	].filter( Boolean );
}

function bilanExport() {
	const choix = choixExport();
	const scenes = scenesExportees( choix );
	const c = scenes.map( ( s ) => compter( s.corps ) );
	$( 'de-bilan' ).textContent = scenes.length
		? `${ projet.article ? '' : `${ pluriel( scenes.length, dire( 'scène' ) ) }, ` }${ pluriel( c.reduce( ( t, x ) => t + x.signes, 0 ), 'signe' ) } espaces comprises, ${ pluriel( c.reduce( ( t, x ) => t + x.mots, 0 ), 'mot' ) }.`
		: projet.article ? 'L’article est vide. Écrivez-le d’abord.' : dire( 'Aucune scène à exporter. Écrivez une scène du plan, ou changez le choix ci-dessus.' );
	const remarques = [];
	const chapitre = projet.parChapitres ? $( 'de-chapitre' ).value : '';
	const absentes = projet.placees.filter( ( s ) => ! scenes.includes( s ) && ( ! chapitre || lireChapitre( s.p.chapitre ).cle === chapitre ) );
	if ( absentes.length && ! projet.article ) {
		remarques.push( `Hors du tapuscrit : ${ absentes.map( ( s ) => s.titre ).join( ', ' ) }.` );
	}
	const orphelines = projet.parChapitres && projet.chapitres.length > 1 ? scenes.filter( ( s ) => ! lireChapitre( s.p.chapitre ).valeur ) : [];
	if ( orphelines.length ) {
		remarques.push( `Sans chapitre, à la fin du tapuscrit : ${ orphelines.map( ( s ) => s.titre ).join( ', ' ) }.` );
	}
	const commentaires = scenes.reduce( ( t, s ) => t + compterCommentaires( s.corps ), 0 );
	if ( commentaires ) {
		remarques.push( `Commentaires entre %% retirés du tapuscrit : ${ nombre( commentaires ) }.` );
	}
	if ( projet.avecNotes ) {
		remarques.push( ...remarquesSources( new Set( scenes.flatMap( ( s ) => citations( s.corps ) ) ) ) );
	}
	const doutes = scenes.filter( ( s ) => s.p.a_trancher?.length );
	if ( doutes.length ) {
		remarques.push( `Point à trancher dans : ${ doutes.map( ( s ) => s.titre ).join( ', ' ) }.` );
	}
	$( 'de-remarques' ).replaceChildren( ...remarques.map( ( r ) => element( 'li', r ) ) );
	$( 'dialogue-export' ).querySelector( '[type="submit"]' ).disabled = ! scenes.length;
	$( 'de-nom' ).disabled = choix.anonyme;
}

function retablirReglages() {
	let garde = {};
	try {
		garde = JSON.parse( localStorage.getItem( 'tapuscrit' ) ) ?? {};
	} catch {}
	for ( const champ of $( 'dialogue-export' ).querySelectorAll( 'input, select' ) ) {
		if ( champ.name && champ.name in garde ) {
			if ( champ.type === 'checkbox' ) {
				champ.checked = garde[ champ.name ];
			} else if ( champ.type === 'radio' ) {
				champ.checked = champ.value === garde[ champ.name ];
			} else {
				champ.value = garde[ champ.name ];
			}
		}
	}
}

function garderReglages() {
	const garde = {};
	for ( const champ of $( 'dialogue-export' ).querySelectorAll( '[name]' ) ) {
		if ( champ.type === 'checkbox' ) {
			garde[ champ.name ] = champ.checked;
		} else if ( champ.type !== 'radio' || champ.checked ) {
			garde[ champ.name ] = champ.value;
		}
	}
	try {
		localStorage.setItem( 'tapuscrit', JSON.stringify( garde ) );
	} catch {}
}

/* Gestes */

/* Où sont les textes : un coffre Obsidian et un dossier, ou un dossier quelconque. */

let reglagesLieu = null;

async function demanderLieu() {
	reglagesLieu = await emplacements();
	const { coffres, coffre, sousDossier } = reglagesLieu;
	$( 'dl-erreur' ).textContent = '';
	// Sans coffre, il ne reste que le choix d’un dossier.
	$( coffres.length ? 'dl-obsidian' : 'dl-autre' ).checked = true;
	$( 'dl-sous-dossier' ).value = sousDossier;
	// Au premier choix, les deux cases sont cochées : la fois suivante, la page s’ouvre au bon endroit.
	$( 'dl-coffre-defaut' ).checked = true;
	$( 'dl-coffre' ).replaceChildren( ...coffres.map( ( c ) => new Option( c.nom, c.chemin, false, c.chemin === coffre ) ) );
	await montrerCoffre();
	basculerLieu();
	$( 'dialogue-lieu' ).showModal();
	$( coffres.length ? 'dl-coffre' : 'dl-valider' ).focus();
}

async function montrerCoffre() {
	const chemin = $( 'dl-coffre' ).value;
	const connu = reglagesLieu.dossiers[ chemin ];
	$( 'dl-coffre-chemin' ).textContent = chemin || 'Aucun coffre trouvé. Cliquez sur « Parcourir... » pour choisir le dossier de votre coffre.';
	const { dossiers, propose } = chemin ? await dossiersDuCoffre( chemin ) : { dossiers: [], propose: '' };
	const choisi = connu !== undefined && ( connu === '' || dossiers.includes( connu ) ) ? connu : propose;
	$( 'dl-dossier' ).replaceChildren( new Option( 'Le coffre entier', '' ), ...dossiers.sort( ( a, b ) => a.localeCompare( b, 'fr', { numeric: true } ) ).map( ( d ) => new Option( d.replaceAll( '/', ' / ' ), d, false, d === choisi ) ) );
	$( 'dl-coffre-defaut' ).checked = ! reglagesLieu.coffre || reglagesLieu.coffre === chemin;
	montrerCaseDossier();
}

function montrerCaseDossier() {
	const connu = reglagesLieu.dossiers[ $( 'dl-coffre' ).value ];
	$( 'dl-dossier-defaut' ).checked = connu === undefined || connu === $( 'dl-dossier' ).value;
	// Un atelier commencé avant la version 0.22.0 garde son sous-dossier.
	const ancien = [ $( 'dl-dossier' ).value, 'Outil d\'écriture' ].filter( Boolean ).join( '/' );
	if ( $( 'dl-sous-dossier' ).value === 'ebauchoir' && [ ...$( 'dl-dossier' ).options ].some( ( o ) => o.value === ancien ) ) {
		$( 'dl-sous-dossier' ).value = 'Outil d\'écriture';
	}
}

function basculerLieu() {
	const obsidian = $( 'dl-obsidian' ).checked;
	$( 'dl-coffres' ).hidden = ! obsidian;
	$( 'dl-valider' ).textContent = obsidian ? 'Voir mes textes' : 'Choisir le dossier...';
	$( 'dl-valider' ).disabled = obsidian && ! $( 'dl-coffre' ).value;
}

async function essayerLieu( action ) {
	$( 'dl-erreur' ).textContent = '';
	try {
		await action();
	} catch ( erreur ) {
		$( 'dl-erreur' ).textContent = `Ce choix ne convient pas. Vérifiez le coffre, le dossier et le nom du sous-dossier. (${ erreur.message })`;
	}
}

$( 'ouvrir' ).addEventListener( 'click', () => essayer( demanderLieu ) );
$( 'dl-obsidian' ).addEventListener( 'change', basculerLieu );
$( 'dl-autre' ).addEventListener( 'change', basculerLieu );
$( 'dl-coffre' ).addEventListener( 'change', () => essayerLieu( montrerCoffre ) );
$( 'dl-dossier' ).addEventListener( 'change', montrerCaseDossier );
$( 'dl-parcourir' ).addEventListener( 'click', () => essayerLieu( () => choisirDans( 'Choisir un coffre', $( 'dl-coffre' ).value, async ( { nom, chemin } ) => {
	if ( ! [ ...$( 'dl-coffre' ).options ].some( ( o ) => o.value === chemin ) ) {
		$( 'dl-coffre' ).append( new Option( nom, chemin ) );
	}
	$( 'dl-coffre' ).value = chemin;
	await montrerCoffre();
	basculerLieu();
} ) ) );
$( 'dialogue-lieu' ).querySelector( 'form' ).addEventListener( 'submit', ( e ) => {
	e.preventDefault();
	essayerLieu( async () => {
		if ( $( 'dl-autre' ).checked ) {
			await choisirDans( 'Ouvrir un dossier', '', async ( { chemin } ) => {
				const dossier = await choisirDossier( chemin );
				$( 'dialogue-lieu' ).close();
				await essayer( () => recevoir( dossier ) );
			} );
			return;
		}
		const { dossier, sousDossier } = await choisirEmplacement( {
			coffre: $( 'dl-coffre' ).value,
			dossier: $( 'dl-dossier' ).value,
			coffreDefaut: $( 'dl-coffre-defaut' ).checked,
			dossierDefaut: $( 'dl-dossier-defaut' ).checked,
			sousDossier: $( 'dl-sous-dossier' ).value.trim(),
		} );
		outil = sousDossier;
		parDefaut = dossier;
		$( 'dialogue-lieu' ).close();
		await essayer( () => recevoir( dossier ) );
	} );
} );

/* Choix d’un dossier dans la page */

let lieu = null;
let apresDossier = null;

async function choisirDans( titre, depart, suite ) {
	$( 'dd-erreur' ).textContent = '';
	$( 'dd-titre' ).textContent = titre;
	apresDossier = suite;
	await montrerDossier( depart );
	$( 'dialogue-dossier' ).showModal();
	$( 'dd-ouvrir' ).focus();
}

function boutonDossier( nom, chemin, detail = '' ) {
	const b = element( 'button', nom );
	b.type = 'button';
	if ( detail ) {
		b.append( element( 'span', detail, 'aide' ) );
	}
	b.addEventListener( 'click', async () => {
		$( 'dd-erreur' ).textContent = '';
		try {
			await montrerDossier( chemin );
			$( 'dd-lieu' ).focus();
		} catch ( erreur ) {
			$( 'dd-erreur' ).textContent = `« ${ nom } » ne s’ouvre pas. Choisissez un autre dossier. (${ erreur.message })`;
		}
	} );
	return b;
}

async function montrerDossier( chemin ) {
	lieu = await parcourir( chemin );
	$( 'dd-lieu' ).textContent = lieu.chemin;
	$( 'dd-raccourcis' ).replaceChildren( ...lieu.raccourcis.map( ( r ) => boutonDossier( r.nom, r.chemin ) ) );
	const lignes = lieu.dossiers.sort( ( a, b ) => a.nom.localeCompare( b.nom, 'fr', { numeric: true } ) )
		.map( ( d ) => boutonDossier( d.nom, d.chemin, d.texte ? 'texte' : '' ) );
	if ( lieu.parent ) {
		lignes.unshift( boutonDossier( 'Remonter d’un dossier', lieu.parent ) );
	}
	$( 'dd-liste' ).replaceChildren( ...lignes.map( ( b ) => {
		const li = element( 'li' );
		li.append( b );
		return li;
	} ) );
	$( 'dd-liste' ).scrollTop = 0;
	$( 'dd-vide' ).hidden = lieu.dossiers.length > 0;
	$( 'dd-ouvrir' ).textContent = lieu.parent ? `Ouvrir « ${ lieu.nom } »` : 'Ouvrir ce dossier';
	$( 'dd-ouvrir' ).disabled = ! lieu.parent;
}

$( 'dialogue-dossier' ).querySelector( 'form' ).addEventListener( 'submit', async ( e ) => {
	e.preventDefault();
	try {
		await apresDossier( lieu );
		$( 'dialogue-dossier' ).close();
	} catch ( erreur ) {
		$( 'dd-erreur' ).textContent = `Le dossier ne s’ouvre pas. Choisissez-en un autre. (${ erreur.message })`;
	}
} );

$( 'voir-plan' ).addEventListener( 'click', ( e ) => basculer( e.currentTarget, 'plan' ) );
$( 'voir-reperes' ).addEventListener( 'click', () => ouvrirPanneau( $( 'reperes' ).hidden ? 'reperes' : '' ) );
$( 'voir-documentation' ).addEventListener( 'click', () => ouvrirPanneau( $( 'documentation' ).hidden ? 'documentation' : 'reperes' ) );

/* À droite, un seul panneau à la fois : les repères ou la documentation. */
function ouvrirPanneau( id ) {
	if ( id && enCote() ) {
		montrerMur( '' );
	}
	for ( const n of [ 'reperes', 'documentation' ] ) {
		$( n ).hidden = n !== id;
		$( `voir-${ n }` ).setAttribute( 'aria-expanded', String( n === id ) );
	}
	if ( id === 'documentation' ) {
		documentation.montrer();
	}
	document.querySelectorAll( '#reperes .champ textarea, #formulaire textarea' ).forEach( ajuster );
}

function basculer( bouton, id ) {
	$( id ).hidden = ! $( id ).hidden;
	bouton.setAttribute( 'aria-expanded', String( ! $( id ).hidden ) );
}

$( 'voir-guide' ).addEventListener( 'click', () => {
	$( 'dialogue-guide' ).showModal();
	$( 'dialogue-guide' ).scrollTop = 0;
} );

/* Vrai si tout est enregistré. Sinon la page dit pourquoi le texte reste ouvert. */
async function quitterTexte() {
	const attendre = new Promise( ( r ) => setTimeout( r, 8000, false ) );
	let raison = 'Cliquez sur « Enregistrer », puis recommencez.';
	try {
		if ( await Promise.race( [ toutEnregistrer(), attendre ] ) ) {
			return true;
		}
	} catch ( erreur ) {
		raison = `Recommencez dans un instant. (${ erreur.message })`;
	}
	if ( ! $( 'alerte' ).textContent && ! $( 'dialogue-conflit' ).open ) {
		$( 'alerte' ).textContent = `Ce texte reste ouvert : son enregistrement n’est pas terminé. ${ raison }`;
	}
	return false;
}

$( 'changer-texte' ).addEventListener( 'click', async () => {
	$( 'alerte' ).textContent = '';
	if ( ! await quitterTexte() ) {
		return;
	}
	try {
		const textes = await trouverTextes( racine, outil );
		$( 'dx-texte' ).value = '';
		listerTextes( textes );
		$( 'dialogue-textes' ).showModal();
	} catch ( erreur ) {
		$( 'alerte' ).textContent = `La liste des textes ne s’affiche pas. Votre travail est enregistré. (${ erreur.message })`;
	}
} );

$( 'dialogue-textes' ).addEventListener( 'submit', async () => {
	const t = trouves.find( ( x ) => x.chemin === $( 'dx-texte' ).value );
	if ( ! t || t.chemin === cheminOuvert ) {
		return;
	}
	ouvrirEnGrand();
	try {
		await ouvrirTexte( t );
	} catch ( erreur ) {
		$( 'alerte' ).textContent = `« ${ t.titre } » ne s’ouvre pas. Vérifiez que son dossier existe encore. (${ erreur.message })`;
	}
} );

$( 'dx-creer' ).addEventListener( 'click', () => {
	$( 'dialogue-textes' ).close();
	demanderTexte();
} );

$( 'dx-accueil' ).addEventListener( 'click', async () => {
	$( 'dialogue-textes' ).close();
	projet = null;
	mur = null;
	ouverte = null;
	$( 'atelier' ).hidden = true;
	$( 'accueil' ).hidden = false;
	$( 'accueil' ).append( $( 'guide' ) );
	document.title = 'Ébauchoir';
	$( 'choix' ).hidden = true;
	$( 'ouvrir' ).focus();
	annoncerVersion();
	await essayer( async () => {
		const textes = await trouverTextes( racine, outil );
		if ( atelier || racine.maison || textes.length > 1 ) {
			await recevoir( racine );
		}
	} );
} );

/* Mise à jour */

let publiee = null;
let versionOuverte = '';
let installation = false;

const direVersion = () => publiee.installer ? 'Ébauchoir enregistre vos textes, télécharge la version, s’arrête un instant, puis revient à l’accueil. Vos réglages restent en place.' : 'Téléchargez-la sur GitHub, puis remplacez l’ancien programme.';

function montrerVersion() {
	$( 'maj' ).hidden = ! publiee;
	if ( publiee ) {
		$( 'maj-titre' ).textContent = `La version ${ publiee.version } est disponible`;
		$( 'maj-etat' ).textContent = direVersion();
		$( 'maj-installer' ).hidden = ! publiee.installer;
		$( 'maj-page' ).href = $( 'dj-page' ).href = publiee.page;
	}
}

async function annoncerVersion() {
	// Sans réseau, l’outil marche comme d’habitude : rien à signaler.
	publiee = await versionPubliee().catch( () => null );
	montrerVersion();
}

/* Demandée par l’auteur, la recherche interroge GitHub tout de suite et donne toujours une réponse. */
async function chercherVersion() {
	const dire = ( t ) => {
		$( 'dj-etat' ).textContent = t;
	};
	$( 'dj-page' ).hidden = $( 'dj-installer' ).hidden = true;
	dire( 'Recherche...' );
	$( 'dialogue-maj' ).showModal();
	try {
		publiee = await versionPubliee( true );
	} catch ( erreur ) {
		dire( erreur.name === 'NetworkError' ? erreur.message : `La recherche n’a pas abouti. Vérifiez votre connexion, puis recommencez dans quelques minutes. (${ erreur.message })` );
		return;
	}
	montrerVersion();
	$( 'dj-page' ).hidden = ! publiee;
	$( 'dj-installer' ).hidden = ! publiee?.installer;
	dire( publiee ? `La version ${ publiee.version } est disponible. ${ direVersion() }` : `Ébauchoir est à jour. La version ${ versionOuverte } est la dernière publiée.` );
}
for ( const bouton of document.querySelectorAll( '.chercher-maj' ) ) {
	bouton.addEventListener( 'click', chercherVersion );
}

/* Les autres onglets d’Ébauchoir enregistrent leur texte avant l’arrêt du programme. */
const onglets = new BroadcastChannel( 'ebauchoir' );
let reponses = null;
onglets.addEventListener( 'message', async ( { data } ) => {
	if ( data === 'enregistrer' && projet ) {
		onglets.postMessage( 'attendre' );
		onglets.postMessage( await quitterTexte() ? 'pret' : 'refus' );
	} else if ( reponses && data in reponses ) {
		reponses[ data ]++;
	}
} );

async function ongletsPrets() {
	reponses = { attendre: 0, pret: 0, refus: 0 };
	onglets.postMessage( 'enregistrer' );
	const debut = Date.now();
	do {
		await new Promise( ( r ) => setTimeout( r, 500 ) );
	} while ( reponses.pret + reponses.refus < reponses.attendre && Date.now() - debut < 10000 );
	return reponses.pret === reponses.attendre;
}

/* Pendant l’installation, la fenêtre reste ouverte : rien ne se tape dans un texte que la page va fermer. */
async function installer( dire ) {
	installation = true;
	const boutons = [ 'maj-installer', 'dj-installer', 'dj-fermer' ].map( $ );
	boutons.forEach( ( b ) => {
		b.disabled = true;
	} );
	try {
		if ( projet && ! await quitterTexte() ) {
			dire( 'Votre texte n’est pas enregistré, la mise à jour attend. Fermez cette fenêtre, cliquez sur « Enregistrer », puis recommencez.' );
			return;
		}
		if ( ! await ongletsPrets() ) {
			dire( 'Un texte ouvert dans un autre onglet n’est pas enregistré. Enregistrez-le, puis recommencez.' );
			return;
		}
		dire( 'Téléchargement...' );
		await installerVersion();
		dire( 'Installation...' );
		for ( let i = 0; i < 90; i++ ) {
			await new Promise( ( r ) => setTimeout( r, 1000 ) );
			const etat = await etatRelais().catch( () => null );
			if ( etat?.version === publiee.version ) {
				location.reload();
				return;
			}
		}
		dire( 'La nouvelle version ne répond pas. Ouvrez Ébauchoir avec son icône. S’il ne s’ouvre pas, téléchargez l’installateur sur GitHub.' );
	} catch ( erreur ) {
		dire( `La mise à jour n’a pas été installée. L’ancienne version reste en place. Recommencez plus tard. (${ erreur.message })` );
	} finally {
		installation = false;
		boutons.forEach( ( b ) => {
			b.disabled = false;
		} );
	}
}
for ( const lieu of [ 'maj', 'dj' ] ) {
	$( `${ lieu }-installer` ).addEventListener( 'click', () => installer( ( t ) => {
		$( `${ lieu }-etat` ).textContent = t;
	} ) );
}
$( 'dialogue-maj' ).addEventListener( 'cancel', ( e ) => installation && e.preventDefault() );

function signalerSaisie() {
	modifiee = true;
	$( 'enregistrement' ).textContent = 'Modifié';
	afficherComptes();
	if ( projet.article && ! enNote() ) {
		afficherParties();
	}
	clearTimeout( minuteur );
	minuteur = setTimeout( enregistrer, DELAI );
}

$( 'texte' ).addEventListener( 'input', signalerSaisie );
window.addEventListener( 'resize', () => document.querySelectorAll( '#reperes .champ textarea, #formulaire textarea' ).forEach( ajuster ) );

async function poserTrame() {
	await agir( async () => montrerScene( await projet.completerFiche() ), 'Trame ajoutée' );
	entrerDansFiche();
}
$( 'creer-fiche' ).addEventListener( 'click', poserTrame );
$( 'trame' ).addEventListener( 'click', async () => {
	if ( enNote() ) {
		await poserTrame();
		return;
	}
	await agir( async () => montrerScene( await projet.completerScript( ouverte ) ), 'Tableau ajouté' );
	ecrireIci();
} );
$( 'remplir-fiche' ).addEventListener( 'click', async () => {
	await ouvrirScene( projet.nomFiche );
	if ( ouverte === projet.nomFiche ) {
		entrerDansFiche();
	}
} );

$( 'enregistrer' ).addEventListener( 'click', enregistrer );
document.addEventListener( 'keydown', ( e ) => {
	if ( ( e.ctrlKey || e.metaKey ) && ! e.altKey && e.key.toLowerCase() === 's' ) {
		e.preventDefault();
		if ( projet ) {
			toutEnregistrer();
		}
	}
} );
window.addEventListener( 'beforeunload', ( e ) => {
	if ( modifiee || enAttente.size || mur?.modifie ) {
		e.preventDefault();
	}
} );
window.addEventListener( 'focus', () => projet && relireTout() );
document.addEventListener( 'visibilitychange', () => document.hidden && projet && toutEnregistrer() );

$( 'etat' ).addEventListener( 'change', ( e ) => {
	const { value } = e.target;
	agir( () => projet.changer( ouverte, 'etat', value ), `État : ${ value }` );
} );
const deplacer = ( pas ) => async () => {
	if ( projet.parChapitres ) {
		const avant = lireChapitre( projet.trouver( ouverte ).p.chapitre ).cle;
		await agir( () => projet.decaler( ouverte, pas ), dire( 'Scène déplacée' ) );
		const c = projet.chapitres.find( ( x ) => x.scenes.some( ( s ) => s.nom === ouverte ) );
		if ( c && c.cle !== avant ) {
			$( 'annonce' ).textContent = `${ dire( 'Scène' ) } passée dans « ${ intituler( c ) } »`;
		}
		return;
	}
	const rang = projet.placees.findIndex( ( s ) => s.nom === ouverte );
	agir( () => projet.placer( ouverte, rang + pas ), `${ dire( 'Scène' ) } déplacée au rang ${ rang + pas + 1 }` );
};

/* Place une scène au rang voulu, dans le plan ou dans un chapitre. */
async function deplacerAu( nom, position, chapitre ) {
	const { titre } = projet.trouver( nom );
	await agir( () => projet.parChapitres ? projet.ranger( nom, chapitre, position ) : projet.placer( nom, position ), `« ${ titre } » déplacée au rang ${ position + 1 }${ projet.parChapitres && chapitre ? `, dans « ${ intituler( lireChapitre( chapitre ) ) } »` : '' }` );
}
$( 'rang' ).addEventListener( 'change', ( e ) => deplacerAu( ouverte, Number( e.target.value ), projet.parChapitres ? lireChapitre( projet.trouver( ouverte ).p.chapitre ).valeur : '' ) );
suivreGlisser( $( 'plan' ), deplacerAu );

$( 'monter' ).addEventListener( 'click', deplacer( -1 ) );
$( 'descendre' ).addEventListener( 'click', deplacer( 1 ) );
$( 'placer' ).addEventListener( 'click', () => {
	const placee = projet.trouver( ouverte ).ordre !== null;
	agir( () => placee || ! projet.parChapitres ? projet.placer( ouverte, placee ? null : projet.placees.length ) : projet.ranger( ouverte, lireChapitre( projet.trouver( ouverte ).p.chapitre ).valeur ), dire( placee ? 'Scène retirée du plan' : 'Scène placée à la fin du plan' ) );
} );

$( 'chapitre' ).addEventListener( 'change', ( e ) => {
	const { value } = e.target;
	const nouveau = value === NOUVEAU;
	agir( () => projet.ranger( ouverte, nouveau ? null : value ), nouveau ? dire( 'Scène placée dans un nouveau chapitre' ) : `${ dire( 'Scène' ) } rangée dans « ${ intituler( lireChapitre( value ) ) } »` );
} );

/* Le chapitre : son titre, son numéro, sa place. */
async function demanderChapitre( cle ) {
	if ( ! await enregistrer() ) {
		return;
	}
	const c = projet.chapitres.find( ( x ) => x.cle === cle );
	const autres = projet.chapitres.filter( ( x ) => x.numero !== null && x !== c );
	chapitreModifie = cle;
	$( 'dc2-nom' ).value = c.titre;
	$( 'dc2-numero' ).checked = c.numero !== null;
	const rang = c.numero === null ? autres.length : autres.filter( ( x ) => x.numero < c.numero ).length;
	$( 'dc2-place' ).replaceChildren( new Option( 'En premier', '0', false, rang === 0 ), ...autres.map( ( x, i ) => new Option( `Après « ${ intituler( x ) } »`, String( i + 1 ), false, rang === i + 1 ) ) );
	$( 'dc2-erreur' ).textContent = '';
	basculerNumero();
	$( 'dialogue-chapitre' ).showModal();
	$( 'dc2-nom' ).focus();
}

function basculerNumero() {
	const oui = $( 'dc2-numero' ).checked;
	$( 'dc2-libelle' ).textContent = oui ? 'Titre (facultatif)' : 'Titre';
	$( 'dc2-place-ligne' ).hidden = ! oui;
}
$( 'dc2-numero' ).addEventListener( 'change', basculerNumero );

$( 'dialogue-chapitre' ).querySelector( 'form' ).addEventListener( 'submit', async ( e ) => {
	e.preventDefault();
	try {
		await enFile( () => projet.changerChapitre( chapitreModifie, $( 'dc2-nom' ).value, $( 'dc2-numero' ).checked, Number( $( 'dc2-place' ).value ) ) );
		$( 'dialogue-chapitre' ).close();
		afficher();
		$( 'annonce' ).textContent = 'Chapitre modifié';
	} catch ( erreur ) {
		if ( erreur instanceof Conflit ) {
			$( 'dialogue-chapitre' ).close();
			await relireTout();
			$( 'alerte' ).textContent = 'Un fichier a changé dans un autre logiciel. Le plan vient d’être relu : refaites votre geste.';
			return;
		}
		$( 'dc2-erreur' ).textContent = ! ( erreur instanceof RangeError )
			? `Le chapitre n’a pas été modifié en entier. Vérifiez que le dossier existe encore, puis recommencez. (${ erreur.message })`
			: erreur.message === 'pris' ? 'Un chapitre porte déjà ce titre. Choisissez-en un autre.' : 'Un chapitre sans numéro a besoin d’un titre, par exemple « Prologue ».';
		$( 'dc2-nom' ).focus();
	}
} );

/* Personnages, lieux, recherches, dessins */

const demanderPersonnage = ( genre, titre, libelle = 'Nom' ) => async () => {
	if ( await enregistrer() && ! modifiee ) {
		genreFiche = genre;
		$( 'df-titre' ).textContent = titre;
		$( 'df-libelle' ).textContent = libelle;
		sceneDuDessin = genre === 'Dessins' && ouverte && ! enNote() ? ouverte : '';
		$( 'df-aide' ).hidden = ! sceneDuDessin;
		$( 'df-aide' ).textContent = sceneDuDessin ? `Ce dessin sera rattaché à la scène « ${ projet.trouver( sceneDuDessin ).titre } ».` : '';
		$( 'df-nom' ).value = '';
		$( 'df-erreur' ).textContent = '';
		$( 'dialogue-fiche' ).showModal();
	}
};
$( 'nouveau-personnage' ).addEventListener( 'click', demanderPersonnage( 'Personnages', 'Créer un personnage' ) );
$( 'nouveau-lieu' ).addEventListener( 'click', demanderPersonnage( 'Lieux', 'Créer un lieu' ) );
$( 'nouvelle-recherche' ).addEventListener( 'click', demanderPersonnage( 'Recherches', 'Créer une recherche', 'Question' ) );
$( 'nouveau-dessin' ).addEventListener( 'click', demanderPersonnage( 'Dessins', 'Créer un dessin' ) );
$( 'dialogue-fiche' ).querySelector( 'form' ).addEventListener( 'submit', async ( e ) => {
	e.preventDefault();
	try {
		const nom = await enFile( () => projet.creerFiche( genreFiche, $( 'df-nom' ).value, sceneDuDessin ) );
		$( 'dialogue-fiche' ).close();
		montrerScene( nom );
		entrerDansFiche();
	} catch ( erreur ) {
		$( 'df-erreur' ).textContent = erreur instanceof RangeError
			? genreFiche === 'Recherches' ? 'Il manque la question. Écrivez-la, même provisoire.' : 'Il manque un nom. Écrivez-en un, même provisoire.'
			: `La fiche n’a pas été créée. Vérifiez que le dossier existe encore, puis recommencez. (${ erreur.message })`;
		$( 'df-nom' ).focus();
	}
} );

$( 'couper' ).addEventListener( 'click', async () => {
	const zone = $( 'texte' );
	const [ debut, fin ] = [ zone.selectionStart, zone.selectionEnd ];
	const passage = zone.value.slice( debut, fin );
	if ( ! passage.trim() ) {
		$( 'alerte' ).textContent = 'Aucun passage sélectionné. Sélectionnez le texte à retirer, puis « Mettre en chute ».';
		zone.focus();
		return;
	}
	try {
		await enFile( () => projet.couper( ouverte, passage ) );
	} catch ( erreur ) {
		alerter( erreur );
		return;
	}
	alerter( null );
	zone.focus();
	if ( zone.value.slice( debut, fin ) === passage ) {
		zone.setSelectionRange( debut, fin );
		// Cette commande garde l’annulation par Ctrl + Z, que setRangeText efface.
		document.execCommand( 'delete' );
	}
	$( 'annonce' ).textContent = 'Passage copié dans « Chutes »';
} );

for ( const bouton of document.querySelectorAll( 'dialog .annuler' ) ) {
	bouton.addEventListener( 'click', () => bouton.closest( 'dialog' ).close() );
}

$( 'nouvelle-scene' ).addEventListener( 'click', async () => {
	if ( await enregistrer() && ! modifiee ) {
		$( 'ds-nom' ).value = '';
		if ( projet.parChapitres ) {
			const scene = ouverte && ! enNote() ? projet.trouver( ouverte ) : projet.placees.at( -1 );
			remplirChapitres( $( 'ds-chapitre' ), scene ? lireChapitre( scene.p.chapitre ).cle : null );
		}
		$( 'ds-erreur' ).textContent = '';
		$( 'dialogue-scene' ).showModal();
	}
} );
function demanderTexte() {
	$( 'dt-nom' ).value = '';
	$( 'dt-erreur' ).textContent = '';
	$( 'dt-lieu' ).textContent = `Son dossier sera rangé dans « ${ [ racine.name, rangement() ].filter( Boolean ).join( ' / ' ) } ».`;
	$( 'dialogue-texte' ).showModal();
}
$( 'nouveau-texte' ).addEventListener( 'click', demanderTexte );

$( 'dialogue-texte' ).querySelector( 'form' ).addEventListener( 'submit', async ( e ) => {
	e.preventDefault();
	$( 'dt-creer' ).disabled = true;
	try {
		const texte = await creerTexte( racine, rangement(), $( 'dialogue-texte' ).querySelector( '[name=format]:checked' ).value, $( 'dt-nom' ).value, racine.coffre ?? racine.name );
		$( 'dialogue-texte' ).close();
		ouvrirEnGrand();
		await ouvrirTexte( texte, true );
	} catch ( erreur ) {
		$( 'dt-erreur' ).textContent = ! ( erreur instanceof RangeError )
			? `Le texte n’a pas été créé en entier. Vérifiez que le dossier existe encore, puis recommencez. (${ erreur.message })`
			: erreur.message === 'pris' ? 'Un dossier porte déjà ce nom. Choisissez un autre titre.' : 'Écrivez un titre avec au moins une lettre ou un chiffre.';
		$( 'dt-nom' ).focus();
	} finally {
		$( 'dt-creer' ).disabled = false;
	}
} );

$( 'dialogue-scene' ).querySelector( 'form' ).addEventListener( 'submit', async ( e ) => {
	e.preventDefault();
	try {
		const nom = await enFile( () => projet.creer( $( 'ds-nom' ).value, $( 'ds-chapitre' ).value === NOUVEAU ? null : $( 'ds-chapitre' ).value ) );
		$( 'dialogue-scene' ).close();
		montrerScene( nom );
		ecrireIci();
	} catch ( erreur ) {
		$( 'ds-erreur' ).textContent = erreur instanceof RangeError
			? 'Il manque un titre. Écrivez-en un, même provisoire.'
			: `La ${ dire( 'scène' ) } n’a pas pu être créée. Rouvrez le dossier, puis recommencez. (${ erreur.message })`;
		$( 'ds-nom' ).focus();
	}
} );

/* Article */

$( 'nouvelle-partie' ).addEventListener( 'click', async () => {
	if ( ! await ouvrirArticle() ) {
		return;
	}
	const zone = $( 'texte' );
	const fin = zone.value.trimEnd().length;
	zone.focus();
	zone.setSelectionRange( fin, zone.value.length );
	inserer( `${ fin ? '\n\n' : '' }## ` );
	zone.scrollTop = zone.scrollHeight;
} );
$( 'contexte' ).addEventListener( 'change', ( e ) => {
	const { value } = e.target;
	agir( () => projet.changerFiche( 'contexte', value ), `Contexte : ${ value }` );
} );
$( 'etape' ).addEventListener( 'change', ( e ) => {
	const { value } = e.target;
	agir( () => projet.changerFiche( 'etape', value ), `Étape : ${ value }` );
} );

const CHAMPS_FICHE = [ 'do-nom', 'do-auteur', 'do-lien', 'do-extrait', 'do-retenu' ];

/* Une fiche abandonnée garde sa saisie, jusqu’à ce qu’elle soit créée ou que l’on change de texte. */
function viderFiche() {
	for ( const id of CHAMPS_FICHE ) {
		$( id ).value = '';
	}
	$( 'do-scene' ).checked = true;
}

function demanderFiche() {
	const article = projet.avecSources;
	const scene = ! article && ouverte && ! enNote();
	$( 'do-ou' ).textContent = `Elle s’enregistre dans « ${ article ? 'Sources' : 'Dossier' } », dans le dossier de ce texte.`;
	$( 'do-etat' ).replaceChildren( ...( article ? LECTURES : FAITS ).map( ( e ) => new Option( e ) ) );
	const recherche = rechercheOuverte();
	$( 'do-scene-ligne' ).hidden = ! scene && ! recherche;
	$( 'do-scene-nom' ).textContent = recherche ? `Rattacher à la recherche « ${ recherche.titre } »` : dire( 'Rattacher à la scène ouverte' );
	$( 'do-erreur' ).textContent = '';
	$( 'dialogue-source' ).showModal();
	$( 'do-nom' ).focus();
}

$( 'nouvelle-source' ).addEventListener( 'click', demanderFiche );
$( 'dialogue-source' ).querySelector( 'form' ).addEventListener( 'submit', async ( e ) => {
	e.preventDefault();
	const [ titre, auteur, lien, extrait, retenu ] = CHAMPS_FICHE.map( ( id ) => $( id ).value );
	const fiche = { auteur, lien, extrait, retenu, etat: $( 'do-etat' ).value };
	try {
		const chemin = await enFile( async () => projet.avecSources ? projet.dansCoffre( `Sources/${ await projet.creerSource( titre, fiche ) }` ) : projet.creerFait( titre, fiche ) );
		$( 'dialogue-source' ).close();
		const attacher = ! $( 'do-scene-ligne' ).hidden && $( 'do-scene' ).checked;
		viderFiche();
		if ( attacher && projet.fond ) {
			await rattacherSource( chemin.split( '/' ).at( -1 ) );
			$( 'annonce' ).textContent = 'Source créée et rattachée à la recherche';
		} else if ( attacher ) {
			await relierNote( () => projet.rattacher( projet.trouver( ouverte ), 'dossier', chemin ), dire( 'Fiche créée et rattachée à la scène' ) );
		} else {
			$( 'annonce' ).textContent = 'Fiche créée';
		}
		if ( projet.avecSources ) {
			await relireSources();
		}
		if ( documentation.ouverte ) {
			await documentation.lire( chemin );
		}
	} catch ( erreur ) {
		$( 'do-erreur' ).textContent = erreur instanceof RangeError
			? 'Il manque un titre. Écrivez-en un, même provisoire.'
			: `La fiche n’a pas été créée. Vérifiez que le dossier existe encore, puis recommencez. (${ erreur.message })`;
		$( 'do-nom' ).focus();
	}
} );

$( 'publier' ).addEventListener( 'click', async () => {
	if ( ! await toutEnregistrer() ) {
		return;
	}
	const { corps } = projet.scenes[ 0 ];
	const c = compter( corps );
	const sources = sourcesExport = await projet.sources().catch( () => [] );
	const aLire = projet.fond ? [] : sources.filter( ( s ) => s.p.etat === 'À lire' );
	const remarques = [];
	const commentaires = compterCommentaires( corps );
	if ( commentaires ) {
		remarques.push( `Commentaires retirés de la sortie : ${ nombre( commentaires ) }.` );
	}
	if ( /!\[\[/.test( corps ) ) {
		remarques.push( 'Les images du coffre ne sont pas copiées. Ajoutez-les dans WordPress.' );
	}
	if ( /^# /m.test( corps ) ) {
		remarques.push( 'Un intertitre utilise le niveau 1, réservé au titre de la page. Commencez les parties par ##.' );
	}
	if ( aLire.length ) {
		remarques.push( `Sources encore à lire : ${ aLire.map( ( s ) => s.titre ).join( ', ' ) }.` );
	}
	if ( projet.fond ) {
		remarques.push( ...remarquesSources( new Set( citations( corps ) ) ) );
		const ouvertes = projet.fiches.filter( ( f ) => ! [ 'Répondue', 'Sans réponse' ].includes( f.p.etat ) );
		if ( ouvertes.length ) {
			remarques.push( `Recherches pas encore closes : ${ ouvertes.map( ( f ) => f.titre ).join( ', ' ) }.` );
		}
	}
	$( 'dp-bilan' ).textContent = c.signes ? `${ pluriel( c.signes, 'signe' ) }, ${ pluriel( c.mots, 'mot' ) }.` : 'L’article est vide. Écrivez-le d’abord.';
	$( 'dp-remarques' ).replaceChildren( ...remarques.map( ( r ) => element( 'li', r ) ) );
	$( 'dp-copier' ).disabled = $( 'dp-enregistrer' ).disabled = ! c.signes;
	$( 'dp-resultat' ).textContent = '';
	$( 'dp-erreur' ).textContent = '';
	$( 'dialogue-publier' ).showModal();
} );
/* Les notes et la liste des sources, pour une page web : le titre de la source porte le lien. */
function notesPourBlog() {
	const { corps } = projet.scenes[ 0 ];
	return {
		deployer: ( note ) => deployer( note, sourcesExport, true ),
		bibliographie: projet.fond ? bibliographie( sourcesExport, citations( corps ), $( 'dp-biblio' ).value, true ) : [],
	};
}
$( 'dp-copier' ).addEventListener( 'click', () => {
	const { corps } = projet.scenes[ 0 ];
	let copie = false;
	const remplir = ( e ) => {
		e.preventDefault();
		e.clipboardData.setData( 'text/html', enHtml( corps, notesPourBlog() ) );
		e.clipboardData.setData( 'text/plain', enMarkdown( corps, notesPourBlog() ) );
		copie = true;
	};
	document.addEventListener( 'copy', remplir );
	document.execCommand( 'copy' );
	document.removeEventListener( 'copy', remplir );
	$( 'dp-resultat' ).textContent = copie ? 'Article copié. Collez-le dans l’éditeur de WordPress.' : '';
	$( 'dp-erreur' ).textContent = copie ? '' : 'Le navigateur a refusé la copie. Enregistrez l’article en Markdown.';
} );
$( 'dialogue-publier' ).querySelector( 'form' ).addEventListener( 'submit', async ( e ) => {
	e.preventDefault();
	$( 'dp-resultat' ).textContent = '';
	$( 'dp-erreur' ).textContent = '';
	try {
		const nom = await enFile( () => projet.sortir( enMarkdown( projet.scenes[ 0 ].corps, notesPourBlog() ), '', '.md' ) );
		$( 'dp-resultat' ).textContent = `Article enregistré dans « Sorties » : ${ nom }`;
	} catch ( erreur ) {
		$( 'dp-erreur' ).textContent = `L’article n’a pas été enregistré. Vérifiez que le dossier existe encore, puis recommencez. (${ erreur.message })`;
	}
} );

/* Animation : ce qui accompagne la vidéo sur YouTube. */

let sortieVideo = null;
$( 'sortir-video' ).addEventListener( 'click', async () => {
	if ( ! await toutEnregistrer() ) {
		return;
	}
	const scenes = projet.placees;
	const ecrans = scenes.map( ecransDe );
	const notes = ( await projet.faits().catch( () => [] ) );
	sortieVideo = { faits: listerFaits( notes.filter( ( f ) => f.etat === 'Sourcé' ) ), transcription: transcrire( scenes ) };
	const total = scenes.reduce( ( t, s, i ) => t + dureeDe( s, ecrans[ i ] ), 0 );
	const visee = dureeVisee( projet.fiche );
	const nommer = ( liste ) => liste.map( ( x ) => x.titre ).join( ', ' );
	const dessins = projet.fichesDe( 'Dessins' ).filter( ( d ) => d.p.etat !== 'Assemblé' );
	const doutes = notes.filter( ( f ) => [ 'À vérifier', 'À trancher' ].includes( f.etat ) );
	const vides = scenes.filter( ( s, i ) => ! ecrans[ i ].length );
	const sansDuree = ecrans.flat().some( ( e ) => ! e.secondes );
	const remarques = [
		...scenes.map( ( s, i ) => [ s, remarquesEcrans( ecrans[ i ] ) ] ).filter( ( [ , r ] ) => r.length ).map( ( [ s, r ] ) => `« ${ s.titre } » : ${ r.join( ' ; ' ) }.` ),
		sansDuree && 'La transcription sort sans minutage, car un écran au moins n’a pas de durée.',
		visee && total > visee && `L’animation dépasse la durée visée de ${ direDuree( total - visee ) }.`,
		vides.length && `Scènes sans script : ${ nommer( vides ) }.`,
		projet.sansPlace.length && `Hors du plan, donc absentes : ${ nommer( projet.sansPlace ) }.`,
		dessins.length && `Dessins pas encore assemblés : ${ nommer( dessins ) }.`,
		doutes.length && `Faits laissés de côté, car pas encore sourcés : ${ nommer( doutes ) }.`,
		sortieVideo.faits.length > SIGNES_DESCRIPTION && `La liste des faits a ${ pluriel( sortieVideo.faits.length, 'signe' ) }. YouTube en accepte ${ nombre( SIGNES_DESCRIPTION ) } dans une description.`,
	].filter( Boolean );
	$( 'dy-bilan' ).textContent = ecrans.flat().length ? `${ pluriel( ecrans.flat().length, 'écran' ) }, ${ direDuree( total ) }.` : 'Le script est vide. Écrivez d’abord un écran.';
	$( 'dy-remarques' ).replaceChildren( ...remarques.map( ( r ) => element( 'li', r ) ) );
	$( 'dy-faits' ).disabled = ! sortieVideo.faits;
	$( 'dy-transcription' ).disabled = ! sortieVideo.transcription;
	$( 'dy-enregistrer' ).disabled = ! sortieVideo.faits && ! sortieVideo.transcription;
	$( 'dy-resultat' ).textContent = '';
	$( 'dy-erreur' ).textContent = '';
	$( 'dialogue-youtube' ).showModal();
} );
for ( const [ id, cle, fait ] of [ [ 'dy-faits', 'faits', 'Faits copiés. Collez-les dans la description de la vidéo.' ], [ 'dy-transcription', 'transcription', 'Transcription copiée.' ] ] ) {
	$( id ).addEventListener( 'click', async () => {
		const copie = await navigator.clipboard.writeText( sortieVideo[ cle ] ).then( () => true, () => false );
		$( 'dy-resultat' ).textContent = copie ? fait : '';
		$( 'dy-erreur' ).textContent = copie ? '' : 'Le navigateur a refusé la copie. Enregistrez le tout en Markdown.';
	} );
}
$( 'dialogue-youtube' ).querySelector( 'form' ).addEventListener( 'submit', async ( e ) => {
	e.preventDefault();
	$( 'dy-resultat' ).textContent = '';
	$( 'dy-erreur' ).textContent = '';
	const { faits, transcription } = sortieVideo;
	try {
		const nom = await enFile( () => projet.sortir( [ `# ${ projet.titre }`, faits && `## Les faits\n\n${ faits }`, transcription && `## Transcription\n\n${ transcription }` ].filter( Boolean ).join( '\n\n' ) + '\n', ', YouTube', '.md' ) );
		$( 'dy-resultat' ).textContent = `Fichier enregistré dans « Sorties » : ${ nom }`;
	} catch ( erreur ) {
		$( 'dy-erreur' ).textContent = `Le fichier n’a pas été enregistré. Vérifiez que le dossier existe encore, puis recommencez. (${ erreur.message })`;
	}
} );

$( 'exporter' ).addEventListener( 'click', async () => {
	if ( await toutEnregistrer() ) {
		$( 'de-resultat' ).textContent = '';
		$( 'de-erreur' ).textContent = '';
		if ( projet.parChapitres ) {
			$( 'de-chapitre' ).replaceChildren( new Option( projet.essai ? 'Tout l’essai' : 'Tout le roman', '' ), ...projet.chapitres.filter( ( c ) => c.valeur ).map( ( c ) => new Option( intituler( c ), c.cle ) ) );
		}
		sourcesExport = projet.avecNotes ? await projet.sources().catch( () => [] ) : [];
		bilanExport();
		$( 'dialogue-export' ).showModal();
	}
} );
$( 'dialogue-export' ).addEventListener( 'change', bilanExport );
$( 'dialogue-export' ).querySelector( 'form' ).addEventListener( 'submit', async ( e ) => {
	e.preventDefault();
	const choix = choixExport();
	// Un champ désactivé n’est pas transmis par le formulaire.
	choix.nom = $( 'de-nom' ).value;
	garderReglages();
	$( 'de-resultat' ).textContent = '';
	$( 'de-erreur' ).textContent = '';
	try {
		const titres = new Map( projet.parChapitres ? projet.chapitres.map( ( c ) => [ c.cle, c ] ) : [] );
		const seul = projet.parChapitres && titres.get( $( 'de-chapitre' ).value || null );
		const scenes = scenesExportees( choix );
		if ( projet.avecNotes ) {
			choix.deployer = ( note ) => deployer( note, sourcesExport );
			choix.bibliographie = bibliographie( sourcesExport, scenes.flatMap( ( s ) => citations( s.corps ) ), $( 'de-biblio' ).value );
		}
		const octets = tapuscrire( scenes.map( ( s ) => projet.parChapitres ? { corps: s.corps, chapitre: titres.get( lireChapitre( s.p.chapitre ).cle ) } : s.corps ), { ...choix, titre: projet.titre } );
		const nom = await enFile( () => projet.sortir( octets, `${ seul ? `, ${ intituler( seul ).replace( /[\\/:*?"<>|#^[\]]/g, '' ) }` : '' }${ choix.anonyme ? ' (anonyme)' : '' }` ) );
		$( 'de-resultat' ).textContent = `Tapuscrit enregistré dans « Sorties » : ${ nom }`;
	} catch ( erreur ) {
		$( 'de-erreur' ).textContent = `Le tapuscrit n’a pas été enregistré. Rouvrez le dossier, puis recommencez. (${ erreur.message })`;
	}
} );

$( 'dialogue-conflit' ).addEventListener( 'cancel', ( e ) => e.preventDefault() );
const trancher = ( garderLaMienne ) => async () => {
	const nom = ouverte;
	try {
		if ( conflitDuMur ) {
			await enFile( () => mur.trancher( garderLaMienne ) );
			$( 'dialogue-conflit' ).close();
			return;
		}
		await enFile( () => projet.trancher( nom, $( 'texte' ).value, garderLaMienne ) );
		$( 'dialogue-conflit' ).close();
		montrerScene( nom );
		ecrireIci();
	} catch ( erreur ) {
		$( 'dc-erreur' ).textContent = `Le choix n’a pas été enregistré. Votre travail est toujours dans la fenêtre. Recommencez. (${ erreur.message })`;
	}
};
$( 'dc-dossier' ).addEventListener( 'click', trancher( false ) );
$( 'dc-fenetre' ).addEventListener( 'click', trancher( true ) );

/* Un onglet resté ouvert garde l’ancienne page quand un autre lanceur a pris la place. */
function surveillerVersion( version ) {
	window.addEventListener( 'focus', async () => {
		const etat = await etatRelais().catch( () => null );
		if ( etat && etat.version !== version ) {
			$( 'alerte' ).textContent = $( 'accueil-erreur' ).textContent = `Cette page vient de la version ${ version }. La version ${ etat.version } est ouverte dans un autre onglet : copiez ici ce qui n’est pas enregistré, puis fermez cette page.`;
		}
	} );
}

suivreExplications( $( 'bulle' ) );
retablirReglages();
essayer( async () => {
	const etat = await etatRelais();
	outil = etat.sousDossier || outil;
	for ( const e of document.querySelectorAll( '.version' ) ) {
		e.textContent = `Version ${ etat.version }`;
	}
	versionOuverte = etat.version;
	surveillerVersion( etat.version );
	annoncerVersion();
	if ( etat.dernier && ! etat.dernier.atelier ) {
		$( 'rouvrir' ).textContent = `Rouvrir « ${ etat.dernier.name } »`;
		$( 'rouvrir' ).hidden = false;
		$( 'rouvrir' ).addEventListener( 'click', () => essayer( () => recevoir( etat.dernier ) ) );
	}
	if ( etat.atelier ) {
		parDefaut = etat.atelier;
		await recevoir( etat.atelier );
	} else if ( etat.maison ) {
		parDefaut = etat.maison;
		if ( etat.dernier ) {
			$( 'revenir' ).hidden = false;
		} else {
			await recevoir( etat.maison );
		}
	} else if ( ! etat.dernier ) {
		await demanderLieu();
	}
} );
$( 'revenir' ).addEventListener( 'click', () => essayer( () => recevoir( parDefaut ) ) );

$( 'quitter' ).addEventListener( 'click', () => essayer( async () => {
	await arreter();
	if ( document.fullscreenElement ) {
		await document.exitFullscreen();
	}
	$( 'accueil' ).replaceChildren( element( 'h1', 'Ébauchoir est arrêté' ), element( 'p', 'Vos textes sont enregistrés. Vous pouvez fermer cet onglet.' ) );
} ) );
