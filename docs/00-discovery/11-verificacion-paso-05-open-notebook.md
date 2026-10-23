# Verificación del Paso 0.5 — Open Notebook (RAG end-to-end)

**Fecha:** 2026-10-08
**Responsable:** operación técnica del proyecto (semillerista + agente)
**Estado:** CERRADO — criterio de aceptación cumplido

---

## 1. Objetivo del paso

Dejar Open Notebook operativo como motor de investigación: embeddings locales correctos, fuentes cargadas y capacidad de **responder preguntas con citas verificables (RAG)**.

## 2. Configuración final

| Componente | Valor |
|---|---|
| Embeddings | `qwen3-embedding:0.6b` (Ollama local, 1024 dimensiones) |
| Chat / transformación / tools / contexto grande | `gemini-3.5-flash-lite` (Google AI) |
| Notebooks | **BienestarPro** (fuentes [SEN] + guía) y AgroConnect (material de ficha) |
| Rebuild de embeddings | Completado: **44/44 ítems, 0 fallos** (43 fuentes + 1 nota) |

## 3. Incidencias resueltas durante la verificación

1. Credencial de Ollama corrupta (heredada) → recreada como "Ollama Local".
2. Modelo de embeddings inadecuado (`qwen2.5-coder:3b`) → reemplazado por `qwen3-embedding:0.6b`.
3. Eliminación masiva de fuentes desde la UI → comandos huérfanos → bucle de 1.962 crashes del worker → limpieza quirúrgica de la tabla de comandos + reinicio del servicio.
4. Gateway de modelos anterior (OpenCode Go) exige header `x-opencode-session` → rompía el chat/ask y parte del procesamiento → migrado a Google AI (Gemini), verificado funcional.
5. Bucle de re-embedding de una fuente (comando de proceso atascado) → comando raíz y duplicados eliminados.

## 4. Evidencia A — Búsqueda vectorial (funciona)

Consulta: `cómo formular objetivos de investigación` (tipo: vector)

| Resultado | Score |
|---|---|
| [PROY] Cómo investigar con este notebook — guía de uso | 0.6341 |
| [SEN] Documentos SENNOVA históricos (grupos, PI, política editorial) | 0.5416 |

## 5. Evidencia B — Pregunta con citas (RAG, aceptado)

**Pregunta:** "¿Cómo se formulan los objetivos de investigación en un proyecto? Responde en español y cita las fuentes."

**Respuesta (extracto):**

> "En los proyectos de investigación, la formulación de los objetivos es fundamental para delimitar el alcance, guiar el proceso metodológico y establecer qué se espera lograr al finalizar el trabajo `[note:6ksb8bpdgx8q9sasm37l, source:uca38vgqay92ws8euro9]`. Los objetivos surgen directamente de la identificación de la necesidad, el problema general y la situación analizada durante las primeras fases de diagnóstico del proyecto `[source:5iu7lvrzxyn1w4wbff1j]`.
>
> **1. Objetivo General:** … comienza siempre con un **verbo en infinitivo** … `[note:6ksb8bpdgx8q9sasm37l]`.
> **2. Objetivos Específicos:** … pasos lógicos, secuenciales, medibles y operativos … `[note:6ksb8bpdgx8q9sasm37l, source:5iu7lvrzxyn1w4wbff1j]`."

**Citas verificables:** la respuesta referencia la nota guía del notebook y fuentes reales cargadas (`source:uca38vgqay92ws8euro9`, `source:5iu7lvrzxyn1w4wbff1j`).

## 6. Conclusión

El criterio de aceptación del paso 0.5 queda cumplido: **búsqueda vectorial operativa + pregunta real respondida con citas**.

## 7. Pendientes derivados

- [x] Re-carga de libros: el usuario los está subiendo en lotes pequeños (el lote anterior se eliminó desde la UI porque el proceso se bloqueó).
- [x] Despliegue reconstruido y versionado sin secretos → ver [ADR-0014](../adr/ADR-0014-motor-investigacion-rag-open-notebook.md) y [`infra/open-notebook/`](../../infra/open-notebook/).
- [x] `auto_delete_files=no` aplicado (conserva archivos para reprocesar sin volver a subir).
- [x] Copia de seguridad periódica de `notebook_data` y `surreal_data`: programada a diario (02:30, cron) con verificación de archivo; ver `MAINTENIMIENTO.md` e [`infra/scripts/open-notebook-backup.sh`](../../infra/scripts/open-notebook-backup.sh).
- [x] Parche de la imagen documentado y **deprecado**: el despliegue migró a la imagen oficial pineada `lfnovo/open_notebook:1.15.0` (upstream cubre Kimi con `anthropic_compatible`). Ver [ADR-0015](../adr/ADR-0015-upgrade-open-notebook-1-15.md).

## 8. Ver también

- Operación y mantenimiento: [`docs/02-arquitectura/open-notebook-motor-investigacion.md`](../02-arquitectura/open-notebook-motor-investigacion.md)

## 9. Verificación del despliegue reconstruido (2026-10-09)

Se reconstruyeron los `docker-compose.yml` ausentes y se probó el ciclo completo de recreación, lo que reveló dos fallos que solo aparecen al recrear:

| Hallazgo | Causa | Resolución |
|---|---|---|
| `Conflict: container name already in use` | El contenedor de SurrealDB se había creado con `docker run` (sin etiquetas de compose), por lo que Docker no lo reconocía como parte del proyecto | `docker stop` + `docker rename` (el antiguo queda como `open-notebook-surrealdb-legacy`, detenido y conservado) |
| SurrealDB en bucle: `IO error ... Permission denied` al renombrar `LOG` de RocksDB | La imagen corre como usuario `65532` y `surreal_data` es de `root` en el host | `user: "0:0"` en el servicio `surrealdb` |

**Bucle del worker por comandos huérfanos:** la detección inicial dio 0 huérfanos porque se consultó un `source_id` de primer nivel; la referencia real está en `args.source_id`. Con la definición correcta se detectaron **132 huérfanos** de fuentes borradas, se eliminaron y, tras reiniciar el worker (que conservaba la cola en memoria), los `NotFoundError` quedaron en **0**.

**Evidencia de funcionamiento tras la recreación:**

| Comprobación | Resultado |
|---|---|
| Contenedores | `open_notebook` y `surrealdb` en estado `healthy` |
| API `/health` | HTTP 200 |
| Persistencia de settings | `auto_delete_files=no`, `default_embedding_option=always` |
| Persistencia de modelos | chat y embeddings intactos |
| Datos | 16 fuentes en el cuaderno BienestarPro |
| Búsqueda vectorial | similitud 0.637 / 0.600 / 0.578 (campo `similarity`, no `score`) |
| Ask con citas | **Bloqueado**: Google AI rechaza la credencial (`invalid authentication credentials`) |

**Pendiente:** renovar la clave de Google AI para recuperar el `ask` con citas. La recuperación por búsqueda vectorial no depende de esa clave (embeddings locales) y sigue operativa.

**Respaldos:** programados diario a las 02:30, verificados en ejecución real (81 MB, 73 entradas, servicio repuesto en ~9 s) e incluyendo la imagen Docker parcheada (581 MB).

## 10. Revisión de modelos y limpieza (2026-10-09, tarde)

**Renovación de la clave de Google AI verificada.** Al cambiar la clave, el conjunto de modelos quedó reemplazado y `default_chat_model` apuntaba a un modelo inexistente (`Model not found`). Se registraron de nuevo y probaron:

| Modelo | Proveedor | Credencial | Resultado |
|---|---|---|---|
| `gemini-3.5-flash-lite` | Google AI | Google AI "Nningendo Bee" (renovada) | **Funcional** — responde correctamente |
| `gemini-3.8-flash` | Google AI | misma | Falla: `high demand` (límite del proveedor, transitorio) |
| `minimax-m2.5` | MiniMax (nativo) | MiniMax Production (nueva) | Falla: `insufficient balance (1008)` — requiere abonos |
| `minimax_m3` y ~20 modelos más | OpenCode Go | OpenCode Go | Falla: `Request is missing x-opencode-session` |

**Defaults corregidos** al modelo verificado (`gemini-3.5-flash-lite`), con embeddings locales `qwen3-embedding:0.6b`.

**RAG revalidado con la clave renovada:** búsqueda vectorial con similitud 0.6372 / 0.6004 / 0.5777 y `ask` con citas detectadas (`source:`/`note:` presentes en la respuesta).

**Limpieza realizada:**

- Contenedor `open-notebook-surrealdb-legacy` eliminado: solo replicaba los mismos bind mounts del contenedor activo y volúmenes anónimos sin uso. Servicio estable después.
- Archivos huérfanos: se corrigió una afirmación previa. De los 41 archivos en `uploads/`, **40 están referenciados por fuentes vivas** y solo **1 era realmente huérfano** (`Academia X - Guía Bash (v1.0.0).pdf`, 2.4 MB), que se eliminó. Los 40 restantes se conservan porque borrarlos dejaría sin archivo a fuentes existentes.

## 11. Revisión 2026-10-21 — proveedores en la nube y MCP

**Motivo:** el responsable decidió no usar modelos locales en Open Notebook por ahora y apoyarse en OpenCode Go, Kiro y NVIDIA. Decisión y razones: [ADR-0017](../adr/ADR-0017-open-notebook-proveedores-en-la-nube.md). Todo lo siguiente se probó con llamadas reales.

### Estado inicial (antes de tocar nada)

| Comprobación | Resultado |
|---|---|
| `GET /health` | HTTP 200; app `1.15.0` y SurrealDB `healthy` |
| Chat por defecto `gemini-3.5-flash-lite` | Funciona (1,2 s) |
| Embeddings por defecto `qwen3-embedding:0.6b` (Ollama local) | Funciona (1.024 dimensiones) — **local, contra la decisión** |
| OpenCode Go (6 modelos probados) | **Falla**: `Request is missing x-opencode-session and cannot be routed efficiently` |
| Credenciales NVIDIA / Kiro | No existen |
| MCP `open-notebook-mcp` | Arranca; `list_notebooks`, `list_sources`, `search` y `get_*` funcionan; **`ask_simple` falla**: sin modelos → error de validación; con modelos → `API request failed:` (vacío) a los 30 s mientras la API REST responde 200 en 30 s |
| Nota "Avance para el Encuentro…" | Dice "14 ADRs" (hay 13 redactados) y describe una ponencia anterior (7 referencias) |

### Hallazgos de causa raíz

1. **OpenCode Go cambió**: base `https://opencode.ai/inference/go/openai/v1`, cabecera `x-opencode-session` estable por conversación y `User-Agent` propio (documentación oficial). Con la cabecera correcta el enrutamiento funciona, pero **todos los modelos de pago devuelven `Go usage limit exceeded` (mensual)**; solo responden `minimax-m3.1-flash-free`, `longcat-2.5-preview-free` y `beam-free`.
2. **MCP**: `DEFAULT_TIMEOUT_S = 30.0` fijo en `open_notebook_mcp/server.py`; `str(httpx.ReadTimeout)` es vacío (de ahí el error sin texto); `ask_question`/`ask_simple` declaran tres parámetros de modelo obligatorios.
3. **Red del host con IPv6 roto**: las direcciones AAAA de `opencode.ai` expiran a los 6 s; los clientes Python que prueban IPv6 primero parecen colgados (`curl` no, por *happy eyeballs*).
4. **NVIDIA**: `/v1/models` devuelve 83 modelos pero varios responden 404 para esta cuenta; solo `nvidia/nemotron-3-embed-1b` acepta una petición de embeddings estándar (2048 dims).
5. **El *rebuild* de embeddings reporta `completed` al terminar de encolar**, no de embeber: la cola `embed_source` (concurrencia 2) sigue durante decenas de minutos.
6. **Calidad de recuperación** (prueba de 6 consultas en español sobre 10 pasajes reales): `nemotron-3-embed-1b` sin `input_type` acierta 3/6 en primer lugar; `nemotron-3.5-embed-1b` y `-8b` con `input_type` (query/passage) aciertan 6/6, pero Open Notebook no puede enviar ese parámetro sin una pasarela. Observado en una pregunta real (Ley 1581): respuesta con citas que mezcla artículos.
7. **Cobertura:** 41 de 74 fuentes de BienestarPro nunca tuvieron embeddings (incluye los libros que cita la ponencia); el cambio de modelo es global y re-embebió también las 38 fuentes de AgroConnect; ≈11.500 fragmentos de 1024 dimensiones de 9 fuentes ya borradas siguen en la base (vectores huérfanos).
8. **Conflictos de escritura** en SurrealDB con concurrencia 2: 5 fuentes existentes no pudieron reemplazar sus vectores y se relanzaron de una en una.

### Cambios aplicados

| Cambio | Dónde |
|---|---|
| Credencial `NVIDIA NIM` (`openai_compatible`) + modelos `nvidia/nemotron-3-ultra-550b-a55b`, `openai/gpt-oss-20b`, `z-ai/glm-5.3` y embedding `nvidia/nemotron-3-embed-1b` | Open Notebook (base de datos, clave cifrada) vía `infra/scripts/open-notebook-providers.py` |
| Valores por defecto en la nube: chat, herramientas y contexto largo → Nemotron-3-Ultra; transformaciones → gpt-oss-20b; embeddings → Nemotron-3-Embed | `PUT /api/models/defaults` |
| Reconstrucción de embeddings (137 elementos, 0 fallos de envío) | `POST /api/embeddings/rebuild` |
| Envoltorio del MCP (timeout 300 s, error descriptivo, `ask_*` con modelos opcionales) | `infra/open-notebook/mcp/` y `~/open-notebook/open_notebook_mcp_wrapper.py`; `mcp.open-notebook.command` en `opencode.jsonc` (respaldo `.bak-20261021`) |
| Prueba con fecha fija en `events.integration.spec.ts` (no relacionada con Open Notebook; detectada al correr las pruebas) | `apps/api/src/events/` |
| Pasarela de OpenCode Go (opcional, **no activada**) | `infra/open-notebook/gateway/` y `docker-compose.gateway.yml` |

### Evidencia de funcionamiento

| Comprobación | Resultado |
|---|---|
| `POST /api/models/{id}/test` Nemotron-3-Ultra / gpt-oss-20b / Nemotron-3-Embed | `success: true` (1,9 s / 1,6 s / 0,7 s; embeddings de 2048 dimensiones) |
| Nemotron-3-Ultra con ~100.000 tokens de contexto | Responde en 13,5 s |
| Nemotron-3-Ultra y gpt-oss-20b con llamadas a herramientas | Devuelven `tool_calls` válidas |
| MCP por stdio con el comando configurado | 33 herramientas; `list_notebooks` → 2 cuadernos; `ask_question`/`ask_simple` con `question` como único requerido; timeout forzado a 1 s → mensaje accionable |
| Pasarela de OpenCode Go (en el host, puerto de prueba) | `/health`, `/v1/models` (37 modelos), chat con `minimax-m3.1-flash-free`, *streaming* SSE y error real de cuota en `kimi-k3` |
| Config de opencode | `node scripts/validate-config.mjs` → 26/26 OK |

### Pendientes

- [x] Cola de embeddings vaciada (≈ 25 min); búsqueda vectorial y `ask_simple` verificados de punta a punta (calidad desigual: ver hallazgo 6).
- [ ] **Decidir la calidad de recuperación:** (a) aceptarla; (b) activar la pasarela (ya implementada y probada: añade `input_type`; vectores idénticos a la llamada directa) y migrar con `--embeddings-via-gateway` + `--rebuild-embeddings` a `nemotron-3.5-embed-1b` (6/6 en la prueba; requiere autorización por ser servicio persistente); (c) revertir a Ollama (rompe "sin modelos locales").
- [ ] Decidir si se embeben las 41 fuentes sin embeddings (al menos los libros de metodología citados en la ponencia) y si se limpian los vectores huérfanos (`DELETE source_embedding WHERE source = source:<id>` solo para fuentes que ya no existen).
- [ ] **Decidir** si se activa la pasarela de OpenCode Go (servicio persistente; ver `docker-compose.gateway.yml`) y, con la cuota reiniciada, reasignar modelos por defecto.
- [ ] **Kiro:** sin integración posible de forma oficial (ADR-0017 D4).
- [ ] Reiniciar opencode para que tome el nuevo comando del MCP.
- [ ] Revisar los términos de NVIDIA respecto al envío de obras con licencia para embeddings (ADR-0017, D2).
