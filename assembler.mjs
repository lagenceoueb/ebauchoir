/* Réunit le noyau et la fenêtre dans une seule page : node assembler.mjs */
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';

const lire = ( f ) => readFileSync( new URL( f, import.meta.url ), 'utf8' );
const somme = ( t ) => `sha256-${ createHash( 'sha256' ).update( t ).digest( 'base64' ) }`;
const script = `'use strict';\n( () => {\n${ [ 'noyau/lire.js', 'noyau/texte.js', 'noyau/trames.js', 'noyau/fiche.js', 'noyau/article.js', 'noyau/roman.js', 'noyau/essai.js', 'noyau/objectif.js', 'noyau/passages.js', 'noyau/animation.js', 'noyau/tapuscrit.js', 'noyau/projet.js', 'noyau/mur.js', 'noyau/relais.js', 'fenetre/bulle.js', 'fenetre/mur.js', 'fenetre/fiche.js', 'fenetre/glisser.js', 'fenetre/documentation.js', 'fenetre/fenetre.js' ]
	.map( ( f ) => `// ${ f }\n` + lire( f ).replace( /^import [\s\S]*?;\n/gm, '' ).replace( /^export /gm, '' ) ).join( '\n' ) }\n} )();\n`;
const style = lire( 'fenetre/style.css' );
// Les dessins, signés JmS, entrent dans la page : elle reste en un seul fichier.
const page = lire( 'fenetre/index.html' )
	.replace( /src="(dessins\/\w+\.svg)"/g, ( t, f ) => `src="data:image/svg+xml;base64,${ Buffer.from( lire( `fenetre/${ f }` ) ).toString( 'base64' ) }"` )
	.replace( 'href="icone.svg"', () => `href="data:image/svg+xml;base64,${ Buffer.from( lire( 'fenetre/icone.svg' ) ).toString( 'base64' ) }"` )
	.replace( '/* STYLE */', () => style )
	.replace( '/* SCRIPT */', () => script )
	.replace( 'SOMME_STYLE', somme( style ) )
	.replace( 'SOMME_SCRIPT', somme( script ) );
writeFileSync( new URL( 'lanceur/page.html', import.meta.url ), page );
