# Runbook de operación — BienestarPro

> Estado: receta de referencia (ADR-0020). No sustituye una prueba en el servidor del SENA.
> Solo Caddy publica 80/443; PostgreSQL, Redis, API, sidecar y Ollama quedan en la red interna.

## 1. Preparación

1. Instala Docker Engine y el plugin Compose.
2. Copia `infra/.env.production.example` a `infra/.env.production` y completa secretos.
3. Construye la web con el mismo origen de la API:
   ```bash
   VITE_API_URL=/api pnpm --filter @bienestarpro/web build:release
   ```
4. Define `DOMAIN`, `POSTGRES_PASSWORD`, `DATABASE_URL` (rol `bienestarpro_app`), `MIGRATIONS_DATABASE_URL` (rol propietario), `JWT_SECRET`, `TOTP_ENCRYPTION_KEY`, `SMTP_URL`, `SMTP_FROM`, `CORS_ORIGINS` y, si hay push, `VAPID_*`.
5. No uses datos reales hasta cerrar la revisión jurídica y la aprobación de retención.

## 2. Arranque

```bash
cd infra
docker compose --env-file .env.production -f docker-compose.prod.yml up -d --build
docker compose --env-file .env.production -f docker-compose.prod.yml ps
curl -fsS https://$DOMAIN/api/health/ready
```

La API ejecuta las migraciones antes de escuchar. Si `/api/health/ready` falla, revisa:
`docker compose logs db api`.

## 3. Respaldo y restauración

```bash
# respaldo diario (programar con cron/systemd timer)
bash infra/scripts/backup-db.sh /var/backups/bienestarpro

# restauración en ensayo
bash infra/scripts/restore-db.sh /var/backups/bienestarpro/bienestarpro-AAAA.dump
```

Un respaldo no se considera válido hasta restaurarlo en una base de ensayo y verificar el login,
una ficha y una notificación.

## 4. Actualización y rollback

1. Respalda.
2. `git pull` y revisa el diff.
3. `docker compose ... up -d --build api caddy`.
4. Verifica `/api/health/ready` y una operación autenticada.
5. Si falla, vuelve a la imagen anterior y, si la migración es irreversible, restaura el respaldo.

## 5. Rotación

- **JWT_SECRET:** cierra todas las sesiones; programa la rotación.
- **TOTP_ENCRYPTION_KEY:** requiere reenrolamiento; no la cambies sin ventana de soporte.
- **Clave de base:** `db:provision` con la clave nueva y reinicia la API.
- **VAPID:** cambia el par solo si se invalida; las suscripciones antiguas dejan de recibir push.

## 6. Incidentes

- **429 masivo:** revisa `TRUST_PROXY`; todos los clientes pueden estar compartiendo la IP de Caddy.
- **Push no llega:** verifica claves VAPID, que el usuario tenga suscripción y que el proveedor no haya respondido 404/410.
- **IA sin respuesta:** verifica `ollama` y `ai`; el resto de la aplicación debe seguir operando.
- **Fuga sospechada:** rota JWT y claves de base, revisa `audit_log` y sigue `SECURITY.md`.

## 7. Observabilidad

- Métricas: `GET /api/health/metrics` con `Authorization: Bearer $METRICS_TOKEN`.
- Stack local: `docker compose -f infra/observability/docker-compose.yml up -d`.
- Prometheus: `127.0.0.1:59090`; Grafana: `127.0.0.1:59030`.
- Reglas: `infra/observability/alerts.yml`.
- En producción, definir `METRICS_TOKEN`, apuntar Prometheus a `api:3001` y configurar el receptor de Alertmanager.

## 8. Pendiente antes de producción real

- Prueba de restauración en el servidor.
- Monitoreo y recolección de logs.
- Revisión jurídica y aprobación de retención.
- Prueba de carga y de aislamiento de red desde el servidor definitivo.
