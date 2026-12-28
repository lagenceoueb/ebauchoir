/**
 * Du Markdown au texte lu : paragraphes, typographie française, comptes.
 */
import { sansCommentaires } from './lire.js';

const INSECABLE = '\u00A0';

/**
 * Pose les espaces insécables et les signes typographiques français.
 *
 * Le fichier Markdown n’est pas modifié : cette règle ne sert qu’à l’export.
 *
 * @param {string} texte Texte d’un paragraphe.
 * @return {string} Texte corrigé.
 */
export function typographier( texte ) {
	return texte
		.replace( /\.{3}/g, '…' )
		.replace( /(?<=[\p{L}\p{N}])'(?=[\p{L}\p{N}«*])/gu, '’' )
		.replace( /[ \u00A0\u202F]+([:;!?»])/g, `${ INSECABLE }$1` )
		.replace( /«[ \u00A0\u202F]*/g, `«${ INSECABLE }` )
		.replace( /(?<=[^\s«])»/g, `${ INSECABLE }»` )
		.replace( /(?<=\d) (?=\d{3}(?!\d))/g, INSECABLE )
		.replace( /^[—–-][ \u00A0\u202F]+/, `—${ INSECABLE }` );
}

/**
 * Découpe un paragraphe en portions droites, italiques ou grasses.
 *
 * @param {string} texte Paragraphe Markdown.
 * @return {Array<{t: string, i: boolean, g: boolean}>} Portions.
 */
export function portions( texte ) {
	const net = texte
		.replace( /!\[\[[^\]]*\]\]|!\[[^\]]*\]\([^)]*\)/g, '' )
		.replace( /\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1' )
		.replace( /\[([^\]]+)\]\([^)\s]+\)/g, '$1' )
		.replace( /==(.+?)==/g, '$1' );
	const sortie = [];
	const ajouter = ( t, i, g ) => {
		if ( t ) {
			sortie.push( { t: t.replace( /\\([\\*_[\]#%=~`<>$.)+-])/g, '$1' ), i, g } );
		}
	};
	const parcourir = ( morceau, i, g ) => {
		const motif = /(?<![\\*])(\*{1,3})(?=[^\s*])((?:\\.|[^\\])*?[^\s\\*])\1(?!\*)|(?<![\\\p{L}\p{N}_])(_{1,3})(?=[^\s_])((?:\\.|[^\\])*?[^\s\\_])\3(?![\p{L}\p{N}_])/gu;
		let position = 0;
		for ( const m of morceau.matchAll( motif ) ) {
			const signe = m[ 1 ] ?? m[ 3 ];
			ajouter( morceau.slice( position, m.index ), i, g );
			parcourir( m[ 2 ] ?? m[ 4 ], i || signe.length !== 2, g || signe.length > 1 );
			position = m.index + m[ 0 ].length;
		}
		ajouter( morceau.slice( position ), i, g );
	};
	parcourir( net, false, false );
	return sortie;
}

/**
 * Sort les notes de bas de page d’un texte : ^[note en ligne], ou [^1] et sa définition [^1]: note.
 *
 * @param {string} corps Texte Markdown, sans commentaire.
 * @return {{texte: string, notes: string[]}} Texte où chaque note est remplacée par un repère, et notes dans l’ordre.
 */
export function extraireNotes( corps ) {
	const notes = [];
	const definitions = new Map();
	const poser = ( note ) => `\uE100${ notes.push( note.trim() ) - 1 }\uE101`;
	const net = corps.replace( /^\[\^([^\]\s]+)\]:[ \t]*(.*(?:\n[ \t]+\S.*)*)\n?/gm, ( tout, nom, note ) => {
		definitions.set( nom, note.replace( /\s*\n\s*/g, ' ' ) );
		return '';
	} );
	let texte = '';
	for ( let i = 0; i < net.length; i++ ) {
		if ( net[ i ] === '\\' ) {
			texte += net.slice( i, ++i + 1 );
			continue;
		}
		const appel = net[ i ] === '[' && net.slice( i, i + 80 ).match( /^\[\^([^\]\s]+)\]/ );
		if ( appel && definitions.has( appel[ 1 ] ) ) {
			texte += poser( definitions.get( appel[ 1 ] ) );
			i += appel[ 0 ].length - 1;
			continue;
		}
		if ( net[ i ] === '^' && net[ i + 1 ] === '[' ) {
			// La note peut contenir des liens : on suit les crochets jusqu’au sien.
			let fond = 0;
			let j = i + 1;
			for ( ; j < net.length && net[ j ] !== '\n'; j++ ) {
				fond += net[ j ] === '[' ? 1 : net[ j ] === ']' ? -1 : 0;
				if ( ! fond ) {
					break;
				}
			}
			if ( net[ j ] === ']' && ! fond && net.slice( i + 2, j ).trim() ) {
				texte += poser( net.slice( i + 2, j ) );
				i = j;
				continue;
			}
		}
		texte += net[ i ];
	}
	return { texte, notes };
}

/* Remet chaque note à sa place parmi les portions. */
const placerNotes = ( liste, notes ) => notes.length ? liste.flatMap( ( p ) => p.t.split( /\uE100(\d+)\uE101/ ).map( ( t, k ) => k % 2 ? { ...p, t: '', note: notes[ t ] } : { ...p, t } ) ).filter( ( p ) => p.t || p.note ) : liste;

/**
 * Transforme un morceau en blocs. Chaque ligne non vide est un paragraphe.
 *
 * @param {string} corps Texte Markdown d’un morceau.
 * @return {Array<{genre: string, portions?: Array}>} Blocs, « texte », « titre » ou « separation ». Une portion avec « note » est un appel de note.
 */
export function blocs( corps ) {
	const resultat = [];
	const { texte, notes } = extraireNotes( sansCommentaires( corps ) );
	for ( const ligne of texte.split( '\n' ) ) {
		const l = ligne.trim();
		if ( /^([*_-])(?:\s*\1){2,}$/.test( l ) ) {
			resultat.push( { genre: 'separation' } );
			continue;
		}
		const titre = l.match( /^#{1,6}\s+(.*)$/ );
		const p = placerNotes( portions( typographier( ( titre ? titre[ 1 ] : l ).replace( /^>\s?/, '' ) ) ), notes );
		if ( p.some( ( x ) => x.t.trim() || x.note ) ) {
			resultat.push( { genre: titre ? 'titre' : 'texte', portions: p } );
		}
	}
	return resultat;
}

/**
 * Compte les signes (espaces comprises) et les mots, sans les marques, les notes de bas de page ni les commentaires.
 *
 * @param {string} corps Texte Markdown.
 * @return {{signes: number, mots: number}} Comptes.
 */
export function compter( corps ) {
	let signes = 0;
	let mots = 0;
	for ( const bloc of blocs( corps ) ) {
		const t = ( bloc.portions ?? [] ).map( ( p ) => p.t ).join( '' );
		signes += [ ...t ].length;
		mots += t.split( /\s+/ ).filter( ( m ) => /[\p{L}\p{N}]/u.test( m ) ).length;
	}
	return { signes, mots };
}
