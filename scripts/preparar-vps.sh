#!/usr/bin/env bash
set -euo pipefail

if [[ $EUID != 0 ]]; then
    printf 'Uso: sudo bash scripts/preparar-vps.sh\n' >&2
    exit 1
fi

. /etc/os-release
if [[ $ID != ubuntu || $VERSION_ID != 24.04 ]]; then
    printf 'A instalação automatizada exige Ubuntu 24.04. Em outro Linux, instale Docker Engine e Compose v2.\n' >&2
    exit 1
fi

apt-get update
apt-get install -y docker.io docker-buildx docker-compose-v2 openssl curl
systemctl enable --now docker
docker compose version
