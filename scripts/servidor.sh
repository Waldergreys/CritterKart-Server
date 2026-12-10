#!/usr/bin/env bash
set -euo pipefail
umask 077
cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.."

compose() {
    docker compose --env-file local/servidor.env -f compose.yaml "$@"
}

init() (
    local domain=${1,,} catalog=$2 temporary key
    local label='[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?'
    if [[ ${#domain} -gt 253 || ! $domain =~ ^($label\.)+[a-z][a-z0-9-]*[a-z0-9]$ || ! -f $catalog ]]; then
        printf 'Informe um domínio público e um arquivo JSON de catálogo.\n' >&2
        exit 1
    fi
    if [[ -e local ]]; then
        printf 'A configuração local existente foi preservada.\n' >&2
        exit 1
    fi
    temporary=$(mktemp -d .critterkart-config.XXXXXXXX)
    trap 'rm -rf -- "$temporary"' EXIT
    cp -- "$catalog" "$temporary/catalog.json"
    chmod 0644 "$temporary/catalog.json"
    key=$(openssl rand -hex 32)
    printf 'CK_DOMAIN=%s\nCK_HOST_KEY=%s\n' "$domain" "$key" > "$temporary/servidor.env"
    mv -T -- "$temporary" local
    printf 'Configuração criada em local/.\n'
)

case "${1:-}" in
    init)
        [[ $# == 3 ]] || { printf 'Uso: bash scripts/servidor.sh init DOMINIO CATALOGO_JSON\n' >&2; exit 1; }
        catalog=$(realpath -- "$3")
        init "$2" "$catalog"
        ;;
    start) compose up -d --build --wait --wait-timeout 180 ;;
    status) compose ps ;;
    logs) compose logs --tail 100 server edge ;;
    check)
        domain=$(sed -n 's/^CK_DOMAIN=//p' local/servidor.env)
        curl --fail --silent --show-error --max-time 15 "https://$domain/healthz"
        ;;
    update)
        compose pull edge
        compose build --pull server
        compose up -d --wait --wait-timeout 180
        ;;
    stop) compose stop ;;
    *) printf 'Uso: bash scripts/servidor.sh {init|start|status|logs|check|update|stop}\n' >&2; exit 1 ;;
esac
