#!/usr/bin/env bash
# Blueprint, extensions and the VolyxHost theme (used by both install options).

BUNDLE_DIR=""
BUNDLE_TMP=""
EXT_REPO_TRIED=0

# ---------------------------------------------------------------- extension bundle

# Downloads the extension bundle from a private (or public) GitHub repository via GIT_ASKPASS
# so the token never appears in process args, logs, or .git/config.
fetch_ext_repo() {
  local spec="$EXT_REPO" repo branch="" url token="${VOLYX_EXT_TOKEN:-${EXT_TOKEN:-}}"
  [[ -n "$spec" ]] || return 1
  if [[ "$spec" == *@* && "$spec" != git@* ]]; then
    branch="${spec##*@}"
    spec="${spec%@*}"
  fi
  if [[ "$spec" =~ ^(https?|file):// ]]; then
    url="$spec"
    repo="${spec#https://github.com/}"
    repo="${repo%.git}"
  else
    repo="${spec%.git}"
    url="https://github.com/${repo}.git"
  fi

  command -v git >/dev/null 2>&1 || {
    ui_warn "git is required to download --ext-repo."
    return 1
  }
  if [[ -z "$token" ]]; then
    ui_ask_secret token "GitHub token for $repo" "input hidden"
  fi

  BUNDLE_TMP="$(mktemp -d /tmp/volyx-bundle.XXXXXX)"
  local clone_dir="$BUNDLE_TMP/repo" askpass="$BUNDLE_TMP/askpass.sh"
  local git_args=(clone -q --depth 1)
  [[ -n "$branch" ]] && git_args+=(-b "$branch")
  git_args+=("$url" "$clone_dir")

  ui_info "Downloading extension bundle from $repo..."
  local clone_err="" rc=0
  if [[ -n "$token" ]]; then
    cat >"$askpass" <<'SH'
#!/usr/bin/env bash
case "$1" in
  *Username*) printf '%s\n' "x-access-token" ;;
  *) printf '%s\n' "${VOLYX_GH_TOKEN:-}" ;;
esac
SH
    chmod 700 "$askpass"
    clone_err="$(GIT_TERMINAL_PROMPT=0 GIT_ASKPASS="$askpass" VOLYX_GH_TOKEN="$token" git "${git_args[@]}" 2>&1)" || rc=$?
    rm -f "$askpass"
  else
    clone_err="$(GIT_TERMINAL_PROMPT=0 git "${git_args[@]}" 2>&1)" || rc=$?
  fi
  unset token
  if (( rc != 0 )); then
    ui_warn "Could not download $repo: ${clone_err%%$'\n'*}"
    log "ext-repo clone failed ($repo): $clone_err"
    rm -rf -- "$BUNDLE_TMP"
    BUNDLE_TMP=""
    return 1
  fi
  rm -rf -- "$clone_dir/.git"

  local tarball=""
  tarball="$(find "$clone_dir" -maxdepth 2 -type f -name '*.tar.gz' | head -n1)"
  if [[ -n "$tarball" ]]; then
    BUNDLE_DIR="$BUNDLE_TMP/unpacked"
    mkdir -p "$BUNDLE_DIR"
    tar -xzf "$tarball" -C "$BUNDLE_DIR" || { rm -rf -- "$BUNDLE_TMP"; BUNDLE_TMP=""; BUNDLE_DIR=""; return 1; }
    local top
    top="$(find "$BUNDLE_DIR" -mindepth 1 -maxdepth 1 -type d | head -n1)"
    [[ -n "$top" && -d "$top/archives" ]] && BUNDLE_DIR="$top"
    rm -rf -- "$clone_dir"
  elif [[ -d "$clone_dir/archives" ]]; then
    BUNDLE_DIR="$clone_dir"
  elif compgen -G "$clone_dir/*.blueprint" >/dev/null; then
    BUNDLE_DIR="$BUNDLE_TMP/unpacked"
    mkdir -p "$BUNDLE_DIR/archives"
    cp -a "$clone_dir"/*.blueprint "$BUNDLE_DIR/archives/"
    rm -rf -- "$clone_dir"
  else
    ui_warn "No extension bundle (.tar.gz or archives/) found in $repo."
    rm -rf -- "$BUNDLE_TMP"
    BUNDLE_TMP=""
    return 1
  fi
  BUNDLE_SOURCE="$repo"
  ui_ok "Extension bundle downloaded from $repo"
  return 0
}

# Finds the extension bundle made by tools/export-extensions.sh (a .tar.gz), a folder
# of .blueprint files, or --ext-repo, and unpacks it into BUNDLE_DIR (archives/, overrides/, root/, settings.sql).
locate_bundle() {
  if [[ -n "$BUNDLE_DIR" && -d "$BUNDLE_DIR/archives" ]]; then
    return 0
  fi
  local src="${EXT_SOURCE:-}" candidates=() c
  if [[ -z "$src" && -n "${EXT_REPO:-}" ]]; then
    (( EXT_REPO_TRIED )) && return 1
    EXT_REPO_TRIED=1
    fetch_ext_repo
    return $?
  fi
  if [[ -z "$src" ]]; then
    candidates=("$REPO_DIR"/extensions/*.tar.gz /root/volyxhost-extensions*.tar.gz "$REPO_DIR/extensions")
    for c in "${candidates[@]}"; do
      [[ -e "$c" ]] || continue
      if [[ -d "$c" ]]; then
        compgen -G "$c/*.blueprint" >/dev/null || [[ -d "$c/archives" ]] || continue
      fi
      src="$c"
      break
    done
  fi
  [[ -n "$src" && -e "$src" ]] || return 1

  BUNDLE_TMP="$(mktemp -d /tmp/volyx-bundle.XXXXXX)"
  BUNDLE_DIR="$BUNDLE_TMP"
  if [[ -f "$src" ]]; then
    tar -xzf "$src" -C "$BUNDLE_DIR" || return 1
    # The export wraps everything in one top folder.
    local top
    top="$(find "$BUNDLE_DIR" -mindepth 1 -maxdepth 1 -type d | head -n1)"
    [[ -n "$top" && -d "$top/archives" ]] && BUNDLE_DIR="$top"
  else
    if [[ -d "$src/archives" ]]; then
      cp -a "$src/." "$BUNDLE_DIR/"
    else
      mkdir -p "$BUNDLE_DIR/archives"
      cp -a "$src"/*.blueprint "$BUNDLE_DIR/archives/"
    fi
  fi
  BUNDLE_SOURCE="$src"
  return 0
}

# Lists required extensions that are neither in the bundle nor already installed.
missing_extensions() {
  local id
  for id in "${REQUIRED_EXTENSIONS[@]}"; do
    [[ -f "$BUNDLE_DIR/archives/$id.blueprint" ]] && continue
    [[ -d "$PANEL_DIR/.blueprint/extensions/$id" ]] && continue
    echo "$id"
  done
}

print_missing_help() {
  ui_box_top "Extension bundle needed"
  ui_box_line "The VolyxHost theme is built on these Blueprint extensions:"
  ui_box_line "  ${REQUIRED_EXTENSIONS[*]:0:4}"
  ui_box_line "  ${REQUIRED_EXTENSIONS[*]:4:4}"
  ui_box_line "  ${REQUIRED_EXTENSIONS[*]:8:5}"
  ui_box_line ""
  ui_box_line "They are paid/third-party, so they are not stored on GitHub."
  ui_box_line "On your current VolyxHost panel run:"
  ui_box_line "  bash tools/export-extensions.sh" "  ${C_CYAN}bash tools/export-extensions.sh${C_RESET}"
  ui_box_line "then copy /root/volyxhost-extensions.tar.gz to this server's /root/"
  ui_box_line "(or into the installer's extensions/ folder) and run option 2."
  ui_box_bottom
}

# ---------------------------------------------------------------- node, yarn, blueprint

ensure_build_memory() {
  local ram swap
  ram=$(awk '/MemTotal/ {print int($2/1024)}' /proc/meminfo)
  swap=$(awk '/SwapTotal/ {print int($2/1024)}' /proc/meminfo)
  if (( ram + swap < 4096 )) && [[ ! -f /swapfile-volyx ]]; then
    fallocate -l 4G /swapfile-volyx || dd if=/dev/zero of=/swapfile-volyx bs=1M count=4096
    chmod 600 /swapfile-volyx
    mkswap /swapfile-volyx
    swapon /swapfile-volyx
    grep -q swapfile-volyx /etc/fstab || echo '/swapfile-volyx none swap sw 0 0' >>/etc/fstab
  fi
}

ensure_node() {
  apt_install ca-certificates curl git gnupg unzip zip wget
  local major=0
  command -v node >/dev/null 2>&1 && major="$(node -v | sed -E 's/^v([0-9]+).*/\1/')"
  if (( major < 20 )); then
    mkdir -p /etc/apt/keyrings
    curl -fsSL https://deb.nodesource.com/gpgkey/nodesource-repo.gpg.key | gpg --dearmor --yes -o /etc/apt/keyrings/nodesource.gpg
    echo "deb [signed-by=/etc/apt/keyrings/nodesource.gpg] https://deb.nodesource.com/node_${NODE_MAJOR}.x nodistro main" \
      >/etc/apt/sources.list.d/nodesource.list
    apt-get update -q
    apt_install nodejs
  fi
  command -v yarn >/dev/null 2>&1 || npm install -g yarn
}

yarn_dependencies() {
  cd "$PANEL_DIR" || return 1
  yarn install --network-timeout 600000 --non-interactive
}

blueprint_install() {
  cd "$PANEL_DIR" || return 1
  curl -fsSLo /tmp/blueprint-release.zip \
    "https://github.com/BlueprintFramework/framework/releases/download/${BLUEPRINT_VERSION}/release.zip"
  unzip -o -q /tmp/blueprint-release.zip -d "$PANEL_DIR"
  rm -f /tmp/blueprint-release.zip
  printf 'WEBUSER="www-data";\nOWNERSHIP="www-data:www-data";\nUSERSHELL="/bin/bash";\n' >.blueprintrc
  chmod +x blueprint.sh
  # Blueprint asks one yes/no question (maintenance mode while installing).
  bash blueprint.sh < <(yes)
}

blueprint_cmd() {
  if command -v blueprint >/dev/null 2>&1; then blueprint "$@"; else bash "$PANEL_DIR/blueprint.sh" "$@"; fi
}

# ---------------------------------------------------------------- extensions

extensions_install() {
  cd "$PANEL_DIR" || return 1
  local archive id ids=()
  for archive in "$BUNDLE_DIR"/archives/*.blueprint "$REPO_DIR"/payload/own-extensions/*.blueprint; do
    [[ -f "$archive" ]] || continue
    id="$(basename "$archive" .blueprint)"
    cp -f "$archive" "$PANEL_DIR/$id.blueprint"
    [[ -d "$PANEL_DIR/.blueprint/extensions/$id" ]] && continue
    ids+=("$id")
  done
  (( ${#ids[@]} == 0 )) && return 0
  echo "Installing: ${ids[*]}"
  blueprint_cmd -install "${ids[@]}" < <(yes)
  for id in "${ids[@]}"; do
    [[ -d "$PANEL_DIR/.blueprint/extensions/$id" ]] || { echo "Extension $id did not install"; return 1; }
  done
}

extensions_overrides() {
  local dir id
  for dir in "$BUNDLE_DIR"/overrides/*/ "$REPO_DIR"/payload/own-extensions/overrides/*/; do
    [[ -d "$dir" ]] || continue
    id="$(basename "$dir")"
    [[ -d "$PANEL_DIR/.blueprint/extensions/$id" ]] || continue
    cp -a "$dir." "$PANEL_DIR/.blueprint/extensions/$id/"
  done
  [[ -d "$BUNDLE_DIR/root" ]] && cp -a "$BUNDLE_DIR/root/." "$PANEL_DIR/"
  return 0
}

# ---------------------------------------------------------------- theme

theme_files() {
  cp -a "$REPO_DIR/payload/overlay/." "$PANEL_DIR/"
  [[ "${FREE_PANEL:-0}" == "1" ]] && apply_free_panel_logo
  return 0
}

apply_free_panel_logo() {
  local src="$REPO_DIR/payload/free-panel" ver
  [[ -f "$src/volyxhost-logo.svg" && -f "$src/volyxhost-watermark.svg" ]] || return 1
  cp -f "$src/volyxhost-logo.svg" "$PANEL_DIR/public/themes/bisect/volyxhost-logo.svg"
  cp -f "$src/volyxhost-watermark.svg" "$PANEL_DIR/public/themes/bisect/volyxhost-watermark.svg"
  ver="fp-$(md5sum "$src/volyxhost-logo.svg" | cut -c1-6)"
  local blade="$PANEL_DIR/resources/views/blueprint/dashboard/wrappers/aabisect.blade.php"
  local css="$PANEL_DIR/public/themes/bisect/bisect.css"
  [[ -f "$blade" ]] && sed -i "s|/themes/bisect/volyxhost-logo\.svg[^']*'|/themes/bisect/volyxhost-logo.svg?v=${ver}'|g" "$blade"
  [[ -f "$css" ]] && sed -i "s|volyxhost-watermark\.svg[^\"]*|volyxhost-watermark.svg?v=${ver}|g" "$css"
  fix_ownership
}

apply_free_panel_db() {
  local ver logo_url ser
  ver="fp-$(md5sum "$REPO_DIR/payload/free-panel/volyxhost-logo.svg" | cut -c1-6)"
  logo_url="/themes/bisect/volyxhost-logo.svg?v=${ver}"
  ser="s:${#logo_url}:\"${logo_url}\";"
  panel_mysql -e "
    INSERT INTO settings (\`key\`, \`value\`) VALUES
      ('nebula::auth_customlogo', '${ser}'),
      ('nebula::sidebar_customlogo', '${ser}')
    ON DUPLICATE KEY UPDATE \`value\` = VALUES(\`value\`);"
}

apply_free_panel_finalize() {
  apply_free_panel_db
  cd "$PANEL_DIR" || return 1
  php artisan optimize:clear || php artisan view:clear
  fix_ownership
}

theme_settings() {
  if [[ -f "$BUNDLE_DIR/settings.sql" ]]; then
    panel_mysql <"$BUNDLE_DIR/settings.sql"
  fi
  [[ "${FREE_PANEL:-0}" == "1" ]] && apply_free_panel_db
  return 0
}

theme_finalize() {
  cd "$PANEL_DIR" || return 1
  php artisan migrate --force
  mkdir -p storage/app
  touch "$THEME_FLAG"
  php artisan optimize:clear || { php artisan view:clear; php artisan config:clear; php artisan route:clear; }
  fix_ownership
}

theme_build() {
  cd "$PANEL_DIR" || return 1
  NODE_ENV=production NODE_OPTIONS="--max-old-space-size=4096 --openssl-legacy-provider" \
    ./node_modules/.bin/webpack --mode production
  fix_ownership
}

restart_services() {
  cd "$PANEL_DIR" || return 1
  php artisan queue:restart || true
  systemctl restart "$(php_fpm_service)" || true
  systemctl restart pteroq 2>/dev/null || true
  php artisan up || true
}

# Blueprint + extensions + theme on the panel in PANEL_DIR.
apply_theme() {
  local blueprint_needed=1 current_bp
  current_bp="$(blueprint_version)"
  if [[ -n "$current_bp" ]]; then
    blueprint_needed=0
    [[ "$current_bp" != "$BLUEPRINT_VERSION" ]] && \
      ui_warn "Blueprint $current_bp is installed; the theme was built on $BLUEPRINT_VERSION. Continuing with $current_bp."
  fi

  ui_section "Blueprint, extensions and the VolyxHost theme"
  ui_steps $(( 10 + blueprint_needed ))
  must_step "Making room for the frontend build (swap if RAM is low)" ensure_build_memory
  must_step "Installing Node.js ${NODE_MAJOR} and Yarn" ensure_node
  must_step "Installing frontend packages (yarn)" yarn_dependencies
  (( blueprint_needed )) && must_step "Installing Blueprint ${BLUEPRINT_VERSION}" blueprint_install
  must_step "Installing extensions (one build for all of them)" extensions_install
  must_step "Applying VolyxHost's extension customisations" extensions_overrides
  must_step "Copying the VolyxHost theme files" theme_files
  must_step "Importing the VolyxHost look settings" theme_settings
  must_step "Database migrations and caches" theme_finalize
  must_step "Building the panel frontend (takes a few minutes)" theme_build
  must_step "Restarting the panel services" restart_services
  if [[ "${VOLYX_DRY_RUN:-0}" == "1" ]]; then ui_ok "Dry run finished: nothing was changed."; else ui_ok "The VolyxHost theme is live."; fi
}

# ---------------------------------------------------------------- backups

# BACKUP_DIR is chosen by the caller (steps run in a subshell, so it can't be set here).
backup_panel() {
  set -o pipefail
  mkdir -p "$BACKUP_DIR"
  chmod 700 "$BACKUP_ROOT"
  tar -czf "$BACKUP_DIR/panel-files.tar.gz" -C "$(dirname "$PANEL_DIR")" \
    --exclude="$(basename "$PANEL_DIR")/node_modules" \
    --exclude="$(basename "$PANEL_DIR")/storage/logs" \
    --exclude="$(basename "$PANEL_DIR")/storage/framework/cache" \
    "$(basename "$PANEL_DIR")"
  MYSQL_PWD="$(env_value DB_PASSWORD)" mysqldump --single-transaction -h "$(env_value DB_HOST)" -P "$(env_value DB_PORT)" \
    -u "$(env_value DB_USERNAME)" "$(env_value DB_DATABASE)" | gzip >"$BACKUP_DIR/database.sql.gz"
  {
    echo "date=$(date -Is)"
    echo "panel_dir=$PANEL_DIR"
    echo "panel_version=$(panel_version)"
    echo "blueprint_version=$(blueprint_version)"
  } >"$BACKUP_DIR/info.txt"
}

restore_files() {
  local backup="$1" stamp
  stamp="$(date +%Y%m%d-%H%M%S)"
  cd /
  ( cd "$PANEL_DIR" && php artisan down ) || true
  systemctl stop pteroq 2>/dev/null || true
  mv "$PANEL_DIR" "$PANEL_DIR.replaced-$stamp"
  tar -xzf "$backup/panel-files.tar.gz" -C "$(dirname "$PANEL_DIR")"
  # Reuse the installed frontend packages instead of downloading them again.
  [[ -d "$PANEL_DIR.replaced-$stamp/node_modules" && ! -d "$PANEL_DIR/node_modules" ]] && \
    mv "$PANEL_DIR.replaced-$stamp/node_modules" "$PANEL_DIR/node_modules"
  fix_ownership
  cd "$PANEL_DIR" || return 1
  php artisan optimize:clear || php artisan view:clear
  systemctl start pteroq 2>/dev/null || true
  php artisan queue:restart || true
  php artisan up || true
  echo "Previous files kept at $PANEL_DIR.replaced-$stamp"
}

restore_database() { gunzip -c "$1/database.sql.gz" | panel_mysql; }
