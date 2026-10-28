# Instrumento de Validación del Prototipo — BienestarPro (v0.2)

**Estado:** Listo para campo — Fase 3 (UX), **para los flujos del alcance vigente** (A′ directorio de fichas, B′ notificaciones, C′ IA Local). El guion completo (objetivo, umbrales, tareas, SUS y criterios de éxito) está en `03-wireframes-flujos-criticos.md` §9; este archivo es el **formato de campo** para registrar los resultados.

**Fecha:** 2026-10-13 (creación) · 2026-10-28 (v0.2, migrado a los flujos del alcance vigente)

**Prototipo a probar:** `docs/03-ux/prototipo-v2/index.html` (autocontenido, sin conexión; se abre con doble clic). El prototipo de la Fase 3 sobre los flujos que quedaron fuera del alcance (`docs/03-ux/prototipo/index.html`) se conserva como evidencia de diseño, pero **no se usa en la sesión de validación**.

**Umbrales del gate (RNF-01):** 80 % o más de tareas clave sin ayuda (global y por flujo) · SUS ≥ 70 · cero confusiones no recuperadas en estados críticos (variable no reconocida en una plantilla, aviso crítico en horario silencioso, envío fallido sin canal alternativo, clasificación ambigua).

---

## 1. Checklist de preparación (antes de cada sesión)

- [ ] Prototipo abierto en el dispositivo de la sesión (`docs/03-ux/prototipo-v2/index.html`): A′ en celular o computador, B′ y C′ en computador.
- [ ] Verificar que la pantalla de inicio cargó y que los tres flujos están en el índice.
- [ ] Guion (`03-wireframes-flujos-criticos.md` §9 y §12) a la vista del facilitador.
- [ ] Este instrumento impreso: una ficha por participante + una hoja resumen por sesión.
- [ ] Texto de consentimiento verbal a mano (sección 2).
- [ ] Cronómetro (el reloj del celular sirve).
- [ ] Espacio sin interrupciones; duración total por sesión: 20 a 30 minutos.

## 2. Consentimiento verbal (leer tal cual)

> «Estamos probando una aplicación para mejorar la información y la comunicación del área de Bienestar. No es un examen: no hay respuestas correctas ni incorrectas, y probar la aplicación no tiene ningún riesgo. Solo observaremos cómo la usas y anotaremos comentarios sin tu nombre: no se registran datos personales. ¿Estás de acuerdo en participar?»

(Si la persona es menor de edad, aplica la autorización del representante legal según el protocolo del proyecto.)

## 3. Ficha de observación por participante

**Código:** P____ (solo el código; nunca el nombre)
**Rol:** Instructor (flujo A′) · Coordinación de Bienestar (flujos B′ y C′)
**Jornada:** ____________ **Fecha:** ____/____/______ **Facilitador:** ____________
**Dispositivo usado:** ____________

### 3.1 Registro de tareas (aplicar solo las del rol)

| Tarea | ¿Completó sin ayuda? (S/N) | Tiempo (s) | Toques hasta la meta | Errores de navegación | Comentarios y verbalizaciones |
|---|---|---|---|---|---|
| A′-1 Ver el directorio de fichas asignadas | | | | | |
| A′-2 Filtrar por jornada y programa | | | | | |
| A′-3 Entender que no hay fichas asignadas | | | | | |
| B′-1 Publicar una plantilla con variables | | | | | |
| B′-2 Publicar una plantilla con una variable inexistente | | | | | |
| B′-3 Activar canales y horario silencioso | | | | | |
| B′-4 Revisar los acuses de entrega | | | | | |
| B′-5 Actuar sobre un envío fallido | | | | | |
| C′-1 Consultar la normativa y leer la cita | | | | | |
| C′-2 Clasificar un mensaje por tema y tono | | | | | |
| C′-3 Corregir una clasificación ambigua | | | | | |

### 3.2 Cuestionario SUS (respondido por el participante; 1 = totalmente en desacuerdo, 5 = totalmente de acuerdo)

| # | Ítem | 1 | 2 | 3 | 4 | 5 |
|---|---|---|---|---|---|---|
| 1 | Creo que usaría este sistema con frecuencia. | | | | | |
| 2 | Encontré el sistema innecesariamente complejo. | | | | | |
| 3 | Pensé que el sistema era fácil de usar. | | | | | |
| 4 | Creo que necesitaría la ayuda de una persona técnica para usar este sistema. | | | | | |
| 5 | Encontré las diversas funciones bien integradas. | | | | | |
| 6 | Pensé que había demasiada inconsistencia en el sistema. | | | | | |
| 7 | Imaginaría que la mayoría de las personas aprenderían a usar este sistema rápidamente. | | | | | |
| 8 | Encontré el sistema muy engorroso de usar. | | | | | |
| 9 | Me sentí muy seguro usando el sistema. | | | | | |
| 10 | Necesitaría aprender muchas cosas antes de usar este sistema. | | | | | |

**Cálculo SUS:** ítems impares (1, 3, 5, 7, 9): puntaje − 1. Ítems pares (2, 4, 6, 8, 10): 5 − puntaje. Suma de los 10 resultados × 2.5 = **SUS: ______ / 100**

### 3.3 Preguntas abiertas de cierre

- ¿Qué fue lo más fácil? ________________________________________________
- ¿Qué cambiarías? ____________________________________________________
- ¿Algo que te haya confundido? ________________________________________

## 4. Hoja resumen (por sesión y consolidado)

### 4.1 Tareas (consolidado de todos los participantes del rol)

| Tarea | Participantes | Sin ayuda (n) | % sin ayuda | Tiempo medio (s) | Observaciones recurrentes |
|---|---|---|---|---|---|
| A′-1 | | | | | |
| A′-2 | | | | | |
| A′-3 | | | | | |
| B′-1 | | | | | |
| B′-2 | | | | | |
| B′-3 | | | | | |
| B′-4 | | | | | |
| B′-5 | | | | | |
| C′-1 | | | | | |
| C′-2 | | | | | |
| C′-3 | | | | | |

### 4.2 Resultados globales

| Indicador | Meta | Resultado | ¿Cumple? |
|---|---|---|---|
| Tareas sin ayuda (global) | ≥ 80 % | | |
| Tareas sin ayuda por flujo (A′, B′, C′) | ≥ 80 % | | |
| SUS promedio (n = ____) | ≥ 70 | | |
| Confusiones no recuperadas en estados críticos | 0 | | |

**Veredicto:** Cumple / No cumple (encerrar uno).
**Plan si no cumple:** iterar microcopy, jerarquía o tamaños de objetivo; corregir y repetir solo las tareas fallidas con 3 participantes nuevos (guion §9); registrar la versión corregida del prototipo.

## 5. Registro de sesiones

| Sesión | Fecha | Lugar | Participantes (códigos) | Duración | Versión del prototipo |
|---|---|---|---|---|---|
| 1 | | | | | prototipo-v2 v0.1 |
| 2 | | | | | |
| 3 | | | | | |

## 6. Manejo de datos (Ley 1581 de 2012)

- Solo se registran **códigos** (P1, P2...); nunca nombres, documentos ni datos de salud.
- Los formatos diligenciados se archivan como evidencia del gate junto al documento de wireframes.
- Si se toman fotos como evidencia: encuadrar solo las manos y el prototipo; sin rostros ni pantallas con datos personales.
- Los códigos se conservan únicamente el tiempo necesario para el informe y luego se anonimizan por completo.

## Registro de cambios

| Versión | Fecha | Cambio |
|---|---|---|
| 0.1 | 2026-10-13 | Creación del formato de campo (flujos de la Fase 3) |
| 0.2 | 2026-10-28 | Migración a los flujos del alcance vigente (ADR-0018): tareas, roles, estados críticos y versión del prototipo pasan a A′ (directorio de fichas, Instructor), B′ (notificaciones, Coordinación) y C′ (IA Local, Coordinación). El prototipo de la Fase 3 queda como evidencia y no se usa en la sesión. |
