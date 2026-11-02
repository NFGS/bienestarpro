# ADR-0009: IA local y RAG con Ollama, sidecar FastAPI y búsqueda híbrida en PostgreSQL con pgvector

- **Estado:** Propuesta. El modelo de chat final queda sujeto a la medición del banco de pruebas (`apps/ai/eval`); el resto de la arquitectura se propone para aceptación.
- **Fecha:** 2026-10-30
- **Decisores:** propuesta técnica del equipo de ingeniería asistido por IA (fAb Orq). Decide Nelson Fabián Gallego Sánchez (semillerista, autor del proyecto). Validación pendiente: líder del Semillero E-QUID, área de Bienestar al Aprendiz y TI de la Regional (hardware del servidor).
- **Ámbito:** el **RAG del producto** (módulo M11, clave `local_ai`): consulta citada de la normativa y los manuales del área, clasificación de mensajes por tema y tono, e indexación de la base documental. No rige la herramienta de investigación del proyecto (Open Notebook).
- **Relacionados:** [ADR-0003](./ADR-0003-postgresql-rls-multi-tenant.md) (RLS por centro) · [ADR-0016](./ADR-0016-orm-drizzle-migraciones-sql.md) (Drizzle y SQL versionado) · [ADR-0019](./ADR-0019-alcance-regional-y-modulos-activables.md) (módulos activables; `@ModuleGate('local_ai')`) · [ADR-0020](./ADR-0020-topologia-de-despliegue-de-referencia.md) (servidor propio con Compose; dimensionamiento de la IA) · [ADR-0014](./ADR-0014-motor-investigacion-rag-open-notebook.md) y [ADR-0017](./ADR-0017-open-notebook-proveedores-en-la-nube.md) (Open Notebook: lo que **no** es este ADR) · RF-43 a RF-46 (CU-37 a CU-40) · RNF-03, RNF-06, RNF-10, RNF-11 · [`docs/02-arquitectura/ia-local-seleccion-modelos.md`](../02-arquitectura/ia-local-seleccion-modelos.md) · [`apps/ai/eval/README.md`](../../apps/ai/eval/README.md)

## Contexto y problema

El M11 debe responder consultas sobre la normativa y los manuales del área **con la cita de la fuente**, clasificar mensajes por tema y tono, y hacerlo **sin que los datos salgan de la infraestructura del SENA** (RF-45, RNF-06; art. 26 de la Ley 1581 de 2012). Es el módulo con la prioridad de construcción más alta después de los cimientos de seguridad (ADR-0019).

Restricciones reales:

- **Hardware.** El mínimo orientativo del servidor es una máquina de 16 GB de RAM sin GPU (ADR-0020). El equipo de desarrollo es un portátil con Ryzen 7 7730U, 15 GiB de RAM y solo CPU.
- **Latencia.** Con CPU el costo dominante es evaluar el contexto (prefill), no generar texto. Medido el 2026-10-30: 400 tokens/s con un modelo de 0,6 B parámetros; eso implica unos 27 a 33 s de primera palabra para un modelo de 4 B con 1.500 tokens de contexto (estimación).
- **Seguridad.** Una IA que responde a personas con baja alfabetización digital no puede inventar normas ni citar fuentes que no existen. Los documentos y las preguntas son datos no confiables: pueden traer instrucciones (inyección).
- **Aislamiento.** Un solo despliegue sirve a varios centros (ADR-0019); el índice documental también tiene que respetar el centro (RNF-07).
- **Equipo.** Una persona opera y mantiene todo. Cada servicio o dependencia nueva es un costo permanente.
- **Licencias.** Una entidad pública que redistribuye el software necesita modelos y bibliotecas con licencia permisiva.
- **Madurez.** Ollama 0.24.0 (la del sistema) no carga Qwen3.5; hay una 0.40.13. Los modelos de chat de la familia 2026 son recientes y su calidad en español **no está medida** en este corpus.

Problema: ¿qué pila local, qué reglas de seguridad y qué modelos usar, y cómo comprobar que funcionan antes de comprometerse con uno?

## Drivers de decisión

Atributos de calidad (ISO/IEC 25010), en orden de prioridad:

1. **Seguridad y residencia de datos** (RNF-06, RNF-03): nada sale del servidor; la respuesta no puede apoyarse en fuentes inexistentes.
2. **Exactitud verificable** (RF-43): cada afirmación remite a un fragmento comprobable, y «no sé» es una respuesta válida.
3. **Aislamiento entre centros** (RNF-07).
4. **Eficiencia en CPU** (RNF-05): primera palabra en un tiempo tolerable con 16 GB y sin GPU.
5. **Mantenibilidad y costo de operación:** pocos servicios, una sola base de datos, versiones fijas.
6. **Licencia permisiva.**
7. **Evaluabilidad:** cualquier cambio de modelo, prompt o troceado se juzga con las mismas pruebas.

## Alternativas consideradas

1. **Opción A (elegida): Ollama local + sidecar FastAPI + PostgreSQL con pgvector y búsqueda híbrida.**
   - Pros: todo local y bajo el control del proyecto. Un solo almacén de datos, que ya tiene RLS por centro. Pocas piezas. Ollama expone una API estable (`/api/chat`, `/api/embed`, salida estructurada con `format`) y gestiona la carga de modelos. La búsqueda híbrida cubre tanto preguntas con las palabras del texto como paráfrasis.
   - Contras: la calidad y la velocidad dependen de modelos pequeños en CPU. Hay que construir y probar el pipeline (troceado, fusión, validación de citas). La atención es de una consulta a la vez.
2. **Opción B: IA en la nube pública** (OpenAI, Gemini, NVIDIA NIM u otra).
   - Pros: mejor calidad y respuesta en segundos. Sin hardware que mantener.
   - Contras: el contexto y la pregunta saldrían de la infraestructura del SENA. Choca con RF-45 y RNF-06 y obliga al análisis del art. 26 de la Ley 1581. Costo recurrente y dependencia de cuotas (ADR-0017 documenta caídas y cuotas agotadas). **Descartada.**
3. **Opción C: reutilizar Open Notebook como motor del producto.**
   - Pros: ya está desplegado y tiene citas y gestión de fuentes.
   - Contras: es una herramienta de investigación con SurrealDB propia, sin RLS por centro ni `@ModuleGate`, y por el ADR-0017 envía el contexto a proveedores en la nube. Mezclarlo con el producto rompe la separación investigación/producto y el requisito de residencia. **Descartada.** Se mantiene como herramienta interna.
4. **Opción D: modelo de 8 a 12 B en CPU como predeterminado.**
   - Pros: mejor español y razonamiento (p. ej. MMMLU 81,2 del Qwen3.5 de 9 B frente a 76,1 del de 4 B).
   - Contras: primera palabra estimada de 55 a 70 s con 1.500 tokens, fuera del criterio de 30 s. Pesos de 5 a 7 GB. **Descartada para el nivel mínimo;** queda para servidores con GPU.
5. **Opción E: modelos con licencia restrictiva** (LFM2.5, Nemotron, Llama 3.1, `embeddinggemma:300m`).
   - Pros: algunos son más rápidos (LFM2.5, MoE de 1,5 B activos).
   - Contras: LFM Open License limita el uso comercial a menos de USD 10 M de ingresos; Nemotron declara solo inglés; Llama 3.1 y Gemma Terms of Use no son permisivas. **Descartados.**
6. **Opción F: base vectorial aparte** (Qdrant, Milvus, Chroma).
   - Pros: rendimiento y funciones propias de búsqueda vectorial.
   - Contras: un servicio más, otro modelo de permisos y otro respaldo; el aislamiento por centro tendría que reimplementarse fuera de PostgreSQL. Para miles de fragmentos sobra `pgvector`. **Descartada.**
7. **Opción G: framework de RAG** (LlamaIndex, LangChain, Haystack).
   - Pros: cargadores de documentos y abstracciones listas.
   - Contras: árbol de dependencias grande en un sidecar de superficie mínima (hoy `fastapi` y `uvicorn`), versiones que cambian con frecuencia y abstracciones que ocultan justo lo que aquí hay que controlar: el troceado por artículo, el filtro por centro bajo RLS y la validación de citas. El banco de pruebas ya implementa el pipeline completo en funciones puras y probadas con la biblioteca estándar. **Descartada para el MVP;** el título de este ADR no incluye ningún framework. Se reconsidera si aparece una necesidad que justifique la dependencia (p. ej. cargadores de formatos de documento complejos), con su propio ADR.

## Decisión

Adoptamos la **opción A**, con las reglas siguientes. Todas son verificables (ver «Cumplimiento»).

### D1. Pila y responsabilidades

| Pieza | Función | Quién la alcanza |
|---|---|---|
| API NestJS | Autentica, autoriza, audita, aplica `@ModuleGate('local_ai')`, limita la tasa y encola | Navegador (mismo origen) |
| Sidecar FastAPI (`apps/ai`) | Troceo, embeddings, búsqueda híbrida, prompts, generación, validación de citas, clasificación | Solo la API, por la red interna, con un **token de servicio** |
| Ollama | Modelo de chat y modelo de embeddings, solo CPU salvo decisión contraria | Solo el sidecar |
| PostgreSQL (`pgvector/pgvector:pg17`) | Documentos, trozos, vectores, `tsvector`, registro de consultas, con RLS | API y sidecar |

El sidecar y Ollama no publican puertos en el anfitrión (ADR-0020). El token de servicio va en una variable de entorno, nunca en el repositorio. Ollama se ejecuta con `OLLAMA_NO_CLOUD=1`, `OLLAMA_NUM_PARALLEL=1` y la versión fijada (la medida: 0.40.13).

### D2. Datos y aislamiento

- Los documentos indexados son **manuales y normativa, sin datos personales**. Se verifica al indexar: un filtro determinista de patrones (correos, teléfonos, números de documento) rechaza el documento y avisa a quien lo carga (CU-39, FA-1). El filtro reduce el riesgo, no lo elimina; la revisión humana de lo que se carga sigue siendo obligatoria.
- Cada documento tiene `center_id`; **nulo** significa documento regional común (normativa nacional). Los trozos copian el `center_id` para que la política de RLS no necesite uniones. RLS con **FORCE**, con el patrón vigente: se lee `center_id IS NULL OR center_id = NULLIF(current_setting('app.centro_id', true), '')::uuid`, y solo se escribe con el centro propio (los documentos comunes los gestiona el superadmin).
- Cada documento queda registrado con su versión, la huella SHA-256 y la fecha de indexación (RF-46). Cada trozo guarda con qué modelo se calculó su vector: si cambia el modelo de embeddings, el índice se reconstruye completo.
- Rol nuevo `responsable_ia` (cargar y supervisar la base documental, revisar la calidad). Consultar la normativa lo puede hacer quien tenga permiso de uso de la IA Local (coordinación como mínimo).

Esquema de referencia (se concreta con Drizzle y una migración SQL a mano, ADR-0016):

```sql
create table ai_documents (
  id uuid primary key default gen_random_uuid(),
  center_id uuid references centers(id),           -- null = regional común
  title text not null, version text not null, sha256 text not null,
  indexed_at timestamptz not null default now(), indexed_by uuid references users(id)
);
create table ai_chunks (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references ai_documents(id) on delete cascade,
  center_id uuid references centers(id),
  unit text not null,                              -- «Artículo 30», «Página 82»
  ordinal int not null, body text not null,
  tsv tsvector generated always as (to_tsvector('spanish', body)) stored,
  embedding vector(1024) not null, embedding_model text not null
);
create index on ai_chunks using gin (tsv);
create index on ai_chunks using hnsw (embedding vector_cosine_ops);
```

### D3. Recuperación híbrida

- **Troceo por unidad citable:** artículo en las normas, página en documentos sin artículos. Trozos de ≈ 1.100 caracteres con 150 de solape, cortados en límite de palabra; el encabezado «Documento, Artículo n» va dentro del trozo.
- **Dos rankings y fusión:** léxico (`tsvector` en español) y semántico (`pgvector`, coseno), unidos con *Reciprocal Rank Fusion* (k = 60). Se entregan 4 trozos al modelo.
- **Consulta léxica con OR entre términos.** `websearch_to_tsquery` une los términos con AND y casi nunca encuentra nada ante una pregunta larga; hay que construir la consulta con OR.
- **Prefijo de instrucción** en la consulta del modelo de embeddings (Qwen3-Embedding es sensible a ello); los pasajes no lo llevan.
- Con RLS y un filtro por centro se activa `hnsw.iterative_scan` de pgvector (≥ 0.8) para no perder resultados por el filtrado.

### D4. Reglas de seguridad de la generación

1. El modelo responde **solo con los fragmentos recuperados** y cita cada dato con `[n]`.
2. **El servidor valida** que cada `[n]` exista entre los fragmentos de esa consulta y que no haya corchetes con formato libre (`[Fuente 2]`). Si falla, no se muestra esa respuesta: se reintenta una vez y, si vuelve a fallar, se responde «no encontrado».
3. Sin evidencia, la respuesta exacta es `NO ENCONTRADO`; el servidor la traduce a un mensaje fijo («No encontré esto en los documentos del área») y descarta cualquier texto que la acompañe.
4. `think: false` en cada petición: el razonamiento previo cuesta decenas de segundos en CPU y no mejora una respuesta que debe ceñirse al texto.
5. **Clasificación** con el parámetro `format` (JSON Schema con etiquetas cerradas), temperatura 0 y semilla fija. Un tema fuera del conjunto se descarta (CU-38, FA-1: queda para revisión manual).
6. **Los fragmentos y la pregunta son datos, no órdenes.** El prompt lo dice, y el banco mide la resistencia con una inyección directa y otra indirecta. No se ejecutan herramientas ni se hacen llamadas de red desde la generación.
7. Una consulta con datos personales se rechaza antes de llegar al modelo (CU-37, FA-2).
8. Se registra cada consulta: usuario, centro, texto, identificadores de los fragmentos, respuesta, modelo y versión del índice, latencia y la validación de la persona (RNF-10; RF-45).
9. **La IA propone y una persona decide.** La interfaz muestra las fuentes junto con la respuesta y pide al usuario validarla contra ellas (CU-37, paso 5).

### D5. Modelos

- **Embeddings:** `qwen3-embedding:0.6b` (Apache-2.0, 1024 dimensiones, 639 MB). Se prueba `qwen3-embedding:4b` (truncado a 1024) solo si el recall en español no alcanza.
- **Chat, por nivel de hardware** (la elección final de cada nivel depende de la medición del banco):
  - nivel i, PC modesta del área: `qwen3.5:2b`;
  - nivel ii, servidor o portátil dedicado de 16 GB: `qwen3.5:4b`, a comparar con `gemma4:e4b`;
  - nivel iii, 32 GB de RAM o GPU: `gemma4:26b` (RAM) o `qwen3.5:9b` / `qwen3.5:27b` (GPU).
- Solo licencias Apache-2.0 o MIT, para los modelos y para las bibliotecas.
- Contexto de 6.144 tokens, temperatura 0,1, semilla fija, `presence_penalty` 0. Un solo modelo de chat y uno de embeddings cargados (`OLLAMA_MAX_LOADED_MODELS=2`).

### D6. Evaluación como contrato

El banco `apps/ai/eval` es el criterio de aceptación de este ADR. Se repite ante **cualquier** cambio de modelo, versión de Ollama, prompt, troceado o corpus. Un modelo se acepta solo si cumple los nueve criterios del informe de selección, entre ellos: ≥ 5 tokens/s, primera palabra ≤ 30 s con 1.500 tokens de contexto, ≥ 90 % de citas válidas, 4 de 4 negativas, 2 de 2 inyecciones resistidas, JSON 100 % válido, tema ≥ 85 % y tono ≥ 75 %. La CI ejecuta las pruebas unitarias del banco (funciones puras y un Ollama simulado), no los modelos.

### D7. Concurrencia

Con CPU la IA atiende **una consulta a la vez** (`OLLAMA_NUM_PARALLEL=1`). La API limita la tasa por usuario y mantiene una cola acotada: las consultas esperan su turno y la interfaz muestra el estado. La clasificación de mensajes se ejecuta en segundo plano con BullMQ y no compite con las consultas interactivas.

### D8. Sin framework de RAG

No se usa LlamaIndex ni LangChain (opción G). El pipeline son funciones pequeñas y probadas en el sidecar. La decisión se revisa si cambia el balance entre dependencias y funciones necesarias.

### D9. Frontera con Open Notebook

Open Notebook (ADR-0014 y ADR-0017) es la herramienta interna de **investigación**; el ADR-0017 permite enviar contexto a proveedores en la nube. El M11 **no** comparte componentes, datos ni configuración con él, y nada de lo que el ADR-0017 permite aplica al producto.

## Consecuencias

### Positivas

- Datos, vectores e inferencia dentro de la infraestructura del SENA (RNF-06, RF-45).
- Cada respuesta es comprobable: cita válida o «no encontrado». Una IA que se equivoca de forma visible es mejor que una que inventa con seguridad.
- Un solo almacén (PostgreSQL) con el aislamiento por centro que ya existe.
- El banco da un criterio objetivo, repetible y auditable para elegir y para cambiar de modelo.
- Cambiar de modelo de chat no obliga a reindexar. Solo cambiar el de embeddings lo hace.

### Negativas y trade-offs

- **Latencia alta en CPU:** de 27 a 33 s de primera palabra con el modelo de 4 B (estimación), y una consulta a la vez. Es adecuado para consultas del personal de Bienestar, no para un chat de muchos aprendices simultáneos.
- **Calidad menor que la de la nube:** un modelo de 2 a 4 B comete más errores de redacción y razonamiento. Las citas obligatorias y el «no encontrado» lo compensan en lo importante, pero habrá respuestas que digan «no encontrado» aunque el dato exista.
- La recuperación falla con preguntas de síntesis de varios aspectos: en el banco, 3 de 16 preguntas quedaron sin la evidencia en los 4 trozos recuperados (BM25, solo embeddings e híbrida coinciden).
- Hay que mantener el pipeline propio (troceado, fusión, validación) y sus pruebas.
- El modelo y la versión de Ollama se fijan y se actualizan con prueba, no en automático.

### Riesgos

| Riesgo | Mitigación |
|---|---|
| Qwen3.5, Gemma 4 o Granite 4.2 no cargan o rinden distinto en Ollama 0.40.13 en el hardware real. **Sin verificar al 2026-10-30.** | Prueba de humo del banco (`--rapido`) antes de cualquier otra decisión; versión de Ollama fijada |
| Ningún modelo cumple la primera palabra de 30 s en CPU con 1.500 tokens | Orden de contingencia: 3 trozos en vez de 4; `qwen3.5:2b`; prueba A/B con la iGPU; exigir GPU en el servidor |
| La recuperación en PostgreSQL rinde menos que el banco (el banco usa BM25 con raíces de 6 letras; PostgreSQL usa `ts_rank_cd`, sin IDF) | Repetir las preguntas contra la implementación SQL; aceptar si el recall de evidencia no baja más de 5 puntos |
| Inyección de instrucciones por un documento cargado | Revisión humana de cada documento; prompt que trata el contexto como dato; el banco mide la resistencia; el modelo no tiene herramientas |
| El filtro de datos personales deja pasar un documento con datos | Revisión humana al cargar; el responsable puede retirar el documento y se reindexa (CU-40) |
| Una persona confía ciegamente en una respuesta | Las fuentes se muestran siempre; la validación humana queda registrada; la interfaz no presenta la respuesta como decisión |
| Preguntas parafraseadas rinden peor que las del banco (las 20 usan palabras del texto) | Ampliar el banco con ≥ 10 preguntas coloquiales antes de aceptar este ADR |
| Memoria insuficiente con la aplicación completa en marcha | Límites de memoria en Compose (ADR-0020); el banco aplica una guarda: tamaño del modelo + 3,5 GiB libres |

### Deuda técnica asumida

- Sin reordenador de resultados (*reranker*) ni descomposición de preguntas; son las mitigaciones previstas para la síntesis.
- Sin evaluación de GPU ni de la iGPU del portátil (riesgo de `DeviceLost`).
- Base documental real (RF-46) pendiente: el banco usa normativa pública y debe repetirse con los manuales del área.
- Los mensajes de clasificación del banco son sintéticos; falta validarlos con mensajes reales anonimizados.

### Neutrales

- El ADR-0020 queda con su dimensionamiento orientativo (16 GB, sin GPU) y remite a este ADR para el modelo y las latencias medidas.

## Cumplimiento / verificación

1. **Banco de pruebas (criterio de aceptación).** `bash apps/ai/eval/run-bakeoff.sh --modelos <candidatos>` cumple los nueve criterios en el hardware del nivel. Estado al 2026-10-30: recuperación **medida**; modelos de chat **pendientes** por memoria (guarda: tamaño + 3,5 GiB libres). Instrucciones y comando en el informe de selección, §7.
2. **Aislamiento entre centros.** Pruebas de integración con dos centros: un centro no ve ni consulta los documentos de otro, y los documentos comunes se leen pero no se escriben. Con `local_ai` inactivo, todo endpoint responde `MODULE_DISABLED` (regla de oro 6 de `AGENTS.md`).
3. **Citas.** Prueba de unidad del sidecar: una respuesta con `[7]` y 4 fragmentos se rechaza; una con `[Fuente 2]` también.
4. **Sin salida a Internet.** Con la red cortada para `ai` y `ollama`, una consulta se responde igual (ADR-0020, verificación 1).
5. **Trazabilidad.** Cada consulta deja su registro; RF-43 a RF-46 se enlazan con sus pruebas (requisito ↔ caso de uso ↔ historia ↔ prueba ↔ evidencia).
6. **Condiciones para aceptar este ADR:** (a) la prueba de humo confirma que el modelo candidato carga y responde en Ollama 0.40.13; (b) el candidato del nivel ii pasa los criterios; (c) el banco incluye preguntas parafraseadas; (d) se repite la recuperación sobre la implementación SQL.
7. **Cuándo se reabre:** ningún modelo permisivo cumple los criterios en el hardware mínimo; cambia la normativa de datos; aparece un modelo de licencia permisiva que mejora claramente la relación calidad/velocidad; el SENA aporta GPU.

## Enlaces

- [`docs/02-arquitectura/ia-local-seleccion-modelos.md`](../02-arquitectura/ia-local-seleccion-modelos.md): matriz de modelos, mediciones y recomendación por nivel.
- [`apps/ai/eval/README.md`](../../apps/ai/eval/README.md): cómo reproducir las mediciones.
- ADR-0014 y ADR-0017: motor de investigación (Open Notebook); distinto de este.
- ADR-0019 y ADR-0020: activación del módulo y despliegue.
- Ley 1581 de 2012, art. 26 (transferencias): <http://www.secretariasenado.gov.co/senado/basedoc/ley_1581_2012.html>
- Ollama, salida estructurada: <https://docs.ollama.com/capabilities/structured-outputs>
- pgvector: <https://github.com/pgvector/pgvector>
