#!/usr/bin/env bash
# VolyxHost panel installer
#   Option 1  Full install: Pterodactyl + Blueprint + extensions + VolyxHost theme (fresh server)
#   Option 2  Theme only:   Blueprint + extensions + VolyxHost theme on an existing Pterodactyl panel
#
#   bash install.sh                 interactive menu
#   bash install.sh --full          option 1        bash install.sh --theme     option 2
#   bash install.sh --toggle        theme on/off    bash install.sh --restore   undo option 2 from a backup
#   Extra flags: --extensions <file.tar.gz|folder>  --ext-repo <owner/repo>  --free-panel  --panel-dir <path>  --yes  --dry-run

set -u
export LC_ALL=C.UTF-8 LANG=C.UTF-8

# Where the repository lives (used when the script is piped from curl).
VOLYX_REPO_URL="${VOLYX_REPO_URL:-https://github.com/kirankiran1234/volyxhost-installer.git}"
VOLYX_REPO_BRANCH="${VOLYX_REPO_BRANCH:-main}"

REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]:-$0}")" 2>/dev/null && pwd)"
if [[ ! -f "$REPO_DIR/lib/ui.sh" ]]; then
  # Running from a pipe: fetch the full installer (theme files included) and start it.
  [[ $EUID -eq 0 ]] || { echo "Run as root."; exit 1; }
  command -v git >/dev/null 2>&1 || { apt-get update -q && apt-get install -y -q git; }
  rm -rf /opt/volyxhost-installer
  echo "Downloading the VolyxHost installer..."
  git clone -q --depth 1 -b "$VOLYX_REPO_BRANCH" "$VOLYX_REPO_URL" /opt/volyxhost-installer || { echo "Could not download $VOLYX_REPO_URL"; exit 1; }
  exec bash /opt/volyxhost-installer/install.sh "$@" </dev/tty
fi

# shellcheck source=lib/core.sh
. "$REPO_DIR/lib/core.sh"
# shellcheck source=lib/ui.sh
. "$REPO_DIR/lib/ui.sh"
# shellcheck source=lib/panel.sh
. "$REPO_DIR/lib/panel.sh"
# shellcheck source=lib/wings.sh
. "$REPO_DIR/lib/wings.sh"
# shellcheck source=lib/volyx.sh
. "$REPO_DIR/lib/volyx.sh"

ACTION=""
EXT_SOURCE=""
EXT_REPO="${EXT_REPO:-}"
FREE_PANEL="${FREE_PANEL:-0}"
VOLYX_YES=0
VOLYX_DRY_RUN=0
ADMIN_PASS_GENERATED=0
WINGS_READY=0
INSTALL_WINGS=0
USE_SSL=0

usage() {
  sed -n '2,10p' "$0" | sed 's/^# \{0,1\}//'
  exit 0
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --full) ACTION=full ;;
    --theme) ACTION=theme ;;
    --toggle) ACTION=toggle ;;
    --restore) ACTION=restore ;;
    --extensions) EXT_SOURCE="${2:-}"; shift ;;
    --ext-repo) [[ -n "${2:-}" ]] || die "--ext-repo requires owner/repo or URL."; EXT_REPO="$2"; shift ;;
    --free-panel) FREE_PANEL=1 ;;
    --panel-dir) PANEL_DIR="${2:-}"; shift ;;
    --yes|-y) VOLYX_YES=1 ;;
    --dry-run) VOLYX_DRY_RUN=1 ;;
    -h|--help) usage ;;
    *) echo "Unknown option: $1 (see --help)"; exit 1 ;;
  esac
  shift
done

# Never export these: other installers (Docker's) read a variable called DRY_RUN.
unset DRY_RUN
mkdir -p "$(dirname "$LOG_FILE")" 2>/dev/null
touch "$LOG_FILE" 2>/dev/null || LOG_FILE="/tmp/volyxhost-installer.log"
log "---- installer started (${ACTION:-menu}) ----"

# Only ever removes the temp folder locate_bundle created.
cleanup() {
  if [[ -n "${BUNDLE_TMP:-}" && "$BUNDLE_TMP" == /tmp/volyx-bundle.?????? && -d "$BUNDLE_TMP" ]]; then
    rm -rf -- "$BUNDLE_TMP"
  fi
  true
}
trap cleanup EXIT
trap 'echo; ui_warn "Stopped. Log: $LOG_FILE"; exit 130' INT

# ---------------------------------------------------------------- screens

check_row() {
  # check_row "Label" "value" ok|warn|bad
  local mark="$C_GREEN✔$C_RESET"
  [[ "$3" == "warn" ]] && mark="$C_AMBER!$C_RESET"
  [[ "$3" == "bad" ]] && mark="$C_RED✖$C_RESET"
  local plain
  plain="$(printf '%-18s %s' "$1" "$2")"
  ui_box_line "  $plain" "$mark $(printf '%s%-18s%s %s' "$C_GREY" "$1" "$C_RESET" "$2")"
}

preflight() {
  local mode="$1" ram disk missing count
  # Fetch --ext-repo before drawing the System check box so any token prompt sits outside the box.
  if [[ -n "$EXT_REPO" && -z "$EXT_SOURCE" ]]; then
    locate_bundle || true
    echo
  fi
  detect_os
  ram=$(awk '/MemTotal/ {printf "%.1f", $2/1048576}' /proc/meminfo)
  disk=$(df -Pk / | awk 'NR==2 {printf "%.0f", $4/1048576}')
  ui_box_top "System check"
  if (( OS_SUPPORTED )); then check_row "Operating system" "$PRETTY_NAME" ok
  else check_row "Operating system" "${PRETTY_NAME:-unknown} (not tested)" warn; fi
  if awk "BEGIN {exit !($ram >= 2)}"; then check_row "Memory" "${ram} GB" ok; else check_row "Memory" "${ram} GB (2 GB+ recommended)" warn; fi
  if (( disk >= 10 )); then check_row "Free disk" "${disk} GB" ok; else check_row "Free disk" "${disk} GB (10 GB+ recommended)" warn; fi
  if panel_installed; then
    local v; v="$(panel_version)"
    if [[ "$v" == "${PANEL_VERSION#v}" ]]; then check_row "Pterodactyl" "$v at $PANEL_DIR" ok
    else check_row "Pterodactyl" "${v:-unknown} (theme built on ${PANEL_VERSION#v})" warn; fi
  elif [[ "$mode" == "full" ]]; then check_row "Pterodactyl" "will install ${PANEL_VERSION}" ok
  else check_row "Pterodactyl" "not found at $PANEL_DIR" bad; fi
  if [[ -n "$(blueprint_version)" ]]; then check_row "Blueprint" "$(blueprint_version)" ok
  else check_row "Blueprint" "will install $BLUEPRINT_VERSION" ok; fi
  if locate_bundle; then
    missing="$(missing_extensions | tr '\n' ' ')"
    count=$(( ${#REQUIRED_EXTENSIONS[@]} - $(missing_extensions | grep -c .) ))
    if [[ -z "${missing// /}" ]]; then check_row "Extensions" "$count/${#REQUIRED_EXTENSIONS[@]} found + VolyxHost AI" ok
    else check_row "Extensions" "$count/${#REQUIRED_EXTENSIONS[@]} found, missing: $missing" bad; fi
  else
    BUNDLE_DIR=""
    if [[ -n "$(missing_extensions_installed_only)" ]]; then check_row "Extensions" "bundle not found" bad
    else check_row "Extensions" "already installed on this panel" ok; fi
  fi
  ui_box_bottom
  echo
}

missing_extensions_installed_only() {
  local id
  for id in "${REQUIRED_EXTENSIONS[@]}"; do [[ -d "$PANEL_DIR/.blueprint/extensions/$id" ]] || echo "$id"; done
}

extensions_ready() {
  if [[ -n "$BUNDLE_DIR" ]]; then [[ -z "$(missing_extensions)" ]]; else [[ -z "$(missing_extensions_installed_only)" ]]; fi
}

save_credentials() {
  local file=/root/volyxhost-panel.txt
  umask 077
  {
    echo "VolyxHost panel  ($(date))"
    echo "URL:            ${PANEL_URL:-}"
    echo "Admin username: ${ADMIN_USER:-}"
    echo "Admin email:    ${ADMIN_EMAIL:-}"
    echo "Admin password: ${ADMIN_PASS:-}"
    echo "Database:       panel / user pterodactyl@127.0.0.1 / password ${DB_PASS:-}"
  } >"$file"
  echo "$file"
}

summary_card() {
  local title="$1"
  [[ "$VOLYX_DRY_RUN" == "1" ]] && title="Dry run · $title"
  echo
  ui_box_top "$title"
  [[ -n "${PANEL_URL:-}" ]] && ui_box_line "Panel     $PANEL_URL" "${C_GREY}Panel    ${C_RESET} ${C_CYAN}${C_BOLD}$PANEL_URL${C_RESET}"
  if [[ -n "${ADMIN_USER:-}" ]]; then
    ui_box_line "Login     $ADMIN_USER  ($ADMIN_EMAIL)" "${C_GREY}Login    ${C_RESET} $ADMIN_USER  ${C_GREY}($ADMIN_EMAIL)${C_RESET}"
    if [[ "$ADMIN_PASS_GENERATED" == "1" ]]; then
      ui_box_line "Password  $ADMIN_PASS" "${C_GREY}Password ${C_RESET} ${C_AMBER}$ADMIN_PASS${C_RESET}"
    fi
  fi
  [[ -n "${CRED_FILE:-}" ]] && ui_box_line "Saved to  $CRED_FILE (root only)" "${C_GREY}Saved to ${C_RESET} $CRED_FILE ${C_GREY}(root only)${C_RESET}"
  [[ -n "${BACKUP_DIR:-}" ]] && ui_box_line "Backup    $BACKUP_DIR" "${C_GREY}Backup   ${C_RESET} $BACKUP_DIR"
  if [[ "$INSTALL_WINGS" == "1" ]]; then
    if [[ "$WINGS_READY" == "1" ]]; then ui_box_line "Wings     running, node \"Local node\", ports 25565-25575" "${C_GREY}Wings    ${C_RESET} ${C_GREEN}running${C_RESET}, node \"Local node\", ports 25565-25575"
    else ui_box_line "Wings     installed, connect it in Admin → Nodes" "${C_GREY}Wings    ${C_RESET} ${C_AMBER}installed, connect it in Admin → Nodes${C_RESET}"; fi
    ui_box_line "Firewall  open TCP 8080, 2022 and TCP+UDP 25565-25575" "${C_GREY}Firewall ${C_RESET} open TCP ${C_BOLD}8080, 2022${C_RESET} and TCP+UDP ${C_BOLD}25565-25575${C_RESET}"
    ui_box_line "          (cloud servers: in the provider's firewall too)" "          ${C_GREY}(cloud servers: in the provider's firewall too)${C_RESET}"
  fi
  ui_box_sep
  ui_box_line "Theme on/off   bash $REPO_DIR/install.sh --toggle"
  ui_box_line "Undo option 2  bash $REPO_DIR/install.sh --restore"
  ui_box_line "Log            $LOG_FILE"
  ui_box_bottom
  echo
}

# ---------------------------------------------------------------- flows

flow_full() {
  require_root
  ui_section "Option 1 · Full install"
  preflight full
  (( OS_SUPPORTED )) || ui_confirm "This OS hasn't been tested. Continue anyway?" n || exit 1
  if ! extensions_ready; then
    print_missing_help
    ui_confirm "Install Pterodactyl and Blueprint now, and add the theme later with option 2?" y || exit 1
  fi
  ui_confirm "Start the full install on this server?" y || exit 0

  install_panel
  # Write the login down right away, so a later failing step can't lose it (never during a dry run).
  if [[ -n "${ADMIN_USER:-}" && "$VOLYX_DRY_RUN" != "1" ]]; then CRED_FILE="$(save_credentials)"; fi
  [[ "$INSTALL_WINGS" == "1" ]] && install_wings

  if extensions_ready; then
    apply_theme
    summary_card "VolyxHost panel ready"
  else
    ui_section "Blueprint"
    ui_steps $(( 3 + $([[ -z "$(blueprint_version)" ]] && echo 1 || echo 0) ))
    must_step "Making room for the frontend build" ensure_build_memory
    must_step "Installing Node.js ${NODE_MAJOR} and Yarn" ensure_node
    must_step "Installing frontend packages (yarn)" yarn_dependencies
    [[ -z "$(blueprint_version)" ]] && must_step "Installing Blueprint ${BLUEPRINT_VERSION}" blueprint_install
    summary_card "Pterodactyl ready, theme pending"
    print_missing_help
  fi
}

flow_theme() {
  require_root
  ui_section "Option 2 · Theme + extensions"
  preflight theme
  panel_installed || die "No Pterodactyl panel found at $PANEL_DIR. Use option 1, or pass --panel-dir."
  local v; v="$(panel_version)"
  if [[ "$v" != "${PANEL_VERSION#v}" ]]; then
    ui_warn "This panel is $v. The theme replaces some panel files and was built on ${PANEL_VERSION#v}."
    ui_confirm "Continue anyway? (a full backup is taken first)" n || exit 1
  fi
  if ! extensions_ready; then
    print_missing_help
    exit 1
  fi
  ui_confirm "Back up this panel, then install the VolyxHost theme?" y || exit 0

  BACKUP_DIR="$BACKUP_ROOT/$(date +%Y%m%d-%H%M%S)"
  ui_steps 1
  must_step "Backing up the panel files and database" backup_panel
  PANEL_URL="$(env_value APP_URL)"
  apply_theme
  summary_card "VolyxHost theme installed"
}

flow_free_panel() {
  require_root
  panel_installed || die "No panel found at $PANEL_DIR."
  [[ -d "$PANEL_DIR/public/themes/bisect" ]] || die "The VolyxHost theme isn't installed on this panel."
  ui_section "Applying VolyxHost Free Panel branding"
  ui_steps 2
  must_step "Installing the Free Panel logo and watermark" apply_free_panel_logo
  must_step "Updating login logo and clearing view cache" apply_free_panel_finalize
  ui_ok "Free Panel branding applied. Refresh your browser (Ctrl+F5) to view."
}

flow_toggle() {
  require_root
  panel_installed || die "No panel found at $PANEL_DIR."
  [[ -f "$PANEL_DIR/resources/views/blueprint/dashboard/wrappers/aabisect.blade.php" ]] || die "The VolyxHost theme isn't installed on this panel."
  if [[ "$VOLYX_DRY_RUN" == "1" ]]; then
    if [[ -f "$PANEL_DIR/$THEME_FLAG" ]]; then ui_info "Dry run: the theme is ON and would be switched off."; else ui_info "Dry run: the theme is OFF and would be switched on."; fi
    return 0
  fi
  if [[ -f "$PANEL_DIR/$THEME_FLAG" ]]; then
    ui_confirm "The theme is ON. Switch it off (old look back, files kept)?" y || exit 0
    rm -f "$PANEL_DIR/$THEME_FLAG"
    ui_ok "Theme switched off."
  else
    ui_confirm "The theme is OFF. Switch it on?" y || exit 0
    touch "$PANEL_DIR/$THEME_FLAG"
    chown www-data:www-data "$PANEL_DIR/$THEME_FLAG"
    ui_ok "Theme switched on."
  fi
  ( cd "$PANEL_DIR" && php artisan view:clear ) >>"$LOG_FILE" 2>&1
}

flow_restore() {
  require_root
  local list=() i choice
  mapfile -t list < <(ls -1d "$BACKUP_ROOT"/*/ 2>/dev/null | sed 's:/$::' | sort -r)
  (( ${#list[@]} )) || die "No backups in $BACKUP_ROOT (backups are made by option 2)."
  ui_box_top "Backups"
  for i in "${!list[@]}"; do
    local info; info="$(grep -E '^(panel_version|date)=' "${list[$i]}/info.txt" 2>/dev/null | cut -d= -f2 | tr '\n' ' ')"
    ui_box_line "[$((i + 1))] $(basename "${list[$i]}")  $info" "${C_ACCENT}[$((i + 1))]${C_RESET} $(basename "${list[$i]}")  ${C_GREY}$info${C_RESET}"
  done
  ui_box_bottom
  ui_ask choice "Restore which backup?" "1"
  if ! [[ "$choice" =~ ^[0-9]+$ ]] || (( choice < 1 || choice > ${#list[@]} )); then die "Invalid choice."; fi
  local backup="${list[$((choice - 1))]}"
  if [[ "$VOLYX_DRY_RUN" == "1" ]]; then ui_info "Dry run: would restore the panel files from $(basename "$backup")."; return 0; fi
  ui_warn "This puts the panel files back exactly as they were in $(basename "$backup")."
  ui_confirm "Restore the panel files?" n || exit 0
  ui_steps 2
  must_step "Restoring panel files" restore_files "$backup"
  if ui_confirm "Also restore the database? Anything created after the backup (servers, users, tickets) would be lost." n; then
    must_step "Restoring the database" restore_database "$backup"
  else
    run_step "Keeping the current database" true
  fi
  ui_ok "Restored from $(basename "$backup")."
}

menu() {
  ui_clear
  ui_banner
  ui_box_top "What would you like to do?"
  ui_box_line "[1] Full install    new server: Pterodactyl + everything" \
    "${C_ACCENT}${C_BOLD}[1]${C_RESET} ${C_WHITE}${C_BOLD}Full install   ${C_RESET} ${C_GREY}new server: Pterodactyl + everything${C_RESET}"
  ui_box_line "                    panel, Blueprint, extensions, theme" \
    "                    ${C_GREY}panel, Blueprint, extensions, theme${C_RESET}"
  ui_box_line ""
  ui_box_line "[2] Theme only      existing panel: theme + extensions" \
    "${C_ACCENT}${C_BOLD}[2]${C_RESET} ${C_WHITE}${C_BOLD}Theme only     ${C_RESET} ${C_GREY}existing panel: theme + extensions${C_RESET}"
  ui_box_line "                    backs the panel up first" \
    "                    ${C_GREY}backs the panel up first${C_RESET}"
  ui_box_sep
  ui_box_line "[3] Theme on / off  [4] Restore a backup  [0] Exit" \
    "${C_ACCENT}[3]${C_RESET} Theme on / off  ${C_ACCENT}[4]${C_RESET} Restore a backup  ${C_ACCENT}[0]${C_RESET} Exit"
  ui_box_bottom
  echo
  local choice
  ui_ask choice "Choose an option" "1"
  case "$choice" in
    1) ACTION=full ;;
    2) ACTION=theme ;;
    3) ACTION=toggle ;;
    4) ACTION=restore ;;
    0|q|Q) exit 0 ;;
    *) die "Unknown option: $choice" ;;
  esac
}

[[ -z "$ACTION" && "$FREE_PANEL" == "1" ]] && ACTION=free-panel
[[ -z "$ACTION" ]] && menu
[[ "$VOLYX_DRY_RUN" == "1" ]] && ui_warn "Dry run: steps are listed, nothing is changed."
case "$ACTION" in
  full) flow_full ;;
  theme) flow_theme ;;
  toggle) flow_toggle ;;
  restore) flow_restore ;;
  free-panel) flow_free_panel ;;
esac
