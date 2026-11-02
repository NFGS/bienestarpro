# 05 — Especificación del alcance documental v2 (histórico)

> **Histórico.** Este documento fijó el alcance de la ponencia v3 (9 módulos). El alcance vigente para la v4 es **11 módulos · 57 RF · 53 CU · 57 HU · 14 RNF · 18 ADR**, registrado en `08-decision-alcance-11.md` y en `00-hechos-y-alcance.md`.

**Por qué existe:** la presentación v3 ya refleja el alcance vigente (9 módulos: 8 de gestión + IA Local; sin
refrigerios ni control de equipos en portería). Los documentos de requisitos seguían describiendo el alcance
anterior (42 RF con refrigerios y M3 de portátiles). Este documento fija el alcance único para que ERS, casos de
uso, historias, matriz, póster, proyecto `.docx`, `SPEC.md`, `README.md` y presentación digan lo mismo.

**Fuente de verdad:** este archivo. Si un documento discrepa, se corrige el documento.

## 1. Alcance vigente del piloto

**9 módulos.** Ocho de gestión + IA Local.

| # | Módulo | Contenido | RF | CU | HU |
|---|---|---|---|---|---|
| 1 | M4 Administración | Identidad, RBAC multi-centro, auditoría, segundo factor (TOTP) | RF-01…05 | CU-01…05 | HU-01…05 |
| 2 | M9 Fichas por jornada | Programas, fichas, jornadas, instructores, aprendices, consentimientos | RF-06…11 | CU-06…09 | HU-06…09 |
| 3 | M2 Notificaciones | Hub multicanal (correo, WhatsApp, push), plantillas, preferencias, acuses | RF-22…26 | CU-18…21 | HU-20…24 |
| 4 | M10 Contactos de emergencia | Directorio restringido con auditoría de accesos | RF-28, RF-29 | CU-23, CU-24 | HU-26, HU-27 |
| 5 | M6 Noticias y campañas | Publicación segmentada y analítica básica | RF-30…32 | CU-25, CU-26 | HU-28, HU-29 |
| 6 | M7 Encuestas | Pulso y encuestas con resultados agregados | RF-33…35 | CU-27…29 | HU-30…32 |
| 7 | M8 Reuniones y agenda | Programación, RSVP, recordatorios, actas | RF-36…39 | CU-30…33 | HU-33…36 |
| 8 | M5 Informes | Informes consolidados periódicos y tablero de indicadores | RF-41, RF-42 | CU-35, CU-36 | HU-38, HU-39 |
| 9 | **M11 IA Local** | Asistente de consulta sobre normativa y manuales con citas; clasificación de mensajes; ejecución local | **RF-43…46** | **CU-37…40** | **HU-40…43** |

**Totales: 34 RF · 30 CU · 31 HU · 12 RNF · 14 ADR redactados.**

> Los identificadores **no se renumeran** (regla de la matriz): los RF retirados dejan huecos y los nuevos
> continúan la numeración. Por eso existen RF-12…21 y RF-27 sin usar, y los nuevos empiezan en RF-43.

## 2. Requisitos retirados (no se borran del historial: se marcan)

| Retirado | Motivo |
|---|---|
| RF-12…21, RF-27, RF-40 y sus CU/HU asociados | Módulo de refrigerios y consolidado de cafetería: fuera del alcance del proyecto |
| M3 Portátiles (kiosco de portería, visitantes, incidentes) | Fuera del alcance del proyecto |

**Cómo se marca en cada documento:** sección «Requisitos fuera del alcance (congelados)» al final, con la lista
completa de identificadores retirados, su título y el motivo. No se borran del archivo, para conservar la
trazabilidad y el histórico.

## 3. Módulo M11 IA Local (nuevo en el alcance)

Cuatro RF, cuatro CU y cuatro HU. Textos base (se redactan con el formato de cada documento):

- **RF-43 Consultar la normativa y los manuales del área** con respuestas citadas a la fuente.
  *Criterio:* la respuesta incluye la referencia del documento y el fragmento de origen.
- **RF-44 Clasificar mensajes** por tema y por tono.
  *Criterio:* cada mensaje queda con tema y tono, y la clasificación es auditable.
- **RF-45 Ejecutar la inferencia en la infraestructura del área**, sin salida de datos a servicios externos.
  *Criterio:* la consulta no sale del equipo y queda registrada.
- **RF-46 Indexar la base documental local** (manuales y normativa) con fragmentos y vectores.
  *Criterio:* los documentos indexados son los del área y no incluyen datos personales.

**RNF que las respaldan:** RNF-03 (Ley 1581), RNF-06 (residencia de datos), RNF-10 (trazabilidad), RNF-11
(observabilidad), RNF-12 (PWA). Añadir al ERS los RNF que falten para la IA local, sin romper la numeración.

**Actores:** los existentes, más el rol «Responsable de la IA Local» (superadmin o coordinación) que carga la base
documental y supervisa el índice. Se elimina «Cafetería», «Vigilante / Portería» y «Visitante» de la tabla de actores.

## 4. Reglas de negocio

Se retiran RN-01 a RN-04 (derecho a refrigerio, cupos, confirmación y entrega con QR) y se sustituyen por las
del alcance vigente: consentimiento y trazabilidad de datos, aislamiento por centro, preferencias y horario
silencioso, acceso restringido a contactos de emergencia, anonimato en encuestas, y uso responsable de la IA local
con revisión humana.

## 5. Muestra y evaluación

- **Muestra:** la información representativa entregada por Bienestar al Aprendiz de 1-2 fichas para hacer el piloto.
- **Evaluación:** escala SUS (Brooke, 1996) y comparación pre/post de indicadores (comunicación C1–C4, población
  P1–P3, satisfacción S1–S2). Los indicadores de refrigerios (R1–R7) y de portátiles (T1–T3) se retiran.

## 6. Cambios de alcance en el código

**No se toca el código.** M1 (refrigerios) y M3 (portátiles) siguen implementados en `apps/api`: el retiro es de
alcance documental, no de software. La presentación describe el alcance del proyecto, no el estado del
repositorio. Si más adelante se decide retirar también el código, es un cambio aparte y con su propio ADR.

## 7. Qué debe decir cada documento (checklist de redacción)

| Documento | Cambio obligatorio |
|---|---|
| `docs/01-requisitos/01-ers-borrador-v0.1.md` | Versión v0.2. Alcance de 9 módulos; RF-43…46 de IA local; RF retirados a sección de congelados; actores sin cafetería/portería/visitante; RN-01…04 sustituidas; trazabilidad RF↔CU actualizada; conteos 34/30/31/12 |
| `docs/01-requisitos/02-casos-de-uso.md` | CU-10…17, CU-22, CU-34 a congelados; CU-37…40 de IA local; tabla de conteos |
| `docs/01-requisitos/03-historias-usuario.md` | HU-10…19, HU-25, HU-37 a congelados; HU-40…43 de IA local; tabla de conteos |
| `docs/01-requisitos/00-matriz-trazabilidad-inicial.md` | Quitar los procesos de refrigerios y de portátiles y reflejar el alcance vigente; marcar lo que sigue «Por confirmar» |
| `SPEC.md` | §2 tabla de módulos: 9 con M11 IA Local; §3 actores; §6 notificaciones sin cambio; §9 riesgos; §4 arquitectura sin cambio |
| `README.md` | Descripción del sistema y estado de fases sin refrigerios ni portátiles |
| `Póster - Encuentro de Investigación 2026 \| BienestarPro.pptx` | Texto del póster: objetivo, resultados, módulos, metodología, cifras y «Semillero de investigación SENNOVA» → «Semillero de investigación E-QUID» |
| `Proyecto de Investigación \| BienestarPro.docx` | Título, introducción, problema, justificación, objetivos (los 5 específicos), metodología, resultados, impactos, ficha del semillero (E-QUID) |
| `docs/sennova/01-protocolo-investigacion.md` | Objetivo general, objetivos específicos, delimitación temática y actores |
| `docs/sennova/02-ficha-registro-proyecto.md` | Delimitación temática, productos y semillero |
| Presentación (v3) | Las cifras del video V5 pasan de 30/26/27 a **34/30/31** |

## 8. Reglas de redacción invariables

1. Idioma: español; sin «filas» ni «desperdicio»; nunca «entregado» ni «en operación en el área».
2. Cursiva solo para el contenido entre paréntesis (Bibliografía: sin cursiva por paréntesis, se conserva la de títulos).
3. Texto justificado en párrafos de dos o más líneas.
4. Cifras: 9 módulos · 34 RF · 30 CU · 31 HU · 12 RNF · 14 ADR. Cero cifras de pruebas o de migraciones.
5. «Semillero de investigación E-QUID» en todas partes donde se nombre al semillero. «SENNOVA» se conserva solo
   como nombre del sistema de I+D+i del SENA y de la *Guía de propiedad intelectual SENNOVA*.
