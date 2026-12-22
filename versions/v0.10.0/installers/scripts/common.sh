#!/usr/bin/env bash
# Shared paths and helpers for the v0.10.0 installer build scripts.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
INSTALLER_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
VERSION_DIR="$(cd "$INSTALLER_DIR/.." && pwd)"
REPO_ROOT="$(cd "$VERSION_DIR/../.." && pwd)"
DIST_DIR="$VERSION_DIR/dist"
PACKAGE_DIR="$INSTALLER_DIR/packages"
BUILD_DIR="$INSTALLER_DIR/build"
GO_LICENSE="$VERSION_DIR/portable/GO-LICENSE.txt"
ICON_FILE="$INSTALLER_DIR/assets/Decklide.ico"

die() {
  printf 'error: %s\n' "$*" >&2
  exit 1
}

require_file() {
  [[ -f "$1" ]] || die "missing required file: $1"
}

# The project's repo-local Go toolchain takes precedence in this workspace;
# otherwise a normal `go` from PATH is used.
GO_BIN="${GO_BIN:-}"
if [[ -z "$GO_BIN" ]]; then
  if [[ -x "$REPO_ROOT/.tooling/go/bin/go" ]]; then
    GO_BIN="$REPO_ROOT/.tooling/go/bin/go"
  else
    GO_BIN="$(command -v go || true)"
  fi
fi
[[ -n "$GO_BIN" ]] || die "Go is required (set GO_BIN or add go to PATH)"
[[ -x "$GO_BIN" ]] || die "Go binary is not executable: $GO_BIN"

NODE_BIN="${NODE_BIN:-$(command -v node || true)}"
[[ -n "$NODE_BIN" ]] || die "Node is required (set NODE_BIN or add node to PATH)"

if [[ -d "$REPO_ROOT/.tooling" ]]; then
  export GOCACHE="${GOCACHE:-$REPO_ROOT/.tooling/go-cache}"
  export GOPATH="${GOPATH:-$REPO_ROOT/.tooling/go-work}"
fi

require_file "$DIST_DIR/version.json"
require_file "$VERSION_DIR/portable/VERSION"

APP_VERSION="$("$NODE_BIN" -e "console.log(JSON.parse(require('fs').readFileSync(process.argv[1], 'utf8')).version)" "$DIST_DIR/version.json")"
REQUIREMENTS_BASELINE="$("$NODE_BIN" -e "console.log(JSON.parse(require('fs').readFileSync(process.argv[1], 'utf8')).requirementsBaseline || '')" "$DIST_DIR/version.json")"
LAUNCHER_VERSION="$(tr -d '[:space:]' < "$VERSION_DIR/portable/VERSION")"
[[ -n "$APP_VERSION" ]] || die "could not read app version from $DIST_DIR/version.json"
[[ -n "$LAUNCHER_VERSION" ]] || die "could not read launcher version from $VERSION_DIR/portable/VERSION"

# NSIS's VIProductVersion needs a four-part numeric version.
IFS=. read -r _version_major _version_minor _version_patch <<< "$APP_VERSION"
APP_VERSION_NUMERIC="${_version_major:-0}.${_version_minor:-0}.${_version_patch:-0}.0"

sha256_file() {
  if command -v shasum >/dev/null 2>&1; then
    shasum -a 256 "$1" | awk '{print $1}'
  else
    sha256sum "$1" | awk '{print $1}'
  fi
}

write_sha256_sidecar() {
  local file="$1" directory base digest
  directory="$(dirname "$file")"
  base="$(basename "$file")"
  digest="$(sha256_file "$file")"
  printf '%s  %s\n' "$digest" "$base" > "$file.sha256"
}

write_version_file() {
  local destination="$1"
  cat > "$destination" <<VERSIONEOF
Decklide ${APP_VERSION} (public preview)
Launcher: ${LAUNCHER_VERSION}
Requirements baseline: ${REQUIREMENTS_BASELINE:-unknown}
Source version directory: versions/v0.10.0
Distribution model: lightweight installer using system Chrome/Edge/Chromium, no bundled browser
Gate 0 / P0-B: not yet passed; this is a public preview, not a stable release
VERSIONEOF
}

copy_common_legal() {
  local destination="$1"
  mkdir -p "$destination"
  cp "$VERSION_DIR/LICENSE" "$destination/LICENSE"
  cp "$VERSION_DIR/NOTICE" "$destination/NOTICE"
  cp "$VERSION_DIR/docs/THIRD_PARTY_NOTICES.md" "$destination/THIRD_PARTY_NOTICES.md"
  cp "$GO_LICENSE" "$destination/GO-LICENSE.txt"
}

require_launcher() {
  require_file "$BUILD_DIR/$1"
}
