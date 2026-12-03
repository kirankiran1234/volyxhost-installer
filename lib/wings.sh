#!/usr/bin/env bash
# Optional: Wings on the same machine, connected to the panel automatically.

wings_docker() {
  if ! command -v docker >/dev/null 2>&1; then
    curl -fsSL https://get.docker.com/ -o /tmp/get-docker.sh
    env -u DRY_RUN CHANNEL=stable sh /tmp/get-docker.sh
    rm -f /tmp/get-docker.sh
  fi
  systemctl enable --now docker
  docker info >/dev/null
}

wings_binary() {
  local arch=amd64
  [[ "$(uname -m)" == "x86_64" ]] || arch=arm64
  mkdir -p /etc/pterodactyl
  curl -fsSLo /usr/local/bin/wings "https://github.com/pterodactyl/wings/releases/latest/download/wings_linux_${arch}"
  chmod u+x /usr/local/bin/wings
  cat >/etc/systemd/system/wings.service <<'UNIT'
[Unit]
Description=Pterodactyl Wings Daemon
After=docker.service
Requires=docker.service
PartOf=docker.service

[Service]
User=root
WorkingDirectory=/etc/pterodactyl
LimitNOFILE=4096
PIDFile=/var/run/wings/daemon.pid
ExecStart=/usr/local/bin/wings
Restart=on-failure
StartLimitInterval=180
StartLimitBurst=30
RestartSec=5s

[Install]
WantedBy=multi-user.target
UNIT
  systemctl daemon-reload
}

wings_node() {
  cd "$PANEL_DIR" || return 1
  local scheme=http mem disk public_ip node_id location_id
  [[ "$USE_SSL" == "1" ]] && scheme=https
  mem=$(( $(awk '/MemTotal/ {print $2}' /proc/meminfo) / 1024 - 1024 ))
  (( mem < 1024 )) && mem=1024
  disk=$(( $(df -Pm /var/lib | awk 'NR==2 {print $4}') - 5120 ))
  (( disk < 5120 )) && disk=5120
  public_ip="$(curl -fsS4 --max-time 5 https://api.ipify.org 2>/dev/null || hostname -I | awk '{print $1}')"

  location_id="$(panel_mysql -N -e "SELECT id FROM locations WHERE short='local' LIMIT 1")"
  if [[ -z "$location_id" ]]; then
    php artisan p:location:make --no-interaction --short=local --long="This machine"
    location_id="$(panel_mysql -N -e "SELECT id FROM locations WHERE short='local' LIMIT 1")"
  fi
  node_id="$(panel_mysql -N -e "SELECT id FROM nodes WHERE name='Local node' LIMIT 1")"
  if [[ -z "$node_id" ]]; then
    php artisan p:node:make --no-interaction --name="Local node" --description="Installed with the VolyxHost installer" \
      --locationId="$location_id" --fqdn="$FQDN" --public=1 --scheme="$scheme" --proxy=0 --maintenance=0 \
      --maxMemory="$mem" --overallocateMemory=0 --maxDisk="$disk" --overallocateDisk=0 --uploadSize=100 \
      --daemonListeningPort=8080 --daemonSFTPPort=2022 --daemonBase=/var/lib/pterodactyl/volumes
    node_id="$(panel_mysql -N -e "SELECT id FROM nodes WHERE name='Local node' LIMIT 1")"
  fi
  [[ -n "$node_id" ]] || return 1
  php artisan p:node:configuration "$node_id" --format=yaml >/etc/pterodactyl/config.yml

  # Game ports 25565-25575. On cloud servers (GCP, AWS, Oracle...) the public IP is not on a network
  # interface, so Docker can't bind it: use 0.0.0.0 there and show the public IP as the alias.
  local port alloc_ip="$public_ip" alias_sql="NULL"
  if ! ip -4 -o addr show | awk '{print $4}' | cut -d/ -f1 | grep -qx "$public_ip"; then
    alloc_ip="0.0.0.0"
    alias_sql="'${public_ip}'"
  fi
  for port in $(seq 25565 25575); do
    panel_mysql -e "INSERT INTO allocations (node_id, ip, ip_alias, port, created_at, updated_at)
      SELECT ${node_id}, '${alloc_ip}', ${alias_sql}, ${port}, NOW(), NOW() FROM DUAL
      WHERE NOT EXISTS (SELECT 1 FROM allocations WHERE node_id=${node_id} AND port=${port})"
  done
  systemctl enable --now wings
}

install_wings() {
  ui_section "Installing Wings"
  ui_steps 3
  must_step "Installing Docker" wings_docker
  must_step "Installing Wings" wings_binary
  if run_step "Creating the node and connecting Wings" wings_node; then
    WINGS_READY=1
  else
    WINGS_READY=0
    ui_warn "Wings is installed but not connected. Create a node in Admin → Nodes, paste its configuration into /etc/pterodactyl/config.yml, then run: systemctl enable --now wings"
  fi
}
