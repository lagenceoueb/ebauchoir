/* Un roman : chapitres, personnages, lieux, mur par étages, tapuscrit. DOSSIER et ATELIER comme pour atelier.mjs. */
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { copie, erreurs, fermer, lire, lister, page, photo, sauve } from './page.mjs';

const T = `${ process.env.ATELIER }/Outil d'écriture/Les marées`;
const propre = async ( nom, cle ) => ( await lire( `${ T }/${ nom }.md` ) ).toString().match( new RegExp( `^${ cle }:[ ]?(.*(?:\\n  - .*)*)$`, 'm' ) )?.[ 1 ].trim();
const mur = async () => {
	const nom = readdirSync( join( copie, T ) ).find( ( n ) => n.endsWith( '.canvas' ) );
	return nom ? JSON.parse( ( await lire( `${ T }/${ nom }` ) ).toString() ) : { nodes: [], edges: [] };
};
const attendre = async ( test, quoi ) => {
	for ( let i = 0; i < 60; i++ ) {
		if ( await test() ) {
			return;
		}
		await page.waitForTimeout( 100 );
	}
	assert.fail( quoi );
};
const plan = () => page.$$eval( '#plan-liste > li', ( l ) => l.map( ( li ) => [ li.querySelector( 'summary span' ).textContent, ...[ ...li.querySelectorAll( 'li button > span:first-child' ) ].map( ( b ) => b.textContent ) ].join( ' | ' ) ) );
const planEst = async ( attendu ) => {
	let vu;
	await attendre( async () => {
		vu = await plan();
		return JSON.stringify( vu ) === JSON.stringify( attendu );
	}, '' ).catch( () => assert.deepEqual( vu, attendu ) );
};
const scene = async ( nom, chapitre ) => {
	await page.click( '#nouvelle-scene' );
	await page.fill( '#ds-nom', nom );
	if ( chapitre ) {
		await page.selectOption( '#ds-chapitre', { label: chapitre } );
	}
	await page.keyboard.press( 'Enter' );
	await page.waitForFunction( ( n ) => document.querySelector( '#scene-titre' ).textContent === n, nom );
	await page.fill( '#texte', `Texte de ${ nom }.` );
	await page.click( '#enregistrer' );
	await sauve();
};
const ouvrir = ( nom ) => page.click( `#plan-liste li li button:has-text("${ nom }")` );
const fiche = async ( bouton, nom ) => {
	await page.click( bouton );
	await page.fill( '#df-nom', nom );
	await page.keyboard.press( 'Enter' );
	await page.waitForFunction( ( n ) => document.querySelector( '#scene-titre' ).textContent === n, nom );
};

await page.click( '#nouveau-texte' );
await page.fill( '#dt-nom', 'Les marées' );
await page.check( '#dt-roman' );
await page.click( '#dialogue-texte [type=submit]' );
await page.waitForSelector( '#formulaire:not([hidden])' );
assert.match( ( await lire( `${ T }/Fiche du texte.md` ) ).toString(), /forme: roman/ );

// Trois chapitres. Chaque chapitre reprend ses numéros à 1.
await scene( 'Le port' );
await scene( 'La digue' );
await scene( 'Le bac', 'Nouveau chapitre' );
await scene( 'La vase', 'Chapitre 2' );
await scene( 'Le large', 'Nouveau chapitre' );
await planEst( [ 'Chapitre 1 | 1. Le port | 2. La digue', 'Chapitre 2 | 1. Le bac | 2. La vase', 'Chapitre 3 | 1. Le large' ] );
assert.equal( await propre( 'Scènes/La vase', 'chapitre' ), '2' );
assert.match( await page.textContent( '#comptes' ), /Chapitre.: 18 signes\. Roman.: / );

// Au bord d’un chapitre, la scène passe chez le voisin.
await ouvrir( 'Le bac' );
await page.click( '#monter' );
await planEst( [ 'Chapitre 1 | 1. Le port | 2. La digue | 3. Le bac', 'Chapitre 2 | 1. La vase', 'Chapitre 3 | 1. Le large' ] );
await page.click( '#descendre' );
await planEst( [ 'Chapitre 1 | 1. Le port | 2. La digue', 'Chapitre 2 | 1. Le bac | 2. La vase', 'Chapitre 3 | 1. Le large' ] );
await page.selectOption( '#chapitre', { label: 'Chapitre 3' } );
await planEst( [ 'Chapitre 1 | 1. Le port | 2. La digue', 'Chapitre 2 | 1. La vase', 'Chapitre 3 | 1. Le large | 2. Le bac' ] );
await attendre( async () => ( await mur() ).nodes.filter( ( n ) => n.text?.startsWith( '## Chapitre' ) ).length === 3, 'trois étages' );
const y = async ( nom ) => ( await mur() ).nodes.find( ( n ) => n.file?.endsWith( `/${ nom }.md` ) )?.y;
await attendre( async () => await y( 'Le bac' ) === await y( 'Le large' ), 'la scène a changé d’étage' );

// Un titre, puis une autre place : les scènes suivent, les cartes restent.
const modifier = async ( nom ) => page.click( `#plan-liste li:has(summary:has-text("${ nom }")) .discret` );
await modifier( 'Chapitre 3' );
await page.fill( '#dc2-nom', 'La haute mer' );
await page.selectOption( '#dc2-place', { label: 'En premier' } );
await photo( 'roman-chapitre' );
const avant = await y( 'Le large' );
await page.click( '#dialogue-chapitre [type=submit]' );
await planEst( [ '1. La haute mer | 1. Le large | 2. Le bac', 'Chapitre 2 | 1. Le port | 2. La digue', 'Chapitre 3 | 1. La vase' ] );
assert.equal( await propre( 'Scènes/Le bac', 'chapitre' ), '"1. La haute mer"' );
await attendre( async () => ( await mur() ).nodes.some( ( n ) => n.text === '## 1. La haute mer' ), 'le mur suit le titre' );
assert.equal( await y( 'Le large' ), avant );
assert.equal( ( await mur() ).nodes.filter( ( n ) => n.text?.startsWith( '## ' ) ).length, 3 );
await modifier( 'Chapitre 3' );
await page.uncheck( '#dc2-numero' );
await page.click( '#dialogue-chapitre [type=submit]' );
assert.match( await page.textContent( '#dc2-erreur' ), /a besoin d’un titre/ );
await page.fill( '#dc2-nom', 'Prologue' );
await page.click( '#dialogue-chapitre [type=submit]' );
await planEst( [ 'Prologue | 1. La vase', '1. La haute mer | 1. Le large | 2. Le bac', 'Chapitre 2 | 1. Le port | 2. La digue' ] );

// Personnages et lieux.
await fiche( '#nouveau-personnage', 'Anne' );
await page.getByLabel( 'Rôle', { exact: true } ).fill( 'passeuse' );
await page.getByLabel( 'Ce qu’il veut', { exact: true } ).fill( 'Partir' );
await page.click( '#enregistrer' );
await sauve();
await attendre( async () => await propre( 'Personnages/Anne', 'role' ) === '"passeuse"', 'rôle' );
assert.match( ( await lire( `${ T }/Personnages/Anne.md` ) ).toString(), /Ce qu’il veut\s*:\s+Partir/ );
await photo( 'roman-personnage' );
await fiche( '#nouveau-lieu', 'Le chenal' );
await ouvrir( 'Le bac' );
await page.click( '.presents button:has-text("Ajouter")' );
await page.waitForSelector( '.presents li button:has-text("Anne")' );
assert.equal( await propre( 'Scènes/Le bac', 'personnages' ), '- "[[Anne]]"' );
await page.getByLabel( 'Lieu', { exact: true } ).selectOption( 'Le chenal' );
await page.getByLabel( 'Fil 3', { exact: true } ).fill( 'La lettre' );
await page.keyboard.press( 'Tab' );
await attendre( async () => await propre( 'Scènes/Le bac', 'fil_3' ) === '"La lettre"' && await propre( 'Scènes/Le bac', 'lieu' ) === '"[[Le chenal]]"', 'lieu et fil 3' );
await attendre( async () => {
	const { nodes } = await mur();
	return nodes.some( ( n ) => n.text?.startsWith( '**Fil 3**' ) && n.color === '6' ) && nodes.some( ( n ) => n.file?.endsWith( 'Personnages/Anne.md' ) );
}, 'fil 3 et personnage sur le mur' );
const { nodes } = await mur();
nodes.forEach( ( a, i ) => nodes.slice( i + 1 ).forEach( ( b ) => assert.ok( a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y, `${ a.file ?? a.text } sur ${ b.file ?? b.text }` ) ) );
const etages = [ '## Prologue', '## 1. La haute mer', '## Chapitre 2' ].map( ( t ) => nodes.find( ( n ) => n.text === t ).id );
const suites = ( await mur() ).edges.filter( ( l ) => etages.includes( l.fromNode ) && etages.includes( l.toNode ) ).map( ( l ) => [ l.fromNode, l.toNode ] );
assert.deepEqual( suites.sort(), [ [ etages[ 0 ], etages[ 1 ] ], [ etages[ 1 ], etages[ 2 ] ] ].sort(), 'les étages se suivent dans l’ordre de lecture' );
await photo( 'roman-scene' );
await page.click( '.presents li button:has-text("Retirer")' );
await attendre( async () => await propre( 'Scènes/Le bac', 'personnages' ) === '[]', 'personnage retiré' );
await page.click( '#voir-mur' );
await page.click( '#mur-tout' );
await photo( 'roman-mur' );
await page.dblclick( '.carte:has-text("Anne")' );
await page.waitForSelector( '#formulaire:not([hidden])' );
assert.equal( await page.textContent( '#scene-titre' ), 'Anne' );

// Le tapuscrit entier, puis un seul chapitre.
const sortir = async () => {
	await page.click( '#dialogue-export [type=submit]' );
	await page.waitForFunction( () => document.querySelector( '#de-resultat' ).textContent );
	const nom = ( await page.textContent( '#de-resultat' ) ).replace( /^.*: /, '' ).replace( /^.*\u00A0: /, '' );
	return [ nom, ( await lire( `${ T }/Sorties/${ nom }` ) ).toString( 'utf8' ) ];
};
await page.click( '#exporter' );
await photo( 'roman-export' );
let [ , doc ] = await sortir();
assert.equal( doc.match( /<w:pageBreakBefore\/>/g ).length, 3 );
assert.ok( doc.indexOf( 'Prologue' ) < doc.indexOf( 'Chapitre 1' ) && doc.indexOf( 'Chapitre 1' ) < doc.indexOf( 'La haute mer' ) && doc.indexOf( 'La haute mer' ) < doc.indexOf( 'Texte de Le large' ) );
await page.waitForTimeout( 100 );
await page.selectOption( '#de-chapitre', { label: '1. La haute mer' } );
let nom;
[ nom, doc ] = await sortir();
assert.match( nom, /^Les marées, 1\. La haute mer, / );
assert.ok( doc.includes( 'Texte de Le bac' ) && ! doc.includes( 'Texte de Le port' ) );
await page.click( '#dialogue-export .annuler' );

// Rouvert, le roman est le même.
assert.equal( ( await lister( `${ T }/Scènes` ) ).length, 5 );
await page.reload();
await page.click( '#choix-liste button:has-text("Les marées")' );
await planEst( [ 'Prologue | 1. La vase', '1. La haute mer | 1. Le large | 2. Le bac', 'Chapitre 2 | 1. Le port | 2. La digue' ] );
assert.deepEqual( erreurs, [] );
await fermer();
console.log( 'Le roman passe.' );
