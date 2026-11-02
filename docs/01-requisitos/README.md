# Requisitos — BienestarPro (índice general)

Documentos de la Fase 1 (ingeniería de requisitos) del proyecto. **Las cifras de requisitos (módulos, RF, CU, HU, RNF) se leen solo en `01-ers-borrador-v0.1.md`, §11**; los demás documentos las citan o remiten allí.

## Documentos

| Orden | Documento | Contenido | Versión |
|---|---|---|---|
| 00 | [`00-matriz-trazabilidad-inicial.md`](./00-matriz-trazabilidad-inicial.md) | Discovery → requisito candidato: procesos AS-IS, dolor, evidencia requerida y reglas de oro | v0.3 |
| 01 | [`01-ers-borrador-v0.1.md`](./01-ers-borrador-v0.1.md) | ERS: alcance, actores, RF, RNF, reglas de negocio, trazabilidad RF → CU y conteo único de cifras (el archivo conserva su nombre original) | v0.3 |
| 02 | [`02-casos-de-uso.md`](./02-casos-de-uso.md) | Casos de uso: actores, precondiciones, flujo principal numerado, flujos alternos, excepciones y postcondiciones | v0.3 |
| 03 | [`03-historias-usuario.md`](./03-historias-usuario.md) | Historias de usuario INVEST con criterios de aceptación en Gherkin | v0.3 |
| 04 | [`04-diagrama-casos-de-uso.md`](./04-diagrama-casos-de-uso.md) | Diagramas UML de casos de uso (PlantUML) y relaciones `include` y `extend` | v0.3 |
| 05 | [`05-matriz-trazabilidad.md`](./05-matriz-trazabilidad.md) | RF ↔ CU ↔ HU ↔ criterio de aceptación ↔ prueba ↔ evidencia ↔ estado de implementación | v0.1 |
| — | [`assets/`](./assets/) | Fuentes `.puml` y SVG de los diagramas (de la v0.2; ver `04-diagrama-casos-de-uso.md`, §5) | v0.2 |

## Identificadores

Los identificadores son únicos, estables y **no se renumeran ni se reutilizan**. Siguen la numeración de dos dígitos del proyecto.

| Prefijo | Qué identifica | Se define en |
|---|---|---|
| `M` | Módulo del producto (M1 a M11) | ERS §2 |
| `RF-NN` | Requisito funcional | ERS §4 |
| `RNF-NN` | Requisito no funcional | ERS §5 |
| `RN-NN` | Regla de negocio | ERS §6 |
| `CU-NN` | Caso de uso (con `FA-n` flujos alternos y `EX-n` excepciones) | Casos de uso |
| `HU-NN` | Historia de usuario | Historias de usuario |
| `HU-NN.k` | Criterio de aceptación `k` (Gherkin) de la historia `HU-NN` | Historias de usuario |

## Cadena de trazabilidad

`RF` → `CU` → `HU` → criterio de aceptación `HU-NN.k` → prueba (spec e `it`) → evidencia (`docs/04-construccion/evidencias/`) → estado de implementación (OK, PARCIAL o FALTA). Se mantiene en `05-matriz-trazabilidad.md`. Regla de consistencia: ningún requisito sin prueba asociada (existente o prevista).

## Cómo recalcular las cifras

Las cifras del ERS §11 se obtienen contando los encabezados de cada archivo:

```bash
grep -c '^### RF-'  docs/01-requisitos/01-ers-borrador-v0.1.md
grep -c '^### RNF-' docs/01-requisitos/01-ers-borrador-v0.1.md
grep -c '^| RN-'    docs/01-requisitos/01-ers-borrador-v0.1.md
grep -c '^### CU-'  docs/01-requisitos/02-casos-de-uso.md
grep -c '^### HU-'  docs/01-requisitos/03-historias-usuario.md
```

## Reglas de mantenimiento

1. Un cambio de alcance se documenta primero en `docs/adr/` y después en estos documentos.
2. Todo requisito nuevo continúa la numeración; los retirados se registran en el ERS §10 con su título original y su motivo, sin borrarlos.
3. Cuando cambie el ERS (RF, CU asociados o RNF), se actualizan en el mismo cambio los casos de uso, las historias y `05-matriz-trazabilidad.md`.
4. Las skills SENA del entorno validan contra una matriz de otro proyecto (AgroConnect) y no aplican a BienestarPro; de ellas solo se conservan las plantillas, el naming y las reglas de trazabilidad (ver la salvedad del ERS).
