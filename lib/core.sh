#!/usr/bin/env bash
# Shared settings and helpers.

# Versions the VolyxHost theme was built and tested against.
PANEL_VERSION="v1.15.1"
BLUEPRINT_VERSION="beta-2026-08"
PHP_VERSION="8.3"
NODE_MAJOR="22"

PANEL_DIR="${PANEL_DIR:-/var/www/pterodactyl}"
LOG_FILE="${LOG_FILE:-/var/log/volyxhost-installer.log}"
BACKUP_ROOT="${BACKUP_ROOT:-/root/volyxhost-backups}"
THEME_FLAG="storage/app/bisect-theme.enabled"

# Extensions the theme expects. Third-party ones come from your extension bundle
# (see tools/export-extensions.sh); volyxai ships in this repository.
REQUIRED_EXTENSIONS=(
  nebula consolelogs minecraftplayermanager minecraftpluginmanager nightadmin playerlisting
  resourcemanager serverimporter serversplitter simplefooters subdomains versionchanger votifiertester
)
OWN_EXTENSIONS=(volyxai)

log() { printf '[%s] %s\n' "$(date '+%F %T')" "$*" >>"$LOG_FILE" 2>/dev/null || true; }

die() {
  ui_error "$*"
  log "FATAL: $*"
  exit 1
}

require_root() { [[ $EUID -eq 0 ]] || die "Run the installer as root (sudo -i, then run it again)."; }

detect_os() {
  [[ -r /etc/os-release ]] || die "Cannot detect the operating system (/etc/os-release missing)."
  # shellcheck disable=SC1091
  . /etc/os-release
  OS_ID="${ID:-unknown}"
  OS_VERSION="${VERSION_ID:-0}"
  OS_CODENAME="${VERSION_CODENAME:-}"
  case "$OS_ID:$OS_VERSION" in
    ubuntu:22.04|ubuntu:24.04|debian:11|debian:12) OS_SUPPORTED=1 ;;
    *) OS_SUPPORTED=0 ;;
  esac
}

random_password() { tr -dc 'A-Za-z0-9' </dev/urandom | head -c "${1:-24}"; }

apt_install() {
  DEBIAN_FRONTEND=noninteractive apt-get install -y -q \
    -o Dpkg::Options::=--force-confdef -o Dpkg::Options::=--force-confold "$@"
}

panel_installed() { [[ -f "$PANEL_DIR/artisan" && -f "$PANEL_DIR/.env" ]]; }

panel_version() {
  grep -oE "'version' => '[^']+'" "$PANEL_DIR/config/app.php" 2>/dev/null | sed -E "s/.*'([^']+)'$/\1/"
}

blueprint_version() {
  grep -oE '^VERSION="[^"]+"' "$PANEL_DIR/blueprint.sh" 2>/dev/null | cut -d'"' -f2
}

env_value() {
  # env_value KEY -> value from the panel .env (quotes removed)
  grep -E "^$1=" "$PANEL_DIR/.env" 2>/dev/null | tail -n1 | cut -d= -f2- | sed -e 's/^"//' -e 's/"$//'
}

panel_mysql() {
  # Runs mysql with the panel's own database credentials.
  MYSQL_PWD="$(env_value DB_PASSWORD)" mysql -h "$(env_value DB_HOST)" -P "$(env_value DB_PORT)" \
    -u "$(env_value DB_USERNAME)" "$(env_value DB_DATABASE)" "$@"
}

php_fpm_service() {
  local svc
  for svc in "php${PHP_VERSION}-fpm" php8.3-fpm php8.2-fpm php8.1-fpm; do
    systemctl list-unit-files "$svc.service" >/dev/null 2>&1 && { echo "$svc"; return; }
  done
  echo "php${PHP_VERSION}-fpm"
}

fix_ownership() { chown -R www-data:www-data "$PANEL_DIR"; }
