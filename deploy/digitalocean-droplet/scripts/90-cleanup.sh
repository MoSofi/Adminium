#!/bin/bash
# DigitalOcean's cleanup (marketplace-partners scripts/90-cleanup.sh), plus the
# droplet agent purge their own builds add: the image check fails on it.
set -euo pipefail
apt-get -y update
apt-get -y -o Dpkg::Options::='--force-confold' upgrade
apt-get -y purge 'droplet-agent*' || true
rm -rf /opt/digitalocean
apt-get -y autoremove
apt-get -y autoclean
rm -rf /tmp/* /var/tmp/*
history -c
cat /dev/null >/root/.bash_history
unset HISTFILE
find /var/log -mtime -1 -type f -exec truncate -s 0 {} \;
rm -rf /var/log/*.gz /var/log/*.[0-9] /var/log/*-????????
rm -rf /var/lib/cloud/instances/*
rm -f /root/.ssh/authorized_keys /etc/ssh/*key*
touch /etc/ssh/revoked_keys
chmod 600 /etc/ssh/revoked_keys
# Zero the free space so the snapshot compresses well.
dd if=/dev/zero of=/zerofile bs=4096 || true
rm -f /zerofile
sync
