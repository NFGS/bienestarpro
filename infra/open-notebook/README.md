# Open Notebook — despliegue reproducible (copia sin secretos)

Esta es la **copia sin secretos** de la configuración del despliegue local de Open Notebook, que vive en `~/open-notebook/`. Existe para que el despliegue sea reproducible y auditable desde el repositorio del proyecto (requisito de mantenibilidad y de evidencia del proyecto SENNOVA).

> **Desde 2026-10-30 la API (`:5055`) y la interfaz (`:8502`) escuchan solo en `127.0.0.1`** (hallazgo SEG-14: antes quedaban abiertas en `0.0.0.0` y la API respondía sin credenciales a cualquier equipo de la red). Se logra con las variables `API_HOST` y `FRONTEND_BIND_HOST` del `docker-compose.override.yml`; se conserva `network_mode: host`. El stack vivo está en `~/open-notebook/` y esta carpeta es su copia versionada: si cambias uno, actualiza el otro.

Este stack es **independiente de BienestarPro** (no forma parte de su runtime; ver [`../README.md`](../README.md)).

## Dónde está la verdad

| Qué | Dónde |
|---|---|
| Archivos que Docker usa en vivo | `~/open-notebook/` (`docker-compose.yml`, `docker-compose.override.yml`, `.env`) |
| Copia sin secretos (este directorio) | `infra/open-notebook/` |
| Script de respaldo | [`../scripts/open-notebook-backup.sh`](../scripts/open-notebook-backup.sh) |
| Datos y respaldos (no versionar) | `~/open-notebook/notebook_data/`, `~/open-notebook/surreal_data/`, `~/backups/open-notebook/` |

Al recrear contenedores: `cd ~/open-notebook && docker compose up -d` (ver el ciclo de recreación en la documentación operativa, porque la primera vez requiere liberar el nombre del contenedor antiguo).

## Cómo se gestiona el `.env`

- `~/open-notebook/.env` (permisos `600`) contiene los secretos reales: `OPEN_NOTEBOOK_ENCRYPTION_KEY`, credenciales de SurrealDB y `APP_PASSWORD`.
- Este directorio solo tiene `.env.example` con valores de ejemplo.
- El `.gitignore` del proyecto ignora `.env` y `.env.*` y **permite** `.env.example`.
- **Nunca** copies el `.env` real al repositorio.

## Topología (verificada con `docker inspect`, 2026-10-09; actualizada tras el upgrade a 1.15.0)

- Imagen de la app: `lfnovo/open_notebook:1.15.0` (oficial, **pineada** desde 2026-10-09; ver [ADR-0015](../../docs/adr/ADR-0015-upgrade-open-notebook-1-15.md)). La local parcheada `open_notebook:kimi-patched` quedó deprecada y solo se conserva su respaldo para rollback.
- Red de la app: `network_mode: host` → API en `127.0.0.1:5055` y UI en `127.0.0.1:8502` (solo loopback desde 2026-10-30), sin `ports` (con red host Docker los descarta).
- SurrealDB: `surrealdb/surrealdb:v2`, solo en `127.0.0.1:8000`, y **con `user: "0:0"`** (obligatorio: los datos son de `root` en el host y la imagen usa por defecto el usuario `65532`).
- Datos: bind mounts `./notebook_data` (app) y `./surreal_data` (base).
- Endpoint de salud de la API: `/health` (no `/api/health`).

## Ajustes que NO están en el compose

`auto_delete_files` y `default_embedding_option` son *settings* en caliente, no variables de entorno:

```bash
# Leer
curl -s http://localhost:5055/api/settings

# Cambiar (es PUT; y para embeber siempre el valor es "always", no "yes")
curl -s -X PUT http://localhost:5055/api/settings \
  -H 'Content-Type: application/json' \
  -d '{"auto_delete_files":"no","default_embedding_option":"always"}'
```

Estado vigente (2026-10-09): `auto_delete_files=no`, `default_embedding_option=always`.

## Modelos (desde 2026-10-21, ADR-0017)

Sin modelos locales por defecto: chat, herramientas y contexto largo en `nvidia/nemotron-3-ultra-550b-a55b`; transformaciones en `openai/gpt-oss-20b`; embeddings en `nvidia/nemotron-3-embed-1b` (2048 dimensiones). OpenCode Go queda registrado y requiere la pasarela opcional (su cuota mensual estaba agotada); Kiro no se integra. Cambiar el modelo de embeddings obliga a reconstruir los vectores (`open-notebook-providers.py --rebuild-embeddings`) y el estado `completed` del *rebuild* solo indica que se encolaron los trabajos.

## Respaldos

- Copia de seguridad **automática diaria a las 02:30** (cron), con verificación del archivo.
- Respalda `notebook_data` + `surreal_data`, y **una sola vez la imagen Docker legacy parcheada** (irrecuperable sin ese archivo; es la vía de rollback). La imagen en uso es oficial y se re-descarga con `docker pull`.
- No borra nada: solo avisa qué respaldos superan los 30 días.
- Detalle y restauración: `docs/02-arquitectura/open-notebook-motor-investigacion.md`.

## Archivos de este directorio

| Archivo | Contenido |
|---|---|
| `docker-compose.yml` | Despliegue completo y fiel (idéntico al de `~/open-notebook/`). |
| `docker-compose.override.yml` | Enlaza la API y la interfaz solo a `127.0.0.1` (`API_HOST` y `FRONTEND_BIND_HOST`, desde 2026-10-30); el resto son variantes comentadas y sin efecto. |
| `docker-compose.gateway.yml` | **Opcional** (ADR-0017 D3): servicio `llm-gateway`, pasarela local hacia OpenCode Go y embeddings de NVIDIA con `input_type`. No forma parte del despliegue por defecto. |
| `gateway/llm_gateway.py` | Pasarela (solo loopback, sin claves): OpenCode Go (`x-opencode-session` + User-Agent propio) y embeddings NVIDIA (`input_type`); conecta primero por IPv4. |
| `mcp/open_notebook_mcp_wrapper.py` | Envoltorio del MCP `open-notebook-mcp` (timeout configurable, error claro, `ask_*` con modelos opcionales). |
| `.env.example` | Plantilla de secretos. |
| `README.md` | Este documento. |

Scripts relacionados (en `infra/scripts/`): `open-notebook-backup.sh`, `open-notebook-reembed.sh` y **`open-notebook-providers.py`** (configura NVIDIA / OpenCode Go y los valores por defecto sin modelos locales; `--dry-run`, `--apply`, `--with-opencode-go`, `--rebuild-embeddings`).

> Nota: `~/open-notebook/` no es un repositorio git, así que la copia de este directorio **no se sincroniza automáticamente** con los archivos de `~/open-notebook/`. Si cambias uno, actualiza el otro (verifica con `diff`).