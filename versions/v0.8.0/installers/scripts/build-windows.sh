#!/usr/bin/env bash
# Builds the per-user Windows x64 NSIS installer.
set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=common.sh
source "$SCRIPT_DIR/common.sh"

NSIS_BIN="${NSIS_BIN:-}"
if [[ -z "$NSIS_BIN" ]]; then
  if [[ -x "$REPO_ROOT/.tooling/nsis/makensis/3.13/bin/makensis" ]]; then
    NSIS_BIN="$REPO_ROOT/.tooling/nsis/makensis/3.13/bin/makensis"
  else
    NSIS_BIN="$(command -v makensis || true)"
  fi
fi
[[ -n "$NSIS_BIN" && -x "$NSIS_BIN" ]] || die "NSIS makensis is required (set NSIS_BIN or install NSIS)"
if [[ -d "$REPO_ROOT/.tooling/nsis/makensis/3.13/share/nsis" && -z "${NSISDIR:-}" ]]; then
  export NSISDIR="$REPO_ROOT/.tooling/nsis/makensis/3.13/share/nsis"
fi
if [[ -z "${NSISDIR:-}" ]]; then
  # A system NSIS installation usually finds its own data directory.
  unset NSISDIR || true
fi

require_launcher "windows/decklide.exe"
require_launcher "windows/decklide-console.exe"
require_file "$INSTALLER_DIR/windows/Decklide.nsi"
require_file "$INSTALLER_DIR/windows/README.txt"
require_file "$ICON_FILE"
require_file "$INSTALLER_DIR/windows/NSIS-COPYING.txt"

WINDOWS_BUILD="$BUILD_DIR/windows"
STAGE="$WINDOWS_BUILD/stage"
OUT_NAME="Decklide-${LAUNCHER_VERSION}-windows-x64-setup.exe"
OUT_PATH="$PACKAGE_DIR/$OUT_NAME"
rm -rf "$STAGE"
mkdir -p "$STAGE/web" "$STAGE/examples" "$PACKAGE_DIR"
cp "$BUILD_DIR/windows/decklide.exe" "$STAGE/decklide.exe"
cp "$BUILD_DIR/windows/decklide-console.exe" "$STAGE/decklide-console.exe"
cp -R "$DIST_DIR"/. "$STAGE/web/"
cp -R "$DIST_DIR/examples"/. "$STAGE/examples/"
cp "$INSTALLER_DIR/windows/README.txt" "$STAGE/README.txt"
copy_common_legal "$STAGE"
cp "$INSTALLER_DIR/windows/NSIS-COPYING.txt" "$STAGE/NSIS-COPYING.txt"
write_version_file "$STAGE/VERSION.txt"
cp "$ICON_FILE" "$STAGE/Decklide.ico"

(
  cd "$WINDOWS_BUILD"
  "$NSIS_BIN" \
    -DAPP_VERSION="$APP_VERSION" \
    -DAPP_VERSION_NUMERIC="$APP_VERSION_NUMERIC" \
    -DLAUNCHER_VERSION="$LAUNCHER_VERSION" \
    -DSTAGE_DIR="$STAGE" \
    -DOUT_FILE="$OUT_PATH" \
    -DICON_FILE="$ICON_FILE" \
    "$INSTALLER_DIR/windows/Decklide.nsi"
)
require_file "$OUT_PATH"
write_sha256_sidecar "$OUT_PATH"
printf 'Windows artifact:\n  %s\n  %s.sha256\n' "$OUT_PATH" "$OUT_PATH"
