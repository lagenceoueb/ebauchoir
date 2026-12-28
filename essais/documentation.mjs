/* Essai du panneau « Documentation ». DOSSIER : un coffre. ATELIER : l’atelier dans ce coffre. */
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, readdirSync, renameSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { adresse, copie, erreurs, fermer, fichiers, lire, page, photo } from './page.mjs';

const A = process.env.ATELIER;
const texteDe = async ( c ) => ( await lire( c ) ).toString();
const annonce = ( t ) => page.waitForFunction( ( x ) => document.querySelector( '#annonce' ).textContent.includes( x ), t );
const vue = '#doc-vue';
const bouton = ( t ) => page.locator( `${ vue } button`, { hasText: t } ).first();
const attendre = ( t ) => page.waitForFunction( ( x ) => document.querySelector( '#doc-vue' ).textContent.includes( x ), t );

let dossier = '';
page.on( 'request', ( r ) => {
	dossier = r.headers()[ 'x-dossier' ] ?? dossier;
} );

// De la documentation hors de l’atelier, et ce qui ne doit pas sortir.
mkdirSync( join( copie, 'Recherches', 'Oiseaux' ), { recursive: true } );
mkdirSync( join( copie, '.prive' ) );
const HERON = 'Recherches/Oiseaux/Le héron cendré.md';
const note = '---\netat: Sourcé\n---\n# Plumage\n\nOn coupe les branches tous les neuf ans. [Une source](https://exemple.fr/a)\n\n%% à moi %%\n\n<img src=x onerror=alert(1)>\n';
writeFileSync( join( copie, HERON ), note );
writeFileSync( join( copie, 'Recherches', 'Marées.md' ), 'La marée d’ÉQUINOXE couvre le seuil.\n' );
writeFileSync( join( copie, '.prive', 'secret.md' ), 'equinoxe secret' );
writeFileSync( join( copie, '..', 'dehors.md' ), 'equinoxe dehors' );
symlinkSync( join( copie, '..' ), join( copie, 'Recherches', 'lien' ) );

await page.waitForSelector( '#choix-liste button' );
await page.click( '#choix-liste button:text-is("Le moulin")' );
await page.waitForSelector( '#notes-liste button' );
await page.locator( '#plan button', { hasText: 'Les crues' } ).first().click();
await page.waitForSelector( '#texte' );

// Chercher sans accent, depuis le clavier.
await page.click( '#voir-documentation' );
await attendre( 'Pour tout le texte' );
assert.equal( await page.isVisible( '#reperes' ), false );
await photo( 'doc-accueil' );
await page.fill( '#doc-mots', 'heron branche' );
await page.keyboard.press( 'Enter' );
await attendre( 'Le héron cendré' );
await photo( 'doc-recherche' );
await bouton( 'Le héron cendré' ).click();
await attendre( 'tous les neuf ans' );
assert.doesNotMatch( await page.textContent( vue ), /à moi/ );
assert.equal( await page.locator( `${ vue } img, ${ vue } textarea, ${ vue } [contenteditable]` ).count(), 0 );
await photo( 'doc-note' );

// Rattacher au texte et à la scène : un lien, rien d’autre.
const FICHE = `${ A }/Le moulin/Fiche du moulin.md`;
const SCENE = `${ A }/Le moulin/Scènes/02 Les crues.md`;
const [ fiche, scene ] = [ await texteDe( FICHE ), await texteDe( SCENE ) ];
await bouton( 'Rattacher à ce texte' ).click();
await bouton( 'Détacher de ce texte' ).waitFor();
await bouton( 'Rattacher à cette scène' ).click();
await bouton( 'Détacher de cette scène' ).waitFor();
const lien = '\n  - "[[Recherches/Oiseaux/Le héron cendré|Le héron cendré]]"';
assert.equal( ( await texteDe( FICHE ) ).replace( `documentation:${ lien }\n`, '' ), fiche );
assert.equal( await texteDe( SCENE ), scene.replace( 'dossier: []', `dossier:${ lien }` ) );
assert.equal( await texteDe( HERON ), note );

// La note suit la scène, et suit ses corrections.
writeFileSync( join( copie, HERON ), note.replace( 'neuf ans', 'douze ans' ) );
await page.click( '#voir-documentation' );
assert.match( await page.textContent( '#reperes' ), /Le héron cendré/ );
await page.locator( '#plan button', { hasText: 'Le marché' } ).first().click();
await page.waitForFunction( () => document.querySelector( '#scene-titre' ).textContent.includes( 'marché' ) );
await page.waitForFunction( () => ! document.querySelector( '#reperes' ).textContent.includes( 'Le héron cendré' ) );
await page.click( '#voir-documentation' );
await page.waitForFunction( () => document.querySelector( '#doc-vue' ).textContent.includes( 'douze ans' ) );
await bouton( 'Retour' ).click();
await attendre( 'trouvée' );
await bouton( 'Retour' ).click();
await attendre( 'Aucune note rattachée à cette scène' );
assert.match( await page.textContent( vue ), /Pour tout le texteLe héron cendré/ );
await photo( 'doc-rattachee' );

// Parcourir le coffre.
await bouton( 'Parcourir le coffre' ).click();
await bouton( 'Recherches /' ).click();
await attendre( 'Marées' );
assert.doesNotMatch( await page.textContent( vue ), /lien|prive/ );
await bouton( 'Marées' ).click();
await attendre( 'couvre le seuil' );

// Hors du coffre : les sites cochés répondent dans l’outil, un résultat coché devient une note.
const dehors = [];
const demandes = [];
const titreLong = `Histoire du chêne dans l'Antiquité & dans la nature : ${ 'ses applications à l’industrie, '.repeat( 5 ) }fin`;
page.on( 'request', ( r ) => ! r.url().startsWith( adresse ) && ! /^(?:data|blob):/.test( r.url() ) && dehors.push( r.url() ) );
await page.route( '**/api/recherche/**', ( r ) => {
	const u = new URL( r.request().url() );
	demandes.push( `${ u.pathname.split( '/' ).at( -1 ) } ${ u.searchParams.get( 'chemin' ) }` );
	const documents = [
		{ titre: titreLong, auteur: 'Coutance, Amédée', date: '1873', nature: 'monographie imprimée', lien: 'https://gallica.bnf.fr/ark:/12148/a', resume: '' },
		{ titre: 'Le <b>bois</b>', auteur: '', date: '', nature: '', lien: 'https://gallica.bnf.fr/ark:/12148/b', resume: 'mot '.repeat( 100 ) },
	];
	return u.pathname.endsWith( 'gallica' ) ? r.fulfill( { json: { documents, total: 2890 } } )
		: u.pathname.endsWith( 'hal' ) ? r.fulfill( { json: { documents: [], total: 0 } } )
			: r.fulfill( { status: 502, json: { erreur: 'Le site ne répond pas.' } } );
} );
await page.fill( '#doc-mots', 'chêne "huppé" & bois' );
await page.keyboard.press( 'Enter' );
await attendre( '0 note trouvée' );
assert.equal( await page.isVisible( '#doc-dessin' ), true );
assert.deepEqual( await page.$$eval( '#doc-sites input:checked', ( l ) => l.map( ( c ) => c.value ) ), [ 'gallica', 'hal', 'persee', 'wikipedia' ] );
await photo( 'doc-sites' );
await page.click( '#doc-ailleurs-chercher' );
await attendre( '2890 résultats, les 2 premiers sont affichés' );
await attendre( 'Aucun résultat' );
await attendre( 'Le site ne répond pas. Vous pouvez' );
assert.deepEqual( demandes.sort(), [ 'gallica', 'hal', 'wikipedia' ].map( ( n ) => `${ n } chêne "huppé" & bois` ) );
const persee = await page.locator( `${ vue } a`, { hasText: 'Chercher sur Persée' } ).evaluate( ( a ) => [ a.href, a.rel, a.target ] );
assert.equal( new URL( persee[ 0 ] ).searchParams.get( 'q' ), 'chêne "huppé" & bois' );
assert.deepEqual( persee.slice( 1 ), [ 'noopener noreferrer', '_blank' ] );
assert.equal( await bouton( 'Créer la note' ).isDisabled(), true );
assert.equal( await page.isVisible( '#doc-dessin' ), false );
await page.locator( '.trouves input' ).nth( 0 ).check();
await page.locator( '.trouves input' ).nth( 1 ).check();
await photo( 'doc-resultats' );
await bouton( 'Créer 2 notes' ).click();
await page.waitForFunction( () => document.querySelectorAll( '.gardee' ).length === 2 );
const creees = readdirSync( join( copie, A, 'Le moulin', 'Dossier' ) ).sort();
assert.equal( creees.length, 2, creees.join() );
assert.ok( creees.every( ( n ) => n.length < 100 ) );
const livre = await texteDe( `${ A }/Le moulin/Dossier/${ creees.find( ( n ) => n.startsWith( 'Histoire' ) ) }` );
assert.match( livre, /^etat: À vérifier$/m );
assert.ok( livre.includes( `Source : Coutance, Amédée, *${ titreLong }*, monographie imprimée, 1873, [Gallica](https://gallica.bnf.fr/ark:/12148/a)` ), livre );
assert.match( await texteDe( `${ A }/Le moulin/Dossier/${ creees.find( ( n ) => n.startsWith( 'Le' ) ) }` ), /## Résumé donné par Gallica\n\n> mot/ );
// Revenir à cette vue n’envoie rien. La même recherche montre ce qui est déjà gardé.
await bouton( 'Retour' ).click();
await attendre( '0 note trouvée' );
assert.equal( demandes.length, 3 );
await page.click( '#doc-ailleurs summary' ).then( () => page.click( '#doc-ailleurs summary' ) );
for ( const s of [ 'hal', 'persee', 'wikipedia' ] ) {
	await page.uncheck( `#doc-site-${ s }` );
}
await page.click( '#doc-ailleurs-chercher' );
await page.waitForFunction( () => document.querySelectorAll( '.trouves input:disabled' ).length === 2 );
assert.equal( demandes.length, 4 );
assert.equal( await page.evaluate( () => localStorage.getItem( 'sites' ) ), '["gallica"]' );

// Une fiche pour ce qui a été trouvé, rattachée à la scène ouverte.
const MARCHE = `${ A }/Le moulin/Scènes/04 Le marché.md`;
const marche = await texteDe( MARCHE );
await page.click( '#doc-creer' );
await page.keyboard.press( 'Enter' );
await page.waitForFunction( () => document.querySelector( '#do-erreur' ).textContent.includes( 'titre' ) );
await page.fill( '#do-nom', 'Couver : l’usage' );
await page.fill( '#do-auteur', 'A. "B"' );
await page.fill( '#do-lien', 'https://fr.wikipedia.org/wiki/Chêne_(arbre)' );
await page.fill( '#do-extrait', 'Ligne une.\nLigne deux.' );
// Fermer sans créer garde la saisie.
await page.keyboard.press( 'Escape' );
await page.click( '#doc-creer' );
assert.equal( await page.inputValue( '#do-lien' ), 'https://fr.wikipedia.org/wiki/Chêne_(arbre)' );
await page.fill( '#do-retenu', 'Tous les neuf ans.' );
await page.selectOption( '#do-etat', 'Sourcé' );
await photo( 'doc-fiche' );
await page.click( '#dialogue-source [type=submit]' );
await attendre( 'Tous les neuf ans.' );
await annonce( 'Fiche créée et rattachée' );
const f = await texteDe( `${ A }/Le moulin/Dossier/Couver l’usage.md` );
assert.match( f, /^---\ntype: fait\netat: Sourcé\nauteur: "A\. \\"B\\""\nlien: "https:\/\/fr\.wikipedia\.org\/wiki\/Chêne_\(arbre\)"\nconsulte_le: \d{4}-\d\d-\d\d\n---\n\nSource : A\. "B", \[fr\.wikipedia\.org\]\(https:\/\/fr\.wikipedia\.org\/wiki\/Chêne_%28arbre%29\)\n\n## Extrait\n\n> Ligne une\.\n> Ligne deux\.\n\n## Ce que j’en retiens\n\nTous les neuf ans\.\n$/ );
assert.equal( await texteDe( MARCHE ), marche.replace( 'dossier: []', 'dossier:\n  - "[[Couver l’usage]]"' ) );
await photo( 'doc-fiche-lue' );
await bouton( 'Détacher de cette scène' ).click();
await bouton( 'Rattacher à cette scène' ).waitFor();
assert.equal( await texteDe( MARCHE ), marche );
await page.evaluate( () => document.querySelector( '#doc-ailleurs' ).removeAttribute( 'open' ) );
await page.fill( '#doc-mots', 'seuil' );
await page.keyboard.press( 'Enter' );
await attendre( 'Marées' );
await bouton( 'Marées' ).click();
await attendre( 'couvre le seuil' );
assert.deepEqual( dehors, [] );

// Sur le mur : sans mur, l’outil le dit. Avec un mur, la note s’y lit et s’y ouvre.
await bouton( 'Poser sur le tableau blanc' ).click();
await page.waitForFunction( () => ! document.querySelector( '#mur-vide' ).hidden || ! document.querySelector( '#mur-plein' ).hidden );
if ( await page.isVisible( '#mur-creer' ) ) {
	assert.match( await page.textContent( '#alerte' ), /pas encore de tableau blanc/ );
	await page.click( '#mur-creer' );
	await page.keyboard.press( 'Enter' );
}
await annonce( 'Note posée' );
assert.equal( await page.textContent( '#alerte' ), '' );
await page.waitForFunction( () => document.querySelector( '#mur-plein' ).textContent.includes( 'couvre le seuil' ) );
await photo( 'doc-mur' );
await page.click( '#mur-ouvrir' );
await page.waitForSelector( '#documentation:not([hidden])' );
await attendre( 'couvre le seuil' );
const murs = readFileSync( join( copie, A, 'Le moulin', readdirSync( join( copie, A, 'Le moulin' ) ).find( ( n ) => n.endsWith( '.canvas' ) ) ), 'utf8' );
assert.ok( JSON.parse( murs ).nodes.some( ( n ) => n.file === 'Recherches/Marées.md' ) );

// Une note renommée se voit, et se détache.
await page.locator( '#plan button', { hasText: 'Les crues' } ).first().click();
await page.waitForFunction( () => document.querySelector( '#scene-titre' ).textContent.includes( 'crues' ) );
renameSync( join( copie, HERON ), join( copie, 'Recherches', 'Ailleurs.md' ) );
await page.click( '#voir-documentation' );
await page.locator( '#plan button', { hasText: 'Le marché' } ).first().click();
await page.locator( '#plan button', { hasText: 'Les crues' } ).first().click();
await page.waitForFunction( () => document.querySelector( '#reperes' ).textContent.includes( 'introuvable' ) );
await page.locator( '#reperes summary', { hasText: 'Le héron cendré' } ).click();
await page.locator( '#reperes button', { hasText: 'Détacher' } ).click();
await annonce( 'Note détachée' );
assert.equal( await texteDe( SCENE ), scene );

// Le lanceur ne sort pas du coffre et n’écrit rien par ce chemin.
const demander = ( methode, geste, chemin, tetes = {} ) => page.request.fetch( `${ adresse }api/documentation/${ geste }?chemin=${ encodeURIComponent( chemin ) }`, { method: methode, headers: { 'X-Relais': '1', ...tetes } } );
const racine = { 'X-Dossier': dossier };
assert.ok( dossier );
for ( const c of [ '../dehors.md', '../dehors', '.prive/secret.md', '/etc/passwd', 'Recherches/lien/dehors.md', 'Recherches\\..\\..\\dehors.md' ] ) {
	const rep = await demander( 'GET', 'note', c, racine );
	assert.ok( ! ( await rep.text() ).includes( 'equinoxe' ), c );
}
const trouvees = ( await ( await demander( 'GET', 'chercher', 'EQUINOXE', racine ) ).json() ).notes.map( ( n ) => n.chemin );
assert.ok( trouvees.includes( 'Recherches/Marées.md' ) );
assert.ok( ! trouvees.some( ( n ) => /secret|dehors|Modèles\//.test( n ) ), trouvees.join() );
assert.equal( ( await demander( 'PUT', 'note', HERON, racine ) ).status(), 404 );
assert.equal( ( await demander( 'GET', 'note', HERON ) ).ok(), false );
assert.equal( ( await page.request.get( `${ adresse }api/documentation/liste?chemin=`, { headers: racine } ) ).ok(), false );

await page.setViewportSize( { width: 400, height: 800 } );
await page.click( '#voir-documentation' );
assert.equal( await page.evaluate( () => document.documentElement.scrollWidth <= innerWidth ), true );
await photo( 'doc-etroit' );
for ( const [ c, t ] of fichiers.filter( ( [ n ] ) => n !== FICHE && ! n.endsWith( '.canvas' ) ) ) {
	assert.equal( await texteDe( c ), t, c );
}
// La réponse 502 simulée plus haut est notée par Chromium.
assert.deepEqual( erreurs.filter( ( e ) => ! e.includes( '502' ) ), [] );
console.log( 'La documentation passe.' );
await fermer();
