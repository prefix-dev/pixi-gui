; Hooks for the Windows (NSIS) installer of Pixi GUI.
; Gets included by Tauri's installer template, see `bundle.windows.nsis.installerHooks`.

; Note: this file is included before the template defines PRODUCTNAME, MAINBINARYNAME etc.
; Those can only be used inside of the macros, which get expanded later on.

!macro NSIS_HOOK_POSTINSTALL
  Push $R8
  Push $R9

  ; Offer Pixi GUI in the "Open with" menu of *.toml files, without becoming the default app.
  ; (Tauri's `fileAssociations` would take over the file type, which is too invasive for .toml)
  WriteRegStr SHCTX "Software\Classes\Applications\${MAINBINARYNAME}.exe" "FriendlyAppName" "${PRODUCTNAME}"
  WriteRegStr SHCTX "Software\Classes\Applications\${MAINBINARYNAME}.exe\SupportedTypes" ".toml" ""
  WriteRegStr SHCTX "Software\Classes\Applications\${MAINBINARYNAME}.exe\shell\open\command" "" '"$INSTDIR\${MAINBINARYNAME}.exe" "%1"'
  WriteRegStr SHCTX "Software\Classes\.toml\OpenWithList\${MAINBINARYNAME}.exe" "" ""

  ; Optionally make the bundled pixi available on the command line.
  ; The app does the actual work (copy to ~/.pixi/bin + PATH update), so the logic is shared
  ; with the other platforms. It never overwrites an already installed pixi.
  ;   - Updates don't ask again
  ;   - Installers without UI (/S or /P) only install it when /PIXICLI is passed
  ${If} $UpdateMode <> 1
  ${AndIfNot} ${FileExists} "$PROFILE\.pixi\bin\pixi.exe"
    StrCpy $R9 0

    ${If} ${Silent}
    ${OrIf} $PassiveMode = 1
      ClearErrors
      ${GetOptions} $CMDLINE "/PIXICLI" $R8
      ${IfNot} ${Errors}
        StrCpy $R9 1
      ${EndIf}
    ${Else}
      ${If} ${Cmd} `MessageBox MB_YESNO|MB_ICONQUESTION "Do you also want to install the pixi command line tool?$\n$\nThis makes the 'pixi' command available in your terminal." IDYES`
        StrCpy $R9 1
      ${EndIf}
    ${EndIf}

    ${If} $R9 = 1
      DetailPrint "Installing the pixi command line tool..."
      ClearErrors
      ExecWait '"$INSTDIR\${MAINBINARYNAME}.exe" --install-cli' $R8
      ${If} ${Errors}
      ${OrIf} $R8 <> 0
        DetailPrint "Could not install the pixi command line tool (exit code $R8)"
      ${EndIf}
    ${EndIf}
  ${EndIf}

  Pop $R9
  Pop $R8
!macroend

!macro NSIS_HOOK_POSTUNINSTALL
  ; Keep the registration when the uninstaller runs as part of an update.
  ; The pixi command line tool is intentionally left alone: it lives in ~/.pixi and is
  ; independent of Pixi GUI once installed.
  ${If} $UpdateMode <> 1
    DeleteRegKey SHCTX "Software\Classes\Applications\${MAINBINARYNAME}.exe"
    DeleteRegKey SHCTX "Software\Classes\.toml\OpenWithList\${MAINBINARYNAME}.exe"
  ${EndIf}
!macroend
