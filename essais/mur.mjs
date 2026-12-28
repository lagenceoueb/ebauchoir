/* Essai du mur : node essais/mur.mjs. DOSSIER peut désigner un texte qui a déjà un mur. */
import assert from 'node:assert/strict';
import { ecrire, erreurs, fermer, fichiers, lire, lister, ouvrir, page, photo } from './page.mjs';

await ouvrir();
await page.waitForSelector( '#texte' );
await page.click( '#voir-mur' );
await page.waitForSelector( '#mur-vide:not([hidden]), .carte' );
const existant = fichiers.find( ( f ) => f[ 0 ].endsWith( '.canvas' ) );
const T = fichiers.find( ( f ) => f[ 0 ].includes( 'Scènes/' ) )[ 0 ].replace( /Scènes\/.*/, '' );
if ( ! existant ) {
	await page.click( '#mur-creer' );
	await page.fill( '#dm-chemin', '/ATELIER/La lampe/' );
	await page.keyboard.press( 'Enter' );
	await page.waitForSelector( '.carte' );
}
const nom = T + ( await lister( T.slice( 0, -1 ) ) ).find( ( n ) => n.endsWith( '.canvas' ) );
const mur = async () => JSON.parse( ( await lire( nom ) ).toString() );
const attendre = async ( test, quoi ) => {
	for ( let i = 0; i < 40; i++ ) {
		if ( test( await mur() ) ) {
			return;
		}
		await page.waitForTimeout( 100 );
	}
	assert.fail( quoi );
};
const debut = await mur();
await page.waitForTimeout( 200 );
await photo( existant ? 'mur-fut' : 'mur-exemple' );
if ( existant ) {
	assert.equal( ( await lire( nom ) ).toString(), existant[ 1 ], 'ouvrir le mur ne change rien au fichier' );
} else {
	assert.ok( debut.nodes.some( ( n ) => n.file === 'ATELIER/La lampe/Scènes/01 La cave.md' ) );
}
assert.equal( await page.locator( '.carte, .groupe' ).count(), debut.nodes.length );
assert.equal( await page.locator( '.lien' ).count(), debut.edges.length );
assert.ok( await page.isHidden( '#mur-absentes' ), 'toutes les scènes sont sur le mur' );

// Glisser une carte à la souris : seule sa position change.
const fiche = debut.nodes.find( ( n ) => n.type === 'file' );
const cible = page.locator( `.carte[data-id="${ fiche.id }"]` );
const r = await cible.boundingBox();
await page.mouse.move( r.x + r.width / 2, r.y + r.height / 2 );
await page.mouse.down();
await page.mouse.move( r.x + r.width / 2 + 30, r.y + r.height / 2 + 20, { steps: 4 } );
await page.mouse.up();
await attendre( ( m ) => m.nodes.find( ( n ) => n.id === fiche.id ).x > fiche.x, 'la carte a bougé' );
const apres = await mur();
const bougee = apres.nodes.find( ( n ) => n.id === fiche.id );
assert.deepEqual( { ...apres, nodes: apres.nodes.map( ( n ) => n === bougee ? fiche : n ) }, debut );
assert.ok( ( await lister( `${ T }Versions` ) ).some( ( n ) => n.includes( '.canvas' ) && n.endsWith( '.txt' ) ), 'copie d’avant la séance' );

// Annuler.
await page.click( '#mur-annuler' );
await attendre( ( m ) => m.nodes.find( ( n ) => n.id === fiche.id ).x === fiche.x, 'annulé' );

// Clavier : déplacer, agrandir.
await cible.focus();
await page.keyboard.press( 'ArrowRight' );
await page.keyboard.press( 'Shift+ArrowDown' );
await attendre( ( m ) => {
	const n = m.nodes.find( ( x ) => x.id === fiche.id );
	return n.x === fiche.x + 20 && n.height === fiche.height + 20;
}, 'clavier' );

// Ajouter une carte, la relier au clavier, nommer le lien.
await page.click( '#mur-carte' );
await page.fill( '#dk-texte', '**Neuve**\n\n<img src=x onerror=alert(1)> [source](https://example.org)' );
await page.selectOption( '#dk-couleur', '6' );
await page.click( '#dk-valider' );
await attendre( ( m ) => m.nodes.length === debut.nodes.length + 1, 'carte ajoutée' );
const neuve = ( await mur() ).nodes.at( -1 );
assert.equal( neuve.color, '6' );
assert.equal( await page.locator( `[data-id="${ neuve.id }"] img` ).count(), 0, 'le HTML reste du texte' );
await page.waitForFunction( ( id ) => document.activeElement.dataset.id === id, neuve.id );
await page.click( '#mur-relier' );
await cible.focus();
await page.keyboard.press( 'Enter' );
await attendre( ( m ) => m.edges.length === debut.edges.length + 1, 'lien ajouté' );
const lien = ( await mur() ).edges.at( -1 );
assert.deepEqual( [ lien.fromNode, lien.toNode ], [ neuve.id, fiche.id ] );
await page.click( '#mur-ouvrir' );
await page.fill( '#dk-texte', 'mène à' );
await page.click( '#dk-valider' );
await attendre( ( m ) => m.edges.at( -1 ).label === 'mène à', 'étiquette' );

// Une image.
await page.setInputFiles( '#mur-fichier', { name: 'plage.png', mimeType: 'image/png', buffer: Buffer.from( 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64' ) } );
await page.waitForFunction( () => document.querySelector( '.carte img' )?.naturalWidth === 1 );
assert.deepEqual( await lister( `${ T }Images` ), [ 'plage.png' ] );
await attendre( ( m ) => m.nodes.at( -1 ).file?.endsWith( `${ fiche.file.split( 'Scènes/' )[ 0 ] }Images/plage.png` ), 'image notée' );
await page.keyboard.press( 'Delete' );
await attendre( ( m ) => m.nodes.length === debut.nodes.length + 1, 'image retirée du mur' );

// Retirer une scène du mur, puis la remettre par « absentes ».
await cible.focus();
await page.keyboard.press( 'Delete' );
await page.waitForSelector( '#mur-absentes:not([hidden])' );
await page.click( '#mur-absentes' );
await page.waitForSelector( '#mur-absentes', { state: 'hidden' } );
assert.ok( ( await lire( `${ T }Scènes/${ fiche.file.split( '/' ).at( -1 ) }` ) ).length, 'la scène existe toujours' );
await attendre( ( m ) => m.nodes.at( -1 ).file === fiche.file, 'même chemin qu’avant' );

// Conflit avec Obsidian : les deux versions restent.
await ecrire( nom, JSON.stringify( debut ) );
await page.keyboard.press( 'ArrowRight' );
await page.waitForSelector( '#dialogue-conflit[open]' );
await page.click( '#dc-dossier' );
await page.waitForSelector( '#dialogue-conflit', { state: 'hidden' } );
assert.deepEqual( await mur(), debut );
assert.ok( ( await lister( `${ T }Versions` ) ).some( ( n ) => n.includes( 'version de la fenêtre' ) ) );

// Zoom, puis ouvrir une scène d’un double-clic.
await page.click( '#mur-plus' );
await page.mouse.move( 700, 450 );
await page.keyboard.down( 'Control' );
await page.mouse.wheel( 0, 200 );
await page.keyboard.up( 'Control' );
await page.click( '#mur-tout' );
await cible.dblclick();
await page.waitForSelector( '#page-scene' );
assert.ok( fiche.file.includes( await page.textContent( '#scene-titre' ) ) );
assert.deepEqual( erreurs, [] );
console.log( 'Le mur passe.' );
await fermer();
