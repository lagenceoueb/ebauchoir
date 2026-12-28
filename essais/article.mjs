/* Essai du premier lancement (coffre, dossier) et du format Article. DOSSIER : un coffre. ATELIER : l’atelier dans ce coffre. PREMIER=1. */
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { arreter, copie, ecrire, erreurs, fermer, fichiers, lancer, lire, lister, page, photo, reglagesGardes, sauve } from './page.mjs';

const A = process.env.ATELIER;
const texteDe = async ( c ) => ( await lire( c ) ).toString();

// Premier lancement : le coffre ouvert dans Obsidian et l’atelier sont proposés, les cases sont cochées.
await page.waitForSelector( '#dialogue-lieu[open]' );
assert.deepEqual( await page.$$eval( '#dl-coffre option', ( l ) => l.map( ( o ) => o.textContent ) ), [ 'Exemple', 'Autre coffre' ] );
assert.equal( await page.inputValue( '#dl-dossier' ), A );
assert.ok( await page.isChecked( '#dl-coffre-defaut' ) && await page.isChecked( '#dl-dossier-defaut' ) );
await photo( 'lieu' );
await page.fill( '#dl-sous-dossier', 'a/b' );
await page.click( '#dl-valider' );
await page.waitForFunction( () => document.querySelector( '#dl-erreur' ).textContent );
await page.fill( '#dl-sous-dossier', 'Outil d\'écriture' );
await page.click( '#dl-valider' );
await page.waitForSelector( '#choix-liste button' );
assert.deepEqual( reglagesGardes().dossiers, { [ copie ]: A } );

// Au lancement suivant, la page s’ouvre sur les textes.
await arreter();
await lancer();
await page.reload();
await page.waitForSelector( '#choix-liste button' );
assert.equal( await page.isVisible( '#dialogue-lieu' ), false );

// Un autre coffre, sans le garder par défaut, puis retour.
await page.click( '#ouvrir' );
await page.waitForSelector( '#dialogue-lieu[open]' );
await page.selectOption( '#dl-coffre', { label: 'Autre coffre' } );
await page.waitForFunction( () => [ ...document.querySelectorAll( '#dl-dossier option' ) ].some( ( o ) => o.textContent === 'Notes' ) );
assert.equal( await page.isChecked( '#dl-coffre-defaut' ), false );
await page.selectOption( '#dl-dossier', 'Notes' );
await page.uncheck( '#dl-dossier-defaut' );
await page.click( '#dl-valider' );
await page.waitForFunction( () => ! document.querySelector( '#dialogue-lieu' ).open );
assert.equal( reglagesGardes().coffre, copie );
assert.deepEqual( reglagesGardes().dossiers, { [ copie ]: A } );
await page.click( '#ouvrir' );
await page.waitForSelector( '#dialogue-lieu[open]' );
assert.equal( await page.inputValue( '#dl-coffre' ), copie );
await page.waitForFunction( ( a ) => document.querySelector( '#dl-dossier' ).value === a, A );
await page.click( '#dl-valider' );
await page.waitForSelector( '#choix-liste button' );

// Créer un article : ses fichiers viennent du modèle de l’atelier.
await page.click( '#nouveau-texte' );
await page.fill( '#dt-nom', 'Mon article' );
await page.check( '#dt-article' );
await photo( 'nouvel-article' );
await page.click( '#dialogue-texte [type=submit]' );
await page.waitForSelector( '#nouvelle-partie' );
const T = `${ A }/Outil d'écriture/Mon article`;
assert.match( await texteDe( `${ T }/Fiche du texte.md` ), /^forme: article$/m );
assert.ok( ! existsSync( join( copie, T, 'Scènes' ) ) );
for ( const c of [ '#monter', '#etat', '#nouvelle-scene', '#placer' ] ) {
	assert.equal( await page.isVisible( c ), false, c );
}

// Écrire, ajouter une partie, suivre le plan.
await page.click( '#plan-liste li:first-child button' );
await page.waitForSelector( '#texte' );
await page.click( '#texte' );
await page.keyboard.press( 'Control+End' );
await page.keyboard.type( '\n\nLe chapô : court.' );
for ( const nom of [ 'Première', 'Deuxième' ] ) {
	await page.click( '#nouvelle-partie' );
	await page.keyboard.type( `${ nom }\n\n` );
	for ( let i = 0; i < 12; i++ ) {
		await page.keyboard.insertText( `Paragraphe ${ i } de la partie, avec *assez* de mots pour tenir sur plus d’une ligne dans la fenêtre de l’atelier.\n\n` );
	}
}
assert.deepEqual( await page.$$eval( '#plan-liste button span:first-child', ( l ) => l.map( ( e ) => e.textContent ) ), [ 'Chapô', 'Première', 'Deuxième' ] );
await sauve();
for ( const [ i, nom ] of [ [ 3, 'Deuxième' ], [ 2, 'Première' ] ] ) {
	await page.click( `#plan-liste li:nth-child(${ i }) button` );
	const vu = await page.$eval( '#texte', ( t ) => ( { suite: t.value.slice( t.selectionStart ), haut: t.scrollTop } ) );
	assert.ok( vu.suite.startsWith( `## ${ nom }` ) && vu.haut > 0, JSON.stringify( vu.haut ) );
	await photo( `article-partie-${ i }` );
}

// Contexte et étape vont dans la fiche, le reste de la fiche ne bouge pas.
const avant = await texteDe( `${ T }/Fiche du texte.md` );
await page.selectOption( '#contexte', 'Billet' );
await page.waitForFunction( () => document.querySelector( '#annonce' ).textContent.includes( 'Billet' ) );
await page.selectOption( '#etape', 'Premier jet' );
await page.waitForFunction( () => document.querySelector( '#annonce' ).textContent.includes( 'Premier jet' ) );
assert.equal( await texteDe( `${ T }/Fiche du texte.md` ), avant.replace( /^contexte:.*$/m, 'contexte: Billet' ).replace( /^etape:.*$/m, 'etape: Premier jet' ) );

// Une source, son état, sa citation.
await page.click( '#nouvelle-source' );
await page.keyboard.press( 'Enter' );
await page.waitForFunction( () => document.querySelector( '#do-erreur' ).textContent );
await page.fill( '#do-nom', 'Étude : le web' );
await page.fill( '#do-auteur', 'A. "Test"' );
await page.fill( '#do-lien', 'https://exemple.test/a_(b)' );
await page.keyboard.press( 'Enter' );
await page.waitForSelector( '#reperes-scene details' );
const S = `${ T }/Sources/${ ( await lister( `${ T }/Sources` ) )[ 0 ] }`;
assert.match( await texteDe( S ), /^auteur: "A\. \\"Test\\""$/m );
await page.click( '#reperes-scene summary' );
await page.selectOption( '#reperes-scene select', 'Lue' );
await page.waitForFunction( () => document.querySelector( '#annonce' ).textContent.includes( 'Lue' ) );
assert.match( await texteDe( S ), /^etat: Lue$/m );
await page.locator( '#texte' ).press( 'Control+End' );
await page.click( '#reperes-scene button:text-is("Citer")' );
assert.match( await page.inputValue( '#texte' ), /\[Étude le web\]\(https:\/\/exemple\.test\/a_%28b%29\)$/ );
await page.locator( '#texte' ).press( 'Control+z' );
assert.ok( ! ( await page.inputValue( '#texte' ) ).includes( 'exemple.test' ) );
await page.click( '#reperes-scene button:text-is("Citer")' );
await photo( 'article' );

// Sortie pour le blog.
await page.click( '#publier' );
await page.waitForSelector( '#dialogue-publier[open]' );
assert.match( await page.textContent( '#dp-remarques' ), /Commentaires retirés/ );
await page.click( '#dp-copier' );
assert.match( await page.textContent( '#dp-resultat' ), /Article copié/ );
await photo( 'publier' );
await page.click( '#dp-enregistrer' );
await page.waitForFunction( () => document.querySelector( '#dp-resultat' ).textContent.includes( 'Sorties' ) );
const sortie = await texteDe( `${ T }/Sorties/${ ( await lister( `${ T }/Sorties` ) )[ 0 ] }` );
assert.ok( sortie.startsWith( 'Le chapô\u00a0: court.' ) && ! sortie.includes( '%%' ), sortie.slice( 0, 200 ) );
await page.keyboard.press( 'Escape' );

// Coller dans un éditeur riche, comme celui de WordPress.
await page.evaluate( () => {
	const d = document.createElement( 'div' );
	d.contentEditable = 'true';
	d.id = 'colle';
	document.body.append( d );
	d.focus();
} );
await page.keyboard.press( 'Control+v' );
const colle = await page.innerHTML( '#colle' );
assert.ok( colle.includes( '<h2>Première</h2>' ) && colle.includes( '<em>assez</em>' ) && colle.includes( 'href="https://exemple.test/a_%28b%29"' ), colle.slice( 0, 400 ) );
await page.evaluate( () => document.querySelector( '#colle' ).remove() );

// Le tapuscrit reste possible.
await page.click( '#exporter' );
await page.click( '#dialogue-export [type=submit]' );
await page.waitForFunction( () => document.querySelector( '#de-resultat' ).textContent.includes( 'Sorties' ) );
await page.keyboard.press( 'Escape' );

// Le mur : l’article, la thèse, les sources.
await page.click( '#voir-mur' );
await page.waitForSelector( '.carte' );
await photo( 'mur-article' );
const mur = JSON.parse( await lire( `${ T }/${ ( await lister( T ) ).find( ( n ) => n.endsWith( '.canvas' ) ) }` ) );
assert.ok( mur.nodes.some( ( n ) => n.file === `${ T }/Article.md` ) && mur.nodes.some( ( n ) => n.file === S ) );
await page.click( '#voir-mur' );

// L’article change dans Obsidian : la page le relit, et demande en cas de conflit.
const actuel = await texteDe( `${ T }/Article.md` );
await page.locator( '#texte' ).press( 'Control+End' );
await ecrire( `${ T }/Article.md`, `${ actuel }\nAjout d’Obsidian.\n` );
await page.keyboard.type( ' Ici.' );
await page.keyboard.press( 'Control+s' );
await page.waitForSelector( '#dialogue-conflit[open]' );
await page.click( '#dc-fenetre' );
await page.waitForFunction( () => ! document.querySelector( '#dialogue-conflit' ).open );
assert.match( await texteDe( `${ T }/Article.md` ), /Ici\.$/ );
assert.ok( ( await lister( `${ T }/Versions` ) ).some( ( n ) => n.includes( 'version du dossier' ) ) );

// Fenêtre étroite, puis retour à une nouvelle : les gestes de scène reviennent.
await page.setViewportSize( { width: 400, height: 800 } );
assert.equal( await page.evaluate( () => document.documentElement.scrollWidth <= innerWidth ), true );
await photo( 'article-etroit' );
await page.click( '#changer-texte' );
await page.click( '#dx-accueil' );
await page.click( '#ouvrir' );
await page.waitForSelector( '#dialogue-lieu[open]' );
assert.equal( await page.evaluate( () => document.documentElement.scrollWidth <= innerWidth ), true );
assert.equal( await page.$eval( '#dialogue-lieu', ( d ) => d.scrollWidth <= d.clientWidth ), true );
await photo( 'lieu-etroit' );
await page.keyboard.press( 'Escape' );
await page.click( '#choix-liste button:text-is("Le moulin")' );
await page.waitForSelector( '#plan-liste button' );
assert.ok( await page.isVisible( '#nouvelle-scene' ) && ! await page.isVisible( '#publier' ) );

for ( const [ c, t ] of fichiers ) {
	assert.equal( await texteDe( c ), t, c );
}
// Chrome note le refus du sous-dossier « a/b », provoqué plus haut.
assert.deepEqual( erreurs.filter( ( e ) => ! e.includes( '400 (Bad Request)' ) ), [] );
console.log( 'L’article passe.' );
await fermer();
