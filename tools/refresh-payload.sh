#!/usr/bin/env bash
# For maintainers: copy the current theme files from a live VolyxHost panel into payload/
# (after you change the theme on the panel). Run on the panel, inside a checkout of this repo:
#
#   bash tools/refresh-payload.sh
#
# Then review `git diff` and commit.

set -euo pipefail
PANEL_DIR="${PANEL_DIR:-/var/www/pterodactyl}"
REPO_DIR="$(cd "$(dirname "$0")/.." && pwd)"
LIST="$REPO_DIR/payload/overlay-files.txt"

[[ -f "$LIST" ]] || { echo "Missing $LIST"; exit 1; }
copied=0
while IFS= read -r rel; do
  [[ -z "$rel" || "$rel" == \#* ]] && continue
  if [[ -f "$PANEL_DIR/$rel" ]]; then
    mkdir -p "$REPO_DIR/payload/overlay/$(dirname "$rel")"
    cp "$PANEL_DIR/$rel" "$REPO_DIR/payload/overlay/$rel"
    copied=$((copied + 1))
  else
    echo "! not on the panel: $rel"
  fi
done <"$LIST"

# VolyxHost AI (our own extension): archive + changed files.
if [[ -f "$PANEL_DIR/volyxai.blueprint" ]]; then
  cp "$PANEL_DIR/volyxai.blueprint" "$REPO_DIR/payload/own-extensions/"
  mkdir -p "$REPO_DIR/payload/own-extensions/overrides/volyxai/app"
  cp "$PANEL_DIR"/.blueprint/extensions/volyxai/app/{AiSettings,GeminiClient,KeyPool,KeyUnavailable}.php \
    "$REPO_DIR/payload/own-extensions/overrides/volyxai/app/"
fi
echo "✔ Refreshed $copied theme files from $PANEL_DIR"
