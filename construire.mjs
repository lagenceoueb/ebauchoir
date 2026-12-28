/* Construit dans « sorties » l’installateur Windows et les archives Mac et Linux : node construire.mjs. Demande Go, NSIS et la commande zip. */
import { execFileSync } from 'node:child_process';
import { chmodSync, cpSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ici = fileURLToPath( new URL( '.', import.meta.url ) );
const { version } = JSON.parse( readFileSync( join( ici, 'package.json' ), 'utf8' ) );
const sorties = join( ici, 'sorties' );
const CIBLES = {
	windows: [ [ 'windows', 'amd64', 'Ebauchoir.exe' ] ],
	mac: [ [ 'darwin', 'arm64', 'Ebauchoir (puce Apple)' ], [ 'darwin', 'amd64', 'Ebauchoir (Intel)' ] ],
	linux: [ [ 'linux', 'amd64', 'Ebauchoir' ] ],
};

rmSync( sorties, { recursive: true, force: true } );
execFileSync( process.execPath, [ join( ici, 'assembler.mjs' ) ] );
for ( const [ systeme, programmes ] of Object.entries( CIBLES ) ) {
	const travail = join( sorties, systeme );
	const dossier = join( travail, 'Ebauchoir' );
	mkdirSync( dossier, { recursive: true } );
	for ( const [ GOOS, GOARCH, nom ] of programmes ) {
		execFileSync( 'go', [ 'build', '-trimpath', '-ldflags', `-s -w${ GOOS === 'windows' ? ' -H windowsgui' : '' } -X main.version=${ version }`, '-o', join( dossier, nom ), '.' ], {
			cwd: join( ici, 'lanceur' ),
			env: { ...process.env, GOOS, GOARCH, CGO_ENABLED: '0' },
			stdio: 'inherit',
		} );
		chmodSync( join( dossier, nom ), 0o755 );
	}
	cpSync( join( ici, 'README.md' ), join( dossier, 'LISEZ-MOI.md' ) );
	if ( systeme === 'windows' ) {
		execFileSync( 'makensis', [ '-V2', '-INPUTCHARSET', 'UTF8', `-DVERSION=${ version }`, `-DPROGRAMME=${ dossier }`, `-DSORTIE=${ join( sorties, `Installer-Ebauchoir-${ version }.exe` ) }`, join( ici, 'installateur', 'ebauchoir.nsi' ) ], { stdio: 'inherit' } );
		rmSync( travail, { recursive: true } );
		continue;
	}
	cpSync( join( ici, 'Exemple' ), join( dossier, 'Exemple' ), { recursive: true } );
	execFileSync( 'zip', [ '-qr', join( sorties, `ebauchoir-${ version }-${ systeme }.zip` ), 'Ebauchoir' ], { cwd: travail } );
	rmSync( travail, { recursive: true } );
}
