/* Le mur se construit pendant l’écriture : DOSSIER et ATELIER comme pour atelier.mjs. */
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { copie, ecrire, erreurs, fermer, lire, page, photo } from './page.mjs';

const A = process.env.ATELIER;
let T = `${ A }/Outil d'écriture/Le phare`;
const murs = () => readdirSync( join( copie, T ) ).filter( ( n ) => n.endsWith( '.canvas' ) );
const mur = async () => JSON.parse( ( await lire( `${ T }/${ murs()[ 0 ] }` ) ).toString() );
const attendre = async ( test, quoi ) => {
	for ( let i = 0; i < 60; i++ ) {
		if ( murs().length && test( await mur() ) ) {
			return mur();
		}
		await page.waitForTimeout( 100 );
	}
	assert.fail( `${ quoi } : ${ murs().length ? JSON.stringify( await mur(), null, 1 ) : 'pas de mur' }` );
};
const scene = ( m, nom ) => m.nodes.find( ( n ) => n.file?.endsWith( `Scènes/${ nom }.md` ) );
const carte = ( m, debut ) => m.nodes.find( ( n ) => n.text?.startsWith( debut ) );
const lie = ( m, a, b ) => m.edges.some( ( l ) => l.fromNode === a.id && l.toNode === b.id );
const sansChevauchement = ( m ) => m.nodes.forEach( ( a, i ) => m.nodes.slice( i + 1 ).forEach( ( b ) => assert.ok( a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y, `${ a.file ?? a.text } sur ${ b.file ?? b.text }` ) ) );
const creerTexte = async ( nom, format ) => {
	await page.click( '#nouveau-texte' );
	await page.fill( '#dt-nom', nom );
	await page.check( `#dt-${ format }` );
	await page.click( '#dialogue-texte [type=submit]' );
	await page.waitForSelector( '#formulaire:not([hidden])' );
};
const creerScene = async ( nom ) => {
	await page.click( '#nouvelle-scene' );
	await page.fill( '#ds-nom', nom );
	await page.keyboard.press( 'Enter' );
	await page.waitForFunction( ( n ) => document.querySelector( '#scene-titre' ).textContent === n, nom );
};
const repere = async ( nom, valeur ) => {
	await page.getByLabel( nom, { exact: true } ).fill( valeur );
	await page.keyboard.press( 'Tab' );
};

// Le tableau se redessine en changeant de place : on attend qu’il ait fini.
const tableauACote = async () => {
	await page.click( '#voir-mur' );
	await page.click( '#mur-cote' );
	await page.waitForSelector( '#colonnes:not([hidden])' );
	await page.waitForTimeout( 500 );
};

await creerTexte( 'Le phare', 'nouvelle' );
assert.equal( murs().length, 0, 'rien tant que rien n’est écrit' );
await tableauACote();
await page.waitForSelector( '#mur-vide:not([hidden])' );
assert.ok( await page.isVisible( '#formulaire' ), 'le texte reste à l’écran' );
await creerScene( 'La lampe' );
await creerScene( 'L’escalier' );
let m = await attendre( ( x ) => scene( x, 'La lampe' ) && scene( x, 'L’escalier' ) && x.edges.length, 'deux scènes reliées' );
assert.ok( lie( m, scene( m, 'La lampe' ), scene( m, 'L’escalier' ) ) );
assert.equal( scene( m, 'La lampe' ).file, `${ T }/Scènes/La lampe.md` );
await page.waitForFunction( () => document.querySelectorAll( '#mur .carte' ).length === 3 );

// Les repères remplis à droite deviennent des cartes, puis suivent leur texte.
await page.click( '#voir-reperes' );
assert.ok( await page.isHidden( '#mur' ), 'un seul panneau à droite' );
await repere( 'Fil 1', 'La lumière baisse' );
await repere( 'À trancher', 'Qui monte ?' );
m = await attendre( ( x ) => carte( x, '**Fil 1**' ) && carte( x, '**À trancher**' ), 'fil et point à trancher' );
assert.ok( lie( m, carte( m, '**À trancher**' ), scene( m, 'L’escalier' ) ) );
await repere( 'Fil 1', 'La lumière tremble' );
m = await attendre( ( x ) => carte( x, '**Fil 1**' )?.text.endsWith( 'tremble' ), 'le fil suit' );
await repere( 'À trancher', '' );
m = await attendre( ( x ) => ! carte( x, '**À trancher**' ), 'point tranché' );
assert.equal( m.edges.length, 1 );

// Une note créée pour la scène.
await page.click( '#voir-documentation' );
await page.click( '#doc-creer' );
await page.fill( '#do-nom', 'Lentille de Fresnel' );
await page.check( '#do-scene' );
await page.click( '#dialogue-source [type=submit]' );
m = await attendre( ( x ) => x.nodes.some( ( n ) => n.file?.endsWith( 'Dossier/Lentille de Fresnel.md' ) ) && x.edges.length === 2, 'note rattachée' );
assert.equal( m.nodes.find( ( n ) => n.file?.includes( 'Fresnel' ) ).color, '3', 'jaune : à vérifier' );
sansChevauchement( m );

// L’auteur déplace, modifie, supprime : l’outil n’y revient pas.
await page.waitForTimeout( 500 );
const deplacee = scene( m, 'La lampe' );
deplacee.x = -900;
deplacee.y = 1234;
carte( m, '**Fil 1**' ).text = 'Ma phrase à moi';
const fresnel = m.nodes.find( ( n ) => n.file?.includes( 'Fresnel' ) );
m.nodes = m.nodes.filter( ( n ) => n !== fresnel );
m.edges = m.edges.filter( ( l ) => l.fromNode !== fresnel.id );
await ecrire( `${ T }/${ murs()[ 0 ] }`, JSON.stringify( m ) );
await page.click( '#voir-reperes' );
await repere( 'Fil 1', 'La lumière meurt' );
await repere( 'Fil 2', 'Le pas' );
m = await attendre( ( x ) => carte( x, '**Fil 2**' ), 'fil 2' );
assert.deepEqual( [ scene( m, 'La lampe' ).x, scene( m, 'La lampe' ).y ], [ -900, 1234 ] );
assert.ok( carte( m, 'Ma phrase à moi' ) && ! carte( m, '**Fil 1**' ) );
assert.ok( ! m.nodes.some( ( n ) => n.file?.includes( 'Fresnel' ) ), 'supprimée, elle ne revient pas' );

// À côté du texte : supprimer une carte, puis écrire. Annuler ne défait que le geste de l’auteur.
await tableauACote();
await page.locator( '#mur .carte', { hasText: 'Le pas' } ).focus();
await page.keyboard.press( 'Delete' );
await attendre( ( x ) => ! carte( x, '**Fil 2**' ), 'fil 2 supprimé' );
await creerScene( 'La marée' );
m = await attendre( ( x ) => scene( x, 'La marée' ) && x.edges.length === 2, 'troisième scène' );
assert.ok( ! carte( m, '**Fil 2**' ) );
sansChevauchement( m );
await page.click( '#mur-annuler' );
m = await attendre( ( x ) => carte( x, '**Fil 2**' ), 'fil 2 revenu' );
assert.ok( scene( m, 'La marée' ), 'l’ajout de l’outil reste' );
await page.click( '#mur-absentes' );
m = await attendre( ( x ) => x.nodes.some( ( n ) => n.file?.includes( 'Fresnel' ) ), 'ce qui manque revient sur demande' );

// La carte montre le texte de la scène au fil de la frappe.
await page.fill( '#texte', 'La mer monte jusqu’au seuil.' );
await page.waitForFunction( () => document.querySelector( '#mur' ).textContent.includes( 'jusqu’au seuil' ), null, { timeout: 6000 } );
assert.equal( await page.evaluate( () => document.activeElement.id ), 'texte', 'le texte garde le focus' );
await photo( 'suivi-cote' );

// En entier, à côté, fermé.
const boutonCote = () => page.textContent( '#mur-cote' );
assert.equal( await boutonCote(), 'Afficher en entier' );
await page.click( '#mur-cote' );
await page.waitForSelector( '#colonnes', { state: 'hidden' } );
assert.equal( await boutonCote(), 'Mettre à côté du texte' );
await page.waitForFunction( () => {
	const c = document.querySelector( '#mur-cadre' ).getBoundingClientRect();
	return [ ...document.querySelectorAll( '#mur .carte' ) ].every( ( e ) => {
		const r = e.getBoundingClientRect();
		return r.left >= c.left && r.right <= c.right && r.top >= c.top && r.bottom <= c.bottom;
	} );
} );
await photo( 'tableau-entier' );
await page.click( '#mur-fermer' );
await page.waitForSelector( '#mur', { state: 'hidden' } );
assert.ok( await page.isVisible( '#texte' ) );
assert.equal( await page.evaluate( () => document.activeElement.id ), 'voir-mur' );
await tableauACote();
await page.waitForSelector( '#colonnes:not([hidden])' );

// L’ordre change : les flèches suivent.
await page.click( '#monter' );
m = await attendre( ( x ) => lie( x, scene( x, 'La marée' ), scene( x, 'L’escalier' ) ), 'nouvel ordre' );
assert.ok( lie( m, scene( m, 'La lampe' ), scene( m, 'La marée' ) ) && ! lie( m, scene( m, 'L’escalier' ), scene( m, 'La marée' ) ) );

// Un tableau de l’époque du « mur » garde ses fichiers et ses cartes.
await page.click( '#changer-texte' );
await page.click( '#dx-accueil' );
assert.equal( murs()[ 0 ], 'Tableau blanc, Le phare.canvas' );
renameSync( join( copie, T, murs()[ 0 ] ), join( copie, T, 'Mur, Le phare.canvas' ) );
const ancien = join( copie, T, 'Suivi du mur.json' );
renameSync( join( copie, T, 'Suivi du tableau blanc.json' ), ancien );
writeFileSync( ancien, readFileSync( ancien, 'utf8' ).replace( 'Tableau blanc, Le phare', 'Mur, Le phare' ) );
await page.locator( '#choix-liste button', { hasText: 'Le phare' } ).click();
await page.waitForSelector( '#mur .carte' );
await creerScene( 'Le gardien' );
await attendre( ( x ) => scene( x, 'Le gardien' ), 'l’ancien tableau suit encore' );
assert.deepEqual( readdirSync( join( copie, T ) ).filter( ( x ) => /canvas$|json$/.test( x ) ).sort(), [ 'Mur, Le phare.canvas', 'Suivi du mur.json' ] );

// Rouvrir le texte : le mur est encore à côté, et rien n’y bouge.
const avant = ( await lire( `${ T }/${ murs()[ 0 ] }` ) ).toString();
await page.click( '#changer-texte' );
await page.click( '#dx-accueil' );
await page.locator( '#choix-liste button', { hasText: 'Le phare' } ).click();
await page.waitForSelector( '#mur .carte' );
await page.waitForTimeout( 600 );
assert.equal( ( await lire( `${ T }/${ murs()[ 0 ] }` ) ).toString(), avant );
await page.locator( '#mur .carte', { hasText: 'La lampe' } ).first().focus();
await page.setViewportSize( { width: 400, height: 800 } );
assert.ok( await page.evaluate( () => document.documentElement.scrollWidth <= innerWidth ) );
await photo( 'suivi-etroit' );
await page.setViewportSize( { width: 1366, height: 768 } );

// Un article : parties, thèse, sources.
await page.click( '#changer-texte' );
await page.click( '#dx-accueil' );
await page.waitForSelector( '#choix:not([hidden])' );
T = `${ A }/Outil d'écriture/Les phares`;
await creerTexte( 'Les phares', 'article' );
await page.locator( '#plan-liste button' ).first().click();
await page.waitForSelector( '#texte:not([hidden])' );
await page.fill( '#texte', 'Début.\n\n## Allumer\n\nTexte.\n\n## Éteindre\n\nFin.' );
m = await attendre( ( x ) => carte( x, '**Éteindre**' ) && carte( x, '**Thèse**' ), 'parties' );
const allumer = carte( m, '**Allumer**' );
assert.ok( lie( m, allumer, carte( m, '**Éteindre**' ) ) );
await page.fill( '#texte', 'Début.\n\n## Allumer la lampe\n\nTexte.\n\n## Éteindre\n\nFin.' );
m = await attendre( ( x ) => carte( x, '**Allumer la lampe**' ), 'partie renommée' );
assert.equal( carte( m, '**Allumer la lampe**' ).id, allumer.id );
assert.equal( m.nodes.filter( ( n ) => n.text?.includes( 'Allumer' ) ).length, 1 );
assert.ok( lie( m, allumer, carte( m, '**Éteindre**' ) ) );
await page.click( '#voir-reperes' );
await page.click( '#nouvelle-source' );
await page.fill( '#do-nom', 'Service des phares' );
await page.click( '#dialogue-source [type=submit]' );
m = await attendre( ( x ) => x.nodes.some( ( n ) => n.file?.endsWith( 'Sources/Service des phares.md' ) ), 'source' );
sansChevauchement( m );
await tableauACote();
await page.waitForSelector( '#mur .carte' );
await photo( 'suivi-article' );
assert.deepEqual( erreurs, [] );
console.log( 'Le mur suit.' );
await fermer();
