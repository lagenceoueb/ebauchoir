/* Passer d’un texte à l’autre, et la mise à jour depuis l’accueil. DOSSIER et ATELIER comme pour atelier.mjs. */
import assert from 'node:assert/strict';
import { cpSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { adresse, arreter, changerPour, choisirTexte, copie, erreurs, fermer, lancer, lire, page, photo } from './page.mjs';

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
assert.equal( await page.textContent( '#dx-texte option:checked' ), 'Second (ouvert)' );
await photo( 'changer-texte' );
// Un texte arrivé dans le coffre entre dans la liste au retour sur la page, sans changer le choix en cours.
mkdirSync( join( copie, T, 'Venu du coffre' ) );
cpSync( join( copie, T, 'second' ), join( copie, T, 'Venu du coffre' ), { recursive: true } );
await page.evaluate( () => window.dispatchEvent( new Event( 'focus' ) ) );
await page.waitForFunction( () => document.querySelector( '#dx-texte' ).textContent.includes( 'Venu du coffre' ) );
assert.equal( await page.textContent( '#dx-texte option:checked' ), 'Second (ouvert)' );
// Au clavier, parcourir la liste n’ouvre rien.
await page.focus( '#dx-texte' );
await page.keyboard.press( 'ArrowUp' );
assert.equal( await page.textContent( '#titre-texte' ), 'Second' );
assert.equal( await page.textContent( '#dx-texte option:checked' ), 'Premier' );
await page.focus( '#dx-ouvrir' );
await page.keyboard.press( 'Enter' );
await titre( 'Premier' );
assert.match( ( await lire( `${ T }/second/Fiche du texte.md` ) ).toString(), /Une thèse tapée juste avant/ );

// Depuis le tableau blanc, en entier puis à côté.
await page.click( '#voir-mur' );
await changerPour( 'Second' );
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
let enPanne = false;
let rien = true;
let sortie = false;
let installee = false;
const pubEn = { nouvelle: { version: '99.0.0', page: 'https://github.com/lagenceoueb/ebauchoir/releases/tag/v99.0.0', installer: true } };
await page.route( /\/api\/mise-a-jour(\?maintenant)?$/, ( r ) => {
	if ( enPanne ) {
		return r.fulfill( { status: 502, json: { erreur: 'GitHub ne répond pas' } } );
	}
	if ( r.request().method() === 'POST' ) {
		demandee = true;
		return r.fulfill( { json: {} } );
	}
	// Comme le lanceur : sans « maintenant », la réponse d’avant sert encore.
	return r.fulfill( { json: installee || ! sortie && ! r.request().url().endsWith( '?maintenant' ) || rien ? { nouvelle: null } : pubEn } );
} );
await page.route( '**/api/etat', async ( r ) => {
	const reponse = await r.fetch();
	const etat = await reponse.json();
	installee ||= demandee;
	return r.fulfill( { json: { ...etat, version: installee ? '99.0.0' : etat.version } } );
} );
await page.reload();

// La recherche demandée répond toujours : à jour, en panne, ou nouvelle version.
const etatMaj = ( motif ) => page.waitForFunction( ( m ) => new RegExp( m ).test( document.querySelector( '#dj-etat' ).textContent ), motif );
await page.click( '#accueil .chercher-maj' );
await etatMaj( 'est à jour. La version' );
assert.ok( ! await page.isVisible( '#dj-installer' ) );
await page.click( '#dj-fermer' );
await choisirTexte( 'Second' );
await titre( 'Second' );
enPanne = true;
await page.click( '#atelier .chercher-maj' );
await etatMaj( 'n’a pas abouti.*GitHub ne répond pas' );
await page.click( '#dj-fermer' );
enPanne = rien = false;

// Depuis un texte ouvert, ce qui vient d’être tapé est enregistré avant l’installation.
await page.locator( '#formulaire textarea' ).first().fill( 'Tapé avant la mise à jour' );
await page.click( '#atelier .chercher-maj' );
await etatMaj( '99.0.0 est disponible' );
await photo( 'recherche-maj' );
await page.click( '#dj-installer' );
await page.waitForFunction( () => document.querySelector( '.version' ).textContent.includes( '99.0.0' ), null, { timeout: 15000 } );
assert.ok( demandee && await page.isVisible( '#accueil' ) );
assert.match( ( await lire( `${ T }/second/Fiche du texte.md` ) ).toString(), /Tapé avant la mise à jour/ );
demandee = installee = false;
sortie = true;

await page.reload();
await page.waitForSelector( '#maj:not([hidden])' );
assert.match( await page.textContent( '#maj-titre' ), /99\.0\.0 est disponible/ );
await photo( 'mise-a-jour' );

// Un autre onglet a du texte en attente : il l’enregistre d’abord.
const autre = await page.context().newPage();
await autre.goto( adresse );
await choisirTexte( 'Premier', autre );
await autre.locator( '#formulaire textarea' ).first().fill( 'Dans l’autre onglet' );
await page.click( '#maj-installer' );
await page.waitForFunction( () => document.querySelector( '.version' ).textContent.includes( '99.0.0' ) && document.querySelector( '#maj' ).hidden, null, { timeout: 15000 } );
assert.ok( demandee );
assert.match( ( await lire( `${ T }/premier/Fiche du texte.md` ) ).toString(), /Dans l’autre onglet/ );
assert.deepEqual( erreurs.filter( ( e ) => ! /NetworkError|Failed to load/.test( e ) ), [] );
await fermer();
console.log( 'Le changement de texte et la mise à jour passent.' );
