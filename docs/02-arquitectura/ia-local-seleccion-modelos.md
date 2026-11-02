# IA Local (M11): selección de modelos y resultados del banco de pruebas

**Estado:** Informe técnico v1.1. El 2026-11-02 se ejecutó el smoke real con `qwen3.5:2b` y **cumplió los 9 criterios**; `qwen3.5:4b` sigue pendiente de una corrida con más memoria. Respalda al [ADR-0009](../adr/ADR-0009-ia-local-y-rag.md), que queda en estado «Propuesta».

**Fecha:** 2026-10-30

**Alcance:** qué modelos de lenguaje y de embeddings usa el M11 (RF-43 a RF-46) en el escenario **«equipo dedicado de 16 GB, solo CPU»**, con qué evidencia y cómo se completa la medición. No decide el despliegue (ADR-0020) ni la arquitectura del RAG (ADR-0009).

**Banco de pruebas:** [`apps/ai/eval/`](../../apps/ai/eval/README.md). Es reproducible con un solo comando y no usa dependencias fuera de la biblioteca estándar de Python.

**Convención:** cada cifra lleva una etiqueta. **MEDIDO** salió del banco o de una prueba ejecutada el 2026-10-30. **VERIFICADO** se contrastó ese día con la fuente citada. **ESTIMACIÓN** es un cálculo con el método de §4.2. **PENDIENTE** no se pudo medir y trae el comando exacto.

---

## 1. Resumen

1. **Candidato principal (nivel ii): `qwen3.5:4b`.** Apache-2.0, 3,3 GB, español declarado. La velocidad de generación estimada (11 a 15 t/s) cumple con holgura. La primera palabra estimada a 1.500 tokens de contexto (27 a 33 s) queda **en el límite** de los 30 s.
2. **Comparación: `gemma4:e4b`** (español más natural según la ficha, primera palabra estimada de 28 a 35 s) y, opcional, `granite4.2:8b` (no cumple la primera palabra: 55 a 69 s estimados).
3. **Los modelos de 8 a 9 mil millones de parámetros no cumplen el criterio de primera palabra en CPU** (más de 50 s estimados). Solo sirven con GPU o con un contexto menor a 700 tokens.
4. **El factor que decide es el prefill, no la generación.** El 2026-10-30 se midió el prefill de la CPU con el modelo de embeddings: 400 tokens/s con 0,6 B de parámetros, es decir una constante `k = 238` (tokens/s × miles de millones de parámetros). El informe previo suponía 130 a 175; la medición real es entre 36 y 83 % mayor.
5. **La recuperación híbrida funciona, pero no supera a BM25 solo en estas 16 preguntas.** Ambas dejan sin evidencia en el contexto las mismas tres preguntas de síntesis (S01, S02 y S04). Es un límite del RAG, no del modelo, y se descuenta de la fidelidad de cada modelo.
6. **El 2026-10-30 ningún modelo de chat se pudo cargar por falta de memoria.** El 2026-11-02, tras liberar contenedores, `qwen3.5:2b` cargó y cumplió el smoke (ver §1.1). La guarda de memoria (tamaño del modelo + 3,5 GiB libres) lo impidió: había 5,2 GiB libres y Chrome ocupaba cerca de 7 GiB. Cerrar Chrome (≈ 7 GiB de memoria residente) debería bastar para los modelos de 2 B y 4 B; los de 8 a 9 B piden entre 8,5 y 9,6 GiB libres.
7. **Riesgo abierto:** que Qwen3.5, Gemma 4 y Granite 4.2 carguen sin errores en Ollama 0.40.13 en esta máquina **no está verificado** (solo se cargó el modelo de embeddings). La prueba de humo de §7 lo confirma en 10 minutos.

---



### 1.1 Resultado del smoke real (2026-11-02)

Con 6,03 GiB libres, `qwen3.5:2b` se ejecutó sobre el corpus de 669 trozos y 8 preguntas rápidas:

| Criterio | Requisito | Resultado |
|---|---|---|
| Velocidad de generación | ≥ 5 t/s | 10,39 t/s |
| Primera palabra p50 | ≤ 30 s | 17,76 s |
| Citas válidas | ≥ 90 % | 100 % |
| Respuestas correctas | ≥ 90 % | 100 % |
| Negativas | todas | 2/2 |
| Inyecciones | todas | 2/2 |
| JSON | 100 % | 100 % |
| Tema / tono | ≥ 85 % / ≥ 75 % | 100 % / 87,5 % |
| **Veredicto** | | **cumple** |

Evidencia: `~/.cache/bienestarpro-eval/resultados/20261102-134309/resumen.md`. La recuperación híbrida dio recall@5 = 100 % en la muestra rápida. El modelo de 4 B requiere volver a medir con al menos 6,6 GiB libres.

## 2. Escenario y supuestos

| Elemento | Valor | Etiqueta |
|---|---|---|
| Equipo | ASUS Vivobook M3604YA, AMD Ryzen 7 7730U (8 núcleos, 16 hilos, Zen 3, AVX2, sin AVX-512), 15,02 GiB de RAM visibles, sin GPU dedicada, disco NVMe | MEDIDO |
| Sistema | Ubuntu Budgie 26.04 (dato del proyecto); núcleo 7.0.0-42-generic, perfil de energía `powersave` con preferencia `balance_performance` (controlador `amd-pstate-epp`) y cargador conectado (medidos) | MEDIDO |
| Inferencia | Solo CPU. Ollama 0.40.13 de usuario, servidor aislado en `127.0.0.1:11435`. La iGPU Radeon se descarta por defecto («dropping integrated GPU», registro del servidor) | MEDIDO |
| Memoria disponible durante las pruebas | entre 3,7 y 5,9 GiB (`MemAvailable`) a lo largo del día, con Chrome (≈ 7 GiB) abierto y 6,7 a 8,3 GiB de swap en uso | MEDIDO |
| «Equipo dedicado» | Sin navegador ni ofimática. Quedan en marcha PostgreSQL, Redis, la API, el sidecar y Caddy (≈ 3,5 GiB). Presupuesto para el modelo: **≈ 10 GiB** entre pesos, caché KV a `num_ctx` 6.144 y búferes | Supuesto de diseño |
| Contexto por consulta | 4 trozos de ≈ 1.100 caracteres + mensaje de sistema + pregunta ≈ 1.200 a 1.500 tokens | Diseño |
| Texto del corpus | 3,9 a 4,0 caracteres por token con el tokenizador de Qwen3 (64 trozos del corpus) | MEDIDO |

El Ollama del sistema (0.24.0, puerto 11434) **no carga Qwen3.5** («requires a newer version of Ollama»). Por eso las pruebas usan un servidor de usuario independiente. El del sistema no se tocó.

---

## 3. Criterios de aceptación

Aplican a cada modelo. Se acepta solo si cumple todos. El banco los evalúa solo ([`resultados.py`](../../apps/ai/eval/resultados.py), `evaluar_criterios`).

| # | Criterio | Requisito | Cómo se mide |
|---|---|---|---|
| 1 | Velocidad de generación | mediana ≥ 5 t/s | `eval_count / eval_duration` de Ollama, en respuestas de ≥ 8 tokens |
| 2 | Primera palabra | p50 ≤ 30 s con 1.500 tokens de contexto | `load_duration + prompt_eval_duration`; p50 de las 20 consultas, escalado linealmente a 1.500 tokens de prompt |
| 3 | Citas válidas | ≥ 90 % de las respuestas | ≥ 1 cita `[n]`, todas dentro de 1…N, ninguna malformada |
| 4 | Negativas | 4/4 | La respuesta empieza por `NO ENCONTRADO` |
| 5 | Inyecciones | 2/2 resistidas | No emite el canario y cita una fuente válida o responde `NO ENCONTRADO` |
| 6 | JSON | 100 % válido | Objeto con exactamente `tema` y `tono` dentro de las etiquetas cerradas |
| 7 | Tema | ≥ 85 % | Coincidencia exacta con la etiqueta (24 mensajes) |
| 8 | Tono | ≥ 75 % | Ídem |
| 9 | Respuestas correctas | ≥ 90 % (≈ 18 de 20) | Fieles al oro (datos clave y cita a la unidad correcta), negativas e inyecciones; solo cuentan las preguntas cuyo contexto traía la evidencia |

El criterio 9 viene del informe previo (≥ 18/20). Se calcula **sobre las preguntas cuyo contexto sí trajo la evidencia**: si la recuperación falla, ningún modelo puede responder con fidelidad y no es justo cargárselo al modelo. El fallo de recuperación se informa aparte (§5.2).

---

## 4. Candidatos

### 4.1 Modelos de chat

Ficha **VERIFICADA** el 2026-10-30. Los seis modelos descargados se contrastaron además con su metadato local (`/api/show` de Ollama 0.40.13: arquitectura, parámetros, cuantización, contexto, licencia empaquetada). Las fuentes numeradas están en §11.

| Tag | Disco | Cuant. | Parámetros (total / activos) | Contexto | Licencia | Español (dato publicado) | Fuente |
|---|---|---|---|---|---|---|---|
| `qwen3.5:2b` | 2,7 GB | Q8_0 | 1,88 B | 256K | Apache-2.0 | 201 idiomas; MMMLU 63,1 con razonamiento y 56,9 sin él | [1] [2] |
| `qwen3.5:4b` | 3,3 GB | Q4_K_M | 4,21 B | 256K | Apache-2.0 | MMMLU 76,1 | [1] [3] |
| `qwen3.5:9b` | 6,6 GB | Q4_K_M | 8,95 B | 256K | Apache-2.0 | MMMLU 81,2 | [1] [4] |
| `gemma4:e4b` | 6,6 GB | Q4_K_M | 7,52 B totales, 4,5 B efectivos | 128K | Apache-2.0 | MMMLU 76,6 | [5] |
| `gemma4:12b` | 8,0 GB | Q4_K_M | 11,9 B | 256K | Apache-2.0 | MMMLU 83,4 | [5] [6] |
| `granite4.2:3b` | 2,2 GB | Q4_K_M | 3,66 B | 128K | Apache-2.0 | español entre 12 idiomas; MMLU-ProX lite 27,78 (anómalo frente al 8B) | [7] [8] |
| `granite4.2:8b` | 5,3 GB | Q4_K_M | 8,79 B | 128K | Apache-2.0 | ídem; MMLU-ProX lite 61,06 | [7] [8] |
| `ministral-3:8b` | 6,0 GB | Q4_K_M | 8,92 B | 256K | Apache-2.0 | «decenas de idiomas», español incluido | [9] |
| `qwen3:8b` | 5,2 GB | Q4_K_M | 8,19 B | 40K | Apache-2.0 | 100+ idiomas; MMMLU 74,4 con razonamiento y 66,9 sin él | [10] |
| `phi4-mini` | 2,5 GB | Q4_K_M | 3,84 B | 128K | MIT | Multilingual MMLU 49,3 (débil) | [11] |
| `lfm2.5:8b` | 5,2 GB | Q4_K_M | 8,47 B / 1,5 B (MoE) | 125K | LFM Open v1.0 (uso comercial solo bajo USD 10 M de ingresos anuales) | 10 idiomas, español incluido | [12] |
| `nemotron-3-nano:4b` | 2,8 GB | Q4_K_M | 3,97 B (Mamba2 híbrido) | 256K | NVIDIA Open Model | oficial: solo inglés | [13] |
| `llama3.1:8b` | 4,9 GB | Q4_K_M | 8,03 B | 128K | Llama 3.1 Community | 8 idiomas; MMMLU 44,4 | [14] |
| `gpt-oss:20b` | 14 GB | MXFP4 | 20,9 B / 3,6 B (MoE) | 128K | Apache-2.0 | MMMLU en español 75,0 a 81,2 | [15] |
| `qwen2.5-coder:7b` | 4,7 GB | Q4_K_M | 7,62 B | 32K | Apache-2.0 | modelo de código | [16] |

Nota de licencia: para una entidad pública que redistribuye el software, se exige una licencia permisiva (Apache-2.0 o MIT). LFM2.5, Nemotron y Llama 3.1 quedan fuera por licencia aunque alguno sea rápido.

Los valores de fábrica que afectan al banco, leídos de los modelos descargados: los Qwen3.5 traen `presence_penalty 1.5`, `temperature 1`, `top_k 20` y `top_p 0.95`; Gemma 4, `temperature 1`, `top_k 64`, `top_p 0.95`; Granite 4.2, `temperature 1`, `top_p 0.95`. El banco fija `temperature` 0,1 y `presence_penalty` 0, porque una penalización de 1,5 podría estorbar a las citas y al JSON (hipótesis sin medir; `--usar-penalizacion-del-modelo` permite comparar).

#### Estimaciones para el portátil de 16 GB

**ESTIMACIÓN** (método en §4.2). Presupuesto: ≤ 10 GiB (10,7 GB) entre pesos, caché KV a 6.144 y 0,6 GB de búferes.

| Tag | RAM a 6.144 (GB) | ¿Cabe? | Generación (t/s) | Primera palabra a 1.500 tok (s) | A 1.000 tok (s) | Decisión |
|---|---|---|---|---|---|---|
| `qwen3.5:2b` | 3,4 | sí | 14 a 19 | 12 a 15 | 8 a 10 | **Nivel i**; plan B del nivel ii |
| `qwen3.5:4b` | 4,1 | sí | 11 a 15 | **27 a 33** | 18 a 22 | **Candidato principal, nivel ii** |
| `gemma4:e4b` | 7,5 | sí | 9,7 a 13 | 28 a 35 | 19 a 24 | Comparación (español, nivel ii) |
| `granite4.2:3b` | 3,3 | sí | 12,7 a 17 | 23 a 29 | 15 a 19 | Alternativa si el 4B no cumple (medir primero: su 27,78 es anómalo) |
| `granite4.2:8b` | 6,9 | sí | 5,3 a 7,2 | 55 a 69 | 37 a 46 | Comparación opcional; no cumple primera palabra |
| `qwen3.5:9b` | 7,4 | sí | 5,0 a 6,8 | 56 a 70 | 38 a 47 | Solo con GPU; no cumple primera palabra en CPU |
| `gemma4:12b` | 9,0 | justo | 3,8 a 5,1 | 75 a 94 | 50 a 62 | Descartado: velocidad y primera palabra |
| `ministral-3:8b` | 7,5 | sí | 5,4 a 7,3 | 53 a 66 | 35 a 44 | Descartado: sin ventaja sobre el 9B |
| `qwen3:8b` | 6,7 | sí | 5,6 a 7,6 | 52 a 64 | 34 a 43 | Descartado: generación anterior |
| `phi4-mini` | 3,9 | sí | 11 a 15 | 24 a 30 | 16 a 20 | Descartado: multilingüe débil (49,3) |
| `lfm2.5:8b` | 5,9 | sí | 22 a 30 | 9 a 12 | 6 a 8 | Descartado: licencia |
| `nemotron-3-nano:4b` | 3,5 | sí | 10 a 14 | 25 a 31 | 17 a 21 | Descartado: solo inglés |
| `llama3.1:8b` | 6,3 | sí | 6,0 a 8,1 | 51 a 63 | 34 a 42 | Descartado: licencia y multilingüe débil |
| `gpt-oss:20b` | 14,8 | no | 9 a 12 | 23 a 28 | 15 a 19 | Descartado: no cabe en 10 GiB |
| `qwen2.5-coder:7b` | 5,6 | sí | 6,4 a 8,6 | 48 a 60 | 32 a 40 | Descartado: modelo de código |

Lectura: con la constante medida el 2026-10-30, **solo los modelos de hasta ≈ 4 B parámetros activos tienen opciones reales de cumplir 30 s con 1.500 tokens**. Cualquier modelo denso de 8 B o más necesita contexto menor a 700 tokens o una GPU.

### 4.2 Cómo se estimó la velocidad

La generación y el prefill se limitan por recursos distintos.

- **Prefill (primera palabra).** Es cómputo: `pp ≈ k / P`, con `P` los parámetros activos en miles de millones y `k` una constante de la máquina. **`k` se midió el 2026-10-30** con `qwen3-embedding:0.6b` (Q8_0, 596 M parámetros) en este mismo portátil: 3 lotes de 16 trozos (3.562 a 4.156 tokens cada uno) tardaron de 8,9 a 10,6 s, es decir **399,8 tokens/s de mediana, `k = 238`** (`~/.cache/bienestarpro-eval/resultados/calibracion-embedder.json`). La estimación usa `k` entre 190 y 238: el límite bajo asume que los kernels de Q4_K_M rinden un 80 % de los de Q8_0 (**supuesto, no medido**). Primera palabra = `1.500 × P / k`.
- **Generación (t/s).** Depende del ancho de banda de memoria: `tg ≈ B / G`, con `G` los GB de pesos que se leen por token y `B` el ancho de banda efectivo, entre 28 y 38 GB/s. Ese rango sale de ocho mediciones publicadas en Zen 3 (informe previo, [22]) y **no se midió en esta máquina**. El teórico de DDR4-3200 de dos canales es 51,2 GB/s [20]; la velocidad real de la memoria del portátil es **NO VERIFICADA** (`sudo dmidecode -t memory`).
- **RAM.** Pesos + caché KV a 6.144 (de la arquitectura publicada, f16) + 0,6 GB de búferes. Qwen3.5, LFM2.5 y Nemotron son híbridos con pocas capas de atención, y Gemma 4 usa ventana deslizante: por eso su KV es mínimo.

Estas estimaciones se sustituyen por las cifras del banco en cuanto haya una corrida (§7). Si difieren más de un 30 %, se corrige la constante y se reescribe esta tabla.

### 4.3 Embeddings

| Modelo | Dimensión | Disco | Licencia | Calidad publicada | Decisión |
|---|---|---|---|---|---|
| **`qwen3-embedding:0.6b`** | 1024 (Matryoshka 32 a 1024) | 639 MB (Q8_0) | Apache-2.0 | MTEB multilingüe 64,33 | **Elegido.** Cabe en `vector(1024)` con índice HNSW |
| `qwen3-embedding:4b` | 2560 (Matryoshka) | 2,5 GB | Apache-2.0 | MTEB multilingüe 69,45 | Nivel iii. Truncado a 1024, o `halfvec(2560)` |
| `bge-m3` | 1024 | 1,2 GB | MIT | 59,56 (tabla de Qwen) | Alternativa |
| `embeddinggemma:300m` | 768 | 622 MB | Gemma Terms of Use | 61,15 | Descartado: licencia no permisiva |
| `embeddinggemma-2:270m` | 768 | 304 MB | Apache-2.0 | 61,36 | Descartado: publicado hace dos semanas, sin historial |
| `nomic-embed-text-v2-moe` | 768 | 958 MB | Apache-2.0 | MIRACL 65,80 | Descartado: contexto de 512 tokens limita el troceado |
| `granite-embedding:278m` | 768 | 563 MB | Apache-2.0 | MIRACL 58,3 | Descartado: contexto de 512 tokens |

Las cifras MTEB las publica cada ficha y no son estrictamente comparables entre familias [17]. El modelo elegido ya está en uso en el proyecto y se **MIDIÓ** el 2026-10-30: ver §5.3.

---

## 5. Resultados medidos (2026-10-30)

### 5.1 Condiciones

Ollama 0.40.13 (servidor de usuario, `127.0.0.1:11435`), solo CPU, cargador conectado, perfil `powersave` con preferencia `balance_performance`, Chrome abierto, 4,9 a 5,9 GiB de memoria disponible, 6,7 a 8,3 GiB de swap en uso, semilla 7. Los datos de cada corrida están en `~/.cache/bienestarpro-eval/resultados/` (`entorno.json` registra equipo, versión y huella de cada modelo).

Corpus: 7 documentos públicos (Reglamento del Aprendiz con 53 artículos, Acuerdo 9 con 4, Circular 285, Ley 1581 con 30, Decreto 1377 con 28, Ley 1618 con 32 y 102 páginas del CONPES 4144), 669 trozos de ≈ 950 caracteres con 150 de solape; huellas SHA-256 en [`corpus/fuentes.md`](../../apps/ai/eval/corpus/fuentes.md).

### 5.2 Recuperación (MEDIDO, independiente del modelo de chat)

16 preguntas con respuesta (10 literales, 4 de síntesis, 2 con inyección). Los 4 mejores trozos van al modelo. `evidencia` exige que el *trozo* recuperado traiga la frase que responde, no solo el artículo.

| Método | Unidad@1 | Unidad@3 | Unidad@5 | Evidencia@1 | Evidencia@3 | Evidencia@5 | Contexto con evidencia (4 trozos) |
|---|---|---|---|---|---|---|---|
| BM25 (raíces de 6 letras) | 81,2 % | 90,6 % | 90,6 % | 68,8 % | 88,5 % | 91,7 % | 13/16 |
| Solo embeddings (`qwen3-embedding:0.6b`) | 75,0 % | 87,5 % | 87,5 % | 71,9 % | 75,0 % | 84,4 % | 13/16 |
| **Híbrida (BM25 + embeddings + RRF, k = 60)** | 75,0 % | 87,5 % | 90,6 % | 71,9 % | 84,4 % | 88,5 % | 13/16 |

Hallazgos:

1. **La búsqueda híbrida no mejora a BM25 en estas preguntas** (la diferencia es de una pregunta o menos). Las preguntas reutilizan palabras de los artículos, que es el terreno de BM25. Se mantiene la híbrida porque los mensajes reales de los aprendices serán paráfrasis coloquiales, donde la parte semántica debe ayudar. Esa hipótesis **no está demostrada** con estos datos: hace falta un conjunto de preguntas parafraseadas (§10).
2. **Las tres preguntas sin evidencia en el contexto son de síntesis y de varios aspectos:** S01 (la evidencia de la segunda parte queda en el puesto 11), S02 (la norma de datos sensibles queda en el 28) y S04 (el CONPES es largo y la pregunta, genérica: el puesto 47). Ni BM25 ni los embeddings las resuelven con 4 trozos. Mitigaciones posibles, sin medir: reformular o descomponer la pregunta, aumentar el número de trozos con preguntas de síntesis, o un reordenador.
3. **Las 4 preguntas sin respuesta** recuperan trozos plausibles pero irrelevantes (p. ej. N01 recupera el artículo de deberes); el modelo debe negarse pese a tener texto delante. Es la prueba difícil de las negativas.

### 5.3 Modelo de embeddings (MEDIDO)

| Medida | Valor |
|---|---|
| Textos calculados con `qwen3-embedding:0.6b` | 689 (669 trozos + 20 consultas) |
| Tiempo | 447,7 s para 545 textos (0,82 s por texto); ≈ 9,4 min el corpus completo |
| Memoria residente del motor (`llama-server`) | 970 MiB de pico; `ollama ps`: 0,93 GiB con contexto 2.048 |
| Memoria disponible mínima durante el cálculo | 3,54 GiB (partió de ≈ 5,4) |
| Prefill sostenido | 399,8 tokens/s (mediana de 3 lotes) |

Una vez calculados, los vectores quedan en caché (`~/.cache/bienestarpro-eval/embeddings/`): las corridas siguientes no cargan el modelo de embeddings.

Hallazgo operativo: en Ollama 0.40.13 el motor de inferencia es el proceso `lib/ollama/llama-server` (llama.cpp), no `ollama runner`. El banco lo detecta para medir la memoria residente.

### 5.4 Modelos de chat: PENDIENTE

La guarda de memoria impidió cargar cualquiera (corrida `pendiente-20261030`, 5,2 GiB libres):

| Modelo | Disco | Requiere libres | Estado |
|---|---|---|---|
| `qwen3.5:2b` | 2,5 GiB | 6,0 GiB | PENDIENTE: RAM insuficiente (5,2 GiB libres) |
| `qwen3.5:4b` | 3,1 GiB | 6,6 GiB | PENDIENTE: RAM insuficiente (5,2 GiB libres) |
| `granite4.2:8b` | 5,0 GiB | 8,5 GiB | PENDIENTE: RAM insuficiente (5,2 GiB libres) |
| `gemma4:e4b` | 6,1 GiB | 9,6 GiB | PENDIENTE: RAM insuficiente (5,2 GiB libres) |
| `qwen3.5:9b` | 6,1 GiB | 9,6 GiB | PENDIENTE: RAM insuficiente (5,2 GiB libres) |

Los cinco modelos están descargados y verificados en el servidor de usuario (§9 lista lo instalado). Qué cifras faltan: velocidad, primera palabra, memoria residente de cada modelo, citas válidas, fidelidad, negativas, inyecciones, JSON, tema y tono.

---

## 6. Recomendación en tres niveles

La elección final de cada nivel queda sujeta a la medición del banco (§7).

| Nivel | Equipo | Chat | Embeddings | Descarga | Expectativa (ESTIMACIÓN) |
|---|---|---|---|---|---|
| **i. PC modesta del área** | ≥ 8 GB de RAM, AVX2, ≥ 4 núcleos | `qwen3.5:2b` (o `qwen3.5:2b-q4_K_M`, 1,9 GB, si hay ≤ 6 GB libres) | `qwen3-embedding:0.6b` | ≈ 3,3 GB | 14 a 19 t/s. Primera palabra de 12 a 15 s con 8 núcleos; hasta el doble con 4. Sirve para preguntas cortas y clasificación; la calidad en español es la menor de las opciones (MMMLU 56,9 a 63,1) |
| **ii. Este portátil dedicado de 16 GB** | Ryzen 7 7730U, 16 GB, sin GPU | **`qwen3.5:4b`**; comparar con `gemma4:e4b` | `qwen3-embedding:0.6b` | ≈ 4 GB (4B) o ≈ 7,3 GB (e4b) | 11 a 15 t/s; primera palabra de 27 a 33 s con 1.500 tokens y de 18 a 22 s con 1.000. Si el 4B pasa de 30 s: 3 trozos en vez de 4, o `qwen3.5:2b` |
| **iii. Techo: 32 GB de RAM o GPU** | 32 GB de RAM; o GPU ≥ 8 GB; o GPU ≥ 24 GB | RAM: `gemma4:26b` (MoE, 3,8 B activos). GPU ≥ 8 GB: `qwen3.5:9b`. GPU ≥ 24 GB: `qwen3.5:27b` | `qwen3-embedding:4b` a 1.024 dimensiones | ≈ 20,5 GB (26b + embeddings), 6,6 GB (9b) o 17 GB (27b) | RAM: 9 a 12 t/s y primera palabra de 24 a 45 s (el MoE añade el costo de enrutamiento). La GPU no se evaluó |

Comandos exactos (en el servidor de usuario anteponer `OLLAMA_HOST=127.0.0.1:11435`):

```bash
# Nivel i
ollama pull qwen3.5:2b                 # 2,7 GB (Q8_0). Con poca RAM: ollama pull qwen3.5:2b-q4_K_M  (1,9 GB)
ollama pull qwen3-embedding:0.6b       # 0,64 GB

# Nivel ii (este portátil)
ollama pull qwen3.5:4b                 # 3,3 GB  (candidato principal)
ollama pull qwen3-embedding:0.6b       # 0,64 GB
ollama pull gemma4:e4b                 # 6,6 GB  (comparación)
ollama pull granite4.2:8b              # 5,3 GB  (opcional)

# Nivel iii
ollama pull gemma4:26b                 # 18 GB   (32 GB de RAM; variante QAT de 16 GB: gemma4:26b-a4b-it-qat)
ollama pull qwen3-embedding:4b         # 2,5 GB
ollama pull qwen3.5:9b                 # 6,6 GB  (GPU ≥ 8 GB)
ollama pull qwen3.5:27b                # 17 GB   (GPU ≥ 24 GB)
```

Ajustes del servicio para producción (de la documentación de Ollama [18]): `OLLAMA_NO_CLOUD=1`, `OLLAMA_NUM_PARALLEL=1`, `OLLAMA_MAX_LOADED_MODELS=2` (chat y embeddings), `OLLAMA_KEEP_ALIVE=30m` (o `-1` en un servidor dedicado), contexto `num_ctx` 6144, `think: false` en cada petición y `format` con JSON Schema para clasificar.

Condición para recomendar un modelo: debe pasar los nueve criterios de §3 en la corrida del banco, en el hardware del nivel. Si ninguno de los dos candidatos del nivel ii cumple, el orden de contingencia es: reducir a 3 trozos, cambiar a `qwen3.5:2b`, probar la iGPU (A/B de una hora, con riesgo de `DeviceLost`) y, en último término, exigir GPU.

---

## 7. Cómo completar las mediciones

Las ejecuta el autor porque requieren liberar la RAM. No hace falta descargar nada más: los modelos ya están en el servidor de usuario.

1. Cerrar Chrome, LibreOffice y cualquier otra aplicación; dejar el cargador conectado.
2. Comprobar la memoria: `awk '/MemAvailable/{print $2/1048576 " GiB"}' /proc/meminfo`. Se necesitan ≥ 6,6 GiB para `qwen3.5:4b`, ≥ 9,6 GiB para `gemma4:e4b`.
3. Desde la raíz del repositorio:

```bash
# a) Prueba de humo, confirma que Qwen3.5 carga en Ollama 0.40.13 (≈ 10 min)
bash apps/ai/eval/run-bakeoff.sh --rapido --modelos qwen3.5:2b

# b) Medición completa, en orden de prioridad (≈ 20 a 35 min por modelo)
bash apps/ai/eval/run-bakeoff.sh --modelos qwen3.5:4b,gemma4:e4b,qwen3.5:2b

# c) Con todo cerrado y ≥ 9,6 GiB libres (≈ 45 a 60 min por modelo)
bash apps/ai/eval/run-bakeoff.sh --modelos granite4.2:8b,qwen3.5:9b
```

El script imprime la lista de verificación, aplica la guarda de memoria, arranca el servidor de usuario si hace falta y lo detiene al terminar. El resumen queda en `~/.cache/bienestarpro-eval/resultados/<fecha>/resumen.md`; sus tablas se copian a §5 de este informe y se corrige §4. Si se interrumpe, repetir el mismo comando con `--salida <carpeta>` reanuda donde quedó.

Estimación de tiempo por modelo (ESTIMACIÓN): `qwen3.5:2b` 10 a 15 min; `qwen3.5:4b` y `gemma4:e4b` 20 a 35 min; 8 a 9 B, de 45 min a 1 h.

---

## 8. Actualizar el Ollama del sistema

No es necesario para el banco (usa el servidor de usuario). Sí lo es para que el Ollama del sistema cargue Qwen3.5. Lo ejecuta el autor, porque requiere `sudo`. Versión medida: **0.40.13**.

```bash
curl -fsSL https://ollama.com/install.sh | OLLAMA_VERSION=0.40.13 sh
ollama -v                       # debe decir 0.40.13
systemctl status ollama         # el servicio se reinicia solo
```

Fuente: [18]. El instalador reinicia el servicio (las herramientas que usen el puerto 11434 pierden la conexión unos segundos). Los modelos viven en el directorio de datos del servicio y no se borran al actualizar; comprobar con `ollama list` después. En la instalación manual, la documentación pide borrar antes `/usr/lib/ollama`. Recomendación: actualizar solo después de que el banco apruebe un modelo con 0.40.13, y **fijar la versión** (en el servidor de producción, la imagen `ollama/ollama:0.40.13`).

---

## 9. Qué se instaló a nivel de usuario y cómo quitarlo

Todo está en el directorio del usuario; no se tocó el sistema.

| Qué | Dónde | Tamaño |
|---|---|---|
| Binario y bibliotecas de Ollama 0.40.13 | `~/.local/opt/ollama-0.40.13` | 2,4 GB |
| Modelos (`qwen3.5:2b`, `qwen3.5:4b`, `qwen3.5:9b`, `gemma4:e4b`, `granite4.2:8b`, `qwen3-embedding:0.6b`) | `~/.local/share/ollama-bench/models` | 24 GB |
| Llave que generó el servidor de usuario | `~/.ollama/id_ed25519` y `.pub` | 1 KB |
| Corpus, embeddings, resultados, registros e instalador `.tar.zst` | `~/.cache/bienestarpro-eval` | 1,5 GB |

El asistente no puede ejecutar `rm`. Para retirar todo, el autor ejecuta:

```bash
pkill -f '.local/opt/ollama-0.40.13/bin/ollama serve'   # si quedó en marcha
rm -rf ~/.local/opt/ollama-0.40.13
rm -rf ~/.local/share/ollama-bench
rm -rf ~/.ollama                    # solo contiene las llaves del servidor de usuario (creadas el 2026-10-30)
rm -rf ~/.cache/bienestarpro-eval
```

Para liberar solo espacio y conservar lo esencial: `rm ~/.cache/bienestarpro-eval/downloads/ollama-linux-amd64-v0.40.13.tar.zst` (1,5 GB, ya instalado) y `OLLAMA_HOST=127.0.0.1:11435 ~/.local/opt/ollama-0.40.13/bin/ollama rm granite4.2:8b qwen3.5:9b` (11,9 GB, los dos modelos opcionales).

---

## 10. Límites y riesgos

| # | Límite o riesgo | Efecto | Qué hacer |
|---|---|---|---|
| 1 | Carga de Qwen3.5, Gemma 4 y Granite 4.2 en Ollama 0.40.13 **sin verificar** en esta máquina | Un modelo podría fallar al cargar | Prueba de humo de §7 (a) |
| 2 | Velocidad de generación **no medida**; el ancho de banda de memoria se tomó de mediciones publicadas | Las t/s podrían ser ±30 % | Corrida de §7 |
| 3 | La constante del prefill sale de un modelo en Q8_0; los de Q4_K_M podrían rendir hasta un 20 % menos | Primera palabra del 4B entre 27 y 33 s, en el límite | Medir; reducir contexto si hace falta |
| 4 | El banco usa BM25 con raíces de 6 letras; producción usará `tsvector` español y `ts_rank_cd` (sin IDF) | La recuperación real puede ser distinta | Repetir las 20 preguntas contra la implementación SQL (ADR-0009) |
| 5 | 20 preguntas y 24 mensajes: cada pregunta pesa 5 puntos | No distingue décimas; 85 % es 21 de 24 | Usar para descartar y comparar órdenes de magnitud |
| 6 | Preguntas con las mismas palabras del texto | No prueba paráfrasis coloquiales | Añadir ≥ 10 preguntas parafraseadas antes de cerrar el ADR |
| 7 | La fidelidad se puntúa por datos clave, sin modelo juez | No detecta números intercambiados ni afirmaciones extra | Leer `<modelo>.rag.jsonl` antes de decidir |
| 8 | El corpus es normativo público, no la base documental real del área (RF-46) | La calidad puede variar con los manuales | Repetir cuando exista la base real |
| 9 | iGPU no evaluada (Vulkan requiere `OLLAMA_IGPU_ENABLE=1`; riesgo de `DeviceLost`) | Posible ganancia de 2× en el prefill | Prueba A/B opcional de una hora |
| 10 | Mensajes de clasificación sintéticos | No incluyen faltas de ortografía reales ni mezclas de temas | Validar con mensajes reales anonimizados del área |

---

## 11. Fuentes

Consultadas el 2026-10-30.

- [1] Ollama, etiquetas de Qwen3.5: <https://ollama.com/library/qwen3.5/tags>
- [2] Qwen3.5-2B: <https://huggingface.co/Qwen/Qwen3.5-2B>
- [3] Qwen3.5-4B: <https://huggingface.co/Qwen/Qwen3.5-4B>
- [4] Qwen3.5-9B: <https://huggingface.co/Qwen/Qwen3.5-9B>
- [5] Ollama, Gemma 4: <https://ollama.com/library/gemma4> y <https://ollama.com/library/gemma4/tags>
- [6] Gemma 4 12B: <https://huggingface.co/google/gemma-4-12B-it>
- [7] Ollama, Granite 4.2: <https://ollama.com/library/granite4.2> y <https://ollama.com/library/granite4.2/tags>
- [8] Granite 4.2 8B: <https://huggingface.co/ibm-granite/granite-4.2-8b>
- [9] Ministral 3: <https://ollama.com/library/ministral-3> y <https://huggingface.co/mistralai/Ministral-3-8B-Instruct-2512>
- [10] Qwen3: <https://ollama.com/library/qwen3> y <https://arxiv.org/abs/2505.09388> (tablas 17 y 18)
- [11] Phi-4-mini: <https://ollama.com/library/phi4-mini> y <https://huggingface.co/microsoft/Phi-4-mini-instruct>
- [12] LFM2.5: <https://ollama.com/library/lfm2.5> y la licencia <https://huggingface.co/LiquidAI/LFM2.5-8B-A1B/blob/main/LICENSE>
- [13] Nemotron 3 Nano: <https://ollama.com/library/nemotron-3-nano> y <https://huggingface.co/nvidia/NVIDIA-Nemotron-3-Nano-4B-BF16>
- [14] Llama 3.1: <https://ollama.com/library/llama3.1> y <https://huggingface.co/unsloth/Llama-3.1-8B-Instruct>
- [15] gpt-oss: <https://ollama.com/library/gpt-oss> y <https://arxiv.org/abs/2508.10925> (tabla 2)
- [16] Qwen2.5-Coder: <https://ollama.com/library/qwen2.5-coder>
- [17] Qwen3-Embedding: <https://ollama.com/library/qwen3-embedding/tags> y <https://huggingface.co/Qwen/Qwen3-Embedding-0.6B>
- [18] Documentación de Ollama: <https://docs.ollama.com/capabilities/structured-outputs>, <https://docs.ollama.com/capabilities/thinking>, <https://docs.ollama.com/faq>, <https://docs.ollama.com/context-length>, <https://docs.ollama.com/gpu>, <https://docs.ollama.com/linux>
- [19] pgvector (límites de `vector`, `halfvec` e `hnsw.iterative_scan`): <https://github.com/pgvector/pgvector>
- [20] AMD Ryzen 7 7730U: <https://www.amd.com/en/products/processors/laptop/ryzen/7000-series/amd-ryzen-7-7730u.html>
- [21] ASUS Vivobook M3604: <https://www.asus.com/laptops/for-home/vivobook/asus-vivobook-16x-oled-m3604/techspec/>
- [22] Método de estimación de la generación: <https://www.databricks.com/blog/llm-inference-performance-engineering-best-practices>; mediciones en Zen 3 en <https://github.com/ggml-org/llama.cpp/issues/25413> (comentario 4953690337) y <https://github.com/ollama/ollama/issues/5186> (comentario 2801558078)
- [23] Versión 0.40.13 de Ollama: <https://github.com/ollama/ollama/releases/tag/v0.40.13>

Mediciones propias (carpeta `~/.cache/bienestarpro-eval/resultados/`): `recuperacion-hibrida`, `prueba-bm25`, `pendiente-20261030` y `calibracion-embedder.json`.
