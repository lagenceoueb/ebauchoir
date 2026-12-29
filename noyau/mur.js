/**
 * Le mur de notes, au format ouvert JSON Canvas (.canvas), celui d’Obsidian.
 *
 * Les champs inconnus sont gardés tels quels.
 */

import { parties, rubrique } from './article.js';
import { intituler, lireChapitre } from './roman.js';
import { citations } from './essai.js';

const COTES = { top: [ 0, -1 ], right: [ 1, 0 ], bottom: [ 0, 1 ], left: [ -1, 0 ] };

/**
 * Lit un mur.
 *
 * @param {string} brut Contenu du fichier.
 * @return {{nodes: Object[], edges: Object[]}} Mur.
 */
export function lireMur( brut ) {
	const mur = brut.trim() ? JSON.parse( brut ) : {};
	if ( ! mur || typeof mur !== 'object' || Array.isArray( mur ) || ! Array.isArray( mur.nodes ?? [] ) || ! Array.isArray( mur.edges ?? [] ) ) {
		throw new SyntaxError( 'format de tableau inconnu' );
	}
	mur.nodes ??= [];
	mur.edges ??= [];
	return mur;
}

export const ecrireMur = ( mur ) => JSON.stringify( mur, null, '\t' );

export function nouvelId() {
	return Array.from( crypto.getRandomValues( new Uint8Array( 8 ) ), ( o ) => o.toString( 16 ).padStart( 2, '0' ) ).join( '' );
}

const centre = ( n ) => [ n.x + n.width / 2, n.y + n.height / 2 ];

function coteVers( n, autre ) {
	const [ ax, ay ] = centre( n );
	const [ bx, by ] = centre( autre );
	if ( Math.abs( bx - ax ) * n.height > Math.abs( by - ay ) * n.width ) {
		return bx > ax ? 'right' : 'left';
	}
	return by > ay ? 'bottom' : 'top';
}

/**
 * Choisit les côtés d’un nouveau lien.
 */
export function relier( a, b ) {
	return { id: nouvelId(), fromNode: a.id, fromSide: coteVers( a, b ), toNode: b.id, toSide: coteVers( b, a ) };
}

/**
 * Trace un lien entre deux cartes.
 *
 * @param {Object} lien Lien du mur.
 * @param {Object} a    Carte de départ.
 * @param {Object} b    Carte d’arrivée.
 * @return {{d: string, x: number, y: number}} Tracé SVG, et milieu pour l’étiquette.
 */
export function tracer( lien, a, b ) {
	const point = ( n, autre, cote ) => {
		const [ dx, dy ] = COTES[ cote ] ?? COTES[ coteVers( n, autre ) ];
		const [ cx, cy ] = centre( n );
		return [ cx + dx * n.width / 2, cy + dy * n.height / 2, dx, dy ];
	};
	const [ x1, y1, dx1, dy1 ] = point( a, b, lien.fromSide );
	const [ x2, y2, dx2, dy2 ] = point( b, a, lien.toSide );
	const force = Math.min( 220, Math.hypot( x2 - x1, y2 - y1 ) / 2 );
	const [ x3, y3, x4, y4 ] = [ x1 + dx1 * force, y1 + dy1 * force, x2 + dx2 * force, y2 + dy2 * force ];
	return {
		d: `M${ x1 } ${ y1 }C${ x3 } ${ y3 } ${ x4 } ${ y4 } ${ x2 } ${ y2 }`,
		x: ( x1 + 3 * x3 + 3 * x4 + x2 ) / 8,
		y: ( y1 + 3 * y3 + 3 * y4 + y2 ) / 8,
	};
}

export function etendue( nodes ) {
	if ( ! nodes.length ) {
		return { x: 0, y: 0, width: 800, height: 500 };
	}
	const x = Math.min( ...nodes.map( ( n ) => n.x ) );
	const y = Math.min( ...nodes.map( ( n ) => n.y ) );
	return { x, y, width: Math.max( ...nodes.map( ( n ) => n.x + n.width ) ) - x, height: Math.max( ...nodes.map( ( n ) => n.y + n.height ) ) - y };
}

/**
 * Donne les cartes posées dans un groupe. Déplacer le groupe les emporte.
 */
export function contenu( mur, groupe ) {
	return mur.nodes.filter( ( n ) => n !== groupe && n.x >= groupe.x && n.y >= groupe.y
		&& n.x + n.width <= groupe.x + groupe.width && n.y + n.height <= groupe.y + groupe.height );
}

/**
 * Retrouve un fichier du mur dans le dossier ouvert.
 *
 * Obsidian écrit le chemin depuis la racine du coffre. Le dossier ouvert est plus bas :
 * on garde la fin du chemin qui existe vraiment.
 *
 * @param {string}   chemin   Chemin écrit dans le mur.
 * @param {string[]} fichiers Chemins du dossier ouvert.
 * @return {?{fichier: string, prefixe: string}} Fichier trouvé et début du chemin.
 */
export function situer( chemin, fichiers ) {
	const parties = chemin.split( '/' );
	for ( let i = 0; i < parties.length; i++ ) {
		const fin = parties.slice( i ).join( '/' );
		const trouve = fichiers.find( ( f ) => f.normalize() === fin.normalize() );
		if ( trouve ) {
			return { fichier: trouve, prefixe: chemin.slice( 0, chemin.length - fin.length ) };
		}
	}
	return null;
}

const ETATS_FAIT = { sourcé: '5', 'à vérifier': '3', 'à trancher': '1' };
const EFFETS = { appuie: '4', nuance: '3', contredit: '1' };
const TEINTES_RECHERCHE = { répondue: '4', 'en cours': '3', 'sans réponse': '1' };
const TEINTES_DESSIN = { existe: '4', dessiné: '4', assemblé: '5', 'à dessiner': '3' };
const couleurDe = ( table, v ) => table[ String( v || '' ).trim().toLowerCase() ];

/**
 * Dresse la liste de ce que le mur doit montrer : une carte ou un lien par élément du texte.
 *
 * Une carte a une clé stable, une place de départ près d’une autre (« pres », « dx », « dy ») et un sens de recherche.
 *
 * @param {Projet} projet Texte ouvert.
 * @return {Promise<{cartes: Object[], liens: Object[]}>} Cartes et liens attendus.
 */
export async function recenser( projet ) {
	const cartes = new Map();
	const liens = [];
	const texte = ( cle, contenuTexte, color, place ) => cartes.set( cle, { cle, type: 'text', text: contenuTexte, color, width: 300, height: 120, ...place } );
	const fichier = ( cle, chemin, color, place ) => cartes.has( cle ) || cartes.set( cle, { cle, type: 'file', file: chemin, color, width: 300, height: 140, ...place } );
	const lier = ( de, vers, props = {}, genre = 'lien' ) => liens.push( { cle: `${ genre }:${ de }>${ vers }`, de, vers, props } );
	// Une note du texte se nomme depuis son dossier, une note d’ailleurs depuis la racine du coffre.
	const note = ( { chemin, etat }, place ) => {
		const dedans = projet.dansTexte( chemin );
		const cle = `note:${ dedans ?? `/${ chemin }` }`.normalize();
		fichier( cle, dedans ?? chemin, couleurDe( ETATS_FAIT, etat ), { ailleurs: dedans === null, height: 160, ...place } );
		return cle;
	};
	const duTexte = { pres: 'titre', dx: projet.article ? 760 : 640, dy: 0, sens: 'droite' };

	if ( projet.article ) {
		const these = rubrique( projet.fiche, 'La thèse' );
		texte( 'titre', `# ${ projet.titre }\n\n${ projet.fond ? 'Recherches : vert, répondue ; jaune, en cours ; rouge, sans réponse. ' : '' }Sources : vert, elle appuie ; jaune, elle nuance ; rouge, elle contredit.`, undefined, { width: 680, height: 110, dy: -400 } );
		texte( 'these', `**Thèse**\n\n${ these || 'À décider' }`, these ? '6' : '1', { width: 680, height: 180, pres: 'titre', dy: 160 } );
		fichier( 'article', 'Article.md', undefined, { width: 680, height: 420, pres: 'these', dy: 240 } );
		lier( 'these', 'article', { toEnd: 'none' } );
		const vues = new Map();
		let precedente = null;
		for ( const p of parties( projet.scenes[ 0 ].corps ).filter( ( x ) => x.niveau ) ) {
			const rang = ( vues.get( p.titre ) ?? 0 ) + 1;
			vues.set( p.titre, rang );
			const cle = `partie:${ p.titre }${ rang > 1 ? `#${ rang }` : '' }`;
			texte( cle, `**${ p.titre }**`, undefined, precedente ? { height: 90, pres: precedente, dy: 130 } : { height: 90, pres: 'article', dx: -380 } );
			lier( precedente ?? 'article', cle, {}, 'suite' );
			precedente = cle;
		}
		// Chaque recherche rejoint l’article, chaque source la recherche qu’elle sert.
		const servies = new Map();
		for ( const r of projet.fiches ) {
			const cle = `recherche:${ r.nom.slice( 1 ) }`.normalize();
			fichier( cle, r.nom.slice( 1 ), couleurDe( TEINTES_RECHERCHE, r.p.etat ), { width: 320, height: 200, pres: 'article', dy: 540, sens: 'rang' } );
			lier( cle, 'article' );
			for ( const nom of projet.sourcesDe( r ) ) {
				servies.set( nom, [ ...( servies.get( nom ) ?? [] ), cle ] );
			}
		}
		for ( const s of await projet.sources() ) {
			const cle = `source:${ s.nom }`.normalize();
			const recherches = servies.get( s.titre.normalize() ) ?? [];
			const effet = String( s.p.effet || '' );
			const color = couleurDe( EFFETS, effet.split( /[\s,.:]/ )[ 0 ] );
			fichier( cle, `Sources/${ s.nom }`, color, { width: 320, height: 200, ...( recherches.length ? { pres: recherches[ 0 ], dy: 260 } : { pres: 'article', dy: 540, sens: 'rang' } ) } );
			for ( const r of recherches ) {
				lier( cle, r, { color, label: color && effet.slice( 0, 60 ) } );
			}
			if ( color && ! recherches.length ) {
				lier( cle, 'article', { color, label: effet.slice( 0, 60 ) } );
			}
		}
	} else {
		texte( 'titre', `# ${ projet.titre }\n\n${ projet.essai ? 'Vert : l’idée d’une section. Rouge : à trancher. Sources : vert, elle appuie ; jaune, elle nuance ; rouge, elle contredit.' : `${ projet.roman ? 'Vert, orange et violet' : 'Vert et orange' } : les fils. Rouge : à trancher. Bleu : fait sourcé. Jaune : à vérifier.${ projet.animation ? ' Dessins : jaune, à dessiner ; vert, prêt ; bleu, assemblé.' : '' }` }`, undefined, { width: 600, height: 150, dy: -260 } );
		const { roman, essai } = projet;
		const chapitres = new Map( projet.parChapitres ? projet.chapitres.filter( ( c ) => c.valeur ).map( ( c ) => [ c.cle, c ] ) : [] );
		const fils = essai ? [ [ 'a_trancher', 'À trancher', '1', -180 ], [ 'idee', 'Idée', '4', 170 ] ] : [ [ 'a_trancher', 'À trancher', '1', -180 ], [ 'fil_1', 'Fil 1', '4', 170 ], [ 'fil_2', 'Fil 2', '2', 320 ], ...( roman ? [ [ 'fil_3', 'Fil 3', '6', 470 ] ] : [] ) ];
		const bas = roman ? 480 : essai ? 180 : 330;
		if ( essai ) {
			const these = rubrique( projet.fiche, 'La thèse' );
			texte( 'these', `**Thèse**\n\n${ these || 'À décider' }`, these ? '6' : '1', { width: 600, height: 160, pres: 'titre', dy: 180 } );
		}
		let precedente = null;
		let chapitre = null;
		for ( const s of [ ...projet.placees, ...projet.sansPlace ] ) {
			const nom = s.nom.normalize();
			const cle = `scene:${ nom }`;
			const sien = s.ordre !== null && chapitres.get( lireChapitre( s.p.chapitre ).cle );
			if ( sien && sien !== chapitre ) {
				// Chaque chapitre ouvre un étage du mur.
				const carte = `chapitre:${ sien.cle }`;
				texte( carte, `## ${ intituler( sien ) }`, undefined, { pres: chapitre && `chapitre:${ chapitre.cle }`, dy: 800, haut: 180, bas, nouveauRang: true, marge: 200, scenes: sien.scenes.map( ( x ) => x.nom.normalize() ) } );
				if ( chapitre ) {
					lier( `chapitre:${ chapitre.cle }`, carte, {}, 'suite' );
				}
				precedente = carte;
			} else if ( chapitre && ! sien ) {
				precedente = null;
			}
			chapitre = sien || null;
			const rang = ( s.ordre === null ? projet.sansPlace : projet.placees ).indexOf( s );
			fichier( cle, projet.cheminScene( s.nom ), undefined, sien
				? { pres: precedente, dx: 380, haut: 180, bas, sens: 'droite', etage: `chapitre:${ sien.cle }` }
				: { pres: precedente, dx: 380, haut: 180, bas, nouveauRang: rang % PAR_RANG === 0 } );
			for ( const [ propriete, titre, color, dy ] of fils ) {
				const v = [].concat( s.p[ propriete ] || [] ).join( '\n' ).trim();
				if ( v ) {
					texte( `${ propriete }:${ nom }`, `**${ titre }**\n\n${ v }`, color, { pres: cle, dy, height: dy < 0 ? 140 : 120 } );
				}
			}
			if ( cartes.has( `a_trancher:${ nom }` ) ) {
				lier( `a_trancher:${ nom }`, cle, { toEnd: 'none', color: '1' } );
			}
			if ( s.p.dossier?.length ) {
				for ( const d of ( await projet.documents( s ) ).filter( ( x ) => x.chemin ) ) {
					lier( note( d, { pres: cle, dy: bas + 140 } ), cle, { toEnd: 'none' } );
				}
			}
			if ( s.ordre !== null && precedente ) {
				lier( precedente, cle, {}, 'suite' );
			}
			precedente = cle;
		}
		for ( const s of essai ? await projet.sources() : [] ) {
			const cle = `source:${ s.nom }`.normalize();
			const color = couleurDe( EFFETS, String( s.p.effet || '' ).split( /[\s,.:]/ )[ 0 ] );
			const citent = projet.placees.filter( ( x ) => citations( x.corps ).includes( s.titre.normalize() ) ).map( ( x ) => `scene:${ x.nom.normalize() }` );
			fichier( cle, `Sources/${ s.nom }`, color, citent.length ? { pres: citent[ 0 ], dy: bas + 140, height: 160 } : { ...duTexte, height: 160 } );
			for ( const c of citent ) {
				lier( cle, c, { color } );
			}
		}
		// Un dessin se pose sous la scène qui s’en sert.
		const dessines = new Set();
		for ( const s of projet.animation ? projet.scenes : [] ) {
			for ( const d of projet.dessinsDe( s ).filter( ( x ) => ! dessines.has( x ) ) ) {
				const cle = `dessin:${ d.nom.slice( 1 ) }`.normalize();
				dessines.add( d );
				fichier( cle, d.nom.slice( 1 ), couleurDe( TEINTES_DESSIN, d.p.etat ), { height: 160, pres: `scene:${ s.nom.normalize() }`, dy: bas + 140 } );
				lier( cle, `scene:${ s.nom.normalize() }`, { toEnd: 'none' } );
			}
		}
		for ( const d of projet.fichesDe( 'Dessins' ).filter( ( x ) => ! dessines.has( x ) ) ) {
			fichier( `dessin:${ d.nom.slice( 1 ) }`.normalize(), d.nom.slice( 1 ), couleurDe( TEINTES_DESSIN, d.p.etat ), { ...duTexte, height: 160 } );
		}
		for ( const f of projet.fiches.filter( ( x ) => ! x.nom.startsWith( '/Dessins/' ) ) ) {
			note( { chemin: projet.dansCoffre( f.nom.slice( 1 ) ) }, duTexte );
		}
		for ( const d of await projet.faits() ) {
			note( d, duTexte );
		}
	}
	// Dans un article ou un essai, les passages d’une source se posent sous elle. Ailleurs, « faits » les a déjà donnés.
	for ( const n of projet.avecSources ? await projet.passages() : [] ) {
		const source = `source:${ n.document.split( '/' ).at( -1 ) }.md`.normalize();
		const cle = `passages:${ n.nom }`.normalize();
		const liee = cartes.has( source );
		fichier( cle, `Sources/${ n.nom }`, undefined, { height: 160, ...( liee ? { pres: source, dy: 240 } : duTexte ) } );
		if ( liee ) {
			lier( source, cle, { toEnd: 'none' } );
		}
	}
	const fiche = projet.nomFiche && projet.trouver( projet.nomFiche );
	if ( fiche?.p.documentation?.length ) {
		for ( const d of ( await projet.documents( fiche, 'documentation' ) ).filter( ( x ) => x.chemin ) ) {
			note( d, duTexte );
		}
	}
	return { cartes: [ ...cartes.values() ], liens };
}

const PAR_RANG = 6;

/* Ce que coûte un écart d’une case, selon le sens où l’on préfère chercher. */
const ECARTS = {
	bas: ( i, j ) => Math.abs( i ) * 1.5 + ( j < 0 ? -3 * j : j ),
	droite: ( i, j ) => ( i < 0 ? -3 * i : i ) + ( j > 0 ? 4 * j : -1.5 * j ),
	rang: ( i, j ) => ( i < 0 ? -3 * i : i ) + ( j < 0 ? -9 * j : 4 * j ),
};
const CASES = Array.from( { length: 17 * 17 }, ( _, n ) => [ n % 17 - 8, Math.floor( n / 17 ) - 8 ] );

/* Cherche la place libre la plus proche de celle que l’on voudrait. */
function placeLibre( mur, carte, x, y, ancre ) {
	const [ haut, bas ] = [ carte.haut ?? 0, carte.bas ?? 0 ];
	const genes = mur.nodes.filter( ( n ) => n.type !== 'group' || ! ancre || ! contenu( mur, n ).includes( ancre ) );
	const libre = ( px, py ) => ! genes.some( ( n ) => px < n.x + n.width + 20 && px + carte.width + 20 > n.x && py - haut < n.y + n.height + 20 && py + carte.height + bas + 20 > n.y );
	const cout = ECARTS[ carte.sens ?? 'bas' ];
	const [ pasX, pasY ] = [ carte.width + 80, haut + carte.height + bas + 30 ];
	for ( const [ i, j ] of [ ...CASES ].sort( ( a, b ) => cout( ...a ) - cout( ...b ) ) ) {
		if ( libre( x + i * pasX, y + j * pasY ) ) {
			return { x: x + i * pasX, y: y + j * pasY };
		}
	}
	const e = etendue( mur.nodes );
	return { x: e.x, y: e.y + e.height + 60 + haut };
}

const vide = () => ( { cartes: {}, liens: {} } );
const egal = ( a, b ) => ( a ?? '' ) === ( b ?? '' );
const enPlace = ( n, s ) => n.x === s.x && n.y === s.y;

/**
 * Fait suivre au mur ce qui a changé dans le texte.
 *
 * « suivi » garde, pour chaque élément, sa carte et l’état où l’outil l’a laissée. Une carte retirée du mur y reste
 * connue : elle ne revient pas. Une carte modifiée ailleurs n’est plus touchée.
 *
 * @param {Object}  mur      Mur, modifié sur place.
 * @param {Object}  attendu  Résultat de « recenser ».
 * @param {Object}  suivi    Suivi, modifié sur place.
 * @param {string}  prefixe  Début des chemins, si le mur n’en montre aucun.
 * @param {boolean} adopter  Prend le mur comme il est : ce qui n’y figure pas reste absent.
 * @return {{ajouts: Object[], liens: Object[], changes: Object[], retraits: string[]}} Ce qui a changé sur le mur.
 */
export function suivre( mur, attendu, suivi, prefixe, adopter = false ) {
	Object.assign( suivi, { ...vide(), ...suivi } );
	const delta = { ajouts: [], liens: [], changes: [], retraits: [] };
	const parId = new Map( [ ...mur.nodes, ...mur.edges ].map( ( o ) => [ o.id, o ] ) );
	const attendues = new Map( attendu.cartes.map( ( c ) => [ c.cle, c ] ) );
	const nfc = ( t ) => t.normalize();
	const fin = ( n, c ) => nfc( n.file ) === nfc( c.file ) || nfc( n.file ).endsWith( `/${ nfc( c.file ) }` );
	for ( const c of attendu.cartes.filter( ( x ) => x.type === 'file' && ! x.ailleurs ) ) {
		const n = mur.nodes.find( ( x ) => x.type === 'file' && fin( x, c ) );
		if ( n ) {
			prefixe = n.file.slice( 0, n.file.length - c.file.length );
			break;
		}
	}
	const changer = ( o, champs ) => {
		Object.assign( o, champs );
		Object.keys( champs ).filter( ( k ) => champs[ k ] === undefined ).forEach( ( k ) => delete o[ k ] );
		delta.changes.push( { id: o.id, champs } );
	};
	const photo = ( { id, x, y, width, height, text, color, label } ) => ( { id, x, y, width, height, text, color, label } );
	const ajouter = ( liste, o ) => {
		Object.keys( o ).filter( ( k ) => o[ k ] === undefined ).forEach( ( k ) => delete o[ k ] );
		liste.push( o );
		parId.set( o.id, o );
		return o;
	};

	// Un intertitre renommé garde sa carte.
	const partie = ( cle ) => cle.startsWith( 'partie:' );
	const parties1 = Object.keys( suivi.cartes ).filter( ( cle ) => partie( cle ) && ! attendues.has( cle ) );
	const parties2 = [ ...attendues.keys() ].filter( ( cle ) => partie( cle ) && ! suivi.cartes[ cle ] );
	parties1.slice( 0, parties2.length ).forEach( ( cle, i ) => {
		suivi.cartes[ parties2[ i ] ] = suivi.cartes[ cle ];
		delete suivi.cartes[ cle ];
	} );

	// Un chapitre se reconnaît à ses scènes : renommé ou renuméroté, il garde sa carte et son étage.
	const chapitres = Object.entries( suivi.cartes ).filter( ( [ cle ] ) => cle.startsWith( 'chapitre:' ) );
	chapitres.forEach( ( [ cle ] ) => delete suivi.cartes[ cle ] );
	const paires = attendu.cartes.filter( ( c ) => c.scenes ).flatMap( ( c ) => chapitres.map( ( [ cle, s ] ) => [ c.cle, s, c.scenes.filter( ( x ) => s.scenes?.includes( x ) ).length + ( cle === c.cle ? .5 : 0 ) ] ) );
	for ( const [ cle, s, commun ] of paires.sort( ( a, b ) => b[ 2 ] - a[ 2 ] ) ) {
		if ( commun && ! suivi.cartes[ cle ] && ! Object.values( suivi.cartes ).includes( s ) ) {
			suivi.cartes[ cle ] = s;
		}
	}
	chapitres.filter( ( [ , s ] ) => ! Object.values( suivi.cartes ).includes( s ) ).forEach( ( [ , s ], i ) => {
		suivi.cartes[ `chapitre:parti:${ i }` ] = s;
	} );

	for ( const c of attendu.cartes ) {
		let connue = suivi.cartes[ c.cle ];
		let n = connue && parId.get( connue.id );
		if ( ! n ) {
			const prises = new Set( Object.values( suivi.cartes ).map( ( s ) => s.id ) );
			n = mur.nodes.find( ( x ) => ! prises.has( x.id ) && x.type === c.type && ( c.type === 'text' ? x.text === c.text : c.ailleurs ? nfc( x.file ) === nfc( c.file ) : nfc( x.file ) === nfc( prefixe + c.file ) ) );
			if ( n ) {
				connue = suivi.cartes[ c.cle ] = { ...photo( n ), adoptee: true, voulu: [ c.text, c.color ] };
			} else if ( adopter ) {
				suivi.cartes[ c.cle ] = { id: null, texte: c.text };
				continue;
			} else if ( connue && ( connue.id || egal( connue.texte, c.text ) ) ) {
				// Retirée par l’auteur, ou absente depuis le début et inchangée : elle reste absente.
				continue;
			}
		}
		if ( ! n ) {
			const vue = suivi.cartes[ c.pres ];
			const ancre = vue && parId.get( vue.id );
			let [ x, y ] = [ ( ancre?.x ?? 0 ) + ( c.dx ?? 0 ), ( ancre?.y ?? 0 ) + ( c.dy ?? 0 ) ];
			if ( c.nouveauRang && mur.nodes.length && ( ! ancre || ( ancre.x === vue.x && ancre.y === vue.y && ! vue.adoptee ) ) ) {
				const e = etendue( mur.nodes );
				[ x, y ] = [ e.x, e.y + e.height + 110 + ( c.marge ?? 0 ) + c.haut ];
			}
			n = ajouter( mur.nodes, {
				id: nouvelId(), ...placeLibre( mur, c, x, y, ancre ), width: c.width, height: c.height, type: c.type,
				...( c.type === 'text' ? { text: c.text } : { file: c.ailleurs ? c.file : prefixe + c.file } ), color: c.color,
			} );
			delta.ajouts.push( n );
			suivi.cartes[ c.cle ] = { ...photo( n ), voulu: [ c.text, c.color ] };
			continue;
		}
		const etage = suivi.cartes[ c.etage ]?.id;
		if ( etage && connue.etage && connue.etage !== etage && ! connue.adoptee && enPlace( n, connue ) ) {
			// Une scène passée dans un autre chapitre change d’étage avec ses cartes, si l’auteur ne l’a pas déplacée.
			const suite = attendu.cartes.filter( ( x ) => x.pres === c.cle && ! x.etage ).map( ( x ) => [ suivi.cartes[ x.cle ], parId.get( suivi.cartes[ x.cle ]?.id ) ] ).filter( ( [ s, o ] ) => o && ! s.adoptee && enPlace( o, s ) );
			const vue = suivi.cartes[ c.pres ];
			const ancre = parId.get( vue?.id ) ?? parId.get( etage );
			if ( ancre ) {
				const partants = new Set( [ n, ...suite.map( ( [ , o ] ) => o ) ] );
				const but = placeLibre( { ...mur, nodes: mur.nodes.filter( ( o ) => ! partants.has( o ) ) }, { ...c, width: n.width, height: n.height }, ancre.x + ( c.dx ?? 0 ), ancre.y + ( c.dy ?? 0 ), ancre );
				const [ dx, dy ] = [ but.x - n.x, but.y - n.y ];
				for ( const [ s, o ] of [ [ connue, n ], ...suite ] ) {
					changer( o, { x: o.x + dx, y: o.y + dy } );
					Object.assign( s, { x: o.x, y: o.y } );
				}
			}
		}
		[ 'text', 'color' ].forEach( ( champ, i ) => {
			if ( ! egal( c[ champ ], connue.voulu[ i ] ) ) {
				if ( egal( n[ champ ], connue[ champ ] ) ) {
					changer( n, { [ champ ]: c[ champ ] } );
					connue[ champ ] = c[ champ ];
				}
				connue.voulu[ i ] = c[ champ ];
			}
		} );
	}

	for ( const c of attendu.cartes ) {
		const s = suivi.cartes[ c.cle ];
		if ( c.scenes ) {
			s.scenes = c.scenes;
		}
		if ( c.etage ) {
			s.etage = suivi.cartes[ c.etage ]?.id;
		}
	}

	const attendus = new Map( attendu.liens.map( ( l ) => [ l.cle, l ] ) );
	const retirer = ( liste, id ) => {
		delta.retraits.push( id );
		mur[ liste ] = mur[ liste ].filter( ( o ) => o.id !== id );
		parId.delete( id );
	};
	const lienIntact = ( l, s ) => l && ! s.adopte && l.fromNode === s.de && l.toNode === s.vers && egal( l.label, s.label ) && egal( l.color, s.color );
	for ( const [ cle, s ] of Object.entries( suivi.liens ) ) {
		const l = attendus.get( cle );
		// Un chapitre renuméroté change de carte sous le même nom : son ancien lien ne vaut plus.
		const autre = l && s.de && ! s.adopte && ( suivi.cartes[ l.de ]?.id !== s.de || suivi.cartes[ l.vers ]?.id !== s.vers );
		if ( ! l || autre ) {
			if ( lienIntact( parId.get( s.id ), s ) ) {
				retirer( 'edges', s.id );
			}
			delete suivi.liens[ cle ];
		}
	}
	// Un fil effacé ou un point tranché quitte le mur, si sa carte est restée comme l’outil l’a posée.
	for ( const [ cle, s ] of Object.entries( suivi.cartes ) ) {
		if ( attendues.has( cle ) ) {
			continue;
		}
		const n = parId.get( s.id );
		if ( n?.type === 'text' && ! s.adoptee && [ 'x', 'y', 'width', 'height', 'text', 'color' ].every( ( k ) => egal( n[ k ], s[ k ] ) )
			&& ! mur.edges.some( ( l ) => l.fromNode === n.id || l.toNode === n.id ) ) {
			retirer( 'nodes', n.id );
		}
		delete suivi.cartes[ cle ];
	}
	for ( const l of attendu.liens ) {
		const [ a, b ] = [ l.de, l.vers ].map( ( cle ) => parId.get( suivi.cartes[ cle ]?.id ) );
		if ( ! a || ! b ) {
			delete suivi.liens[ l.cle ];
			continue;
		}
		const connu = suivi.liens[ l.cle ];
		let e = connu && parId.get( connu.id );
		if ( ! e ) {
			e = mur.edges.find( ( x ) => ( x.fromNode === a.id && x.toNode === b.id ) || ( x.fromNode === b.id && x.toNode === a.id ) );
			if ( e ) {
				suivi.liens[ l.cle ] = { id: e.id, adopte: true, de: e.fromNode, vers: e.toNode, color: e.color, label: e.label };
			} else if ( adopter ) {
				suivi.liens[ l.cle ] = { id: null };
			} else if ( ! connu ) {
				e = ajouter( mur.edges, { ...relier( a, b ), ...l.props } );
				delta.liens.push( e );
				suivi.liens[ l.cle ] = { id: e.id, de: a.id, vers: b.id, color: e.color, label: e.label };
			}
		} else if ( lienIntact( e, connu ) && ! ( egal( e.color, l.props.color ) && egal( e.label, l.props.label ) ) ) {
			changer( e, { color: l.props.color, label: l.props.label } );
			Object.assign( connu, { color: l.props.color, label: l.props.label } );
		}
	}
	return delta;
}

export const aChange = ( d ) => Boolean( d.ajouts.length || d.liens.length || d.changes.length || d.retraits.length );

/**
 * Rejoue un changement de l’outil sur un état plus ancien du mur : « Annuler » ne défait que les gestes de l’auteur.
 */
export function rejouer( mur, { ajouts, liens, changes, retraits } ) {
	const partis = new Set( retraits );
	mur.nodes = [ ...mur.nodes, ...structuredClone( ajouts ) ].filter( ( n ) => ! partis.has( n.id ) );
	mur.edges = [ ...mur.edges, ...structuredClone( liens ) ].filter( ( l ) => ! partis.has( l.id ) );
	for ( const { id, champs } of changes ) {
		const o = [ ...mur.nodes, ...mur.edges ].find( ( x ) => x.id === id );
		if ( o ) {
			Object.assign( o, champs );
			Object.keys( champs ).filter( ( k ) => champs[ k ] === undefined ).forEach( ( k ) => delete o[ k ] );
		}
	}
	return mur;
}

/**
 * Les éléments du texte qui n’ont pas de carte sur ce mur.
 */
export function manquants( mur, suivi ) {
	const ids = new Set( mur.nodes.map( ( n ) => n.id ) );
	return Object.keys( suivi?.cartes ?? {} ).filter( ( cle ) => cle !== 'titre' && ! ids.has( suivi.cartes[ cle ].id ) );
}
