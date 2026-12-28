/* Passer d’un texte à l’autre, et la mise à jour depuis l’accueil. DOSSIER et ATELIER comme pour atelier.mjs. */
import assert from 'node:assert/strict';
import { adresse, arreter, erreurs, fermer, lancer, lire, page, photo } from './page.mjs';

const T = `${ process.env.ATELIER }/Outil d'écriture`;
const titre = ( nom ) => page.waitForFunction( ( n ) => document.querySelector( '#titre-texte' ).textContent === n && ! document.querySelector( '#atelier' ).hidden, nom );
const creer = async ( nom, format ) => {
	await page.fill( '#dt-nom', nom );
	await page.check( `#dt-${ format }` );
	await page.click( '#dialogue-texte [type=submit]' );
	await titre( nom );
};

await page.click( '#nouveau-texte' );
await creer( 'Premier', 'nouvelle' );

// D’un texte à l’autre sans passer par l’accueil. Ce qui vient d’être tapé est enregistré.
await page.click( '#changer-texte' );
await page.click( '#dx-creer' );
await creer( 'Second', 'article' );
await page.locator( '#formulaire textarea' ).first().fill( 'Une thèse tapée juste avant' );
await page.click( '#changer-texte' );
await page.waitForSelector( '#dialogue-textes[open]' );
assert.match( await page.textContent( '#dx-liste [aria-current]' ), /^Second/ );
await photo( 'changer-texte' );
await page.click( '#dx-liste button:has-text("Premier")' );
await titre( 'Premier' );
assert.match( ( await lire( `${ T }/Second/Fiche du texte.md` ) ).toString(), /Une thèse tapée juste avant/ );

// Depuis le tableau blanc, en entier puis à côté.
await page.click( '#voir-mur' );
await page.click( '#changer-texte' );
await page.click( '#dx-liste button:has-text("Second")' );
await titre( 'Second' );
assert.ok( await page.isVisible( '#colonnes' ) );

// Le programme est arrêté : la page garde le texte et dit pourquoi.
await page.locator( '#formulaire textarea' ).first().fill( 'Tapé pendant la panne' );
await arreter();
await page.click( '#changer-texte' );
await page.waitForFunction( () => document.querySelector( '#alerte' ).textContent );
assert.match( await page.textContent( '#alerte' ), /impossible|reste ouvert/ );
assert.ok( await page.isVisible( '#atelier' ) && ! await page.isVisible( '#dialogue-textes' ) );
await photo( 'changer-refus' );
await lancer();
await page.goto( adresse ).catch( () => {} );
await page.reload();

// La mise à jour : signalée, installée, puis la page revient. GitHub est joué par l’essai.
let demandee = false;
let installee = false;
const pubEn = { nouvelle: { version: '99.0.0', page: 'https://github.com/lagenceoueb/ebauchoir/releases/tag/v99.0.0', installer: true } };
await page.route( '**/api/mise-a-jour', ( r ) => {
	if ( r.request().method() === 'POST' ) {
		demandee = true;
		return r.fulfill( { json: {} } );
	}
	return r.fulfill( { json: installee ? { nouvelle: null } : pubEn } );
} );
await page.route( '**/api/etat', async ( r ) => {
	const reponse = await r.fetch();
	const etat = await reponse.json();
	installee ||= demandee;
	return r.fulfill( { json: { ...etat, version: installee ? '99.0.0' : etat.version } } );
} );
await page.reload();
await page.waitForSelector( '#maj:not([hidden])' );
assert.match( await page.textContent( '#maj-titre' ), /99\.0\.0 est disponible/ );
await photo( 'mise-a-jour' );

// Un autre onglet a du texte en attente : il l’enregistre d’abord.
const autre = await page.context().newPage();
await autre.goto( adresse );
await autre.click( '#choix-liste button:has-text("Premier")' );
await autre.locator( '#formulaire textarea' ).first().fill( 'Dans l’autre onglet' );
await page.click( '#maj-installer' );
await page.waitForFunction( () => document.querySelector( '.version' ).textContent.includes( '99.0.0' ) && document.querySelector( '#maj' ).hidden, null, { timeout: 15000 } );
assert.ok( demandee );
assert.match( ( await lire( `${ T }/Premier/Fiche du texte.md` ) ).toString(), /Dans l’autre onglet/ );
assert.deepEqual( erreurs.filter( ( e ) => ! /NetworkError|Failed to load/.test( e ) ), [] );
await fermer();
console.log( 'Le changement de texte et la mise à jour passent.' );
