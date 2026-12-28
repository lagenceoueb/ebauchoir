/**
 * Le panneau « Documentation » : chercher une note du coffre, la lire à côté du texte, la rattacher par un lien.
 */
import { decouper, proprietes, sansCommentaires } from '../noyau/lire.js';
import { chercherNotes, chercherSite, listerNotes, lireNote } from '../noyau/relais.js';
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

export class Documentation {
	/**
	 * @param {Object} hote racine(), projet(), scene(), recherche(), creerFiche(), garder(document, pourScene), liensGardes(), rattacher(note, cle, chemin), detacher(note, cle, lien), poserSurMur(chemin).
	 */
	constructor( hote ) {
		this.hote = hote;
		this.vues = [];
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
			for ( const t of [ [ d.auteur, d.date ].filter( Boolean ).join( ', ' ), d.nature, d.resume.length > 220 ? `${ d.resume.slice( 0, 220 ).replace( /\s\S*$/, '' ) }…` : d.resume ] ) {
				if ( t ) {
					suite.append( poser( 'p', t, 'aide' ) );
				}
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

	async montrer() {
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
		zoneDoc( 'doc-vue' ).replaceChildren( ...elements );
		// Le dessin n’apparaît que si la vue n’a aucune note à montrer.
		zoneDoc( 'doc-dessin' ).hidden = Boolean( zoneDoc( 'doc-vue' ).querySelector( '.notes li, .sites, .lecture' ) );
		zoneDoc( 'documentation' ).scrollTop = 0;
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
		if ( propres.length ) {
			elements.push( poser( 'h3', 'Dans le dossier du texte' ), this.liste( propres ) );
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

	async note( chemin ) {
		const lue = await lireNote( this.hote.racine(), chemin );
		if ( ! lue.chemin ) {
			return [ poser( 'p', `La note « ${ nomNote( chemin ) } » est introuvable. Elle a peut-être changé de nom ou de dossier.`, 'erreur' ) ];
		}
		const projet = this.hote.projet();
		const scene = this.hote.scene();
		const gestes = poser( 'p', '', 'actions' );
		const basculer = async ( note, cle, cible ) => {
			const lien = ( await projet.documents( note, cle ) ).find( ( d ) => d.chemin?.normalize() === lue.chemin.normalize() )?.lien;
			gestes.append( geste( `${ lien ? 'Détacher' : 'Rattacher' } ${ lien ? 'de' : 'à' } ${ cible }`, async () => {
				await ( lien ? this.hote.detacher( note, cle, lien ) : this.hote.rattacher( note, cle, lue.chemin ) );
				await this.montrer();
				zoneDoc( 'doc-vue' ).focus();
			} ) );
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
		texte.append( ...rendre( sansCommentaires( decouper( lue.contenu ).corps ), 0 ) );
		if ( ! texte.childElementCount ) {
			texte.append( poser( 'p', 'Cette note est vide.', 'aide' ) );
		}
		return [ poser( 'h3', nomNote( lue.chemin ) ), poser( 'p', [ parentDe( lue.chemin ), typeof etat === 'string' && etat ].filter( Boolean ).join( ', ' ), 'aide' ), gestes, texte ];
	}
}
