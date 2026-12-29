/**
 * Un texte de l’atelier : ses scènes, sa fiche, ses faits, ses copies.
 *
 * Les dossiers sont des FileSystemDirectoryHandle, ou tout objet qui a les mêmes méthodes.
 */
import { changerListe, changerPropriete, decouper, proprietes, remplacerCorps } from './lire.js';
import { SCENE_D_ANIMATION, SCENE_DE_ROMAN, SECTION_D_ESSAI, TRAMES } from './trames.js';
import { compterChamps, ecrireFiche, lireFiche, repondre } from './fiche.js';
import { comparerChapitres, lireChapitre, nommerChapitre, regrouper } from './roman.js';
import { citations } from './essai.js';
import { estScript, lireEcrans } from './animation.js';
import { ecrirePassage, lirePassages, memePassage, remplacerPassage } from './passages.js';

export class Conflit extends Error {}

const ARTICLE = 'Article.md';
/* Le tableau blanc s’est appelé « mur » : un suivi à l’ancien nom reste en service. */
const SUIVIS = [ 'Suivi du tableau blanc.json', 'Suivi du mur.json' ];
/* Les fiches d’un récit, d’un article de fond, d’une animation : dossier, modèle, trame. Une nouvelle et une animation ont leurs propres trames. */
const FICHES = { Personnages: [ 'Personnage.md', 'personnage' ], Lieux: [ 'Lieu.md', 'lieu' ], Recherches: [ 'Recherche.md', 'recherche' ], Dessins: [ 'Dessin.md', 'dessin' ] };
const GENRES = { recit: [ 'Personnages', 'Lieux' ], fond: [ 'Recherches' ], animation: [ 'Personnages', 'Lieux', 'Dessins' ] };

/* Un lien d’Obsidian qui donne un chemin, et le modèle de scène que note Longform. */
const LIEN_CHEMIN = /(\[\[)([^\]|#\n]*\/[^\]|#\n]*)/g;
const MODELE_LONGFORM = /^([ \t]*sceneTemplate:[ \t]*"?)([^"\r\n]*\/[^"\r\n]*)/gm;

/* Les cartes d’un tableau blanc qui montrent un fichier. Un tableau illisible n’en a pas. */
function cartesDe( brut ) {
	try {
		return ( JSON.parse( brut ).nodes ?? [] ).filter( ( n ) => n.type === 'file' && typeof n.file === 'string' );
	} catch {
		return [];
	}
}

/* Un nom de fichier court : un titre de livre ancien peut faire trois lignes. */
const raccourcir = ( t ) => t.length > 90 ? t.slice( 0, 90 ).replace( /\s+\S*$/, '' ).replace( /[\s,;.]+$/, '' ) : t;
const nomSur = ( t ) => t.normalize().replace( /[\\/:*?"<>|#^[\]]/g, '' ).replace( /\s+/g, ' ' ).replace( /[. ]+$/, '' ).trim();
/**
 * Le nom du dossier d’un texte : minuscules sans accent, chiffres et tirets. Il se lit de la même façon sur tous les systèmes.
 */
export function nomPortable( titre ) {
	const nom = titre.toLowerCase().replace( /œ/g, 'oe' ).replace( /æ/g, 'ae' ).replace( /ß/g, 'ss' ).normalize( 'NFD' ).replace( /\p{M}/gu, '' )
		.replace( /[^a-z0-9]+/g, '-' ).slice( 0, 60 ).replace( /^-|-$/g, '' );
	// Windows réserve quelques noms. Un titre sans lettre latine n’en laisse aucun.
	return ! nom ? 'texte' : /^(?:con|prn|aux|nul|com\d|lpt\d)$/.test( nom ) ? `${ nom }-texte` : nom;
}
const FICHE = 'Fiche du texte.md';
const PORTABLE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
/* Le sous-dossier de l’outil, avant et depuis la version 0.22.0. */
const OUTILS = [ 'ebauchoir', 'Outil d\'écriture' ];
const enCitation = ( t ) => t.trim().split( /\r?\n/ ).map( ( l ) => `> ${ l.trim() }`.trim() ).join( '\n' );
const deux = ( n ) => String( n ).padStart( 2, '0' );
const horodater = ( d ) => `${ d.getFullYear() }-${ deux( d.getMonth() + 1 ) }-${ deux( d.getDate() ) } ${ deux( d.getHours() ) }h${ deux( d.getMinutes() ) }`;
const comparer = new Intl.Collator( 'fr', { numeric: true } ).compare;

export async function sousDossier( dossier, nom, creer = false ) {
	try {
		return await dossier.getDirectoryHandle( nom, { create: creer } );
	} catch ( erreur ) {
		if ( ! creer && erreur.name === 'NotFoundError' ) {
			return null;
		}
		throw erreur;
	}
}

async function lister( dossier, extension = '.md' ) {
	const noms = [];
	if ( dossier ) {
		for await ( const [ nom, element ] of dossier.entries() ) {
			if ( element.kind === 'file' && nom.endsWith( extension ) ) {
				noms.push( nom );
			}
		}
	}
	return noms.sort( comparer );
}

async function lire( dossier, nom ) {
	return ( await ( await dossier.getFileHandle( nom ) ).getFile() ).text();
}

async function ecrire( dossier, nom, contenu ) {
	const flux = await ( await dossier.getFileHandle( nom, { create: true } ) ).createWritable();
	try {
		await flux.write( contenu );
	} catch ( erreur ) {
		await flux.abort();
		throw erreur;
	}
	await flux.close();
}

async function nomLibre( dossier, base, extension ) {
	const pris = new Set( ( await lister( dossier, extension ) ).map( ( n ) => n.toLowerCase() ) );
	let nom = base + extension;
	for ( let n = 2; pris.has( nom.toLowerCase() ); n++ ) {
		nom = `${ base } (${ n })${ extension }`;
	}
	return nom;
}

/**
 * Un texte est un dossier qui contient « Scènes » (récit), « Sections » (essai) ou « Article.md ».
 */
async function estTexte( dossier ) {
	for await ( const [ nom, element ] of dossier.entries() ) {
		if ( element.kind === 'directory' ? [ 'Scènes', 'Sections' ].includes( nom.normalize() ) : [ ARTICLE, FICHE ].includes( nom ) ) {
			return true;
		}
	}
	return false;
}

/**
/**
 * Rend le titre écrit dans la fiche d’un texte, ou vide.
 */
async function titreDe( dossier ) {
	const noms = ( await lister( dossier ) ).filter( ( n ) => ! [ ARTICLE, 'Sommaire.md', 'Continuité.md' ].includes( n.normalize() ) );
	for ( const nom of noms.sort( ( a, b ) => b.startsWith( 'Fiche' ) - a.startsWith( 'Fiche' ) ) ) {
		const { type, titre } = proprietes( await lire( dossier, nom ) );
		if ( type === 'texte' ) {
			return String( titre ?? '' ).trim();
		}
	}
	return '';
}

/**
 * Cherche les textes dans un dossier : lui-même, ses sous-dossiers directs, et ceux de l’outil.
 *
 * @param {FileSystemDirectoryHandle} racine Dossier choisi.
 * @param {string}                    outil  Nom du sous-dossier de l’outil.
 * @return {Promise<{dossier: FileSystemDirectoryHandle, chemin: string, titre: string, outil: string}[]>} Textes trouvés. « outil » est le sous-dossier de l’outil, ou vide.
 */
export async function trouverTextes( racine, outil ) {
	if ( await estTexte( racine ) ) {
		return [ { dossier: racine, chemin: '', titre: await titreDe( racine ) || racine.name, outil: '' } ];
	}
	const chercher = async ( dossier, propre ) => {
		const textes = [];
		for await ( const element of dossier.values() ) {
			if ( element.kind === 'directory' && ! element.name.startsWith( '.' ) && await estTexte( element ) ) {
				// Un dossier au nom simplifié se montre sous son vrai titre.
				const titre = PORTABLE.test( element.name ) && await titreDe( element ).catch( () => '' );
				textes.push( { dossier: element, chemin: ( propre && `${ propre }/` ) + element.name, titre: titre || element.name, outil: propre } );
			}
		}
		for ( const t of textes.filter( ( x ) => x.titre !== x.dossier.name && textes.some( ( y ) => y !== x && y.titre === x.titre ) ) ) {
			t.titre += ` (${ t.dossier.name })`;
		}
		return textes.sort( ( a, b ) => comparer( a.titre, b.titre ) );
	};
	const ranges = [];
	for ( const nom of new Set( [ outil, ...OUTILS ] ) ) {
		const propre = await sousDossier( racine, nom );
		if ( propre && ! await estTexte( propre ) ) {
			ranges.push( ...await chercher( propre, nom ) );
		}
	}
	return [ ...ranges, ...await chercher( racine, '' ) ];
}

const MODELES = { nouvelle: 'Nouvelle à copier', article: 'Article à copier', fond: 'Article de fond à copier', roman: 'Roman à copier', essai: 'Essai à copier', animation: 'Animation à copier' };
const DOSSIERS = { nouvelle: [ 'Scènes', ...GENRES.recit ], roman: [ 'Scènes', ...GENRES.recit ], essai: [ 'Sections', 'Sources' ], article: [], fond: [ ...GENRES.fond, 'Sources' ], animation: [ 'Scènes', ...GENRES.animation, 'Dossier' ] };

/**
 * Rend le modèle d’un format dans l’atelier, ou null.
 */
export async function modele( racine, format = 'nouvelle' ) {
	const modeles = await sousDossier( racine, 'Modèles' );
	return modeles && sousDossier( modeles, MODELES[ format ] );
}

/**
 * Crée le dossier d’un texte, d’après le modèle de l’atelier s’il existe.
 *
 * @param {FileSystemDirectoryHandle} racine Dossier ouvert.
 * @param {string}                    outil  Sous-dossier où ranger le texte, ou vide.
 * @param {string}                    format « nouvelle », « roman », « essai », « article », « fond » (article de fond) ou « animation ».
 * @param {string}                    titre  Titre saisi.
 * @param {string}                    coffre Chemin du dossier ouvert depuis la racine du coffre.
 * @return {Promise<{dossier: FileSystemDirectoryHandle, chemin: string}>} Texte créé.
 */
export async function creerTexte( racine, outil, format, titre, coffre ) {
	if ( ! nomSur( titre ).replace( /^\.+/, '' ) ) {
		throw new RangeError( 'titre' );
	}
	const parent = outil ? await sousDossier( racine, outil, true ) : racine;
	// Deux titres voisins, « Été » et « Ete », donnent le même nom : le second reçoit un numéro.
	const base = nomPortable( titre );
	const pris = new Map();
	for await ( const [ n, element ] of parent.entries() ) {
		pris.set( n.toLowerCase(), element );
		if ( n.normalize().toLowerCase() === nomSur( titre ).toLowerCase() ) {
			throw new RangeError( 'pris' );
		}
	}
	let nom = base;
	for ( let n = 2; pris.has( nom ); n++ ) {
		const autre = pris.get( nom );
		if ( autre.kind === 'directory' && ( await titreDe( autre ) ).normalize().toLowerCase() === titre.trim().normalize().toLowerCase() ) {
			throw new RangeError( 'pris' );
		}
		nom = `${ base }-${ n }`;
	}
	const chemin = `${ outil ? `${ outil }/` : '' }${ nom }`;
	const valeurs = { texte: titre.trim().replace( /(["\\])/g, '\\$1' ), dossier: `${ coffre ? `${ coffre }/` : '' }${ chemin }` };
	const d = new Date();
	const date = `${ d.getFullYear() }-${ deux( d.getMonth() + 1 ) }-${ deux( d.getDate() ) }`;
	const remplir = ( t, v ) => Object.entries( v ).reduce( ( r, [ cle, valeur ] ) => r.replaceAll( `{{${ cle }}}`, () => valeur ), t );
	const copier = async ( source, cible, dansModeles ) => {
		for await ( const [ n, element ] of source.entries() ) {
			if ( element.kind === 'directory' ) {
				await copier( element, await sousDossier( cible, n, true ), dansModeles || n === 'Modèles' );
			} else if ( /\.(md|base|canvas)$/.test( n ) ) {
				// Dans les modèles, la date reste un repère : elle sera celle de chaque fiche.
				await ecrire( cible, n, remplir( await lire( source, n ), dansModeles ? valeurs : { ...valeurs, date } ) );
			} else {
				await ecrire( cible, n, await ( await source.getFileHandle( n ) ).getFile() );
			}
		}
	};
	const dossier = await sousDossier( parent, nom, true );
	const aCopier = await modele( racine, format );
	if ( aCopier ) {
		await copier( aCopier, dossier, false );
	} else {
		await ecrire( dossier, 'Fiche du texte.md', remplir( TRAMES[ format ], valeurs ) );
		if ( [ 'nouvelle', 'animation' ].includes( format ) ) {
			await ecrire( dossier, 'Continuité.md', remplir( TRAMES.continuite.replace( 'par nouvelle', `par ${ format }` ), { ...valeurs, date } ) );
		}
	}
	for ( const nom of DOSSIERS[ format ] ) {
		await sousDossier( dossier, nom, true );
	}
	if ( [ 'article', 'fond' ].includes( format ) && ! ( await lister( dossier ) ).includes( ARTICLE ) ) {
		await ecrire( dossier, ARTICLE, remplir( '---\ntype: article\ntexte: "{{texte}}"\n---\n', valeurs ) );
	}
	return { dossier, chemin };
}

export class Projet {
	/**
	 * @param {FileSystemDirectoryHandle} dossier Dossier du texte.
	 * @param {string}                    chemin  Son chemin depuis le dossier ouvert.
	 */
	constructor( dossier, chemin = '' ) {
		this.dossier = dossier;
		this.chemin = chemin;
		this.titre = dossier.name;
		this.scenes = [];
		// Les notes à remplir : la fiche, la continuité. Leur nom commence par « / ».
		this.notes = [];
		// Les personnages et les lieux d’un récit, les recherches d’un article de fond, les dessins d’une animation : « /Personnages/Nom.md ».
		this.fiches = [];
		this.dossiersFiches = {};
		this.copiees = new Set();
		// Avance quand change ce que le mur montre : en-tête, fiche, note créée.
		this.structure = 0;
		// Lit une note ailleurs dans le coffre. La fenêtre la fournit.
		this.lireAilleurs = async () => ( { chemin: null } );
		// Le chemin de ce texte depuis la racine du coffre.
		this.lieuCoffre = chemin || dossier.name;
		// Les endroits où ce texte se trouvait avant, sur cet ordinateur ou sur un autre. Des liens et des cartes les nomment encore.
		this.anciensLieux = [];
	}

	async charger() {
		const notes = await lister( this.dossier );
		let sections = await sousDossier( this.dossier, 'Sections' );
		let scenes = sections ?? await sousDossier( this.dossier, 'Scènes' );
		// Git ne garde pas les dossiers vides : un texte sans aucune scène arrive sans le sien.
		if ( ! scenes && ! notes.includes( ARTICLE ) && notes.includes( FICHE ) ) {
			const forme = String( proprietes( await lire( this.dossier, FICHE ) ).forme ?? '' ).trim().toLowerCase();
			scenes = await sousDossier( this.dossier, forme === 'essai' ? 'Sections' : 'Scènes', true );
			sections = forme === 'essai' ? scenes : null;
		}
		// Un essai a des sections là où un récit a des scènes.
		this.essai = Boolean( sections );
		this.nomScenes = sections ? 'Sections' : 'Scènes';
		// Un article tient dans une seule note, que l’on traite comme une scène unique.
		this.article = ! scenes && notes.includes( ARTICLE );
		this.dossierScenes = this.article ? this.dossier : scenes ?? await this.dossier.getDirectoryHandle( 'Scènes' );
		this.notes = ( await Promise.all( notes.filter( ( n ) => n !== ARTICLE ).map( async ( nom ) => this.note( `/${ nom }`, await lire( this.dossier, nom ) ) ) ) )
			.filter( ( n ) => n.p.type === 'texte' || compterChamps( lireFiche( n.corps ) ).total );
		const fiche = this.notes.find( ( n ) => n.p.type === 'texte' );
		if ( fiche ) {
			this.titre = fiche.p.titre || this.titre;
			this.notes = [ fiche, ...this.notes.filter( ( n ) => n !== fiche ) ];
		}
		this.nomFiche = fiche?.nom ?? null;
		const noms = this.article ? [ ARTICLE ] : await lister( this.dossierScenes );
		this.scenes = await Promise.all( noms.map( async ( nom ) => this.scene( nom, await lire( this.dossierScenes, nom ) ) ) );
		const forme = String( fiche?.p.forme ?? '' ).trim().toLowerCase();
		this.recit = ! this.article && ! this.essai;
		this.roman = this.recit && forme === 'roman';
		this.animation = this.recit && forme === 'animation';
		this.fond = this.article && forme === 'article de fond';
		// Leurs citations sont des notes de bas de page, suivies d’une bibliographie.
		this.avecNotes = this.essai || this.fond;
		this.parChapitres = this.roman || this.essai;
		this.avecSources = this.article || this.essai;
		this.fiches = [];
		for ( const genre of this.animation ? GENRES.animation : this.recit ? GENRES.recit : this.fond ? GENRES.fond : [] ) {
			const dossier = this.dossiersFiches[ genre ] = await sousDossier( this.dossier, genre );
			this.fiches.push( ...await Promise.all( ( await lister( dossier ) ).map( async ( nom ) => this.note( `/${ genre }/${ nom }`, await lire( dossier, nom ) ) ) ) );
		}
		return this;
	}

	note( nom, brut ) {
		return { nom, brut, p: proprietes( brut ), ordre: null, titre: nom.split( '/' ).at( -1 ).slice( 0, -3 ), corps: decouper( brut ).corps };
	}

	get fiche() {
		return this.notes.find( ( n ) => n.nom === this.nomFiche )?.brut ?? '';
	}

	/**
	 * Donne au texte une fiche à remplir, ou ajoute la trame à une fiche sans rubrique. Rend son nom.
	 */
	async completerFiche() {
		const trame = TRAMES[ this.fond ? 'fond' : this.article ? 'article' : this.essai ? 'essai' : this.roman ? 'roman' : this.animation ? 'animation' : 'nouvelle' ];
		if ( this.nomFiche ) {
			await this.enregistrerCorps( this.nomFiche, `${ this.trouver( this.nomFiche ).corps.trimEnd() }\n\n${ decouper( trame ).corps }`.trimStart() );
			return this.nomFiche;
		}
		const nom = await nomLibre( this.dossier, 'Fiche du texte', '.md' );
		await ecrire( this.dossier, nom, trame.replaceAll( '{{texte}}', () => this.titre.replace( /(["\\])/g, '\\$1' ) ) );
		this.nomFiche = `/${ nom }`;
		this.notes.unshift( this.note( this.nomFiche, await lire( this.dossier, nom ) ) );
		return this.nomFiche;
	}

	/**
	 * Ajoute le tableau du script à une scène d’animation qui n’en a pas.
	 */
	async completerScript( nom ) {
		const { corps } = this.trouver( nom );
		if ( ! lireFiche( corps ).some( estScript ) ) {
			await this.enregistrerCorps( nom, `${ corps.trimEnd() }\n\n${ decouper( SCENE_D_ANIMATION ).corps }`.trimStart() );
		}
		return nom;
	}

	/* Une note se range à la racine du texte ou dans le dossier de son genre, une scène dans le sien. */
	lieu( nom ) {
		if ( ! nom.startsWith( '/' ) ) {
			return [ this.dossierScenes, nom ];
		}
		const [ , genre, fichier ] = nom.match( /^\/(?:([^/]+)\/)?(.+)$/ );
		return [ genre ? this.dossiersFiches[ genre ] : this.dossier, fichier ];
	}

	refaire( nom, brut ) {
		return nom.startsWith( '/' ) ? this.note( nom, brut ) : this.scene( nom, brut );
	}

	scene( nom, brut ) {
		const p = proprietes( brut );
		if ( this.article ) {
			return { nom, brut, p, ordre: 1, titre: this.titre, corps: decouper( brut ).corps };
		}
		const ordre = p.ordre && Number.isFinite( Number( p.ordre ) ) ? Number( p.ordre ) : null;
		return { nom, brut, p, ordre, titre: nom.replace( /\.md$/, '' ).replace( /^\d+\s+/, '' ), corps: decouper( brut ).corps };
	}

	get placees() {
		return this.scenes.filter( ( s ) => s.ordre !== null ).sort( ( a, b ) => ( this.parChapitres ? comparerChapitres( lireChapitre( a.p.chapitre ), lireChapitre( b.p.chapitre ) ) : 0 ) || a.ordre - b.ordre || comparer( a.nom, b.nom ) );
	}

	/* Les chapitres du plan, avec leurs scènes. */
	get chapitres() {
		return regrouper( this.placees );
	}

	get sansPlace() {
		return this.scenes.filter( ( s ) => s.ordre === null );
	}

	/* Chemin d’une scène depuis le dossier du texte. */
	cheminScene( nom ) {
		return nom.startsWith( '/' ) ? nom.slice( 1 ) : this.article ? nom : `${ this.nomScenes }/${ nom }`;
	}

	/**
	 * Change une propriété de la fiche.
	 */
	changerFiche( cle, v ) {
		return this.changer( this.nomFiche, cle, v );
	}

	/**
	 * Lit les fiches de source d’un article.
	 */
	async sources() {
		const dossier = await sousDossier( this.dossier, 'Sources' );
		return ( await Promise.all( ( await lister( dossier ) ).map( async ( nom ) => {
			const brut = await lire( dossier, nom );
			return { nom, titre: nom.replace( /\.md$/, '' ), p: proprietes( brut ), corps: decouper( brut ).corps };
		} ) ) ).filter( ( s ) => s.p.type !== 'passages' );
	}

	/* Le dossier où vont la documentation et ses passages. */
	get nomDocumentation() {
		return this.avecSources ? 'Sources' : 'Dossier';
	}

	/**
	 * Lit les notes de passages de ce texte : une par document lu.
	 *
	 * @return {Promise<{nom: string, chemin: string, document: string, passages: Object[]}[]>} Notes. « document » est la cible du lien vers le document.
	 */
	async passages() {
		const dossier = await sousDossier( this.dossier, this.nomDocumentation );
		return ( await Promise.all( ( await lister( dossier ) ).map( async ( nom ) => {
			const brut = await lire( dossier, nom );
			const { type, document } = proprietes( brut );
			return type === 'passages' && {
				nom,
				brut,
				chemin: this.dansCoffre( `${ this.nomDocumentation }/${ nom }` ),
				document: String( document ?? '' ).replace( /^\[\[|\]\]$/g, '' ).split( /[|#]/ )[ 0 ].trim(),
				passages: lirePassages( decouper( brut ).corps ),
			};
		} ) ) ).filter( Boolean );
	}

	/**
	 * Rend la note des passages d’un document, si elle existe. Obsidian peut raccourcir un lien au seul nom.
	 */
	async passagesDe( chemin ) {
		const cible = chemin.replace( /\.md$/i, '' ).normalize();
		const notes = await this.passages();
		const dedans = this.dansTexte( cible, true );
		return notes.find( ( n ) => n.document.normalize() === cible ) ?? notes.find( ( n ) => dedans && n.document.includes( '/' ) && this.dansTexte( n.document, true ) === dedans ) ?? notes.find( ( n ) => n.document.normalize() === cible.split( '/' ).at( -1 ) );
	}

	/**
	 * Garde un passage d’un document. Le document n’est pas modifié.
	 *
	 * @param {string} chemin   Chemin du document depuis la racine du coffre.
	 * @param {string} texte    Passage, tel qu’il se lit.
	 * @param {string} remarque Remarque, facultative.
	 * @return {Promise<?string>} Nom de la note des passages, ou nul si le passage y est déjà.
	 */
	async garderPassage( chemin, texte, remarque = '' ) {
		const connue = await this.passagesDe( chemin );
		if ( connue ) {
			if ( connue.passages.some( ( p ) => memePassage( p.texte, texte ) ) ) {
				return null;
			}
			const { corps } = decouper( connue.brut );
			await this.ecrirePassages( connue, `${ corps.trimEnd() }\n\n${ ecrirePassage( texte, remarque ) }`.trimStart() );
			return connue.nom;
		}
		const cible = chemin.replace( /\.md$/i, '' );
		const titre = cible.split( '/' ).at( -1 );
		const dossier = await sousDossier( this.dossier, this.nomDocumentation, true );
		const nom = await nomLibre( dossier, raccourcir( nomSur( `Passages, ${ titre }` ) ), '.md' );
		await ecrire( dossier, nom, `---\ntype: passages\ndocument: ${ JSON.stringify( `[[${ cible }|${ titre }]]` ) }\n---\n\n${ ecrirePassage( texte, remarque ) }` );
		this.structure++;
		return nom;
	}

	async ecrirePassages( note, corps, raison = '' ) {
		const cle = `${ this.nomDocumentation }/${ note.nom }`;
		if ( raison || ! this.copiees.has( cle ) ) {
			await this.copierTexte( cle, note.brut, raison || 'avant la séance' );
			this.copiees.add( cle );
		}
		await ecrire( await sousDossier( this.dossier, this.nomDocumentation ), note.nom, remplacerCorps( note.brut, corps ) );
		this.structure++;
	}

	/**
	 * Change la remarque d’un passage, ou retire le passage si « remarque » est nul. La note est relue avant.
	 *
	 * @return {Promise<boolean>} Faux si le passage n’y est plus.
	 */
	async changerPassage( nom, texte, remarque ) {
		const note = ( await this.passages() ).find( ( n ) => n.nom === nom );
		const passage = note?.passages.find( ( p ) => memePassage( p.texte, texte ) );
		if ( ! passage ) {
			return false;
		}
		const { corps } = decouper( note.brut );
		await this.ecrirePassages( note, remplacerPassage( corps, passage, remarque === null ? '' : ecrirePassage( passage.texte, remarque ) ), remarque === null ? 'avant un retrait' : '' );
		return true;
	}

	async creerSource( titre, { auteur = '', lien = '', site = '', date = '', extrait = '', retenu = '', etat = '' } ) {
		const base = raccourcir( nomSur( titre ) );
		if ( ! base ) {
			throw new RangeError( 'titre' );
		}
		let brut = await this.remplirModele( 'Source.md', titre ) ?? ( this.fond ? TRAMES.source.replaceAll( '{{title}}', () => titre ) : '---\ntype: source\netat: À lire\nauteur:\nlien:\ndit:\neffet:\nlimite:\n---\n' );
		for ( const [ cle, v ] of Object.entries( { auteur, lien, etat, date_source: date } ) ) {
			if ( v.trim() ) {
				brut = changerPropriete( brut, cle, cle === 'etat' ? v.trim() : JSON.stringify( v.trim() ) );
			}
		}
		// L’extrait et la note vont dans les questions du modèle, ou à la fin s’il ne les pose pas.
		const morceaux = lireFiche( decouper( brut ).corps );
		let suite = '';
		for ( const [ question, nom, v ] of [ [ site ? /^$/ : /^La citation/, site ? `Résumé donné par ${ site }` : 'Extrait', extrait.trim() && enCitation( extrait ) ], [ /^Ce que j.en retiens/, 'Ce que j’en retiens', retenu.trim() ] ] ) {
			const m = morceaux.find( ( x ) => x.type === 'champ' && question.test( x.nom ) );
			if ( v && m ) {
				repondre( m, v );
			} else if ( v ) {
				suite += `\n## ${ nom }\n\n${ v }\n`;
			}
		}
		brut = remplacerCorps( brut, ecrireFiche( morceaux ) + suite );
		const dossier = await sousDossier( this.dossier, 'Sources', true );
		const nom = await nomLibre( dossier, base, '.md' );
		await ecrire( dossier, nom, brut );
		this.structure++;
		return nom;
	}

	/**
	 * Rend les liens des fiches de ce texte et le chemin de chacune, pour ne pas garder deux fois le même document.
	 */
	async liensGardes() {
		const liens = new Map();
		for ( const nom of [ 'Dossier', 'Sources' ] ) {
			const dossier = await sousDossier( this.dossier, nom );
			for ( const n of await lister( dossier ) ) {
				const { lien } = proprietes( await lire( dossier, n ) );
				if ( typeof lien === 'string' && lien ) {
					liens.set( lien, this.dansCoffre( `${ nom }/${ n }` ) );
				}
			}
		}
		return liens;
	}

	/**
	 * Crée dans « Dossier » la fiche d’un fait trouvé hors du coffre.
	 *
	 * @param {string} titre Titre de la fiche.
	 * @param {Object} fiche etat, auteur, lien (ou cote), site, date, nature, extrait, retenu.
	 * @return {Promise<string>} Chemin de la fiche depuis la racine du coffre.
	 */
	async creerFait( titre, { etat, auteur = '', lien = '', site = '', date = '', nature = '', extrait = '', retenu = '' } ) {
		const base = raccourcir( nomSur( titre ) );
		if ( ! base ) {
			throw new RangeError( 'titre' );
		}
		const d = new Date();
		const adresse = lien.trim();
		const source = [
			auteur.trim(),
			base === nomSur( titre ) ? '' : `*${ titre.trim() }*`,
			nature,
			date,
			/^https?:\/\/\S+$/.test( adresse ) ? `[${ site || adresse.replace( /^https?:\/\/(?:www\.)?([^/]+).*$/, '$1' ) }](${ adresse.replaceAll( '(', '%28' ).replaceAll( ')', '%29' ) })` : adresse,
		].filter( Boolean ).join( ', ' );
		const brut = [
			`---\ntype: fait\netat: ${ etat }\nauteur: ${ JSON.stringify( auteur.trim() ) }\nlien: ${ JSON.stringify( adresse ) }\nconsulte_le: ${ d.getFullYear() }-${ deux( d.getMonth() + 1 ) }-${ deux( d.getDate() ) }\n---\n`,
			source && `Source : ${ source }\n`,
			extrait.trim() && `## ${ site ? `Résumé donné par ${ site }` : 'Extrait' }\n\n${ enCitation( extrait ) }\n`,
			`## Ce que j’en retiens\n${ retenu.trim() && `\n${ retenu.trim() }\n` }`,
		].filter( Boolean ).join( '\n' );
		const dossier = await sousDossier( this.dossier, 'Dossier', true );
		const nom = await nomLibre( dossier, base.replace( /^\.+/, '' ) || 'Fiche', '.md' );
		await ecrire( dossier, nom, brut );
		this.structure++;
		return this.dansCoffre( `Dossier/${ nom }` );
	}

	async changerSource( nom, cle, v ) {
		const dossier = await this.dossier.getDirectoryHandle( 'Sources' );
		await ecrire( dossier, nom, changerPropriete( await lire( dossier, nom ), cle, v ) );
		this.structure++;
	}

	/**
	 * Remplit une fiche du dossier « Modèles » du texte. Rend null si elle n’existe pas.
	 */
	async remplirModele( nom, titre ) {
		const modeles = await sousDossier( this.dossier, 'Modèles' );
		if ( ! ( await lister( modeles ) ).includes( nom ) ) {
			return null;
		}
		const d = new Date();
		return ( await lire( modeles, nom ) )
			.replace( /^ranger_dans:.*\r?\n/m, '' )
			.replaceAll( '{{title}}', () => titre )
			.replaceAll( '{{texte}}', () => this.titre.replace( /(["\\])/g, '\\$1' ) )
			.replaceAll( '{{date}}', `${ d.getFullYear() }-${ deux( d.getMonth() + 1 ) }-${ deux( d.getDate() ) }` );
	}

	trouver( nom ) {
		return ( nom.startsWith( '/' ) ? [ ...this.notes, ...this.fiches ] : this.scenes ).find( ( s ) => s.nom === nom );
	}

	/**
	 * Enregistre une scène, si son fichier n’a pas changé ailleurs depuis la dernière lecture.
	 *
	 * @param {string} nom     Nom du fichier.
	 * @param {string} nouveau Contenu complet.
	 * @return {Promise<void>}
	 */
	async enregistrer( nom, nouveau ) {
		const connue = this.trouver( nom );
		const actuel = await lire( ...this.lieu( nom ) );
		if ( actuel !== connue.brut ) {
			throw new Conflit( nom );
		}
		if ( nouveau === actuel ) {
			return;
		}
		if ( ! this.copiees.has( nom ) ) {
			await this.copier( nom, actuel, 'avant la séance' );
			this.copiees.add( nom );
		}
		await ecrire( ...this.lieu( nom ), nouveau );
		// Dans un essai, le mur relie aussi les sections aux sources qu’elles citent.
		if ( this.article || nom.startsWith( '/' ) || decouper( nouveau ).entete !== decouper( actuel ).entete || ( this.essai && String( citations( nouveau ) ) !== String( citations( actuel ) ) ) ) {
			this.structure++;
		}
		Object.assign( connue, this.refaire( nom, nouveau ) );
	}

	/**
	 * Enregistre plusieurs scènes. Toutes sont vérifiées avant la première écriture : un plan renuméroté à moitié serait faux.
	 *
	 * @param {Array[]} suite Paires [ nom, contenu complet ].
	 */
	async enregistrerTout( suite ) {
		const changees = suite.filter( ( [ nom, brut ] ) => brut !== this.trouver( nom ).brut );
		for ( const [ nom ] of changees ) {
			if ( await lire( ...this.lieu( nom ) ) !== this.trouver( nom ).brut ) {
				throw new Conflit( nom );
			}
		}
		for ( const [ nom, brut ] of changees ) {
			await this.enregistrer( nom, brut );
		}
	}

	/**
	 * Garde une copie dans « Versions », en .txt pour que les tableaux d’Obsidian l’ignorent.
	 */
	async copier( nom, contenu, raison ) {
		if ( ! decouper( contenu ).corps.trim() ) {
			return;
		}
		await this.copierTexte( nom, contenu, raison );
	}

	async copierTexte( nom, contenu, raison ) {
		const versions = await sousDossier( this.dossier, 'Versions', true );
		const base = `${ nom.replace( /^\/|\.md$/g, '' ).replaceAll( '/', ', ' ) }, ${ horodater( new Date() ) }, ${ raison }`;
		await ecrire( versions, await nomLibre( versions, base, '.txt' ), contenu );
	}

	/**
	 * Donne les chemins des fichiers du texte, sans les copies ni les sorties.
	 */
	async fichiers( dossier = this.dossier, debut = '' ) {
		const chemins = [];
		for await ( const [ nom, element ] of dossier.entries() ) {
			if ( element.kind === 'file' ) {
				chemins.push( debut + nom );
			} else if ( ! nom.startsWith( '.' ) && ! ( debut === '' && [ 'Versions', 'Sorties' ].includes( nom ) ) ) {
				chemins.push( ...await this.fichiers( element, `${ debut }${ nom }/` ) );
			}
		}
		return chemins;
	}

	async ouvrirFichier( chemin ) {
		const parties = chemin.split( '/' );
		const nom = parties.pop();
		let dossier = this.dossier;
		for ( const partie of parties ) {
			dossier = await dossier.getDirectoryHandle( partie );
		}
		return ( await dossier.getFileHandle( nom ) ).getFile();
	}

	/**
	 * Retrouve les endroits où ce texte se trouvait avant, d’après ses tableaux blancs et ses liens.
	 *
	 * @param {Function} existe Dit si un dossier existe, depuis la racine du coffre.
	 * @return {Promise<{chemin: string, brut: string}[]>} Notes et tableaux du texte, pour remettreLiens.
	 */
	async retrouverLieux( existe ) {
		const fichiers = await this.fichiers();
		const connus = new Set( fichiers.map( ( f ) => f.normalize() ) );
		const lus = await Promise.all( fichiers.filter( ( f ) => /\.(?:md|canvas)$/.test( f ) ).map( async ( chemin ) => ( { chemin, brut: await ( await this.ouvrirFichier( chemin ) ).text() } ) ) );
		const suivi = await this.lireSuivi();
		const poses = new Set( Object.entries( suivi?.cartes ?? {} ).filter( ( [ cle ] ) => ! cle.startsWith( 'note:/' ) ).map( ( [ , c ] ) => c.id ) );
		const lieux = new Set();
		const noter = ( cible, sur ) => {
			const parties = cible.normalize().split( '/' );
			for ( let i = 0; i < parties.length; i++ ) {
				const fin = parties.slice( i ).join( '/' );
				if ( connus.has( fin ) || connus.has( `${ fin }.md` ) ) {
					// Sans le suivi du tableau, seul un dossier du même nom fait foi : une autre nouvelle a aussi sa « Fiche du texte ».
					if ( sur || ( i ? parties[ i - 1 ] === this.dossier.name.normalize() : parties.length > 1 ) ) {
						lieux.add( parties.slice( 0, i ).join( '/' ) );
					}
					return;
				}
			}
		};
		for ( const { chemin, brut } of lus ) {
			if ( chemin.endsWith( '.canvas' ) ) {
				for ( const n of cartesDe( brut ) ) {
					noter( n.file, poses.has( n.id ) );
				}
			} else {
				brut.replace( LIEN_CHEMIN, ( tout, debut, cible ) => noter( cible ) );
				brut.replace( MODELE_LONGFORM, ( tout, debut, cible ) => noter( cible ) );
			}
		}
		lieux.delete( this.lieuCoffre.normalize() );
		// Un endroit qui existe encore garde ses liens : ce texte en est une copie.
		const partis = await Promise.all( [ ...lieux ].map( async ( l ) => await existe( l || 'Dossier' ) || ( ! l && await existe( 'Sources' ) ) ? null : l ) );
		this.anciensLieux = partis.filter( ( l ) => l !== null ).sort( ( a, b ) => b.length - a.length );
		return lus;
	}

	/**
	 * Remet à l’endroit actuel du texte les liens et les cartes qui nomment un ancien endroit. Obsidian les retrouve alors.
	 *
	 * @param {{chemin: string, brut: string}[]} lus Résultat de retrouverLieux.
	 * @return {Promise<number>} Nombre de fichiers corrigés.
	 */
	async remettreLiens( lus ) {
		const connus = new Set( lus.map( ( l ) => l.chemin.normalize() ).concat( ( await this.fichiers() ).map( ( f ) => f.normalize() ) ) );
		const ici = ( cible ) => {
			const dedans = this.dansTexte( cible, true );
			return dedans !== null && ( connus.has( dedans ) || connus.has( `${ dedans }.md` ) ) ? this.dansCoffre( dedans ) : cible;
		};
		let corriges = 0;
		for ( const { chemin, brut } of this.anciensLieux.length ? lus : [] ) {
			let nouveau;
			if ( chemin.endsWith( '.canvas' ) ) {
				// Le texte du fichier reste tel quel, chemins mis à part.
				const cibles = new Set( cartesDe( brut ).map( ( n ) => n.file ) );
				nouveau = brut.replace( /("file"\s*:\s*)("(?:[^"\\]|\\.)*")/g, ( tout, debut, v ) => {
					const cible = JSON.parse( v );
					return cibles.has( cible ) && ici( cible ) !== cible ? debut + JSON.stringify( ici( cible ) ) : tout;
				} );
			} else {
				const remettre = ( tout, debut, cible ) => debut + ici( cible );
				nouveau = brut.replace( LIEN_CHEMIN, remettre ).replace( MODELE_LONGFORM, remettre );
			}
			if ( nouveau === brut ) {
				continue;
			}
			const nom = [ ...this.notes, ...this.fiches, ...this.scenes ].map( ( n ) => n.nom ).find( ( n ) => this.cheminScene( n ) === chemin );
			if ( nom ) {
				await this.enregistrer( nom, nouveau );
			} else if ( ! chemin.includes( '/' ) && chemin.endsWith( '.canvas' ) ) {
				await this.enregistrerMur( chemin, brut, nouveau );
			} else {
				const parties = chemin.split( '/' );
				const fichier = parties.pop();
				let dossier = this.dossier;
				for ( const partie of parties ) {
					dossier = await dossier.getDirectoryHandle( partie );
				}
				await ecrire( dossier, fichier, nouveau );
			}
			corriges++;
		}
		return corriges;
	}

	murs() {
		return lister( this.dossier, '.canvas' );
	}

	/**
	 * Lit ce que l’outil a déjà posé sur le mur. Nul s’il n’en a rien gardé.
	 */
	async lireSuivi() {
		const nom = await this.nomSuivi();
		if ( ! nom ) {
			return null;
		}
		try {
			const suivi = JSON.parse( await lire( this.dossier, nom ) );
			return suivi?.mur && suivi.cartes && suivi.liens ? suivi : null;
		} catch ( erreur ) {
			if ( erreur instanceof SyntaxError ) {
				return null;
			}
			throw erreur;
		}
	}

	async nomSuivi() {
		const presents = await lister( this.dossier, '.json' );
		return SUIVIS.find( ( n ) => presents.includes( n ) );
	}

	async ecrireSuivi( suivi ) {
		return ecrire( this.dossier, await this.nomSuivi() ?? SUIVIS[ 0 ], JSON.stringify( suivi, null, '\t' ) );
	}

	/**
	 * Liste les notes du dossier « Dossier », avec leur état.
	 */
	async faits() {
		const dossier = await sousDossier( this.dossier, 'Dossier' );
		return Promise.all( ( await lister( dossier ) ).map( async ( nom ) => {
			const brut = await lire( dossier, nom );
			const { etat, lien } = proprietes( brut );
			return { chemin: this.dansCoffre( `Dossier/${ nom }` ), titre: nom.replace( /\.md$/, '' ), etat, lien: typeof lien === 'string' ? lien : '', source: decouper( brut ).corps.match( /^Source[ \u00A0]*:[ \t]*(.*)$/m )?.[ 1 ].trim() ?? '' };
		} ) );
	}

	lireMur( nom ) {
		return lire( this.dossier, nom );
	}

	async creerMur( contenu ) {
		const nom = await nomLibre( this.dossier, `Tableau blanc, ${ nomSur( this.titre ) || 'texte' }`, '.canvas' );
		await ecrire( this.dossier, nom, contenu );
		return nom;
	}

	/**
	 * Enregistre un mur, s’il n’a pas changé ailleurs depuis « connu ».
	 */
	async enregistrerMur( nom, connu, nouveau ) {
		const actuel = await lire( this.dossier, nom );
		if ( actuel !== connu ) {
			throw new Conflit( nom );
		}
		if ( ! this.copiees.has( nom ) ) {
			await this.copierTexte( nom, actuel, 'avant la séance' );
			this.copiees.add( nom );
		}
		await ecrire( this.dossier, nom, nouveau );
	}

	/**
	 * Résout un conflit sur un mur. Rend le contenu gardé.
	 */
	async trancherMur( nom, mien, garderLeMien ) {
		const actuel = await lire( this.dossier, nom );
		await this.copierTexte( nom, garderLeMien ? actuel : mien, garderLeMien ? 'version du dossier' : 'version de la fenêtre' );
		if ( garderLeMien ) {
			await ecrire( this.dossier, nom, mien );
		}
		return garderLeMien ? mien : actuel;
	}

	/**
	 * Copie une image dans « Images ».
	 */
	async ajouterImage( fichier ) {
		const images = await sousDossier( this.dossier, 'Images', true );
		const [ , base, extension ] = fichier.name.match( /^(.*?)(\.[^.]+)?$/ );
		const nom = await nomLibre( images, nomSur( base ) || 'Image', ( extension ?? '' ).toLowerCase() );
		await ecrire( images, nom, fichier );
		return `Images/${ nom }`;
	}

	enregistrerCorps( nom, corps ) {
		let brut = remplacerCorps( this.trouver( nom ).brut, corps );
		if ( this.animation && ! nom.startsWith( '/' ) ) {
			// Le tableau « Suivi » d’Obsidian ne lit que l’en-tête : la durée de la scène y suit ses écrans, une fois qu’ils en ont tous une.
			const ecrans = lireEcrans( lireFiche( corps ) );
			const total = Math.round( ecrans.reduce( ( t, e ) => t + e.secondes, 0 ) * 10 ) / 10;
			if ( ecrans.length && ecrans.every( ( e ) => e.secondes ) && String( proprietes( brut ).duree ?? '' ) !== String( total ) ) {
				brut = changerPropriete( brut, 'duree', String( total ) );
			}
		}
		return this.enregistrer( nom, brut );
	}

	changer( nom, cle, v ) {
		return this.enregistrer( nom, changerPropriete( this.trouver( nom ).brut, cle, v ) );
	}

	/**
	 * Relit une scène sur le disque.
	 *
	 * @param {string} nom Nom du fichier.
	 * @return {Promise<boolean>} Vrai si elle avait changé.
	 */
	async relire( nom ) {
		const brut = await lire( ...this.lieu( nom ) );
		const connue = this.trouver( nom );
		if ( brut === connue.brut ) {
			return false;
		}
		Object.assign( connue, this.refaire( nom, brut ) );
		return true;
	}

	/**
	 * Résout un conflit. La version écartée reste dans « Versions ».
	 */
	async trancher( nom, corps, garderLaMienne ) {
		await this.relire( nom );
		const connue = this.trouver( nom );
		if ( garderLaMienne ) {
			await this.copier( nom, connue.brut, 'version du dossier' );
			this.copiees.add( nom );
			await this.enregistrerCorps( nom, corps );
		} else {
			await this.copier( nom, remplacerCorps( connue.brut, corps ), 'version de la fenêtre' );
		}
	}

	/**
	 * Range une scène d’un roman dans un chapitre.
	 *
	 * @param {string}  nom      Scène.
	 * @param {?string} valeur   Chapitre d’arrivée, ou null pour un nouveau chapitre à la fin.
	 * @param {number}  position Rang dans le chapitre. À la fin par défaut.
	 */
	async ranger( nom, valeur, position = Infinity ) {
		const chapitre = lireChapitre( valeur ?? this.chapitreSuivant() );
		const liste = this.placees.filter( ( s ) => s.nom !== nom && lireChapitre( s.p.chapitre ).cle === chapitre.cle ).map( ( s ) => s.nom );
		liste.splice( position, 0, nom );
		await this.enregistrerTout( liste.map( ( n, i ) => {
			const s = this.trouver( n );
			let { brut } = s;
			if ( lireChapitre( s.p.chapitre ).cle !== chapitre.cle ) {
				brut = changerPropriete( brut, 'chapitre', this.ecrireChapitre( chapitre.valeur ) );
			}
			if ( s.ordre !== i + 1 ) {
				brut = changerPropriete( brut, 'ordre', String( i + 1 ) );
			}
			return [ n, brut ];
		} ) );
	}

	/* Un numéro seul reste un nombre pour Obsidian. */
	ecrireChapitre( valeur ) {
		return /^\d*$/.test( valeur ) ? valeur : JSON.stringify( valeur );
	}

	chapitreSuivant() {
		return String( Math.max( 0, ...this.scenes.map( ( s ) => lireChapitre( s.p.chapitre ).numero ?? 0 ) ) + 1 );
	}

	/**
	 * Monte ou descend une scène d’un rang. Au bord d’un chapitre, elle passe dans le chapitre voisin.
	 */
	async decaler( nom, pas ) {
		const { chapitres } = this;
		const c = chapitres.findIndex( ( x ) => x.scenes.some( ( s ) => s.nom === nom ) );
		const i = chapitres[ c ].scenes.findIndex( ( s ) => s.nom === nom ) + pas;
		if ( i >= 0 && i < chapitres[ c ].scenes.length ) {
			await this.ranger( nom, chapitres[ c ].valeur, i );
		} else if ( chapitres[ c + pas ] ) {
			await this.ranger( nom, chapitres[ c + pas ].valeur, pas < 0 ? Infinity : 0 );
		}
	}

	/**
	 * Change le titre, le numéro ou la place d’un chapitre, dans l’en-tête de ses scènes.
	 *
	 * @param {string}  cle      Clé du chapitre.
	 * @param {string}  titre    Titre, facultatif pour un chapitre numéroté.
	 * @param {boolean} numerote Vrai pour un chapitre numéroté.
	 * @param {number}  position Rang parmi les chapitres numérotés.
	 */
	async changerChapitre( cle, titre, numerote, position ) {
		const net = titre.replace( /\s+/g, ' ' ).trim();
		const tous = regrouper( this.scenes );
		const numerotes = tous.filter( ( c ) => c.numero !== null );
		const actuel = tous.find( ( c ) => c.cle === cle );
		const valeurs = new Map();
		if ( ! numerote ) {
			if ( ! net || lireChapitre( net ).numero !== null ) {
				throw new RangeError( 'titre' );
			}
			const autre = tous.find( ( c ) => c.cle === lireChapitre( net ).cle );
			if ( autre && autre !== actuel ) {
				throw new RangeError( 'pris' );
			}
			valeurs.set( cle, net );
		} else if ( numerotes[ position ] === actuel ) {
			valeurs.set( cle, nommerChapitre( actuel.numero, net ) );
		} else {
			const liste = numerotes.filter( ( c ) => c !== actuel );
			liste.splice( position, 0, actuel );
			liste.forEach( ( c, i ) => valeurs.set( c.cle, nommerChapitre( i + 1, c === actuel ? net : c.titre ) ) );
		}
		const suite = this.scenes.map( ( s ) => [ s, valeurs.get( lireChapitre( s.p.chapitre ).cle ) ] ).filter( ( [ s, v ] ) => v !== undefined && v !== lireChapitre( s.p.chapitre ).valeur );
		await this.enregistrerTout( suite.map( ( [ s, v ] ) => [ s.nom, changerPropriete( s.brut, 'chapitre', this.ecrireChapitre( v ) ) ] ) );
	}

	/**
	 * Crée la fiche d’un personnage, d’un lieu, d’une recherche ou d’un dessin.
	 *
	 * @param {string} genre « Personnages », « Lieux », « Recherches » ou « Dessins ».
	 * @param {string} titre Nom.
	 * @param {string} scene Pour un dessin : la scène à laquelle il se rattache, ou vide.
	 * @return {Promise<string>} Nom de la note.
	 */
	async creerFiche( genre, titre, scene = '' ) {
		const base = raccourcir( nomSur( titre ) ).replace( /^\.+/, '' );
		if ( ! base ) {
			throw new RangeError( 'titre' );
		}
		const [ modeleFiche, trame ] = FICHES[ genre ];
		const propre = TRAMES[ this.animation ? `${ trame }_d_animation` : this.recit && ! this.roman ? `${ trame }_de_nouvelle` : trame ] ?? TRAMES[ trame ];
		let brut = await this.remplirModele( modeleFiche, titre.trim() ) ?? propre.replaceAll( '{{title}}', () => titre.trim() );
		if ( scene ) {
			brut = changerPropriete( brut, 'scene', JSON.stringify( this.lienScene( scene ) ) );
		}
		const dossier = this.dossiersFiches[ genre ] = await sousDossier( this.dossier, genre, true );
		const nom = await nomLibre( dossier, base, '.md' );
		await ecrire( dossier, nom, brut );
		this.structure++;
		this.fiches.push( this.note( `/${ genre }/${ nom }`, brut ) );
		this.fiches.sort( ( a, b ) => comparer( b.nom.split( '/' )[ 1 ], a.nom.split( '/' )[ 1 ] ) || comparer( a.titre, b.titre ) );
		return `/${ genre }/${ nom }`;
	}

	/* Les noms des sources rattachées à une recherche. */
	sourcesDe( recherche ) {
		return [].concat( recherche.p.sources || [] ).map( ( l ) => l.replace( /^\[\[|\]\]$/g, '' ).split( /[|#]/ )[ 0 ].split( '/' ).at( -1 ).replace( /\.md$/i, '' ).trim().normalize() );
	}

	/* Le lien d’un dessin vers sa scène, et l’inverse. */
	lienScene( nom ) {
		return `[[${ nom.replace( /\.md$/, '' ) }]]`;
	}

	dessinsDe( scene ) {
		const cible = scene.nom.replace( /\.md$/, '' ).normalize();
		return this.fichesDe( 'Dessins' ).filter( ( d ) => [].concat( d.p.scene || [] ).some( ( l ) => String( l ).replace( /^\[\[|\]\]$/g, '' ).split( /[|#]/ )[ 0 ].split( '/' ).at( -1 ).trim().normalize() === cible ) );
	}

	/* Les fiches d’un genre. */
	fichesDe( genre ) {
		return this.fiches.filter( ( f ) => f.nom.startsWith( `/${ genre }/` ) );
	}

	/**
	 * Place une scène dans le plan d’un texte sans chapitre.
	 *
	 * @param {string}  nom      Scène.
	 * @param {?number} position Rang d’arrivée, à partir de 0, ou null pour la retirer du plan.
	 */
	async placer( nom, position ) {
		const liste = this.placees.map( ( s ) => s.nom ).filter( ( n ) => n !== nom );
		const retiree = position === null ? [ [ nom, changerPropriete( this.trouver( nom ).brut, 'ordre', '' ) ] ] : [];
		if ( position !== null ) {
			liste.splice( position, 0, nom );
		}
		await this.enregistrerTout( [
			...retiree,
			...liste.map( ( n, i ) => [ n, this.trouver( n ).ordre === i + 1 ? this.trouver( n ).brut : changerPropriete( this.trouver( n ).brut, 'ordre', String( i + 1 ) ) ] ),
		] );
	}

	/**
	 * Crée une scène à la fin du plan, ou d’un chapitre. « chapitre » : null pour un nouveau chapitre.
	 */
	async creer( titre, chapitre = '' ) {
		const base = nomSur( titre );
		if ( ! base ) {
			throw new RangeError( 'titre' );
		}
		let brut = await this.remplirModele( this.essai ? 'Section.md' : 'Scène.md', titre ) ?? ( this.essai ? SECTION_D_ESSAI : this.roman ? SCENE_DE_ROMAN : this.animation ? SCENE_D_ANIMATION.replaceAll( '{{texte}}', () => this.titre.replace( /(["\\])/g, '\\$1' ) ) : `---\ntype: scène\ntexte: ${ JSON.stringify( this.titre ) }\nordre:\netat: À écrire\npersonnages: []\nlieu:\n---\n` );
		const nom = await nomLibre( this.dossierScenes, base, '.md' );
		let { placees } = this;
		if ( this.parChapitres ) {
			const { cle, valeur } = lireChapitre( chapitre ?? this.chapitreSuivant() );
			placees = placees.filter( ( s ) => lireChapitre( s.p.chapitre ).cle === cle );
			brut = changerPropriete( brut, 'chapitre', this.ecrireChapitre( valeur ) );
		}
		brut = changerPropriete( brut, 'ordre', String( placees.length ? placees.at( -1 ).ordre + 1 : 1 ) );
		await ecrire( this.dossierScenes, nom, brut );
		this.structure++;
		this.scenes.push( this.scene( nom, brut ) );
		return nom;
	}

	/**
	 * Copie un passage dans « Chutes », à la suite des autres coupes de la scène.
	 */
	async couper( nom, passage ) {
		const chutes = await sousDossier( this.dossier, 'Chutes', true );
		const fichier = `Chutes, ${ nom }`;
		const avant = ( await lister( chutes ) ).includes( fichier ) ? await lire( chutes, fichier ) : '';
		await ecrire( chutes, fichier, `${ avant }${ avant ? '\n\n' : '' }## ${ horodater( new Date() ) }\n\n${ passage.trim() }\n` );
	}

	/**
	 * Lit les notes qu’une scène ou une fiche cite par un lien. Une note se cherche dans « Dossier », puis dans le coffre.
	 *
	 * @param {Object} note Scène ou fiche.
	 * @param {string} cle  Propriété qui contient les liens.
	 * @return {Promise<{lien: string, titre: string, chemin: ?string, etat: string, corps: string}[]>} Notes.
	 */
	async documents( note, cle = 'dossier' ) {
		const dossier = await sousDossier( this.dossier, 'Dossier' );
		const noms = await lister( dossier );
		return Promise.all( [].concat( note.p[ cle ] || [] ).map( async ( lien ) => {
			const cible = lien.replace( /^\[\[|\]\]$/g, '' ).split( /[|#]/ )[ 0 ].trim();
			const titre = cible.split( '/' ).at( -1 ).replace( /\.md$/i, '' );
			const dedans = this.dansTexte( cible, true );
			const local = ( ! cible.includes( '/' ) || dedans === `Dossier/${ titre }`.normalize() ) && noms.find( ( n ) => n.normalize() === `${ titre }.md`.normalize() );
			const { chemin, contenu = '' } = local
				? { chemin: this.dansCoffre( `Dossier/${ local }` ), contenu: await lire( dossier, local ) }
				: await this.lireAilleurs( cible );
			const { etat } = proprietes( contenu );
			return { lien, titre, chemin, etat: chemin ? ( typeof etat === 'string' ? etat : '' ) : 'Note introuvable dans le coffre', corps: decouper( contenu ).corps };
		} ) );
	}

	/**
	 * Rend le chemin d’une note du coffre depuis le dossier de ce texte, ou nul si elle est ailleurs.
	 *
	 * @param {string}  chemin  Chemin depuis la racine du coffre.
	 * @param {boolean} anciens Accepte aussi les endroits où ce texte se trouvait avant.
	 */
	dansTexte( chemin, anciens = false ) {
		const cible = chemin.normalize();
		for ( const lieu of [ this.lieuCoffre, ...( anciens ? this.anciensLieux : [] ) ] ) {
			const debut = lieu && `${ lieu }/`.normalize();
			if ( cible.startsWith( debut ) ) {
				return cible.slice( debut.length );
			}
		}
		return null;
	}

	/* Un chemin qui nomme un ancien endroit de ce texte, ramené à l’endroit actuel. */
	actuel( chemin ) {
		const dedans = this.dansTexte( chemin, true );
		return dedans === null ? chemin : this.dansCoffre( dedans );
	}

	/* Le chemin, depuis la racine du coffre, d’un fichier de ce texte. */
	dansCoffre( fichier ) {
		return [ this.lieuCoffre, fichier ].filter( Boolean ).join( '/' );
	}

	/**
	 * Ajoute à une scène ou à une fiche un lien vers une note du coffre. La note n’est pas copiée.
	 */
	rattacher( note, cle, chemin ) {
		const cible = chemin.replace( /\.md$/i, '' );
		const titre = cible.split( '/' ).at( -1 );
		const lien = [ 'Dossier', 'Sources', ...Object.keys( FICHES ) ].some( ( d ) => this.dansTexte( cible ) === `${ d }/${ titre }`.normalize() ) ? `[[${ titre }]]` : `[[${ cible }|${ titre }]]`;
		return this.enregistrer( note.nom, changerListe( note.brut, cle, [ ...[].concat( note.p[ cle ] || [] ), lien ] ) );
	}

	detacher( note, cle, lien ) {
		return this.enregistrer( note.nom, changerListe( note.brut, cle, [].concat( note.p[ cle ] || [] ).filter( ( l ) => l !== lien ) ) );
	}

	async sortir( contenu, precision = '', extension = '.docx' ) {
		const sorties = await sousDossier( this.dossier, 'Sorties', true );
		const nom = await nomLibre( sorties, `${ nomSur( this.titre ) || 'Tapuscrit' }${ precision }, ${ horodater( new Date() ) }`, extension );
		await ecrire( sorties, nom, contenu );
		return nom;
	}
}
