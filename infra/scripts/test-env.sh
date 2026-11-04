#!/usr/bin/env bash
# Ciclo de vida del ambiente de pruebas aislado de BienestarPro.
# Uso: bash infra/scripts/test-env.sh {up|down|reset|status|api|web|smoke|logs}
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
COMPOSE=(docker compose -p bienestarpro-test -f "$ROOT/infra/docker-compose.test.yml")
ENV_FILE="$ROOT/infra/.env.test"
DEMO_EMAIL="coordinacion.demo@bienestarpro.local"
DEMO_PASSWORD="DemoPrueba2026*"
APP_PASSWORD="test_app_password"

load_env() {
  if [[ ! -f "$ENV_FILE" ]]; then
    echo "Falta $ENV_FILE; ejecuta primero: bash infra/scripts/test-env.sh up" >&2
    exit 2
  fi
  set -a
  # shellcheck disable=SC1090
  . "$ENV_FILE"
  set +a
}

write_env() {
  if [[ -f "$ENV_FILE" ]] && grep -q "^ENV_VERSION=2$" "$ENV_FILE"; then return 0; fi
  local vapid_public vapid_private vapid_keys
  vapid_keys="$(pnpm --filter @bienestarpro/api exec node -e "const k=require('web-push').generateVAPIDKeys(); console.log(k.publicKey+' '+k.privateKey)")"
  vapid_public="${vapid_keys%% *}"
  vapid_private="${vapid_keys#* }"
  umask 077
  {
    echo "# Generado por test-env.sh. Solo pruebas locales; NO usar en producción."
    echo "ENV_VERSION=2"
    echo "NODE_ENV=test"
    echo "HOST=127.0.0.1"
    echo "PORT=3001"
    echo "APP_ORIGIN=http://127.0.0.1:5173"
    echo "CORS_ORIGINS=http://127.0.0.1:5173,http://localhost:5173"
    echo "DATABASE_URL=postgres://bienestarpro_app:${APP_PASSWORD}@127.0.0.1:55444/bienestarpro_test"
    echo "MIGRATIONS_DATABASE_URL=postgres://bienestarpro:test_migrator_password@127.0.0.1:55444/bienestarpro_test"
    echo "REDIS_URL=redis://127.0.0.1:56444"
    echo "JWT_SECRET=$(openssl rand -hex 32)"
    echo "TOTP_ENCRYPTION_KEY=$(openssl rand -hex 32)"
    echo "SMTP_URL=smtp://127.0.0.1:58036"
    echo "SMTP_FROM=\"BienestarPro Pruebas <no-reply@bienestarpro.test>\""
    echo "VAPID_PUBLIC_KEY=${vapid_public}"
    echo "VAPID_PRIVATE_KEY=${vapid_private}"
    echo "VAPID_SUBJECT=mailto:soporte@bienestarpro.test"
    echo "OPENAPI_ENABLED=true"
    echo "DEMO_PASSWORD=${DEMO_PASSWORD}"
  } > "$ENV_FILE"
  echo "Escrito $ENV_FILE (ignorado por git; claves VAPID efímeras)."
}

wait_services() {
  for _ in $(seq 1 60); do
    docker exec bienestarpro-test-db pg_isready -U bienestarpro -d bienestarpro_test >/dev/null 2>&1 \
      && docker exec bienestarpro-test-redis redis-cli ping 2>/dev/null | grep -q PONG \
      && return 0
    sleep 1
  done
  echo "PostgreSQL/Redis de pruebas no respondieron." >&2
  return 1
}

up() {
  cd "$ROOT"
  "${COMPOSE[@]}" up -d
  wait_services
  write_env
  load_env
  pnpm --filter @bienestarpro/api db:migrate
  APP_DB_PASSWORD="$APP_PASSWORD" pnpm --filter @bienestarpro/api db:provision
  DEMO_PASSWORD="$DEMO_PASSWORD" pnpm --filter @bienestarpro/api db:seed -- --demo
  cat <<EOF

Ambiente de pruebas listo (aislado de producción):
  PostgreSQL  127.0.0.1:55444  (usuario owner: bienestarpro / base: bienestarpro_test)
  Redis       127.0.0.1:56444
  MailHog     http://127.0.0.1:58035  (SMTP 127.0.0.1:58036)
  API         http://127.0.0.1:3001/api  →  bash infra/scripts/test-env.sh api
  Web         http://127.0.0.1:5173      →  bash infra/scripts/test-env.sh web
  Demo        ${DEMO_EMAIL} / ${DEMO_PASSWORD}
  OpenAPI     http://127.0.0.1:3001/api/docs

Datos 100% sintéticos. No hay TLS, Caddy, SMTP real ni push real.
EOF
}

case "${1:-}" in
  up) up ;;
  down) cd "$ROOT"; "${COMPOSE[@]}" down ;;
  reset)
    cd "$ROOT"
    "${COMPOSE[@]}" down -v
    up
    ;;
  status)
    cd "$ROOT"
    "${COMPOSE[@]}" ps
    docker exec bienestarpro-test-db psql -U bienestarpro -d bienestarpro_test -tAc \
      "select 'tablas='||count(*) from information_schema.tables where table_schema='public'" 2>/dev/null || true
    ;;
  api)
    cd "$ROOT"
    load_env
    pnpm --filter @bienestarpro/api dev
    ;;
  web)
    cd "$ROOT"
    load_env
    VITE_PROXY_TARGET="http://127.0.0.1:3001" pnpm --filter @bienestarpro/web dev --host 127.0.0.1
    ;;
  smoke)
    cd "$ROOT"
    load_env
    DEMO_EMAIL="$DEMO_EMAIL" DEMO_PASSWORD="$DEMO_PASSWORD" node -e '
      const base = "http://127.0.0.1:3001/api";
      const run = async () => {
        const health = await fetch(base + "/health/ready");
        if (!health.ok) throw new Error("readiness " + health.status);
        const docs = await fetch(base + "/docs-json");
        if (!docs.ok) throw new Error("openapi " + docs.status);
        const spec = await docs.json();
        const login = await fetch(base + "/auth/login", {
          method: "POST",
          headers: { "content-type": "application/json", "sec-fetch-site": "same-origin" },
          body: JSON.stringify({ identifier: process.env.DEMO_EMAIL, password: process.env.DEMO_PASSWORD }),
        });
        if (!login.ok) throw new Error("login " + login.status);
        console.log("smoke OK: readiness, OpenAPI (" + Object.keys(spec.paths).length + " rutas) y login demo");
      };
      run().catch((error) => { console.error("smoke FALLÓ:", error.message); process.exit(1); });
    '
    ;;
  logs) cd "$ROOT"; "${COMPOSE[@]}" logs -f --tail=100 ;;
  *)
    echo "Uso: bash infra/scripts/test-env.sh {up|down|reset|status|api|web|smoke|logs}" >&2
    exit 2
    ;;
esac
