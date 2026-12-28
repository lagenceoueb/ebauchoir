/**
 * Les passages gardés d’un document, en citations Markdown : le passage, puis la remarque en dessous.
 */
const enLignes = ( t ) => t.split( /\r?\n/ ).map( ( l ) => l.replace( /[ \t]+/g, ' ' ).trim() );

/* Un signe tapé dans le document ne doit pas mettre en forme la note des passages. */
const proteger = ( l ) => l.replace( /[\\`*[\]<~$]|==|%%/g, ( m ) => [ ...m ].map( ( c ) => `\\${ c }` ).join( '' ) ).replace( /^(#|>|[-+] |\d+[.)] )/, ( d ) => d.replace( /[#>.)+-]/, '\\$&' ) );
const deproteger = ( l ) => l.replace( /\\([\\`*[\]<>~$#=%.)+-])/g, '$1' );
// Une remarque garde sa mise en forme. Seuls les signes qui ouvriraient une citation ou un titre sont neutralisés.
const protegerRemarque = ( t ) => t.trim().replace( /^([ \t]*)([>#])/gm, '$1\\$2' );
const deprotegerRemarque = ( t ) => t.trim().replace( /^([ \t]*)\\([>#])/gm, '$1$2' );

/* Deux passages sont les mêmes si seuls leurs espaces ou leurs retours à la ligne diffèrent. */
export const memePassage = ( a, b ) => a.replace( /\s+/g, ' ' ).trim().normalize() === b.replace( /\s+/g, ' ' ).trim().normalize();

/**
 * Lit les passages d’une note. Une remarque s’arrête au passage suivant ou à un titre.
 *
 * @param {string} corps Corps de la note.
 * @return {Array<{texte: string, remarque: string, debut: number, fin: number}>} Passages et lignes qu’ils occupent.
 */
export function lirePassages( corps ) {
	const lignes = corps.split( '\n' );
	const passages = [];
	for ( let i = 0; i < lignes.length; ) {
		if ( ! lignes[ i ].startsWith( '>' ) ) {
			i++;
			continue;
		}
		const debut = i;
		while ( lignes[ i ]?.startsWith( '>' ) ) {
			i++;
		}
		const milieu = i;
		while ( i < lignes.length && ! /^(?:>|#{1,6} )/.test( lignes[ i ] ) ) {
			i++;
		}
		passages.push( {
			texte: lignes.slice( debut, milieu ).map( ( l ) => deproteger( l.replace( /^> ?/, '' ) ) ).join( '\n' ).trim(),
			remarque: deprotegerRemarque( lignes.slice( milieu, i ).join( '\n' ) ),
			debut,
			fin: i,
		} );
	}
	return passages;
}

/* Écrit du texte brut pour qu’il se lise tel quel en Markdown, sur une ligne. */
export const enUneLigne = ( texte ) => proteger( texte.replace( /\s*\n\s*/g, ' ' ).trim() );

export function ecrirePassage( texte, remarque = '' ) {
	const citation = enLignes( texte ).filter( Boolean ).map( ( l ) => `> ${ proteger( l ) }` ).join( '\n' );
	return `${ citation }\n${ remarque.trim() && `\n${ protegerRemarque( remarque ) }\n` }`;
}

/**
 * Remplace un passage par un autre contenu, ou le retire si ce contenu est vide. Le reste de la note ne bouge pas.
 */
export function remplacerPassage( corps, passage, nouveau ) {
	const lignes = corps.split( '\n' );
	const avant = lignes.slice( 0, passage.debut ).join( '\n' ).trimEnd();
	const apres = lignes.slice( passage.fin ).join( '\n' ).trimStart();
	return `${ [ avant, nouveau.trimEnd(), apres.trimEnd() ].filter( Boolean ).join( '\n\n' ) }\n`;
}
