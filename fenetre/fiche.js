/**
 * Dessine une fiche à remplir : chaque question devient un champ.
 */
import { expliquer } from './bulle.js';
import { estScript } from '../noyau/animation.js';
import { remplirListe, remplirTableau, repondre, reponse } from '../noyau/fiche.js';

function faire( balise, texte = '', classe = '' ) {
	const e = document.createElement( balise );
	e.textContent = texte;
	if ( classe ) {
		e.className = classe;
	}
	return e;
}

function faireBouton( texte, action ) {
	const b = faire( 'button', texte );
	b.type = 'button';
	b.addEventListener( 'click', action );
	return b;
}

/**
 * Donne à une zone de texte la hauteur de son contenu.
 */
export function ajuster( zone ) {
	zone.style.height = 'auto';
	zone.style.height = `${ zone.scrollHeight + 2 }px`;
}

/**
 * @param {Object[]} morceaux Morceaux rendus par lireFiche, modifiés à chaque saisie.
 * @param {Function} noter    Appelée après chaque saisie.
 * @param {?Function} couper  Pour le script d’une animation : garde le texte d’un écran retiré. Rend faux si la copie a échoué.
 * @return {HTMLElement[]} Éléments à afficher.
 */
export function dessinerFiche( morceaux, noter, couper = null ) {
	const blocs = [];
	let titre = '';
	let consignes = [];
	let numero = 0;

	const zone = ( valeur, nom, saisir ) => {
		const t = faire( 'textarea' );
		t.rows = 1;
		t.value = valeur;
		t.lang = 'fr';
		if ( nom ) {
			t.setAttribute( 'aria-label', nom );
		}
		t.addEventListener( 'input', () => {
			ajuster( t );
			saisir( t.value );
			noter();
		} );
		return t;
	};

	const champ = ( m ) => {
		const p = faire( 'p', '', 'champ' );
		// Une rubrique sans question porte déjà le nom du champ.
		const t = zone( reponse( m ), m.nom === titre ? titre : '', ( v ) => repondre( m, v ) );
		t.id = `champ-${ ++numero }`;
		t.placeholder = 'À remplir';
		if ( m.nom !== titre ) {
			const l = faire( 'label', m.nom );
			l.htmlFor = t.id;
			p.append( l );
		}
		if ( consignes.length ) {
			t.setAttribute( 'aria-describedby', consignes.join( ' ' ) );
		}
		p.append( t );
		return [ p ];
	};

	/* Un bouton ajoute une ligne à un tableau ou à une liste, et y place le curseur. */
	const ajout = ( parent, creer ) => faireBouton( 'Ajouter une ligne', () => {
		const e = creer();
		parent.append( e );
		noter();
		e.querySelector( 'textarea' ).focus();
	} );

	/* Le script d’une animation : des écrans numérotés, que l’on déplace ou que l’on retire. */
	const script = ( m ) => {
		const nom = titre;
		const numero = m.colonnes.findIndex( ( c ) => /^n[°ºo]/i.test( c ) );
		const corps = faire( 'tbody' );
		const ranger = () => {
			m.lignes.forEach( ( l, i ) => {
				if ( numero >= 0 ) {
					l[ numero ] = String( i + 1 );
				}
			} );
			remplirTableau( m );
			corps.replaceChildren( ...m.lignes.map( rangee ) );
			corps.querySelectorAll( 'textarea' ).forEach( ajuster );
			noter();
		};
		const viser = ( i, quoi ) => ( corps.rows[ i ]?.querySelector( quoi ) ?? ajouter ).focus();
		const deplacer = ( i, pas ) => {
			m.lignes.splice( i + pas, 0, ...m.lignes.splice( i, 1 ) );
			ranger();
			viser( i + pas, `[data-pas="${ pas }"]:not(:disabled), button:not(:disabled)` );
		};
		const retirer = async ( ligne ) => {
			const reste = m.colonnes.map( ( c, k ) => k !== numero && ligne[ k ].trim() && `${ c } : ${ ligne[ k ].trim() }` ).filter( Boolean );
			if ( reste.length && ! await couper( reste.join( '\n' ) ) ) {
				return;
			}
			const i = m.lignes.indexOf( ligne );
			if ( i >= 0 ) {
				m.lignes.splice( i, 1 );
				ranger();
				viser( Math.min( i, m.lignes.length - 1 ), 'textarea' );
			}
		};
		const rangee = ( ligne, i ) => {
			const tr = faire( 'tr' );
			tr.append( ...m.colonnes.map( ( c, k ) => {
				if ( k === numero ) {
					const th = faire( 'th', String( i + 1 ) );
					th.scope = 'row';
					return th;
				}
				const td = faire( 'td', '', /^dur[ée]e/i.test( c ) ? 'duree' : '' );
				td.append( zone( ligne[ k ], `${ c }, écran ${ i + 1 }`, ( v ) => {
					ligne[ k ] = v;
					remplirTableau( m );
				} ) );
				return td;
			} ) );
			const gestes = faire( 'td', '', 'gestes' );
			for ( const [ libelle, signe, pas ] of [ [ 'Monter', '↑', -1 ], [ 'Descendre', '↓', 1 ] ] ) {
				const b = faireBouton( signe, () => deplacer( i, pas ) );
				b.dataset.pas = pas;
				b.disabled = ! m.lignes[ i + pas ];
				b.title = libelle;
				b.setAttribute( 'aria-label', `${ libelle } l’écran ${ i + 1 }` );
				gestes.append( b );
			}
			const b = faireBouton( 'Retirer', () => retirer( ligne ) );
			expliquer( b, 'explique-retirer-ecran' );
			b.setAttribute( 'aria-label', `Retirer l’écran ${ i + 1 }` );
			gestes.append( b );
			tr.append( gestes );
			return tr;
		};
		const tete = faire( 'tr' );
		tete.append( ...[ ...m.colonnes, 'Gestes' ].map( ( c ) => {
			const th = faire( 'th', c );
			th.scope = 'col';
			return th;
		} ) );
		const thead = faire( 'thead' );
		thead.append( tete );
		corps.append( ...m.lignes.map( rangee ) );
		const table = faire( 'table', '', 'script' );
		table.append( faire( 'caption', nom, 'invisible' ), thead, corps );
		const cadre = faire( 'div', '', 'cadre-tableau' );
		cadre.append( table );
		const ajouter = faireBouton( 'Ajouter un écran', () => {
			m.lignes.push( m.colonnes.map( () => '' ) );
			ranger();
			viser( m.lignes.length - 1, 'textarea' );
		} );
		return [ cadre, ajouter ];
	};

	const tableau = ( m ) => {
		const nom = titre;
		const rangee = ( ligne, i ) => {
			const tr = faire( 'tr' );
			tr.append( ...m.colonnes.map( ( c, k ) => {
				const td = faire( 'td' );
				td.append( zone( ligne[ k ], `${ c || `Colonne ${ k + 1 }` }, ligne ${ i + 1 }`, ( v ) => {
					ligne[ k ] = v;
					remplirTableau( m );
				} ) );
				return td;
			} ) );
			return tr;
		};
		const tete = faire( 'tr' );
		tete.append( ...m.colonnes.map( ( c ) => {
			const th = faire( 'th', c );
			th.scope = 'col';
			return th;
		} ) );
		const thead = faire( 'thead' );
		thead.append( tete );
		const corps = faire( 'tbody' );
		corps.append( ...m.lignes.map( rangee ) );
		const table = faire( 'table' );
		table.append( faire( 'caption', nom, 'invisible' ), thead, corps );
		const cadre = faire( 'div', '', 'cadre-tableau' );
		cadre.append( table );
		return [ cadre, ajout( corps, () => {
			m.lignes.push( m.colonnes.map( () => '' ) );
			remplirTableau( m );
			return rangee( m.lignes.at( -1 ), m.lignes.length - 1 );
		} ) ];
	};

	const liste = ( m ) => {
		const nom = titre;
		const point = ( p, i ) => {
			const li = faire( 'li' );
			const c = faire( 'input' );
			c.type = 'checkbox';
			c.checked = p.coche;
			c.setAttribute( 'aria-label', `Fait : ${ p.texte || `ligne ${ i + 1 }` }` );
			c.addEventListener( 'change', () => {
				p.coche = c.checked;
				remplirListe( m );
				noter();
			} );
			li.append( c, zone( p.texte, `${ nom }, ligne ${ i + 1 }`, ( v ) => {
				p.texte = v;
				remplirListe( m );
			} ) );
			return li;
		};
		const ul = faire( 'ul', '', 'points' );
		ul.append( ...m.points.map( point ) );
		return [ ul, ajout( ul, () => {
			m.points.push( { coche: false, texte: '' } );
			remplirListe( m );
			return point( m.points.at( -1 ), m.points.length - 1 );
		} ) ];
	};

	for ( const m of morceaux ) {
		if ( m.type === 'titre' ) {
			titre = m.titre;
			consignes = [];
			if ( m.niveau > 1 ) {
				blocs.push( faire( m.niveau === 2 ? 'h3' : 'h4', titre ) );
			}
		} else if ( m.type === 'consigne' && ! /^(?:etape|contexte|etat)\s:/.test( m.consigne ) ) {
			// Ces consignes décrivent des champs déjà présents en haut de la page.
			const p = faire( 'p', m.consigne, 'aide' );
			p.id = `consigne-${ ++numero }`;
			consignes.push( p.id );
			blocs.push( p );
		} else if ( m.type === 'champ' ) {
			blocs.push( ...champ( m ) );
		} else if ( m.type === 'tableau' ) {
			blocs.push( ...( couper && estScript( m ) ? script( m ) : tableau( m ) ) );
		} else if ( m.type === 'liste' ) {
			blocs.push( ...liste( m ) );
		}
	}
	return blocs;
}
