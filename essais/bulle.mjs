/* Le rôle des boutons : souris, clavier, lecteur d’écran. DOSSIER et ATELIER comme pour atelier.mjs. */
import assert from 'node:assert/strict';
import { erreurs, fermer, page, photo } from './page.mjs';

const bulle = page.locator( '#bulle' );
const ouverte = () => bulle.waitFor( { state: 'visible' } );
const fermee = () => bulle.waitFor( { state: 'hidden' } );
const ailleurs = () => page.mouse.move( 5, 760 );
const survoler = async ( id ) => {
	const b = await page.locator( id ).boundingBox();
	await page.mouse.move( b.x + b.width / 2, b.y + b.height / 2 );
	return b;
};

// Chaque renvoi mène à une phrase, et chaque phrase tient en 110 signes.
await page.waitForSelector( '#choix-ouvrir' );
assert.deepEqual( await page.evaluate( () => [ ...document.querySelectorAll( '[aria-describedby^="explique-"]' ) ].map( ( b ) => b.getAttribute( 'aria-describedby' ) ).filter( ( id ) => ! document.getElementById( id ) ) ), [] );
assert.deepEqual( await page.evaluate( () => [ ...document.querySelectorAll( '#explications p' ) ].map( ( p ) => p.textContent ).filter( ( t ) => t.length > 110 ) ), [] );
assert.equal( await bulle.isVisible(), false, 'rien ne s’affiche tout seul' );

// À la souris : la bulle attend, reste quand on va dessus, part quand on s’éloigne.
const b = await survoler( '#quitter' );
assert.equal( await bulle.isVisible(), false );
await ouverte();
assert.match( await bulle.textContent(), /^Arrête Ébauchoir/ );
await photo( 'bulle-accueil' );
const cadre = await bulle.boundingBox();
assert.ok( cadre.y >= b.y + b.height || cadre.y + cadre.height <= b.y, 'la bulle ne couvre pas le bouton' );
await page.mouse.move( cadre.x + 10, cadre.y + 10, { steps: 4 } );
await page.waitForTimeout( 500 );
assert.ok( await bulle.isVisible(), 'la souris peut aller sur la bulle' );
await ailleurs();
await fermee();

// Une touche la ferme, sans bouger la souris.
await survoler( '#points' );
await ouverte();
await page.keyboard.press( 'Escape' );
await fermee();
await ailleurs();

// Un clic aussi, et elle ne revient pas tant que la souris reste là.
await survoler( '#points' );
await ouverte();
await page.mouse.down();
await page.mouse.up();
await fermee();
await page.waitForTimeout( 700 );
assert.equal( await bulle.isVisible(), false );
await page.click( '#points' );
await ailleurs();

// Au clavier.
await page.focus( '#ouvrir' );
await page.waitForTimeout( 700 );
assert.equal( await bulle.isVisible(), false, 'un bouton où l’outil place le curseur reste muet' );
await page.keyboard.press( 'Tab' );
await ouverte();
assert.match( await bulle.textContent(), /points sur la page/ );
await page.keyboard.press( 'Shift+Tab' );
await page.waitForFunction( () => /coffre Obsidian/.test( document.querySelector( '#bulle' ).textContent ) );

// Pendant l’écriture.
await page.click( '#choix-ouvrir' );
await page.waitForSelector( '#atelier:not([hidden])' );
await page.locator( '#plan-liste button' ).first().click();
for ( const id of [ '#voir-mur', '#exporter', '#couper', '#enregistrer', '#placer' ] ) {
	await survoler( id );
	await ouverte();
	const r = await bulle.boundingBox();
	assert.ok( r.x >= 0 && r.x + r.width <= 1366 && r.y >= 0 && r.y + r.height <= 768, `${ id } : la bulle tient dans l’écran` );
	await photo( `bulle-${ id.slice( 1 ) }` );
	await ailleurs();
	await fermee();
}
assert.match( await page.locator( '#placer' ).evaluate( ( e ) => document.getElementById( e.getAttribute( 'aria-describedby' ) ).textContent ), /^Sort cette scène/ );

// Un bouton créé avec la note lue, qui change de rôle.
await page.click( '#voir-documentation' );
await page.fill( '#doc-mots', 'coton' );
await page.keyboard.press( 'Enter' );
await page.locator( '#doc-vue .notes button' ).first().click();
for ( const [ nom, phrase ] of [ [ /^Rattacher à cette/, /^Crée un lien/ ], [ /^Détacher de cette/, /^Retire le lien/ ], [ /^Rattacher à cette/, /^Crée un lien/ ] ] ) {
	const lien = page.locator( '#doc-vue' ).getByRole( 'button', { name: nom } );
	if ( await lien.count() || nom.source.startsWith( '^D' ) ) {
		await lien.waitFor();
		assert.match( await lien.evaluate( ( e ) => document.getElementById( e.getAttribute( 'aria-describedby' ) ).textContent ), phrase );
		await lien.click();
		await page.waitForFunction( ( avant ) => ! [ ...document.querySelectorAll( '#doc-vue button' ) ].some( ( e ) => e.textContent.startsWith( avant ) ), nom.source.slice( 1, 9 ) );
	}
}

// Sur le tableau blanc, un bouton grisé s’explique aussi.
await page.click( '#voir-mur' );
await page.waitForSelector( '#mur-creer:visible, .carte:visible' );
if ( await page.locator( '#mur-relier' ).isVisible() ) {
	assert.ok( await page.locator( '#mur-relier' ).isDisabled() );
	await survoler( '#mur-relier' );
	await ouverte();
	assert.match( await bulle.textContent(), /^Trace un lien/ );
	await photo( 'bulle-relier' );
}
assert.deepEqual( erreurs, [] );
await fermer();
console.log( 'Le rôle des boutons passe.' );
