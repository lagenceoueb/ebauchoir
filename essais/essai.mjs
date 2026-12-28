/* Un essai : chapitres, sections, citations en notes, mur, tapuscrit avec bibliographie. DOSSIER et ATELIER comme pour atelier.mjs. */
import assert from 'node:assert/strict';
import { readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { copie, erreurs, fermer, lire, lister, page, photo, sauve } from './page.mjs';

const T = `${ process.env.ATELIER }/Outil d'écriture/La haie`;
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
const source = async ( titre, champs ) => {
	await page.click( '#nouvelle-source' );
	await page.fill( '#do-nom', titre );
	for ( const [ cle, valeur ] of Object.entries( champs ) ) {
		await page.fill( `#do-${ cle }`, valeur );
	}
	await page.click( '#dialogue-source [type=submit]' );
	await page.waitForSelector( `#reperes-scene summary:has-text("${ titre }")` );
};

await page.click( '#nouveau-texte' );
await page.fill( '#dt-nom', 'La haie' );
await page.check( '#dt-essai' );
await photo( 'essai-creer' );
await page.click( '#dialogue-texte [type=submit]' );
await page.waitForSelector( '#formulaire:not([hidden])' );
assert.match( ( await lire( `${ T }/Fiche du texte.md` ) ).toString(), /forme: essai/ );
assert.ok( await page.evaluate( () => document.documentElement.scrollHeight <= innerHeight ), 'la fiche défile dans sa zone, pas la page' );
await photo( 'essai-fiche' );

// Dans un essai, l’écran parle de sections.
await scene( 'Le gel' );
await scene( 'La perte', 'Nouveau chapitre' );
await planEst( [ 'Chapitre 1 | 1. Le gel', 'Chapitre 2 | 1. La perte' ] );
assert.deepEqual( await lister( `${ T }/Sections` ), [ 'La perte.md', 'Le gel.md' ] );
assert.match( await page.textContent( '#comptes' ), /^Section.: .* Essai.: / );
const visible = await page.evaluate( () => document.querySelector( '#atelier' ).innerText );
assert.doesNotMatch( visible, /scène|Fil 1|personnage/i );

// Une source, son auteur, puis deux citations.
await source( 'Haies et gelées', { auteur: 'Morel, Paule', lien: 'https://exemple.test/haies' } );
await source( 'L’arbre abattu', {} );
assert.equal( ( await lister( `${ T }/Sources` ) ).length, 2 );
await page.getByLabel( 'Ce que la section démontre' ).fill( 'La haie coupe le vent.' );
await page.keyboard.press( 'Tab' );
await page.fill( '#texte', 'La haie protège. Elle coûte.' );
await page.evaluate( () => document.querySelector( '#texte' ).setSelectionRange( 3, 15 ) );
await page.click( '#reperes-scene summary:has-text("Haies")' );
await page.getByLabel( 'Page à citer (facultatif)' ).first().fill( '12' );
await page.click( '#reperes-scene details[open] button:has-text("Citer")' );
assert.equal( await page.inputValue( '#texte' ), 'La haie protège^[[[Haies et gelées]], p. 12]. Elle coûte.' );
await page.click( '#enregistrer' );
await sauve();
assert.ok( await page.evaluate( () => document.documentElement.scrollWidth <= innerWidth && document.querySelector( '#reperes-scene' ).getBoundingClientRect().right <= innerWidth ), 'la colonne des repères tient dans la fenêtre' );
await photo( 'essai-section' );

// Le mur : la thèse, les étages, l’idée, et la source reliée à la section qui la cite.
let vu;
await attendre( async () => {
	vu = await mur();
	const s = vu.nodes.find( ( n ) => n.file?.endsWith( 'Sources/Haies et gelées.md' ) );
	const p = vu.nodes.find( ( n ) => n.file?.endsWith( 'Sections/La perte.md' ) );
	return s && p && vu.edges.some( ( l ) => [ l.fromNode, l.toNode ].includes( s.id ) && [ l.fromNode, l.toNode ].includes( p.id ) );
}, 'la source rejoint sa section' );
assert.ok( vu.nodes.some( ( n ) => n.text?.startsWith( '**Thèse**' ) ) && vu.nodes.some( ( n ) => n.text?.includes( 'La haie coupe le vent.' ) ) );
vu.nodes.forEach( ( a, i ) => vu.nodes.slice( i + 1 ).forEach( ( b ) => assert.ok( a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y, `${ a.file ?? a.text } sur ${ b.file ?? b.text }` ) ) );
await page.click( '#voir-mur' );
await page.click( '#mur-tout' );
await photo( 'essai-mur' );
await page.click( '#voir-mur' );

// Le tapuscrit : note numérotée, référence complète, bibliographie au choix.
await page.click( '#exporter' );
await page.waitForSelector( '#dialogue-export[open]' );
assert.match( await page.textContent( '#de-remarques' ), /encore à lire.*Haies et gelées/ );
assert.doesNotMatch( await page.innerText( '#dialogue-export' ), /[Ss]cène|roman/ );
await photo( 'essai-export' );
const sortir = async () => {
	await page.click( '#dialogue-export [type=submit]' );
	await page.waitForFunction( () => document.querySelector( '#de-resultat' ).textContent );
	const nom = ( await page.textContent( '#de-resultat' ) ).replace( /^.*[: \u00A0]: /, '' ).replace( /^.*: /, '' );
	return lire( `${ T }/Sorties/${ nom }` );
};
const octets = await sortir();
if ( process.env.PHOTOS ) {
	writeFileSync( join( process.env.PHOTOS, 'essai.docx' ), octets );
}
let doc = octets.toString( 'utf8' );
assert.equal( doc.match( /<w:footnoteReference /g ).length, 1 );
assert.ok( doc.includes( 'Morel, Paule, ' ) && doc.includes( 'Bibliographie' ) && doc.includes( 'https://exemple.test/haies' ) && ! doc.includes( '[[' ) );
await page.waitForTimeout( 100 );
await page.selectOption( '#de-biblio', 'aucune' );
doc = ( await sortir() ).toString( 'utf8' );
assert.ok( ! doc.includes( '>Bibliographie<' ) && doc.includes( 'footnoteReference' ) );
await page.click( '#dialogue-export .annuler' );

// De retour dans une nouvelle, l’écran parle à nouveau de scènes.
await page.reload();
await page.click( '#choix-liste button:has-text("La haie")' );
await planEst( [ 'Chapitre 1 | 1. Le gel', 'Chapitre 2 | 1. La perte' ] );
await page.click( '#changer-texte' );
await page.click( '#dx-accueil' );
await page.click( '#nouveau-texte' );
await page.fill( '#dt-nom', 'Une nouvelle' );
await page.check( '#dt-nouvelle' );
await page.click( '#dialogue-texte [type=submit]' );
await page.waitForFunction( () => document.querySelector( '#nouvelle-scene' ).textContent.includes( 'scène' ) );
assert.ok( await page.isHidden( '#nouvelle-source' ) );
assert.deepEqual( erreurs, [] );
await fermer();
console.log( 'L’essai passe.' );
