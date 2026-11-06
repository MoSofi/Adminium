#!/bin/bash
# Packages, Adminium's files, and the three container images, pulled now so a
# new Droplet starts without waiting for a download.
set -euo pipefail

apt-get -qqy update
apt-get -qqy -o Dpkg::Options::='--force-confdef' -o Dpkg::Options::='--force-confold' full-upgrade
# Ubuntu's own packages: unattended-upgrades keeps them patched with the rest.
apt-get -qqy -o Dpkg::Options::='--force-confdef' -o Dpkg::Options::='--force-confold' install \
  docker.io docker-compose-v2 sqlite3 ufw unattended-upgrades curl openssl
systemctl enable --now docker

# The version this image carries. The first boot adds this Droplet's secrets.
umask 077
printf 'ADMINIUM_VERSION=%s\n' "$ADMINIUM_VERSION" >/opt/adminium/.env
chmod 755 /opt/adminium /opt/adminium/caddy
chmod 644 /opt/adminium/docker-compose.yml
chmod 755 /opt/adminium/first-login.sh /usr/local/bin/adminium-droplet \
  /var/lib/cloud/scripts/per-instance/001_onboot /etc/update-motd.d/99-one-click
chmod 644 /etc/cron.d/adminium-backup

# Data folders. Adminium's image runs as uid 1000 (`node`); no such login user
# exists on the host, and none is needed for the bind mount.
install -d -m 750 -o 1000 -g 1000 /var/lib/adminium
install -d -m 700 /var/lib/adminium-db /var/backups/adminium

docker pull "ghcr.io/mosofi/adminium:$ADMINIUM_VERSION"
docker pull postgres:16
docker pull caddy:2

# Ask at root's first login for a domain, once.
echo '/opt/adminium/first-login.sh' >>/root/.bashrc
