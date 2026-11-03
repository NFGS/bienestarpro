#!/usr/bin/env bash
# Restauración de un respaldo lógico. Uso:
#   bash infra/scripts/restore-db.sh /ruta/bienestarpro-AAAA.dump
# Detiene la API mientras restaura. Probar siempre en una base de ensayo antes de producción.
set -euo pipefail

DUMP="${1:?Indica el archivo .dump}"
COMPOSE="docker compose -f $(dirname "$0")/../docker-compose.prod.yml"
test -f "$DUMP"

$COMPOSE stop api caddy
$COMPOSE exec -T db pg_restore -U "${POSTGRES_USER:-bienestarpro}" -d "${POSTGRES_DB:-bienestarpro}" \
  --clean --if-exists --no-owner --no-acl < "$DUMP"
$COMPOSE start api caddy
echo "Restauración terminada; revisa /api/health/ready y los registros de la API."
