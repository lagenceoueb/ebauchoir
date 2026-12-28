/* Surligner et garder des passages : récit, article de fond, article, résultat de recherche. Sans DOSSIER, sur l’exemple du dépôt. */
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { copie, erreurs, fermer, ouvrir, page, photo } from './page.mjs';

const vue = '#doc-vue';
const texteDe = ( c ) => readFileSync( join( copie, c ), 'utf8' );
const attendre = ( t, zone = vue ) => page.waitForFunction( ( [ z, x ] ) => document.querySelector( z ).textContent.includes( x ), [ zone, t ] );
const annonce = ( t ) => attendre( t, '#annonce' );
const resultat = ( t ) => page.locator( `${ vue } .notes button`, { has: page.locator( `.nom:text-is("${ t }")` ) } );
const bouton = ( t ) => page.locator( `${ vue } button`, { hasText: t } ).first();
const surlignes = () => page.$$eval( '.lecture mark', ( l ) => l.map( ( m ) => m.textContent ) );
/* Sélectionne du début d’un texte à la fin d’un autre, comme à la souris. */
const selectionner = ( debut, fin = debut, zone = '.lecture' ) => page.evaluate( ( [ a, b, z ] ) => {
	const marche = document.createTreeWalker( document.querySelector( z ), NodeFilter.SHOW_TEXT );
	const choix = document.createRange();
	while ( marche.nextNode() ) {
		const { data } = marche.currentNode;
		if ( data.includes( a ) ) {
			choix.setStart( marche.currentNode, data.indexOf( a ) );
		}
		if ( data.includes( b ) ) {
			choix.setEnd( marche.currentNode, data.indexOf( b ) + b.length );
			break;
		}
	}
	getSelection().removeAllRanges();
	getSelection().addRange( choix );
}, [ debut, fin, zone ] );
const garder = async ( remarque = '' ) => {
	await page.waitForSelector( '#doc-passage:not([hidden])' );
	await page.fill( '#doc-remarque', remarque );
	await page.evaluate( () => {
		document.querySelector( '#annonce' ).textContent = '';
	} );
	await page.click( '#doc-passage-garder' );
	// L’annonce vient après le nouvel affichage de la note.
	await page.waitForFunction( () => /assage/.test( document.querySelector( '#annonce' ).textContent ) );
	assert.equal( await page.isVisible( '#doc-passage' ), false );
};
const chercher = async ( mots, titre ) => {
	await page.fill( '#doc-mots', mots );
	await page.keyboard.press( 'Enter' );
	await attendre( 'trouvée' );
	await resultat( titre ).click();
	await page.waitForSelector( '.lecture' );
};

mkdirSync( join( copie, 'Recherches' ) );
const HERON = 'Recherches/Le héron cendré.md';
const note = `---\netat: Sourcé\nlien: "https://exemple.fr/heron_(oiseau)"\n---\n# Plumage\n\nOn coupe les **branches** tous les neuf ans : c’est l’usage. Prix : 5 * 3 [sic] <b>.\n\n> Une haie se couche avant la sève.\n\n${ 'Une ligne pour remplir la page.\n\n'.repeat( 40 ) }# Fin\n\nLe héron attend.\n`;
writeFileSync( join( copie, HERON ), note );

await ouvrir();
await page.waitForSelector( '#plan button' );
await page.locator( '#plan button', { hasText: 'La mèche' } ).first().click();
await page.waitForSelector( '#texte' );
await page.click( '#voir-documentation' );
await attendre( 'Pour tout le texte' );
assert.equal( await page.isVisible( '#doc-passage' ), false );
await chercher( 'neuf ans', 'Le héron cendré' );

// À la souris, sur tout un paragraphe : le passage n’a aucune marque de Markdown.
const cadre = await page.locator( '.lecture p', { hasText: 'On coupe' } ).boundingBox();
await page.mouse.move( cadre.x + 1, cadre.y + 8 );
await page.mouse.down();
await page.mouse.move( cadre.x + 200, cadre.y + 12, { steps: 4 } );
await page.mouse.move( cadre.x + cadre.width - 2, cadre.y + cadre.height - 6, { steps: 4 } );
await page.mouse.up();
await page.waitForSelector( '#doc-passage:not([hidden])' );
await page.waitForFunction( () => /^« On coupe les branches tous les neuf ans.* »$/.test( document.querySelector( '#doc-passage-texte' ).textContent ) );
await page.locator( '#documentation h2' ).click();
await page.waitForSelector( '#doc-passage', { state: 'hidden' } );

// Une phrase qui traverse du gras, avec une remarque.
await selectionner( 'On coupe', 'neuf ans' );
await photo( 'passage-choisi' );
await garder( '> Pour la scène 2 ?\n# à voir' );
await annonce( 'Passage gardé dans « Passages, Le héron cendré »' );
assert.equal( ( await surlignes() ).join( '' ), 'On coupe les branches tous les neuf ans' );
const P = 'La lampe/Dossier/Passages, Le héron cendré.md';
assert.equal( texteDe( P ), '---\ntype: passages\ndocument: "[[Recherches/Le héron cendré|Le héron cendré]]"\n---\n\n> On coupe les branches tous les neuf ans\n\n\\> Pour la scène 2 ?\n\\# à voir\n' );

// Un passage sur plusieurs paragraphes, avec des signes de Markdown.
await selectionner( 'Prix', 'la sève.' );
await garder();
await annonce( 'Passage gardé' );
assert.ok( texteDe( P ).endsWith( '\n\n> Prix : 5 \\* 3 \\[sic\\] \\<b>.\n> Une haie se couche avant la sève.\n' ), texteDe( P ) );
// Plus bas dans la page : la lecture ne saute pas.
await page.locator( '.lecture p', { hasText: 'Le héron attend' } ).scrollIntoViewIfNeeded();
await selectionner( 'Le héron attend' );
await page.waitForSelector( '#doc-passage:not([hidden])' );
await garder();
await annonce( 'Passage gardé' );
assert.ok( await page.evaluate( () => document.querySelector( '#documentation' ).scrollTop ) > 300 );
// Le même passage n’entre pas deux fois.
await selectionner( 'Le héron attend' );
await garder();
await annonce( 'déjà gardé' );
assert.equal( texteDe( P ).match( /Le héron attend/g ).length, 1 );
assert.equal( texteDe( HERON ), note );

// La liste, sous le titre : corriger la remarque, mettre dans le texte, retirer.
await page.locator( '.gardes summary' ).click();
assert.equal( await page.inputValue( '.passages li:nth-child(1) textarea' ), '> Pour la scène 2 ?\n# à voir' );
await page.fill( '.passages li:nth-child(2) textarea', 'Belle image.' );
await page.locator( '.passages li:nth-child(1) textarea' ).focus();
await annonce( 'Remarque enregistrée' );
assert.match( texteDe( P ), /avant la sève\.\n\nBelle image\.\n\n> Le héron attend/ );
await photo( 'passages-liste' );
await page.evaluate( () => document.querySelector( '#texte' ).setSelectionRange( 0, 0 ) );
await page.locator( '.passages li:nth-child(1) button', { hasText: 'Mettre dans le texte' } ).click();
assert.ok( ( await page.inputValue( '#texte' ) ).startsWith( '«\u00A0On coupe les branches tous les neuf ans\u00A0» %%[[Recherches/Le héron cendré|Le héron cendré]]%%' ) );
await page.keyboard.press( 'Control+z' );
assert.doesNotMatch( await page.inputValue( '#texte' ), /branches/ );
await page.locator( '.passages li:nth-child(3) button', { hasText: 'Retirer' } ).click();
await annonce( 'Passage retiré' );
assert.doesNotMatch( texteDe( P ), /attend/ );
assert.ok( readdirSync( join( copie, 'La lampe/Versions' ) ).some( ( n ) => n.startsWith( 'Dossier, Passages' ) && n.includes( 'avant un retrait' ) ) );

// Le document change ailleurs : le passage reste, la page le dit.
writeFileSync( join( copie, HERON ), note.replace( 'coupe les', 'coupe des' ) );
await bouton( 'Retour' ).click();
await attendre( 'trouvée' );
await resultat( 'Le héron cendré' ).click();
await attendre( 'n’est plus dans le document' );
assert.equal( ( await surlignes() ).length, 2 );
writeFileSync( join( copie, HERON ), note );

// La note des passages s’ouvre aussi pour elle-même, et mène au document.
await page.fill( '#doc-mots', 'belle image' );
await page.keyboard.press( 'Enter' );
await attendre( 'trouvée' );
await resultat( 'Passages, Le héron cendré' ).click();
await attendre( 'Une haie se couche' );
await selectionner( 'Une haie', 'sève.', '.passages' );
assert.equal( await page.isVisible( '#doc-passage' ), false );
await page.locator( '.passages button', { hasText: 'Poser sur le tableau blanc' } ).last().click();
await page.waitForSelector( '#mur:not([hidden])' );
if ( await page.isVisible( '#mur-creer' ) ) {
	await page.click( '#mur-creer' );
	await page.keyboard.press( 'Enter' );
}
await annonce( 'Passage posé' );
await page.click( '#mur-fermer' );
await page.waitForSelector( '#mur', { state: 'hidden' } );
const tableau = () => JSON.parse( texteDe( `La lampe/${ readdirSync( join( copie, 'La lampe' ) ).find( ( n ) => n.endsWith( '.canvas' ) ) }` ) );
assert.ok( tableau().nodes.some( ( n ) => n.text?.includes( 'Une haie se couche avant la sève. »\n\nBelle image.\n\n*Le héron cendré*' ) ), JSON.stringify( tableau() ) );
assert.ok( tableau().nodes.some( ( n ) => n.file?.endsWith( 'Passages, Le héron cendré.md' ) ) );
await bouton( 'Lire le document' ).click();
await page.waitForSelector( '.lecture mark' );

// Un résumé trouvé hors du coffre devient une note, avec son passage.
const resume = `La haie retient l’eau. ${ 'mot '.repeat( 80 ) }`;
await page.route( '**/api/recherche/**', ( r ) => r.fulfill( { json: { documents: [ { titre: 'Haies et eau', auteur: 'A. B', date: '1990', nature: '', lien: 'https://exemple.fr/h', resume } ], total: 1 } } ) );
await page.click( '#doc-ailleurs summary' );
for ( const s of [ 'gallica', 'persee', 'wikipedia' ] ) {
	await page.uncheck( `#doc-site-${ s }` );
}
await page.click( '#doc-ailleurs-chercher' );
await page.waitForSelector( '.resume' );
await selectionner( 'La haie retient l’eau.', 'La haie retient l’eau.', '.resume' );
await garder( 'À relire.' );
await annonce( 'Passage gardé' );
assert.equal( await page.locator( '.trouves input' ).isDisabled(), true );
await selectionner( 'retient l’eau. mot', '…', '.resume' );
await garder();
await annonce( 'Passage gardé' );
assert.deepEqual( readdirSync( join( copie, 'La lampe/Dossier' ) ).filter( ( n ) => n.includes( 'Haies' ) ).sort(), [ 'Haies et eau.md', 'Passages, Haies et eau.md' ] );
assert.doesNotMatch( texteDe( 'La lampe/Dossier/Passages, Haies et eau.md' ), /…/ );
await photo( 'passage-resultat' );

// Article de fond : la source se cite en note, et la note des passages n’est pas une source.
const creer = async ( nom, format ) => {
	await page.click( '#changer-texte' );
	await page.click( '#dx-creer' );
	await page.fill( '#dt-nom', nom );
	await page.check( `#dt-${ format }` );
	await page.click( '#dialogue-texte [type=submit]' );
	await attendre( nom, '#titre-texte' );
};
const trouver = async ( nom ) => readdirSync( copie, { recursive: true } ).map( ( f ) => f.replaceAll( '\\', '/' ) ).find( ( f ) => f.endsWith( `/${ nom }` ) || f === nom );
await creer( 'La haie', 'fond' );
if ( ! await page.isVisible( '#reperes' ) ) {
	await page.click( '#voir-reperes' );
}
await page.click( '#nouvelle-source' );
await page.fill( '#do-nom', 'Traité des haies' );
await page.fill( '#do-lien', 'https://exemple.fr/t' );
await page.fill( '#do-extrait', 'Une haie se taille en février.' );
await page.click( '#dialogue-source [type=submit]' );
await page.locator( '#reperes-scene summary', { hasText: 'Traité' } ).click();
await page.locator( '#reperes-scene button', { hasText: 'Lire et surligner' } ).click();
await attendre( 'se taille' );
await selectionner( 'Une haie se taille en février.' );
await garder();
await annonce( 'Passage gardé' );
await page.locator( '.gardes' ).waitFor();
if ( ! await page.isVisible( '.passages' ) ) {
	await page.locator( '.gardes summary' ).click();
}
await photo( 'passages-article' );
await page.locator( '.passages button', { hasText: 'Citer' } ).click();
await annonce( 'Passage ajouté' );
assert.match( await page.inputValue( '#texte' ), /«\u00A0Une haie se taille en février\.\u00A0»\^\[\[\[Traité des haies\]\]\]/ );
const TF = ( await trouver( 'La haie/Article.md' ) ).replace( '/Article.md', '' );
assert.ok( existsSync( join( copie, TF, 'Sources/Passages, Traité des haies.md' ) ) );
await page.click( '#voir-reperes' );
assert.equal( await page.locator( '#reperes-scene summary', { hasText: 'Passages' } ).count(), 0 );

// Article simple : un document du coffre avec une adresse se cite par un lien.
await creer( 'Le billet', 'article' );
if ( ! await page.isVisible( '#documentation' ) ) {
	await page.click( '#voir-documentation' );
}
await chercher( 'neuf ans', 'Le héron cendré' );
await selectionner( 'Le héron attend.' );
await garder();
await annonce( 'Passage gardé' );
if ( ! await page.isVisible( '.passages' ) ) {
	await page.locator( '.gardes summary' ).click();
}
await page.locator( '.passages button', { hasText: 'Citer' } ).click();
await annonce( 'Passage ajouté' );
assert.ok( ( await page.inputValue( '#texte' ) ).includes( '«\u00A0Le héron attend.\u00A0» ([Le héron cendré](https://exemple.fr/heron_%28oiseau%29))' ) );
await page.setViewportSize( { width: 400, height: 800 } );
await selectionner( 'Le héron attend.' );
await page.waitForSelector( '#doc-passage:not([hidden])' );
assert.equal( await page.evaluate( () => document.documentElement.scrollWidth <= innerWidth ), true );
await photo( 'passages-etroit' );

assert.equal( texteDe( HERON ), note );
assert.deepEqual( erreurs, [] );
console.log( 'Les passages passent.' );
await fermer();
