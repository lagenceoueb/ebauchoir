/**
 * Le panneau « Documentation » : chercher une note du coffre, la lire à côté du texte, la rattacher par un lien.
 */
import { expliquer } from './bulle.js';
import { decouper, proprietes, sansCommentaires } from '../noyau/lire.js';
import { chercherNotes, chercherSite, listerNotes, lireNote } from '../noyau/relais.js';
import { ajuster } from './fiche.js';
import { rendre } from './mur.js';

const zoneDoc = ( id ) => document.getElementById( id );
const nomNote = ( chemin ) => chemin.split( '/' ).at( -1 ).replace( /\.md$/i, '' );
const parentDe = ( chemin ) => chemin.split( '/' ).slice( 0, -1 ).join( '/' );

function poser( balise, texte = '', classe = '' ) {
	const e = document.createElement( balise );
	e.textContent = texte;
	if ( classe ) {
		e.className = classe;
	}
	return e;
}

// Les sites proposés. « interroge » : le lanceur sait lire leurs résultats. Sinon, la recherche s’ouvre dans un onglet.
const SITES = [
	{ id: 'gallica', nom: 'Gallica', aide: 'livres et presse numérisés par la BnF', interroge: true, depart: true, adresse: ( q ) => `https://gallica.bnf.fr/services/engine/search/sru?operation=searchRetrieve&version=1.2&query=${ encodeURIComponent( `(gallica all "${ q.replaceAll( '"', ' ' ) }")` ) }` },
	{ id: 'hal', nom: 'HAL', aide: 'articles et travaux de recherche', interroge: true, depart: true, adresse: ( q ) => `https://hal.science/search/index?q=${ encodeURIComponent( q ) }` },
	{ id: 'persee', nom: 'Persée', aide: 'revues savantes, dans un onglet', depart: true, adresse: ( q ) => `https://www.persee.fr/search?ta=article&q=${ encodeURIComponent( q ) }` },
	{ id: 'wikipedia', nom: 'Wikipédia', aide: 'pour débuter : citez plutôt ses sources', interroge: true, depart: true, adresse: ( q ) => `https://fr.wikipedia.org/w/index.php?ns0=1&search=${ encodeURIComponent( q ) }` },
	{ id: 'bnf', nom: 'Catalogue de la BnF', aide: 'références de livres', interroge: true, adresse: ( q ) => `https://catalogue.bnf.fr/rechercher.do?motRecherche=${ encodeURIComponent( q ) }` },
	{ id: 'theses', nom: 'theses.fr', aide: 'thèses françaises', interroge: true, adresse: ( q ) => `https://theses.fr/resultats?q=${ encodeURIComponent( q ) }` },
	{ id: 'isidore', nom: 'Isidore', aide: 'sciences humaines, dans un onglet', adresse: ( q ) => `https://isidore.science/s?q=${ encodeURIComponent( q ) }` },
	{ id: 'openedition', nom: 'OpenEdition', aide: 'livres et revues, dans un onglet', adresse: ( q ) => `https://search.openedition.org/results?q=${ encodeURIComponent( q ) }` },
];

function lienExterne( texte, adresse ) {
	const a = poser( 'a', texte );
	a.href = adresse;
	a.target = '_blank';
	a.rel = 'noopener noreferrer';
	a.title = `${ texte } (nouvel onglet)`;
	return a;
}

function geste( texte, action, classe = '' ) {
	const b = poser( 'button', texte, classe );
	b.type = 'button';
	b.addEventListener( 'click', action );
	return b;
}

/**
 * Rend le passage sélectionné dans une zone, une ligne par paragraphe. Ce qui dépasse de la zone est laissé.
 */
function passageChoisi( zone, selection ) {
	const lignes = [];
	for ( const p of zone.matches( 'p' ) ? [ zone ] : zone.querySelectorAll( 'p' ) ) {
		const choix = selection.getRangeAt( 0 );
		if ( ! choix.intersectsNode( p ) ) {
			continue;
		}
		const partie = document.createRange();
		partie.selectNodeContents( p );
		if ( partie.compareBoundaryPoints( Range.START_TO_START, choix ) < 0 ) {
			partie.setStart( choix.startContainer, choix.startOffset );
		}
		if ( partie.compareBoundaryPoints( Range.END_TO_END, choix ) > 0 ) {
			partie.setEnd( choix.endContainer, choix.endOffset );
		}
		lignes.push( partie.toString().replace( /\s+/g, ( e ) => e.includes( '\u00A0' ) ? '\u00A0' : ' ' ).trim() );
	}
	return lignes.filter( Boolean ).join( '\n' );
}

/**
 * Surligne un passage dans une note affichée. Rend faux s’il ne s’y trouve plus.
 */
function surligner( zone, passage ) {
	const noeuds = [];
	let texte = '';
	for ( const p of zone.querySelectorAll( 'p' ) ) {
		const suite = document.createTreeWalker( p, NodeFilter.SHOW_TEXT );
		while ( suite.nextNode() ) {
			noeuds.push( { noeud: suite.currentNode, debut: texte.length } );
			texte += suite.currentNode.data;
		}
		texte += '\n';
	}
	const mots = passage.trim().split( /\s+/ ).map( ( m ) => m.replace( /[.*+?^${}()|[\]\\]/g, '\\$&' ) );
	const trouve = passage.trim() && texte.match( new RegExp( mots.join( '\\s+' ) ) );
	if ( ! trouve ) {
		return false;
	}
	const fin = trouve.index + trouve[ 0 ].length;
	for ( const { noeud, debut } of noeuds ) {
		const [ a, b ] = [ Math.max( trouve.index, debut ) - debut, Math.min( fin, debut + noeud.length ) - debut ];
		if ( a < b ) {
			const partie = document.createRange();
			partie.setStart( noeud, a );
			partie.setEnd( noeud, b );
			partie.surroundContents( document.createElement( 'mark' ) );
		}
	}
	return true;
}

export class Documentation {
	/**
	 * @param {Object} hote racine(), projet(), scene(), recherche(), creerFiche(), garder(document, pourScene), liensGardes(), rattacher(note, cle, chemin), detacher(note, cle, lien), poserSurMur(chemin), garderPassage(chemin, texte, remarque), changerPassage(nom, texte, remarque), placerPassage(texte, document), passageSurMur(passage, titre), enAttente, annoncer(texte), alerter(erreur).
	 */
	constructor( hote ) {
		this.hote = hote;
		this.vues = [];
		// Le passage sélectionné, et où le garder.
		this.choix = null;
		// Les résumés affichés par une recherche hors du coffre, avec leur document.
		this.resumes = new WeakMap();
		this.passagesOuverts = false;
		this.numero = 0;
		// Pendant le geste, le bloc recouvrirait les lignes que l’on sélectionne : il attend que le bouton soit relâché.
		this.enGeste = false;
		zoneDoc( 'doc-vue' ).addEventListener( 'pointerdown', () => {
			this.enGeste = true;
		} );
		for ( const fin of [ 'pointerup', 'pointercancel' ] ) {
			document.addEventListener( fin, () => {
				if ( this.enGeste ) {
					this.enGeste = false;
					// Firefox met la sélection à jour après le relâchement.
					setTimeout( () => this.suivreSelection() );
				}
			} );
		}
		document.addEventListener( 'selectionchange', () => this.suivreSelection() );
		// Un clic sur le bouton ne doit pas effacer la sélection avant d’agir.
		zoneDoc( 'doc-passage-garder' ).addEventListener( 'mousedown', ( e ) => e.preventDefault() );
		zoneDoc( 'doc-remarque' ).addEventListener( 'input', ( e ) => ajuster( e.target ) );
		zoneDoc( 'doc-passage' ).addEventListener( 'submit', ( e ) => {
			e.preventDefault();
			this.garderChoix();
		} );
		zoneDoc( 'doc-recherche' ).addEventListener( 'submit', ( e ) => {
			e.preventDefault();
			const mots = zoneDoc( 'doc-mots' ).value.trim();
			if ( mots ) {
				this.aller( () => this.chercher( mots ) );
			}
		} );
		zoneDoc( 'doc-ailleurs-chercher' ).addEventListener( 'click', () => {
			const mots = zoneDoc( 'doc-mots' ).value.trim();
			const sites = this.sitesCoches();
			zoneDoc( 'doc-ailleurs-erreur' ).textContent = ! mots ? 'Écrivez d’abord un mot dans la recherche.' : sites.length ? '' : 'Cochez au moins un site.';
			if ( ! mots ) {
				zoneDoc( 'doc-mots' ).focus();
			} else if ( sites.length ) {
				this.aller( this.surLesSites( mots, sites ) );
			}
		} );
		zoneDoc( 'doc-creer' ).addEventListener( 'click', () => hote.creerFiche() );
		this.proposerSites();
	}

	get ouverte() {
		return ! zoneDoc( 'documentation' ).hidden;
	}

	/* Repart de la première vue, pour un autre texte. */
	vider() {
		this.vues = [];
		zoneDoc( 'doc-mots' ).value = '';
		zoneDoc( 'doc-remarque' ).value = '';
		this.choisir( null );
	}

	/* Montre de quoi garder le passage dès que du texte est sélectionné dans un document. */
	suivreSelection() {
		const bloc = zoneDoc( 'doc-passage' );
		if ( this.enGeste || ! this.ouverte || bloc.contains( document.activeElement ) ) {
			return;
		}
		const selection = getSelection();
		const debut = selection.rangeCount && ! selection.isCollapsed && selection.getRangeAt( 0 );
		const zone = debut && [ ...zoneDoc( 'doc-vue' ).querySelectorAll( '.lecture[data-chemin], .resume' ) ].find( ( z ) => debut.intersectsNode( z ) );
		const texte = zone ? passageChoisi( zone, selection ) : '';
		this.choisir( texte ? { texte, chemin: zone.dataset.chemin, resume: this.resumes.get( zone ) } : null );
	}

	choisir( choix ) {
		this.choix = choix;
		zoneDoc( 'doc-passage' ).hidden = ! choix;
		zoneDoc( 'doc-passage-erreur' ).textContent = '';
		if ( choix ) {
			const t = choix.texte.replace( /\s+/g, ' ' );
			zoneDoc( 'doc-passage-texte' ).textContent = `« ${ t.length > 120 ? `${ t.slice( 0, 120 ).trimEnd() }…` : t } »`;
			// Le bloc ne doit pas cacher la fin de ce qui vient d’être sélectionné.
			const cache = getSelection().getRangeAt( 0 ).getBoundingClientRect().bottom + 8 - zoneDoc( 'doc-passage' ).getBoundingClientRect().top;
			if ( cache > 0 ) {
				zoneDoc( 'documentation' ).scrollTop += cache;
			}
		}
	}

	async garderChoix() {
		const { choix } = this;
		const bouton = zoneDoc( 'doc-passage-garder' );
		if ( ! choix || bouton.disabled ) {
			return;
		}
		bouton.disabled = true;
		try {
			// Un résultat de recherche devient d’abord une note : le passage a besoin d’un document.
			const chemin = choix.chemin ?? await choix.resume.creer();
			// Un résumé coupé finit par des points de suspension que le document n’a pas.
			const texte = choix.resume ? choix.texte.replace( /…$/, '' ).trim() : choix.texte;
			const nom = await this.hote.garderPassage( chemin, texte, zoneDoc( 'doc-remarque' ).value );
			zoneDoc( 'doc-remarque' ).value = '';
			zoneDoc( 'doc-remarque' ).style.height = '';
			getSelection().removeAllRanges();
			this.choisir( null );
			if ( choix.chemin ) {
				await this.montrer( true );
			}
			zoneDoc( 'doc-vue' ).focus( { preventScroll: true } );
			this.hote.annoncer( nom ? `Passage gardé dans « ${ nomNote( nom ) } »` : 'Ce passage est déjà gardé' );
		} catch ( erreur ) {
			zoneDoc( 'doc-passage-erreur' ).textContent = `Le passage n’a pas été gardé. Vérifiez que le dossier existe encore, puis recommencez. (${ erreur.message })`;
		} finally {
			bouton.disabled = false;
		}
	}

	/* La liste des sites à cocher. Le choix est gardé dans le navigateur. */
	proposerSites() {
		let gardes = null;
		try {
			gardes = JSON.parse( localStorage.getItem( 'sites' ) );
		} catch {
			// Sans mémoire du navigateur, la liste de départ sert à chaque fois.
		}
		zoneDoc( 'doc-sites' ).replaceChildren( ...SITES.map( ( { id, nom, aide, depart } ) => {
			const li = poser( 'li' );
			const c = poser( 'input' );
			c.type = 'checkbox';
			c.id = `doc-site-${ id }`;
			c.value = id;
			c.checked = Array.isArray( gardes ) ? gardes.includes( id ) : Boolean( depart );
			c.addEventListener( 'change', () => {
				try {
					localStorage.setItem( 'sites', JSON.stringify( this.sitesCoches().map( ( s ) => s.id ) ) );
				} catch {
					// Le choix vaut alors pour cette fois.
				}
			} );
			const l = poser( 'label', nom );
			l.htmlFor = c.id;
			l.append( poser( 'span', aide, 'aide' ) );
			li.append( c, l );
			return li;
		} ) );
	}

	sitesCoches() {
		return SITES.filter( ( s ) => zoneDoc( `doc-site-${ s.id }` ).checked );
	}

	/**
	 * Cherche sur les sites cochés. La vue garde ses réponses : y revenir n’envoie rien de nouveau.
	 */
	surLesSites( mots, sites ) {
		const resultats = poser( 'div', '', 'sites' );
		const choisis = new Map();
		const ligneScene = poser( 'p', '', 'ligne' );
		const scene = poser( 'input' );
		scene.type = 'checkbox';
		scene.id = 'doc-pour-scene';
		const nomScene = poser( 'label', this.hote.dire( 'Rattacher aussi à la scène ouverte' ) );
		nomScene.htmlFor = scene.id;
		ligneScene.append( scene, nomScene );
		const etat = poser( 'p', '', 'erreur' );
		etat.setAttribute( 'role', 'alert' );
		const ajouter = geste( '', async () => {
			etat.textContent = '';
			ajouter.disabled = true;
			const liste = [ ...choisis.values() ];
			try {
				for ( const { document: d, site, caseChoix, fait } of liste ) {
					await this.hote.garder( { ...d, site: site.nom }, scene.checked && Boolean( this.hote.scene() || this.hote.recherche() ) );
					choisis.delete( d.lien );
					caseChoix.disabled = true;
					fait();
				}
			} catch ( erreur ) {
				etat.textContent = `Une note n’a pas été créée. Vérifiez que le dossier existe encore, puis recommencez. (${ erreur.message })`;
			}
			compter();
		}, 'principal' );
		const compter = () => {
			ajouter.disabled = ! choisis.size;
			ajouter.textContent = choisis.size > 1 ? `Créer ${ choisis.size } notes` : 'Créer la note';
		};
		compter();

		let numero = 0;
		const montrerDocument = ( site, d, connus ) => {
			const li = poser( 'li' );
			const c = poser( 'input' );
			c.type = 'checkbox';
			c.id = `doc-choix-${ site.id }-${ ++numero }`;
			const l = poser( 'label', d.titre );
			l.htmlFor = c.id;
			const suite = poser( 'div' );
			const fait = () => suite.append( poser( 'p', 'Dans le dossier de ce texte', 'gardee' ) );
			suite.append( l );
			for ( const t of [ [ d.auteur, d.date ].filter( Boolean ).join( ', ' ), d.nature ] ) {
				if ( t ) {
					suite.append( poser( 'p', t, 'aide' ) );
				}
			}
			let garde = connus.get( d.lien );
			if ( d.resume ) {
				const resume = poser( 'p', d.resume.length > 220 ? `${ d.resume.slice( 0, 220 ).replace( /\s\S*$/, '' ) }…` : d.resume, 'aide resume' );
				this.resumes.set( resume, { creer: async () => {
					garde ??= ( await this.hote.liensGardes() ).get( d.lien );
					if ( ! garde ) {
						garde = await this.hote.garder( { ...d, site: site.nom }, scene.checked && Boolean( this.hote.scene() || this.hote.recherche() ) );
						choisis.delete( d.lien );
						c.checked = c.disabled = true;
						fait();
						compter();
					}
					return garde;
				} } );
				suite.append( resume );
			}
			const voir = poser( 'p' );
			const a = lienExterne( `Lire sur ${ site.nom }`, d.lien );
			a.title = `Lire « ${ d.titre } » sur ${ site.nom } (nouvel onglet)`;
			voir.append( a );
			suite.append( voir );
			if ( connus.has( d.lien ) ) {
				c.checked = c.disabled = true;
				fait();
			}
			c.addEventListener( 'change', () => {
				if ( c.checked ) {
					choisis.set( d.lien, { document: d, site, caseChoix: c, fait } );
				} else {
					choisis.delete( d.lien );
				}
				compter();
			} );
			li.append( c, suite );
			return li;
		};

		for ( const site of sites ) {
			const bloc = poser( 'section' );
			const titre = poser( 'h4', site.nom );
			const annonce = poser( 'p', site.interroge ? 'Recherche en cours...' : 'Ce site ne donne pas ses résultats à l’outil. Ouvrez-le, puis gardez ce que vous trouvez avec « Créer une fiche ».', 'aide' );
			annonce.setAttribute( 'role', 'status' );
			const ouvrir = poser( 'p' );
			ouvrir.append( lienExterne( `Chercher sur ${ site.nom }`, site.adresse( mots ) ) );
			bloc.append( titre, annonce );
			resultats.append( bloc );
			if ( ! site.interroge ) {
				bloc.append( ouvrir );
				continue;
			}
			Promise.all( [ chercherSite( site.id, mots ), this.hote.liensGardes() ] ).then( ( [ { documents, total }, connus ] ) => {
				annonce.textContent = documents.length ? `${ total } résultat${ total > 1 ? 's' : '' }${ total > documents.length ? `, les ${ documents.length } premiers sont affichés` : '' }.` : 'Aucun résultat. Essayez un mot plus général.';
				const ul = poser( 'ul', '', 'trouves' );
				ul.append( ...documents.map( ( d ) => montrerDocument( site, d, connus ) ) );
				bloc.append( ul );
				if ( total > documents.length ) {
					bloc.append( ouvrir );
				}
			} ).catch( ( erreur ) => {
				annonce.textContent = `${ erreur.message } Vous pouvez ouvrir la recherche dans un onglet.`;
				bloc.append( ouvrir );
			} );
		}
		const barre = poser( 'div', '', 'barre' );
		barre.append( ligneScene, etat, ajouter );
		barre.hidden = ! sites.some( ( s ) => s.interroge );
		return () => {
			const recherche = this.hote.recherche();
			ligneScene.hidden = ! this.hote.scene() && ! recherche;
			nomScene.textContent = recherche ? `Rattacher aussi à la recherche « ${ recherche.titre } »` : this.hote.dire( 'Rattacher aussi à la scène ouverte' );
			return [ poser( 'h3', `Hors du coffre : « ${ mots } »` ), resultats, barre ];
		};
	}

	/**
	 * Affiche une vue et la garde pour « Retour ».
	 */
	async aller( vue ) {
		this.vues.push( vue );
		await this.montrer();
		zoneDoc( 'doc-vue' ).focus();
	}

	/**
	 * @param {boolean} surPlace Garde l’endroit de la lecture.
	 */
	async montrer( surPlace = false ) {
		if ( ! this.vues.length ) {
			this.vues.push( () => this.accueil() );
		}
		const vue = this.vues.at( -1 );
		let elements;
		try {
			elements = await vue();
		} catch ( erreur ) {
			elements = [ poser( 'p', `Le coffre ne se lit pas. Vérifiez que le lanceur est ouvert, puis recommencez. (${ erreur.message })`, 'erreur' ) ];
		}
		if ( vue !== this.vues.at( -1 ) ) {
			return;
		}
		if ( this.vues.length > 1 ) {
			elements.unshift( geste( 'Retour', async () => {
				this.vues.pop();
				await this.montrer();
				zoneDoc( 'doc-vue' ).focus();
			} ) );
		}
		// La liste des passages change de hauteur : on se repère sur le début de la note.
		const ecart = ( zoneDoc( 'doc-vue' ).querySelector( '.lecture' )?.offsetTop ?? 0 ) - zoneDoc( 'documentation' ).scrollTop;
		zoneDoc( 'doc-vue' ).replaceChildren( ...elements );
		zoneDoc( 'doc-vue' ).querySelectorAll( 'textarea' ).forEach( ajuster );
		// Le dessin n’apparaît que si la vue n’a aucune note à montrer.
		zoneDoc( 'doc-dessin' ).hidden = Boolean( zoneDoc( 'doc-vue' ).querySelector( '.notes li, .sites, .lecture' ) );
		const lecture = zoneDoc( 'doc-vue' ).querySelector( '.lecture' );
		zoneDoc( 'documentation' ).scrollTop = surPlace && lecture ? lecture.offsetTop - ecart : 0;
		this.suivreSelection();
	}

	liste( chemins, vide ) {
		if ( ! chemins.length ) {
			return poser( 'p', vide, 'aide' );
		}
		const ul = poser( 'ul', '', 'notes' );
		for ( const { chemin, titre = nomNote( chemin ), extrait } of chemins ) {
			const li = poser( 'li' );
			const b = geste( '', () => this.lire( chemin ) );
			b.append( poser( 'span', titre, 'nom' ) );
			for ( const t of [ parentDe( chemin ), extrait ] ) {
				if ( t ) {
					b.append( poser( 'span', t, 'aide' ) );
				}
			}
			li.append( b );
			ul.append( li );
		}
		return ul;
	}

	async accueil() {
		const projet = this.hote.projet();
		const scene = this.hote.scene();
		const elements = [];
		const reliees = async ( note, cle ) => ( await projet.documents( note, cle ) ).filter( ( d ) => d.chemin );
		if ( scene ) {
			elements.push( poser( 'h3', this.hote.dire( 'Pour cette scène' ) ), this.liste( await reliees( scene, 'dossier' ), this.hote.dire( 'Aucune note rattachée à cette scène.' ) ) );
		}
		const fiche = projet.nomFiche && projet.trouver( projet.nomFiche );
		const duTexte = fiche ? await reliees( fiche, 'documentation' ) : [];
		elements.push( poser( 'h3', 'Pour tout le texte' ), this.liste( duTexte, 'Aucune note rattachée. Cherchez-en une, puis cliquez sur « Rattacher à ce texte ».' ) );
		const propres = ( await projet.fichiers() )
			.filter( ( f ) => f.endsWith( '.md' ) && ! /^(?:Scènes|Sections|Modèles|Article\.md|Sommaire\.md)/.test( f.normalize() ) )
			.map( ( f ) => ( { chemin: projet.dansCoffre( f ) } ) );
		const gardes = await projet.passages();
		const autres = propres.filter( ( f ) => ! gardes.some( ( g ) => g.chemin.normalize() === f.chemin.normalize() ) );
		if ( gardes.length ) {
			elements.push( poser( 'h3', 'Passages gardés' ), this.liste( gardes.map( ( { chemin, passages } ) => ( { chemin, extrait: `${ passages.length } passage${ passages.length > 1 ? 's' : '' }` } ) ) ) );
		}
		if ( autres.length ) {
			elements.push( poser( 'h3', 'Dans le dossier du texte' ), this.liste( autres ) );
		}
		elements.push( geste( 'Parcourir le coffre', () => this.aller( () => this.parcourir( '' ) ) ) );
		return elements;
	}

	async chercher( mots ) {
		zoneDoc( 'doc-vue' ).setAttribute( 'aria-busy', 'true' );
		try {
			const { notes, total } = await chercherNotes( this.hote.racine(), mots );
			if ( ! total ) {
				zoneDoc( 'doc-ailleurs' ).open = true;
			}
			const combien = total > notes.length ? `${ total } notes trouvées, les ${ notes.length } premières sont affichées` : `${ total } note${ total > 1 ? 's' : '' } trouvée${ total > 1 ? 's' : '' }`;
			return [ poser( 'h3', `${ combien } pour « ${ mots } »` ), this.liste( notes, 'Essayez un autre mot, ou cherchez hors du coffre.' ) ];
		} finally {
			zoneDoc( 'doc-vue' ).removeAttribute( 'aria-busy' );
		}
	}

	async parcourir( chemin ) {
		const { nom, dossiers, notes } = await listerNotes( this.hote.racine(), chemin );
		const comparer = new Intl.Collator( 'fr', { numeric: true } ).compare;
		const sous = ( n ) => chemin ? `${ chemin }/${ n }` : n;
		const ul = poser( 'ul', '', 'notes' );
		for ( const d of dossiers.sort( comparer ) ) {
			const li = poser( 'li' );
			li.append( geste( `${ d } /`, () => this.aller( () => this.parcourir( sous( d ) ) ) ) );
			ul.append( li );
		}
		return [ poser( 'h3', chemin || nom ), ul, this.liste( notes.sort( comparer ).map( ( n ) => ( { chemin: sous( n ) } ) ), 'Aucune note dans ce dossier.' ) ];
	}

	lire( chemin ) {
		return this.aller( () => this.note( chemin ) );
	}

	/**
	 * Un passage gardé : sa remarque, et ce que l’on peut en faire.
	 */
	passage( note, passage, document, visible ) {
		const li = poser( 'li' );
		const citation = poser( 'blockquote' );
		citation.append( ...passage.texte.split( '\n' ).map( ( l ) => poser( 'p', l ) ) );
		li.append( citation );
		if ( ! visible ) {
			li.append( poser( 'p', 'Ce passage n’est plus dans le document, ou il y a changé.', 'aide' ) );
		}
		const p = poser( 'p', '', 'champ' );
		const l = poser( 'label', 'Remarque' );
		const e = poser( 'textarea' );
		e.id = `passage-${ ++this.numero }`;
		e.rows = 1;
		e.lang = 'fr';
		e.value = passage.remarque;
		l.htmlFor = e.id;
		p.append( l, e );
		const absent = 'Ce passage n’est plus dans la note des passages. Rouvrez le document pour voir ce qu’elle contient.';
		let attente;
		const garder = async () => {
			clearTimeout( attente );
			this.hote.enAttente.delete( garder );
			const v = e.value.trim();
			if ( v === passage.remarque ) {
				return;
			}
			try {
				if ( await this.hote.changerPassage( note.nom, passage.texte, v ) ) {
					passage.remarque = v;
					this.hote.alerter( null );
					this.hote.annoncer( 'Remarque enregistrée' );
				} else {
					zoneDoc( 'alerte' ).textContent = absent;
				}
			} catch ( erreur ) {
				this.hote.alerter( erreur );
			}
		};
		e.addEventListener( 'input', () => {
			ajuster( e );
			this.hote.enAttente.add( garder );
			clearTimeout( attente );
			attente = setTimeout( garder, 2000 );
		} );
		e.addEventListener( 'change', garder );
		const gestes = poser( 'p', '', 'actions' );
		const court = passage.texte.replace( /\s+/g, ' ' ).slice( 0, 60 );
		for ( const [ nom, action ] of [
			[ this.hote.projet().avecSources ? 'Citer' : 'Mettre dans le texte', () => this.hote.placerPassage( passage.texte, document ) ],
			[ 'Poser sur le tableau blanc', async () => {
				await garder();
				await this.hote.passageSurMur( passage, document.titre );
			} ],
			[ 'Retirer', async () => {
				clearTimeout( attente );
				await garder();
				try {
					const fait = await this.hote.changerPassage( note.nom, passage.texte, null );
					await this.montrer( true );
					zoneDoc( 'doc-vue' ).focus( { preventScroll: true } );
					this.hote.annoncer( fait ? 'Passage retiré. Une copie reste dans « Versions ».' : absent );
				} catch ( erreur ) {
					this.hote.alerter( erreur );
				}
			} ],
		] ) {
			const b = geste( nom, action );
			b.setAttribute( 'aria-label', `${ nom } : « ${ court } »` );
			gestes.append( b );
		}
		li.append( p, gestes );
		return li;
	}

	listePassages( note, document, visibles ) {
		const ul = poser( 'ul', '', 'passages' );
		ul.append( ...note.passages.map( ( p, i ) => this.passage( note, p, document, visibles[ i ] ) ) );
		return ul;
	}

	/**
	 * La note des passages d’un document, ouverte pour elle-même.
	 */
	async notePassages( gardee ) {
		const lue = gardee.document ? await lireNote( this.hote.racine(), this.hote.projet().actuel( gardee.document ) ) : {};
		const titre = nomNote( gardee.document || gardee.nom );
		const gestes = poser( 'p', '', 'actions' );
		let visibles = gardee.passages.map( () => true );
		if ( lue.chemin ) {
			gestes.append( geste( 'Lire le document', () => this.lire( lue.chemin ) ) );
			const zone = poser( 'div' );
			zone.append( ...rendre( sansCommentaires( decouper( lue.contenu ).corps ), 0 ) );
			visibles = gardee.passages.map( ( p ) => surligner( zone, p.texte ) );
		} else {
			gestes.append( poser( 'span', 'Le document est introuvable. Il a peut-être changé de nom ou de dossier.', 'erreur' ) );
		}
		const document = { cible: ( lue.chemin ?? gardee.document ).replace( /\.md$/i, '' ), titre, lien: String( proprietes( lue.contenu ?? '' ).lien ?? '' ) };
		return [
			poser( 'h3', nomNote( gardee.nom ) ),
			gestes,
			gardee.passages.length ? this.listePassages( gardee, document, visibles ) : poser( 'p', 'Aucun passage. Ouvrez le document et sélectionnez une phrase.', 'aide' ),
		];
	}

	async note( chemin ) {
		const lue = await lireNote( this.hote.racine(), chemin );
		if ( ! lue.chemin ) {
			return [ poser( 'p', `La note « ${ nomNote( chemin ) } » est introuvable. Elle a peut-être changé de nom ou de dossier.`, 'erreur' ) ];
		}
		const projet = this.hote.projet();
		const scene = this.hote.scene();
		const notesPassages = await projet.passages();
		const ouverte = notesPassages.find( ( n ) => n.chemin.normalize() === lue.chemin.normalize() );
		if ( ouverte ) {
			return this.notePassages( ouverte );
		}
		const gestes = poser( 'p', '', 'actions' );
		const basculer = async ( note, cle, cible ) => {
			const lien = ( await projet.documents( note, cle ) ).find( ( d ) => d.chemin?.normalize() === lue.chemin.normalize() )?.lien;
			gestes.append( expliquer( geste( `${ lien ? 'Détacher' : 'Rattacher' } ${ lien ? 'de' : 'à' } ${ cible }`, async () => {
				await ( lien ? this.hote.detacher( note, cle, lien ) : this.hote.rattacher( note, cle, lue.chemin ) );
				await this.montrer();
				zoneDoc( 'doc-vue' ).focus();
			} ), lien ? 'explique-detacher' : 'explique-rattacher' ) );
		};
		if ( projet.nomFiche && projet.dansTexte( lue.chemin ) === null ) {
			await basculer( projet.trouver( projet.nomFiche ), 'documentation', 'ce texte' );
		}
		if ( scene ) {
			await basculer( scene, 'dossier', this.hote.dire( 'cette scène' ) );
		}
		gestes.append( geste( 'Poser sur le tableau blanc', () => this.hote.poserSurMur( lue.chemin ) ) );
		const etat = proprietes( lue.contenu ).etat;
		const texte = poser( 'div', '', 'lecture' );
		texte.dataset.chemin = lue.chemin;
		texte.append( ...rendre( sansCommentaires( decouper( lue.contenu ).corps ), 0 ) );
		if ( ! texte.childElementCount ) {
			delete texte.dataset.chemin;
			texte.append( poser( 'p', 'Cette note est vide.', 'aide' ) );
		}
		const gardee = await projet.passagesDe( lue.chemin );
		const bloc = [];
		if ( gardee?.passages.length ) {
			const visibles = gardee.passages.map( ( p ) => surligner( texte, p.texte ) );
			const d = poser( 'details', '', 'gardes' );
			d.open = this.passagesOuverts;
			d.addEventListener( 'toggle', () => {
				this.passagesOuverts = d.open;
				d.querySelectorAll( 'textarea' ).forEach( ajuster );
			} );
			d.append(
				poser( 'summary', `Passages gardés (${ gardee.passages.length })` ),
				this.listePassages( gardee, { cible: lue.chemin.replace( /\.md$/i, '' ), titre: nomNote( lue.chemin ), lien: String( proprietes( lue.contenu ).lien ?? '' ) }, visibles ),
			);
			bloc.push( d );
		} else if ( texte.dataset.chemin ) {
			bloc.push( poser( 'p', 'Sélectionnez une phrase pour la surligner et la garder.', 'aide' ) );
		}
		return [ poser( 'h3', nomNote( lue.chemin ) ), poser( 'p', [ parentDe( lue.chemin ), typeof etat === 'string' && etat ].filter( Boolean ).join( ', ' ), 'aide' ), gestes, ...bloc, texte ];
	}
}
