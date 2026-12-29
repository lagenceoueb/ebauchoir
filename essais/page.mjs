/* Lance Ébauchoir sur une copie d’un dossier et ouvre sa page. NAVIGATEUR : firefox (par défaut), chromium ou webkit. */
import { execFileSync, spawn } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
const outils = await import( process.env.PLAYWRIGHT ?? 'playwright' );

const racine = fileURLToPath( new URL( '..', import.meta.url ) );
const dossier = process.env.DOSSIER ?? join( racine, 'Exemple' );
export const fichiers = readdirSync( dossier, { recursive: true, withFileTypes: true } ).filter( ( f ) => f.isFile() )
	.map( ( f ) => [ join( f.parentPath, f.name ).slice( dossier.length + 1 ).replaceAll( '\\', '/' ), readFileSync( join( f.parentPath, f.name ), 'utf8' ) ] );
const travail = mkdtempSync( join( tmpdir(), 'essai-' ) );
export const reglagesGardes = () => JSON.parse( readFileSync( reglages, 'utf8' ) );
export const copie = join( travail, 'Exemple' );
cpSync( dossier, copie, { recursive: true } );

const programme = join( travail, process.platform === 'win32' ? 'ebauchoir.exe' : 'ebauchoir' );
execFileSync( process.execPath, [ join( racine, 'assembler.mjs' ) ] );
execFileSync( 'go', [ 'build', '-o', programme, '.' ], { cwd: join( racine, 'lanceur' ), stdio: 'inherit' } );
const port = 20000 + Math.floor( Math.random() * 10000 );
export const adresse = `http://localhost:${ port }/`;
const reglages = join( travail, 'reglages.json' );
// Un atelier déjà choisi par défaut. PREMIER : comme au tout premier lancement, sans réglages.
if ( process.env.ATELIER && ! process.env.PREMIER ) {
	writeFileSync( reglages, JSON.stringify( { coffre: copie, dossiers: { [ copie ]: process.env.ATELIER }, sousDossier: 'Outil d\'écriture' } ) );
}
// La liste des coffres que tient Obsidian, dont un coffre effacé depuis.
if ( process.env.ATELIER ) {
	mkdirSync( join( travail, 'obsidian' ) );
	mkdirSync( join( travail, 'Autre coffre', 'Notes' ), { recursive: true } );
	writeFileSync( join( travail, 'obsidian', 'obsidian.json' ), JSON.stringify( { vaults: {
		a: { path: join( travail, 'Autre coffre' ), ts: 1 },
		b: { path: copie, ts: 2, open: true },
		c: { path: join( travail, 'Effacé' ), ts: 3 },
	} } ) );
}
export const options = [ '-sans-navigateur', '-port', port, '-reglages', reglages, ...( process.env.ATELIER ? [] : [ '-dossier', copie ] ) ];

let service;
process.on( 'exit', () => service?.kill() );
export async function lancer() {
	service = spawn( programme, options, { stdio: [ 'ignore', 'pipe', 'inherit' ], env: { ...process.env, XDG_CONFIG_HOME: travail, HOME: travail, USERPROFILE: travail } } );
	await new Promise( ( resoudre, rejeter ) => {
		service.stdout.on( 'data', ( t ) => String( t ).includes( 'Laissez' ) && resoudre() );
		service.on( 'exit', ( code ) => rejeter( new Error( `Le lanceur s’est arrêté (${ code }).` ) ) );
	} );
}
export const finLanceur = () => service.exitCode !== null || service.signalCode ? Promise.resolve( service.exitCode ) : new Promise( ( r ) => service.on( 'exit', r ) );
export async function arreter() {
	service.kill();
	await finLanceur();
}
export const relancerSansRien = () => String( execFileSync( programme, options ) );
await lancer();

export const navigateur = await outils[ process.env.NAVIGATEUR ?? 'firefox' ].launch();
export const page = await ( await navigateur.newContext( { viewport: { width: 1366, height: 768 } } ) ).newPage();
page.setDefaultTimeout( 5000 );
// En plein écran, Échap appartient au navigateur : seul « ecran.mjs » l’essaie.
await page.addInitScript( () => localStorage.getItem( 'plein-ecran' ) ?? localStorage.setItem( 'plein-ecran', 'non' ) );
export const erreurs = [];
// Firefox refuse la mémoire du navigateur à la page vide du départ : cette erreur n’est pas celle de l’outil.
page.on( 'pageerror', ( e ) => page.url() !== 'about:blank' && erreurs.push( e.message ) );
page.on( 'console', ( m ) => m.type() === 'error' && ! /CONNECTION_REFUSED/.test( m.text() ) && erreurs.push( m.text() ) );
await page.goto( adresse );

export const lire = async ( c ) => readFileSync( join( copie, c ) );
export const lister = async ( c ) => readdirSync( join( copie, c ) ).sort();
export const ecrire = async ( c, t ) => writeFileSync( join( copie, c ), t );
export const sauve = () => page.waitForFunction( () => /^Enregistré/.test( document.querySelector( '#enregistrement' ).textContent ) );
export const photo = ( n ) => process.env.PHOTOS && page.screenshot( { path: join( process.env.PHOTOS, `${ n }.png` ) } );
export async function ouvrir() {
	await page.click( '#ouvrir' );
	await page.waitForSelector( '#dialogue-lieu[open]' );
	await page.check( '#dl-autre' );
	await page.click( '#dl-valider' );
	await page.click( '#dd-ouvrir' );
}
export async function fermer() {
	await navigateur.close();
	await arreter();
	rmSync( travail, { recursive: true } );
}
export async function choisirTexte( nom, ou = page ) {
	await ou.waitForSelector( '#choix-ouvrir' );
	await ou.selectOption( '#choix-texte', { label: nom } );
	await ou.click( '#choix-ouvrir' );
}
export async function changerPour( nom ) {
	await page.click( '#changer-texte' );
	await page.selectOption( '#dx-texte', { label: nom } );
	await page.click( '#dx-ouvrir' );
}
