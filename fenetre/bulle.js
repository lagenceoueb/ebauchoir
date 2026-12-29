/**
 * Dit en une phrase le rôle d’un bouton, au survol et avec la touche Tab.
 * Les phrases sont dans « explications », en bas de la page : un lecteur d’écran les lit par aria-describedby.
 */
const ATTENTE_BULLE = 500;
// Le temps d’amener la souris sur la bulle sans la perdre.
const SURSIS_BULLE = 200;

export function expliquer( bouton, id ) {
	bouton.setAttribute( 'aria-describedby', id );
	return bouton;
}

export function suivreExplications( bulle ) {
	let cible = null;
	let minuterie = 0;
	let auClavier = false;

	const phrase = ( b ) => b && document.querySelector( `#explications > [id="${ b.getAttribute( 'aria-describedby' ) }"]` )?.textContent;
	const bouton = ( e ) => e instanceof Element ? e.closest( 'button[aria-describedby]' ) : null;

	function cacher() {
		clearTimeout( minuterie );
		if ( bulle.matches( ':popover-open' ) ) {
			bulle.hidePopover();
		}
	}

	function montrer() {
		const texte = cible?.isConnected && phrase( cible );
		if ( ! texte ) {
			return;
		}
		bulle.textContent = texte;
		bulle.showPopover();
		const b = cible.getBoundingClientRect();
		const { width, height } = bulle.getBoundingClientRect();
		const large = document.documentElement.clientWidth;
		const dessous = b.bottom + 6;
		bulle.style.left = `${ Math.max( 8, Math.min( b.left, large - width - 8 ) ) }px`;
		bulle.style.top = `${ dessous + height > window.innerHeight - 8 ? Math.max( 8, b.top - height - 6 ) : dessous }px`;
	}

	function viser( b ) {
		if ( b === cible ) {
			return;
		}
		cacher();
		cible = b;
		if ( phrase( b ) ) {
			minuterie = setTimeout( montrer, ATTENTE_BULLE );
		}
	}

	document.addEventListener( 'pointerover', ( e ) => {
		if ( e.pointerType === 'touch' ) {
			return;
		}
		if ( bulle.contains( e.target ) ) {
			clearTimeout( minuterie );
			return;
		}
		const b = bouton( e.target );
		if ( b ) {
			if ( b === cible && bulle.matches( ':popover-open' ) ) {
				clearTimeout( minuterie );
			}
			viser( b );
		} else if ( cible && ! ( auClavier && cible === document.activeElement ) ) {
			// La souris a quitté le bouton.
			clearTimeout( minuterie );
			minuterie = setTimeout( () => viser( null ), bulle.matches( ':popover-open' ) ? SURSIS_BULLE : 0 );
		}
	} );
	document.documentElement.addEventListener( 'pointerleave', () => viser( null ) );

	// Seule la touche Tab compte : un bouton où l’outil place le curseur reste muet.
	document.addEventListener( 'keydown', ( e ) => {
		auClavier = e.key === 'Tab';
		cacher();
	}, true );
	document.addEventListener( 'pointerdown', () => {
		auClavier = false;
		cacher();
	}, true );
	document.addEventListener( 'focusin', ( e ) => auClavier && viser( bouton( e.target ) ) );
	document.addEventListener( 'focusout', ( e ) => e.target === cible && viser( null ) );
	window.addEventListener( 'blur', cacher );
	document.addEventListener( 'scroll', cacher, true );
}
