/**
 * Lecture et écriture des fichiers Markdown de l’atelier.
 *
 * L’en-tête n’est jamais réécrit en entier : seule la ligne demandée change.
 */

const EN_TETE = /^\uFEFF?---\r?\n[\s\S]*?\r?\n---[ \t]*(?:\r?\n|$)/;

/**
 * Sépare l’en-tête et le corps. En les recollant, on retrouve le fichier d’origine.
 *
 * @param {string} brut Contenu du fichier.
 * @return {{entete: string, marge: string, corps: string, fin: string}} Parties du fichier.
 */
export function decouper( brut ) {
	const entete = brut.match( EN_TETE )?.[ 0 ] ?? '';
	const suite = brut.slice( entete.length );
	const marge = entete ? suite.match( /^(?:[ \t]*\r?\n)*/ )[ 0 ] : '';
	return {
		entete,
		marge,
		corps: suite.slice( marge.length ).replace( /\r\n/g, '\n' ),
		fin: brut.includes( '\r\n' ) ? '\r\n' : '\n',
	};
}

/**
 * Remplace le corps d’un fichier sans toucher à son en-tête.
 *
 * @param {string} brut  Contenu actuel.
 * @param {string} corps Nouveau texte.
 * @return {string} Contenu à enregistrer.
 */
export function remplacerCorps( brut, corps ) {
	const { entete, marge, fin } = decouper( brut );
	let debut = entete;
	if ( debut && ! debut.endsWith( '\n' ) ) {
		debut += fin;
	}
	return debut + ( marge || ( entete && corps ? fin : '' ) ) + corps.replace( /\n/g, fin );
}

function valeur( texte ) {
	const t = texte.trim();
	if ( /^'.*'$/s.test( t ) ) {
		return t.slice( 1, -1 ).replace( /''/g, "'" );
	}
	if ( /^".*"$/s.test( t ) ) {
		return t.slice( 1, -1 ).replace( /\\(["\\])/g, '$1' );
	}
	return t;
}

/**
 * Lit les propriétés simples de l’en-tête (une valeur, ou une liste).
 *
 * @param {string} brut Contenu du fichier.
 * @return {Object<string, string|string[]>} Propriétés.
 */
export function proprietes( brut ) {
	const resultat = Object.create( null );
	let cle = null;
	for ( const ligne of decouper( brut ).entete.split( /\r?\n/ ).slice( 1 ) ) {
		const paire = ligne.match( /^([\p{L}\p{N}_-]+):(?:\s+(.*))?$/u );
		const element = ligne.match( /^\s*-\s+(.*)$/ );
		if ( paire ) {
			cle = paire[ 1 ];
			const v = ( paire[ 2 ] ?? '' ).trim();
			resultat[ cle ] = /^\[(?!\[).*\]$/.test( v )
				? ( v.slice( 1, -1 ).match( /"(?:[^"\\]|\\.)*"|'(?:[^']|'')*'|[^,]+/g ) ?? [] ).map( valeur ).filter( Boolean )
				: valeur( v );
		} else if ( element && cle ) {
			resultat[ cle ] = [].concat( resultat[ cle ] || [], valeur( element[ 1 ] ) );
		}
	}
	return resultat;
}

/**
 * Change une propriété simple. L’ajoute si elle manque.
 *
 * @param {string} brut Contenu du fichier.
 * @param {string} cle  Nom de la propriété.
 * @param {string} v    Nouvelle valeur, déjà sans caractère spécial de YAML.
 * @return {string} Contenu à enregistrer.
 */
export function changerPropriete( brut, cle, v ) {
	const { entete, fin } = decouper( brut );
	const ligne = v === '' ? `${ cle }:` : `${ cle }: ${ v }`;
	if ( ! entete ) {
		return `---${ fin }${ ligne }${ fin }---${ fin }${ fin }${ brut }`;
	}
	const motif = new RegExp( `^${ cle }:.*?(?=\\r?$)`, 'm' );
	const nouveau = motif.test( entete )
		? entete.replace( motif, () => ligne )
		: entete.replace( /(\r?\n)---[ \t]*(\r?\n)?$/, ( tout, a, b ) => `${ a }${ ligne }${ a }---${ b ?? '' }` );
	return nouveau + brut.slice( entete.length );
}

/**
 * Écrit une propriété qui contient une liste, comme Obsidian : une ligne par élément.
 *
 * @param {string}   brut     Contenu du fichier.
 * @param {string}   cle      Nom de la propriété.
 * @param {string[]} elements Éléments.
 * @return {string} Contenu à enregistrer.
 */
export function changerListe( brut, cle, elements ) {
	const { entete, fin } = decouper( brut );
	// Retire d’abord les lignes de l’ancienne liste.
	const nu = entete.replace( new RegExp( `^(${ cle }:.*)(?:\\r?\\n[ \\t]*- .*)+`, 'm' ), '$1' );
	return changerPropriete( nu + brut.slice( entete.length ), cle, elements.length ? '' : '[]' )
		.replace( new RegExp( `^${ cle }:(?=\\r?$)`, 'm' ), () => `${ cle }:${ elements.map( ( e ) => `${ fin }  - ${ JSON.stringify( e ) }` ).join( '' ) }` );
}

/**
 * Retire ce que le lecteur ne doit pas voir : commentaires d’Obsidian et de HTML.
 *
 * @param {string} corps Texte d’un morceau.
 * @return {string} Texte sans commentaire.
 */
export function sansCommentaires( corps ) {
	return corps.replace( /%%[\s\S]*?(?:%%|$)/g, '' ).replace( /<!--[\s\S]*?(?:-->|$)/g, '' );
}

/**
 * Compte les commentaires laissés dans un texte.
 *
 * @param {string} corps Texte d’un morceau.
 * @return {number} Nombre de commentaires.
 */
export function compterCommentaires( corps ) {
	return ( corps.match( /%%[\s\S]*?(?:%%|$)|<!--[\s\S]*?(?:-->|$)/g ) ?? [] ).length;
}
