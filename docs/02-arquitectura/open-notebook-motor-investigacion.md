# Motor de investigación RAG — Open Notebook (operación y mantenimiento)

**Propósito:** documentar cómo está desplegado el motor de investigación del proyecto (el que permite consultar el corpus con citas verificables) y cómo mantenerlo. Complementa la [evidencia del paso 0.5](../00-discovery/11-verificacion-paso-05-open-notebook.md) y el [ADR-0014](../adr/ADR-0014-motor-investigacion-rag-open-notebook.md).

**Verificado:** 2026-10-09 contra el estado real de los contenedores (`docker inspect`), no contra documentación previa. Incluye el ciclo de recreación completa del despliegue. **Actualizado tras el upgrade a v1.15.0** (ver [ADR-0015](../adr/ADR-0015-upgrade-open-notebook-1-15.md)) **y tras el paso a proveedores en la nube del 2026-10-21** (ver [ADR-0017](../adr/ADR-0017-open-notebook-proveedores-en-la-nube.md)).

---

## 1. Por qué existe

El proyecto necesita consultar libros, normativa SENA y notas propias **con citas verificables** para sustentar el protocolo de investigación SENNOVA y los documentos ADSO. Ese motor **no es el RAG del producto** (que usa Ollama + pgvector, ver ADR-0009): es la herramienta de investigación y evidencia.

## 2. Topología verificada

| Elemento | Valor real | Por qué importa |
|---|---|---|
| Imagen de la app | `lfnovo/open_notebook:1.15.0` | **Oficial, pineada** desde 2026-10-09 ([ADR-0015](../adr/ADR-0015-upgrade-open-notebook-1-15.md)). La local parcheada `open_notebook:kimi-patched` (v1.10.0) quedó deprecada; su respaldo se conserva solo como rollback. |
| Red de la app | `network_mode: host` | Por eso no hay `ports`: con red host Docker los descarta. |
| API / UI | `localhost:5055` / `localhost:8502` | Endpoint de salud: **`/health`** (`/api/health` da 404). |
| Base de datos | `surrealdb/surrealdb:v2`, `127.0.0.1:8000` | Solo loopback; nunca expuesta a la red local. |
| Usuario de la BD | **`root`** (`user: "0:0"`) | Obligatorio: ver la nota siguiente. |
| Datos de la app | `~/open-notebook/notebook_data` → `/app/data` | Ajustes, notas, imágenes y `uploads/`. |
| Datos de la BD | `~/open-notebook/surreal_data` → `/mydata` | Dato real: `rocksdb:/mydata/mydatabase.db`. |
| Procesos | `supervisord`: api (uvicorn 5055), worker (comandos), frontend (node 8502) | Definidos en la imagen, no en el compose. |

> **SurrealDB debe correr como `root`.** `surreal_data` es de `root` en el host y la imagen usa por defecto el usuario `65532`, que no puede escribir. Sin `user: "0:0"` el servicio entra en bucle de reinicio con:
> `IO error: While renaming a /mydata/mydatabase.db/LOG.old.*: Permission denied`.
> Este detalle no era visible en los contenedores originales (el de la base se había creado con `docker run` y sin etiquetas de compose) y se descubrió al recrear el despliegue. Alternativa a futuro: cambiar el propietario del directorio al UID correcto y quitar la línea.

Los `docker-compose.yml` originales **no existían** en el directorio de despliegue (los contenedores corrían igual, con rutas referenciadas inexistentes). Se reconstruyeron a partir del estado real y se validaron con `docker compose config`.

- Archivos en vivo (con secretos): `~/open-notebook/`
- Copia sin secretos, versionada: [`infra/open-notebook/`](../../infra/open-notebook/)
- Secretos: `~/open-notebook/.env` (permisos `600`, en `.gitignore`); la plantilla `.env.example` sí se versiona.
- Contenedor antiguo de la base, conservado y detenido: `open-notebook-surrealdb-legacy` (se renombró para liberar el nombre y el puerto; no hace falta, sus datos están en el bind mount).

## 3. Configuración de modelos (verificada por API, 2026-10-21)

Desde el 2026-10-21 **no hay modelos locales en los valores por defecto** ([ADR-0017](../adr/ADR-0017-open-notebook-proveedores-en-la-nube.md), que sustituye D2 y D3 del ADR-0014):

| Rol | Modelo | Proveedor / credencial |
|---|---|---|
| Chat, herramientas y contexto largo | `nvidia/nemotron-3-ultra-550b-a55b` (~100.000 tokens probados; llamadas a herramientas) | NVIDIA NIM (`openai_compatible`, `https://integrate.api.nvidia.com/v1`) |
| Transformaciones | `openai/gpt-oss-20b` | NVIDIA NIM |
| Embeddings | `nvidia/nemotron-3-embed-1b` (2048 dimensiones) | NVIDIA NIM |
| Alternativa registrada | `z-ai/glm-5.3` | NVIDIA NIM |
| OpenCode Go | modelos vigentes de https://opencode.ai/docs/go/ | Credencial `OpenCode Go`; **requiere la pasarela** (§8) y hoy solo responden los modelos gratuitos (cuota mensual agotada) |
| Registrados, no predeterminados | `gemini-3.5-flash-lite` (Google AI), Ollama (`qwen3-embedding:0.6b`) | Se pueden reasignar con `PUT /api/models/defaults` |

**Calidad de recuperación:** el modelo de embeddings actual (sin `input_type`) acertó 3 de 6 consultas de prueba frente a 6 de 6 de `nemotron-3.5-embed-1b` con `input_type` (ADR-0017); Open Notebook no puede enviar ese parámetro sin una pasarela. Una respuesta con citas puede omitir el pasaje correcto: **verifique la cita contra la fuente** antes de usarla en un documento.

Los **embeddings salen ahora de la máquina** (texto del corpus hacia NVIDIA); es una consecuencia aceptada por el responsable y documentada en el ADR-0017. Kiro **no** está integrado: su clave solo tiene uso oficial con `kiro-cli` (ADR-0017 D4).

Configuración reproducible: `python3 infra/scripts/open-notebook-providers.py --dry-run | --apply [--with-opencode-go] | --rebuild-embeddings`. Las claves se leen del almacén de opencode (`~/.local/share/opencode/auth.json`) o de `NVIDIA_API_KEY` / `OPENCODE_GO_API_KEY`; nunca se imprimen ni se versionan.

> **Cambiar el modelo de embeddings obliga a reconstruir los vectores** (los de modelos distintos no son comparables): `--rebuild-embeddings`. El estado `completed` del *rebuild* solo indica que los trabajos se **encolaron**; la cola `embed_source` (concurrencia 2) tarda decenas de minutos y mientras tanto la búsqueda vectorial devuelve resultados parciales (mezcla de 1024 y 2048 dimensiones). Seguimiento: `SELECT status, name FROM command` y `SELECT array::len(embedding) AS dim, count() FROM source_embedding GROUP BY dim` (SurrealDB, `POST http://localhost:8000/sql`).

> Detalle técnico: el campo de relevancia de la búsqueda vectorial se llama **`similarity`**, no `score`.

## 4. Ajustes que no están en el compose

`auto_delete_files` y `default_embedding_option` son *settings* guardados en la base, modificables **en caliente sin reiniciar**:

```bash
curl -s http://localhost:5055/api/settings        # GET: leer

curl -s -X PUT http://localhost:5055/api/settings \
  -H 'Content-Type: application/json' \
  -d '{"auto_delete_files":"no","default_embedding_option":"always"}'
```

> Detalles que cuestan tiempo si se ignoran: el método es **`PUT`** (un `PATCH` devuelve `405`) y el valor para embeber siempre es **`always`** (los literales válidos son `ask|always|never`; un valor inválido devuelve `422` y no cambia nada).

Estado vigente: `auto_delete_files=no`, `default_embedding_option=always`.

**Por qué `auto_delete_files=no`:** permite reprocesar o re-embeber un documento sin volver a subirlo (el corpus sigue creciendo y habrá que re-embeber cuando cambie el modelo de embeddings). El costo es que los archivos de fuentes borradas quedan huérfanos en `uploads/`; al 2026-10-09 eran 41 archivos (~72 MB), incluidos documentos del 29 de junio.

**Por qué `default_embedding_option=always`:** la estrategia de carga es por lotes pequeños; con `ask` hay que confirmar un diálogo por cada archivo.

## 5. Operación

```bash
cd ~/open-notebook

docker compose config            # validar sin tocar nada
docker compose up -d             # (re)crear contenedores
docker compose ps                # estado y salud
docker compose logs -f open_notebook
docker compose restart open_notebook   # reinicia SIN recrear
docker compose down              # detiene; no borra datos (son bind mounts)
```

> **No recrear contenedores mientras se estén subiendo fuentes:** interrumpe el lote en curso. Con subidas activas, usar `restart`.

### Ciclo de recreación verificado (2026-10-09)

`docker compose up -d` puede fallar la primera vez por el nombre del contenedor de la base, que estaba creado a mano (`docker run`) y por tanto **sin etiquetas de compose**: Docker no lo reconoce como parte del proyecto y reporta `Conflict ... already in use`. Pasos que funcionaron:

```bash
docker stop open-notebook-surrealdb-1      # libera el puerto 8000
docker rename open-notebook-surrealdb-1 open-notebook-surrealdb-legacy
docker compose up -d                       # ahora sí crea ambos servicios
```

Después, la primera ejecución falla con SurrealDB en bucle por el usuario (ver sección 2). Corregido con `user: "0:0"`, el servicio quedó `healthy` en ambos contenedores.

### Actualización de versión (probado el 2026-10-09: 1.10.0 -> 1.15.0)

Ciclo probado: cambiar el pin en `docker-compose.yml` -> `docker pull` -> respaldo -> `docker compose up -d` (recrea solo la app; la base migra sola, versión 15 -> 25) -> verificar `/health`, `GET /api/settings` y worker en RUNNING. El parche kimi quedó deprecado: upstream cubre Kimi con el provider `anthropic_compatible` desde v1.14. Detalle y evidencia: [ADR-0015](../adr/ADR-0015-upgrade-open-notebook-1-15.md) y `MAINTENIMIENTO.md`.

### Respaldo automático

Script: [`infra/scripts/open-notebook-backup.sh`](../../infra/scripts/open-notebook-backup.sh) · Registros: `~/backups/open-notebook/` y `cron.log`.

- **Programado:** todos los días a las **02:30** por cron.
- **Qué respalda:** `notebook_data` + `surreal_data`, comprimidos y **verificados** (si el archivo no se puede leer, el script lo reporta como fallido).
- **Consistencia:** detiene los contenedores mientras comprime; los repone siempre, incluso si la compresión falla.
- **También guarda la imagen Docker legacy parcheada** (una sola vez, 581 MB), porque su código fuente (`apply_kimi_patch.py`) **no existe en disco**: es la vía de rollback tras el upgrade y sería irrecuperable sin ese archivo. La imagen en uso (oficial, pineada) es reproducible con `docker pull`.
- **No borra nada.** Cuando un respaldo supera los 30 días, el script solo *avisa* qué se puede limpiar; borrar es decisión del usuario.

Restauración manual:

```bash
cd ~/open-notebook
docker compose down
tar xzf ~/backups/open-notebook/open-notebook-AAAA-MM-DD_HHMM.tar.gz -C ~/open-notebook
docker compose up -d

# Restaurar la imagen legacy (rollback a v1.10.0; después hay que volver a
# fijar el pin viejo en docker-compose.yml antes de `docker compose up -d`)
gunzip -c ~/backups/open-notebook/image-open_notebook-kimi-patched.tar.gz | docker load
```

## 6. Diagnóstico de incidentes

| Síntoma | Causa probable | Acción |
|---|---|---|
| Una fuente nueva no procesa; logs repiten `NotFoundError` | Comandos huérfanos de fuentes borradas | Ver nota "comandos huérfanos" más abajo. |
| `NotFoundError` **persiste** aunque no haya huérfanos en la base | El worker conserva la cola en memoria | `docker compose restart open_notebook`. |
| SurrealDB reinicia en bucle con `Permission denied` | El compose no fija el usuario y la imagen usa 65532 sobre datos de `root` | Fijar `user: "0:0"` en el servicio `surrealdb`. |
| `Conflict: container name already in use` al recrear | Contenedor previo creado sin etiquetas de compose | `docker stop` + `docker rename` (ver sección 5). |
| El chat/`ask` falla con 500 `Authentication failed` | Credencial del proveedor rechazada (hoy NVIDIA NIM) | Renovar la clave (`open-notebook-providers.py --apply`) o en Ajustes → Credenciales. Ojo: **desde el ADR-0017 la búsqueda vectorial también depende de NVIDIA** (embeddings en la nube). |
| Embeddings fallan al cargar una fuente | Credencial o modelo de embeddings inválido (hoy NVIDIA `nvidia/nemotron-3-embed-1b`); si la causa es una credencial de Ollama corrupta, ver ADR-0014 | Probar `POST /api/models/{id}/test`; recrear la credencial con el script de proveedores. |
| `PUT /api/settings` no cambia nada | Valor fuera de los literales válidos (`422`) | Usar `ask\|always\|never` y `yes\|no`. |
| OpenCode Go responde `400 MissingSessionID` (`Request is missing x-opencode-session`) | Falta la cabecera de sesión y el User-Agent propio; además cambió la URL base | Usar la pasarela (§8). Con la cabecera correcta, `429 Go usage limit exceeded` significa cuota mensual agotada (solo modelos gratuitos). |
| `ask_simple`/`ask_question` del MCP fallan con `API request failed:` (vacío) | Timeout de 30 s del paquete original | Usar el envoltorio del MCP (§8). |
| La búsqueda vectorial devuelve pocos resultados tras cambiar de modelo de embeddings | La cola `embed_source` aún no terminó (el *rebuild* solo encola) | Esperar y medir el avance en `command` y `source_embedding`. |
| Scripts Python hacia un proveedor externo "se cuelgan" | Host con IPv6 roto: Python prueba primero las direcciones AAAA | Conectar primero por IPv4 (la pasarela ya lo hace) o forzar IPv4. |

### Comandos huérfanos: cómo detectarlos bien

Al borrar una fuente, sus comandos quedan en la base apuntando a una fuente inexistente y el worker reintenta en bucle. El campo con la referencia **no es una columna de primer nivel**: está dentro de `args.source_id` (y `args.note_id` para notas). Consultar solo un `source_id` de nivel superior da **falsos negativos** (se concluye que no hay huérfanos cuando sí los hay).

```sql
-- Detección correcta (desde POST http://localhost:8000/sql)
SELECT id, name, status, args FROM command;
-- un comando es huérfano si args.source_id no está en SELECT id FROM source
-- (o args.note_id no está en SELECT id FROM note)

-- Borrado (por id de registro; DELETE table WHERE ... no surte efecto aquí)
DELETE command:xxxxx; DELETE command:yyyyy;
```

Después de borrar, **reinicia el worker**: si no, sigue reintentando los comandos que ya tenía en memoria.

## 7. Límites conocidos

- La clave `OPEN_NOTEBOOK_ENCRYPTION_KEY` está en `~/open-notebook/.env`: si se pierde, las credenciales guardadas quedan inservibles.
- Los respaldos están en el **mismo disco** que los datos: protegen de errores y borrados accidentales, no de una falla del disco. Copiar además a un disco externo o nube cuando el corpus crezca.
- Ya **no** se depende de una imagen local irreproducible: la app corre sobre la imagen oficial pineada (`docker pull` la recupera). La imagen legacy parcheada sigue respaldada como vía de rollback.
- La capa gratuita de NVIDIA tiene límites de tasa y no todos los modelos de `/v1/models` están disponibles para la cuenta (varios dan 404): si el chat o los embeddings fallan por demanda, es del proveedor y se resuelve reintentando o cambiando a un modelo registrado alternativo (`openai/gpt-oss-20b`, `z-ai/glm-5.3`), no del despliegue.
- `~/open-notebook/` no es un repositorio git: la copia en el repo (`infra/open-notebook/`) **no se sincroniza sola**; si cambias uno, actualiza el otro y verifica con `diff`.

## 8. MCP y pasarela (opencode)

**MCP `open-notebook` (opencode).** El servidor original `open-notebook-mcp 0.3.0` tenía tres defectos (timeout fijo de 30 s, error vacío en timeouts, modelos obligatorios en `ask_*`). Se corrigen **sin tocar el paquete** con un envoltorio versionado:

- Código: [`infra/open-notebook/mcp/open_notebook_mcp_wrapper.py`](../../infra/open-notebook/mcp/open_notebook_mcp_wrapper.py) (copia viva en `~/open-notebook/`).
- Config (`~/.config/opencode/opencode.jsonc`, bloque `mcp.open-notebook`): `command` = Python del venv de pipx + el envoltorio; `OPEN_NOTEBOOK_TIMEOUT=300`. Surte efecto al reiniciar opencode. Rollback: `"command": ["open-notebook-mcp"]`.
- Mantener el pin `mcp<2` del venv (CAPABILITIES.md, 2026-10-08).

**Pasarela local (opcional).** [`infra/open-notebook/gateway/llm_gateway.py`](../../infra/open-notebook/gateway/llm_gateway.py) + [`docker-compose.gateway.yml`](../../infra/open-notebook/docker-compose.gateway.yml): proceso solo-loopback (`127.0.0.1:5098`) que no guarda claves y conecta primero por IPv4. Ruta `/v1`: OpenCode Go (añade `x-opencode-session` y un `User-Agent` propio). Ruta `/nvidia/v1`: embeddings de NVIDIA con `input_type` automático (consulta = un texto corto; pasaje = el resto), que habilita `nvidia/nemotron-3.5-embed-1b` (6/6 consultas acertadas frente a 3/6 del modelo actual). **No está activada**; ver el encabezado del compose para activarla y desactivarla, y `open-notebook-providers.py --embeddings-via-gateway` para migrar (después hay que reconstruir los vectores).
