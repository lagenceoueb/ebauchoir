/* Essai de l’atelier et du lanceur. DOSSIER : un coffre. ATELIER : le nom du dossier de l’atelier dans ce coffre. */
import assert from 'node:assert/strict';
import { request } from 'node:http';
import { existsSync, readFileSync, readdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { adresse, arreter, copie, erreurs, fermer, fichiers, finLanceur, lancer, lire, lister, navigateur, page, photo, relancerSansRien, sauve } from './page.mjs';

const A = process.env.ATELIER;
const O = `${ A }/Outil d'écriture`;

// L’atelier s’affiche sans rien choisir. Rien n’est créé tant que Jm n’écrit pas.
await page.waitForSelector( '#choix-liste button' );
assert.match( await page.textContent( '#choix-liste' ), /Le moulin/ );
assert.ok( ! existsSync( join( copie, O ) ) );
await photo( 'atelier' );

// Une nouvelle : son dossier vient du modèle de l’atelier.
await page.click( '#nouveau-texte' );
await page.keyboard.press( 'Enter' );
await page.waitForFunction( () => document.querySelector( '#dt-erreur' ).textContent );
await page.fill( '#dt-nom', 'L’île : "essai"' );
await photo( 'nouveau-texte' );
await page.keyboard.press( 'Enter' );
await page.waitForSelector( '#nouvelle-scene' );
const T = `${ O }/L’île essai`;
const fiche = ( await lire( `${ T }/Fiche du texte.md` ) ).toString();
assert.match( fiche, /^titre: "L’île : \\"essai\\""$/m );
assert.ok( ! fiche.includes( '{{' ) );
assert.ok( ( await lire( `${ T }/Sommaire.md` ) ).toString().includes( `${ T }/Modèles/Scène.md` ) );
assert.match( ( await lire( `${ T }/Modèles/Séance.md` ) ).toString(), /\{\{date\}\}/ );
await page.click( '#nouvelle-scene' );
await page.fill( '#ds-nom', 'Le quai' );
await page.keyboard.press( 'Enter' );
await page.waitForFunction( () => document.querySelector( '#scene-titre' ).textContent === 'Le quai' );
await page.keyboard.type( 'Il pleut.' );
await sauve();
assert.match( ( await lire( `${ T }/Scènes/Le quai.md` ) ).toString(), /Il pleut\.$/ );

// Le mur connaît le chemin du texte dans le coffre.
await page.click( '#voir-mur' );
await page.waitForSelector( '.carte' );
const mur = ( await lister( T ) ).find( ( n ) => n.endsWith( '.canvas' ) );
assert.ok( JSON.parse( await lire( `${ T }/${ mur }` ) ).nodes.some( ( n ) => n.file === `${ T }/Scènes/Le quai.md` ) );
await page.click( '#voir-mur' );

// Le lanceur s’arrête pendant l’écriture : le texte reste, et part au redémarrage.
await arreter();
await page.locator( '#texte' ).press( 'Control+End' );
await page.keyboard.type( ' Encore.' );
await page.keyboard.press( 'Control+s' );
await page.waitForFunction( () => document.querySelector( '#alerte' ).textContent.includes( 'lanceur' ) );
await photo( 'lanceur-arrete' );
await lancer();
await page.keyboard.press( 'Control+s' );
await sauve();
assert.match( ( await lire( `${ T }/Scènes/Le quai.md` ) ).toString(), /Il pleut\. Encore\.$/ );

// Même titre refusé, texte rangé dans son groupe.
await page.click( '#changer-texte' );
await page.click( '#dx-accueil' );
await page.waitForSelector( '#choix-liste h3' );
assert.equal( ( await page.textContent( '#choix-liste h3' ) ).replaceAll( '\u00a0', ' ' ), 'Dans « Outil d\'écriture »' );
await page.click( '#nouveau-texte' );
await page.fill( '#dt-nom', 'l’île essai' );
await page.keyboard.press( 'Enter' );
await page.waitForFunction( () => document.querySelector( '#dt-erreur' ).textContent.includes( 'déjà' ) );
await page.keyboard.press( 'Escape' );

// « Le moulin » s’ouvre là où il est.
await page.click( '#choix-liste button:text-is("Le moulin")' );
await page.waitForSelector( '#plan-liste button' );

// Rien d’autre n’a changé dans le coffre.
for ( const [ c, t ] of fichiers ) {
	assert.equal( ( await lire( c ) ).toString(), t, c );
}

// Le lanceur refuse ce qui sort du dossier et ce qui ne vient pas de sa page.
const { atelier } = await ( await fetch( `${ adresse }api/etat`, { headers: { 'X-Relais': '1' } } ) ).json();
const demander = ( chemin, plus = {}, methode = 'GET', corps ) => new Promise( ( resoudre ) => {
	const q = request( adresse, { path: chemin, method: methode, headers: { 'X-Relais': '1', 'X-Dossier': atelier.id, ...plus } }, ( r ) => {
		r.resume();
		resoudre( r.statusCode );
	} );
	q.end( corps );
} );
const f = ( c ) => `/api/fichier?chemin=${ encodeURIComponent( c ) }`;
writeFileSync( join( copie, 'secret.md' ), 'secret' );
symlinkSync( copie, join( copie, A, 'raccourci' ) );
assert.equal( await demander( f( 'WIKI.md' ) ), 200 );
for ( const c of [ '../secret.md', 'Le moulin/../../secret.md', '..\\secret.md', '/etc/passwd', 'C:/x', 'raccourci/secret.md', 'WIKI.md.', 'a//b', 'con', 'WIKI.md:flux' ] ) {
	assert.equal( await demander( f( c ) ), 403, c );
	assert.equal( await demander( f( c ), {}, 'PUT', 'x' ), 403, c );
}
assert.equal( await demander( '/api/fichier?chemin=%2e%2e%2fsecret.md' ), 403 );
assert.equal( await demander( f( 'WIKI.md' ), { 'X-Relais': '' } ), 403 );
assert.equal( await demander( f( 'WIKI.md' ), { Origin: 'http://localhost:1' } ), 403 );
assert.notEqual( await demander( '/', { Host: 'exemple.test' } ), 200 );
assert.equal( await demander( f( 'WIKI.md' ), { 'X-Dossier': 'inconnu' } ), 409 );
assert.equal( await demander( f( 'WIKI.md' ), {}, 'DELETE' ), 404 );
assert.equal( readFileSync( join( copie, 'secret.md' ), 'utf8' ), 'secret' );

// Un autre site, dans le même navigateur, ne lit et n’écrit rien.
const intrus = await navigateur.newPage();
await intrus.route( 'http://autre.test/', ( r ) => r.fulfill( { contentType: 'text/html', body: 'autre' } ) );
await intrus.goto( 'http://autre.test/' );
const passe = await intrus.evaluate( async ( [ base, id ] ) => {
	const essais = [ [ 'api/etat', {} ], [ 'api/etat', { headers: { 'X-Relais': '1' } } ], [ 'api/fichier?chemin=intrus.md', { method: 'PUT', body: 'x', headers: { 'X-Relais': '1', 'X-Dossier': id } } ], [ 'api/fichier?chemin=intrus.md', { method: 'POST', body: 'x', mode: 'no-cors' } ] ];
	const lus = [];
	for ( const [ c, o ] of essais ) {
		lus.push( await fetch( base + c, o ).then( ( r ) => r.text() ).catch( () => '' ) );
	}
	return lus.join( '' );
}, [ adresse, atelier.id ] );
assert.equal( passe, '' );
assert.ok( ! existsSync( join( copie, A, 'intrus.md' ) ) );
assert.ok( ! readdirSync( join( copie, A ), { recursive: true } ).some( ( n ) => n.endsWith( '.tmp' ) ), 'aucun fichier d’attente oublié' );

// Fichier vide, gros fichier, noms accentués.
assert.equal( await demander( f( 'vide.md' ), {}, 'PUT', '' ), 200 );
assert.equal( readFileSync( join( copie, A, 'vide.md' ) ).length, 0 );
const gros = Buffer.alloc( 20e6, 'é' );
assert.equal( await demander( f( 'été & 100 % #1.md' ), {}, 'PUT', gros ), 200 );
assert.ok( readFileSync( join( copie, A, 'été & 100 % #1.md' ) ).equals( gros ) );

// Choisir un dossier dans la page : remonter, entrer, ouvrir, au clavier aussi.
await page.click( '#changer-texte' );
await page.click( '#dx-accueil' );
await page.click( '#ouvrir' );
await page.waitForSelector( '#dialogue-lieu[open]' );
await page.check( '#dl-autre' );
await page.click( '#dl-valider' );
await page.waitForSelector( '#dialogue-dossier[open]' );
assert.equal( await page.textContent( '#dd-lieu' ), join( copie, A ) );
assert.ok( ! ( await page.textContent( '#dd-liste' ) ).includes( 'raccourci' ) );
await page.click( '#dd-liste button:text-is("Remonter d’un dossier")' );
await page.waitForFunction( ( c ) => document.querySelector( '#dd-lieu' ).textContent === c, copie );
assert.ok( ! ( await page.textContent( '#dd-liste' ) ).includes( '.obsidian' ) );
await page.locator( '#dd-liste button', { hasText: A } ).press( 'Enter' );
await page.waitForFunction( ( c ) => document.querySelector( '#dd-lieu' ).textContent === c, join( copie, A ) );
await photo( 'dossier' );
await page.setViewportSize( { width: 400, height: 800 } );
assert.equal( await page.evaluate( () => document.documentElement.scrollWidth <= innerWidth ), true );
await photo( 'dossier-etroit' );
await page.locator( '#dd-liste button', { hasText: 'Le moulin' } ).click();
await page.waitForFunction( () => document.querySelector( '#dd-ouvrir' ).textContent.includes( 'Le moulin' ) );
await page.click( '#dd-ouvrir' );
await page.waitForSelector( '#plan-liste button' );
await page.click( '#changer-texte' );
await page.click( '#dx-accueil' );
await page.click( '#revenir' );
await page.waitForSelector( '#choix-liste button' );
for ( const c of [ '//serveur/partage', '\\\\serveur\\partage', 'relatif', '/inconnu' ] ) {
	assert.equal( await demander( `/api/parcourir?chemin=${ encodeURIComponent( c ) }` ), 404, c );
	assert.equal( await demander( `/api/choisir?chemin=${ encodeURIComponent( c ) }`, {}, 'POST' ), 404, c );
}
assert.equal( await demander( '/api/choisir?chemin=%2f', {}, 'POST' ), 404 );
assert.equal( await demander( '/api/parcourir?chemin=', { 'X-Relais': '' } ), 403 );

assert.equal( await page.evaluate( () => document.documentElement.scrollWidth <= innerWidth ), true );
await photo( 'atelier-etroit' );
// Un second lancement retrouve le premier. « Quitter » arrête le lanceur.
assert.match( relancerSansRien(), /déjà lancé/ );
assert.equal( await page.textContent( '#accueil .version' ), 'Version essai' );
assert.ok( ( await page.textContent( '#lieu-ouvert' ) ).endsWith( A ) );
await page.route( '**/api/etat', ( r ) => r.fulfill( { json: { version: 'neuve' } } ) );
await page.evaluate( () => window.dispatchEvent( new Event( 'focus' ) ) );
await page.waitForFunction( () => document.querySelector( '#accueil-erreur' ).textContent.includes( 'La version neuve' ) );
await photo( 'version' );
await page.unroute( '**/api/etat' );
await page.click( '#quitter' );
await page.waitForSelector( 'h1:text-is("Ébauchoir est arrêté")' );
assert.equal( await finLanceur(), 0 );
assert.deepEqual( erreurs, [] );
console.log( 'L’atelier passe.' );
await fermer();
