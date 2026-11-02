# 00 — Hechos verificados, alcance y límites de afirmación

> **Actualización 2026-11-02:** el proyecto incorpora **M1 y M3 como módulos obligatorios** del
> alcance (activos por centro). Este documento conserva el corte histórico de 9 módulos de la
> ponencia v2; las láminas, el póster y las cifras deben regenerarse con el alcance de 11 y el ERS
> v0.3. La decisión está en `docs/04-construccion/05-decision-m1-m3.md`.
>
> **Decisión del autor (2026-11-02):** la ponencia v4 se presentará con **11 módulos** y las cifras
> **57 RF · 53 CU · 57 HU · 14 RNF · 14 ADR**. El plan de reconstrucción y la regla de comunicación
> están en [`08-decision-alcance-11.md`](./08-decision-alcance-11.md). Este archivo sigue siendo el
> corte histórico de la v3 hasta que se ejecute esa reconstrucción.

Fuente de verdad para la ponencia v2 (plantilla SENA GC-F-004). Todo agente que
produzca texto, cifras o imágenes para la presentación debe ceñirse a este archivo.
Si algo no está aquí, no se afirma.

## 1. Premisas dadas por el autor (2026-10-26)

1. Ya hubo reunión con el área de Bienestar al Aprendiz y **el sistema fue entregado**.
2. Se **retiran** del proyecto presentado: el módulo de **entrega de refrigerios (M1)** y el
   de **control de equipos/portátiles en portería (M3)**.
3. Se **agrega** la **aplicación de IA Local** (M11) como módulo entregado.
4. La presentación debe ser consistente en todas sus partes (cifras, términos, módulos,
   actores, referencias) y muy visual, dinámica y con piezas audiovisuales.

## 2. Qué NO debe aparecer en ninguna diapositiva, imagen, video o nota

`refrigerio(s)`, `cafetería`, `portería`, `vigilante`, `visitante`, `portátil(es)`, `kiosco`,
`QR de entrega`, `planilla de entrega`, `desperdicio`, `sobreproducción`, `filas`,
`consolidado para cafetería`. Tampoco capturas de pantalla que muestren esos módulos
(en `docs/04-construccion/evidencias/` descartar `rebanada-3-*`; inspeccionar `docs/03-ux/evidencias/`
y descartar cualquier pantalla con esos términos).

Actores que permanecen: aprendices, instructores / directores de ficha, voceros,
funcionarios de Bienestar (coordinación y auxiliares), superadmin (TI).

## 3. Módulos vigentes (9)

| # | Módulo | Qué hace (texto aprobado) | Origen |
|---|---|---|---|
| 1 | Administración | Usuarios, roles, centros, auditoría y segundo factor (TOTP) | M4 |
| 2 | Fichas por jornada | Programas, fichas, aprendices, instructores y consentimientos | M9 |
| 3 | Notificaciones | Hub multicanal: correo, WhatsApp y push, con preferencias, plantillas y acuses | M2 |
| 4 | Contactos de emergencia | Acceso restringido y lecturas auditadas | M10 |
| 5 | Noticias y campañas | Publicación segmentada y analítica básica | M6 |
| 6 | Encuestas | Anonimato por diseño y resultados agregados | M7 |
| 7 | Reuniones y agenda | Convocatoria, confirmación (RSVP), recordatorios y actas | M8 |
| 8 | Informes | Informes consolidados periódicos y tablero de indicadores | M5 (sin planilla de entrega) |
| 9 | **IA Local** | Preguntas sobre la normativa y los manuales del área, con citas; clasificación de mensajes | M11 (**nuevo**) |

## 4. Cifras permitidas

| Cifra | Valor | Estado | Cómo se obtuvo |
|---|---|---|---|
| Módulos | **9** | Derivada | 9 del piloto − M1 + IA Local = 9 (8 + IA) |
| Requisitos funcionales | **30** | **Derivada** | 42 RF del ERS v0.1 − 10 de M1 (RF-12…21) − RF-27 (recordatorios de refrigerio) − RF-40 (planilla de entrega) |
| Casos de uso | **26** | **Derivada** | 36 − CU-10…17 − CU-22 − CU-34 |
| Historias de usuario | **27** | **Derivada** | 39 − HU-10…19 − HU-25 − HU-37 |
| Requisitos no funcionales | **12** | Verificada | ERS (RNF-01…12) |
| ADR redactados | **13** | Verificada | `docs/adr/README.md` (verificado 2026-10-21) |
| Migraciones de BD | 21 | Verificada | `apps/api/drizzle/*.sql` — **no usar en diapositivas** (el módulo retirado sigue en el código) |

> Las tres cifras derivadas (30 / 26 / 27) solo se sostienen si el autor actualiza el ERS,
> los CU y las HU para reflejar el alcance nuevo. Los requisitos de IA Local **aún no están
> redactados** (no hay RF/CU/HU de M11); la diapositiva dice "30 RF + requisitos de IA Local en
> elaboración" o simplemente "30 RF" sin sumar IA. **No inventar un RF-43.**
>
> **Prohibido** citar conteos de pruebas (50 API / 15 web) o de migraciones: incluyen el módulo
> retirado y no se han vuelto a medir. Se permite: "pruebas automatizadas con integración continua".

## 5. Afirmaciones técnicas permitidas

- Frontend: React 19 + TypeScript + Vite, **plataforma web progresiva (PWA)**.
- Backend: NestJS (Node LTS, adaptador Fastify), monolito modular por dominios.
- Datos: PostgreSQL con **Row-Level Security por centro** (multi-tenant); Redis + BullMQ para colas.
- Notificaciones: patrón **outbox** + colas + **adaptadores intercambiables**; cascada push → WhatsApp → correo;
  respeta preferencias, horario silencioso y límites anti-spam.
  **No afirmar** que WhatsApp y push estén en producción (hoy solo el adaptador de correo está operativo).
- Automatización 100 % en código (sin n8n).
- **IA Local** (diseño documentado en SPEC §2/§4, ADR-0002 y ADR-0009):
  sidecar **Python (FastAPI)**; modelo de lenguaje **abierto ejecutado en equipo local con Ollama**;
  **RAG** (recuperación aumentada con generación, Lewis et al., 2020) con **embeddings locales** y
  **pgvector** en PostgreSQL; respuestas **con citas** a la fuente; clasificación de mensajes por tema y tono.
  **No nombrar un modelo de chat concreto** (no está decidido). **No dar tamaños, velocidades ni % de acierto.**
- Tres razones de la IA Local (plan del Grupo de Estudio "Aplicación de IA Local"): los datos no salen del
  equipo · sin cobro por uso · funciona sin conexión.
- Principios de IA responsable (diseño): una persona revisa y decide; cada respuesta cita su fuente;
  no se indexan datos personales; se declara el uso de IA. *(Supuesto de entrega: el autor debe confirmarlo.)*
- Diseño de interfaz (de `docs/03-ux/02-design-system.md`): texto base 18 px, botones de 48 px de alto,
  verde primario `#2B7A00`, WCAG 2.1 AA, una acción principal por pantalla.

## 6. Qué NO se puede afirmar (hallazgos de la auditoría `03-auditoria-ponencia-encuentro-2026.md`)

| No decir | Decir |
|---|---|
| "Reduce X % el tiempo / las consultas" (cualquier cifra de mejora) | "La evaluación pre/post y la escala SUS están en curso" |
| "Funciona sin conexión" (refiriéndose a la PWA) | Solo la **IA Local** "funciona sin internet" |
| "Envía WhatsApp / push" | "Hub multicanal con adaptadores; correo operativo, WhatsApp y push conectables" |
| "Cubre los tres centros de la Regional" | "Caso: Centro de Comercio y Turismo; replicable a otros centros" |
| "costo casi nulo", "100 % código abierto" | "costo directo mínimo", "componentes de código abierto" |
| "garantiza", "lista para escalar" | "diseñada para escalar", "potencialmente replicable" |
| Resultados de SUS o de pre/post | Ninguno: no existen |

## 7. Referencias: mapa de citas (cada referencia debe citarse en una diapositiva)

| Referencia | Se cita en |
|---|---|
| Hevner et al. (2004); Peffers et al. (2007) | Marco (DSR), Metodología, Justificación |
| Hurtado de Barrera (2015); Jiménez Becerra (2024) | Metodología |
| Genero Bocco et al. (2014); Valacich y George (2024) | Marco (requisitos), Metodología |
| Quezada Lucio (2019) | Metodología (estadística descriptiva pre/post) |
| Brooke (1996) | Marco (usabilidad/SUS), Metodología, Resultados |
| Weichbroth (2020); Nudelman (2025) | Marco (usabilidad y UX de IA) |
| Charland y Leroux (2011); Rivas (2026) | Marco (PWA y transformación digital) |
| Moran et al. (2018); Kamaleswari (2024) | Marco (**recordatorios por mensajería**, no usabilidad ni RAG) |
| Lewis et al. (2020) | Marco (RAG), IA Local II |
| Ley 1581/2012; Decreto 1377/2013; SENA (2022) GIC-G-008; SENA (2026) PETIC | Marco (legal), Justificación |

Correcciones respecto de la versión previa de 14 diapositivas:

- **Kamaleswari (2024)** trata de recordatorios por WhatsApp en adherencia a medicación: **no** documenta RAG ni modelos
  de código abierto. La versión previa la citaba mal para "IA Local y RAG". Aquí se cita solo para recordatorios.
- **Moran et al. (2018)** trata de recordatorios por SMS y asistencia a clínica: **no** define criterios de usabilidad.
- **Nudelman (2025)**: el autor es Greg Nudelman (Daria Kempka figura como colaboradora). Se cita "Nudelman, G. (2025)".
- **Valacich y George (2024)**: año **sin confirmar** en la página legal del libro. Dejar la referencia y avisar al autor.
- Formato APA 7 en español, conector "y" (no "&"), sangría francesa.

## 8. Decisiones asumidas (el autor puede revertirlas)

| # | Decisión | Motivo |
|---|---|---|
| D1 | Modalidad "Ponencia en curso" | La evaluación pre/post y el SUS siguen en curso aunque el sistema esté entregado |
| D2 | Alcance = Centro de Comercio y Turismo (SENA Regional Quindío, Armenia) | Cliente, caso y piloto documentados |
| D3 | El código de M1/M3 **no se toca**; el retiro es de la presentación | El pedido es de la presentación; borrar código sería destructivo |
| D4 | Sin fotografías de personas reconocibles; ilustración vectorial, capturas con datos sintéticos y maquetas rotuladas | Ley 1581 de 2012; aprendices pueden ser menores |
| D5 | Las maquetas de la IA son **simulaciones rotuladas** ("datos sintéticos") | No existe pantalla real de IA en `apps/web` |
| D6 | Sin franja de logos aliados del RREDSI | La plantilla GC-F-004 no la incluye; el logo SENA ya está en la plantilla |

## 9. Pendientes del autor que esta presentación hace visibles

1. ~~Actualizar requisitos y redactar RF/CU/HU de IA Local~~: hecho (ERS v0.3 y matriz con RF-43…46).
2. ~~Redactar ADR-0009~~: redactado; confirmar modelo/hardware definitivo con la líder.
3. Alinear **póster** y **proyecto (.docx)**: aún mencionan refrigerios y portátiles.
4. Confirmar año de Valacich y George (2024) y el nombre del semillero/grupo/tutor.
5. Sustituir la maqueta de IA por una **captura real** cuando exista la pantalla.


## 10. Estado de implementación verificado (2026-11-02)

- M5 Informes: backend de tablero/CSV y pantalla `ReportsPage`; **5/5** pruebas de integración y **2/2** web.
- M11 IA Local: migración 0030 con pgvector, sidecar FastAPI, API NestJS, pantalla `LocalAiPage`; **9/9** pruebas del sidecar, **8/8** integración con doble y **1/1 RAG real** con `qwen3.5:2b` (citas y recuperación híbrida).
- PWA, sesión ADR-0021, anonimato de encuestas y módulos por centro ya están implementados y verificados.
- La IA Local se ejecuta en Ollama local; no se envía texto a servicios externos. El detector de datos personales es mínimo (correos/teléfonos) y la revisión humana sigue siendo obligatoria.
- Cifras de la ponencia: se mantiene el alcance de **9 módulos** (8 de gestión + IA Local); M1/M3 permanecen fuera del alcance de la presentación, aunque su código histórico siga en el repositorio.
