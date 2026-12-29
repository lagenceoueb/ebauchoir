/* Une animation : fiche, script par écrans, dessins, durées, tableau blanc, sortie pour YouTube. DOSSIER et ATELIER comme pour atelier.mjs. */
import assert from 'node:assert/strict';
import { ecrire, erreurs, fermer, lire, lister, page, photo, sauve } from './page.mjs';

const T = `${ process.env.ATELIER }/Outil d'écriture/Le chat`;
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
const titreEst = ( t ) => page.waitForFunction( ( n ) => document.querySelector( '#scene-titre' ).textContent === n, t );
const contient = ( id, t ) => page.waitForFunction( ( [ i, x ] ) => document.querySelector( i ).textContent.replace( /\s/g, ' ' ).includes( x ), [ id, t ] );
const scene = async ( nom ) => {
	await page.click( '#nouvelle-scene' );
	await page.fill( '#ds-nom', nom );
	await page.keyboard.press( 'Enter' );
	await titreEst( nom );
};
const case_ = ( colonne, n ) => page.getByLabel( `${ colonne }, écran ${ n }`, { exact: true } );
const remplir = async ( n, texte, dessin, duree ) => {
	await case_( 'Texte à l’écran', n ).fill( texte );
	await case_( 'Dessin et mouvement', n ).fill( dessin );
	await case_( 'Durée', n ).fill( duree );
};

await page.click( '#nouveau-texte' );
await page.fill( '#dt-nom', 'Le chat' );
await page.check( '#dt-animation' );
await photo( 'animation-creer' );
await page.click( '#dialogue-texte [type=submit]' );
await page.waitForSelector( '#formulaire:not([hidden])' );
assert.match( await texteDe( `${ T }/Fiche du texte.md` ), /^forme: animation$/m );
for ( const d of [ 'Scènes', 'Dessins', 'Personnages', 'Lieux', 'Dossier', 'Continuité.md' ] ) {
	assert.ok( ( await lister( T ) ).includes( d ), d );
}
assert.equal( await page.isVisible( '#exporter' ), false );
assert.equal( await page.getByLabel( 'Objectif, en signes' ).count(), 0 );
assert.deepEqual( ( await page.$$eval( '#etape option', ( l ) => l.map( ( o ) => o.value ) ) ).slice( -4 ), [ 'Relecture', 'Dessins', 'Assemblage', 'Publié' ] );
await photo( 'animation-fiche' );
await page.getByLabel( 'Durée visée' ).fill( '20 s' );
await page.click( '#enregistrer' );
await sauve();

// Le script : un écran par ligne, numéroté tout seul.
await scene( 'Le seuil' );
assert.equal( await page.isVisible( '#texte' ), false );
await remplir( 1, 'Il attend.', 'Le chat, assis', '7' );
await page.click( 'button:has-text("Ajouter un écran")' );
await remplir( 2, '', 'Il se lève', '3 s' );
await page.click( 'button:has-text("Ajouter un écran")' );
await remplir( 3, 'un deux trois quatre cinq six sept huit neuf dix onze douze treize', 'La porte', '' );
await contient( '#ecrans', 'écran 3, sans durée ; écran 3, 13 mots' );
await contient( '#comptes', 'Scène : 3 écrans, 10 s.' );
await contient( '#objectif-texte', 'Durée : 10 s sur 20 s' );
await page.click( '#enregistrer' );
await sauve();
const S = `${ T }/Scènes/Le seuil.md`;
assert.match( await texteDe( S ), /^\| 2 \| {2}\| Il se lève \| 3 s \|$/m );
assert.match( await texteDe( S ), /^duree:$/m, 'une durée partielle ne s’écrit pas' );
await photo( 'animation-script' );

// Monter, puis mettre en chute. Le texte retiré est gardé.
await page.getByLabel( 'Monter l’écran 3' ).click();
assert.equal( await case_( 'Dessin et mouvement', 2 ).inputValue(), 'La porte' );
assert.equal( await page.evaluate( () => document.activeElement.getAttribute( 'aria-label' ) ), 'Monter l’écran 2' );
await page.getByLabel( 'Retirer l’écran 2' ).click();
await contient( '#annonce', 'Écran retiré' );
assert.match( await texteDe( `${ T }/Chutes/Chutes, Le seuil.md` ), /treize\nDessin et mouvement : La porte/ );
await page.click( '#enregistrer' );
await sauve();
assert.match( await texteDe( S ), /^duree: 10$/m );
assert.match( await texteDe( S ), /^\| 2 \| {2}\| Il se lève \| 3 s \|$/m );
assert.doesNotMatch( await texteDe( S ), /La porte/ );

// Un dessin se rattache à la scène ouverte.
await page.click( '#nouveau-dessin' );
await contient( '#df-aide', 'Le seuil' );
await page.fill( '#df-nom', 'Chat assis' );
await page.click( '#dialogue-fiche [type=submit]' );
await titreEst( 'Chat assis' );
const D = `${ T }/Dessins/Chat assis.md`;
assert.match( await texteDe( D ), /^scene: "\[\[Le seuil\]\]"$/m );
assert.doesNotMatch( await texteDe( D ), /ranger_dans/ );
assert.equal( await page.getByLabel( 'Scène', { exact: true } ).evaluate( ( e ) => e.selectedOptions[ 0 ].textContent ), 'Le seuil' );
await contient( '#dessins-bilan', '1 à dessiner sur 1' );
await photo( 'animation-dessin' );
await page.locator( '#formulaire' ).getByLabel( 'État' ).selectOption( 'Dessiné' );
await attendre( async () => /^etat: "?Dessiné"?$/m.test( await texteDe( D ) ), 'état du dessin' );
await contient( '#dessins-bilan', '0 à dessiner sur 1' );
await page.getByLabel( 'Ce que le dessin doit montrer' ).fill( 'Les oreilles droites.' );
await page.click( '#enregistrer' );
await sauve();
await page.click( '#plan-liste button' );
await titreEst( 'Le seuil' );
await page.waitForSelector( '#reperes .dessins button:has-text("Chat assis")' );
await attendre( async () => {
	const nom = ( await lister( T ) ).find( ( n ) => n.endsWith( '.canvas' ) );
	const mur = nom && JSON.parse( await texteDe( `${ T }/${ nom }` ) );
	const d = mur && mur.nodes.find( ( n ) => n.file?.endsWith( 'Dessins/Chat assis.md' ) );
	return d && mur.edges.some( ( l ) => l.fromNode === d.id );
}, 'carte du dessin, reliée à sa scène' );

// Une scène sans tableau garde son texte et reçoit le script.
await ecrire( `${ T }/Scènes/La rue.md`, '---\ntype: scène\nordre: 2\netat: À écrire\nduree: 12\n---\n\nUne idée en vrac.\n' );
await page.evaluate( () => window.dispatchEvent( new Event( 'focus' ) ) );
await page.click( '#plan-liste button:has-text("La rue")' );
await titreEst( 'La rue' );
await contient( '#objectif-texte', 'Durée : 22 s sur 20 s, 2 s de trop' );
await page.click( '#trame' );
await case_( 'Texte à l’écran', 1 ).waitFor();
assert.match( await texteDe( `${ T }/Scènes/La rue.md` ), /Une idée en vrac\.\n\n## Le script/ );
await remplir( 1, 'Fin.', '', '9' );

// La sortie : faits sourcés, transcription minutée, remarques.
await ecrire( `${ T }/Dossier/Le chat dort seize heures.md`, '---\ntype: fait\netat: Sourcé\nlien: "https://exemple.fr/chat"\n---\n\nSource : A. Nom, 2020, [exemple.fr](https://exemple.fr/chat)\n' );
await ecrire( `${ T }/Dossier/Un doute.md`, '---\ntype: fait\netat: À vérifier\n---\n' );
await page.click( '#sortir-video' );
await contient( '#dy-bilan', '3 écrans, 19 s' );
await contient( '#dy-remarques', 'Dessins pas encore assemblés : Chat assis.' );
await contient( '#dy-remarques', 'pas encore sourcés : Un doute.' );
await photo( 'animation-youtube' );
await page.click( '#dy-enregistrer' );
await contient( '#dy-resultat', 'Fichier enregistré' );
const sortie = await texteDe( `${ T }/Sorties/${ ( await lister( `${ T }/Sorties` ) )[ 0 ] }` );
assert.equal( sortie.replace( /\u00A0/g, ' ' ), '# Le chat\n\n## Les faits\n\nLe chat dort seize heures. Source : A. Nom, 2020, exemple.fr (https://exemple.fr/chat)\n\n## Transcription\n\n0:00 Texte : Il attend.\nImage : Le chat, assis\n\n0:07 Image : Il se lève\n\n0:10 Texte : Fin.\n' );
await page.click( '#dialogue-youtube .annuler' );

assert.deepEqual( erreurs, [] );
await fermer();
console.log( 'L’animation passe.' );
