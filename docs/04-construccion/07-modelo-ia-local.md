# Modelo de IA local para el piloto

## Decisión recomendada

Mantener **`qwen3.5:4b` en Q4_K_M** como modelo por defecto del sidecar y reservar modelos
mayores para pruebas controladas. En un portátil de 16 GB, el 4B es el mejor equilibrio entre
calidad, latencia y espacio para PostgreSQL, Redis, API, navegador y sistema operativo.

## Requisitos del 4B

| Recurso | Estimación |
|---|---|
| Peso del modelo Q4 | 2.7–4.0 GB |
| Caché KV con contexto 8K | 1–2 GB adicionales |
| RAM total recomendada | 6–8 GB libres para Ollama |
| Disco | ~5 GB incluyendo descarga y overhead |
| CPU | 8 hilos recientes; GPU integrada ayuda, no es obligatoria |

Configuración segura para 16 GB:

```bash
OLLAMA_MAX_LOADED_MODELS=1
OLLAMA_NUM_PARALLEL=1
OLLAMA_CONTEXT_LENGTH=8192
OLLAMA_FLASH_ATTENTION=1
```

No conviene usar los 16 GB completos: el sistema, PostgreSQL, Redis, Chromium y el sidecar
también compiten por memoria. Si se necesita más contexto, subir a 16K antes que cambiar a un
modelo más grande.

## Alternativas evaluadas

| Modelo | Peso Q4 aprox. | Ventaja | Cuándo usarlo |
|---|---|---|---|
| **Qwen3.5 4B** | 2.7–4.0 GB | Mejor instrucción/calidad por GB; Apache 2.0; 256K contexto | Predeterminado del piloto |
| **Qwen3.5 9B** | 6.6–7.6 GB | Mejor razonamiento y redacción | Si sobran 8 GB y se acepta menor velocidad |
| **Gemma 4 E4B** | 4–7 GB | Multimodal, buena seguridad | Si se necesitan imágenes |
| **Phi-4 Mini 3.8B** | ~2.5 GB | Más rápido y liviano | Equipos de 8 GB o CPU débil |
| **Qwen3.5 2B** | 2.7–3.1 GB | Muy rápido | Clasificación y respuestas cortas |

Para el corpus normativo y la redacción de informes del piloto, **Qwen3.5 4B** es suficiente.
El 9B solo se justifica si se mide una mejora real en las preguntas del área; no debe adoptarse
solo por tamaño.

## Qué probar antes de cambiar

1. 20 preguntas reales del corpus con respuestas esperadas.
2. Tiempo de primera respuesta y tokens/segundo en el portátil.
3. RAM pico con PostgreSQL, Redis y navegador abiertos.
4. Tasa de citas correctas y de rechazo cuando no hay evidencia.
5. Consumo eléctrico/ventilador en sesiones de 30 minutos.

## Referencias

- Ollama, biblioteca de modelos: <https://ollama.com/library>
- Guía comparativa de modelos pequeños 2026: <https://www.promptquorum.com/local-llms/small-local-llm-models>
- Guía de modelos Qwen locales: <https://insiderllm.com/guides/qwen-models-guide>
- Prueba comparativa 4B en 16 GB: <https://note.com/hacklog_stealth/n/n90637e37b463>

Las cifras de terceros son orientativas; la decisión final debe basarse en la medición local.
