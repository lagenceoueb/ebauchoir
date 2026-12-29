/* Les cinq tons de la page : contrastes du RGAA, clavier et choix retenu. DOSSIER et ATELIER comme pour atelier.mjs. */
import assert from 'node:assert/strict';
import { erreurs, fermer, page, photo } from './page.mjs';

const texte = '#choix-ouvrir';
const TONS = [ 'clair', 'moins-clair', 'gris-clair', 'gris', 'sombre' ];
const TEINTES = [ 1, 2, 3, 4, 5, 6 ].map( ( n ) => `var(--teinte-${ n })` );
const v = ( nom ) => `var(--${ nom })`;
// [ dessus, dessous, rapport demandé ] : 4,5 pour le texte, 3 pour les bords, les traits et le contour du focus.
const PAIRES = [
	...[ 'fond', 'page', 'doux', 'surligne' ].map( ( f ) => [ v( 'encre' ), v( f ), 4.5 ] ),
	...[ 'fond', 'page', 'doux' ].flatMap( ( f ) => [ [ v( 'discret' ), v( f ), 4.5 ], [ v( 'accent' ), v( f ), 4.5 ] ] ),
	...[ 'fond', 'page' ].flatMap( ( f ) => [ [ v( 'erreur' ), v( f ), 4.5 ], [ v( 'trait' ), v( f ), 3 ] ] ),
	[ v( 'sur-accent' ), v( 'accent' ), 4.5 ],
	// Les pastilles d’état, sur une scène ouverte ou survolée.
	...[ 'fond', 'doux' ].flatMap( ( f ) => [ 'trait', 'en-cours', 'relu' ].map( ( n ) => [ v( n ), v( f ), 3 ] ) ),
	...TEINTES.flatMap( ( t ) => [ [ t, v( 'fond' ), 3 ], [ v( 'encre' ), `color-mix(in srgb, ${ t } 9%, var(--page))`, 4.5 ], [ v( 'accent' ), `color-mix(in srgb, ${ t } 9%, var(--page))`, 4.5 ] ] ),
];
const mesurer = () => page.evaluate( ( paires ) => {
	const c = new OffscreenCanvas( 1, 1 ).getContext( '2d', { willReadFrequently: true } );
	const sonde = document.body.appendChild( document.createElement( 'i' ) );
	const clarte = ( couleur ) => {
		sonde.style.color = couleur;
		c.fillStyle = getComputedStyle( sonde ).color;
		c.fillRect( 0, 0, 1, 1 );
		const [ r, g, b ] = [ ...c.getImageData( 0, 0, 1, 1 ).data ].map( ( n ) => n / 255 <= .04045 ? n / 255 / 12.92 : ( ( n / 255 + .055 ) / 1.055 ) ** 2.4 );
		return .2126 * r + .7152 * g + .0722 * b;
	};
	const mesures = paires.map( ( [ dessus, dessous, voulu ] ) => {
		const [ haut, bas ] = [ clarte( dessus ), clarte( dessous ) ].sort( ( a, b ) => b - a );
		return { dessus, dessous, voulu, rapport: ( haut + .05 ) / ( bas + .05 ) };
	} );
	const fond = clarte( 'var(--fond)' );
	sonde.remove();
	return { mesures, fond };
}, PAIRES );
const ton = ( lieu ) => page.evaluate( ( l ) => document.querySelector( `[name="tons-${ l }"]:checked` ).value, lieu );
const theme = () => page.evaluate( () => document.documentElement.dataset.theme );

await page.waitForSelector( texte );
await page.focus( '[name="tons-accueil"]:checked' );
const defauts = [];
let avant = Infinity;
for ( const attendu of TONS ) {
	assert.equal( await theme(), attendu );
	const { mesures, fond } = await mesurer();
	assert.ok( fond < avant, `${ attendu } est plus sombre que le ton d’avant` );
	avant = fond;
	defauts.push( ...mesures.filter( ( m ) => m.rapport < m.voulu ).map( ( m ) => `${ attendu } : ${ m.dessus } sur ${ m.dessous }, ${ m.rapport.toFixed( 2 ) } pour ${ m.voulu }` ) );
	if ( attendu !== 'sombre' ) {
		await page.keyboard.press( 'ArrowRight' );
	}
}
assert.deepEqual( defauts, [] );
await photo( 'ton-accueil-sombre' );

// Le choix de l’ancien bouton « Affichage sombre » portait déjà ce nom.
await page.reload();
await page.waitForSelector( texte );
assert.equal( await theme(), 'sombre', 'le choix est gardé' );

// Pendant l’écriture, et les deux rangées restent d’accord.
await page.click( texte );
await page.waitForSelector( '#atelier:not([hidden])' );
await page.locator( '#plan-liste button' ).first().click();
for ( const t of TONS ) {
	await page.getByRole( 'radio', { name: { clair: 'Clair', 'moins-clair': 'Moins clair', 'gris-clair': 'Gris clair', gris: 'Gris', sombre: 'Sombre' }[ t ], exact: true } ).check();
	assert.equal( await theme(), t );
	assert.equal( await ton( 'accueil' ), t );
	await photo( `ton-${ t }` );
}
await page.evaluate( () => localStorage.setItem( 'theme', 'abc' ) );
await page.reload();
assert.equal( await theme(), 'clair', 'une valeur abîmée est ignorée' );
assert.deepEqual( erreurs, [] );
await fermer();
console.log( 'La luminosité passe.' );
