/* Essai des fiches à remplir. DOSSIER : un coffre. ATELIER : l’atelier dans ce coffre. */
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { copie, ecrire, erreurs, fermer, fichiers, lire, lister, page, photo, sauve } from './page.mjs';

const A = process.env.ATELIER;
const O = `${ A }/Outil d'écriture`;
const texteDe = async ( c ) => ( await lire( c ) ).toString();
const annonce = ( t ) => page.waitForFunction( ( x ) => document.querySelector( '#annonce' ).textContent.includes( x ), t );
const accueil = async () => {
	await page.click( '#changer-texte' );
	await page.click( '#dx-accueil' );
	await page.waitForSelector( '#choix-liste button' );
};
const ouvrirTexte = ( nom ) => page.click( `#choix-liste button:text-is("${ nom }")` );

// Un texte neuf s’ouvre sur sa trame, le curseur dans la première question.
await page.click( '#nouveau-texte' );
await page.fill( '#dt-nom', 'Neuf' );
await page.keyboard.press( 'Enter' );
await page.waitForSelector( '#formulaire textarea' );
const F = `${ O }/Neuf/Fiche du texte.md`;
const vierge = await texteDe( F );
assert.equal( await page.evaluate( () => document.activeElement.labels[ 0 ].textContent.slice( 0, 12 ) ), 'Qu’est-ce qu' );
assert.match( await page.textContent( '#notes-liste' ), /Fiche du texte12 à remplir.*Continuité4 à remplir/ );
assert.equal( await page.isVisible( '#texte' ), false );
await photo( 'fiche-neuve' );
await page.keyboard.type( 'Il part.' );
await page.getByLabel( 'Voix', { exact: true } ).fill( 'la mienne' );
await page.locator( '#formulaire .points input' ).first().check();
await sauve();
assert.equal( await texteDe( F ), vierge.replace( 'et la fin ?\n\nÀ décider', 'et la fin ?\n\nIl part.' ).replace( '**Voix** : à décider', '**Voix** : la mienne' ).replace( '- [ ] Structure', '- [x] Structure' ) );
assert.match( await page.textContent( '#notes-liste' ), /Fiche du texte10 à remplir/ );
await page.selectOption( '#etape', 'Plan' );
await annonce( 'Plan' );
assert.match( await texteDe( F ), /^etape: Plan$/m );

// La continuité : un tableau, une ligne de plus.
await page.click( '#notes-liste li:nth-child(2) button' );
await page.waitForSelector( '#formulaire table' );
await page.getByLabel( 'Quand, ligne 1' ).fill( '1790' );
await page.locator( '#formulaire button', { hasText: 'Ajouter une ligne' } ).first().click();
await page.keyboard.type( '1914' );
await sauve();
assert.match( await texteDe( `${ O }/Neuf/Continuité.md` ), /\| 1790 \|  \|  \|  \|\n\| 1914 \|  \|  \|  \|\n\n## Lieux/ );
await photo( 'continuite' );

// Conflit avec Obsidian sur la fiche.
await page.click( '#notes-liste li:nth-child(1) button' );
await page.getByLabel( 'Voix', { exact: true } ).fill( 'autre' );
await ecrire( F, `${ await texteDe( F ) }\nAilleurs.` );
await page.keyboard.press( 'Control+s' );
await page.waitForSelector( '#dialogue-conflit[open]' );
await page.click( '#dc-dossier' );
await page.waitForSelector( '#dialogue-conflit', { state: 'hidden' } );
assert.equal( await page.getByLabel( 'Voix', { exact: true } ).inputValue(), 'la mienne' );
assert.ok( ( await lister( `${ O }/Neuf/Versions` ) ).some( ( n ) => n.startsWith( 'Fiche du texte' ) && n.includes( 'fenêtre' ) ) );

// Un texte créé avant, sans scène, s’ouvre aussi sur sa fiche.
await accueil();
await ouvrirTexte( 'Neuf' );
await page.waitForSelector( '#formulaire textarea' );
assert.equal( await page.getByLabel( 'Voix', { exact: true } ).inputValue(), 'la mienne' );

// Une scène neuve : ses fils et ses points à trancher se remplissent à droite.
await page.click( '#nouvelle-scene' );
await page.fill( '#ds-nom', 'Le quai' );
await page.keyboard.press( 'Enter' );
await page.waitForSelector( '#texte' );
await page.getByLabel( 'Fil 1' ).fill( 'Le "père" : absent' );
await page.keyboard.press( 'Tab' );
await annonce( 'Fil 1' );
await page.getByLabel( 'À trancher' ).fill( 'Quelle année ?' );
await page.keyboard.press( 'Control+s' );
await annonce( 'À trancher' );
const scene = await texteDe( `${ O }/Neuf/Scènes/Le quai.md` );
assert.match( scene, /^fil_1: "Le \\"père\\" : absent"$/m );
assert.match( scene, /^a_trancher: "Quelle année \?"$/m );
await page.click( '#texte' );
await page.keyboard.type( 'Il pleut.' );
await sauve();
await photo( 'scene-reperes' );
await page.click( '#remplir-fiche' ).catch( async () => {
	await page.click( '#fiche summary' );
	await page.click( '#remplir-fiche' );
} );
await page.waitForSelector( '#formulaire textarea' );

// « Le moulin » : ouvrir ses fiches ne change rien.
await accueil();
await ouvrirTexte( 'Le moulin' );
await page.waitForSelector( '#notes-liste button' );
for ( const i of [ 1, 2 ] ) {
	await page.click( `#notes-liste li:nth-child(${ i }) button` );
	await page.waitForSelector( '#formulaire textarea' );
	await photo( `fut-${ i }` );
}
await page.keyboard.press( 'Control+s' );

// Sans fiche, puis avec une fiche sans rubrique : la trame s’ajoute sur demande, le reste est gardé.
for ( const [ nom, fiche ] of [ [ 'Nu', '' ], [ 'Pauvre', '---\ntype: texte\ntitre: Pauvre\n---\nMes notes.\n' ] ] ) {
	mkdirSync( join( copie, O, nom, 'Scènes' ), { recursive: true } );
	if ( fiche ) {
		writeFileSync( join( copie, O, nom, 'Fiche du texte.md' ), fiche );
	}
	await accueil();
	await ouvrirTexte( nom );
	await page.click( fiche ? '#trame' : '#creer-fiche' );
	await page.waitForSelector( fiche ? '#trame' : '#creer-fiche', { state: 'hidden' } );
	assert.ok( await page.locator( '#formulaire textarea' ).count() > 10 );
	const f = await texteDe( `${ O }/${ nom }/Fiche du texte.md` );
	assert.ok( ( fiche ? /^titre: Pauvre\n---\n+Mes notes\.\n\n/m : /^titre: "Nu"$/m ).test( f ) && f.includes( '## La fin et l’effet' ), f );
}

// Dans un dossier sans les modèles de l’atelier, un article reçoit la trame intégrée.
await accueil();
await page.click( '#ouvrir' );
await page.waitForSelector( '#dialogue-lieu[open]' );
await page.selectOption( '#dl-coffre', { label: 'Autre coffre' } );
await page.waitForFunction( () => [ ...document.querySelectorAll( '#dl-dossier option' ) ].some( ( o ) => o.textContent === 'Notes' ) );
await page.selectOption( '#dl-dossier', 'Notes' );
await page.click( '#dl-valider' );
await page.waitForFunction( () => ! document.querySelector( '#dialogue-lieu' ).open );
await page.click( '#nouveau-texte' );
await page.fill( '#dt-nom', 'Un article' );
await page.check( '#dt-article' );
await page.click( '#dialogue-texte [type=submit]' );
await page.waitForSelector( '#formulaire table' );
await page.getByLabel( 'La thèse', { exact: true } ).fill( 'Le web pèse trop.' );
await sauve();
await photo( 'fiche-article' );
assert.match( await texteDe( '../Autre coffre/Notes/Outil d\'écriture/Un article/Fiche du texte.md' ), /version\. %%|Le web pèse trop\.\n\n## Le plan/ );

await page.setViewportSize( { width: 400, height: 800 } );
assert.equal( await page.evaluate( () => document.documentElement.scrollWidth <= innerWidth ), true );
await photo( 'fiche-etroite' );
for ( const [ c, t ] of fichiers ) {
	assert.equal( await texteDe( c ), t, c );
}
assert.deepEqual( erreurs, [] );
console.log( 'Les fiches passent.' );
await fermer();
