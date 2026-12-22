#!/usr/bin/env bash
# Builds all locally supported installer artifacts on a macOS build host.
set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=common.sh
source "$SCRIPT_DIR/common.sh"

"$SCRIPT_DIR/build-desktop-launchers.sh"
if [[ "$(uname -s)" == "Darwin" ]]; then
  "$SCRIPT_DIR/build-macos.sh"
else
  printf 'Skipping macOS packages: not running on macOS.\n'
fi
"$SCRIPT_DIR/build-windows.sh"
"$SCRIPT_DIR/build-linux.sh"

printf '\nInstaller artifacts:\n'
ls -lh "$PACKAGE_DIR"
