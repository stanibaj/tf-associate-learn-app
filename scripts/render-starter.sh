#!/usr/bin/env bash
# Render a starter folder with a token into a work directory, the way the app's
# "Download starter" does: replace every {{token}} with the given token.
# Usage: scripts/render-starter.sh <exercise-id> <provider> <token> <dest-dir>
set -euo pipefail
src="$(dirname "$0")/../starter/$1/$2"
mkdir -p "$4"
(cd "$src" && find . -type f) | while read -r f; do
  mkdir -p "$4/$(dirname "$f")"
  sed "s/{{token}}/$3/g" "$src/$f" > "$4/$f"
done
