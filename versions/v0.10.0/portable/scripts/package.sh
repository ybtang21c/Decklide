#!/usr/bin/env bash
set -euo pipefail

PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
REPO_ROOT="$(cd "$PROJECT_DIR/../../.." && pwd)"
GOOS="${1:-darwin}"
GOARCH="${2:-arm64}"
WEB_DIR="${3:-$REPO_ROOT/versions/v0.10.0/dist}"

suffix=""
if [[ "$GOOS" == "windows" ]]; then
  suffix=".exe"
fi
binary="$PROJECT_DIR/bin/decklide-portable_${GOOS}_${GOARCH}${suffix}"
if [[ ! -f "$binary" ]]; then
  "$PROJECT_DIR/scripts/build-launchers.sh"
fi
if [[ ! -f "$WEB_DIR/index.html" ]]; then
  echo "Web build not found at $WEB_DIR (expected index.html)." >&2
  exit 1
fi

package_dir="$PROJECT_DIR/packages/decklide-portable_${GOOS}_${GOARCH}"
rm -rf "$package_dir"
mkdir -p "$package_dir/web" "$package_dir/examples"
cp "$binary" "$package_dir/"
cp -R "$WEB_DIR"/. "$package_dir/web/"
cp -R "$WEB_DIR/examples"/. "$package_dir/examples/"
cp "$PROJECT_DIR/scripts/PACKAGE-README.txt" "$package_dir/README.txt"
cp "$PROJECT_DIR/GO-LICENSE.txt" "$package_dir/GO-LICENSE.txt"
cp "$REPO_ROOT/versions/v0.10.0/docs/THIRD_PARTY_NOTICES.md" "$package_dir/THIRD_PARTY_NOTICES.md"
cp "$REPO_ROOT/versions/v0.10.0/LICENSE" "$package_dir/LICENSE"
cp "$REPO_ROOT/versions/v0.10.0/NOTICE" "$package_dir/NOTICE"
printf '%s/%s\n' "$GOOS" "$GOARCH" > "$package_dir/BUILD-TARGET.txt"
printf 'launcher=%s\napp=%s\nrequirements=%s\n' "$(tr -d '[:space:]' < "$PROJECT_DIR/VERSION")" "$(sed -n 's/.*"version": "\([^"]*\)".*/\1/p' "$WEB_DIR/version.json" | head -1)" "$(sed -n 's/.*"requirementsBaseline": "\([^"]*\)".*/\1/p' "$WEB_DIR/version.json" | head -1)" > "$package_dir/VERSION.txt"
chmod +x "$package_dir/$(basename "$binary")" || true
echo "package: $package_dir"
du -sh "$package_dir"

launcher_version="$(tr -d '[:space:]' < "$PROJECT_DIR/VERSION")"
archive_name="decklide-portable_${launcher_version}_${GOOS}_${GOARCH}.zip"
(
  cd "$PROJECT_DIR/packages"
  rm -f "$archive_name" "$archive_name.sha256"
  # Apple's Info-ZIP stores UTF-8 names without the UTF-8 flag; bsdtar
  # emits a portable ZIP with the flag set (needed for the Chinese example filenames).
  COPYFILE_DISABLE=1 bsdtar --format zip -cf "$archive_name" "$(basename "$package_dir")"
  shasum -a 256 "$archive_name" > "$archive_name.sha256"
)
echo "archive: $PROJECT_DIR/packages/$archive_name"
ls -lh "$PROJECT_DIR/packages/$archive_name" "$PROJECT_DIR/packages/$archive_name.sha256"
