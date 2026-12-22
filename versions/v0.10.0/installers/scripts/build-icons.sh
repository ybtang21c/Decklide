#!/usr/bin/env bash
# Regenerates the macOS .icns and Windows .ico from the project's 512px icon.
# macOS only (uses sips/iconutil); the generated assets are checked in.
set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=common.sh
source "$SCRIPT_DIR/common.sh"

source_icon="$VERSION_DIR/public/icons/icon-512.png"
iconset="$INSTALLER_DIR/assets/Decklide.iconset"
rm -rf "$iconset"
mkdir -p "$iconset"
for spec in '16 16x16' '32 16x16@2x' '32 32x32' '64 32x32@2x' '128 128x128' '256 128x128@2x' '256 256x256' '512 256x256@2x' '512 512x512' '1024 512x512@2x'; do
  set -- $spec
  sips -z "$1" "$1" "$source_icon" --out "$iconset/icon_$2.png" >/dev/null
done
iconutil -c icns "$iconset" -o "$INSTALLER_DIR/assets/Decklide.icns"
rm -rf "$iconset"
python3 - "$source_icon" "$INSTALLER_DIR/assets/Decklide.ico" <<'PY'
from PIL import Image
import sys
src = Image.open(sys.argv[1]).convert('RGBA')
src.save(sys.argv[2], format='ICO', sizes=[(256,256),(128,128),(64,64),(48,48),(32,32),(16,16)])
PY
printf 'Regenerated installer icons.\n'
