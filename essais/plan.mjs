/* États, rang, déplacement à la souris, objectif, personnages et lieux d’une nouvelle. DOSSIER et ATELIER comme pour atelier.mjs. */
import assert from 'node:assert/strict';
import { changerPour, copie, ecrire, erreurs, fermer, lire, lister, page, photo, sauve } from './page.mjs';
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const O = `${ process.env.ATELIER }/Outil d'écriture`;
const T = `${ O }/La lampe`;
const NOMS = [ 'La cave', 'La mèche', 'Le palier', 'Le grenier', 'La voisine' ];
const brut = async ( nom ) => ( await lire( `${ T }/Scènes/${ nom }.md` ) ).toString();
const propre = async ( nom, cle ) => ( await brut( nom ) ).match( new RegExp( `^${ cle }:[ \\t]*(.*(?:\\n {2}- .*)*)$`, 'm' ) )?.[ 1 ].trim();
const attendre = async ( f, quoi ) => {
	for ( let i = 0; i < 60; i++ ) {
		if ( await f() ) {
			return;
		}
		await page.waitForTimeout( 100 );
	}
	assert.fail( quoi );
};
const plan = () => page.$$eval( '#plan-liste button[data-scene] > span:first-child', ( l ) => l.map( ( e ) => e.textContent ) );
const planEst = ( noms ) => attendre( async () => JSON.stringify( await plan() ) === JSON.stringify( noms.map( ( n, i ) => `${ i + 1 }. ${ n }` ) ), `plan : ${ noms.join( ', ' ) }` );
const annonce = ( t ) => page.waitForFunction( ( x ) => document.querySelector( '#annonce' ).textContent.includes( x ), t );
const bouton = ( nom ) => page.locator( `#plan button[data-scene="${ nom }.md"]` );
const glisser = async ( nom, vers, dessous, lacher = true ) => {
	const a = await bouton( nom ).boundingBox();
	const b = await vers.boundingBox();
	await page.mouse.move( a.x + 30, a.y + a.height / 2 );
	await page.mouse.down();
	await page.mouse.move( a.x + 40, a.y + a.height / 2 + 10 );
	await page.mouse.move( b.x + 60, b.y + b.height * ( dessous ? .8 : .2 ), { steps: 4 } );
	if ( lacher ) {
		await page.mouse.up();
	}
};
const nouveau = async ( nom, format ) => {
	await page.click( '#nouveau-texte' );
	await page.fill( '#dt-nom', nom );
	if ( format ) {
		await page.check( format );
	}
	await page.keyboard.press( 'Enter' );
	await page.waitForSelector( '#formulaire textarea' );
};
const scene = async ( nom ) => {
	await page.click( '#nouvelle-scene' );
	await page.fill( '#ds-nom', nom );
	await page.keyboard.press( 'Enter' );
	await page.waitForFunction( ( n ) => document.querySelector( '#scene-titre' ).textContent === n, nom );
};

await nouveau( 'La lampe' );

// L’objectif : un nombre, sinon un refus. Il va dans la fiche du texte.
const objectif = page.getByLabel( 'Objectif, en signes' );
await objectif.fill( 'dix feuillets' );
await page.keyboard.press( 'Tab' );
await page.getByText( 'Il faut un nombre de signes' ).waitFor();
assert.equal( await page.isVisible( '#objectif' ), false );
await objectif.fill( '1 000' );
await page.keyboard.press( 'Tab' );
await annonce( 'Objectif' );
assert.match( ( await lire( `${ T }/Fiche du texte.md` ) ).toString(), /^objectif: 1000$/m );
assert.match( await page.textContent( '#objectif-texte' ), /0 sur 1.000 signes, 0.%/ );
for ( const nom of NOMS ) {
	await scene( nom );
	await page.keyboard.type( 'a'.repeat( 100 ) );
	await sauve();
}
assert.match( await page.textContent( '#objectif-texte' ), /500 sur 1.000 signes, 50.%/ );
assert.equal( await page.getAttribute( '#objectif-barre', 'value' ) ?? await page.evaluate( () => String( document.querySelector( '#objectif-barre' ).value ) ), '50' );
assert.match( await page.textContent( '#jour' ), /\+.500 signes/ );
await photo( 'objectif' );
// Hors du plan, une scène quitte l’objectif, pas le compte du jour.
await page.click( '#placer' );
await planEst( NOMS.slice( 0, 4 ) );
assert.match( await page.textContent( '#objectif-texte' ), /400 sur/ );
assert.match( await page.textContent( '#jour' ), /\+.500 signes/ );
assert.equal( await page.isVisible( '#rang' ), false );

// Glissée dans le plan, elle y prend sa place.
await glisser( 'La voisine', bouton( 'La mèche' ), false );
await planEst( [ 'La cave', 'La voisine', 'La mèche', 'Le palier', 'Le grenier' ] );
assert.equal( await page.inputValue( '#rang' ), '1' );

// États et pastilles.
for ( const [ nom, etat ] of [ [ 'La cave', 'Relu' ], [ 'La voisine', 'Écrit' ], [ 'La mèche', 'En cours' ] ] ) {
	await bouton( nom ).click();
	await page.selectOption( '#etat', etat );
	await annonce( etat );
	assert.equal( await propre( nom, 'etat' ), etat );
}
assert.deepEqual( await page.$$eval( '#plan-liste .etat', ( l ) => l.map( ( e ) => `${ e.textContent } ${ e.className }` ) ), [ 'Relu etat pastille relue', 'Écrit etat pastille pleine', 'En cours etat pastille moitie', 'À écrire etat pastille vide', 'À écrire etat pastille vide' ] );
await photo( 'pastilles' );

// L’export des scènes terminées prend aussi les relues.
await page.click( '#exporter' );
await page.check( '#de-ecrites' );
assert.match( await page.textContent( '#de-bilan' ), /^2 scènes/ );
await page.click( '#dialogue-export .annuler' );

// Le rang se choisit dans la liste.
await bouton( 'Le grenier' ).click();
assert.equal( await page.$eval( '#rang', ( e ) => e.selectedOptions[ 0 ].textContent ), '5 sur 5' );
await page.selectOption( '#rang', '0' );
await planEst( [ 'Le grenier', 'La cave', 'La voisine', 'La mèche', 'Le palier' ] );
assert.equal( await propre( 'Le palier', 'ordre' ), '5' );

// À la souris : vers le bas, vers le haut, puis abandon par Échap et hors du plan. Le geste n’ouvre pas la scène.
await glisser( 'Le grenier', bouton( 'La mèche' ), true, false );
await photo( 'glisser' );
assert.equal( await page.locator( '.arrivee' ).isVisible(), true );
await page.mouse.up();
await planEst( [ 'La cave', 'La voisine', 'La mèche', 'Le grenier', 'Le palier' ] );
await glisser( 'Le palier', bouton( 'La cave' ), false );
const ordre = [ 'Le palier', 'La cave', 'La voisine', 'La mèche', 'Le grenier' ];
await planEst( ordre );
assert.equal( await page.textContent( '#scene-titre' ), 'Le grenier' );
await glisser( 'La cave', bouton( 'Le grenier' ), true, false );
await page.keyboard.press( 'Escape' );
await page.mouse.up();
assert.equal( await page.locator( '.fantome, .arrivee' ).count(), 0 );
await glisser( 'La cave', page.locator( '#texte' ), true );
await page.waitForTimeout( 300 );
await planEst( ordre );

// Une scène changée ailleurs : rien n’est renuméroté à moitié.
const avant = await Promise.all( ordre.map( ( n ) => propre( n, 'ordre' ) ) );
await ecrire( `${ T }/Scènes/La mèche.md`, `${ await brut( 'La mèche' ) } Ailleurs.` );
await page.selectOption( '#rang', '0' );
await page.waitForFunction( () => document.querySelector( '#alerte' ).textContent.includes( 'a changé dans un autre logiciel' ) );
assert.deepEqual( await Promise.all( ordre.map( ( n ) => propre( n, 'ordre' ) ) ), avant );
await page.selectOption( '#rang', '0' );
await planEst( [ 'Le grenier', 'Le palier', 'La cave', 'La voisine', 'La mèche' ] );
assert.match( await brut( 'La mèche' ), /Ailleurs\.$/ );

// Personnages et lieux.
const fiche = async ( id, nom ) => {
	await page.click( id );
	await page.fill( '#df-nom', nom );
	await page.keyboard.press( 'Enter' );
	await page.waitForFunction( ( n ) => document.querySelector( '#scene-titre' ).textContent === n, nom );
};
await fiche( '#nouveau-personnage', 'Anne' );
await photo( 'nouvelle-personnage' );
await fiche( '#nouveau-lieu', 'La maison' );
await bouton( 'La cave' ).click();
await page.click( '.presents button:has-text("Ajouter")' );
await page.waitForSelector( '.presents li button:has-text("Anne")' );
assert.equal( await propre( 'La cave', 'personnages' ), '- "[[Anne]]"' );
await page.getByLabel( 'Lieu', { exact: true } ).selectOption( 'La maison' );
await attendre( async () => await propre( 'La cave', 'lieu' ) === '"[[La maison]]"', 'lieu' );
assert.equal( await page.getByLabel( 'Qui perçoit' ).count(), 0 );
await attendre( async () => {
	const nom = ( await lister( T ) ).find( ( n ) => n.endsWith( '.canvas' ) );
	const nodes = nom ? JSON.parse( await lire( `${ T }/${ nom }` ) ).nodes : [];
	return [ 'Personnages/Anne.md', 'Lieux/La maison.md' ].every( ( f ) => nodes.some( ( n ) => n.file?.endsWith( f ) ) );
}, 'cartes du personnage et du lieu' );
await photo( 'nouvelle-scene' );

// Une nouvelle commencée avant : rien ne s’ajoute sans demande, et le compte du jour suit chaque texte.
const ouvert = ( nom ) => page.waitForFunction( ( n ) => document.querySelector( '#titre-texte' ).textContent === n, nom );
await changerPour( 'Le moulin' );
await ouvert( 'Le moulin' );
assert.equal( await page.isVisible( '#nouveau-personnage' ), true );
assert.equal( await page.isVisible( '#objectif' ), false );
assert.ok( ! existsSync( join( copie, process.env.ATELIER, 'Le moulin', 'Personnages' ) ) );
await changerPour( 'La lampe' );
await ouvert( 'La lampe' );
await page.waitForFunction( () => document.querySelector( '#jour' ).textContent.includes( '510' ) );

// Dans un roman, la scène glisse d’un chapitre à l’autre, même replié.
await page.click( '#changer-texte' );
await page.click( '#dx-accueil' );
await nouveau( 'Le bac', '#dt-roman' );
const R = `${ O }/Le bac/Scènes`;
for ( const nom of [ 'Le port', 'La digue' ] ) {
	await scene( nom );
}
await page.click( '#nouvelle-scene' );
await page.fill( '#ds-nom', 'Le large' );
await page.selectOption( '#ds-chapitre', { label: 'Nouveau chapitre' } );
await page.keyboard.press( 'Enter' );
await page.waitForFunction( () => document.querySelector( '#scene-titre' ).textContent === 'Le large' );
const chapitres = () => page.$$eval( '#plan-liste details', ( l ) => l.map( ( d ) => [ ...d.querySelectorAll( 'button[data-scene] > span:first-child' ) ].map( ( e ) => e.textContent ).join( ' | ' ) ) );
const depart = await chapitres();
assert.equal( depart.at( -1 ), '1. Le large' );
await glisser( 'Le large', bouton( 'La digue' ), false );
await attendre( async () => ( await chapitres() )[ 0 ].endsWith( 'Le large | 3. La digue' ) || ( await chapitres() )[ 0 ] === '1. Le port | 2. Le large | 3. La digue', `le roman reçoit la scène : ${ await chapitres() }` );
assert.equal( readdirSync( join( copie, R ) ).length, 3 );
assert.equal( await page.$eval( '#rang', ( e ) => e.selectedOptions[ 0 ].textContent ), '2 sur 3' );
await photo( 'glisser-roman' );

assert.deepEqual( erreurs, [] );
await fermer();
console.log( 'Le plan, l’objectif et les fiches passent.' );
