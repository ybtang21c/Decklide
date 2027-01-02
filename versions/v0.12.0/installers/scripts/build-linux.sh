#!/usr/bin/env bash
# Builds Linux x64 DEB and RPM packages with nfpm.
set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=common.sh
source "$SCRIPT_DIR/common.sh"

NFPM_BIN="${NFPM_BIN:-}"
if [[ -z "$NFPM_BIN" ]]; then
  if [[ -x "$REPO_ROOT/.tooling/bin/nfpm" ]]; then
    NFPM_BIN="$REPO_ROOT/.tooling/bin/nfpm"
  else
    NFPM_BIN="$(command -v nfpm || true)"
  fi
fi
[[ -n "$NFPM_BIN" && -x "$NFPM_BIN" ]] || die "nfpm is required (set NFPM_BIN or install nfpm)"
require_launcher "linux/decklide"
require_file "$INSTALLER_DIR/linux/nfpm.yaml.in"
require_file "$INSTALLER_DIR/linux/README.txt"
require_file "$INSTALLER_DIR/linux/decklide"
require_file "$INSTALLER_DIR/linux/decklide.desktop"

LINUX_BUILD="$BUILD_DIR/linux"
DOCS_STAGE="$LINUX_BUILD/docs"
EXAMPLES_STAGE="$LINUX_BUILD/examples"
rm -rf "$DOCS_STAGE" "$EXAMPLES_STAGE"
mkdir -p "$DOCS_STAGE" "$EXAMPLES_STAGE" "$PACKAGE_DIR"
cp -R "$DIST_DIR/examples"/. "$EXAMPLES_STAGE/"
cp "$INSTALLER_DIR/linux/README.txt" "$DOCS_STAGE/README.txt"
copy_common_legal "$DOCS_STAGE"
write_version_file "$DOCS_STAGE/VERSION.txt"

CONFIG="$LINUX_BUILD/nfpm.yaml"
sed \
  -e "s|@VERSION@|$APP_VERSION|g" \
  -e "s|@RELEASE@|preview1|g" \
  -e "s|@LAUNCHER@|$BUILD_DIR/linux/decklide|g" \
  -e "s|@DIST@|$DIST_DIR|g" \
  -e "s|@WRAPPER@|$INSTALLER_DIR/linux/decklide|g" \
  -e "s|@DESKTOP@|$INSTALLER_DIR/linux/decklide.desktop|g" \
  -e "s|@ICON512@|$VERSION_DIR/public/icons/icon-512.png|g" \
  -e "s|@ICON192@|$VERSION_DIR/public/icons/icon-192.png|g" \
  -e "s|@DOCS_DIR@|$DOCS_STAGE|g" \
  -e "s|@EXAMPLES@|$EXAMPLES_STAGE|g" \
  "$INSTALLER_DIR/linux/nfpm.yaml.in" > "$CONFIG"

DEB_NAME="Decklide-${LAUNCHER_VERSION}-linux-x64.deb"
RPM_NAME="Decklide-${LAUNCHER_VERSION}-linux-x64.rpm"
DEB_PATH="$PACKAGE_DIR/$DEB_NAME"
RPM_PATH="$PACKAGE_DIR/$RPM_NAME"
"$NFPM_BIN" package --config "$CONFIG" --packager deb --target "$DEB_PATH"
"$NFPM_BIN" package --config "$CONFIG" --packager rpm --target "$RPM_PATH"
require_file "$DEB_PATH"
require_file "$RPM_PATH"
write_sha256_sidecar "$DEB_PATH"
write_sha256_sidecar "$RPM_PATH"
printf 'Linux artifacts:\n  %s\n  %s\n  %s.sha256\n  %s.sha256\n' \
  "$DEB_PATH" "$RPM_PATH" "$DEB_PATH" "$RPM_PATH"
