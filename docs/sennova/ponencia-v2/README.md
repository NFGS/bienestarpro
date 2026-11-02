# Ponencia GC-F-004 v4 — fuentes y verificación

Este directorio contiene **todo lo necesario para regenerar, verificar y auditar** la
presentación del Semillero de investigación E-QUID para el Encuentro de Investigación
(SENA, plantilla GC-F-004). Los entregables pesados (`.pptx`, `.docx`) viven en la raíz
del repositorio y no se versionan; lo que se versiona es su procedural.

## Estructura

| Ruta | Contenido |
|---|---|
| `src/00-hechos-y-alcance.md` | Hechos verificados, alcance vigente y cifras oficiales. **Fuente de verdad.** |
| `src/01-guion-diapositivas.md` | Guion literal de las 18 diapositivas (texto y notas del orador). |
| `src/02-direccion-de-arte.md` | Dirección de arte: paleta, tipografía, contraste, plantillas. |
| `src/03-ajustes-lider-semillero.md` | Los 13 ajustes solicitados por la líder del semillero, con su estado. |
| `src/04-diagnostico-inicial.md` | Diagnóstico del material base y decisiones de rediseño. |
| `src/05-alcance-documental-v2.md` | Alcance único tras la reunión con el área (2026-10-27). |
| `src/06-guia-estudio-ponente.md` | Guía de estudio para el ponente. |
| `src/07-glosario-ponente.md` | Glosario de términos (para preguntas del jurado). |
| `src/panels/` | Paneles HTML/CSS que se renderizan como imágenes dentro de las diapositivas. |
| `src/video/` | Piezas de video HTML/CSS renderizadas a MP4 con su póster. |
| `src/assemble/` | Ensamblador v2 (base del trabajo del autor). |
| `src/assemble_v3/` | Ensamblador v4: aplica los ajustes sobre el archivo del autor y regenera la variante plana. |
| `src/requisitos/` | Verificadores y regeneradores de la documentación de requisitos. |

## Principio de trabajo: nunca regenerar desde cero

La presentación **v4 se construye sobre el archivo del autor** (el `.pptx` v2 que ajustó
a mano en LibreOffice y al que añadió sus propias animaciones), que se conserva en
`build/usuario/BASE-usuario-ajustada-20261027.pptx`. El ensamblador v4 edita ese
archivo: sustituye paneles, reconstruye videos, normaliza animaciones y actualiza notas.
Regenerar desde cero destruiría el trabajo manual de maquetación.

## Regenerar los entregables

```bash
# 1) diagramas de casos de uso (PlantUML + Smetana) → docs/01-requisitos/assets/
python3 docs/sennova/ponencia-v2/src/requisitos/gen_dcu.py

# 2) ensamblar la presentación v4 (sobre el archivo del autor).
#    Produce las DOS variantes en la raíz del repositorio:
#      «… (SENA GC-F-004 v4).pptx»                  → con animaciones
#      «… (SENA GC-F-004 v4) (sin animaciones).pptx» → respaldo
python3 docs/sennova/ponencia-v2/src/assemble_v3/assemble.py
```

## Verificar (los tres gates)

```bash
python3 docs/sennova/ponencia-v2/src/requisitos/verificar_cifras.py      # cifras
python3 docs/sennova/ponencia-v2/src/requisitos/verificar_coherencia.py  # coherencia documental
python3 docs/sennova/ponencia-v2/src/assemble_v3/verify.py                # la presentación
```

Los tres deben terminar con `RESULTADO:` y sin fallos. Si un conteo cambia (por
ejemplo, al añadir un requisito), se actualizan **en este orden**: el documento de
requisitos → `src/00-hechos-y-alcance.md` → `src/video/V5-cifras.js` → el video V5
→ la presentación → el póster y el `.docx`. El verificador de cifras falla si se
olvida un paso.

### Qué cubre cada verificador

- **`verificar_cifras.py`** — [A] cifras del póster por OCR; [B] cifras del video por
  fotogramas; [C] ADR redactados contra el índice; [D] ERS ↔ video; [E] **ningún
  documento vigente puede contradecir los conteos oficiales**.
- **`verificar_coherencia.py`** — documentos vigentes con el alcance de 11 módulos,
  sin «semillero SENNOVA», sin módulos fuera de alcance y con cifras coherentes;
  12 documentos históricos se preservan a propósito.
- **`verify.py`** (11 puertas) — [1] términos prohibidos; [2] cifras; [3] cursiva
  solo en paréntesis; [4] texto justificado; [5] citas ↔ bibliografía sin huérfanas;
  [6] contraste AA; [7] geometría sin invadir las zonas de la plantilla;
  [8] estructura (18 diapositivas, 7 videos, 17 con animaciones, notas);
  [9] cotejo con el guion literal; [10] **integridad del paquete** (lo que exige un
  visor real para abrir sin pedir reparación); [11] **cada póster es un fotograma
  real de su video**.

### Auditoría de apertura

```bash
python3 docs/sennova/ponencia-v2/src/assemble_v3/auditar_apertura.py
```

Simula la carga del `.pptx` como lo haría un visor: comprueba que toda relación
apunte a una parte existente, que cada referencia a medio o enlace tenga relación
del tipo correcto, que no haya identificadores de forma duplicados, que los medios
sean legibles y que la lista de diapositivas sea válida. Equivale a lo que
PowerPoint revisa al abrir el archivo.

## Dependencias

- Python 3.11+ · `lxml` · `Pillow` · `numpy` (verificadores)
- `ffmpeg` / `ffprobe` (verificación de pósteres y videos)
- `java` + `plantuml.jar` (diagramas de casos de uso)
- Node.js (render de paneles y videos: Playwright)
- La skill `pptx` de Claude para el ensamblado. Si su ruta no se resuelve
  automáticamente, se indica con la variable `PPTX_SKILL_SCRIPTS`.

Los scripts no contienen rutas absolutas: derivan la raíz del repositorio de su
propia ubicación, de modo que el proyecto se reproduce en cualquier máquina.
