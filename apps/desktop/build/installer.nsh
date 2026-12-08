; SPDX-License-Identifier: AGPL-3.0-only
;
; "Open in Adminium Designer" on Windows: the `adminium:` scheme.
;
; electron-builder's NSIS target writes no keys for `protocols` (it registers
; file associations only), so the installer writes them here. The command puts
; the link after `--`: Chromium reads no switch after it, so a page cannot add
; one to the line, and the app reads the link only there
; (src/main/template-link.ts). SHELL_CONTEXT follows the install: the user's own
; keys for a per-user install, the machine's for a per-machine one.

!macro customInstall
  WriteRegStr SHELL_CONTEXT "Software\Classes\adminium" "" "URL:Adminium template link"
  WriteRegStr SHELL_CONTEXT "Software\Classes\adminium" "URL Protocol" ""
  WriteRegStr SHELL_CONTEXT "Software\Classes\adminium\DefaultIcon" "" "$appExe,0"
  WriteRegStr SHELL_CONTEXT "Software\Classes\adminium\shell\open\command" "" '"$appExe" -- "%1"'
!macroend

!macro customUnInstall
  DeleteRegKey SHELL_CONTEXT "Software\Classes\adminium"
!macroend
