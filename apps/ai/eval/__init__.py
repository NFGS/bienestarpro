"""Banco de pruebas (bake-off) de la IA Local de BienestarPro (M11).

Mide, con el mismo corpus y las mismas preguntas, qué modelo de Ollama responde
mejor y más rápido en el hardware real del área. Solo usa la biblioteca
estándar de Python para no tocar ``requirements*.txt`` ni la CI del sidecar.

Módulos (las funciones puras tienen pruebas en ``apps/ai/tests/test_eval_*.py``):

- ``htmltext``: HTML -> texto plano (excluye notas editoriales y jurisprudencia).
- ``textproc``: normalización, tokenización y troceado por artículos o páginas.
- ``retrieval``: BM25 simple, similitud coseno y fusión RRF.
- ``indice``: índice híbrido en memoria y caché de embeddings en disco.
- ``citations``: extracción y validación estricta de citas ``[n]`` y detección de
  «NO ENCONTRADO».
- ``scoring``: métricas (recall@k, fidelidad, negativas, inyección, JSON,
  exactitud de tema y tono, percentiles).
- ``dataset``: carga de ``preguntas.jsonl`` y ``mensajes.jsonl`` y verificación de
  la referencia de oro contra el corpus descargado.
- ``prompts``: mensajes de sistema y de usuario del RAG y de la clasificación.
- ``resultados``: evaluación de cada respuesta, agregación por modelo, criterios
  de aceptación y tablas Markdown.
- ``sysprobe``: lectura de memoria (``/proc/meminfo``) y del proceso de Ollama.
- ``ollama_api``: cliente HTTP mínimo de Ollama (``urllib``).
- ``fetch_corpus``: descarga y extrae a texto los documentos públicos.
- ``run_bakeoff``: orquesta todo y escribe los resultados.

Uso rápido: ver ``apps/ai/eval/README.md``.
"""
