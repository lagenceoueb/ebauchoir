/**
 * Une fiche à remplir : ses rubriques et ses questions deviennent des champs.
 *
 * Le corps est découpé en morceaux. En les recollant, on retrouve le texte d’origine :
 * remplir un champ ne change que ses propres lignes.
 */
import { decouper } from './lire.js';
import { ANCIENNES_QUESTIONS, TRAMES } from './trames.js';

const simple = ( t ) => t.replace( /['’]/g, '’' ).replace( /\s+/g, ' ' ).trim();
const VIDE = /^à décider\.?$/i;
const LIBELLE = /^\*\*([^*]+)\*\*([^:\n]*?)\s*:/;
const POINT = /^[-*] \[([ xX])\] ?(.*)$/;

/* Les questions connues : une ligne d’une réponse qui finit par « ? » ne devient pas un champ. */
const QUESTIONS = [ ...ANCIENNES_QUESTIONS, ...Object.values( TRAMES ).flatMap( ( t ) => decouper( t ).corps.split( '\n' ) ) ].map( simple ).filter( ( l ) => /[?:]$/.test( l ) && ! l.startsWith( '**' ) );

function question( ligne ) {
	const l = simple( ligne );
	return QUESTIONS.find( ( q ) => l === q || ( q.endsWith( ':' ) && l.startsWith( `${ q } ` ) ) );
}

const cellules = ( ligne ) => ligne.trim().replace( /^\||\|$/g, '' ).split( /(?<!\\)\|/ ).map( ( c ) => c.trim().replace( /\\\|/g, '|' ) );

/**
 * Découpe le corps d’une fiche.
 *
 * Types : titre, consigne, brut (texte gardé tel quel), champ, tableau, liste.
 *
 * @param {string} corps Texte Markdown.
 * @return {Object[]} Morceaux, dans l’ordre.
 */
export function lireFiche( corps ) {
	const lignes = corps.match( /[^\n]*\n|[^\n]+$/g ) ?? [];
	const morceaux = [];
	let courant = null;
	let rubrique = '';
	let remplie = true;
	const ajouter = ( m ) => {
		morceaux.push( m );
		return m;
	};
	// La valeur d’un champ s’étend jusqu’au prochain repère.
	const champ = ( nom, tete, enLigne ) => {
		remplie = true;
		courant = ajouter( { type: 'champ', nom, tete, enLigne, texte: '' } );
	};
	for ( let i = 0; i < lignes.length; i++ ) {
		const l = lignes[ i ].replace( /\n$/, '' );
		const titre = l.match( /^(#{1,6})\s+(.*)$/ );
		const libelle = l.match( LIBELLE );
		const connue = question( l );
		if ( titre ) {
			if ( ! remplie ) {
				champ( rubrique, '', false );
			}
			courant = null;
			rubrique = titre[ 2 ];
			remplie = titre[ 1 ].length === 1;
			ajouter( { type: 'titre', niveau: titre[ 1 ].length, titre: rubrique, texte: lignes[ i ] } );
		} else if ( l.startsWith( '%%' ) ) {
			let texte = lignes[ i ];
			while ( ! /%%\s*$/.test( texte.slice( 2 ) ) && i + 1 < lignes.length ) {
				texte += lignes[ ++i ];
			}
			courant = null;
			ajouter( { type: 'consigne', consigne: texte.replace( /%%/g, '' ).trim(), texte } );
		} else if ( libelle ) {
			champ( `${ libelle[ 1 ] }${ libelle[ 2 ] }`, libelle[ 0 ], true );
			courant.texte = lignes[ i ].slice( libelle[ 0 ].length );
		} else if ( connue ) {
			const fin = connue.endsWith( ':' ) ? l.indexOf( ':', connue.length - 2 ) + 1 : l.length;
			champ( connue.replace( /\s*:$/, '' ), l.slice( 0, fin ), false );
			courant.texte = lignes[ i ].slice( fin );
		} else if ( /^\s*\|.*\|\s*$/.test( l ) && /^\s*\|[\s:|-]+\|\s*$/.test( lignes[ i + 1 ] ?? '' ) ) {
			const debut = i;
			i++;
			while ( /^\s*\|.*\|\s*$/.test( lignes[ i + 1 ] ?? '' ) ) {
				i++;
			}
			const bloc = lignes.slice( debut, i + 1 );
			const colonnes = cellules( bloc[ 0 ] );
			courant = null;
			remplie = true;
			ajouter( {
				type: 'tableau', nom: rubrique, colonnes, tete: bloc.slice( 0, 2 ).join( '' ),
				lignes: bloc.slice( 2 ).map( ( r ) => {
					const c = cellules( r );
					return c.concat( Array( Math.max( 0, colonnes.length - c.length ) ).fill( '' ) );
				} ),
				texte: bloc.join( '' ),
			} );
		} else if ( POINT.test( l ) ) {
			const bloc = [ lignes[ i ] ];
			while ( POINT.test( ( lignes[ i + 1 ] ?? '' ).replace( /\n$/, '' ) ) ) {
				bloc.push( lignes[ ++i ] );
			}
			courant = null;
			remplie = true;
			ajouter( { type: 'liste', nom: rubrique, points: bloc.map( ( p ) => {
				const [ , coche, texte ] = p.replace( /\n$/, '' ).match( POINT );
				return { coche: coche !== ' ', texte };
			} ), texte: bloc.join( '' ) } );
		} else if ( courant ) {
			courant.texte += lignes[ i ];
		} else if ( ! l.trim() ) {
			ajouter( { type: 'brut', texte: lignes[ i ] } );
		} else {
			champ( rubrique || 'Notes', '', false );
			courant.texte = lignes[ i ];
		}
	}
	if ( ! remplie ) {
		champ( rubrique, '', false );
	}
	// Une rubrique qui n’introduit que des sous-titres n’a pas de réponse à elle.
	return morceaux.filter( ( m, i ) => ! ( m.type === 'champ' && ! m.tete && ! m.texte && morceaux[ i + 1 ]?.niveau > ( morceaux.slice( 0, i ).findLast( ( x ) => x.type === 'titre' )?.niveau ?? 9 ) ) );
}

/**
 * Recolle les morceaux.
 */
export const ecrireFiche = ( morceaux ) => morceaux.map( ( m ) => ( m.type === 'champ' ? m.tete : '' ) + m.texte ).join( '' );

/**
 * Rend la réponse d’un champ, vide si rien n’est décidé.
 */
export function reponse( m ) {
	const t = m.texte.trim();
	return VIDE.test( t ) ? '' : t;
}

export function repondre( m, valeur ) {
	const v = valeur.trim();
	const fin = m.texte.match( /\s*$/ )[ 0 ];
	const debut = m.enLigne ? ' ' : m.tete ? '\n\n' : m.texte.trim() ? m.texte.match( /^\s*/ )[ 0 ] : '\n';
	m.texte = `${ debut }${ v || ( m.enLigne ? 'à décider' : '' ) }${ v || m.enLigne ? ( fin.includes( '\n\n' ) ? fin : '\n\n' ) : '' }`;
}

export function remplirTableau( m ) {
	m.texte = m.tete + m.lignes.map( ( l ) => `| ${ l.map( ( c ) => c.replace( /\s*\n\s*/g, ' ' ).replace( /\|/g, '\\|' ) ).join( ' | ' ) } |\n` ).join( '' );
}

export function remplirListe( m ) {
	m.texte = m.points.map( ( p ) => `- [${ p.coche ? 'x' : ' ' }] ${ p.texte.replace( /\s*\n\s*/g, ' ' ) }\n` ).join( '' );
}

/**
 * Compte les champs et les champs encore vides d’une fiche.
 */
export function compterChamps( morceaux ) {
	const champs = morceaux.filter( ( m ) => m.type === 'champ' );
	return { total: morceaux.filter( ( m ) => [ 'champ', 'tableau', 'liste' ].includes( m.type ) ).length, vides: champs.filter( ( m ) => ! reponse( m ) ).length };
}
