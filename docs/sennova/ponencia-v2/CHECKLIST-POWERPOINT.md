# Prueba manual en PowerPoint —Ponencia GC-F-004 v3

Este entorno (Linux) no tiene PowerPoint, así que **la apertura real en el equipo del
encuentro es el único control que no se puede automatizar**. Todo lo que un visor
puede llegar a rechazar ya está verificado por partida doble (ver «Qué ya está
verificado» más abajo); lo que queda es confirmar el comportamiento de reproducción,
que depende del códec y de la configuración del equipo.

## Qué hacer

1. Copiar **los dos** archivos a un pendrive o al equipo que se usará en el encuentro:
   - `Ponencia - Encuentro de Investigación 2026 | BienestarPro (SENA GC-F-004 v3).pptx`
   - `Ponencia - Encuentro de Investigación 2026 | BienestarPro (SENA GC-F-004 v3) (sin animaciones).pptx`
2. Abrir el primero (con animaciones) en PowerPoint. **No debe aparecer ningún aviso
   de «se detectaron problemas… se reparará»**. Si aparece, abortar y usar el segundo.
3. Ejecutar la prueba de la tabla siguiente.
4. Repite la prueba con el segundo archivo solo si el primero dio problemas.

## Prueba por diapositiva (archivo con animaciones)

| # | Qué comprobar | Resultado esperado |
|---|---|---|
| 1 | Portada | El video de portada arranca **solo**, sin clic, al entrar en la diapositiva |
| 2 | Problema | El video «caos → sistema» arranca solo |
| 8 | Diagnóstico inicial | El video V7 arranca solo; el panel de la derecha se lee completo |
| 9 | Arquitectura | El video del flujo de datos arranca solo |
| 11 | IA Local | El video de la demo arranca solo; el texto «IA Local» no está en cian ni sobre fondo navy |
| 14 | Resultados parciales | Las seis cifras se leen bien: **9 · 34 · 30 · 31 · 12 · 14**; el video de las cifras arranca solo |
| 18 | Cierre | El video de cierre se reproduce y el logo y el pie son legibles |
| Todas | Notas del orador | En vista «Presentador», cada diapositiva tiene su guion completo |
| Todas | Bibliografía (17) | Las 20 referencias caben y ninguna queda cortada |

## Si un video no arranca

Es el único riesgo real de la presentación, y **no afecta a la entrega**: el video
falla por el códec del equipo (falta H.264) o por la política de «reproducción
automática» del equipo, no por el archivo.

Plan B, en este orden:

1. **Usar la variante «sin animaciones»**: los videos siguen incrustados, solo se
   quitan las transiciones de panel. Es la salida segura.
2. Si aun así falla en el equipo del encuentro, exportar el video suelto con
   `ffmpeg` y reproducirlo desde el sistema operativo, o sustituirlo por una
   captura estática (el póster de cada video es un fotograma real de la pieza, así
   que la diapositiva no se ve rota).

## Qué ya está verificado (no hace falta revisarlo)

| Control | Herramienta | Resultado |
|---|---|---|
| El paquete abre sin pedir reparación | `auditar_apertura.py` | 277 relaciones resueltas · 138 medios íntegros · 0 IDs duplicados · 18 diapositivas |
| Esquema OOXML válido | validador de la skill `pptx` | 0 errores en ambas variantes |
| Apertura por un segundo visor | LibreOffice headless → PDF | 18 páginas en 16:9 en ambas variantes |
| Los videos se muestran (póster) | comparación póster ↔ fotogramas | Los 7 pósteres son fotogramas reales (Δ < 1) |
| Estructura y animaciones | `verify.py` (11 puertas) | 18 diapositivas · 7 videos · 17 con animaciones · notas en todas |
| Autoplay configurado | inspección del árbol de tiempos | `p:cmd playFrom(0.0)` + `p:video/p:cMediaNode` en las 7 diapositivas con video |
| Contenido, cifras y contraste | `verify.py` (11 puertas) | 0 fallos, 0 avisos |

## Criterio de decisión

- **Todo bien** → se presenta con la variante con animaciones.
- **Falla un video** → se presenta con la variante «sin animaciones».
- **Aparece el aviso de reparación** → no se presenta ese archivo; se usa la otra
  variante y se avisa al líder del semillero.

## Firma del ADR-0018 (en la sesión, antes de proyectar)

El ADR-0018 queda «Aceptada (pendiente de firma)» hasta que el líder del semillero firme
en la presentación. Es un paso de la sesión, no una tarea posterior:

1. Proyectar la diapositiva 14 (resultados parciales), donde se enuncia el alcance.
2. Firmar el ADR-0018: nombre, rol y fecha.
3. Registrar la firma en la documentación con un solo comando:

```bash
python3 docs/adr/firmar_adr_0018.py --nombre "Nombre completo" --fecha AAAA-MM-DD
```

El script cambia el estado del ADR a «Aceptada y firmada», rellena la fila del bloque
«Aprobación» y propaga el cambio a la fila y a la bitácora del índice
`docs/adr/README.md`. Después se revisa y se commitea:

```bash
git diff docs/adr/
git add docs/adr && git commit -m "docs(adr): registra la firma del ADR-0018"
```

El script es idempotente: si el ADR ya está firmado, no hace nada.
