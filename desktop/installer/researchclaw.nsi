; ResearchClaw Windows Installer (NSIS)
; ======================================================================
; Build with: makensis desktop\installer\researchclaw.nsi
; Requires:   NSIS 3.10+  (https://nsis.sourceforge.io)
; Input:      desktop\dist\ResearchClaw\  (PyInstaller --onedir output)
; Output:     desktop\installer\ResearchClaw-Setup.exe
; ======================================================================

!include "MUI2.nsh"
!include "FileFunc.nsh"

; ── Metadata ─────────────────────────────────────────────────────────────

!define PRODUCT_NAME        "ResearchClaw"
!define PRODUCT_VERSION     "0.1.0"
!define PRODUCT_PUBLISHER   "ResearchClaw Team"
!define PRODUCT_WEB_SITE    "https://researchclaw.github.io"
!define PRODUCT_DIR_REGKEY  "Software\${PRODUCT_NAME}"
!define PRODUCT_UNINST_KEY  "Software\Microsoft\Windows\CurrentVersion\Uninstall\${PRODUCT_NAME}"

; Build paths (relative to this .nsi file)
!define DIST_DIR            "..\..\desktop\dist\ResearchClaw"

; ── General settings ─────────────────────────────────────────────────────

Name                        "${PRODUCT_NAME} ${PRODUCT_VERSION}"
OutFile                     "ResearchClaw-Setup-${PRODUCT_VERSION}.exe"
InstallDir                  "$PROGRAMFILES64\${PRODUCT_NAME}"
InstallDirRegKey            HKLM "${PRODUCT_DIR_REGKEY}" "InstallDir"
RequestExecutionLevel       admin
SetCompressor               /SOLID lzma
SetCompressorDictSize       32

; ── MUI Configuration ────────────────────────────────────────────────────

!define MUI_ABORTWARNING
!define MUI_ICON                "..\icon.ico"
!define MUI_UNICON              "..\icon.ico"
!define MUI_WELCOMEFINISHPAGE_BITMAP_NOSTRETCH

; Pages
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_LICENSE  "..\..\LICENSE"
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!define MUI_FINISHPAGE_RUN      "$INSTDIR\ResearchClaw.exe"
!define MUI_FINISHPAGE_RUN_TEXT "Launch ${PRODUCT_NAME}"
!insertmacro MUI_PAGE_FINISH

; Uninstaller pages
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES

; Language
!insertmacro MUI_LANGUAGE "English"

; ── Install section ──────────────────────────────────────────────────────

Section "Install" SecInstall
    SetOutPath "$INSTDIR"

    ; Copy all files from PyInstaller output
    File /r "${DIST_DIR}\*.*"

    ; Create uninstaller
    WriteUninstaller "$INSTDIR\Uninstall.exe"

    ; Start menu shortcuts
    CreateDirectory "$SMPROGRAMS\${PRODUCT_NAME}"
    CreateShortCut  "$SMPROGRAMS\${PRODUCT_NAME}\${PRODUCT_NAME}.lnk" \
                    "$INSTDIR\ResearchClaw.exe"
    CreateShortCut  "$SMPROGRAMS\${PRODUCT_NAME}\Uninstall.lnk" \
                    "$INSTDIR\Uninstall.exe"

    ; Desktop shortcut
    CreateShortCut "$DESKTOP\${PRODUCT_NAME}.lnk" "$INSTDIR\ResearchClaw.exe"

    ; Registry: install info for Add/Remove Programs
    WriteRegStr HKLM "${PRODUCT_UNINST_KEY}" "DisplayName"      "${PRODUCT_NAME}"
    WriteRegStr HKLM "${PRODUCT_UNINST_KEY}" "UninstallString"  "$INSTDIR\Uninstall.exe"
    WriteRegStr HKLM "${PRODUCT_UNINST_KEY}" "DisplayIcon"      "$INSTDIR\ResearchClaw.exe"
    WriteRegStr HKLM "${PRODUCT_UNINST_KEY}" "Publisher"        "${PRODUCT_PUBLISHER}"
    WriteRegStr HKLM "${PRODUCT_UNINST_KEY}" "URLInfoAbout"     "${PRODUCT_WEB_SITE}"
    WriteRegStr HKLM "${PRODUCT_UNINST_KEY}" "DisplayVersion"   "${PRODUCT_VERSION}"

    ; Calculate installed size
    ${GetSize} "$INSTDIR" "/S=0K" $0 $1 $2
    IntFmt $0 "0x%08X" $0
    WriteRegDWORD HKLM "${PRODUCT_UNINST_KEY}" "EstimatedSize" "$0"

    ; Registry: install directory
    WriteRegStr HKLM "${PRODUCT_DIR_REGKEY}" "InstallDir" "$INSTDIR"
SectionEnd

; ── Uninstall section ────────────────────────────────────────────────────

Section "Uninstall"
    ; Remove files
    RMDir /r "$INSTDIR"

    ; Remove shortcuts
    Delete "$DESKTOP\${PRODUCT_NAME}.lnk"
    RMDir /r "$SMPROGRAMS\${PRODUCT_NAME}"

    ; Remove registry keys
    DeleteRegKey HKLM "${PRODUCT_UNINST_KEY}"
    DeleteRegKey HKLM "${PRODUCT_DIR_REGKEY}"
SectionEnd

; ── Version info ─────────────────────────────────────────────────────────

VIProductVersion                "${PRODUCT_VERSION}.0"
VIFileVersion                   "${PRODUCT_VERSION}.0"
VIAddVersionKey "ProductName"   "${PRODUCT_NAME}"
VIAddVersionKey "ProductVersion" "${PRODUCT_VERSION}"
VIAddVersionKey "CompanyName"   "${PRODUCT_PUBLISHER}"
VIAddVersionKey "FileDescription" "${PRODUCT_NAME} Installer"
VIAddVersionKey "LegalCopyright" "Copyright 2026 ${PRODUCT_PUBLISHER}"
