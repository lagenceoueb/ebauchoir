/* Un article de fond : recherches, sources rattachées, notes, tableau blanc, sorties. DOSSIER et ATELIER comme pour atelier.mjs. */
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { copie, erreurs, fermer, lire, lister, page, photo, sauve } from './page.mjs';

const T = `${ process.env.ATELIER }/Outil d'écriture/La haie`;
const Q = 'La haie coupe-t-elle le vent';
const texteDe = async ( c ) => ( await lire( c ) ).toString();
const attendre = async ( test, quoi ) => {
	for ( let i = 0; i < 60; i++ ) {
		if ( await test() ) {
			return;
		}
		await page.waitForTimeout( 100 );
	}
	assert.fail( quoi );
};
const recherche = async ( question ) => {
	await page.click( '#nouvelle-recherche' );
	await page.fill( '#df-nom', question );
	await page.click( '#dialogue-fiche [type=submit]' );
	await page.waitForFunction( ( q ) => document.querySelector( '#scene-titre' ).textContent === q.replace( ' ?', '' ), question );
};
const source = async ( titre, champs = {}, rattacher = true ) => {
	await page.click( '#nouvelle-source' );
	await page.fill( '#do-nom', titre );
	for ( const [ cle, valeur ] of Object.entries( champs ) ) {
		await page.fill( `#do-${ cle }`, valeur );
	}
	await page.setChecked( '#do-scene', rattacher );
	await photo( 'fond-source' );
	await page.click( '#dialogue-source [type=submit]' );
	await page.waitForSelector( `#reperes-scene summary:has-text("${ titre }")` );
};

await page.click( '#nouveau-texte' );
await page.fill( '#dt-nom', 'La haie' );
await page.check( '#dt-fond' );
await photo( 'fond-creer' );
await page.click( '#dialogue-texte [type=submit]' );
await page.waitForSelector( '#formulaire:not([hidden])' );
assert.match( await texteDe( `${ T }/Fiche du texte.md` ), /^forme: article de fond$/m );
assert.ok( ( await lister( T ) ).includes( 'Recherches' ) && ( await lister( T ) ).includes( 'Sources' ) );
await photo( 'fond-fiche' );

// Une question vide est refusée. Une question devient une fiche.
await page.click( '#nouvelle-recherche' );
await page.click( '#dialogue-fiche [type=submit]' );
await page.waitForFunction( () => document.querySelector( '#df-erreur' ).textContent.includes( 'question' ) );
await page.click( '#dialogue-fiche .annuler' );
await recherche( `${ Q } ?` );
const R = `${ T }/Recherches/${ Q }.md`;
assert.match( await texteDe( R ), /^# La haie coupe-t-elle le vent \?$/m );
assert.doesNotMatch( await texteDe( R ), /ranger_dans/ );
await page.getByLabel( 'Ce que je crois' ).fill( 'Oui, un peu.' );
await page.click( '#enregistrer' );
await sauve();
assert.match( await texteDe( R ), /Ce que je crois :\s+Oui, un peu\./ );

// Une source créée ici s’y rattache, une autre non. Le lien se retire et se remet.
await source( 'Haies et gelées', { auteur: 'Morel, Paule', lien: 'https://exemple.test/haies', extrait: 'Le vent tombe.' } );
await source( 'L’arbre abattu', {}, false );
assert.match( await texteDe( R ), /^sources:\n {2}- "\[\[Haies et gelées\]\]"$/m );
assert.match( await texteDe( `${ T }/Sources/Haies et gelées.md` ), /La citation à garder, courte, avec sa page :\s+> Le vent tombe\./ );
assert.deepEqual( await page.$$eval( '#reperes-scene h3', ( l ) => l.map( ( e ) => e.textContent ) ), [ 'Sources de cette recherche', 'Autres sources' ] );
await page.click( '#reperes-scene summary:has-text("L’arbre")' );
await page.click( '#reperes-scene details[open] button:has-text("Rattacher")' );
await attendre( async () => /L’arbre abattu\]\]/.test( await texteDe( R ) ), 'la source se rattache' );
await page.click( '#reperes-scene details[open] button:has-text("Détacher")' );
await attendre( async () => ! /L’arbre abattu\]\]/.test( await texteDe( R ) ), 'la source se détache' );
await page.locator( '#formulaire' ).getByLabel( 'État', { exact: true } ).selectOption( 'En cours' );
await page.waitForFunction( () => document.querySelector( '#recherches-liste .etat' ).textContent === 'En cours' );
await page.getByLabel( 'Réponse, en une ligne' ).fill( 'Sur dix fois sa hauteur.' );
await page.keyboard.press( 'Tab' );
await attendre( async () => /^reponse: "Sur dix fois sa hauteur\."$/m.test( await texteDe( R ) ), 'la réponse est dans l’en-tête' );
await photo( 'fond-recherche' );

// Citer place une note dans l’article.
await page.click( '#plan-liste li:first-child button' );
await page.fill( '#texte', 'La haie protège. Elle coûte.\n\n## Le vent\n\nIl tourne ^[à voir].' );
await page.evaluate( () => document.querySelector( '#texte' ).setSelectionRange( 3, 15 ) );
await page.click( '#reperes-scene summary:has-text("Haies")' );
await page.getByLabel( 'Page à citer (facultatif)' ).first().fill( '12' );
await page.click( '#reperes-scene details[open] button:has-text("Citer")' );
assert.ok( ( await page.inputValue( '#texte' ) ).startsWith( 'La haie protège^[[[Haies et gelées]], p. 12]. Elle' ) );
await page.click( '#enregistrer' );
await sauve();
await photo( 'fond-article' );

// Le tableau blanc relie la source à sa recherche, et la recherche à l’article.
let vu;
await attendre( () => {
	const nom = readdirSync( join( copie, T ) ).find( ( n ) => n.endsWith( '.canvas' ) );
	return Boolean( nom );
}, 'le tableau existe' );
await attendre( async () => {
	vu = JSON.parse( await texteDe( `${ T }/${ readdirSync( join( copie, T ) ).find( ( n ) => n.endsWith( '.canvas' ) ) }` ) );
	const carte = ( fin ) => vu.nodes.find( ( n ) => n.file?.endsWith( fin ) )?.id;
	const lies = ( a, b ) => vu.edges.some( ( l ) => l.fromNode === a && l.toNode === b );
	return lies( carte( 'Sources/Haies et gelées.md' ), carte( `Recherches/${ Q }.md` ) ) && lies( carte( `Recherches/${ Q }.md` ), carte( 'Article.md' ) );
}, 'les liens du tableau' );
vu.nodes.forEach( ( a, i ) => vu.nodes.slice( i + 1 ).forEach( ( b ) => assert.ok( a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y, `${ a.file ?? a.text } sur ${ b.file ?? b.text }` ) ) );
await page.click( '#voir-mur' );
await page.click( '#mur-tout' );
await photo( 'fond-tableau' );
await page.click( '#voir-mur' );

// Sortie pour le blog.
await page.click( '#publier' );
await page.waitForSelector( '#dialogue-publier[open]' );
const remarques = await page.textContent( '#dp-remarques' );
assert.match( remarques, /encore à lire.*Haies et gelées/ );
assert.match( remarques, /pas encore closes.*coupe-t-elle/ );
await photo( 'fond-blog' );
await page.click( '#dp-enregistrer' );
await page.waitForFunction( () => document.querySelector( '#dp-resultat' ).textContent );
const md = await texteDe( `${ T }/Sorties/${ ( await lister( `${ T }/Sorties` ) )[ 0 ] }` );
assert.match( md, /protège\[\^1\]\. [\s\S]*\n\[\^1\]: Morel, Paule, \[\*Haies et gelées\*\]\(https:\/\/exemple\.test\/haies\), p\. 12\.\n\[\^2\]: à voir\.\n\n## Sources\n\n- Morel, Paule/ );
assert.ok( ! md.includes( '[[' ) && ! md.includes( 'arbre' ) );
await page.click( '#dialogue-publier .annuler' );

// Tapuscrit, avec notes et bibliographie.
await page.click( '#exporter' );
await page.waitForSelector( '#dialogue-export[open]' );
assert.ok( await page.isVisible( '#de-biblio' ) );
await page.click( '#dialogue-export [type=submit]' );
await page.waitForFunction( () => document.querySelector( '#de-resultat' ).textContent );
const docx = ( await lister( `${ T }/Sorties` ) ).find( ( n ) => n.endsWith( '.docx' ) );
const doc = await texteDe( `${ T }/Sorties/${ docx }` );
assert.equal( doc.match( /<w:footnoteReference /g ).length, 2 );
assert.ok( doc.includes( 'Bibliographie' ) && doc.includes( 'https://exemple.test/haies' ) );
await page.click( '#dialogue-export .annuler' );

// Une fenêtre étroite ne déborde pas. Le texte se rouvre avec ses recherches. Un article simple n’en a pas.
await page.setViewportSize( { width: 400, height: 800 } );
assert.ok( await page.evaluate( () => document.documentElement.scrollWidth <= innerWidth ) );
await page.setViewportSize( { width: 1366, height: 768 } );
await page.reload();
await page.click( '#choix-liste button:has-text("La haie")' );
await page.click( '#recherches-liste button' );
assert.equal( await page.textContent( '#scene-titre' ), Q );
await page.click( '#changer-texte' );
await page.click( '#dx-accueil' );
await page.click( '#nouveau-texte' );
await page.fill( '#dt-nom', 'Un billet' );
await page.check( '#dt-article' );
await page.click( '#dialogue-texte [type=submit]' );
await page.waitForSelector( '#nouvelle-partie' );
assert.ok( await page.isHidden( '#nouvelle-recherche' ) && await page.isHidden( '#dp-biblio' ) );
assert.deepEqual( erreurs, [] );
await fermer();
console.log( 'L’article de fond passe.' );
