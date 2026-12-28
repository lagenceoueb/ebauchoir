/* Essai de l’écriture et de l’export : node essais/fenetre.mjs */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { ecrire, erreurs, fermer, fichiers, lire, lister, ouvrir, page, photo, sauve } from './page.mjs';

const T = 'La lampe';

await photo( 'accueil' );
assert.ok( await page.isVisible( '#guide' ), 'le mode d’emploi est à l’accueil' );
await ouvrir();
await page.waitForSelector( '#texte' );
await page.waitForSelector( '#reperes-scene .champ' );
assert.equal( await page.textContent( '#scene-titre' ), 'La mèche', 'la scène en cours s’ouvre' );
await page.click( '#plan-liste li:first-child button' );
await page.waitForSelector( '.fait' );
await photo( 'ecriture' );

// Écrire : enregistrement automatique, en-tête intact, copie d’avant la séance.
const s1 = `${ T }/Scènes/01 La cave.md`;
const origine = fichiers.find( ( f ) => f[ 0 ] === s1 )[ 1 ];
await page.locator( '#texte' ).press( 'Control+End' );
await page.keyboard.type( 'Une phrase de plus.' );
await sauve();
assert.equal( ( await lire( s1 ) ).toString(), origine + 'Une phrase de plus.' );
assert.equal( ( await lister( `${ T }/Versions` ) ).length, 1 );
assert.equal( ( await lire( `${ T }/Versions/${ ( await lister( `${ T }/Versions` ) )[ 0 ] }` ) ).toString(), origine );

// Conflit : le fichier change ailleurs pendant que l’on écrit.
for ( const [ bouton, attendu, ecarte ] of [ [ '#dc-fenetre', 'fenêtre A', 'AILLEURS' ], [ '#dc-dossier', 'AILLEURS', 'fenêtre B' ] ] ) {
	const mot = bouton === '#dc-fenetre' ? 'fenêtre A' : 'fenêtre B';
	await page.locator( '#texte' ).press( 'Control+End' );
	await page.keyboard.type( ` ${ mot }` );
	await ecrire( s1, origine + 'AILLEURS' );
	await page.keyboard.press( 'Control+s' );
	await page.waitForSelector( '#dialogue-conflit[open]' );
	await page.keyboard.press( 'Escape' );
	await page.click( bouton );
	await page.waitForSelector( '#dialogue-conflit', { state: 'hidden' } );
	assert.ok( ( await lire( s1 ) ).toString().includes( attendu ), bouton );
	assert.ok( ( await page.inputValue( '#texte' ) ).includes( attendu ) );
	const copies = await Promise.all( ( await lister( `${ T }/Versions` ) ).map( async ( n ) => ( await lire( `${ T }/Versions/${ n }` ) ).toString() ) );
	assert.ok( copies.some( ( c ) => c.includes( ecarte ) ), `la version écartée est gardée (${ bouton })` );
}

// Relecture au retour dans la fenêtre.
await ecrire( s1, origine + 'Depuis Obsidian.' );
await page.evaluate( () => window.dispatchEvent( new Event( 'focus' ) ) );
await page.waitForFunction( () => document.querySelector( '#texte' ).value.includes( 'Depuis Obsidian.' ) );

// Chute, puis annulation.
await page.evaluate( () => {
	const t = document.querySelector( '#texte' );
	const i = t.value.indexOf( 'Depuis Obsidian.' );
	t.focus();
	t.setSelectionRange( i, i + 16 );
} );
await page.click( '#couper' );
await page.waitForFunction( () => ! document.querySelector( '#texte' ).value.includes( 'Depuis Obsidian.' ) );
assert.match( ( await lire( `${ T }/Chutes/Chutes, 01 La cave.md` ) ).toString(), /Depuis Obsidian\./ );
await page.locator( '#texte' ).press( 'Control+z' );
assert.ok( ( await page.inputValue( '#texte' ) ).includes( 'Depuis Obsidian.' ), 'Ctrl + Z rend le passage' );
await page.locator( '#texte' ).press( 'Control+Shift+z' );
await sauve();

// Ordre, état, nouvelle scène.
await page.click( '#descendre' );
await page.waitForFunction( () => document.querySelector( '#plan-liste li:nth-child(2)' ).textContent.includes( 'La cave' ) );
assert.match( ( await lire( s1 ) ).toString(), /^ordre: 2$/m );
assert.match( ( await lire( `${ T }/Scènes/02 La mèche.md` ) ).toString(), /^ordre: 1$/m );
await page.click( '#monter' );
await page.waitForFunction( () => document.querySelector( '#plan-liste li:first-child' ).textContent.includes( 'La cave' ) );
await page.selectOption( '#etat', 'En cours' );
await page.waitForFunction( () => document.querySelector( '#plan-liste li:first-child' ).textContent.includes( 'En cours' ) );
await page.click( '#placer' );
await page.waitForSelector( '#sans-place-liste button' );
await page.click( '#placer' );
await page.waitForSelector( '#sans-place', { state: 'hidden' } );
await page.click( '#monter' );
await page.waitForFunction( () => document.querySelector( '#plan-liste li:nth-child(2)' ).textContent.includes( 'La cave' ) );
await page.click( '#monter' );
await page.waitForFunction( () => document.querySelector( '#plan-liste li:first-child' ).textContent.includes( 'La cave' ) );
await page.click( '#nouvelle-scene' );
await page.keyboard.press( 'Enter' );
await page.waitForFunction( () => document.querySelector( '#ds-erreur' ).textContent );
await page.fill( '#ds-nom', 'Quoi : encore ?' );
await page.keyboard.press( 'Enter' );
await page.waitForFunction( () => document.querySelector( '#scene-titre' ).textContent.startsWith( 'Quoi' ) );
await page.keyboard.type( 'Texte neuf.' );
await page.keyboard.press( 'Control+s' );
await sauve();
const neuve = ( await lire( `${ T }/Scènes/Quoi encore.md` ) ).toString();
assert.match( neuve, /^texte: "La lampe"$/m );
assert.match( neuve, /^ordre: 4$/m );
assert.ok( ! neuve.includes( 'ranger_dans' ) && neuve.endsWith( '---\nTexte neuf.' ) || neuve.endsWith( '\n\nTexte neuf.' ), neuve );

// Mode d’emploi pendant l’écriture, puis retour à l’accueil.
await page.click( '#voir-guide' );
assert.ok( await page.isVisible( '#dialogue-guide #guide' ) );
await photo( 'guide' );
await page.keyboard.press( 'Escape' );
await page.click( '#changer-texte' );
await page.click( '#dx-accueil' );
assert.ok( await page.isVisible( '#accueil #guide' ) );
await ouvrir();
await page.waitForSelector( '#texte' );

// Export, puis version anonyme.
await page.click( '#exporter' );
await page.fill( '#de-nom', 'Nom d’essai' );
await photo( 'export' );
await page.click( '#dialogue-export [type=submit]' );
await page.waitForFunction( () => document.querySelector( '#de-resultat' ).textContent );
await page.check( '#de-anonyme' );
await page.click( '#dialogue-export [type=submit]' );
await page.waitForFunction( () => document.querySelector( '#de-resultat' ).textContent.includes( 'anonyme' ) );
for ( const n of await lister( `${ T }/Sorties` ) ) {
	const octets = await lire( `${ T }/Sorties/${ n }` );
	assert.equal( octets.includes( 'Nom d’essai' ), ! n.includes( 'anonyme' ), n );
	if ( process.env.PHOTOS ) {
		writeFileSync( join( process.env.PHOTOS, n.includes( 'anonyme' ) ? 'anonyme.docx' : 'signe.docx' ), octets );
	}
}
await page.keyboard.press( 'Escape' );

// Réouverture par le bouton du dernier dossier.
await page.reload();
await page.waitForSelector( '#rouvrir' );
assert.match( await page.textContent( '#rouvrir' ), /Exemple/ );
await page.setViewportSize( { width: 400, height: 800 } );
assert.equal( await page.evaluate( () => document.documentElement.scrollWidth <= innerWidth ), true );
assert.deepEqual( erreurs, [] );
console.log( 'Tous les essais passent.' );
await fermer();
