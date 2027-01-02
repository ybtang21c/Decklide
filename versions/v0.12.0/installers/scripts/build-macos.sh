#!/usr/bin/env bash
# Builds the unsigned (ad-hoc signed) macOS app bundle, DMG and PKG.
set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=common.sh
source "$SCRIPT_DIR/common.sh"

[[ "$(uname -s)" == "Darwin" ]] || die "macOS packaging must run on macOS"
require_launcher "darwin/decklide"
require_file "$INSTALLER_DIR/assets/Decklide.icns"
require_file "$INSTALLER_DIR/macos/Info.plist.in"
require_file "$INSTALLER_DIR/macos/README.txt"

MACOS_BUILD="$BUILD_DIR/macos"
rm -rf "$MACOS_BUILD"
APP="$MACOS_BUILD/Decklide.app"
mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources/web" "$APP/Contents/Resources/legal"

cp "$BUILD_DIR/darwin/decklide" "$APP/Contents/MacOS/decklide"
chmod 0755 "$APP/Contents/MacOS/decklide"
ditto "$DIST_DIR" "$APP/Contents/Resources/web"
# Keep a readable copy of the bundled example outside web/ for external editing.
mkdir -p "$APP/Contents/Resources/examples"
ditto "$DIST_DIR/examples" "$APP/Contents/Resources/examples"
cp "$INSTALLER_DIR/assets/Decklide.icns" "$APP/Contents/Resources/Decklide.icns"
cp "$INSTALLER_DIR/macos/README.txt" "$APP/Contents/Resources/README.txt"
copy_common_legal "$APP/Contents/Resources/legal"
write_version_file "$APP/Contents/Resources/VERSION.txt"
sed "s/@APP_VERSION@/$APP_VERSION/g" "$INSTALLER_DIR/macos/Info.plist.in" > "$APP/Contents/Info.plist"
plutil -lint "$APP/Contents/Info.plist" >/dev/null
printf 'APPL????' > "$APP/Contents/PkgInfo"

# Local test packages are ad-hoc signed. This is not a Developer ID signature
# and does not remove Gatekeeper's "unidentified developer" warning.
codesign --force --deep --sign - "$APP"
codesign --verify --deep --strict --verbose=2 "$APP" 2>&1

# DMG with drag-to-Applications layout plus a copy of the first-run notes.
DMG_ROOT="$MACOS_BUILD/dmg-root"
DMG_NAME="Decklide-${LAUNCHER_VERSION}-macos-arm64.dmg"
DMG_PATH="$PACKAGE_DIR/$DMG_NAME"
mkdir -p "$DMG_ROOT" "$PACKAGE_DIR"
cp -R "$APP" "$DMG_ROOT/Decklide.app"
ln -s /Applications "$DMG_ROOT/Applications"
cp "$INSTALLER_DIR/macos/README.txt" "$DMG_ROOT/README.txt"
hdiutil create -volname "Decklide ${APP_VERSION} Preview" \
  -srcfolder "$DMG_ROOT" -ov -format UDZO "$DMG_PATH" >/dev/null
hdiutil verify "$DMG_PATH" >/dev/null
write_sha256_sidecar "$DMG_PATH"

# PKG installs the same bundle into /Applications. It is unsigned; the app is
# ad-hoc signed. A local user may be asked for an administrator password.
PKG_ROOT="$MACOS_BUILD/pkg-root"
PKG_NAME="Decklide-${LAUNCHER_VERSION}-macos-arm64.pkg"
PKG_PATH="$PACKAGE_DIR/$PKG_NAME"
mkdir -p "$PKG_ROOT/Applications"
cp -R "$APP" "$PKG_ROOT/Applications/Decklide.app"
# PackageKit can stall while inferring bundle components when pkgbuild reads a
# deep resource tree from under a user-managed path. Stage the same root in a
# short /tmp path for the package build; the installed layout is unchanged.
PKG_STAGE_ROOT="$(mktemp -d /tmp/decklide-pkgroot.XXXXXX)"
trap 'rm -rf "$PKG_STAGE_ROOT"' EXIT
ditto "$PKG_ROOT/Applications" "$PKG_STAGE_ROOT/Applications"
pkgbuild --root "$PKG_STAGE_ROOT" --install-location "/" \
  --identifier "com.blueband21c.decklide.pkg" --version "$APP_VERSION" \
  --ownership recommended "$PKG_PATH" >/dev/null
write_sha256_sidecar "$PKG_PATH"

printf 'macOS artifacts:\n  %s\n  %s\n' "$DMG_PATH" "$PKG_PATH"
printf '  %s.sha256\n  %s.sha256\n' "$DMG_PATH" "$PKG_PATH"
