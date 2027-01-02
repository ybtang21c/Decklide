#!/usr/bin/env bash
set -euo pipefail

PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
REPO_ROOT="$(cd "$PROJECT_DIR/../../.." && pwd)"
GO_BIN="${GO_BIN:-$REPO_ROOT/.tooling/go/bin/go}"
if [[ ! -x "$GO_BIN" ]]; then
  GO_BIN="$(command -v go || true)"
fi
if [[ -z "$GO_BIN" || ! -x "$GO_BIN" ]]; then
  echo "Go toolchain not found. Install Go 1.24+ or set GO_BIN." >&2
  exit 1
fi

export GOCACHE="${GOCACHE:-$REPO_ROOT/.tooling/go-cache}"
export GOPATH="${GOPATH:-$REPO_ROOT/.tooling/go-work}"
export GOMODCACHE="${GOMODCACHE:-$GOPATH/pkg/mod}"
export GOTOOLCHAIN="${GOTOOLCHAIN:-local}"
mkdir -p "$GOCACHE" "$GOPATH" "$GOMODCACHE" "$PROJECT_DIR/bin"

VERSION="$(tr -d '[:space:]' < "$PROJECT_DIR/VERSION")"
TARGETS=(
  "darwin/arm64"
  "darwin/amd64"
  "windows/amd64"
  "windows/arm64"
  "linux/amd64"
  "linux/arm64"
)

for target in "${TARGETS[@]}"; do
  GOOS="${target%/*}"
  GOARCH="${target#*/}"
  suffix=""
  if [[ "$GOOS" == "windows" ]]; then
    suffix=".exe"
  fi
  output="$PROJECT_DIR/bin/decklide-portable_${GOOS}_${GOARCH}${suffix}"
  echo "building ${GOOS}/${GOARCH}"
  (
    cd "$PROJECT_DIR"
    CGO_ENABLED=0 GOOS="$GOOS" GOARCH="$GOARCH" "$GO_BIN" build \
      -trimpath \
      -ldflags "-s -w -X main.launcherVersion=$VERSION" \
      -o "$output" .
  )
  ls -lh "$output"
done
