# 08 — Decisión de alcance: 11 módulos (2026-11-02)

El autor aprobó presentar el **producto completo**: 11 módulos y las cifras vigentes del ERS v0.3.
Esta decisión reemplaza el corte histórico de 9 módulos de la ponencia v3 para la siguiente
reconstrucción editorial. No cambia el código ni los requisitos.

## Cifras oficiales de la ponencia v4

| Cifra | Valor |
|---|---|
| Módulos | **11** |
| Requisitos funcionales | **57** |
| Casos de uso | **53** |
| Historias de usuario | **57** |
| Requisitos no funcionales | **14** |
| ADR redactados | **18** |

## Módulos

1. Administración (M4)
2. Fichas por jornada (M9)
3. Notificaciones (M2)
4. Contactos de emergencia (M10)
5. Noticias y campañas (M6)
6. Encuestas (M7)
7. Reuniones y agenda (M8)
8. Informes (M5)
9. IA Local (M11)
10. Servicio de alimentación (M1)
11. Control de equipos portátiles (M3)

M1 y M3 son módulos del producto, activables por centro y posteriores al MVP. El piloto y la
evaluación de la investigación siguen cubriendo el Centro de Comercio y Turismo y no evalúan M1 ni
M3; esa distinción debe quedar visible en las notas del ponente.

## Cambios obligatorios antes de generar la v4

1. `00-hechos-y-alcance.md`: sustituir el corte de 9 por 11 y las cifras 34/30/31/12 por
   57/53/57/14.
2. `01-guion-diapositivas.md`: actualizar módulos, cifras, pie de la lámina 9 y notas.
3. `P9-modulos.html`: pasar de rejilla 3×3 a 11 tarjetas (4×3 con leyenda) y ajustar el texto
   alternativo.
4. `V2-caos-a-sistema.js`: 11 mosaicos y nueva geometría de hilos.
5. `V5-cifras.html` y `V5-cifras.js`: 11 · 57 · 53 · 57 · 14 · 14 y nuevos contadores.
6. `notes_v3.py` o su sucesor: cifras con palabras y matiz MVP/evaluación.
7. Diagramas de casos de uso: regenerar con 11 módulos y 53 CU; no ejecutar `gen_dcu.py` con la
   lista de 9.
8. Póster y `.docx`: actualizar cifras y retirar la afirmación de que el producto tiene 9 módulos.
9. Verificadores: actualizar expectativas y ejecutar los tres gates.
10. Preservar la base manual `BASE-usuario-ajustada-20261027.pptx`; no regenerar desde cero.

## Regla de comunicación

No decir «el producto tiene nueve módulos». Decir: «el producto tiene once módulos; el piloto y la
evaluación cubren los nueve del MVP». Las cifras 57/53/57/14 incluyen M1 y M3; si se muestra el
subtotal del MVP, debe rotularse como tal y no mezclarse con el total.
