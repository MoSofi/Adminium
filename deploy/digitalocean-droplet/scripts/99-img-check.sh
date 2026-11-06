#!/bin/bash
# DigitalOcean's own image check, fetched at build time so it is always the one
# their review runs. It exits 1 on anything that would get the image refused.
set -euo pipefail
curl -fsSL https://raw.githubusercontent.com/digitalocean/marketplace-partners/master/scripts/99-img-check.sh -o /tmp/99-img-check.sh
bash /tmp/99-img-check.sh
rm -f /tmp/99-img-check.sh
