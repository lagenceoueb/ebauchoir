/**
 * Affiche un mur .canvas et le modifie.
 */
import { decouper } from '../noyau/lire.js';
import { blocs, portions } from '../noyau/texte.js';
import { Conflit } from '../noyau/projet.js';
import { aChange, contenu, ecrireMur, etendue, lireMur, manquants, nouvelId, recenser, rejouer, relier, situer, suivre, tracer } from '../noyau/mur.js';

const COULEURS = [ [ '', 'Aucune' ], [ '1', 'Rouge' ], [ '2', 'Orange' ], [ '3', 'Jaune' ], [ '4', 'Vert' ], [ '5', 'Bleu' ], [ '6', 'Violet' ] ];
const IMAGES = /\.(png|jpe?g|gif|webp|avif|bmp)$/i;
const PAS_CLAVIER = 20;
const SVG = 'http://www.w3.org/2000/svg';
const parId = ( id ) => document.getElementById( id );

function creer( balise, classe = '', texte = '' ) {
	const e = document.createElement( balise );
	e.className = classe;
	e.textContent = texte;
	return e;
}

function dessin( balise, attributs ) {
	const e = document.createElementNS( SVG, balise );
	for ( const [ cle, v ] of Object.entries( attributs ) ) {
		e.setAttribute( cle, v );
	}
	return e;
}

function suite( hote, liste ) {
	for ( const { t, i, g } of liste ) {
		let e = document.createTextNode( t );
		for ( const [ oui, balise ] of [ [ i, 'em' ], [ g, 'strong' ] ] ) {
			if ( oui ) {
				const parent = document.createElement( balise );
				parent.append( e );
				e = parent;
			}
		}
		hote.append( e );
	}
}

/* Rend le Markdown court d’une carte : titres, gras, italique, liens. */
/**
 * Affiche du Markdown simple.
 *
 * @param {string} markdown Texte.
 * @param {number} rang     Place des liens dans l’ordre de la touche Tab. Sur une carte du mur, ils n’y sont pas.
 */
export function rendre( markdown, rang = -1 ) {
	return markdown.split( '\n' ).filter( ( l ) => l.trim() ).map( ( ligne ) => {
		const titre = ligne.match( /^#{1,6}\s+(.*)$/ );
		const citation = ligne.match( /^>\s?(.*)$/ );
		const p = creer( 'p', titre ? 'titre' : citation ? 'citation' : '' );
		let reste = ( titre ?? citation )?.[ 1 ] ?? ligne;
		for ( let m; ( m = reste.match( /\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/ ) ); reste = reste.slice( m.index + m[ 0 ].length ) ) {
			suite( p, portions( reste.slice( 0, m.index ) ) );
			const a = creer( 'a', '', m[ 1 ] );
			a.href = m[ 2 ];
			a.target = '_blank';
			a.rel = 'noopener noreferrer';
			a.tabIndex = rang;
			p.append( a );
		}
		suite( p, portions( reste ) );
		return p;
	} );
}

export class MurAffiche {
	/**
	 * @param {Projet} projet Texte ouvert.
	 * @param {Object} hote   Fonctions de la fenêtre : enFile, alerter, annoncer, conflit, ouvrirScene, racine, visible, cote, sceneOuverte.
	 */
	constructor( projet, hote ) {
		this.projet = projet;
		this.hote = hote;
		this.nom = null;
		this.donnees = { nodes: [], edges: [] };
		this.vue = { x: 0, y: 0, z: 1 };
		this.passe = [];
		this.adresses = new Map();
		this.notes = new Map();
		this.elements = new Map();
		this.suivi = null;
		this.structureSuivie = projet.structure;
		this.brancher();
	}

	get modifie() {
		return Boolean( this.nom ) && this.revision !== this.sauvee;
	}

	/* Les écouteurs vivent aussi longtemps que la page : un seul mur est actif à la fois. */
	brancher() {
		MurAffiche.actif = this;
		if ( MurAffiche.branche ) {
			return;
		}
		MurAffiche.branche = true;
		const sur = ( id, type, action ) => parId( id ).addEventListener( type, ( e ) => action( MurAffiche.actif, e ) );
		sur( 'mur-choix', 'change', async ( m, e ) => {
			const nom = e.target.value;
			if ( await m.enregistrer() ) {
				await m.charger( nom );
			} else {
				e.target.value = m.nom;
			}
		} );
		sur( 'mur-carte', 'click', ( m ) => m.editer( null ) );
		sur( 'mur-image', 'click', () => parId( 'mur-fichier' ).click() );
		sur( 'mur-fichier', 'change', ( m, e ) => m.ajouterImage( e.target ) );
		sur( 'mur-absentes', 'click', ( m ) => m.ajouterAbsentes() );
		sur( 'mur-ouvrir', 'click', ( m ) => m.ouvrir( m.choix ) );
		sur( 'mur-relier', 'click', ( m ) => m.armer( ! m.arme ) );
		sur( 'mur-supprimer', 'click', ( m ) => m.supprimer() );
		sur( 'mur-annuler', 'click', ( m ) => m.annuler() );
		sur( 'mur-moins', 'click', ( m ) => m.zoomer( 1 / 1.25 ) );
		sur( 'mur-plus', 'click', ( m ) => m.zoomer( 1.25 ) );
		sur( 'mur-tout', 'click', ( m ) => m.cadrer() );
		sur( 'mur-creer', 'click', ( m ) => m.demanderChemin() );
		sur( 'mur-cadre', 'wheel', ( m, e ) => m.roulette( e ) );
		sur( 'mur-cadre', 'pointerdown', ( m, e ) => m.saisir( e ) );
		sur( 'mur-cadre', 'dblclick', ( m, e ) => m.objet( e.target ) && m.ouvrir( m.objet( e.target ) ) );
		sur( 'mur-cadre', 'keydown', ( m, e ) => m.clavier( e ) );
		sur( 'mur-cadre', 'focusin', ( m, e ) => {
			if ( ! m.geste ) {
				if ( ! m.arme ) {
					m.choisir( m.objet( e.target ) );
				}
				if ( e.target.matches( '[data-id]:focus-visible' ) ) {
					m.devoiler( e.target );
				}
			}
		} );
		parId( 'dialogue-carte' ).querySelector( 'form' ).addEventListener( 'submit', () => MurAffiche.actif.valider() );
		parId( 'dialogue-mur' ).querySelector( 'form' ).addEventListener( 'submit', ( e ) => {
			e.preventDefault();
			MurAffiche.actif.creerMur();
		} );
		parId( 'dk-couleur' ).replaceChildren( ...COULEURS.map( ( [ v, n ] ) => new Option( n, v ) ) );
	}

	async montrer() {
		if ( ! this.nom ) {
			parId( 'mur-vide' ).hidden = parId( 'mur-plein' ).hidden = true;
		}
		try {
			await this.hote.enFile( () => this.construire( { creer: this.aSuivre } ) );
		} catch ( erreur ) {
			this.hote.alerter( erreur );
		}
		const noms = await this.projet.murs();
		parId( 'mur-vide' ).hidden = noms.length > 0;
		parId( 'mur-plein' ).hidden = ! noms.length;
		if ( ! noms.length ) {
			if ( ! this.hote.cote() ) {
				parId( 'mur-creer' ).focus();
			}
			return;
		}
		const nom = noms.includes( this.nom ) ? this.nom : noms[ 0 ];
		parId( 'mur-choix' ).replaceChildren( ...noms.map( ( n ) => new Option( n.replace( /\.canvas$/, '' ), n, false, n === nom ) ) );
		parId( 'mur-choix' ).hidden = noms.length < 2;
		parId( 'mur-choix-nom' ).hidden = noms.length < 2;
		await this.charger( nom, nom === this.nom );
	}

	async charger( nom, garderVue = false ) {
		try {
			const brut = await this.projet.lireMur( nom );
			this.donnees = lireMur( brut );
			this.brut = brut;
			this.nom = nom;
			this.revision = this.sauvee = 0;
			this.passe = [];
			this.choix = null;
			await this.preparer();
		} catch ( erreur ) {
			this.nom = null;
			this.donnees = { nodes: [], edges: [] };
			this.hote.alerter( null );
			parId( 'alerte' ).textContent = `Le tableau blanc « ${ nom } » ne s’ouvre pas. Ouvrez-le dans Obsidian pour le vérifier. (${ erreur.message })`;
		}
		this.dessiner();
		if ( ! garderVue || this.vueCote !== this.hote.cote() ) {
			this.vueCote = this.hote.cote();
			if ( ! this.vueCote || ! this.centrer( this.hote.sceneOuverte() ) ) {
				this.cadrer();
			}
		}
	}

	/* Construction pendant l’écriture */

	get aSuivre() {
		return this.projet.structure !== this.structureSuivie;
	}

	/* Le mur que l’outil complète : celui qu’il connaît, même renommé, sinon le premier. */
	async murSuivi( noms ) {
		if ( ! this.suivi || noms.includes( this.suivi.mur ) ) {
			return this.suivi?.mur ?? noms[ 0 ];
		}
		const ids = new Set( Object.values( this.suivi.cartes ).map( ( c ) => c.id ) );
		for ( const nom of noms ) {
			if ( lireMur( await this.projet.lireMur( nom ) ).nodes.some( ( n ) => ids.has( n.id ) ) ) {
				this.suivi.mur = nom;
				return nom;
			}
		}
		return null;
	}

	/**
	 * Retient l’état d’un mur que l’outil n’a jamais suivi : ce qui n’y est pas n’y sera pas ajouté sans demande.
	 */
	async adopter() {
		this.suivi = await this.projet.lireSuivi();
		const [ nom ] = await this.projet.murs();
		if ( nom && ! this.suivi ) {
			const suivi = { mur: nom, cartes: {}, liens: {} };
			suivre( lireMur( await this.projet.lireMur( nom ) ), await recenser( this.projet ), suivi, `${ this.cheminPropose() }/`, true );
			this.suivi = suivi;
		}
	}

	/**
	 * Ajoute au mur ce que le texte a gagné. À lancer dans la file des écritures.
	 *
	 * @param {Object}  choix         Options.
	 * @param {boolean} choix.creer   Crée le mur s’il n’y en a pas.
	 * @param {boolean} choix.tout    Remet aussi les cartes absentes.
	 * @param {string}  choix.prefixe Début des chemins d’un nouveau mur.
	 * @return {Promise<number>} Nombre de cartes ajoutées.
	 */
	async construire( { creer = false, tout = false, prefixe = `${ this.cheminPropose() }/` } = {} ) {
		const { structure } = this.projet;
		const noms = await this.projet.murs();
		const nom = await this.murSuivi( noms );
		if ( ! nom && ! creer ) {
			this.structureSuivie = structure;
			return 0;
		}
		const attendu = await recenser( this.projet );
		const brut = nom ? await this.projet.lireMur( nom ) : '';
		// Une carte en cours de déplacement se pose d’abord.
		while ( this.geste ) {
			await new Promise( ( r ) => setTimeout( r, 100 ) );
		}
		const affiche = nom && this.nom === nom && ( this.hote.visible() || this.modifie );
		const mur = affiche ? this.donnees : lireMur( brut );
		const suivi = structuredClone( nom && this.suivi || { mur: nom, cartes: {}, liens: {} } );
		if ( tout ) {
			this.noter();
			for ( const cle of manquants( mur, suivi ) ) {
				delete suivi.cartes[ cle ];
			}
		}
		const delta = suivre( mur, attendu, suivi, prefixe );
		if ( aChange( delta ) ) {
			if ( affiche ) {
				if ( ! tout ) {
					this.passe = this.passe.map( ( p ) => ecrireMur( rejouer( lireMur( p ), delta ) ) );
				}
				this.revision++;
				if ( ! await this.ecrire() ) {
					return 0;
				}
			} else if ( nom ) {
				await this.projet.enregistrerMur( nom, brut, ecrireMur( mur ) );
			} else {
				suivi.mur = await this.projet.creerMur( ecrireMur( mur ) );
			}
		}
		// Le suivi ne s’écrit qu’après le mur : il décrit toujours ce qui est sur le disque.
		if ( JSON.stringify( suivi ) !== JSON.stringify( this.suivi ) ) {
			await this.projet.ecrireSuivi( suivi );
			this.suivi = suivi;
		}
		this.structureSuivie = structure;
		if ( affiche && this.hote.visible() ) {
			await this.rafraichir();
			const derniere = this.elements.get( delta.ajouts.at( -1 )?.id );
			if ( derniere && ( tout || ! parId( 'mur' ).contains( document.activeElement ) ) ) {
				this.devoiler( derniere );
			}
			if ( derniere && tout && ( document.activeElement === document.body || parId( 'mur' ).contains( document.activeElement ) ) ) {
				derniere.focus( { preventScroll: true } );
			}
		}
		return delta.ajouts.length;
	}

	/* Redessine avec le texte des notes tel qu’il est maintenant. */
	async rafraichir() {
		if ( this.nom ) {
			await this.preparer();
			if ( ! this.geste ) {
				this.dessiner();
			}
		}
	}

	/* Montre de près la carte d’une scène. */
	centrer( nom ) {
		if ( this.projet.article ) {
			return false;
		}
		const n = this.donnees.nodes.find( ( x ) => nom && this.notes.get( x.id )?.scene?.nom === nom );
		if ( ! n ) {
			return false;
		}
		const cadre = parId( 'mur-cadre' );
		const z = .7;
		this.vue = { z, x: cadre.clientWidth / 2 - ( n.x + n.width / 2 ) * z, y: cadre.clientHeight / 2 - ( n.y + n.height / 2 ) * z };
		this.montrerVue();
		return true;
	}

	async relire() {
		if ( this.nom && ! this.modifie && ! this.geste ) {
			await this.charger( this.nom, true );
		}
	}

	/* Lit les fichiers posés sur le mur. */
	async preparer() {
		this.fichiers = await this.projet.fichiers();
		const notes = new Map();
		await Promise.all( this.donnees.nodes.filter( ( n ) => n.type === 'file' ).map( async ( n ) => {
			// Une note d’ailleurs dans le coffre se lit là où elle est.
			if ( n.file.endsWith( '.md' ) && ! n.file.normalize().startsWith( `${ this.cheminPropose() }/`.normalize() ) ) {
				const { chemin, contenu: brut } = await this.projet.lireAilleurs( n.file ).catch( () => ( {} ) );
				if ( chemin && this.projet.dansTexte( chemin ) === null ) {
					notes.set( n.id, { ailleurs: chemin, corps: decouper( brut ).corps } );
					return;
				}
			}
			const lieu = situer( n.file, this.fichiers );
			if ( ! lieu ) {
				return;
			}
			const note = { ...lieu };
			const scene = [ ...this.projet.scenes, ...this.projet.fiches ].find( ( x ) => this.projet.cheminScene( x.nom ).normalize() === lieu.fichier.normalize() );
			if ( scene ) {
				note.scene = scene;
			} else if ( IMAGES.test( lieu.fichier ) ) {
				if ( ! this.adresses.has( lieu.fichier ) ) {
					this.adresses.set( lieu.fichier, URL.createObjectURL( await this.projet.ouvrirFichier( lieu.fichier ) ) );
				}
				note.image = this.adresses.get( lieu.fichier );
			} else if ( lieu.fichier.endsWith( '.md' ) ) {
				note.corps = decouper( await ( await this.projet.ouvrirFichier( lieu.fichier ) ).text() ).corps;
			}
			notes.set( n.id, note );
		} ) );
		this.notes = notes;
	}

	get prefixe() {
		const connu = [ ...this.notes.values() ].find( ( n ) => n.fichier );
		return connu ? connu.prefixe : this.cheminPropose() + '/';
	}

	cheminPropose() {
		const racine = this.hote.racine();
		const { chemin } = this.projet;
		const debut = racine.coffre ?? ( chemin ? racine.name : `ATELIER D'ECRITURE/${ racine.name }` );
		return [ debut, chemin ].filter( Boolean ).join( '/' );
	}

	/* Dessin */

	nomDe( o ) {
		if ( o.fromNode ) {
			const bout = ( id ) => this.nomDe( this.donnees.nodes.find( ( n ) => n.id === id ) ?? {} );
			return `Lien de « ${ bout( o.fromNode ) } » vers « ${ bout( o.toNode ) } »${ o.label ? ` : ${ o.label }` : '' }`;
		}
		if ( o.type === 'file' ) {
			return this.notes.get( o.id )?.scene?.titre ?? o.file.split( '/' ).at( -1 ).replace( /\.md$/, '' );
		}
		return ( o.type === 'group' ? o.label || 'Groupe' : o.type === 'link' ? o.url : ( o.text ?? '' ).replace( /[*#_\s]+/g, ' ' ).trim() || 'Carte vide' ).slice( 0, 120 );
	}

	remplir( n ) {
		const zone = creer( 'div', 'contenu' );
		const note = this.notes.get( n.id );
		if ( n.type === 'text' ) {
			zone.append( ...rendre( n.text ?? '' ) );
		} else if ( n.type === 'link' ) {
			zone.append( ...rendre( `[${ n.url.replace( /[[\]]/g, '' ) }](${ n.url })` ) );
		} else if ( note?.image ) {
			const image = creer( 'img' );
			image.src = note.image;
			image.alt = '';
			image.draggable = false;
			return image;
		} else {
			zone.append( creer( 'p', 'titre', this.nomDe( n ) ) );
			if ( note?.scene && ! this.projet.article && ! note.scene.nom.startsWith( '/' ) ) {
				zone.append( creer( 'p', 'etat', String( note.scene.p.etat || 'Sans état' ) ) );
			}
			const texte = note?.scene ? note.scene.corps : note?.corps;
			if ( texte === undefined ) {
				zone.append( creer( 'p', 'etat', note ? 'Fichier à ouvrir dans Obsidian' : 'Fichier hors du dossier ouvert' ) );
			}
			for ( const b of blocs( texte ?? '' ).slice( 0, 12 ) ) {
				const p = creer( 'p' );
				suite( p, b.portions ?? [ { t: '*' } ] );
				zone.append( p );
			}
		}
		return zone;
	}

	teinter( e, couleur ) {
		if ( /^[1-6]$/.test( couleur ?? '' ) ) {
			e.classList.add( `c${ couleur }` );
		} else if ( /^#[0-9a-f]{3,8}$/i.test( couleur ?? '' ) ) {
			e.style.setProperty( '--teinte', couleur );
		} else {
			e.classList.add( 'neutre' );
		}
	}

	dessiner() {
		const surface = parId( 'mur-surface' );
		const focus = surface.contains( document.activeElement ) ? document.activeElement.dataset.id : null;
		this.elements = new Map();
		const cartes = this.donnees.nodes.map( ( n ) => {
			const groupe = n.type === 'group';
			const e = creer( 'div', groupe ? 'groupe' : 'carte' );
			e.dataset.id = n.id;
			e.tabIndex = 0;
			e.setAttribute( 'role', 'group' );
			e.setAttribute( 'aria-label', groupe ? `Groupe : ${ this.nomDe( n ) }` : this.nomDe( n ) );
			this.teinter( e, n.color );
			e.append( groupe ? creer( 'span', 'etiquette', n.label ?? '' ) : this.remplir( n ), creer( 'span', 'poignee' ) );
			this.elements.set( n.id, e );
			return e;
		} );
		this.traits = dessin( 'svg', { 'aria-hidden': 'false' } );
		const pointe = dessin( 'marker', { id: 'pointe', viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 7, markerHeight: 7, orient: 'auto-start-reverse' } );
		pointe.append( dessin( 'path', { d: 'M0 0L10 5L0 10z', fill: 'context-stroke' } ) );
		const defs = dessin( 'defs', {} );
		defs.append( pointe );
		this.traits.append( defs );
		for ( const l of this.donnees.edges ) {
			const trait = dessin( 'path', { class: 'lien' } );
			this.teinter( trait, l.color );
			if ( ( l.toEnd ?? 'arrow' ) === 'arrow' ) {
				trait.setAttribute( 'marker-end', 'url(#pointe)' );
			}
			if ( l.fromEnd === 'arrow' ) {
				trait.setAttribute( 'marker-start', 'url(#pointe)' );
			}
			const prise = dessin( 'path', { class: 'prise', tabindex: 0, role: 'img', 'aria-label': this.nomDe( l ), 'data-id': l.id } );
			const nom = dessin( 'text', {} );
			nom.textContent = l.label ?? '';
			this.traits.append( trait, prise, nom );
			this.elements.set( l.id, prise );
		}
		const groupes = cartes.filter( ( e ) => e.classList.contains( 'groupe' ) );
		surface.replaceChildren( ...groupes, this.traits, ...cartes.filter( ( e ) => ! groupes.includes( e ) ) );
		this.placer();
		// Le focus suit le choix : un lien neuf, par exemple, est tout de suite modifiable.
		const suivant = this.choix?.id ?? focus;
		if ( focus && this.elements.has( suivant ) ) {
			this.elements.get( suivant ).focus( { preventScroll: true } );
		}
		this.choisir( this.choix ? this.trouver( this.choix.id ) : null );
		const absents = this.nom && this.nom === this.suivi?.mur ? manquants( this.donnees, this.suivi ).length : 0;
		parId( 'mur-absentes' ).hidden = ! absents;
		parId( 'mur-absentes' ).textContent = `Ajouter ce qui manque (${ absents })`;
		parId( 'mur-annuler' ).disabled = ! this.passe.length;
	}

	placer() {
		for ( const n of this.donnees.nodes ) {
			// Une carte que l’outil vient d’ajouter attend le prochain dessin.
			const style = this.elements.get( n.id )?.style;
			if ( ! style ) {
				continue;
			}
			style.left = `${ n.x }px`;
			style.top = `${ n.y }px`;
			style.width = `${ n.width }px`;
			style.height = `${ n.height }px`;
		}
		const cartes = new Map( this.donnees.nodes.map( ( n ) => [ n.id, n ] ) );
		for ( const l of this.donnees.edges ) {
			const a = cartes.get( l.fromNode );
			const b = cartes.get( l.toNode );
			const prise = this.elements.get( l.id );
			if ( ! prise ) {
				continue;
			}
			if ( ! a || ! b ) {
				prise.remove();
				continue;
			}
			const { d, x, y } = tracer( l, a, b );
			prise.setAttribute( 'd', d );
			prise.previousSibling.setAttribute( 'd', d );
			prise.nextSibling.setAttribute( 'x', x );
			prise.nextSibling.setAttribute( 'y', y + 6 );
		}
	}

	/* Vue */

	montrerVue() {
		const { x, y, z } = this.vue;
		parId( 'mur-surface' ).style.transform = `translate(${ x }px, ${ y }px) scale(${ z })`;
	}

	cadrer() {
		const cadre = parId( 'mur-cadre' ).getBoundingClientRect();
		const e = etendue( this.donnees.nodes );
		const z = Math.min( 1, ( cadre.width - 60 ) / e.width, ( cadre.height - 80 ) / e.height );
		this.vue = { z, x: ( cadre.width - e.width * z ) / 2 - e.x * z, y: ( cadre.height - e.height * z ) / 2 - e.y * z + 10 };
		this.montrerVue();
	}

	zoomer( facteur, px, py ) {
		const cadre = parId( 'mur-cadre' );
		const [ cx, cy ] = [ px ?? cadre.clientWidth / 2, py ?? cadre.clientHeight / 2 ];
		const z = Math.min( 3, Math.max( .05, this.vue.z * facteur ) );
		this.vue.x = cx - ( cx - this.vue.x ) * z / this.vue.z;
		this.vue.y = cy - ( cy - this.vue.y ) * z / this.vue.z;
		this.vue.z = z;
		this.montrerVue();
	}

	roulette( e ) {
		const zone = e.target.closest( '.choisie .contenu' );
		if ( zone && zone.scrollHeight > zone.clientHeight && ! e.ctrlKey ) {
			return;
		}
		e.preventDefault();
		if ( e.ctrlKey || e.metaKey ) {
			const cadre = parId( 'mur-cadre' ).getBoundingClientRect();
			this.zoomer( Math.exp( -e.deltaY / 300 ), e.clientX - cadre.left, e.clientY - cadre.top );
		} else {
			const echelle = e.deltaMode ? 20 : 1;
			this.vue.x -= ( e.shiftKey ? e.deltaY : e.deltaX ) * echelle;
			this.vue.y -= ( e.shiftKey ? 0 : e.deltaY ) * echelle;
			this.montrerVue();
		}
	}

	/* Amène une carte à l’écran quand on y arrive au clavier. */
	devoiler( e ) {
		const cadre = parId( 'mur-cadre' ).getBoundingClientRect();
		const r = e.getBoundingClientRect();
		const ecart = ( debut, fin, min, max ) => fin - debut > max - min ? min - debut : Math.max( 0, min - debut ) + Math.min( 0, max - fin );
		this.vue.x += ecart( r.left, r.right, cadre.left + 16, cadre.right - 16 );
		this.vue.y += ecart( r.top, r.bottom, cadre.top + 16, cadre.bottom - 16 );
		parId( 'mur-cadre' ).scrollTo( 0, 0 );
		this.montrerVue();
	}

	/* Choix */

	trouver( id ) {
		return this.donnees.nodes.find( ( n ) => n.id === id ) ?? this.donnees.edges.find( ( l ) => l.id === id ) ?? null;
	}

	objet( cible ) {
		const e = cible.closest( '[data-id]' );
		return e ? this.trouver( e.dataset.id ) : null;
	}

	choisir( o ) {
		this.choix = o;
		for ( const [ id, e ] of this.elements ) {
			e.classList.toggle( 'choisie', id === o?.id );
		}
		const scene = o && this.notes.get( o.id )?.scene;
		const lisible = o && ! scene && this.notes.get( o.id )?.corps !== undefined;
		parId( 'mur-ouvrir' ).textContent = scene ? ( scene.nom.startsWith( '/' ) ? 'Ouvrir la fiche' : this.projet.article ? 'Ouvrir l’article' : this.projet.essai ? 'Ouvrir la section' : 'Ouvrir la scène' ) : lisible ? 'Lire la note' : 'Modifier...';
		parId( 'mur-ouvrir' ).disabled = ! o || ( ! scene && ! lisible && [ 'file', 'link' ].includes( o.type ) );
		parId( 'mur-supprimer' ).disabled = ! o;
		parId( 'mur-relier' ).disabled = ! o || Boolean( o.fromNode );
	}

	armer( oui ) {
		this.arme = oui && this.choix ? this.choix : null;
		parId( 'mur-cadre' ).classList.toggle( 'relie', Boolean( this.arme ) );
		parId( 'mur-relier' ).setAttribute( 'aria-pressed', String( Boolean( this.arme ) ) );
		if ( this.arme ) {
			this.hote.annoncer( 'Choisissez la carte d’arrivée, puis Entrée. Échap pour renoncer.' );
		}
	}

	lierVers( o ) {
		const depart = this.arme;
		this.armer( false );
		if ( o && ! o.fromNode && o !== depart ) {
			this.changer( () => {
				const lien = relier( depart, o );
				this.donnees.edges.push( lien );
				this.choix = lien;
			} );
			this.hote.annoncer( 'Lien ajouté' );
		}
	}

	/* Modifications */

	noter( avant = ecrireMur( this.donnees ) ) {
		this.passe.push( avant );
		if ( this.passe.length > 50 ) {
			this.passe.shift();
		}
	}

	marquer() {
		this.revision++;
		clearTimeout( this.minuteur );
		this.minuteur = setTimeout( () => this.enregistrer(), 1000 );
	}

	changer( action ) {
		this.noter();
		action();
		this.marquer();
		this.dessiner();
	}

	async annuler() {
		if ( this.passe.length ) {
			this.donnees = lireMur( this.passe.pop() );
			this.marquer();
			await this.preparer();
			this.dessiner();
			this.hote.annoncer( 'Dernier geste annulé' );
		}
	}

	enregistrer() {
		clearTimeout( this.minuteur );
		return this.hote.enFile( () => this.ecrire() );
	}

	async ecrire() {
		clearTimeout( this.minuteur );
		if ( ! this.modifie ) {
			return true;
		}
		const revision = this.revision;
		const nouveau = ecrireMur( this.donnees );
		try {
			await this.projet.enregistrerMur( this.nom, this.brut, nouveau );
		} catch ( erreur ) {
			if ( erreur instanceof Conflit ) {
				this.hote.conflit();
			} else {
				this.hote.alerter( erreur );
			}
			return false;
		}
		this.brut = nouveau;
		this.sauvee = revision;
		this.hote.alerter( null );
		return ! this.modifie;
	}

	async trancher( garderLeMien ) {
		await this.projet.trancherMur( this.nom, ecrireMur( this.donnees ), garderLeMien );
		this.suivi = await this.projet.lireSuivi() ?? this.suivi;
		this.structureSuivie = -1;
		await this.charger( this.nom, true );
	}

	supprimer() {
		const o = this.choix;
		if ( ! o ) {
			return;
		}
		this.changer( () => {
			this.donnees.nodes = this.donnees.nodes.filter( ( n ) => n !== o );
			this.donnees.edges = this.donnees.edges.filter( ( l ) => l !== o && l.fromNode !== o.id && l.toNode !== o.id );
			this.choix = null;
		} );
		parId( 'mur-cadre' ).focus();
		this.hote.annoncer( 'Retiré du tableau blanc. « Annuler » le remet.' );
	}

	/* Une place libre au centre de ce que l’on voit. */
	place( width, height ) {
		const cadre = parId( 'mur-cadre' );
		let x = Math.round( ( cadre.clientWidth / 2 - this.vue.x ) / this.vue.z - width / 2 );
		const y = Math.round( ( cadre.clientHeight / 2 - this.vue.y ) / this.vue.z - height / 2 );
		const cartes = this.donnees.nodes.filter( ( n ) => n.type !== 'group' );
		for ( let gene; ( gene = cartes.find( ( n ) => x < n.x + n.width && x + width > n.x && y < n.y + n.height && y + height > n.y ) ); ) {
			x = gene.x + gene.width + 40;
		}
		return { x, y, width, height };
	}

	/**
	 * Pose sur le mur une note du coffre, par son chemin complet.
	 */
	poserNote( chemin ) {
		const fichier = this.projet.dansTexte( chemin );
		return this.ajouterFichiers( [ fichier ?? chemin ], 340, 240, fichier === null ? '' : this.prefixe );
	}

	/* Pose une carte de texte. */
	poserTexte( text ) {
		return this.ajouterCartes( [ { type: 'text', text } ], 340, 240 );
	}

	ajouterFichiers( liste, width, height, prefixe = this.prefixe ) {
		return this.ajouterCartes( liste.map( ( fichier ) => ( { type: 'file', file: prefixe + fichier } ) ), width, height );
	}

	async ajouterCartes( liste, width, height ) {
		this.noter();
		for ( const carte of liste ) {
			const n = { id: nouvelId(), ...this.place( width, height ), ...carte };
			this.donnees.nodes.push( n );
			this.choix = n;
		}
		this.marquer();
		await this.preparer();
		this.dessiner();
		if ( this.choix ) {
			this.devoiler( this.elements.get( this.choix.id ) );
			this.elements.get( this.choix.id ).focus( { preventScroll: true } );
		}
	}

	async ajouterImage( champ ) {
		const [ fichier ] = champ.files;
		champ.value = '';
		if ( ! fichier ) {
			return;
		}
		if ( ! IMAGES.test( fichier.name ) ) {
			parId( 'alerte' ).textContent = 'Ce format d’image ne s’affiche pas ici. Choisissez un fichier JPEG, PNG, WebP, AVIF ou GIF.';
			return;
		}
		try {
			const chemin = await this.hote.enFile( () => this.projet.ajouterImage( fichier ) );
			await this.ajouterFichiers( [ chemin ], 340, 260 );
			this.hote.alerter( null );
		} catch ( erreur ) {
			this.hote.alerter( erreur );
		}
	}

	async ajouterAbsentes() {
		try {
			const ajoutees = await this.hote.enFile( () => this.construire( { tout: true } ) );
			this.hote.annoncer( ajoutees > 1 ? `${ ajoutees } cartes ajoutées` : 'Carte ajoutée' );
		} catch ( erreur ) {
			this.hote.alerter( erreur );
		}
	}

	ouvrir( o ) {
		const scene = o && this.notes.get( o.id )?.scene;
		if ( scene ) {
			this.hote.ouvrirScene( scene.nom );
		} else if ( o && this.notes.get( o.id )?.corps !== undefined ) {
			const note = this.notes.get( o.id );
			this.hote.lireNote( note.ailleurs ?? this.projet.dansCoffre( note.fichier ) );
		} else if ( o && ! [ 'file', 'link' ].includes( o.type ) ) {
			this.editer( o );
		}
	}

	editer( o ) {
		const lien = o?.fromNode;
		this.edite = o;
		parId( 'dk-titre' ).textContent = o ? ( lien ? 'Modifier le lien' : o.type === 'group' ? 'Modifier le groupe' : 'Modifier la carte' ) : 'Ajouter une carte';
		parId( 'dk-nom' ).textContent = lien || o?.type === 'group' ? 'Étiquette' : 'Texte de la carte';
		parId( 'dk-valider' ).textContent = o ? 'Enregistrer' : 'Ajouter la carte';
		parId( 'dk-texte' ).value = ( lien || o?.type === 'group' ? o.label : o?.text ) ?? '';
		const couleur = o?.color ?? '';
		const liste = parId( 'dk-couleur' );
		liste.querySelector( '[data-libre]' )?.remove();
		if ( ! COULEURS.some( ( [ v ] ) => v === couleur ) ) {
			const libre = new Option( `Couleur d’origine (${ couleur })`, couleur );
			libre.dataset.libre = '';
			liste.append( libre );
		}
		liste.value = couleur;
		parId( 'dialogue-carte' ).showModal();
		parId( 'dk-texte' ).focus();
	}

	valider() {
		const texte = parId( 'dk-texte' ).value;
		const couleur = parId( 'dk-couleur' ).value;
		this.changer( () => {
			let o = this.edite;
			if ( ! o ) {
				o = { id: nouvelId(), ...this.place( 300, 160 ), type: 'text', text: '' };
				this.donnees.nodes.push( o );
			}
			const cle = o.type === 'text' ? 'text' : 'label';
			if ( texte || cle === 'text' ) {
				o[ cle ] = texte;
			} else {
				delete o[ cle ];
			}
			if ( couleur ) {
				o.color = couleur;
			} else {
				delete o.color;
			}
			this.choix = o;
		} );
		if ( ! this.edite ) {
			this.devoiler( this.elements.get( this.choix.id ) );
		}
		// Le navigateur rend d’abord le focus à l’élément d’avant : on passe après lui.
		requestAnimationFrame( () => this.choix && this.elements.get( this.choix.id )?.focus( { preventScroll: true } ) );
	}

	demanderChemin() {
		parId( 'dm-chemin' ).value = this.cheminPropose();
		parId( 'dm-erreur' ).textContent = '';
		parId( 'dialogue-mur' ).showModal();
	}

	async creerMur() {
		const chemin = parId( 'dm-chemin' ).value.trim().replaceAll( '\\', '/' ).replace( /^\/+|\/+$/g, '' );
		const prefixe = chemin ? `${ chemin }/` : '';
		try {
			this.nom = null;
			this.suivi = null;
			await this.hote.enFile( () => this.construire( { creer: true, prefixe } ) );
			parId( 'dialogue-mur' ).close();
			await this.montrer();
			parId( 'mur-cadre' ).focus();
			await this.hote.murCree?.();
		} catch ( erreur ) {
			parId( 'dm-erreur' ).textContent = `Le tableau blanc n’a pas été créé. Vérifiez que le dossier existe encore, puis recommencez. (${ erreur.message })`;
		}
	}

	/* Souris et doigt */

	saisir( e ) {
		if ( e.button > 1 || e.target.closest( 'a' ) || this.geste ) {
			return;
		}
		const o = e.button === 0 ? this.objet( e.target ) : null;
		if ( this.arme ) {
			e.preventDefault();
			this.lierVers( o );
			return;
		}
		const cadre = parId( 'mur-cadre' );
		const taille = e.target.closest( '.poignee' );
		const depart = { x: e.clientX, y: e.clientY };
		const vue = { ...this.vue };
		const deplacees = o && ! o.fromNode ? [ o, ...( o.type === 'group' && ! taille ? contenu( this.donnees, o ) : [] ) ].map( ( n ) => ( { n, x: n.x, y: n.y, l: n.width, h: n.height } ) ) : [];
		const avant = deplacees.length ? ecrireMur( this.donnees ) : null;
		let bouge = false;
		this.geste = true;
		this.choisir( o );
		const suivre = ( m ) => {
			if ( m.pointerId !== e.pointerId ) {
				return;
			}
			const [ dx, dy ] = [ m.clientX - depart.x, m.clientY - depart.y ];
			if ( ! bouge && Math.hypot( dx, dy ) < 4 ) {
				return;
			}
			if ( ! bouge ) {
				bouge = true;
				cadre.setPointerCapture( e.pointerId );
				cadre.classList.add( 'glisse' );
			}
			if ( ! deplacees.length ) {
				this.vue.x = vue.x + dx;
				this.vue.y = vue.y + dy;
				this.montrerVue();
				return;
			}
			for ( const { n, x, y, l, h } of deplacees ) {
				const [ mx, my ] = [ Math.round( dx / this.vue.z ), Math.round( dy / this.vue.z ) ];
				if ( taille ) {
					n.width = Math.max( 80, l + mx );
					n.height = Math.max( 50, h + my );
				} else {
					n.x = x + mx;
					n.y = y + my;
				}
			}
			this.placer();
		};
		const lacher = ( m ) => {
			if ( m.pointerId !== e.pointerId ) {
				return;
			}
			cadre.removeEventListener( 'pointermove', suivre );
			cadre.removeEventListener( 'pointerup', lacher );
			cadre.removeEventListener( 'pointercancel', lacher );
			cadre.classList.remove( 'glisse' );
			this.geste = false;
			if ( bouge && avant ) {
				this.noter( avant );
				this.marquer();
				parId( 'mur-annuler' ).disabled = false;
			}
		};
		cadre.addEventListener( 'pointermove', suivre );
		cadre.addEventListener( 'pointerup', lacher );
		cadre.addEventListener( 'pointercancel', lacher );
	}

	/* Clavier */

	clavier( e ) {
		const o = this.objet( e.target );
		const pas = { ArrowLeft: [ -1, 0 ], ArrowRight: [ 1, 0 ], ArrowUp: [ 0, -1 ], ArrowDown: [ 0, 1 ] }[ e.key ];
		if ( ( e.ctrlKey || e.metaKey ) && e.key.toLowerCase() === 'z' ) {
			e.preventDefault();
			this.annuler();
		} else if ( e.key === 'Escape' && this.arme ) {
			this.armer( false );
		} else if ( e.key === 'Enter' && o && e.target.dataset.id ) {
			e.preventDefault();
			if ( this.arme ) {
				this.lierVers( o );
			} else {
				this.ouvrir( o );
			}
		} else if ( e.key === 'Delete' && o ) {
			this.supprimer();
		} else if ( pas && o && ! o.fromNode && ! e.ctrlKey && ! e.altKey ) {
			e.preventDefault();
			const [ dx, dy ] = pas.map( ( p ) => p * PAS_CLAVIER );
			this.changer( () => {
				if ( e.shiftKey ) {
					o.width = Math.max( 80, o.width + dx );
					o.height = Math.max( 50, o.height + dy );
				} else {
					for ( const n of [ o, ...( o.type === 'group' ? contenu( this.donnees, o ) : [] ) ] ) {
						n.x += dx;
						n.y += dy;
					}
				}
			} );
			this.devoiler( this.elements.get( o.id ) );
		} else if ( pas && ! o ) {
			e.preventDefault();
			this.vue.x -= pas[ 0 ] * 80;
			this.vue.y -= pas[ 1 ] * 80;
			this.montrerVue();
		}
	}
}
