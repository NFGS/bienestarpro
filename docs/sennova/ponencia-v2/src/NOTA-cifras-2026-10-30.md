> **Documento histórico.** Describe el corte de 9 módulos del 2026-10-30. La ponencia vigente es la v4: 11 módulos, 57 RF, 53 CU, 57 HU, 14 RNF y 18 ADR. No usar estas cifras para la presentación.

# Nota sobre las cifras de la ponencia: corte del 2026-10-28 frente al repositorio del 2026-10-30

**Estado:** Vigente. Nota informativa. No modifica la ponencia (entregable del autor) ni ningún otro archivo de esta carpeta.

**Fecha:** 2026-10-30

## 1. Qué muestra la ponencia y por qué sigue siendo cierto

La ponencia GC-F-004 v3, el video de cifras (V5) y las notas del orador de la diapositiva 14 muestran **9 módulos · 34 RF · 30 CU · 31 HU · 12 RNF · 14 ADR**. Son el **corte del 2026-10-28**. Coinciden con el repositorio en el commit `875dbd2` (ERS v0.2 con 34 RF y 12 RNF, 30 casos de uso, 31 historias de usuario y 14 ADR redactados), así que **siguen siendo ciertas para ese corte** y no se corrigen.

Para comprobarlo:

```bash
git show 875dbd2:docs/01-requisitos/01-ers-borrador-v0.1.md | grep -c '^### RF-'    # 34
git show 875dbd2:docs/01-requisitos/01-ers-borrador-v0.1.md | grep -c '^### RNF-'   # 12
git show 875dbd2:docs/01-requisitos/02-casos-de-uso.md      | grep -c '^### CU-'    # 30
git show 875dbd2:docs/01-requisitos/03-historias-usuario.md | grep -c '^### HU-'    # 31
```

## 2. Qué cambió después

| Cifra | Ponencia v3 (corte 2026-10-28) | MVP hoy | Producto completo hoy |
|---|---|---|---|
| Módulos | 9 | 9 | 11 |
| Requisitos funcionales (RF) | 34 | 36 | 57 |
| Casos de uso (CU) | 30 | 35 | 53 |
| Historias de usuario (HU) | 31 | 36 | 57 |
| Requisitos no funcionales (RNF) | 12 | 14 | 14 |
| ADR redactados | 14 | — | 17 (de 20 numerados) |

Las cifras vigentes se leen en el [ERS v0.3, §11](../../../01-requisitos/01-ers-borrador-v0.1.md) (requisitos) y en el [índice de ADR](../../../adr/README.md) (decisiones); esta tabla es una copia del 2026-10-30 y no la reemplaza. Para recalcularlas: [`docs/01-requisitos/README.md`](../../../01-requisitos/README.md), sección «Cómo recalcular las cifras».

- **El repositorio avanzó.** Los requisitos pasaron a la v0.3 ([ADR-0019](../../../adr/ADR-0019-alcance-regional-y-modulos-activables.md)). La diferencia del MVP frente al corte son RF-47 y RF-48 (+2), CU-41 a CU-45 (+5), HU-44 a HU-48 (+5) y RNF-13 y RNF-14 (+2). Además, M1 recuperó sus requisitos y M3 recibió RF-49 a RF-57, que son hipótesis por confirmar.
- **El producto tiene 11 módulos por decisión de alcance** (ADR-0019): sirve a toda la Regional Quindío, y M1 (servicio de alimentación) y M3 (control de equipos) son módulos opcionales posteriores al MVP, inactivos por defecto.
- **La ponencia muestra 9 por decisión estratégica de presentación del autor.** Esos nueve son el MVP y lo que evalúa la investigación. Para comparar con la ponencia se usa la columna «MVP hoy», nunca el total.
- **Condición de ADR-0019:** ningún documento debe afirmar que el producto tiene solo nueve módulos. Si el jurado pregunta por la diferencia: «El piloto y la evaluación cubren nueve módulos; el producto incluye además dos módulos opcionales, fuera del alcance de la evaluación».

## 3. Verificadores que fallan hoy (es lo esperado)

Se ejecutaron el 2026-10-30 con el repositorio en su estado actual. Solo leen archivos.

| Script | Resultado | Motivo |
|---|---|---|
| `requisitos/verificar_cifras.py` | 5 fallos | Espera 34 RF · 12 RNF · 30 CU · 31 HU y 9 módulos en `SPEC.md` §2 y en el ERS. Hoy hay 57 · 14 · 53 · 57 y 11 módulos (también declarados en `docs/00-discovery/06-acta-hallazgos.md`). |
| `requisitos/verificar_coherencia.py` | 32 fallos | 5 por las mismas cifras y por esperar 14 ADR (hoy hay 17 archivos). 27 porque su regla [1] trata «refrigerio», «cafetería», «portería», «vigilante», «portátil» y «kiosco» como términos de módulos fuera de alcance, y desde ADR-0019 son legítimos en `SPEC.md`, `README.md`, el ERS y la arquitectura (M1 y M3 son módulos opcionales). |

Los documentos no están mal: los scripts codifican el corte anterior. No se corrigen aquí.

## 4. Scripts que NO deben ejecutarse

Los tres llevan datos fijos de la v0.2 y reescribirían documentos de `docs/01-requisitos/` con ese contenido:

- `requisitos/fix_dcu.py` reescribe en el lugar `04-diagrama-casos-de-uso.md` (encabezado, totales «30 CU» y bloques PlantUML) y regenera los `.puml` y `.svg` de `docs/01-requisitos/assets/`.
- `requisitos/fix_historias.py` reescribe `03-historias-usuario.md`: retira las HU de M1 y reconstruye la tabla de puntos con los valores de la v0.2 (31 HU · 108 puntos). Hoy se detendría en su guarda «HU-40 ya existe» sin escribir, pero esa guarda no es una protección pensada para esto (conclusión por lectura del código; no se ejecutó).
- `requisitos/gen_dcu.py` solo conoce los nueve módulos del MVP: sobrescribe los `.puml` y `.svg` de `assets/` con diagramas sin los casos de uso de M1 ni de M3.

Además, `requisitos/fix_ponester_docx.py` reescribe el póster y el proyecto `.docx` del autor con el texto del corte (34 · 30 · 31 · 12 · 14). No ejecutarlo sin revisar.

## 5. Qué actualizar si algún día se reconstruye la ponencia

1. **Decidir con el autor qué cifras se muestran.** Lo coherente con «nueve módulos» es el subtotal del MVP (9 · 36 · 35 · 36 · 14, ERS §11) y el conteo de ADR leído el día de la reconstrucción.
2. **Video de cifras.** `src/video/V5-cifras.js` (valores `n:`) y el `aria-label` de `src/video/V5-cifras.html`; volver a renderizar `build/video/V5-cifras.mp4` y `V5-cifras-poster.png`.
3. **Notas del orador de la diapositiva 14.** `src/assemble_v3/notes_v3.py` (cifras escritas con palabras) y su comprobación en `src/assemble_v3/verify.py` (frases y lectura OCR de las seis cifras).
4. **Pie de la lámina 9** (conteo de ADR): debe decir el conteo vigente.
5. **Textos de apoyo con las cifras del corte.** `05-alcance-documental-v2.md`, `06-guia-estudio-ponente.md`, `07-glosario-ponente.md` y [`CHECKLIST-POWERPOINT.md`](../CHECKLIST-POWERPOINT.md). `00-hechos-y-alcance.md` §4 conserva un corte aún anterior (2026-10-26: 30 RF · 26 CU · 27 HU · 12 RNF · 13 ADR); el README de la carpeta lo llama «fuente de verdad», y para las cifras de requisitos la fuente es el ERS §11.
6. **Póster y proyecto `.docx`** (entregables del autor, en la raíz del repositorio). Su texto con las cifras vive en `requisitos/fix_ponester_docx.py`.
7. **Verificadores.** En `verificar_cifras.py`: valores esperados, número de módulos de `SPEC.md` §2 (hoy 11 filas; contar solo las del MVP), conjuntos `ESPERADO` y `ADMITIDOS` y la lista `VIGENTES`. En `verificar_coherencia.py`: valores esperados y la regla [1], para que los términos de M1 y M3 sean válidos en las secciones de módulos opcionales.
