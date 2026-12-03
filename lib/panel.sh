#!/usr/bin/env bash
# Option 1: a fresh Pterodactyl panel (official install steps, unattended).

panel_collect_answers() {
  ui_section "Panel details"
  local ip
  ip="$(curl -fsS4 --max-time 5 https://api.ipify.org 2>/dev/null || hostname -I | awk '{print $1}')"
  ui_ask FQDN "Panel domain (or this server's IP)" "${FQDN:-$ip}"
  [[ -n "$FQDN" ]] || die "A domain or IP is required."
  ui_ask ADMIN_EMAIL "Admin email (login + SSL notices)" "${ADMIN_EMAIL:-admin@${FQDN}}"
  ui_ask ADMIN_USER "Admin username" "${ADMIN_USER:-admin}"
  ui_ask_secret ADMIN_PASS "Admin password"
  [[ -z "$ADMIN_PASS" ]] && ADMIN_PASS="$(random_password 16)" && ADMIN_PASS_GENERATED=1
  ui_ask TIMEZONE "Timezone" "${TIMEZONE:-$(cat /etc/timezone 2>/dev/null || echo UTC)}"

  USE_SSL=0
  if [[ "$FQDN" =~ ^[0-9.]+$ ]]; then
    ui_info "An IP address can't get an SSL certificate, so the panel will use http://."
  elif ui_confirm "Get a free SSL certificate (Let's Encrypt) for $FQDN? The domain must already point here." y; then
    USE_SSL=1
  fi
  INSTALL_WINGS=0
  if ui_confirm "Also install Wings (runs game servers) on this machine?" y; then INSTALL_WINGS=1; fi
  DB_PASS="$(random_password 32)"
}

panel_add_php_repo() {
  apt-get update -q
  apt_install software-properties-common curl apt-transport-https ca-certificates gnupg lsb-release
  if [[ "$OS_ID" == "ubuntu" ]]; then
    LC_ALL=C.UTF-8 add-apt-repository -y ppa:ondrej/php
  else
    curl -fsSLo /usr/share/keyrings/deb.sury.org-php.gpg https://packages.sury.org/php/apt.gpg
    echo "deb [signed-by=/usr/share/keyrings/deb.sury.org-php.gpg] https://packages.sury.org/php/ ${OS_CODENAME} main" \
      >/etc/apt/sources.list.d/php.list
  fi
  apt-get update -q
}

panel_install_packages() {
  apt_install "php${PHP_VERSION}" "php${PHP_VERSION}"-{common,cli,gd,mysql,mbstring,bcmath,xml,fpm,curl,zip,intl} \
    mariadb-server nginx redis-server tar unzip zip git cron certbot python3-certbot-nginx
  systemctl enable --now mariadb redis-server "php${PHP_VERSION}-fpm" nginx cron
}

panel_install_composer() {
  command -v composer >/dev/null 2>&1 && return 0
  curl -fsS https://getcomposer.org/installer | php -- --install-dir=/usr/local/bin --filename=composer
}

panel_download() {
  mkdir -p "$PANEL_DIR"
  cd "$PANEL_DIR" || return 1
  curl -fsSLo panel.tar.gz "https://github.com/pterodactyl/panel/releases/download/${PANEL_VERSION}/panel.tar.gz"
  tar -xzf panel.tar.gz
  rm -f panel.tar.gz
  chmod -R 755 storage/* bootstrap/cache/
}

panel_database() {
  mysql -u root <<SQL
CREATE USER IF NOT EXISTS 'pterodactyl'@'127.0.0.1' IDENTIFIED BY '${DB_PASS}';
ALTER USER 'pterodactyl'@'127.0.0.1' IDENTIFIED BY '${DB_PASS}';
CREATE DATABASE IF NOT EXISTS panel;
GRANT ALL PRIVILEGES ON panel.* TO 'pterodactyl'@'127.0.0.1' WITH GRANT OPTION;
FLUSH PRIVILEGES;
SQL
}

panel_configure() {
  cd "$PANEL_DIR" || return 1
  [[ -f .env ]] || cp .env.example .env
  COMPOSER_ALLOW_SUPERUSER=1 composer install --no-dev --optimize-autoloader --no-interaction
  php artisan key:generate --force
  php artisan p:environment:setup --no-interaction \
    --author="$ADMIN_EMAIL" --url="$PANEL_URL" --timezone="$TIMEZONE" \
    --cache=redis --session=redis --queue=redis \
    --redis-host=127.0.0.1 --redis-pass= --redis-port=6379 \
    --settings-ui=true --telemetry=false
  php artisan p:environment:database --no-interaction \
    --host=127.0.0.1 --port=3306 --database=panel --username=pterodactyl --password="$DB_PASS"
  php artisan migrate --seed --force
}

panel_admin_user() {
  cd "$PANEL_DIR" || return 1
  php artisan p:user:make --no-interaction --email="$ADMIN_EMAIL" --username="$ADMIN_USER" \
    --name-first="Panel" --name-last="Admin" --password="$ADMIN_PASS" --admin=1
}

panel_services() {
  fix_ownership
  local current
  current="$(crontab -l 2>/dev/null | grep -v 'pterodactyl/artisan schedule:run' || true)"
  printf '%s
* * * * * php %s/artisan schedule:run >> /dev/null 2>&1
' "$current" "$PANEL_DIR" | sed '/^$/d' | crontab -
  cat >/etc/systemd/system/pteroq.service <<UNIT
[Unit]
Description=Pterodactyl Queue Worker
After=redis-server.service

[Service]
User=www-data
Group=www-data
Restart=always
ExecStart=/usr/bin/php $PANEL_DIR/artisan queue:work --queue=high,standard,low --sleep=3 --tries=3
StartLimitInterval=180
StartLimitBurst=30
RestartSec=5s

[Install]
WantedBy=multi-user.target
UNIT
  systemctl daemon-reload
  systemctl enable --now pteroq.service
}

panel_nginx() {
  rm -f /etc/nginx/sites-enabled/default
  cat >/etc/nginx/sites-available/pterodactyl.conf <<NGINX
server {
    listen 80;
    server_name ${FQDN};

    root ${PANEL_DIR}/public;
    index index.php;

    access_log /var/log/nginx/pterodactyl.app-access.log;
    error_log  /var/log/nginx/pterodactyl.app-error.log error;

    client_max_body_size 100m;
    client_body_timeout 120s;
    sendfile off;

    location / {
        try_files \$uri \$uri/ /index.php?\$query_string;
    }

    location ~ \.php\$ {
        fastcgi_split_path_info ^(.+\.php)(/.+)\$;
        fastcgi_pass unix:/run/php/php${PHP_VERSION}-fpm.sock;
        fastcgi_index index.php;
        include fastcgi_params;
        fastcgi_param PHP_VALUE "upload_max_filesize = 100M \n post_max_size=100M";
        fastcgi_param SCRIPT_FILENAME \$document_root\$fastcgi_script_name;
        fastcgi_param HTTP_PROXY "";
        fastcgi_intercept_errors off;
        fastcgi_buffer_size 16k;
        fastcgi_buffers 4 16k;
        fastcgi_connect_timeout 300;
        fastcgi_send_timeout 300;
        fastcgi_read_timeout 300;
    }

    location ~ /\.ht {
        deny all;
    }
}
NGINX
  ln -sf /etc/nginx/sites-available/pterodactyl.conf /etc/nginx/sites-enabled/pterodactyl.conf
  nginx -t
  systemctl reload nginx
}

panel_ssl() {
  certbot --nginx --non-interactive --agree-tos --redirect -m "$ADMIN_EMAIL" -d "$FQDN"
}

panel_reset_admin() {
  cd "$PANEL_DIR" || return 1
  local out
  # shellcheck disable=SC2016  # PHP code: the $ signs are PHP variables, not shell ones.
  out="$(VX_USER="$ADMIN_USER" VX_PASS="$ADMIN_PASS" php artisan tinker --execute='
    $u = \Pterodactyl\Models\User::where("username", getenv("VX_USER"))->orWhere("email", getenv("VX_USER"))->firstOrFail();
    $u->password = \Illuminate\Support\Facades\Hash::make(getenv("VX_PASS"));
    $u->save();
    echo "Password updated for " . $u->username . PHP_EOL;' 2>&1)"
  echo "$out"
  # Tinker exits 0 even when the user isn't found, so check for the success line.
  grep -q "Password updated for" <<<"$out"
}

# Full panel install. Sets PANEL_URL.
install_panel() {
  if panel_installed; then
    ui_warn "A panel already exists at $PANEL_DIR (version $(panel_version))."
    ui_confirm "Skip the panel install and keep the existing one?" y || die "Stopped so the existing panel isn't overwritten."
    PANEL_URL="$(env_value APP_URL)"
    FQDN="${PANEL_URL#*://}"
    FQDN="${FQDN%%/*}"
    USE_SSL=0
    [[ "$PANEL_URL" == https://* ]] && USE_SSL=1
    # A first run that stopped early may not have shown the generated admin password.
    if [[ ! -s /root/volyxhost-panel.txt ]] && ui_confirm "Set a new password for a panel admin now? (needed if the first run stopped before showing it)" y; then
      ui_ask ADMIN_USER "Admin username or email" "admin"
      ui_ask_secret ADMIN_PASS "New password"
      if [[ -z "$ADMIN_PASS" ]]; then ADMIN_PASS="$(random_password 16)"; ADMIN_PASS_GENERATED=1; fi
      ui_steps 1
      must_step "Setting the new admin password" panel_reset_admin
      ADMIN_EMAIL="${ADMIN_EMAIL:-unchanged}"
    fi
    if [[ ! -f /etc/pterodactyl/config.yml ]] && ui_confirm "Also install Wings (runs game servers) on this machine?" y; then
      INSTALL_WINGS=1
    fi
    return 0
  fi
  panel_collect_answers
  PANEL_URL="http://${FQDN}"
  [[ "$USE_SSL" == "1" ]] && PANEL_URL="https://${FQDN}"

  ui_section "Installing Pterodactyl ${PANEL_VERSION}"
  ui_steps $(( 9 + USE_SSL ))
  must_step "Adding the PHP ${PHP_VERSION} package source" panel_add_php_repo
  must_step "Installing PHP, MariaDB, Redis and Nginx" panel_install_packages
  must_step "Installing Composer" panel_install_composer
  must_step "Downloading Pterodactyl ${PANEL_VERSION}" panel_download
  must_step "Creating the database" panel_database
  must_step "Configuring the panel (Composer packages, .env, migrations)" panel_configure
  must_step "Creating the admin account" panel_admin_user
  must_step "Setting up the queue worker and cron" panel_services
  must_step "Configuring Nginx" panel_nginx
  if [[ "$USE_SSL" == "1" ]]; then
    if ! run_step "Requesting the SSL certificate" panel_ssl; then
      ui_warn "SSL failed (is DNS for $FQDN pointing to this server?). The panel stays on http:// for now."
      PANEL_URL="http://${FQDN}"
      sed -i "s|^APP_URL=.*|APP_URL=${PANEL_URL}|" "$PANEL_DIR/.env"
      ( cd "$PANEL_DIR" && php artisan config:clear ) >>"$LOG_FILE" 2>&1
      USE_SSL=0
    fi
  fi
  ui_ok "Pterodactyl is installed."
}
