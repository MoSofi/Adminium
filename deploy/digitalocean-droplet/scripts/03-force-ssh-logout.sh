#!/bin/bash
# Keep root out until the first boot has made the secrets; 001_onboot removes it.
set -euo pipefail
cat >>/etc/ssh/sshd_config <<'SSHD'
Match User root
        ForceCommand echo "Please wait while we get your droplet ready..."
SSHD
