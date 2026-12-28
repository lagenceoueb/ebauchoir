/**
 * Les chapitres d’un roman.
 *
 * Un chapitre est la valeur de la propriété « chapitre » de ses scènes : « 3 », « 3. La haie » ou « Prologue ».
 */
const comparerNoms = new Intl.Collator( 'fr', { numeric: true, sensitivity: 'base' } ).compare;

/**
 * Lit le nom d’un chapitre.
 *
 * @param {*} valeur Propriété « chapitre » d’une scène.
 * @return {{cle: string, valeur: string, numero: ?number, titre: string}} Chapitre. Deux scènes du même numéro ont la même clé.
 */
export function lireChapitre( valeur ) {
	const v = String( [].concat( valeur ?? '' )[ 0 ] ?? '' ).trim();
	const m = v.match( /^(?:chapitre\s+)?(\d{1,6})(?:\s*[.:,)-]\s*(.*))?$/i );
	return m
		? { cle: String( Number( m[ 1 ] ) ), valeur: v, numero: Number( m[ 1 ] ), titre: m[ 2 ] ?? '' }
		: { cle: v.normalize().toLowerCase(), valeur: v, numero: null, titre: v };
}

export const nommerChapitre = ( numero, titre ) => titre ? `${ numero }. ${ titre }` : String( numero );

export const intituler = ( { numero, titre, valeur } ) => ! valeur ? 'Sans chapitre' : numero === null ? titre : titre ? `${ numero }. ${ titre }` : `Chapitre ${ numero }`;

function rang( { valeur, numero, titre } ) {
	if ( ! valeur ) {
		return 4;
	}
	if ( numero !== null ) {
		return 1;
	}
	return /^(?:prologue|avant-propos|préface)/i.test( titre ) ? 0 : /^(?:épilogue|epilogue|postface)/i.test( titre ) ? 3 : 2;
}

/**
 * Ordre de lecture : prologue, chapitres numérotés, autres chapitres, épilogue, puis les scènes sans chapitre.
 */
export const comparerChapitres = ( a, b ) => rang( a ) - rang( b ) || ( a.numero ?? 0 ) - ( b.numero ?? 0 ) || comparerNoms( a.titre, b.titre );

/**
 * Réunit les scènes par chapitre.
 *
 * @param {Object[]} scenes Scènes, dans l’ordre du plan.
 * @return {Object[]} Chapitres avec leurs « scenes ». Le premier titre trouvé nomme le chapitre.
 */
export function regrouper( scenes ) {
	const groupes = new Map();
	for ( const s of scenes ) {
		const c = lireChapitre( s.p.chapitre );
		const connu = groupes.get( c.cle );
		if ( ! connu ) {
			groupes.set( c.cle, { ...c, scenes: [ s ] } );
			continue;
		}
		connu.scenes.push( s );
		if ( c.numero !== null && c.titre && ! connu.titre ) {
			Object.assign( connu, { titre: c.titre, valeur: c.valeur } );
		}
	}
	return [ ...groupes.values() ].sort( comparerChapitres );
}
