/* Page claire et plein écran. DOSSIER et ATELIER comme pour atelier.mjs. */
import assert from 'node:assert/strict';
import { erreurs, fermer, page, photo } from './page.mjs';

const fond = () => page.evaluate( () => getComputedStyle( document.documentElement ).backgroundColor );
const plein = ( oui ) => page.waitForFunction( ( o ) => Boolean( document.fullscreenElement ) === o && document.querySelector( '#plein-ecran' ).getAttribute( 'aria-pressed' ) === String( o ), oui );
const texte = '#choix-liste button';

// Claire, même quand le système est en sombre.
await page.emulateMedia( { colorScheme: 'dark' } );
await page.evaluate( () => localStorage.setItem( 'plein-ecran', 'oui' ) );
await page.reload();
await page.waitForSelector( texte );
assert.equal( await fond(), 'rgb(244, 238, 225)' );
await page.check( '[name="tons-accueil"][value="sombre"]' );
assert.equal( await fond(), 'rgb(26, 26, 26)' );
await page.reload();
await page.waitForSelector( texte );
assert.equal( await fond(), 'rgb(26, 26, 26)', 'le choix est gardé' );
await photo( 'ecran-sombre' );
await page.check( '[name="tons-accueil"][value="clair"]' );
assert.equal( await fond(), 'rgb(244, 238, 225)' );

// Les points du carnet se retirent, et le choix est gardé.
const points = () => page.evaluate( () => getComputedStyle( document.querySelector( '#texte' ) ).backgroundImage );
assert.match( await points(), /radial-gradient/ );
await page.click( '#points' );
await page.reload();
await page.waitForSelector( texte );
assert.equal( await points(), 'none' );
await page.click( '#points' );

// Plein écran à l’ouverture, les fenêtres de dialogue restent visibles.
await page.click( texte );
await plein( true );
await page.click( '#nouvelle-scene' );
assert.ok( await page.isVisible( '#ds-nom' ) );
await page.click( '#dialogue-scene .annuler' );
await page.fill( '#texte', 'La mer était basse. '.repeat( 60 ) );
await photo( 'ecran-plein' );
await page.evaluate( () => document.exitFullscreen() );
await plein( false );
await page.click( '#changer-texte' );
await page.click( '#dx-accueil' );
await page.click( texte );
await plein( true );
// Quitté par le bouton : l’outil s’en souvient.
await page.click( '#plein-ecran' );
await plein( false );
await page.click( '#changer-texte' );
await page.click( '#dx-accueil' );
await page.click( texte );
await page.waitForSelector( '#atelier:not([hidden])' );
await page.waitForTimeout( 500 );
await plein( false );
await page.click( '#plein-ecran' );
await plein( true );
await page.click( '#changer-texte' );
await page.click( '#dx-accueil' );
await page.click( '#quitter' );
await page.waitForFunction( () => ! document.fullscreenElement && /arrêté/.test( document.querySelector( 'h1' ).textContent ) );
assert.deepEqual( erreurs, [] );
await fermer();
console.log( 'L’écran passe.' );
