# The Adminium 1-Click Droplet image for the DigitalOcean Marketplace.
#
#   export DIGITALOCEAN_TOKEN=...            # a token of the vendor team
#   packer init adminium.pkr.hcl
#   packer build -var adminium_version=0.3.48 adminium.pkr.hcl
#
# Built on the smallest Droplet so the snapshot's 10 GB disk is the floor and
# every Droplet size stays available (DigitalOcean cannot shrink a disk). The
# provisioner order follows digitalocean/marketplace-partners: files, packages,
# app install, firewall, the SSH hold, cleanup, then DigitalOcean's own image
# check, which fails the build on anything their review would refuse.
packer {
  required_plugins {
    digitalocean = {
      version = ">= 1.4.0"
      source  = "github.com/digitalocean/digitalocean"
    }
  }
}

variable "adminium_version" {
  type        = string
  description = "The exact published version, never latest: ghcr.io/mosofi/adminium:<this>."
  validation {
    condition     = can(regex("^[0-9]+\\.[0-9]+\\.[0-9]+$", var.adminium_version))
    error_message = "Use an exact released version such as 0.3.48."
  }
}

variable "do_token" {
  type      = string
  default   = env("DIGITALOCEAN_TOKEN")
  sensitive = true
}

variable "region" {
  type    = string
  default = "fra1"
}

locals {
  snapshot_name = "adminium-${var.adminium_version}-${formatdate("YYYYMMDD-hhmm", timestamp())}"
}

source "digitalocean" "adminium" {
  api_token     = var.do_token
  image         = "ubuntu-24-04-x64"
  region        = var.region
  size          = "s-1vcpu-512mb-10gb"
  ssh_username  = "root"
  snapshot_name = local.snapshot_name
  tags          = ["adminium-image-build"]
}

build {
  sources = ["source.digitalocean.adminium"]

  provisioner "shell" {
    inline = ["cloud-init status --wait"]
  }

  provisioner "shell" {
    inline = ["mkdir -p /opt/adminium /var/lib/cloud/scripts/per-instance"]
  }

  provisioner "file" {
    source      = "files/etc/"
    destination = "/etc/"
  }

  provisioner "file" {
    source      = "files/opt/"
    destination = "/opt/"
  }

  provisioner "file" {
    source      = "files/usr/"
    destination = "/usr/"
  }

  provisioner "file" {
    source      = "files/var/"
    destination = "/var/"
  }

  provisioner "shell" {
    environment_vars = [
      "DEBIAN_FRONTEND=noninteractive",
      "ADMINIUM_VERSION=${var.adminium_version}",
    ]
    scripts = [
      "scripts/01-install.sh",
      "scripts/02-ufw.sh",
      "scripts/03-force-ssh-logout.sh",
      "scripts/90-cleanup.sh",
      "scripts/99-img-check.sh",
    ]
  }
}
