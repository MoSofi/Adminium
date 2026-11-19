#!/bin/bash
# Runs once, at root's first SSH login (appended to /root/.bashrc by the image
# build), and then puts the stock .bashrc back.
echo
echo "Adminium is starting. Do you have a domain for it?"
echo "Point its A record at $(hostname -I | awk '{print $1}') first, then type it here."
read -r -p "Domain (Enter to keep using the IP for now): " domain
if [ -n "$domain" ]; then
  /usr/local/bin/adminium-droplet domain "$domain" ||
    echo "Not set. Run 'adminium-droplet domain $domain' once the DNS record is there."
fi
cp -f /etc/skel/.bashrc /root/.bashrc
