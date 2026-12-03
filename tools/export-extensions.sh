#!/usr/bin/env bash
# Run this ONCE on your existing VolyxHost panel (as root).
# It packs the Blueprint extensions you own, VolyxHost's changes to them and the look
# settings into one file for the installer:
#
#   bash tools/export-extensions.sh [output.tar.gz]      (default /root/volyxhost-extensions.tar.gz)
#
# Copy that file to the new server's /root/ (or into the installer's extensions/ folder).
# It contains paid third-party extensions: keep it private and only use it on servers your
# licences cover. Secrets (API keys, tokens, passwords) are never exported.

set -euo pipefail
PANEL_DIR="${PANEL_DIR:-/var/www/pterodactyl}"
OUT="${1:-/root/volyxhost-extensions.tar.gz}"
OWN="volyxai"   # ships with the installer repository instead

[[ $EUID -eq 0 ]] || { echo "Run as root."; exit 1; }
[[ -d "$PANEL_DIR/.blueprint/extensions" ]] || { echo "No Blueprint panel at $PANEL_DIR"; exit 1; }
command -v python3 >/dev/null || { echo "python3 is required"; exit 1; }

WORK="$(mktemp -d /tmp/volyx-export.XXXXXX)"
STAGE="$WORK/volyxhost-extensions"
mkdir -p "$STAGE/archives" "$STAGE/overrides" "$STAGE/root"
trap 'rm -rf -- "$WORK"' EXIT

echo "› Collecting extension archives"
missing=()
for dir in "$PANEL_DIR"/.blueprint/extensions/*/; do
  id="$(basename "$dir")"
  [[ "$id" == "blueprint" || " $OWN " == *" $id "* ]] && continue
  if [[ -f "$PANEL_DIR/$id.blueprint" ]]; then
    cp "$PANEL_DIR/$id.blueprint" "$STAGE/archives/"
    echo "  ✔ $id"
  else
    missing+=("$id")
    echo "  ! $id is installed but $PANEL_DIR/$id.blueprint is missing"
  fi
done

echo "› Finding VolyxHost's changes to those extensions"
python3 - "$PANEL_DIR" "$STAGE" "$OWN" <<'PY'
import hashlib, os, shutil, sys, zipfile

panel, stage, own = sys.argv[1], sys.argv[2], sys.argv[3].split()

def norm(data):
    return hashlib.md5(b"".join(data.split())).hexdigest()

count = 0
for ext in sorted(os.listdir(os.path.join(panel, ".blueprint/extensions"))):
    if ext == "blueprint" or ext in own:
        continue
    archive = os.path.join(panel, ext + ".blueprint")
    if not os.path.isfile(archive):
        continue
    original = set()
    with zipfile.ZipFile(archive) as z:
        for info in z.infolist():
            if not info.is_dir():
                original.add(norm(z.read(info)))
    base = os.path.join(panel, ".blueprint/extensions", ext)
    for root, _dirs, files in os.walk(base):
        for name in files:
            src = os.path.join(root, name)
            rel = os.path.relpath(src, base)
            if os.path.islink(src) or rel.startswith(("private/.store", "private/db")) or ".bak" in name:
                continue
            with open(src, "rb") as fh:
                if norm(fh.read()) in original:
                    continue
            dst = os.path.join(stage, "overrides", ext, rel)
            os.makedirs(os.path.dirname(dst), exist_ok=True)
            shutil.copy2(src, dst)
            count += 1
print(f"  ✔ {count} changed files")
PY

# Extension files that live outside the extension folders and were changed by VolyxHost.
ROOT_FILES=(app/Services/MinecraftPlugins/ModrinthPluginService.php)
for rel in "${ROOT_FILES[@]}"; do
  if [[ -f "$PANEL_DIR/$rel" ]]; then
    mkdir -p "$STAGE/root/$(dirname "$rel")"
    cp "$PANEL_DIR/$rel" "$STAGE/root/$rel"
  fi
done

echo "› Exporting the look settings (Nebula, panel name)"
env_value() { grep -E "^$1=" "$PANEL_DIR/.env" | tail -n1 | cut -d= -f2- | sed -e 's/^"//' -e 's/"$//'; }
# One upsert per setting, matched by its unique key (never by id, which differs between panels).
SETTINGS_QUERY="SELECT CONCAT('INSERT INTO settings (\`key\`, \`value\`) VALUES (', QUOTE(\`key\`), ', ', QUOTE(\`value\`),
  ') ON DUPLICATE KEY UPDATE \`value\` = VALUES(\`value\`);') FROM settings
  WHERE \`key\` LIKE 'nebula::%' OR \`key\` LIKE 'volyxorbit::%' OR \`key\` = 'settings::app:name' ORDER BY \`key\`"
if MYSQL_PWD="$(env_value DB_PASSWORD)" mysql -N -r -B \
    -h "$(env_value DB_HOST)" -P "$(env_value DB_PORT)" -u "$(env_value DB_USERNAME)" \
    -e "$SETTINGS_QUERY" "$(env_value DB_DATABASE)" >"$STAGE/settings.sql" 2>/dev/null && [[ -s "$STAGE/settings.sql" ]]; then
  echo "  ✔ $(grep -c '^INSERT INTO settings' "$STAGE/settings.sql") settings"
else
  rm -f "$STAGE/settings.sql"
  echo "  ! settings could not be exported (skipped)"
fi

{
  echo "exported=$(date -Is)"
  echo "panel_version=$(grep -oE "'version' => '[^']+'" "$PANEL_DIR/config/app.php" | cut -d"'" -f4)"
  echo "blueprint_version=$(grep -oE '^VERSION="[^"]+"' "$PANEL_DIR/blueprint.sh" | cut -d'"' -f2)"
  echo "extensions=$(ls "$STAGE/archives" | sed 's/\.blueprint$//' | tr '\n' ' ')"
} >"$STAGE/manifest.txt"

tar -czf "$OUT" -C "$WORK" volyxhost-extensions
chmod 600 "$OUT"
echo
echo "✔ Saved $OUT ($(du -h "$OUT" | cut -f1))"
if (( ${#missing[@]} )); then echo "! Not included (archive missing): ${missing[*]}"; fi
echo "  Copy it to the new server's /root/ and run the installer."
