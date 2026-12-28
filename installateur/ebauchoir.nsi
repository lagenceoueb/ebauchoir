; Installateur Windows d’Ébauchoir, lancé par construire.mjs avec VERSION, PROGRAMME et SORTIE.
; Il installe pour l’utilisateur seul, sans droits d’administrateur, et sert aussi à mettre à jour.
; Il n’efface que les fichiers qu’il a posés : jamais un texte, jamais les réglages.
Unicode true
!include LogicLib.nsh
!include FileFunc.nsh
!include WordFunc.nsh

!define CLE "Software\Microsoft\Windows\CurrentVersion\Uninstall\Ebauchoir"

Name "Ébauchoir"
OutFile "${SORTIE}"
InstallDir "$LOCALAPPDATA\Programs\Ebauchoir"
RequestExecutionLevel user
ManifestDPIAware true
SetCompressor /SOLID lzma
Icon "${__FILEDIR__}/ebauchoir.ico"
UninstallIcon "${__FILEDIR__}/ebauchoir.ico"
AutoCloseWindow true
ShowInstDetails nevershow
ShowUninstDetails nevershow
BrandingText "Ébauchoir ${VERSION}"

LoadLanguageFile "${NSISDIR}/Contrib/Language files/French.nlf"
VIProductVersion "${VERSION}.0"
VIAddVersionKey /LANG=${LANG_FRENCH} ProductName "Ébauchoir"
VIAddVersionKey /LANG=${LANG_FRENCH} ProductVersion "${VERSION}"
VIAddVersionKey /LANG=${LANG_FRENCH} FileVersion "${VERSION}"
VIAddVersionKey /LANG=${LANG_FRENCH} FileDescription "Installation d’Ébauchoir"
VIAddVersionKey /LANG=${LANG_FRENCH} CompanyName "Jm Silone"
VIAddVersionKey /LANG=${LANG_FRENCH} LegalCopyright "Jm Silone"

UninstallText "Ébauchoir va être retiré de cet ordinateur. Vos textes et vos réglages restent en place."

Page instfiles
UninstPage uninstConfirm
UninstPage instfiles

; Arrête Ébauchoir, puis efface son programme. Windows garde le fichier un instant après l’arrêt.
!macro RetirerProgramme
	${If} ${FileExists} "$INSTDIR\Ebauchoir.exe"
		DetailPrint "Arrêt d’Ébauchoir"
		ExecWait '"$INSTDIR\Ebauchoir.exe" -arreter'
		StrCpy $0 0
		${Do}
			ClearErrors
			Delete "$INSTDIR\Ebauchoir.exe"
			${IfNot} ${Errors}
				${ExitDo}
			${EndIf}
			IntOp $0 $0 + 1
			${If} $0 >= 20
				MessageBox MB_OK|MB_ICONEXCLAMATION "Ébauchoir est encore ouvert. Cliquez sur « Quitter » à l’accueil d’Ébauchoir, puis recommencez." /SD IDOK
				SetErrorLevel 1
				Quit
			${EndIf}
			Sleep 250
		${Loop}
	${EndIf}
!macroend

Section
	!insertmacro RetirerProgramme
	SetOutPath "$INSTDIR"
	File "${PROGRAMME}/Ebauchoir.exe"
	File "${PROGRAMME}/LISEZ-MOI.md"
	File "${__FILEDIR__}/ebauchoir.ico"
	WriteUninstaller "$INSTDIR\Désinstaller.exe"

	CreateShortcut "$SMPROGRAMS\Ébauchoir.lnk" "$INSTDIR\Ebauchoir.exe" "" "$INSTDIR\ebauchoir.ico"
	; Une icône retirée du bureau n’y revient pas à la mise à jour, sauf une fois, en venant d’avant la 0.15.2 (nouvelle icône).
	ReadRegStr $1 HKCU "${CLE}" "DisplayVersion"
	${If} $1 != ""
		${VersionCompare} $1 "0.15.2" $5
	${EndIf}
	${If} $1 == ""
	${OrIf} $5 == 2
		CreateShortcut "$DESKTOP\Ébauchoir.lnk" "$INSTDIR\Ebauchoir.exe" "" "$INSTDIR\ebauchoir.ico"
	${EndIf}

	; Demande à Windows de relire les icônes : sinon il peut garder l’ancienne en mémoire.
	System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'

	WriteRegStr HKCU "${CLE}" "DisplayName" "Ébauchoir"
	WriteRegStr HKCU "${CLE}" "DisplayVersion" "${VERSION}"
	WriteRegStr HKCU "${CLE}" "Publisher" "Jm Silone"
	WriteRegStr HKCU "${CLE}" "DisplayIcon" "$INSTDIR\ebauchoir.ico"
	WriteRegStr HKCU "${CLE}" "InstallLocation" "$INSTDIR"
	WriteRegStr HKCU "${CLE}" "UninstallString" '"$INSTDIR\Désinstaller.exe"'
	WriteRegStr HKCU "${CLE}" "QuietUninstallString" '"$INSTDIR\Désinstaller.exe" /S'
	WriteRegDWORD HKCU "${CLE}" "NoModify" 1
	WriteRegDWORD HKCU "${CLE}" "NoRepair" 1
	SectionGetSize 0 $2
	WriteRegDWORD HKCU "${CLE}" "EstimatedSize" $2
SectionEnd

; /MAJ : Ébauchoir a lancé la mise à jour depuis sa page, qui attend le retour du programme.
Function .onInstSuccess
	${GetParameters} $3
	ClearErrors
	${GetOptions} $3 "/MAJ" $4
	${IfNot} ${Errors}
		Exec '"$INSTDIR\Ebauchoir.exe" -sans-navigateur'
	${ElseIfNot} ${Silent}
		Exec '"$INSTDIR\Ebauchoir.exe"'
	${EndIf}
FunctionEnd

Section Uninstall
	!insertmacro RetirerProgramme
	Delete "$INSTDIR\LISEZ-MOI.md"
	Delete "$INSTDIR\ebauchoir.ico"
	Delete "$INSTDIR\Désinstaller.exe"
	; Sans /r : le dossier reste si quelqu’un y a rangé autre chose.
	RMDir "$INSTDIR"
	Delete "$SMPROGRAMS\Ébauchoir.lnk"
	Delete "$DESKTOP\Ébauchoir.lnk"
	DeleteRegKey HKCU "${CLE}"
SectionEnd
