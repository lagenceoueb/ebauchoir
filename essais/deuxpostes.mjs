/* Un texte commencé sur un ordinateur sans Obsidian, poursuivi dans un coffre, puis repris sur le premier. Demande Git. PHOTOS comme pour page.mjs. */
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
const outils = await import( process.env.PLAYWRIGHT ?? 'playwright' );

const racine = fileURLToPath( new URL( '..', import.meta.url ) );
const travail = mkdtempSync( join( tmpdir(), 'postes-' ) );
const programme = join( travail, process.platform === 'win32' ? 'ebauchoir.exe' : 'ebauchoir' );
execFileSync( process.execPath, [ join( racine, 'assembler.mjs' ) ] );
execFileSync( 'go', [ 'build', '-o', programme, '.' ], { cwd: join( racine, 'lanceur' ), stdio: 'inherit' } );
const distant = join( travail, 'dépôt distant.git' );
execFileSync( 'git', [ 'init', '-q', '--bare', '-b', 'main', distant ] );
const navigateur = await outils[ process.env.NAVIGATEUR ?? 'firefox' ].launch();
const services = [];
process.on( 'exit', () => services.forEach( ( s ) => s.kill() ) );
const erreurs = [];
process.on( 'exit', ( code ) => code && console.error( erreurs ) );

async function poste( nom, coffre ) {
	const perso = join( travail, nom );
	const reglages = join( perso, 'reglages' );
	mkdirSync( join( reglages, 'obsidian' ), { recursive: true } );
	if ( coffre ) {
		mkdirSync( join( perso, coffre, '.obsidian' ), { recursive: true } );
		mkdirSync( join( perso, coffre, "ATELIER D'ECRITURE", 'Modèles', 'Nouvelle à copier' ), { recursive: true } );
		writeFileSync( join( reglages, 'obsidian', 'obsidian.json' ), JSON.stringify( { vaults: { a: { path: join( perso, coffre ), ts: 1, open: true } } } ) );
	}
	const port = 20000 + Math.floor( Math.random() * 10000 );
	const service = spawn( programme, [ '-sans-navigateur', '-port', port ], {
		stdio: [ 'ignore', 'pipe', 'inherit' ],
		env: { ...process.env, HOME: perso, USERPROFILE: perso, XDG_CONFIG_HOME: reglages, APPDATA: reglages, GIT_CONFIG_GLOBAL: join( perso, 'gitconfig' ), GIT_CONFIG_NOSYSTEM: '1' },
	} );
	services.push( service );
	await new Promise( ( r ) => service.stdout.on( 'data', ( t ) => String( t ).includes( 'Laissez' ) && r() ) );
	const page = await ( await navigateur.newContext( { viewport: { width: 1366, height: 768 } } ) ).newPage();
	page.setDefaultTimeout( 8000 );
	await page.addInitScript( () => localStorage.setItem( 'plein-ecran', 'non' ) );
	page.on( 'pageerror', ( e ) => page.url() !== 'about:blank' && erreurs.push( `${ nom } : ${ e.message }` ) );
	page.on( 'console', ( m ) => m.type() === 'error' && ! /502/.test( m.text() ) && erreurs.push( `${ nom } : ${ m.text() }` ) );
	await page.goto( `http://localhost:${ port }/` );
	return { page, perso, photo: ( n ) => process.env.PHOTOS && page.screenshot( { path: join( process.env.PHOTOS, `${ n }.png` ) } ) };
}
const relier = async ( { page } ) => {
	await page.click( '#relier-depot' );
	await page.fill( '#dg-adresse', distant );
	await page.click( '#dg-relier' );
	await page.waitForSelector( '#dialogue-depot:not([open])', { state: 'attached' } );
	await page.waitForSelector( '#choix .synchroniser:visible' );
};
const synchroniser = async ( { page }, attendu ) => {
	const zone = await page.isVisible( '#atelier' ) ? '#atelier' : '#accueil';
	await page.evaluate( () => document.querySelectorAll( '.synchro-etat' ).forEach( ( e ) => {
		e.textContent = '';
	} ) );
	await page.click( `${ zone } .synchroniser` );
	await page.waitForFunction( ( z ) => /^(Synchronisé|Pas de)/.test( document.querySelector( `${ z } .synchro-etat` ).textContent ), zone );
	assert.match( await page.textContent( `${ zone } .synchro-etat` ), attendu );
};
const enregistrer = async ( { page } ) => {
	await page.keyboard.press( 'Control+s' );
	await page.waitForFunction( () => /^Enregistré/.test( document.querySelector( '#enregistrement' ).textContent ) );
};
const attendreFichier = async ( { page }, chemin, test ) => {
	for ( let i = 0; i < 60; i++ ) {
		if ( existsSync( chemin ) && test( readFileSync( chemin, 'utf8' ) ) ) {
			return;
		}
		await page.waitForTimeout( 100 );
	}
	assert.fail( `${ chemin } : ${ existsSync( chemin ) ? readFileSync( chemin, 'utf8' ) : 'absent' }` );
};

// Premier ordinateur, sans Obsidian : le dossier se crée tout seul, aucune question.
const a = await poste( 'portable' );
const maison = join( a.perso, 'ebauchoir' );
await a.page.waitForSelector( '#choix:not([hidden])' );
assert.ok( statSync( maison ).isDirectory() );
assert.ok( await a.page.isHidden( '#dialogue-lieu' ) );
assert.equal( await a.page.textContent( '#lieu-ouvert' ), `Dossier ouvert : ${ maison }` );
await a.page.click( '#nouveau-texte' );
await a.page.fill( '#dt-nom', 'L’été à Sète' );
await a.page.click( '#dt-creer' );
await a.page.waitForSelector( '#formulaire:not([hidden])' );
assert.equal( await a.page.textContent( '#titre-texte' ), 'L’été à Sète' );
assert.deepEqual( readdirSync( maison ), [ 'l-ete-a-sete' ] );
const T = join( maison, 'l-ete-a-sete' );
await a.page.click( '#nouvelle-scene' );
await a.page.fill( '#ds-nom', 'L’œil du phare' );
await a.page.keyboard.press( 'Enter' );
await a.page.waitForFunction( () => document.querySelector( '#scene-titre' ).textContent === 'L’œil du phare' );
await a.page.click( '#texte' );
await a.page.keyboard.type( 'Première phrase.' );
await enregistrer( a );
// Une note de documentation, dont un passage est gardé : son lien donne un chemin.
mkdirSync( join( T, 'Dossier' ), { recursive: true } );
writeFileSync( join( T, 'Dossier', 'Le phare.md' ), '---\netat: Sourcé\n---\n\nLa lampe tourne la nuit.\n' );
await a.page.click( '#voir-documentation' );
await a.page.fill( '#doc-mots', 'lampe' );
await a.page.keyboard.press( 'Enter' );
await a.page.locator( '#doc-vue .notes button' ).first().click();
await a.page.waitForFunction( () => document.querySelector( '#doc-vue' ).textContent.includes( 'tourne la nuit' ) );
writeFileSync( join( T, 'Dossier', 'Passages, Le phare.md' ), '---\ntype: passages\ndocument: "[[l-ete-a-sete/Dossier/Le phare|Le phare]]"\n---\n\n> La lampe tourne la nuit.\n' );
const canvas = 'Tableau blanc, L’été à Sète.canvas';
await a.page.click( '#voir-mur' );
await attendreFichier( a, join( T, canvas ), ( t ) => t.includes( 'L’œil du phare.md' ) );
await a.page.click( '#voir-mur' );
await a.page.click( '#changer-texte' );
await a.page.click( '#dx-accueil' );
await a.page.waitForSelector( '#choix-texte' );
assert.equal( await a.page.textContent( '#choix-texte option' ), 'L’été à Sète', 'la liste montre le vrai titre' );
await a.page.waitForSelector( '#relier-depot:visible' );
await a.page.click( '#relier-depot' );
await a.page.fill( '#dg-adresse', 'n’importe quoi' );
await a.page.click( '#dg-relier' );
await a.page.waitForFunction( () => /ne convient pas/.test( document.querySelector( '#dg-erreur' ).textContent ) );
await a.photo( 'relier' );
await a.page.keyboard.press( 'Escape' );
await relier( a );
await a.photo( 'accueil-relie' );

// Second ordinateur, avec un coffre : la page demande où, puis le même dépôt apporte le texte.
const b = await poste( 'bureau', 'Mes notes' );
await b.page.waitForSelector( '#dialogue-lieu[open]' );
assert.ok( await b.page.isChecked( '#dl-obsidian' ) );
assert.equal( await b.page.inputValue( '#dl-sous-dossier' ), 'ebauchoir' );
assert.ok( ! existsSync( join( b.perso, 'ebauchoir' ) ), 'un seul endroit par ordinateur' );
await b.page.click( '#dl-valider' );
await b.page.waitForSelector( '#choix:not([hidden])' );
await b.page.waitForSelector( '#relier-depot:visible' );
await relier( b );
const lieu = "ATELIER D'ECRITURE/ebauchoir/l-ete-a-sete";
const U = join( b.perso, 'Mes notes', lieu );
assert.equal( await b.page.textContent( '#choix-texte option' ), 'L’été à Sète' );
await b.page.click( '#choix-ouvrir' );
await b.page.waitForFunction( () => document.querySelector( '#texte' ).value === 'Première phrase.' );
await b.page.waitForSelector( '#atelier:visible' );
const cartes = ( dossier ) => JSON.parse( readFileSync( join( dossier, canvas ), 'utf8' ) ).nodes.filter( ( n ) => n.type === 'file' ).map( ( n ) => n.file );
await attendreFichier( b, join( U, canvas ), ( t ) => t.includes( lieu ) );
for ( const c of cartes( U ) ) {
	assert.ok( existsSync( join( b.perso, 'Mes notes', c ) ), `Obsidian trouve ${ c }` );
}
assert.match( readFileSync( join( U, 'Dossier', 'Passages, Le phare.md' ), 'utf8' ), new RegExp( `document: "\\[\\[${ lieu }/Dossier/Le phare\\|Le phare\\]\\]"` ) );
await b.page.locator( '#texte' ).press( 'Control+End' );
await b.page.keyboard.type( ' Écrite au bureau.' );
await enregistrer( b );
await synchroniser( b, /envoyé/ );
await b.photo( 'ecriture-synchronisee' );

// Retour sur le premier : le texte ouvert se relit, et les chemins du coffre restent tels quels.
await a.page.click( '#choix-ouvrir' );
await a.page.waitForFunction( () => document.querySelector( '#texte' ).value === 'Première phrase.' );
await a.page.waitForSelector( '#atelier:visible' );
await synchroniser( a, /reçu/ );
await a.page.waitForFunction( () => document.querySelector( '#texte' ).value === 'Première phrase. Écrite au bureau.' );
assert.equal( await a.page.textContent( '#scene-titre' ), 'L’œil du phare' );
assert.ok( cartes( T ).every( ( c ) => c.startsWith( lieu ) ) );
await a.page.click( '#voir-mur' );
await a.page.waitForFunction( () => [ ...document.querySelectorAll( '#mur .carte' ) ].some( ( c ) => c.textContent.includes( 'Écrite au bureau' ) ) );
await a.photo( 'tableau-sans-coffre' );
await a.page.click( '#voir-mur' );
await synchroniser( a, /Rien de nouveau/ );

// Le même passage changé des deux côtés : rien ne se perd, et la page le dit.
for ( const [ p, t ] of [ [ a, 'Version du portable.' ], [ b, 'Version du bureau.' ] ] ) {
	await p.page.locator( '#texte' ).fill( t );
	await enregistrer( p );
}
await synchroniser( a, /envoyé/ );
await synchroniser( b, /Changé sur deux ordinateurs : «.L’œil du phare.»/ );
await b.photo( 'deux-versions' );
assert.equal( await b.page.inputValue( '#texte' ), 'Version du bureau.' );
const gardee = readdirSync( join( U, 'Versions' ) ).find( ( n ) => n.includes( 'autre ordinateur' ) );
assert.match( readFileSync( join( U, 'Versions', gardee ), 'utf8' ), /Version du portable\./ );
await synchroniser( a, /reçu/ );
await a.page.waitForFunction( () => document.querySelector( '#texte' ).value === 'Version du bureau.' );

// Git ne garde pas les dossiers vides : un essai sans section s’ouvre quand même sur l’autre ordinateur.
await b.page.click( '#changer-texte' );
await b.page.click( '#dx-accueil' );
await b.page.click( '#nouveau-texte' );
await b.page.fill( '#dt-nom', 'Sans section' );
await b.page.check( '#dt-essai' );
await b.page.click( '#dt-creer' );
await b.page.waitForFunction( () => document.querySelector( '#titre-texte' ).textContent === 'Sans section' );
await b.page.waitForSelector( '#atelier:visible' );
await synchroniser( b, /envoyé/ );
await synchroniser( a, /reçu/ );
await a.page.click( '#changer-texte' );
await a.page.click( '#dx-accueil' );
await a.page.waitForSelector( '#choix-texte:visible' );
await a.page.selectOption( '#choix-texte', { label: 'Sans section' } );
await a.page.click( '#choix-ouvrir' );
await a.page.waitForFunction( () => document.querySelector( '#titre-texte' ).textContent === 'Sans section' );
await a.page.waitForSelector( '#atelier:visible' );
assert.ok( existsSync( join( maison, 'sans-section', 'Sections' ) ) );

assert.deepEqual( erreurs, [] );
await navigateur.close();
services.forEach( ( s ) => s.kill() );
rmSync( travail, { recursive: true } );
console.log( 'Le passage entre deux ordinateurs passe.' );
