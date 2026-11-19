#!/bin/bash
# SSH (rate-limited), HTTP and HTTPS, including HTTP/3 for Caddy.
set -euo pipefail
ufw limit ssh
ufw allow http
ufw allow https
ufw allow 443/udp
ufw --force enable
