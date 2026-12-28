/**
 * L’objectif de signes d’un texte, et les signes écrits dans la journée.
 */

/**
 * Lit la propriété « objectif » de la fiche : « 12000 », « 12 000 » ou « 12 000 signes ».
 *
 * @param {*} valeur Valeur de la propriété.
 * @return {number} Nombre de signes, ou 0 sans objectif lisible.
 */
export function lireObjectif( valeur ) {
	const m = String( [].concat( valeur ?? '' )[ 0 ] ?? '' ).trim().match( /^(\d{1,3}(?:[\s.]?\d{3}){0,2}|\d{1,9})(?:\s*signes?)?$/i );
	return m ? Number( m[ 1 ].replace( /\D/g, '' ) ) : 0;
}

/**
 * Compte les signes écrits depuis le début de la journée. Les départs des jours passés sont oubliés.
 *
 * @param {?Object} garde  Ce que le navigateur a gardé : { jour, textes }, le compte de départ de chaque texte.
 * @param {string}  jour   Jour en cours.
 * @param {string}  texte  Clé du texte.
 * @param {number}  total  Signes du texte, scènes hors du plan comprises.
 * @param {number}  depart Compte de départ, si la journée commence.
 * @return {{garde: Object, neuf: boolean, ecrits: number}} Ce qu’il faut garder, et les signes du jour. Le compte baisse quand on coupe.
 */
export function compterJour( garde, jour, texte, total, depart = total ) {
	const textes = garde?.jour === jour && garde.textes && typeof garde.textes === 'object' ? garde.textes : {};
	const neuf = ! Number.isFinite( textes[ texte ] );
	const suite = neuf ? { ...textes, [ texte ]: depart } : textes;
	return { garde: { jour, textes: suite }, neuf, ecrits: total - suite[ texte ] };
}
