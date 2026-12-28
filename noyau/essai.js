/**
 * Un essai ou un article de fond : ses citations en notes de bas de page, et sa bibliographie.
 *
 * Une citation est une note en ligne, que lit aussi Obsidian : ^[[[Nom de la source]], p. 12]
 */
import { sansCommentaires } from './lire.js';
import { extraireNotes } from './texte.js';

const comparerAuteurs = new Intl.Collator( 'fr', { numeric: true } ).compare;
const LIEN_DE_NOTE = /\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|([^\]]*))?\]\]/g;
const nomCite = ( cible ) => cible.split( '/' ).at( -1 ).replace( /\.md$/i, '' ).trim().normalize();
const premier = ( v ) => String( [].concat( v ?? '' )[ 0 ] ?? '' ).trim();

/**
 * Donne les notes du coffre citées dans les notes de bas de page d’un texte.
 *
 * @param {string} corps Texte Markdown.
 * @return {string[]} Noms des notes, sans doublon.
 */
export function citations( corps ) {
	return [ ...new Set( extraireNotes( sansCommentaires( corps ) ).notes.flatMap( ( n ) => [ ...n.matchAll( LIEN_DE_NOTE ) ].map( ( m ) => nomCite( m[ 1 ] ) ) ) ) ];
}

/* Écrit la note qui cite une source. Une page saisie en chiffres devient « p. 12 ». */
export function ecrireCitation( titre, page ) {
	const p = page.replace( /[[\]\n]/g, ' ' ).trim();
	return `^[[[${ titre }]]${ p && `, ${ /^\d[\d\s,–-]*$/.test( p ) ? `p. ${ p }` : p }` }]`;
}

/**
 * Écrit la référence d’une source : auteur, titre en italique, date.
 *
 * @param {Object}  source Fiche de source.
 * @param {boolean} lier   Pour une page web : le titre porte le lien.
 */
export function referencer( source, lier = false ) {
	// Le nom du fichier peut être raccourci : le titre complet est en tête de la fiche.
	const titre = source.corps.match( /^# +(.+)$/m )?.[ 1 ].trim() || source.titre;
	const italique = `*${ titre.replace( lier ? /[*[\]]/g : /\*/g, '' ) }*`;
	const lien = premier( source.p.lien );
	return [ premier( source.p.auteur ), lier && /^https?:\/\/\S+$/i.test( lien ) ? `[${ italique }](${ lien.replace( /\(/g, '%28' ).replace( /\)/g, '%29' ) })` : italique, premier( source.p.date_source ) ].filter( Boolean ).join( ', ' );
}

/**
 * Remplace, dans une note, le lien vers une source par sa référence.
 *
 * @param {string}   note    Texte de la note.
 * @param {Object[]} sources Sources du texte.
 * @param {boolean}  lier    Pour une page web : le titre porte le lien.
 * @return {string} Note à imprimer, finie par un point.
 */
export function deployer( note, sources, lier = false ) {
	const t = note.replace( LIEN_DE_NOTE, ( tout, cible, nom ) => {
		const s = sources.find( ( x ) => x.titre.normalize() === nomCite( cible ) );
		return s ? referencer( s, lier ) : nom ?? cible.split( '/' ).at( -1 );
	} ).trim();
	return /[.!?…]["»\s*_)]*$/.test( t ) ? t : `${ t }.`;
}

/**
 * Dresse la bibliographie, par auteur.
 *
 * @param {Object[]} sources Sources du texte.
 * @param {string[]} cites   Noms des sources citées.
 * @param {string}   choix   « citees », « lues » (citées et lues) ou « aucune ».
 * @param {boolean}  lier    Pour une page web : le titre porte le lien, l’adresse ne s’affiche pas.
 * @return {string[]} Références en Markdown.
 */
export function bibliographie( sources, cites, choix, lier = false ) {
	const noms = new Set( cites );
	return ( choix === 'aucune' ? [] : sources )
		.filter( ( s ) => noms.has( s.titre.normalize() ) || ( choix === 'lues' && s.p.etat === 'Lue' ) )
		.map( ( s ) => [ premier( s.p.auteur ) || s.titre, `${ [ referencer( s, lier ), lier && /^https?:/i.test( premier( s.p.lien ) ) ? '' : premier( s.p.lien ) ].filter( Boolean ).join( ', ' ) }.` ] )
		.sort( ( a, b ) => comparerAuteurs( a[ 0 ], b[ 0 ] ) || comparerAuteurs( a[ 1 ], b[ 1 ] ) )
		.map( ( [ , r ] ) => r );
}
