#!/usr/bin/env bash
# Respaldo lógico de PostgreSQL de producción. Uso:
#   bash infra/scripts/backup-db.sh [directorio_destino]
# Requiere que el compose de producción esté arriba y .env.production definido.
set -euo pipefail

DEST="${1:-/var/backups/bienestarpro}"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
COMPOSE="docker compose -f $(dirname "$0")/../docker-compose.prod.yml"

mkdir -p "$DEST"
$COMPOSE exec -T db pg_dump -U "${POSTGRES_USER:-bienestarpro}" -d "${POSTGRES_DB:-bienestarpro}" \
  --format=custom --no-owner --no-acl > "$DEST/bienestarpro-$STAMP.dump"
sha256sum "$DEST/bienestarpro-$STAMP.dump" > "$DEST/bienestarpro-$STAMP.dump.sha256"
find "$DEST" -name 'bienestarpro-*.dump' -mtime +30 -delete
echo "Respaldo: $DEST/bienestarpro-$STAMP.dump"
