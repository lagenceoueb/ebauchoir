/**
 * Déplacer une scène à la souris dans le plan. Au clavier et au doigt, la liste « Rang » fait la même chose.
 *
 * Firefox ne laisse pas glisser un bouton avec l’attribut « draggable » : les gestes sont suivis ici.
 */
const SEUIL = 6;
const BORD = 40;

/**
 * @param {HTMLElement} plan    Colonne du plan.
 * @param {Function}    deposer Reçoit le nom de la scène, son rang d’arrivée (à partir de 0) et le chapitre.
 */
export function suivreGlisser( plan, deposer ) {
	let geste = null;
	const boutons = ( zone ) => [ ...zone.querySelectorAll( 'button[data-scene]' ) ].filter( ( b ) => b.dataset.scene !== geste.nom );

	/* Le rang d’arrivée dans une liste, et la hauteur du trait. */
	function rangDans( liste, y ) {
		const autres = boutons( liste );
		const cadres = autres.map( ( b ) => b.getBoundingClientRect() );
		const position = cadres.filter( ( c ) => c.top + c.height / 2 < y ).length;
		const haut = ! cadres.length ? liste.getBoundingClientRect().top : position ? cadres[ position - 1 ].bottom : cadres[ 0 ].top;
		return { position, haut };
	}

	function chercher( x, y ) {
		const cadre = plan.getBoundingClientRect();
		if ( x < cadre.left || x > cadre.right || y < cadre.top || y > cadre.bottom ) {
			return null;
		}
		const liste = plan.querySelector( '#plan-liste' );
		const chapitres = [ ...liste.querySelectorAll( 'details[data-chapitre]' ) ];
		if ( ! chapitres.length ) {
			return { ...rangDans( liste, y ), chapitre: '' };
		}
		// Le chapitre sous la souris, ou le dernier au-dessus d’elle.
		const c = chapitres.findLast( ( d ) => d.getBoundingClientRect().top <= y ) ?? chapitres[ 0 ];
		const ici = c.open ? rangDans( c.querySelector( 'ol' ), y ) : { position: boutons( c ).length, haut: c.getBoundingClientRect().bottom };
		return { ...ici, chapitre: c.dataset.chapitre };
	}

	function montrer() {
		const { x, y, fantome, trait, dx, dy } = geste;
		fantome.style.left = `${ x - dx }px`;
		fantome.style.top = `${ y - dy }px`;
		geste.but = chercher( x, y );
		trait.hidden = ! geste.but;
		if ( geste.but ) {
			const { left, width } = plan.querySelector( '#plan-liste' ).getBoundingClientRect();
			trait.style.left = `${ left }px`;
			trait.style.width = `${ width }px`;
			trait.style.top = `${ geste.but.haut - 2 }px`;
		}
	}

	/* Près du bord, le plan défile. */
	function defiler() {
		if ( ! geste?.fantome ) {
			return;
		}
		const { top, bottom } = plan.getBoundingClientRect();
		const pas = geste.y < top + BORD ? -8 : geste.y > bottom - BORD ? 8 : 0;
		if ( pas && geste.but ) {
			plan.scrollTop += pas;
			montrer();
		}
		requestAnimationFrame( defiler );
	}

	function prendre() {
		const { bouton } = geste;
		const cadre = bouton.getBoundingClientRect();
		const fantome = document.createElement( 'div' );
		fantome.className = 'fantome';
		fantome.setAttribute( 'aria-hidden', 'true' );
		fantome.append( ...[ ...bouton.childNodes ].map( ( n ) => n.cloneNode( true ) ) );
		fantome.style.width = `${ cadre.width }px`;
		const trait = document.createElement( 'div' );
		trait.className = 'arrivee';
		document.body.append( fantome, trait );
		document.body.classList.add( 'glisse-scene' );
		bouton.classList.add( 'partie' );
		// Le fantôme suit la souris par en dessous, pour laisser voir le trait.
		Object.assign( geste, { fantome, trait, dx: -14, dy: -10 } );
		requestAnimationFrame( defiler );
	}

	function finir() {
		geste.fantome?.remove();
		geste.trait?.remove();
		geste.bouton.classList.remove( 'partie' );
		document.body.classList.remove( 'glisse-scene' );
		geste = null;
	}

	plan.addEventListener( 'pointerdown', ( e ) => {
		const bouton = e.target.closest( 'button[data-scene]' );
		if ( ! geste && bouton && e.button === 0 && e.pointerType !== 'touch' ) {
			geste = { bouton, nom: bouton.dataset.scene, x0: e.clientX, y0: e.clientY };
		}
	} );
	window.addEventListener( 'pointermove', ( e ) => {
		if ( ! geste ) {
			return;
		}
		Object.assign( geste, { x: e.clientX, y: e.clientY } );
		if ( ! geste.fantome && Math.hypot( e.clientX - geste.x0, e.clientY - geste.y0 ) < SEUIL ) {
			return;
		}
		if ( ! geste.fantome ) {
			prendre();
		}
		montrer();
	} );
	window.addEventListener( 'pointerup', () => {
		if ( ! geste ) {
			return;
		}
		const { fantome, but, nom, bouton } = geste;
		const liste = bouton.closest( 'ol' );
		const chapitre = bouton.closest( 'details[data-chapitre]' )?.dataset.chapitre ?? '';
		const depart = liste ? [ ...liste.querySelectorAll( 'button[data-scene]' ) ].indexOf( bouton ) : -1;
		finir();
		if ( ! fantome ) {
			return;
		}
		// Le clic qui suit n’ouvre pas la scène.
		const taire = ( e ) => e.stopPropagation();
		window.addEventListener( 'click', taire, { capture: true, once: true } );
		setTimeout( () => window.removeEventListener( 'click', taire, { capture: true } ) );
		if ( but && ! ( but.position === depart && but.chapitre === chapitre ) ) {
			deposer( nom, but.position, but.chapitre );
		}
	} );
	const abandonner = () => geste && finir();
	window.addEventListener( 'pointercancel', abandonner );
	window.addEventListener( 'blur', abandonner );
	window.addEventListener( 'keydown', ( e ) => {
		if ( e.key === 'Escape' && geste?.fantome ) {
			e.preventDefault();
			finir();
		}
	}, true );
}
