#!/usr/bin/env bash
# Verificación de gates con PostgreSQL/pgvector y Redis efímeros (no toca contenedores existentes).
# Uso: bash infra/scripts/verify.sh [prefijo] [puerto_pg] [puerto_redis]
set -u
PFX="${1:-bp-v}"
PG="${2:-55440}"
RD="${3:-56440}"
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
LOG="${TMPDIR:-/tmp}/opencode/bp/verify-${PFX}"
PGIMAGE="${PGIMAGE:-pgvector/pgvector:pg17}"
mkdir -p "$(dirname "$LOG")"

cleanup() { docker stop "${PFX}-pg" "${PFX}-redis" >/dev/null 2>&1 || true; }
trap cleanup EXIT
cleanup

docker run -d --rm --name "${PFX}-pg" -p "127.0.0.1:${PG}:5432" \
  -e POSTGRES_USER=bienestarpro -e POSTGRES_PASSWORD=bienestarpro_dev -e POSTGRES_DB=bienestarpro \
  "${PGIMAGE}" >/dev/null || { echo "no se pudo iniciar postgres"; exit 2; }
docker run -d --rm --name "${PFX}-redis" -p "127.0.0.1:${RD}:6379" redis:7-alpine >/dev/null \
  || { echo "no se pudo iniciar redis"; exit 2; }

for _ in $(seq 1 60); do
  docker exec "${PFX}-pg" pg_isready -U bienestarpro -d bienestarpro >/dev/null 2>&1 && break
  sleep 1
done

export DATABASE_URL="postgres://bienestarpro_app:bienestarpro_app_dev@127.0.0.1:${PG}/bienestarpro?options=-c%20app.users_scope%3Didentity"
export MIGRATIONS_DATABASE_URL="postgres://bienestarpro:bienestarpro_dev@127.0.0.1:${PG}/bienestarpro"
export REDIS_URL="redis://127.0.0.1:${RD}"
export JWT_SECRET="verificacion-local-no-productivo-0123456789abcdef-xyz"
export TOTP_ENCRYPTION_KEY="abababababababababababababababababababababababababababababababab"
export VITEST_MAX_WORKERS="${VITEST_MAX_WORKERS:-3}"   # fijar a 1 en equipos con poca RAM

cd "$ROOT" || exit 2
echo "rama: $(git branch --show-current)  |  archivos modificados: $(git status --short | wc -l)"

echo "== migraciones"
pnpm --filter @bienestarpro/api db:migrate >"${LOG}.migrate" 2>&1
echo "exit=$?  $(tail -n 1 "${LOG}.migrate" | tr -d '\033' | cut -c1-110)"
echo "tablas: $(docker exec "${PFX}-pg" psql -U bienestarpro -d bienestarpro -tAc "select count(*) from information_schema.tables where table_schema='public'")"

echo "== aprovisionamiento del rol de aplicación"
APP_DB_PASSWORD="bienestarpro_app_dev" pnpm --filter @bienestarpro/api db:provision >"${LOG}.provision" 2>&1
echo "exit=$?  $(tail -n 1 "${LOG}.provision" | tr -d '\033' | cut -c1-110)"
echo "rol app: $(docker exec "${PFX}-pg" psql -U bienestarpro -d bienestarpro -tAc "select rolname||' super='||rolsuper||' bypassrls='||rolbypassrls||' login='||rolcanlogin from pg_roles where rolname='bienestarpro_app'")"

echo "== lint"
pnpm -r lint >"${LOG}.lint" 2>&1
echo "exit=$?  advertencias=$(grep -c 'warning' "${LOG}.lint")  errores=$(grep -ci ' error' "${LOG}.lint")"

echo "== build"
pnpm -r build >"${LOG}.build" 2>&1
echo "exit=$?"

echo "== typecheck"
pnpm -r typecheck >"${LOG}.typecheck" 2>&1
echo "exit=$?"

echo "== pruebas (api + web)"
pnpm -r --workspace-concurrency=1 --no-bail --if-present test >"${LOG}.test" 2>&1
echo "exit=$?"
grep -E "Test Files|Tests " "${LOG}.test" | sed 's/^[a-z/]* test: *//'
grep -E "FAIL|AssertionError|Error:" "${LOG}.test" | head -12

echo "== sidecar python"
(cd apps/ai && echo "ruff: $(.venv/bin/ruff check . 2>&1 | tail -n 1)" && echo "pytest: $(.venv/bin/pytest -q 2>&1 | tail -n 1)")

echo "logs en ${LOG}.{migrate,lint,build,typecheck,test}"
