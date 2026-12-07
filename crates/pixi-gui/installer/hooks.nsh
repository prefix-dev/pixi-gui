; Hooks for the Windows (NSIS) installer of Pixi GUI.
; Gets included by Tauri's installer template, see `bundle.windows.nsis.installerHooks`.

; Note: this file is included before the template defines PRODUCTNAME, MAINBINARYNAME etc.
; Those can only be used inside of the macros, which get expanded later on.

!macro NSIS_HOOK_POSTINSTALL
  ; Offer Pixi GUI in the "Open with" menu of *.toml files, without becoming the default app.
  ; (Tauri's `fileAssociations` would take over the file type, which is too invasive for .toml)
  WriteRegStr SHCTX "Software\Classes\Applications\${MAINBINARYNAME}.exe" "FriendlyAppName" "${PRODUCTNAME}"
  WriteRegStr SHCTX "Software\Classes\Applications\${MAINBINARYNAME}.exe\SupportedTypes" ".toml" ""
  WriteRegStr SHCTX "Software\Classes\Applications\${MAINBINARYNAME}.exe\shell\open\command" "" '"$INSTDIR\${MAINBINARYNAME}.exe" "%1"'
  WriteRegStr SHCTX "Software\Classes\.toml\OpenWithList\${MAINBINARYNAME}.exe" "" ""
!macroend

!macro NSIS_HOOK_POSTUNINSTALL
  ; Keep the registration when the uninstaller runs as part of an update.
  ; The pixi command line tool (which the app offers to install) is intentionally left alone:
  ; it lives in ~/.pixi and is independent of Pixi GUI once installed.
  ${If} $UpdateMode <> 1
    DeleteRegKey SHCTX "Software\Classes\Applications\${MAINBINARYNAME}.exe"
    DeleteRegKey SHCTX "Software\Classes\.toml\OpenWithList\${MAINBINARYNAME}.exe"
  ${EndIf}
!macroend
