Unicode True
!include "MUI2.nsh"

!ifndef APP_VERSION
  !define APP_VERSION "0.10.0"
!endif
!ifndef APP_VERSION_NUMERIC
  !define APP_VERSION_NUMERIC "0.10.0.0"
!endif
!ifndef LAUNCHER_VERSION
  !define LAUNCHER_VERSION "0.10.0-preview"
!endif
!ifndef STAGE_DIR
  !error "STAGE_DIR is required (path to the staged Windows payload)"
!endif
!ifndef OUT_FILE
  !error "OUT_FILE is required"
!endif
!ifndef ICON_FILE
  !error "ICON_FILE is required"
!endif

!define APP_NAME "Decklide"
!define APP_DISPLAY "${APP_NAME} ${APP_VERSION} Preview"
!define UNINSTALL_KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\Decklide"

Name "${APP_DISPLAY}"
Caption "Decklide 安装"
BrandingText "Decklide ${APP_VERSION} Preview"
OutFile "${OUT_FILE}"
InstallDir "$LOCALAPPDATA\Programs\Decklide"
InstallDirRegKey HKCU "Software\Decklide" "InstallDir"
RequestExecutionLevel user
SetCompressor /SOLID lzma
VIProductVersion "${APP_VERSION_NUMERIC}"
VIAddVersionKey "ProductName" "${APP_NAME}"
VIAddVersionKey "FileDescription" "Decklide lightweight installer (public preview)"
VIAddVersionKey "FileVersion" "${APP_VERSION}"
VIAddVersionKey "ProductVersion" "${APP_VERSION} Preview"
VIAddVersionKey "CompanyName" "Blueband21c"
VIAddVersionKey "LegalCopyright" "Copyright 2026 Blueband21c"

!define MUI_ABORTWARNING
!define MUI_ICON "${ICON_FILE}"
!define MUI_UNICON "${ICON_FILE}"
!define MUI_WELCOMEPAGE_TITLE "安装 ${APP_DISPLAY}"
!define MUI_WELCOMEPAGE_TEXT "Decklide 是本地优先的只读 Markdown/Deckset 幻灯片查看器。$\r$\n$\r$\n这是 Decklide v${APP_VERSION} 预览的未签名安装器；Gate 0 / P0-B 与正式平台验收仍未通过，不是稳定发行版。$\r$\n$\r$\n安装器按当前用户安装，不要求管理员权限。需要系统已有 Microsoft Edge 或 Google Chrome。"
!define MUI_FINISHPAGE_RUN "$INSTDIR\decklide.exe"
!define MUI_FINISHPAGE_RUN_TEXT "立即运行 Decklide"
!define MUI_FINISHPAGE_SHOWREADME "$INSTDIR\README.txt"
!define MUI_FINISHPAGE_SHOWREADME_TEXT "查看说明文件"

!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "SimpChinese"

Function .onInit
  SetShellVarContext current
FunctionEnd

Section "Decklide" SecMain
  SectionIn RO
  SetShellVarContext current
  SetOutPath "$INSTDIR"
  File "${STAGE_DIR}/decklide.exe"
  File "${STAGE_DIR}/decklide-console.exe"
  File "${STAGE_DIR}/README.txt"
  File "${STAGE_DIR}/LICENSE"
  File "${STAGE_DIR}/NOTICE"
  File "${STAGE_DIR}/THIRD_PARTY_NOTICES.md"
  File "${STAGE_DIR}/NSIS-COPYING.txt"
  File "${STAGE_DIR}/GO-LICENSE.txt"
  File "${STAGE_DIR}/VERSION.txt"
  File "${STAGE_DIR}/Decklide.ico"
  SetOutPath "$INSTDIR\web"
  File /r "${STAGE_DIR}/web/*.*"
  SetOutPath "$INSTDIR\examples"
  File /r "${STAGE_DIR}/examples/*.*"
  SetOutPath "$INSTDIR"

  WriteUninstaller "$INSTDIR\uninstall.exe"
  WriteRegStr HKCU "Software\Decklide" "InstallDir" "$INSTDIR"

  CreateDirectory "$SMPROGRAMS\Decklide"
  CreateShortCut "$SMPROGRAMS\Decklide\Decklide.lnk" "$INSTDIR\decklide.exe" "" "$INSTDIR\Decklide.ico" 0
  CreateShortCut "$SMPROGRAMS\Decklide\卸载 Decklide.lnk" "$INSTDIR\uninstall.exe" "" "$INSTDIR\Decklide.ico" 0
  CreateShortCut "$DESKTOP\Decklide.lnk" "$INSTDIR\decklide.exe" "" "$INSTDIR\Decklide.ico" 0

  WriteRegStr HKCU "${UNINSTALL_KEY}" "DisplayName" "${APP_DISPLAY}"
  WriteRegStr HKCU "${UNINSTALL_KEY}" "DisplayVersion" "${APP_VERSION}"
  WriteRegStr HKCU "${UNINSTALL_KEY}" "Publisher" "Blueband21c"
  WriteRegStr HKCU "${UNINSTALL_KEY}" "DisplayIcon" "$INSTDIR\Decklide.ico"
  WriteRegStr HKCU "${UNINSTALL_KEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${UNINSTALL_KEY}" "UninstallString" '"$INSTDIR\uninstall.exe"'
  WriteRegStr HKCU "${UNINSTALL_KEY}" "QuietUninstallString" '"$INSTDIR\uninstall.exe" /S'
  WriteRegDWORD HKCU "${UNINSTALL_KEY}" "NoModify" 1
  WriteRegDWORD HKCU "${UNINSTALL_KEY}" "NoRepair" 1
SectionEnd

Section "Uninstall"
  SetShellVarContext current
  Delete "$SMPROGRAMS\Decklide\Decklide.lnk"
  Delete "$SMPROGRAMS\Decklide\卸载 Decklide.lnk"
  RMDir "$SMPROGRAMS\Decklide"
  Delete "$DESKTOP\Decklide.lnk"
  DeleteRegKey HKCU "${UNINSTALL_KEY}"
  DeleteRegKey HKCU "Software\Decklide"
  RMDir /r "$INSTDIR"
SectionEnd
