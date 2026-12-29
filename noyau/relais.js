/**
 * Un dossier de l’ordinateur, lu et écrit par le lanceur.
 *
 * Mêmes méthodes que FileSystemDirectoryHandle, que Firefox et Safari n’ont pas pour les dossiers de l’ordinateur.
 */
const TYPES = { svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', avif: 'image/avif' };

function erreurNommee( message, nom ) {
	return Object.assign( new Error( message ), { name: nom } );
}

async function demander( methode, geste, { id = '', chemin = null, corps } = {} ) {
	let reponse;
	try {
		reponse = await fetch( `/api/${ geste }${ chemin === null ? '' : `?chemin=${ encodeURIComponent( chemin ) }` }`, {
			method: methode,
			headers: { 'X-Relais': '1', 'X-Dossier': id },
			body: corps,
		} );
	} catch {
		throw erreurNommee( 'Le lanceur ne répond plus. Relancez Ébauchoir, puis fermez la nouvelle page et revenez à celle-ci.', 'NetworkError' );
	}
	if ( ! reponse.ok ) {
		const { erreur } = await reponse.json().catch( () => ( {} ) );
		throw erreurNommee( erreur ?? `Le lanceur a répondu ${ reponse.status }.`, reponse.status === 404 ? 'NotFoundError' : 'NotAllowedError' );
	}
	return reponse;
}

class FichierRelais {
	constructor( id, chemin, nom ) {
		Object.assign( this, { kind: 'file', id, chemin, name: nom } );
	}

	async getFile() {
		const reponse = await demander( 'GET', 'fichier', this );
		return new File( [ await reponse.arrayBuffer() ], this.name, { type: TYPES[ this.name.split( '.' ).at( -1 ).toLowerCase() ] ?? '' } );
	}

	async createWritable() {
		const parties = [];
		return {
			write: async ( partie ) => {
				parties.push( partie );
			},
			abort: async () => {},
			close: () => demander( 'PUT', 'fichier', { ...this, corps: new Blob( parties ) } ),
		};
	}
}

class DossierRelais {
	constructor( id, chemin, nom, plus = {} ) {
		Object.assign( this, { kind: 'directory', id, chemin, name: nom, ...plus } );
	}

	sous( nom ) {
		return this.chemin ? `${ this.chemin }/${ nom }` : nom;
	}

	async lister() {
		const { elements } = await ( await demander( 'GET', 'liste', this ) ).json();
		if ( ! elements ) {
			throw erreurNommee( `Le dossier « ${ this.name } » est introuvable.`, 'NotFoundError' );
		}
		return elements;
	}

	async* entries() {
		const elements = await this.lister();
		for ( const { nom, dossier } of elements ) {
			yield [ nom, new ( dossier ? DossierRelais : FichierRelais )( this.id, this.sous( nom ), nom ) ];
		}
	}

	async* values() {
		for await ( const [ , element ] of this.entries() ) {
			yield element;
		}
	}

	async getDirectoryHandle( nom, { create = false } = {} ) {
		const dossier = new DossierRelais( this.id, this.sous( nom ), nom );
		await ( create ? demander( 'POST', 'dossier', dossier ) : dossier.lister() );
		return dossier;
	}

	async getFileHandle( nom ) {
		return new FichierRelais( this.id, this.sous( nom ), nom );
	}
}

const recu = ( d ) => d && new DossierRelais( d.id, '', d.nom, { coffre: d.coffre, atelier: d.atelier, maison: d.maison, complet: d.complet } );

/**
 * Rend l’atelier, le dernier dossier choisi, le dossier d’Ébauchoir et le nom du sous-dossier de l’outil. Donne aussi la version.
 */
export async function etatRelais() {
	const { version, atelier, dernier, maison, sousDossier } = await ( await demander( 'GET', 'etat' ) ).json();
	return { version, atelier: recu( atelier ), dernier: recu( dernier ), maison: recu( maison ), sousDossier };
}

/**
 * Liste les sous-dossiers d’un dossier de l’ordinateur. Sans chemin, part du dernier dossier choisi.
 */
export async function parcourir( chemin = '' ) {
	return ( await demander( 'GET', 'parcourir', { chemin } ) ).json();
}

export async function choisirDossier( chemin ) {
	return recu( ( await ( await demander( 'POST', 'choisir', { chemin } ) ).json() ).dossier );
}

/**
 * Rend les coffres connus d’Obsidian, les choix par défaut et le sous-dossier de l’outil.
 */
export async function emplacements() {
	return ( await demander( 'GET', 'emplacements' ) ).json();
}

export async function dossiersDuCoffre( chemin ) {
	return ( await demander( 'GET', 'coffre', { chemin } ) ).json();
}

export async function choisirEmplacement( choix ) {
	const { dossier, sousDossier } = await ( await demander( 'POST', 'emplacement', { corps: JSON.stringify( choix ) } ) ).json();
	return { dossier: recu( dossier ), sousDossier };
}

/**
 * Cherche des mots dans les notes du coffre. Rend les plus proches d’abord, et le nombre total.
 */
export async function chercherNotes( dossier, mots ) {
	return ( await demander( 'GET', 'documentation/chercher', { id: dossier.id, chemin: mots } ) ).json();
}

/**
 * Liste les dossiers et les notes d’un dossier du coffre.
 */
export async function listerNotes( dossier, chemin ) {
	return ( await demander( 'GET', 'documentation/liste', { id: dossier.id, chemin } ) ).json();
}

/**
 * Lit une note du coffre, par son chemin ou par le nom écrit dans un lien. « chemin » est nul si elle n’existe pas.
 */
export async function lireNote( dossier, lien ) {
	return ( await demander( 'GET', 'documentation/note', { id: dossier.id, chemin: lien } ) ).json();
}

/**
 * Dit si Git est installé et si un dossier est relié à un dépôt.
 */
export async function etatDepot( dossier, chemin ) {
	return ( await demander( 'GET', 'git', { id: dossier.id, chemin } ) ).json();
}

/**
 * Prend les textes du dépôt et envoie ceux d’ici. Rend ce qui a été reçu, envoyé et gardé en double.
 */
export async function synchroniserDepot( dossier, chemin ) {
	return ( await demander( 'POST', 'git/synchroniser', { id: dossier.id, chemin } ) ).json();
}

export async function relierDepot( dossier, chemin, adresse ) {
	return ( await demander( 'POST', 'git/relier', { id: dossier.id, chemin, corps: JSON.stringify( { adresse } ) } ) ).json();
}

/**
 * Interroge un site par le lanceur. Rend les premiers documents et le nombre total.
 */
export async function chercherSite( site, mots ) {
	return ( await demander( 'GET', `recherche/${ site }`, { chemin: mots } ) ).json();
}

/* La version publiée sur GitHub si elle est plus récente, sinon rien. Avec « maintenant », GitHub est interrogé sans attendre. */
export async function versionPubliee( maintenant = false ) {
	return ( await ( await demander( 'GET', maintenant ? 'mise-a-jour?maintenant' : 'mise-a-jour' ) ).json() ).nouvelle;
}

export function installerVersion() {
	return demander( 'POST', 'mise-a-jour' );
}

export function arreter() {
	return demander( 'POST', 'arreter' );
}
