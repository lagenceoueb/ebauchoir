/**
 * Un article : ses parties, et sa sortie pour un blog (Markdown ou HTML).
 */
import { decouper, sansCommentaires } from './lire.js';
import { compter, extraireNotes, typographier } from './texte.js';

const CLOTURE = /^\s*(`{3,}|~{3,})/;

/**
 * Dit pour chaque ligne si elle est dans un bloc de code.
 */
function lignesDeCode( lignes ) {
	let cloture = '';
	return lignes.map( ( l ) => {
		const signe = l.match( CLOTURE )?.[ 1 ];
		if ( cloture ) {
			if ( signe && signe[ 0 ] === cloture[ 0 ] && signe.length >= cloture.length && ! l.trim().slice( signe.length ) ) {
				cloture = '';
			}
			return true;
		}
		cloture = signe ?? '';
		return Boolean( signe );
	} );
}

/**
 * Liste les parties d’un article, d’après ses intertitres.
 *
 * @param {string} corps Texte Markdown.
 * @return {{titre: string, niveau: number, position: number, signes: number}[]} Parties. Le texte d’avant le premier intertitre est le chapô.
 */
export function parties( corps ) {
	// Un commentaire garde sa longueur, pour que les positions restent justes.
	const masque = corps.replace( /%%[\s\S]*?(?:%%|$)/g, ( c ) => c.replace( /[^\n]/g, ' ' ) );
	const lignes = masque.split( '\n' );
	const code = lignesDeCode( lignes );
	const liste = [ { titre: 'Chapô', niveau: 0, position: 0 } ];
	let position = 0;
	lignes.forEach( ( l, i ) => {
		const titre = ! code[ i ] && l.match( /^(#{1,6})\s+(.*\S)/ );
		if ( titre ) {
			liste.push( { titre: titre[ 2 ].replace( /[*_`]/g, '' ), niveau: titre[ 1 ].length, position } );
		}
		position += l.length + 1;
	} );
	return liste.map( ( p, i ) => {
		const texte = corps.slice( p.position, liste[ i + 1 ]?.position ).replace( p.niveau ? /^.*/ : /^/, '' );
		return { ...p, signes: compter( texte ).signes };
	} );
}

const pourHtml = ( t ) => t.replace( /&/g, '&amp;' ).replace( /</g, '&lt;' ).replace( />/g, '&gt;' ).replace( /"/g, '&quot;' );
const adresseSure = ( u ) => /^(?:https?:\/\/|mailto:|#|\/(?!\/))/i.test( u );
const LIEN = /(!?)\[([^\]]*)\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)/g;
const INTERNE = /(!?)\[\[([^\]|]*)(?:\|([^\]]*))?\]\]/g;

/* Corrige la typographie sans toucher au code ni aux adresses. */
function typographierLigne( ligne ) {
	return ligne.split( /(`+[^`]+`+|\]\([^)]*\)|https?:\/\/\S+)/ ).map( ( t, i ) => i % 2 ? t : typographier( t ) ).join( '' );
}

const APPEL = /\[\^(\d+)\](?!:)/g;
const DEFINITION = /^\[\^(\d+)\]:\s+(.*)$/;

/* Numérote les notes de bas de page et les écrit à la fin : [^1], puis [^1]: texte. Le code n’est pas lu. */
function numeroterNotes( corps, completer ) {
	const gardes = [];
	const garder = ( t ) => `\uE200${ gardes.push( t ) - 1 }\uE201`;
	const rendre = ( t ) => t.replace( /\uE200(\d+)\uE201/g, ( tout, n ) => gardes[ n ] );
	const lignes = corps.split( '\n' );
	const code = lignesDeCode( lignes );
	const masque = sansCommentaires( lignes.map( ( l, i ) => code[ i ] ? garder( l ) : l ).join( '\n' ) ).replace( /(`+)[^`\n]+\1/g, garder );
	const { texte, notes } = extraireNotes( masque );
	if ( ! notes.length ) {
		return corps;
	}
	const appels = texte.replace( /\uE100(\d+)\uE101/g, ( tout, n ) => `[^${ Number( n ) + 1 }]` );
	return `${ rendre( appels ).trimEnd() }\n\n${ notes.map( ( n, i ) => `[^${ i + 1 }]: ${ completer( rendre( n ) ).replace( /\s*\n\s*/g, ' ' ) }` ).join( '\n' ) }\n`;
}

/**
 * Prépare le Markdown d’un article : sans commentaire, sans lien interne d’Obsidian, notes numérotées.
 *
 * @param {string} corps    Texte Markdown.
 * @param {Object} reglages « deployer », qui complète une note, et « bibliographie », liste de références.
 * @return {string} Markdown à publier.
 */
export function enMarkdown( corps, { deployer: completer = ( t ) => t, bibliographie: references = [] } = {} ) {
	corps = numeroterNotes( corps, completer );
	if ( references.length ) {
		corps = `${ corps.trimEnd() }\n\n## Sources\n\n${ references.map( ( r ) => `- ${ r }` ).join( '\n' ) }\n`;
	}
	const lignes = corps.split( '\n' );
	const code = lignesDeCode( lignes );
	// Les commentaires se retirent hors du code : un morceau à la fois.
	const morceaux = [];
	lignes.forEach( ( l, i ) => {
		if ( ! morceaux.length || morceaux.at( -1 ).code !== code[ i ] ) {
			morceaux.push( { code: code[ i ], lignes: [] } );
		}
		morceaux.at( -1 ).lignes.push( l );
	} );
	return morceaux.map( ( m ) => m.code ? m.lignes.join( '\n' ) : sansCommentaires( m.lignes.join( '\n' ) )
		.replace( INTERNE, ( tout, image, cible, nom ) => image ? '' : nom ?? cible.split( '/' ).at( -1 ) )
		.replace( /==(.+?)==/g, '$1' )
		.split( '\n' ).map( ( l ) => {
			// Le tiret d’une liste n’est pas un tiret de dialogue.
			const [ , marge, reste ] = l.match( /^(\s*(?:[-*+]|\d+[.)])\s+|\s*)(.*)$/ );
			return marge + typographierLigne( reste );
		} ).join( '\n' ).replace( /[ \t]+$/gm, '' ).replace( /\n{3,}/g, '\n\n' ) ).join( '\n' ).trim() + '\n';
}

function enLigne( texte ) {
	const gardes = [];
	const poser = ( html ) => `\uE000${ gardes.push( html ) - 1 }\uE001`;
	const net = texte
		.replace( /(`+)(.+?)\1/g, ( t, s, code ) => poser( `<code>${ pourHtml( code.trim() ) }</code>` ) )
		.replace( /\\([\\*_[\]#`<>~$%=.)+-])/g, ( t, c ) => poser( pourHtml( c ) ) )
		.replace( LIEN, ( t, image, nom, cible ) => {
			if ( ! adresseSure( cible ) ) {
				return image ? '' : nom;
			}
			return image ? poser( `<img src="${ pourHtml( cible ) }" alt="${ pourHtml( nom ) }">` ) : `${ poser( `<a href="${ pourHtml( cible ) }">` ) }${ nom }${ poser( '</a>' ) }`;
		} )
		.replace( /(?<![\w"/])https?:\/\/[^\s<>)]*[^\s<>).,;:!?]/g, ( u ) => poser( `<a href="${ pourHtml( u ) }">${ pourHtml( u ) }</a>` ) );
	return pourHtml( net )
		.replace( /(\*\*|__)(?=\S)(.+?)(?<=\S)\1/g, '<strong>$2</strong>' )
		.replace( /(?<![\p{L}\p{N}*])\*(?=[^\s*])(.+?)(?<=[^\s*])\*(?!\*)|(?<![\p{L}\p{N}_])_(?=[^\s_])(.+?)(?<=[^\s_])_(?![\p{L}\p{N}_])/gu, ( t, a, b ) => `<em>${ a ?? b }</em>` )
		// L’identifiant est sur le lien : l’éditeur de WordPress le garde à cet endroit.
		.replace( APPEL, ( t, n ) => `<sup><a id="appel-${ n }" href="#note-${ n }">${ n }</a></sup>` )
		.replace( /\uE000(\d+)\uE001/g, ( t, n ) => gardes[ n ] );
}

/**
 * Transforme un article en HTML simple, à coller dans l’éditeur de WordPress.
 *
 * Comme dans le tapuscrit, chaque ligne non vide est un paragraphe.
 *
 * @param {string} corps    Texte Markdown.
 * @param {Object} reglages Ceux de « enMarkdown ».
 * @return {string} HTML.
 */
export function enHtml( corps, reglages ) {
	const lignes = enMarkdown( corps, reglages ).split( '\n' );
	const code = lignesDeCode( lignes );
	const sortie = [];
	let liste = null;
	let citation = [];
	const fermer = () => {
		if ( liste ) {
			sortie.push( `<${ liste.balise }>${ liste.elements.map( ( e ) => `<li>${ e }</li>` ).join( '' ) }</${ liste.balise }>` );
			liste = null;
		}
		if ( citation.length ) {
			sortie.push( `<blockquote>${ citation.map( ( p ) => `<p>${ p }</p>` ).join( '' ) }</blockquote>` );
			citation = [];
		}
	};
	for ( let i = 0; i < lignes.length; i++ ) {
		const l = lignes[ i ].trim();
		if ( code[ i ] ) {
			fermer();
			const contenu = [];
			while ( code[ ++i ] && ! ( CLOTURE.test( lignes[ i ] ) && ! code[ i + 1 ] ) ) {
				contenu.push( lignes[ i ] );
			}
			sortie.push( `<pre><code>${ pourHtml( contenu.join( '\n' ) ) }</code></pre>` );
			continue;
		}
		const titre = l.match( /^(#{1,6})\s+(.*)$/ );
		const note = l.match( DEFINITION );
		const point = l.match( /^(?:([-*+])|\d+[.)])\s+(.*)$/ );
		if ( /^([*_-])(?:\s*\1){2,}$/.test( l ) ) {
			fermer();
			sortie.push( '<hr>' );
		} else if ( note ) {
			if ( ! liste?.notes ) {
				fermer();
				sortie.push( '<h2>Notes</h2>' );
				liste = { balise: 'ol', elements: [], notes: true };
			}
			liste.elements.push( `${ enLigne( note[ 2 ] ) } <a id="note-${ note[ 1 ] }" href="#appel-${ note[ 1 ] }">Retour au texte, note ${ note[ 1 ] }</a>` );
		} else if ( titre ) {
			fermer();
			sortie.push( `<h${ titre[ 1 ].length }>${ enLigne( titre[ 2 ] ) }</h${ titre[ 1 ].length }>` );
		} else if ( point ) {
			const balise = point[ 1 ] ? 'ul' : 'ol';
			if ( liste?.balise !== balise ) {
				fermer();
				liste = { balise, elements: [] };
			}
			liste.elements.push( enLigne( point[ 2 ] ) );
		} else if ( l.startsWith( '>' ) ) {
			if ( liste ) {
				fermer();
			}
			const t = l.replace( /^>\s?/, '' );
			if ( t ) {
				citation.push( enLigne( t ) );
			}
		} else if ( l ) {
			fermer();
			sortie.push( `<p>${ enLigne( l ) }</p>` );
		} else if ( citation.length ) {
			fermer();
		}
	}
	fermer();
	return sortie.join( '\n' );
}

/**
 * Lit une rubrique de la fiche, sans ses consignes. Rend une chaîne vide si rien n’est décidé.
 */
export function rubrique( fiche, titre ) {
	const texte = sansCommentaires( decouper( fiche ).corps ).split( /^## /m ).find( ( r ) => r.startsWith( `${ titre }\n` ) );
	const net = ( texte ?? '' ).slice( titre.length ).trim();
	return /^à décider$/i.test( net ) ? '' : net;
}
