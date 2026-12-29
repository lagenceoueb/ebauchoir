import test from 'node:test';
import assert from 'node:assert/strict';
import { compterChamps, ecrireFiche, lireFiche, remplirListe, remplirTableau, repondre, reponse } from '../noyau/fiche.js';
import { compterJour, lireObjectif } from '../noyau/objectif.js';
import { TRAMES } from '../noyau/trames.js';
import { enHtml, enMarkdown, parties, rubrique } from '../noyau/article.js';
import { changerListe, changerPropriete, decouper, proprietes, remplacerCorps, sansCommentaires } from '../noyau/lire.js';
import { blocs, compter, portions, typographier } from '../noyau/texte.js';
import { lireMur, manquants, suivre } from '../noyau/mur.js';
import { intituler, lireChapitre, regrouper } from '../noyau/roman.js';
import { bibliographie, citations, deployer, ecrireCitation } from '../noyau/essai.js';
import { ecrirePassage, enUneLigne, lirePassages, memePassage, remplacerPassage } from '../noyau/passages.js';
import { direDuree, dureeVisee, ecransDe, lireDuree, listerFaits, remarquesEcrans, transcrire } from '../noyau/animation.js';
import { nomPortable } from '../noyau/projet.js';
import { tapuscrire } from '../noyau/tapuscrit.js';

const brut = "---\r\ntype: scène\r\nordre: 3\r\na_trancher: 'Âge : l''an'\r\ndossier: []\r\n---\r\n\r\nUn.\r\nDeux.\r\n";

test( 'le corps change, le reste du fichier reste identique', () => {
	assert.equal( remplacerCorps( brut, decouper( brut ).corps ), brut );
	assert.equal( remplacerCorps( brut, 'Neuf.\n' ), brut.replace( 'Un.\r\nDeux.', 'Neuf.' ) );
	assert.equal( remplacerCorps( '---\na: b\n---', 'Texte' ), '---\na: b\n---\n\nTexte' );
	assert.equal( remplacerCorps( 'Sans en-tête', 'Autre' ), 'Autre' );
	assert.equal( remplacerCorps( '---\na: b\n---\n\nX', '---\nY\n---\n' ), '---\na: b\n---\n\n---\nY\n---\n' );
} );

test( 'les propriétés se lisent et se changent une par une', () => {
	assert.equal( proprietes( brut ).a_trancher, "Âge : l'an" );
	assert.deepEqual( proprietes( brut ).dossier, [] );
	assert.deepEqual( proprietes( '---\ndossier:\n  - "[[Le gel]]"\n  - "[[Chêne, âge]]"\n---\n' ).dossier, [ '[[Le gel]]', '[[Chêne, âge]]' ] );
	assert.deepEqual( proprietes( '---\nd: ["[[A, b]]", "[[C]]"]\n---\n' ).d, [ '[[A, b]]', '[[C]]' ] );
	assert.equal( changerPropriete( brut, 'ordre', '12' ), brut.replace( 'ordre: 3', 'ordre: 12' ) );
	assert.equal( changerPropriete( brut, 'ordre', '' ), brut.replace( 'ordre: 3', 'ordre:' ) );
	assert.equal( changerPropriete( '---\na: b\n---\nX', 'etat', 'Écrit' ), '---\na: b\netat: Écrit\n---\nX' );
	assert.equal( changerPropriete( 'X', 'etat', 'Écrit' ), '---\netat: Écrit\n---\n\nX' );
} );

test( 'la typographie française est posée à l’export', () => {
	assert.equal( typographier( "« Quoi ? » dit-il : l'eau..." ), '«\u00A0Quoi\u00A0?\u00A0» dit-il\u00A0: l’eau…' );
	assert.equal( typographier( '- Viens !' ), '—\u00A0Viens\u00A0!' );
	assert.equal( typographier( '«Non»' ), '«\u00A0Non\u00A0»' );
	assert.equal( typographier( 'à 12:30, 13 000 signes, en 1914 300' ).includes( '13\u00A0000' ), true );
	assert.equal( typographier( 'à 12:30' ), 'à 12:30' );
} );

test( 'les marques Markdown deviennent des portions', () => {
	const forme = ( t ) => portions( t ).map( ( p ) => ( p.g ? 'g' : '' ) + ( p.i ? 'i' : '' ) + ':' + p.t ).join( '|' );
	assert.equal( forme( 'un *deux* **trois** ***quatre***' ), ':un |i:deux|: |g:trois|: |gi:quatre' );
	assert.equal( forme( '**gras et *mêlé* ici**' ), 'g:gras et |gi:mêlé|g: ici' );
	assert.equal( forme( 'nom_de_fichier et 2 * 3 * 4 \\*' ), ':nom_de_fichier et 2 * 3 * 4 *' );
	assert.equal( forme( '[[Note|le chêne]] et [lien](https://a.fr)' ), ':le chêne et lien' );
} );

test( 'les blocs et les comptes ignorent les commentaires', () => {
	const t = '%% doute\nsur deux lignes %%\n\nUn mot.\n- Oui.\n\n* * *\n# Partie\nFin *nette*.';
	assert.deepEqual( blocs( t ).map( ( b ) => b.genre ), [ 'texte', 'texte', 'separation', 'titre', 'texte' ] );
	assert.deepEqual( compter( 'Un *mot*. %% rien %%\n\nDeux.' ), { signes: 12, mots: 3 } );
	assert.equal( sansCommentaires( 'a %% jamais fermé' ), 'a ' );
} );

test( 'les parties d’un article suivent ses intertitres', () => {
	const corps = 'Début.\n\n%% ## Caché %%\n## Un `mot`\nDeux.\n\n```\n## code\n```\n### Trois\n';
	const p = parties( corps );
	assert.deepEqual( p.map( ( x ) => x.titre ), [ 'Chapô', 'Un mot', 'Trois' ] );
	assert.ok( corps.slice( p[ 1 ].position ).startsWith( '## Un' ) && corps.slice( p[ 2 ].position ).startsWith( '### Trois' ) );
	assert.equal( p[ 0 ].signes, 6 );
} );

test( 'un article sort sans commentaire ni lien interne, le code reste intact', () => {
	const corps = 'Un "mot" ! %%non%% [[Notes/Le gel|gel]], ==fort==.\n\n```\nif (a[[0]]) { "x" } %%y%%\n\n\n\n# z ==1==\n```\n\n- Un : `a : b`\n![[photo.png]]\n';
	const md = enMarkdown( corps );
	assert.ok( md.includes( '```\nif (a[[0]]) { "x" } %%y%%\n\n\n\n# z ==1==\n```' ), md );
	assert.ok( ! /non|Notes|photo/.test( md ) && md.includes( 'gel, fort.' ) && md.includes( '- Un\u00a0: `a : b`' ), md );
	const html = enHtml( '## Titre\n\nUn *a* et **b**, [lien](https://a.fr/x_y_z), [piège](javascript:alert(1)), <script>.\n\n1. x\n2. y\n\n> cité\n\n```js\na < b\n```\n' );
	assert.ok( html.startsWith( '<h2>Titre</h2>\n<p>Un <em>a</em> et <strong>b</strong>, <a href="https://a.fr/x_y_z">lien</a>' ), html );
	assert.ok( ! /javascript|<script/.test( html ), html );
	assert.ok( html.includes( '<ol><li>x</li><li>y</li></ol>\n<blockquote><p>cité</p></blockquote>\n<pre><code>a &lt; b</code></pre>' ), html );
} );

test( 'les notes d’un article sortent numérotées, avec la liste des sources', () => {
	const sources = [ { titre: 'Haies', corps: '# Haies [et] gelées\n', p: { auteur: 'Morel, Paule', date_source: '1990', lien: 'https://a.fr/h_(1)', etat: 'Lue' } } ];
	const corps = 'Un fait^[[[Haies]], p. 12]. %% ^[caché] %% Un `^[code]` et `/^[a-z]/`.\n\n```js\nconst r = /^[a-z]/;\n// %% gardé\n```\n\nDeux[^x] ^[voir *ici* : `^[b]`]\n\n[^x]: Note longue\n  sur deux lignes';
	const reglages = { deployer: ( n ) => deployer( n, sources, true ), bibliographie: bibliographie( sources, citations( corps ), 'citees', true ) };
	const md = enMarkdown( corps, reglages );
	const reference = 'Morel, Paule, [*Haies et gelées*](https://a.fr/h_%281%29), 1990';
	assert.ok( md.includes( 'Un fait[^1]. ' ) && md.includes( '`^[code]` et `/^[a-z]/`' ) && md.includes( 'const r = /^[a-z]/;\n// %% gardé\n' ) && md.includes( 'Deux[^2] [^3]' ), md );
	assert.ok( md.includes( `[^1]: ${ reference }, p. 12.\n[^2]: Note longue sur deux lignes.\n[^3]: voir *ici*\u00a0: \`^[b]\`` ) && md.endsWith( `## Sources\n\n- ${ reference }.\n` ) && ! md.includes( 'caché' ), md );
	const html = enHtml( corps, reglages );
	assert.ok( html.includes( 'Un fait<sup><a id="appel-1" href="#note-1">1</a></sup>.' ) && html.includes( '<h2>Notes</h2>\n<ol><li>Morel, Paule, <a href="https://a.fr/h_%281%29"><em>Haies et gelées</em></a>, 1990, p. 12. <a id="note-1" href="#appel-1">Retour au texte, note 1</a></li>' ), html );
	assert.equal( html.match( /<h2>Notes/g ).length, 1 );
	assert.ok( html.includes( '<h2>Sources</h2>\n<ul><li>' ) && html.includes( 'const r = /^[a-z]/;' ), html );
	assert.equal( enMarkdown( 'Sans note.\n' ), 'Sans note.\n' );
} );

test( 'une rubrique « à décider » compte comme vide', () => {
	const fiche = '---\ntype: texte\n---\n\n## La thèse\n\n%% consigne %%\n\nÀ décider\n\n## Le plan\n\nTrois lignes.\n';
	assert.equal( rubrique( fiche, 'La thèse' ), '' );
	assert.equal( rubrique( fiche, 'Le plan' ), 'Trois lignes.' );
} );

test( 'une fiche se découpe et se recolle sans changement, remplir un champ ne touche que lui', () => {
	for ( const [ nom, trame ] of Object.entries( TRAMES ) ) {
		const { corps } = decouper( trame );
		const m = lireFiche( corps );
		assert.equal( ecrireFiche( m ), corps, nom );
		// La continuité n’a que des tableaux et une liste, un dessin une seule question.
		assert.ok( compterChamps( m ).vides > 3 || [ 'continuite', 'dessin' ].includes( nom ), nom );
	}
	const corps = decouper( TRAMES.nouvelle ).corps;
	const m = lireFiche( corps );
	const trouver = ( n ) => m.find( ( x ) => x.nom?.startsWith( n ) );
	repondre( trouver( 'Voix' ), 'la mienne' );
	repondre( trouver( 'Que doit' ), 'Un doute.\n\nOù va-t-il ?' );
	assert.equal( ecrireFiche( m ), corps.replace( '**Voix** : à décider', '**Voix** : la mienne' ).replace( 'refermant le texte ?\n\nÀ décider', 'refermant le texte ?\n\nUn doute.\n\nOù va-t-il ?' ) );
	const relu = lireFiche( ecrireFiche( m ) );
	assert.equal( reponse( relu.find( ( x ) => x.nom?.startsWith( 'Que doit' ) ) ), 'Un doute.\n\nOù va-t-il ?' );
	assert.equal( relu.length, m.length );
	repondre( trouver( 'Voix' ), '' );
	repondre( trouver( 'Que doit' ), '' );
	assert.equal( compterChamps( lireFiche( ecrireFiche( m ) ) ).vides, compterChamps( lireFiche( corps ) ).vides );
} );

test( 'les réponses en ligne, les tableaux et les listes gardent leur forme', () => {
	const corps = '## La matière\n\nÀ qui je le raconte : ma mère\n\nCe que j’en pense :\n\nCe que le lecteur saura ou fera à la fin :\n\n## Le plan\n\n| Partie | Statut |\n| --- | --- |\n| a \\| b | vécu |\n\n- [ ] \n- [x] fait';
	const m = lireFiche( corps );
	assert.equal( ecrireFiche( m ), corps );
	assert.deepEqual( m.filter( ( x ) => x.type === 'champ' ).map( reponse ), [ 'ma mère', '', '' ] );
	const t = m.find( ( x ) => x.type === 'tableau' );
	assert.deepEqual( t.lignes, [ [ 'a | b', 'vécu' ] ] );
	t.lignes.push( [ 'c', 'x\ny' ] );
	remplirTableau( t );
	const l = m.find( ( x ) => x.type === 'liste' );
	l.points[ 0 ] = { coche: true, texte: 'oui' };
	remplirListe( l );
	assert.ok( ecrireFiche( m ).endsWith( '| a \\| b | vécu |\n| c | x y |\n\n- [x] oui\n- [x] fait\n' ), ecrireFiche( m ) );
} );

test( 'une liste de liens s’écrit comme dans Obsidian et le reste ne bouge pas', () => {
	const liens = [ '[[A/Le chêne|Le chêne]]', '[[L’"eau"]]' ];
	for ( const brut of [
		'---\ntitre: x\ndossier: []\nfin: y\n---\nTexte\n- point\n',
		'---\r\ntitre: x\r\ndossier:\r\n  - "[[Vieux]]"\r\n  - "[[Autre]]"\r\nfin: y\r\n---\r\nTexte\r\n- point\r\n',
		'---\ntitre: x\ndossier: ["[[Vieux]]"]\nfin: y\n---\nTexte\n- point\n',
		'---\ntitre: x\nfin: y\n---\nTexte\n- point\n',
		'Texte\n- point\n',
	] ) {
		const ecrit = changerListe( brut, 'dossier', liens );
		assert.deepEqual( proprietes( ecrit ).dossier, liens, JSON.stringify( ecrit ) );
		assert.equal( proprietes( ecrit ).fin, proprietes( brut ).fin );
		assert.equal( decouper( ecrit ).corps, decouper( brut ).corps );
		assert.equal( ecrit.replaceAll( '\r\n', '' ).includes( '\n' ), ! brut.includes( '\r' ), JSON.stringify( ecrit ) );
		const vide = changerListe( ecrit, 'dossier', [] );
		assert.match( vide, /^dossier: \[\]\r?$/m );
		assert.deepEqual( [].concat( proprietes( vide ).dossier ), [] );
	}
} );

test( 'Le mur suit le texte sans défaire les gestes de l’auteur', () => {
	const cartes = ( ...l ) => l.map( ( [ cle, text ] ) => ( { cle, type: 'text', text, width: 300, height: 120 } ) );
	const mur = lireMur( '' );
	const suivi = {};
	suivre( mur, { cartes: cartes( [ 'a', 'A' ], [ 'b', 'B' ] ), liens: [ { cle: 'l', de: 'a', vers: 'b', props: {} } ] }, suivi, '' );
	assert.deepEqual( [ mur.nodes.length, mur.edges.length ], [ 2, 1 ] );
	mur.nodes = mur.nodes.filter( ( n ) => n.text !== 'B' );
	mur.edges = [];
	const delta = suivre( mur, { cartes: cartes( [ 'a', 'A2' ], [ 'b', 'B2' ] ), liens: [] }, suivi, '' );
	assert.deepEqual( mur.nodes.map( ( n ) => n.text ), [ 'A2' ] );
	assert.equal( delta.changes.length, 1 );
	assert.deepEqual( manquants( mur, suivi ), [ 'b' ] );
	// Un mur déjà composé : seules les nouveautés s’y ajoutent.
	const ancien = lireMur( '' );
	const connu = {};
	suivre( ancien, { cartes: cartes( [ 'a', 'A' ] ), liens: [] }, connu, '', true );
	assert.equal( ancien.nodes.length, 0 );
	suivre( ancien, { cartes: cartes( [ 'a', 'A' ], [ 'c', 'C' ] ), liens: [] }, connu, '' );
	assert.deepEqual( ancien.nodes.map( ( n ) => n.text ), [ 'C' ] );
	suivre( ancien, { cartes: cartes( [ 'a', 'A corrigé' ], [ 'c', 'C' ] ), liens: [] }, connu, '' );
	assert.equal( ancien.nodes.length, 2 );
} );

test( 'les chapitres se lisent et se rangent dans l’ordre de lecture', () => {
	assert.deepEqual( [ '3', '3. La haie', 'Chapitre 3', 'Prologue', '2 heures du matin' ].map( ( v ) => lireChapitre( v ).cle ), [ '3', '3', '3', 'prologue', '2 heures du matin' ] );
	const scenes = [ '10', '', 'Épilogue', '2', '2. La digue', 'Prologue', undefined, 'Lettre' ].map( ( chapitre ) => ( { p: { chapitre } } ) );
	assert.deepEqual( regrouper( scenes ).map( ( c ) => `${ intituler( c ) } ${ c.scenes.length }` ), [ 'Prologue 1', '2. La digue 2', 'Chapitre 10 1', 'Lettre 1', 'Épilogue 1', 'Sans chapitre 2' ] );
} );

test( 'le tapuscrit d’un roman ouvre chaque chapitre sur une page neuve', () => {
	const reglages = { titre: 'T', police: 'Arial', corps: 11, interligne: 2 };
	const texte = ( morceaux ) => new TextDecoder().decode( tapuscrire( morceaux, reglages ) );
	const doc = texte( [ [ '1. Un', 'A.' ], [ '1. Un', 'B.' ], [ '2', '# Titre\nC.' ], [ '', 'D.' ] ].map( ( [ c, corps ] ) => ( { corps, chapitre: lireChapitre( c ) } ) ) );
	assert.equal( doc.match( /pageBreakBefore/g ).length, 3 );
	assert.equal( doc.match( /pStyle w:val="Heading1"/g ).length, 2 );
	assert.ok( doc.includes( 'pStyle w:val="Heading2"' ) );
	assert.ok( ! texte( [ 'A.', '# Titre' ] ).includes( 'pageBreakBefore' ) );
} );

test( 'les citations deviennent des notes de bas de page et une bibliographie', () => {
	const source = ( titre, p, corps = '' ) => ( { titre, p, corps } );
	const sources = [
		source( 'Le gel', { auteur: 'Morel, Paule', date_source: '1998', etat: 'À lire' } ),
		source( 'Abattre', { auteur: 'Éloy, Jean', etat: 'Lue' }, '# Abattre : manuel\n' ),
		source( 'Jamais citée', { auteur: 'Zed', etat: 'Lue' } ),
	];
	assert.equal( ecrireCitation( 'Le gel', '12' ), '^[[[Le gel]], p. 12]' );
	assert.equal( ecrireCitation( 'Le gel', 'chap. 3' ), '^[[[Le gel]], chap. 3]' );
	assert.equal( ecrireCitation( 'Le gel', ' ' ), '^[[[Le gel]]]' );
	const corps = 'Il gèle^[[[Le gel]], p. 12] fort[^a]. ^[Voir [[Sources/Abattre|autre nom]] !] Fin [^b].\n\n%% ^[[[Jamais citée]]] %%\n[^a]: Avis\n  personnel';
	assert.deepEqual( citations( corps ), [ 'Le gel', 'Abattre' ] );
	assert.equal( compter( 'Il gèle^[une note] fort.' ).signes, compter( 'Il gèle fort.' ).signes );
	assert.equal( deployer( '[[Le gel]], p. 12', sources ), 'Morel, Paule, *Le gel*, 1998, p. 12.' );
	assert.equal( deployer( '[[Perdue]]', sources ), 'Perdue.' );
	assert.deepEqual( bibliographie( sources, citations( corps ), 'citees' ), [ 'Éloy, Jean, *Abattre : manuel*.', 'Morel, Paule, *Le gel*, 1998.' ] );
	assert.equal( bibliographie( sources, [ 'Le gel' ], 'lues' ).length, 3 );
	assert.deepEqual( bibliographie( sources, [ 'Le gel' ], 'aucune' ), [] );
	const doc = new TextDecoder().decode( tapuscrire( [ corps ], { titre: 'T', police: 'Arial', corps: 11, interligne: 2, deployer: ( n ) => deployer( n, sources ), bibliographie: [ 'Éloy, *Abattre*.' ] } ) );
	assert.equal( doc.match( /<w:footnoteReference /g ).length, 3 );
	assert.ok( doc.includes( 'word/footnotes.xml' ) && doc.includes( 'Avis personnel.' ) && doc.includes( 'Bibliographie' ) && ! doc.includes( '^[' ) );
	assert.ok( ! new TextDecoder().decode( tapuscrire( [ 'A.' ], { titre: 'T', police: 'Arial', corps: 11, interligne: 2 } ) ).includes( 'footnotes.xml' ) );
} );

test( 'un passage gardé se relit tel quel, et se retire sans toucher au reste', () => {
	const texte = '# 5 * 3 [a] <b> ==x== %%y%% \\ $z$\n- item\n1. un';
	const corps = `Mon mot.\n\n${ ecrirePassage( texte, '> note\n\n- a' ) }\n${ ecrirePassage( 'Deux.' ) }\n## Mes notes\n\nLibre.\n`;
	const [ un, deux ] = lirePassages( corps );
	assert.equal( un.texte, texte );
	assert.equal( un.remarque, '> note\n\n- a' );
	assert.deepEqual( [ deux.texte, deux.remarque ], [ 'Deux.', '' ] );
	assert.equal( remplacerPassage( corps, un, '' ), 'Mon mot.\n\n> Deux.\n\n## Mes notes\n\nLibre.\n' );
	assert.equal( remplacerPassage( '> A\n', lirePassages( '> A\n' )[ 0 ], ecrirePassage( 'A', 'b' ) ), '> A\n\nb\n' );
	assert.equal( memePassage( 'a\u00A0b\nc', 'a b c' ), true );
	assert.equal( portions( enUneLigne( texte ) ).map( ( p ) => p.t ).join( '' ), texte.replaceAll( '\n', ' ' ) );
} );

test( 'un objectif se lit comme un nombre, le compte du jour repart chaque matin', () => {
	for ( const [ v, n ] of [ [ '12000', 12000 ], [ '12\u202F000', 12000 ], [ '12 000 signes', 12000 ], [ '900', 900 ], [ '', 0 ], [ undefined, 0 ], [ 'dix feuillets', 0 ], [ '12 à 15 000', 0 ], [ '-5', 0 ] ] ) {
		assert.equal( lireObjectif( v ), n, String( v ) );
	}
	const un = compterJour( null, 'lundi', 'a', 100 );
	assert.deepEqual( [ un.ecrits, un.neuf ], [ 0, true ] );
	const deux = compterJour( un.garde, 'lundi', 'a', 160 );
	assert.deepEqual( [ deux.ecrits, deux.neuf ], [ 60, false ] );
	assert.equal( compterJour( deux.garde, 'lundi', 'a', 80 ).ecrits, -20 );
	assert.deepEqual( compterJour( deux.garde, 'lundi', 'b', 5 ).garde.textes, { a: 100, b: 5 } );
	// La page est restée ouverte la nuit : la journée part du dernier compte vu.
	const mardi = compterJour( deux.garde, 'mardi', 'a', 170, 160 );
	assert.deepEqual( [ mardi.ecrits, mardi.garde.textes ], [ 10, { a: 160 } ] );
	assert.equal( compterJour( { jour: 'mardi', textes: 'abîmé' }, 'mardi', 'a', 3 ).ecrits, 0 );
} );

test( 'une durée se lit et se dit de plusieurs façons', () => {
	for ( const [ ecrit, secondes ] of [ [ '6', 6 ], [ '6 s', 6 ], [ '6,5 s', 6.5 ], [ '1:10', 70 ], [ '1 min 10', 70 ], [ '1 min 10 s', 70 ], [ '2 minutes', 120 ], [ '1\'30"', 90 ], [ '', 0 ], [ '6 à 8 s', 0 ], [ 'court', 0 ], [ undefined, 0 ] ] ) {
		assert.equal( lireDuree( ecrit ), secondes, ecrit );
	}
	assert.deepEqual( [ 0, 6.5, 60, 70, 59.96, .1 + .2 ].map( direDuree ), [ '0 s', '6,5 s', '1 min', '1 min 10 s', '1 min', '0,3 s' ] );
	assert.equal( dureeVisee( TRAMES.animation ), 0 );
	assert.equal( dureeVisee( TRAMES.animation.replace( '**Durée visée** : à décider', '**Durée visée** : 1 min 30 s' ) ), 90 );
} );

test( 'le script d’une animation donne ses écrans, ses remarques et sa transcription', () => {
	const scene = ( lignes ) => ( { p: {}, corps: `## Le script\n\n| N° | Texte à l’écran | Dessin et mouvement | Durée |\n| --- | --- | --- | --- |\n${ lignes.map( ( l ) => `| ${ l.join( ' | ' ) } |\n` ).join( '' ) }` } );
	const un = scene( [ [ '1', 'Il **attend**.', 'Le chat, assis', '7' ], [ '2', '', '', '' ], [ '3', '', 'Il se lève', '3 s' ] ] );
	const deux = scene( [ [ '1', 'un deux trois quatre cinq six sept huit neuf dix onze douze treize', '', '55' ] ] );
	assert.deepEqual( ecransDe( un ).map( ( e ) => [ e.rang, e.secondes, e.mots ] ), [ [ 1, 7, 2 ], [ 3, 3, 0 ] ] );
	assert.deepEqual( remarquesEcrans( ecransDe( un ) ), [] );
	assert.deepEqual( remarquesEcrans( ecransDe( deux ) ), [ 'écran 1, 13 mots' ] );
	assert.ok( transcrire( [ un, deux ] ).startsWith( '0:00 Texte : Il attend.\nImage : Le chat, assis\n\n0:07 Image : Il se lève\n\n0:10 Texte : un deux' ), transcrire( [ un, deux ] ) );
	const trois = scene( [ [ '1', 'Fin.', '', '6 à 8' ] ] );
	assert.deepEqual( remarquesEcrans( ecransDe( trois ) ), [ 'écran 1, durée illisible (« 6 à 8 »)' ] );
	assert.ok( transcrire( [ un, trois ] ).startsWith( 'Texte : Il attend.' ) );
	assert.equal( listerFaits( [ { titre: 'Un fait <daté>', source: 'A. Nom, 1914, [gallica.bnf.fr](https://gallica.bnf.fr/x)', lien: 'https://gallica.bnf.fr/x' }, { titre: 'Autre', source: '', lien: 'https://b.fr' }, { titre: 'Seul', source: '', lien: '' } ] ), 'Un fait ‹daté›. Source : A. Nom, 1914, gallica.bnf.fr (https://gallica.bnf.fr/x)\nAutre. Source : https://b.fr\nSeul' );
} );

test( 'le nom d’un dossier passe d’un système à l’autre', () => {
	assert.equal( nomPortable( 'L’été à Sète' ), 'l-ete-a-sete' );
	assert.equal( nomPortable( 'E\u0301te\u0301' ), 'ete' );
	assert.equal( nomPortable( ' L\'œil : "ÆGIR" ? ' ), 'l-oeil-aegir' );
	assert.equal( nomPortable( 'CON' ), 'con-texte' );
	assert.equal( nomPortable( '日本' ), 'texte' );
	assert.match( nomPortable( 'mot '.repeat( 40 ) ), /^[a-z-]{1,60}(?<!-)$/ );
} );
