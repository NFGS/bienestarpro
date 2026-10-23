# ADR-0017: Open Notebook sin modelos locales — proveedores en la nube (NVIDIA NIM, OpenCode Go), Kiro fuera de alcance y reparación del MCP

- **Estado:** Aceptada (actualizada 2026-10-23: la pasarela está **activada para OpenCode Go**; la ruta de embeddings con `input_type` sigue opcional y sin activar; ver D3)
- **Fecha:** 2026-10-21
- **Decisores:** Nelson Fabián Gallego Sánchez (semillerista / operación técnica del motor de investigación)
- **Ámbito:** Herramienta interna de investigación (motor RAG Open Notebook). **No** afecta al producto BienestarPro ni a su RAG futuro (ADR-0009).
- **Relacionados:** [ADR-0014](./ADR-0014-motor-investigacion-rag-open-notebook.md) (sustituye su D2 y D3), [ADR-0015](./ADR-0015-upgrade-open-notebook-1-15.md), [`docs/02-arquitectura/open-notebook-motor-investigacion.md`](../02-arquitectura/open-notebook-motor-investigacion.md)

## Contexto y problema

Decisión del responsable (2026-10-21): **por el momento no se usan modelos locales en Open Notebook**; los valores por defecto deben apoyarse en la suscripción de OpenCode Go, la API key de Kiro y los modelos de NVIDIA. El diagnóstico previo (probado con llamadas reales, no por documentación) encontró:

| Hallazgo | Evidencia | Impacto |
|---|---|---|
| Embeddings en **Ollama local** (`qwen3-embedding:0.6b`, 1024 dims) como predeterminado | `GET /api/models/defaults` | Contradice la decisión del responsable |
| Chat predeterminado en Google AI (`gemini-3.5-flash-lite`) | idem | Funcionaba, pero no era ninguno de los tres proveedores pedidos |
| **OpenCode Go roto**: todas las llamadas devolvían `Request is missing x-opencode-session` | `POST /api/models/{id}/test` | Motivo por el que el ADR-0014 lo descartó |
| OpenCode Go cambió: nueva URL (`https://opencode.ai/inference/go/openai/v1`), exige `x-opencode-session` estable por conversación y un `User-Agent` propio; los IDs registrados (`kimi-k2.6`, `glm-5.1`…) quedaron desactualizados | [Documentación oficial](https://opencode.ai/docs/go/) | Hace falta una pasarela: Esperanto solo admite `base_url` + `api_key` por credencial |
| **Cuota mensual de OpenCode Go agotada** en todos los modelos de pago (`Go usage limit exceeded`, `limitName: monthly`); solo responden los gratuitos temporales (`minimax-m3.1-flash-free`, `longcat-2.5-preview-free`, `beam-free`) | Sondeo modelo por modelo, 2026-10-21 | Los modelos de pago no son utilizables hasta el reinicio mensual |
| Sin credencial de **NVIDIA** ni de **Kiro** en Open Notebook | `GET /api/credentials` | Hay que crearlas |
| **NVIDIA**: `/v1/models` lista 83 modelos, pero varios devuelven 404 (`Function … Not found for account`); los embeddings `*-embedqa-*` exigen `input_type` | Sondeo directo | Solo se registran modelos probados |
| **Kiro**: la clave `ksk_` solo tiene uso oficial con `kiro-cli chat --no-interactive`; no existe endpoint compatible con OpenAI/Anthropic. El plugin de opencode la traduce al protocolo propietario de CodeWhisperer y **su propio README advierte** que usar la suscripción fuera del cliente oficial puede violar los Términos de Servicio y causar suspensión | [Doc. headless](https://kiro.dev/docs/cli/headless/), README del plugin | No hay forma limpia de usar Kiro en Open Notebook |
| **MCP `open-notebook-mcp` 0.3.0** con tres defectos: timeout fijo de 30 s (`ask_*` fallaba siempre), error vacío en timeouts (`API request failed: `) y tres IDs de modelo obligatorios en `ask_*` | Prueba por stdio contra `:5055` | El MCP no podía responder preguntas con citas |
| El host tiene **IPv6 roto** (las direcciones AAAA expiran a los 6 s): `curl` lo esquiva, los clientes Python que prueban IPv6 primero parecen colgados | `socket.connect` a `opencode.ai` | Toda pasarela en Python debe conectar primero por IPv4 |

## Opciones consideradas

| Opción | Evaluación | Decisión |
|---|---|---|
| **NVIDIA NIM como proveedor principal + OpenCode Go por pasarela opcional + Kiro fuera + envoltorio para el MCP** | Cumple "sin modelos locales"; todo lo usado está verificado con llamadas reales; no arriesga cuentas | **Elegida** |
| Mantener Gemini + Ollama (statu quo) | Funcional, pero contradice la decisión del responsable | Descartada |
| Puente no oficial a Kiro (reutilizar el plugin de opencode como servidor) | ~3.600 líneas sobre Bun y un protocolo no documentado; riesgo explícito de suspensión de la cuenta | Descartada |
| Mantener solo los embeddings locales y mover el chat a la nube | Deja un modelo local en los valores por defecto | Descartada |
| Parchear el venv de pipx del MCP | Ya ocurrió con la imagen Kimi (ADR-0015): el parche se pierde y no es reproducible | Descartada a favor de un envoltorio versionado |

## Decisión

- **D1 — NVIDIA NIM (`openai_compatible`, `https://integrate.api.nvidia.com/v1`) como proveedor predeterminado.** Chat, herramientas y contexto largo: `nvidia/nemotron-3-ultra-550b-a55b` (probado con ~100.000 tokens de contexto, llamadas a herramientas y respuesta con citas en ~5 s). Transformaciones: `openai/gpt-oss-20b`. Embeddings: `nvidia/nemotron-3-embed-1b` (2048 dimensiones; el único aceptado con una petición OpenAI estándar). **Elección provisional:** su calidad de recuperación es inferior a la de los modelos que exigen `input_type` (ver Consecuencias). Modelos registrados adicionales: `z-ai/glm-5.3`. Se descartó `nemotron-3.5-lightning` (razona de más y trunca).
- **D2 — Sustituye ADR-0014 D2 y D3.** Los embeddings dejan de ser locales: tras el cambio se reconstruyeron los vectores existentes (137 elementos, 0 fallos de envío). **Consecuencia de privacidad aceptada por el responsable:** los fragmentos de texto del corpus (incluidas obras con licencia) viajan a NVIDIA para generar embeddings y las consultas de chat envían contexto a NVIDIA. Ollama y Gemini quedan registrados, pero no como valores por defecto.
- **D3 — Pasarela local opcional** (`infra/open-notebook/gateway/llm_gateway.py`): solo loopback, no almacena claves (reenvía `Authorization`), conecta primero por IPv4 y sirve dos rutas. **(a) OpenCode Go** (`/v1`): añade `x-opencode-session` (hash estable del modelo y del primer mensaje del usuario) y un `User-Agent` propio. **(b) Embeddings de NVIDIA** (`/nvidia/v1`): añade `input_type` (`query` para un solo texto corto, `passage` para lotes y textos largos) y `truncate=END`, lo que permite usar `nvidia/nemotron-3.5-embed-1b` (2048 dimensiones; vectores idénticos a la llamada directa con el `input_type` correcto, comprobado con coseno 1,0). Se activa con el servicio `llm-gateway` (`infra/open-notebook/docker-compose.gateway.yml`) y `open-notebook-providers.py --apply --with-opencode-go` y/o `--embeddings-via-gateway` (el script se niega a aplicar si la pasarela no responde). Ojo: `nemotron-3-embed-1b` y `nemotron-3.5-embed-1b` son ambos de 2048 dimensiones, así que al cambiar de uno a otro **no habrá error de dimensión**: la búsqueda devolverá resultados incorrectos hasta que termine la reconstrucción de los vectores. **Activada el 2026-10-23 con autorización del responsable, solo la ruta de OpenCode Go** (la de embeddings sigue sin activar): contenedor `open-notebook-llm-gateway-1` saludable en `127.0.0.1:5098`, credencial `OpenCode Go` re-apuntada a `http://127.0.0.1:5098/v1` y 12 modelos nuevos registrados (16 en total). Aviso: OpenCode Go está pensado para OpenCode y agentes de programación; el tráfico de investigación de Open Notebook es de otro tipo y su uso es responsabilidad del titular de la cuenta.
- **D4 — Kiro no se integra a Open Notebook.** Si se necesitara, la única vía oficial es `kiro-cli chat --no-interactive` (agente, no API de modelo). Queda disponible solo en opencode, donde ya funciona por decisión del responsable. **Situación documentada (2026-10-23):** en `~/.local/share/opencode/auth.json` existen entradas `kiro` y `kiro-api`, pero su alcance es opencode; reutilizarlas en Open Notebook exigiría el puente no oficial (descartado por riesgo de ToS: el README del plugin `opencode-kiro-auth` advierte que usar la suscripción fuera del cliente oficial puede violar los Términos de Servicio y causar la suspensión de la cuenta). No hay `kiro-cli` instalado ni `KIRO_API_KEY` en `~/.config/secrets.env`; si algún día se necesita, la vía es instalar `kiro-cli` y usar el modo headless oficial, nunca el puente.
- **D5 — MCP con envoltorio versionado** (`infra/open-notebook/mcp/open_notebook_mcp_wrapper.py`), que corre con el Python del venv de pipx sin modificarlo: timeout configurable (`OPEN_NOTEBOOK_TIMEOUT`, 300 s), error de timeout descriptivo y modelos opcionales en `ask_question`/`ask_simple` (se toman de los valores por defecto de la instancia).
- **D6 — Configuración reproducible** con `infra/scripts/open-notebook-providers.py` (idempotente, con `--dry-run`). Las claves se leen del almacén de opencode o de variables de entorno, nunca se imprimen ni se versionan.

## Consecuencias

**Positivas**

- Cumple la decisión de no usar modelos locales sin perder la capacidad de responder con citas (verificada de punta a punta por el MCP).
- Un único proveedor principal funcional hoy (NVIDIA) y un camino documentado para OpenCode Go cuando se reinicie la cuota.
- El MCP deja de fallar en `ask_*`; el error de timeout ahora es accionable.

**Negativas y riesgos**

- **El corpus sale de la máquina** (ADR-0014 D2 se invierte): obras con licencia se envían a NVIDIA para embeddings. Revisar los términos de la API Catalog y decidir si ciertos libros no deben embeberse.
- La capa gratuita de NVIDIA tiene límites de tasa y no garantiza disponibilidad; algunos modelos listados dan 404 para esta cuenta. Mitigación: `gpt-oss-20b` y `glm-5.3` registrados como alternativas.
- **Calidad de recuperación medida (2026-10-21).** En una prueba de 6 consultas en español sobre 10 pasajes reales del corpus (Ley 1581, Guía de PI SENNOVA, PETIC, Hurtado, Rivas, Jiménez, Genero Bocco), `nemotron-3-embed-1b` sin `input_type` ubicó el pasaje correcto en primer lugar solo 3 de 6 veces (rangos 3, 3, 2, 1, 1, 1), mientras `nemotron-3.5-embed-1b` y `-8b` **con** `input_type` (`query` para consultas, `passage` para fragmentos) acertaron 6 de 6. Esperanto reenvía parámetros extra al API, pero Open Notebook solo construye la configuración desde la credencial (clave y URL): para usar `input_type` hace falta una pasarela de embeddings (consulta = un texto corto; pasaje = el resto), con la misma autorización que la de OpenCode Go. Efecto observado: una pregunta sobre la Ley 1581 devolvió una respuesta con citas que mezclaba artículos (art. 7 descrito como "datos sensibles"), porque la recuperación no trajo el pasaje correcto. La alternativa que cumple "sin modelos locales" y mejora la recuperación es esa pasarela, **ya implementada y probada** (D3b), pendiente de activación y de reconstruir los vectores; volver a Ollama queda como reversión.
- **Cobertura del corpus.** 41 de las 74 fuentes del cuaderno BienestarPro **nunca tuvieron embeddings** (backlog ya documentado en MAINTENIMIENTO.md; incluye Hurtado, Jiménez Becerra, Quezada, Genero Bocco y Rivas, los libros que cita la ponencia) y el *rebuild* en modo `existing` no las toca. El cambio de modelo es global: también se re-embebieron las 38 fuentes del cuaderno AgroConnect.
- **Vectores huérfanos.** Unos 11.500 fragmentos de 1024 dimensiones de 9 fuentes ya borradas siguen en `source_embedding` (Open Notebook no los elimina al borrar la fuente). Duplican el costo de la búsqueda (≈21 s por consulta). Limpieza propuesta, **no ejecutada**: `DELETE source_embedding WHERE source = source:<id>` por cada fuente que ya no exista en la tabla `source`.
- Conflictos de escritura: con concurrencia 2, 5 fuentes existentes fallaron al reemplazar sus vectores (`failed to commit transaction due to a read or write conflict`); se relanzaron de una en una.
- La reconstrucción de embeddings es asíncrona: el estado `completed` del *rebuild* solo significa que los trabajos fueron encolados; la cola (`embed_source`) tarda decenas de minutos con concurrencia 2 y mientras tanto la búsqueda vectorial mezcla vectores de 1024 y 2048 dimensiones y devuelve resultados incompletos.
- OpenCode Go: cuota mensual agotada en los modelos de pago (`glm-5.3-flash` devuelve `GoUsageLimitError`, `limitName: monthly`); `minimax-m3.1-flash-free` quedó **deprecado** (2026-10-23) y `longcat-2.5-preview-free` devolvió `Endpoint is unavailable`; el único gratuito verificado funcionando por la pasarela es **`beam-free`** (respuesta completa de punta a punta). La pasarela depende de que OpenCode mantenga ese contrato de cabeceras.
- El envoltorio del MCP depende de la API interna de `open_notebook_mcp.server` (`make_request`, `mcp`, `CAPABILITIES`); si el paquete cambia, hay que revisarlo. Mantener el pin `mcp<2` (CAPABILITIES.md, 2026-10-08).

**Neutrales**

- El ADR-0009 (RAG del producto: Ollama + pgvector) no cambia: esta decisión rige solo la herramienta de investigación.

## Verificación

- `POST /api/models/{id}/test` en los tres modelos de NVIDIA: correcto (embeddings: 2048 dimensiones).
- `rebuild_embeddings`: 137/137 elementos encolados, 0 fallos de envío; la cola real tardó ≈ 25 min (medida en la tabla `command` y en `source_embedding`, dimensiones 1024 → 2048). Resultado: 66 fuentes 100 % en 2048 dimensiones; 5 fallaron por conflictos de escritura y se relanzaron una a una.
- Búsqueda vectorial y `ask_simple` por el MCP corregido: la pregunta sobre la Guía de PI SENNOVA devolvió la respuesta correcta con la fuente citada (91 s); la de la Ley 1581 mezcló artículos (ver la medición de calidad arriba).
- MCP por stdio con el comando configurado en `opencode.jsonc`: `tools/list` (33 herramientas), `list_notebooks`, error de timeout descriptivo con `OPEN_NOTEBOOK_TIMEOUT=1` y `ask_simple` sin IDs de modelo.
- `node scripts/validate-config.mjs` (config global de opencode): 26/26 comprobaciones.
- Pasarela probada en el host (proceso temporal, ya detenido): salud, `/v1/models`, chat (`minimax-m3.1-flash-free`), streaming SSE y el error real de cuota en un modelo de pago; ruta `/nvidia/v1/embeddings` con vectores idénticos a la llamada directa con el `input_type` correcto (coseno 1,0 en consulta y en pasajes), modelo simétrico y chat sin cambios.
- **Activación 2026-10-23:** `docker compose -f docker-compose.yml -f docker-compose.override.yml -f docker-compose.gateway.yml up -d llm-gateway` en `~/open-notebook` → contenedor `open-notebook-llm-gateway-1` `Up (healthy)`; `GET /health` → `{"status":"healthy","routes":["opencode-go","nvidia"]}`; `open-notebook-providers.py --apply --with-opencode-go` → credencial `OpenCode Go` (credential:tqdkuonrga01pyq5tebt) re-apuntada a `http://127.0.0.1:5098/v1`, 12 modelos creados / 4 existentes; chat real por la pasarela con `beam-free` → `finish: stop`, contenido correcto; `glm-5.3-flash` → `GoUsageLimitError` (cuota mensual); `minimax-m3.1-flash-free` → `ModelDeprecated`.
- **Timeout del cliente MCP (2026-10-23):** el `-32001 Request timed out` de `ask_simple` venía del cliente opencode (timeout MCP por defecto de 5 s), no del servidor; corregido con `"timeout": 300000` en el bloque `mcp.open-notebook` de `~/.config/opencode/opencode.jsonc` (efectivo tras reiniciar opencode); `node scripts/validate-config.mjs` 26/26.

**Reversión:** `PUT /api/models/defaults` con los IDs anteriores (`gemini-3.5-flash-lite` y `qwen3-embedding:0.6b`) y re-ejecutar `POST /api/embeddings/rebuild`; el MCP vuelve al servidor original con `"command": ["open-notebook-mcp"]`.

## Enlaces

- `infra/scripts/open-notebook-providers.py`, `infra/open-notebook/gateway/`, `infra/open-notebook/mcp/`
- [Evidencia de la revisión 2026-10-21](../00-discovery/11-verificacion-paso-05-open-notebook.md#11-revisión-2026-10-21--proveedores-en-la-nube-y-mcp)
