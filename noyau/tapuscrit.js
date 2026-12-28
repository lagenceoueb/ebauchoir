/**
 * Fabrique un tapuscrit DOCX, sans bibliothèque.
 */
import { blocs, compter, portions, typographier } from './texte.js';

const encodeur = new TextEncoder();
const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
const R = 'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
const DEBUT = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const cm = ( n ) => Math.round( n * 566.93 );

const TABLE_CRC = Uint32Array.from( { length: 256 }, ( _, n ) => {
	let c = n;
	for ( let k = 0; k < 8; k++ ) {
		c = c & 1 ? 0xedb88320 ^ ( c >>> 1 ) : c >>> 1;
	}
	return c >>> 0;
} );

function crc32( octets ) {
	let c = 0xffffffff;
	for ( const o of octets ) {
		c = TABLE_CRC[ ( c ^ o ) & 0xff ] ^ ( c >>> 8 );
	}
	return ( c ^ 0xffffffff ) >>> 0;
}

/**
 * Range des fichiers dans une archive ZIP sans compression.
 *
 * @param {Object<string, string>} fichiers Noms et contenus.
 * @return {Uint8Array} Archive.
 */
export function archiver( fichiers ) {
	const morceaux = [];
	const index = [];
	let position = 0;
	const entree = ( signature, champs, nom ) => {
		const taille = champs.reduce( ( s, c ) => s + c[ 0 ], 4 );
		const vue = new DataView( new ArrayBuffer( taille ) );
		vue.setUint32( 0, signature, true );
		let p = 4;
		for ( const [ n, v ] of champs ) {
			if ( n === 2 ) {
				vue.setUint16( p, v, true );
			} else {
				vue.setUint32( p, v, true );
			}
			p += n;
		}
		return [ new Uint8Array( vue.buffer ), nom ];
	};
	for ( const [ nom, contenu ] of Object.entries( fichiers ) ) {
		const n = encodeur.encode( nom );
		const c = encodeur.encode( contenu );
		// Version, drapeau UTF-8, sans compression, heure, date (1er janvier 1980), puis tailles.
		const commun = [ [ 2, 20 ], [ 2, 0x0800 ], [ 2, 0 ], [ 2, 0 ], [ 2, 33 ], [ 4, crc32( c ) ], [ 4, c.length ], [ 4, c.length ], [ 2, n.length ], [ 2, 0 ] ];
		const local = entree( 0x04034b50, commun, n );
		index.push( entree( 0x02014b50, [ [ 2, 20 ], ...commun, [ 2, 0 ], [ 2, 0 ], [ 2, 0 ], [ 4, 0 ], [ 4, position ] ], n ) );
		morceaux.push( ...local, c );
		position += local[ 0 ].length + n.length + c.length;
	}
	const central = index.flat();
	const taille = central.reduce( ( s, m ) => s + m.length, 0 );
	const fin = entree( 0x06054b50, [ [ 2, 0 ], [ 2, 0 ], [ 2, index.length ], [ 2, index.length ], [ 4, taille ], [ 4, position ], [ 2, 0 ] ], new Uint8Array() );
	const tout = [ ...morceaux, ...central, ...fin ];
	const resultat = new Uint8Array( tout.reduce( ( s, m ) => s + m.length, 0 ) );
	let p = 0;
	for ( const m of tout ) {
		resultat.set( m, p );
		p += m.length;
	}
	return resultat;
}

const echapper = ( t ) => t
	// Caractères de contrôle interdits en XML.
	.replace( /[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '' )
	.replace( /&/g, '&amp;' ).replace( /</g, '&lt;' ).replace( />/g, '&gt;' ).replace( /"/g, '&quot;' );

/* « appeler » reçoit le texte d’une note et rend son numéro. */
function suites( liste, appeler ) {
	return liste.map( ( { t, i, g, note } ) => {
		if ( note !== undefined ) {
			return appeler ? `<w:r><w:rPr><w:rStyle w:val="AppelNote"/></w:rPr><w:footnoteReference w:id="${ appeler( note ) }"/></w:r>` : '';
		}
		const style = ( g ? '<w:b/>' : '' ) + ( i ? '<w:i/>' : '' );
		return `<w:r>${ style ? `<w:rPr>${ style }</w:rPr>` : '' }<w:t xml:space="preserve">${ echapper( t ) }</w:t></w:r>`;
	} ).join( '' );
}

const paragraphe = ( style, contenu, mise = '' ) => `<w:p><w:pPr><w:pStyle w:val="${ style }"/>${ mise }</w:pPr>${ contenu }</w:p>`;
const champ = ( code ) => [ 'begin', null, 'separate', '1', 'end' ].map( ( e ) => {
	if ( e === null ) {
		return `<w:r><w:instrText xml:space="preserve"> ${ code } </w:instrText></w:r>`;
	}
	return e === '1' ? '<w:r><w:t>1</w:t></w:r>' : `<w:r><w:fldChar w:fldCharType="${ e }"/></w:r>`;
} ).join( '' );

function styles( { police, corps, interligne } ) {
	const ligne = Math.round( interligne * 240 );
	const style = ( id, nom, p, r = '' ) => `<w:style w:type="paragraph" w:styleId="${ id }"${ id === 'Normal' ? ' w:default="1"' : '' }><w:name w:val="${ nom }"/>${ id === 'Normal' ? '' : '<w:basedOn w:val="Normal"/>' }<w:qFormat/><w:pPr>${ p }</w:pPr>${ r ? `<w:rPr>${ r }</w:rPr>` : '' }</w:style>`;
	return `${ DEBUT }<w:styles ${ W }><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="${ police }" w:hAnsi="${ police }" w:cs="${ police }" w:eastAsia="${ police }"/><w:sz w:val="${ corps * 2 }"/><w:szCs w:val="${ corps * 2 }"/><w:lang w:val="fr-FR"/></w:rPr></w:rPrDefault></w:docDefaults>`
		+ style( 'Normal', 'Normal', `<w:widowControl/><w:spacing w:before="0" w:after="0" w:line="${ ligne }" w:lineRule="auto"/>` )
		+ style( 'Texte', 'Texte du récit', `<w:ind w:firstLine="${ cm( 1 ) }"/>` )
		+ style( 'Title', 'Title', '<w:spacing w:before="1200" w:after="240"/><w:jc w:val="center"/>', '<w:b/>' )
		+ style( 'Auteur', 'Auteur', '<w:jc w:val="center"/>' )
		+ style( 'Compte', 'Compte', '<w:spacing w:after="720"/><w:jc w:val="center"/>' )
		+ style( 'Heading1', 'heading 1', '<w:keepNext/><w:spacing w:before="240" w:after="240"/><w:jc w:val="center"/><w:outlineLvl w:val="0"/>', '<w:b/>' )
		+ style( 'Heading2', 'heading 2', '<w:keepNext/><w:spacing w:before="240" w:after="240"/><w:jc w:val="center"/><w:outlineLvl w:val="1"/>', '<w:i/>' )
		+ style( 'Separation', 'Séparation', '<w:keepNext/><w:jc w:val="center"/>' )
		+ style( 'Biblio', 'Bibliographie', `<w:spacing w:after="120"/><w:ind w:left="${ cm( 1 ) }" w:hanging="${ cm( 1 ) }"/>` )
		+ style( 'FootnoteText', 'footnote text', '<w:spacing w:line="240" w:lineRule="auto"/>', '<w:sz w:val="20"/><w:szCs w:val="20"/>' )
		+ '<w:style w:type="character" w:styleId="AppelNote"><w:name w:val="footnote reference"/><w:rPr><w:vertAlign w:val="superscript"/></w:rPr></w:style>'
		+ style( 'Header', 'header', '<w:spacing w:line="240" w:lineRule="auto"/><w:jc w:val="right"/>' )
		+ style( 'Footer', 'footer', '<w:spacing w:line="240" w:lineRule="auto"/><w:jc w:val="center"/>' )
		+ '</w:styles>';
}

/* Un chapitre commence sur une page neuve. Une scène sans chapitre n’a pas de titre. */
function ouvrirChapitre( { valeur, numero, titre } ) {
	const lignes = ( numero === null ? [ titre ] : [ `Chapitre ${ numero }`, titre ] ).filter( Boolean ).map( ( t ) => suites( [ { t: typographier( t ) } ] ) );
	return paragraphe( valeur ? 'Heading1' : 'Separation', lignes.join( '<w:r><w:br/></w:r>' ), '<w:pageBreakBefore/>' );
}

/**
 * Assemble des morceaux en un tapuscrit.
 *
 * @param {Array}    morceaux Textes Markdown, dans l’ordre. Dans un roman : { corps, chapitre }, où chapitre est { cle, numero, titre }.
 * @param {Object}   reglages Titre, nom, anonyme, police, corps, interligne, separation, afficherCompte. Pour un essai : « deployer », qui complète une note, et « bibliographie », liste de références.
 * @return {Uint8Array} Fichier DOCX.
 */
export function tapuscrire( morceaux, reglages ) {
	const { titre, nom = '', anonyme = false, separation = '*', afficherCompte = true, deployer: completer = ( t ) => t, bibliographie: references = [] } = reglages;
	const notes = [];
	const appeler = ( note ) => notes.push( completer( note ) );
	const enLigneDocx = ( t ) => suites( portions( typographier( t ) ) );
	const signature = anonyme ? '' : nom.trim();
	const separer = paragraphe( 'Separation', separation ? suites( [ { t: separation } ] ) : '' );
	const textes = morceaux.map( ( m ) => typeof m === 'string' ? { corps: m, chapitre: null } : m );
	// Sous un titre de chapitre, les titres d’une scène descendent d’un niveau.
	const chapitres = textes.some( ( m ) => m.chapitre?.valeur );
	let courant = null;
	const corps = textes.map( ( m ) => ( { ...m, liste: blocs( m.corps ) } ) ).filter( ( m ) => m.liste.length ).map( ( { chapitre, liste }, i ) => {
		const nouveau = chapitres && ( ! i || chapitre.cle !== courant );
		courant = chapitre?.cle;
		return ( nouveau ? ouvrirChapitre( chapitre ) : i ? separer : '' ) + liste.map( ( b ) => {
			if ( b.genre === 'separation' ) {
				return separer;
			}
			return paragraphe( b.genre === 'titre' ? ( chapitres ? 'Heading2' : 'Heading1' ) : 'Texte', suites( b.portions, appeler ) );
		} ).join( '' );
	} ).join( '' );
	const biblio = references.length ? paragraphe( 'Heading1', suites( [ { t: 'Bibliographie' } ] ), '<w:pageBreakBefore/>' ) + references.map( ( r ) => paragraphe( 'Biblio', enLigneDocx( r ) ) ).join( '' ) : '';
	const trait = ( id, genre, signe ) => `<w:footnote w:type="${ genre }" w:id="${ id }"><w:p><w:r><w:${ signe }/></w:r></w:p></w:footnote>`;
	const total = textes.map( ( m ) => compter( m.corps ) ).reduce( ( s, c ) => s + c.signes, 0 );
	const net = typographier( titre );
	const tete = paragraphe( 'Title', suites( [ { t: net } ] ) )
		+ ( signature ? paragraphe( 'Auteur', suites( [ { t: signature } ] ) ) : '' )
		+ paragraphe( 'Compte', afficherCompte ? suites( [ { t: `${ total.toLocaleString( 'fr-FR' ) } signes, espaces comprises` } ] ) : '' );
	const marge = cm( 2.5 );
	const relation = ( id, type, cible ) => `<Relationship Id="${ id }" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/${ type }" Target="${ cible }"/>`;
	const RELATIONS = 'xmlns="http://schemas.openxmlformats.org/package/2006/relationships"';
	const type = ( nomPartie, t ) => `<Override PartName="/${ nomPartie }" ContentType="application/vnd.openxmlformats-${ t }+xml"/>`;
	const mot = 'officedocument.wordprocessingml';

	return archiver( {
		'[Content_Types].xml': `${ DEBUT }<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${ type( 'word/document.xml', `${ mot }.document.main` ) }${ type( 'word/styles.xml', `${ mot }.styles` ) }${ type( 'word/header1.xml', `${ mot }.header` ) }${ type( 'word/footer1.xml', `${ mot }.footer` ) }${ notes.length ? type( 'word/footnotes.xml', `${ mot }.footnotes` ) + type( 'word/settings.xml', `${ mot }.settings` ) : '' }${ type( 'docProps/core.xml', 'package.core-properties' ) }</Types>`,
		'_rels/.rels': `${ DEBUT }<Relationships ${ RELATIONS }>${ relation( 'rId1', 'officeDocument', 'word/document.xml' ) }<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>`,
		'docProps/core.xml': `${ DEBUT }<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>${ echapper( net ) }</dc:title><dc:creator>${ echapper( signature ) }</dc:creator><dc:language>fr-FR</dc:language></cp:coreProperties>`,
		'word/_rels/document.xml.rels': `${ DEBUT }<Relationships ${ RELATIONS }>${ relation( 'rId1', 'styles', 'styles.xml' ) }${ relation( 'rId2', 'header', 'header1.xml' ) }${ relation( 'rId3', 'footer', 'footer1.xml' ) }${ notes.length ? relation( 'rId4', 'footnotes', 'footnotes.xml' ) + relation( 'rId5', 'settings', 'settings.xml' ) : '' }</Relationships>`,
		'word/styles.xml': styles( reglages ),
		'word/header1.xml': `${ DEBUT }<w:hdr ${ W }>${ paragraphe( 'Header', suites( [ { t: signature ? `${ signature }, ${ net }` : net } ] ) ) }</w:hdr>`,
		'word/footer1.xml': `${ DEBUT }<w:ftr ${ W }>${ paragraphe( 'Footer', champ( 'PAGE' ) ) }</w:ftr>`,
		...( notes.length ? {
			'word/footnotes.xml': `${ DEBUT }<w:footnotes ${ W }>${ trait( -1, 'separator', 'separator' ) }${ trait( 0, 'continuationSeparator', 'continuationSeparator' ) }${ notes.map( ( t, i ) => `<w:footnote w:id="${ i + 1 }">${ paragraphe( 'FootnoteText', `<w:r><w:rPr><w:rStyle w:val="AppelNote"/></w:rPr><w:footnoteRef/></w:r>${ suites( [ { t: ' ' } ] ) }${ enLigneDocx( t ) }` ) }</w:footnote>` ).join( '' ) }</w:footnotes>`,
			'word/settings.xml': `${ DEBUT }<w:settings ${ W }><w:footnotePr><w:footnote w:id="-1"/><w:footnote w:id="0"/></w:footnotePr></w:settings>`,
		} : {} ),
		// titlePg : la première page porte déjà le titre, elle n’a pas d’en-tête.
		'word/document.xml': `${ DEBUT }<w:document ${ W } ${ R }><w:body>${ tete }${ corps }${ biblio }<w:sectPr><w:headerReference w:type="default" r:id="rId2"/><w:footerReference w:type="default" r:id="rId3"/><w:footerReference w:type="first" r:id="rId3"/><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="${ marge }" w:right="${ marge }" w:bottom="${ marge }" w:left="${ marge }" w:header="709" w:footer="709" w:gutter="0"/><w:titlePg/></w:sectPr></w:body></w:document>`,
	} );
}
