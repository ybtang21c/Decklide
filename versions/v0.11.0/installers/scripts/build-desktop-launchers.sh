#!/usr/bin/env bash
# Cross-compiles installer launchers with desktop mode enabled by default.
set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=common.sh
source "$SCRIPT_DIR/common.sh"

mkdir -p "$BUILD_DIR/darwin" "$BUILD_DIR/linux" "$BUILD_DIR/windows"

build_target() {
  local goos="$1" goarch="$2" output="$3" extra_ldflags="${4:-}"
  printf 'Building %s/%s -> %s\n' "$goos" "$goarch" "$output"
  (
    cd "$VERSION_DIR/portable"
    CGO_ENABLED=0 GOOS="$goos" GOARCH="$goarch" "$GO_BIN" build -trimpath \
      -buildvcs=false \
      -ldflags="-s -w -X main.launcherVersion=$LAUNCHER_VERSION -X main.desktopDefaultMode=true $extra_ldflags" \
      -o "$output" .
  )
}

build_target darwin arm64 "$BUILD_DIR/darwin/decklide"
build_target linux amd64 "$BUILD_DIR/linux/decklide"
build_target windows amd64 "$BUILD_DIR/windows/decklide.exe" "-H=windowsgui"
build_target windows amd64 "$BUILD_DIR/windows/decklide-console.exe"

chmod 0755 "$BUILD_DIR/darwin/decklide" "$BUILD_DIR/linux/decklide"
printf 'Installer launchers built.\n'
