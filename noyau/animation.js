/**
 * Une animation : ses écrans, leur durée, et ce qui accompagne la vidéo sur YouTube.
 *
 * Le script d’une scène est un tableau Markdown : un écran par ligne.
 */
import { decouper } from './lire.js';
import { lireFiche, reponse } from './fiche.js';
import { portions, typographier } from './texte.js';

export const MOTS_PAR_ECRAN = 12;
// Limite donnée par l’aide de YouTube (support.google.com/youtube/answer/57407).
export const SIGNES_DESCRIPTION = 5000;

/**
 * Lit une durée : « 6 », « 6 s », « 6,5 », « 1:10 » ou « 1 min 10 s ».
 *
 * @param {*} valeur Durée écrite.
 * @return {number} Secondes, ou 0 si la durée manque ou ne se lit pas.
 */
export function lireDuree( valeur ) {
	const t = String( [].concat( valeur ?? '' )[ 0 ] ?? '' ).trim().toLowerCase().replace( ',', '.' );
	const m = t.match( /^(\d+)\s*:\s*([0-5]\d)$/ ) ?? t.match( /^(\d+)\s*(?:min|mn|minutes?|m|')\.?(?:\s*(\d+(?:\.\d+)?)\s*(?:s|sec|secondes?|")?\.?)?$/ );
	if ( m ) {
		return Number( m[ 1 ] ) * 60 + Number( m[ 2 ] ?? 0 );
	}
	return Number( t.match( /^(\d+(?:\.\d+)?)\s*(?:s|sec|secondes?|")?\.?$/ )?.[ 1 ] ?? 0 );
}

const arrondir = ( s ) => Math.round( s * 10 ) / 10;

/* Écrit une durée comme on la dit : « 1 min 10 s ». */
export function direDuree( secondes ) {
	const s = arrondir( secondes );
	const min = Math.floor( s / 60 );
	const reste = arrondir( s - min * 60 );
	return [ min && `${ min } min`, ( reste || ! min ) && `${ String( reste ).replace( '.', ',' ) } s` ].filter( Boolean ).join( ' ' );
}

/* Écrit un instant comme YouTube : « 1:10 ». */
export function direInstant( secondes ) {
	const s = Math.floor( arrondir( secondes ) );
	return `${ Math.floor( s / 60 ) }:${ String( s % 60 ).padStart( 2, '0' ) }`;
}

/* Le tableau du script : celui qui a une colonne « Durée ». */
export const estScript = ( m ) => m.type === 'tableau' && m.colonnes.some( ( c ) => /^dur[ée]e/i.test( c ) );

/**
 * Lit les écrans d’une scène. Une ligne vide ne compte pas.
 *
 * @param {Object[]} morceaux Morceaux rendus par lireFiche.
 * @return {{rang: number, texte: string, dessin: string, duree: string, secondes: number, mots: number}[]} Écrans.
 */
export function lireEcrans( morceaux ) {
	return morceaux.filter( estScript ).flatMap( ( m ) => {
		const colonne = ( motif ) => m.colonnes.findIndex( ( c ) => motif.test( c ) );
		const [ texte, dessin, duree ] = [ /^texte/i, /^dessin/i, /^dur[ée]e/i ].map( colonne );
		return m.lignes.map( ( l, i ) => ( { rang: i + 1, texte: ( l[ texte ] ?? '' ).trim(), dessin: ( l[ dessin ] ?? '' ).trim(), duree: ( l[ duree ] ?? '' ).trim() } ) );
	} ).filter( ( e ) => e.texte || e.dessin || e.duree ).map( ( e ) => ( { ...e, secondes: lireDuree( e.duree ), mots: enClair( e.texte ).split( /\s+/ ).filter( ( m ) => /[\p{L}\p{N}]/u.test( m ) ).length } ) );
}

export const ecransDe = ( scene ) => lireEcrans( lireFiche( scene.corps ) );

/* La durée d’une scène : la somme de ses écrans, ou la durée prévue dans son en-tête tant qu’aucun écran n’en a. */
export const dureeDe = ( scene, ecrans = ecransDe( scene ) ) => ecrans.reduce( ( t, e ) => t + e.secondes, 0 ) || lireDuree( scene.p.duree );

/* La durée voulue, écrite dans la fiche du texte. */
export function dureeVisee( fiche ) {
	const m = lireFiche( decouper( fiche ).corps ).find( ( x ) => x.type === 'champ' && /^Durée visée/i.test( x.nom ) );
	return m ? lireDuree( reponse( m ) ) : 0;
}

/**
 * Dit ce qui cloche dans des écrans : une durée absente ou un texte trop long.
 */
export function remarquesEcrans( ecrans ) {
	return ecrans.flatMap( ( e ) => [
		! e.secondes && `écran ${ e.rang }, ${ e.duree ? `durée illisible (« ${ e.duree } »)` : 'sans durée' }`,
		e.mots > MOTS_PAR_ECRAN && `écran ${ e.rang }, ${ e.mots } mots`,
	].filter( Boolean ) );
}

/* Un texte sans marques Markdown. Un lien garde son adresse. */
const enClair = ( t ) => portions( typographier( t.replace( /(?<!!)\[([^\]]+)\]\(<?([^)\s>]+)>?\)/g, ( tout, nom, u ) => nom === u ? u : `${ nom } ( ${ u } )` ) ) ).map( ( p ) => p.t ).join( '' ).replace( /\( (\S+) \)/g, '($1)' ).trim();

/**
 * Écrit la transcription : pour chaque écran, l’instant, le texte affiché et le dessin.
 *
 * @param {Object[]} scenes Scènes du plan, dans l’ordre.
 * @return {string} Texte brut. Les instants manquent dès qu’un écran n’a pas de durée.
 */
export function transcrire( scenes ) {
	const listes = scenes.map( ecransDe );
	const chronometree = listes.flat().every( ( e ) => e.secondes );
	let instant = 0;
	return listes.flat().map( ( e ) => {
		const debut = chronometree ? `${ direInstant( instant ) } ` : '';
		instant += e.secondes;
		const lignes = [ e.texte && `Texte : ${ enClair( e.texte ) }`, e.dessin && `Image : ${ enClair( e.dessin ) }` ].filter( Boolean );
		return lignes.length && debut + lignes.join( '\n' );
	} ).filter( Boolean ).join( '\n\n' );
}

/**
 * Écrit la liste des faits, pour la description de la vidéo.
 *
 * @param {Object[]} faits Notes « Sourcé » du dossier : titre, source, lien.
 * @return {string} Texte brut. YouTube refuse les signes < et >.
 */
export function listerFaits( faits ) {
	return faits.map( ( { titre, source, lien } ) => {
		const origine = enClair( source );
		return `${ titre }${ origine ? `. Source : ${ origine }` : '' }${ lien && ! origine.includes( lien ) ? `${ origine ? ', ' : '. Source : ' }${ lien }` : '' }`;
	} ).join( '\n' ).replace( /</g, '‹' ).replace( />/g, '›' );
}
