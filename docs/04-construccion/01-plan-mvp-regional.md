# Plan de trabajo del MVP regional — BienestarPro

**Versión:** 1.0 · **Fecha:** 2026-10-30 · **Autor del plan:** fAb Orq (orquestación de ingeniería asistida por IA) para Nelson Fabián Gallego Sánchez · **Estado:** Propuesta de ejecución. Las decisiones que dependen del autor, del área o de jurídica están en el §9.

**Decisiones que lo gobiernan:** [ADR-0019](../adr/ADR-0019-alcance-regional-y-modulos-activables.md) (alcance regional y módulos activables), [ADR-0020](../adr/ADR-0020-topologia-de-despliegue-de-referencia.md) (despliegue de referencia, propuesta) y [ADR-0009](../adr/ADR-0009-ia-local-y-rag.md) (IA Local y RAG, propuesta). Requisitos: [ERS v0.3](../01-requisitos/01-ers-borrador-v0.1.md) §11 (fuente única de las cifras). Hallazgos: [auditoría pre-entrega](./02-hallazgos-auditoria-pre-entrega-2026-10-30.md).

---

## 1. Qué se va a entregar

- **Producto:** 11 módulos, activables por centro, para toda la Regional Quindío (varios centros en un solo despliegue). El Centro de Comercio y Turismo (CCYT) sigue siendo el **centro del piloto y del caso de estudio** de la investigación (1 o 2 fichas).
- **MVP:** los 9 módulos de la ponencia: M4 Administración, M9 Fichas por jornada, M2 Notificaciones, M10 Contactos de emergencia, M6 Noticias y campañas, M7 Encuestas, M8 Reuniones y agenda, M5 Informes y **M11 IA Local (prioridad)**. Cifras del MVP: 36 RF · 35 CU · 36 HU · 14 RNF (ERS §11).
- **Posteriores al MVP:** M1 Servicio de alimentación (el código existe; vuelve como módulo opcional) y M3 Control de equipos portátiles en portería (se construye desde cero). Quedan **apagados por defecto** en cada centro.
- **La ponencia no cambia:** muestra 9 módulos por decisión estratégica de presentación. Sus cifras (34 · 30 · 31 · 12 · 14) son el corte del 2026-10-28 y siguen siendo ciertas para ese corte (ver `docs/sennova/ponencia-v2/src/NOTA-cifras-2026-10-30.md`).

**Definición de «MVP listo para entregar al área»** (todas deben cumplirse):

1. Los 36 RF del MVP en estado OK en la matriz de trazabilidad (`05-matriz-trazabilidad.md`), cada uno con su prueba y su evidencia.
2. Cero hallazgos críticos o altos abiertos en la auditoría, verificados por una segunda pasada de `levi`.
3. Lint, tipos, build y pruebas (unitarias, integración y un humo E2E) en verde en CI, y el aislamiento entre dos centros probado en cada módulo.
4. Despliegue reproducible desde una máquina limpia (un comando), con respaldos y runbook.
5. IA Local cumpliendo los criterios de aceptación del banco de pruebas (§5) en el hardware del área.
6. Acta de entrega firmada por el área, con la capacitación hecha.

---

## 2. Punto de partida (verificado el 2026-10-30)

| Dimensión | Estado inicial | Evidencia |
|---|---|---|
| Código | 7 de 9 módulos del MVP con código; M5 y M11 sin implementar | Auditoría `explore`, HEAD `875dbd2` |
| RF del MVP | 19 OK · 8 parciales · 7 faltantes (de los 34 originales) | `rf-coverage` |
| Pruebas | API 50 · web 15 · sidecar 1 | Gates del 2026-10-30 |
| Seguridad | 0 críticos · 7 altos · 7 medios · 7 bajos | Informe de `levi` |
| Aislamiento entre centros | Probado con dos centros solo en M9 | `directory.integration.spec.ts:307` |
| Operación | Sin Dockerfile, sin migrador de producción, sin respaldos, logs con `console.*` | Informe de `lawliet` |
| IA Local | `apps/ai` solo con `/health`; Ollama del sistema 0.24.0 no carga Qwen3.5 | Gates y prueba de `ollama pull` |

---

## 3. Principios

1. **Seguridad primero, y la IA enseguida.** Los cimientos (B0) son prerrequisito de cualquier despliegue, pero **M11 es el primer módulo funcional** que se construye (B1), porque es el que más incertidumbre técnica tiene y el que más pesa en la ponencia.
2. **Rebanadas verticales con evidencia.** Cada paquete cierra de punta a punta (datos, API, interfaz, pruebas, trazabilidad) antes de abrir el siguiente.
3. **Un solo paquete toca migraciones a la vez.** Evita colisiones en el diario de Drizzle.
4. **Medir antes de decidir.** El modelo de IA se elige con el banco de pruebas (`apps/ai/eval`), no con estimaciones.
5. **Lo que se anuncia, se demuestra.** Ninguna cifra ni afirmación de la ponencia o del acta de entrega sin evidencia ejecutada.
6. **Cada módulo nuevo nace con `@ModuleGate`, con prueba de `MODULE_DISABLED` y con prueba de aislamiento entre dos centros.**

---

## 4. Arquitectura objetivo mínima

```
 Navegador ──HTTPS──▶ Caddy (mismo origen)
                        ├─ /      → web (React, PWA)
                        └─ /api   → API NestJS ──┬─▶ PostgreSQL 17 + pgvector (RLS por centro)
                                                 ├─▶ Redis (colas, límites)
                                                 └─▶ Sidecar FastAPI (red interna + token) ──▶ Ollama (CPU o GPU)
```

**Registro de módulos (ADR-0019).** Dos niveles: disponibilidad por despliegue (`MODULES_AVAILABLE`) y activación por centro (`center_modules`, con RLS). Núcleo no desactivable: M4, M9, M2. Desactivar no borra datos; el servidor responde `403 MODULE_DISABLED`; los planificadores omiten los centros con el módulo inactivo.

---

## 5. Plan por bloques y paquetes de trabajo

> «Bloque» evita confundirse con las «Fases» 0 a 6 del proyecto. El tamaño es una rebanada vertical (R) del ritmo de octubre: 8 rebanadas cerradas entre el 8 y el 14.

### B0 — Cimientos de seguridad y módulos (prerrequisito)

| Paquete | Contenido | Hallazgos que cierra | Depende de | Se cierra cuando | Tamaño |
|---|---|---|---|---|---|
| **A1** Configuración segura | Validación de entorno al arrancar, rol de aplicación aprovisionado fuera de la migración, seed seguro, CI con permisos mínimos y acciones fijadas por SHA, Dependabot, `SECURITY.md`, dependencias sin avisos altos | SEG-01, 02, 03, 13, 20 | — | `pnpm audit --prod --audit-level=high` limpio; pruebas de validación | ✔ hecho |
| **S2a** Autenticación y límites | Contador de fallos atómico, TOTP anti-reutilización, respuesta uniforme, `rate-limit`, `helmet`, `trustProxy`, logs JSON con redacción, comprobación del rol de BD | SEG-04, 10, 11 (API), 18, 19, L3 | A1 | 10 intentos paralelos bloquean; 429 verificado | ✔ hecho |
| **S2b** Control de acceso y auditoría | ABAC de aprendices e instructores, borradores de publicaciones, coordinación sobre superadmin, auditoría atómica con `audit_log` de solo inserción, aislamiento entre dos centros **en cada módulo**, matriz de permisos rol×ruta en CI | SEG-05, 09, 15, 16, 21, L8, L9, L12 (parcial) | S2a | La batería de aislamiento y la matriz pasan; cualquier ruta sin guard falla la CI | 1 R |
| **C** Registro de módulos y alcance regional | Tabla `center_modules`, `@ModuleGate`, `GET /me/modules`, activar/desactivar con dependencias y auditoría, interfaz «Centros» del superadmin (RF-03/RF-47), M1 y su endpoint público apagados por defecto, quitar el texto de relleno del inicio | SEG-08, L10, RF-03, RF-47 | S2b | `MODULE_DISABLED` probado en cada módulo; dos centros con módulos distintos no se afectan | 1 R |
| **D1** Notificaciones fiables y consentimiento | Reclamo del outbox con arrendamiento y `jobId`, envío fuera de la transacción, `enqueue` dentro de la transacción de negocio, preferencias y horario silencioso aplicados en todo envío real, consentimiento (menores, representante, revocación efectiva), correo único normalizado | L2, L4, L7, SEG-07 (técnico) | C | Prueba de caída del proceso sin pérdida; revocación excluye de los envíos | 1,5 R |
| **D2** Anonimato de encuestas | Tabla de participación sin vínculo a la respuesta, umbral k ≥ 5 global y por ficha, supresión complementaria, fecha sin hora, CSV sin inyección de fórmulas | SEG-06, SEG-17 | D1 | Pruebas de re-identificación (resta, repetición, consulta antes y después) | 1 R |
| **E** Sesión y cuenta | Token de acceso en memoria, refresh rotativo en cookie `httpOnly` con detección de reutilización, cambio de contraseña obligatorio, reinicio de TOTP por el superadmin, manejo del 401, título y foco por vista | SEG-12, L5, L14 (parcial) | D2 | La sesión no queda sin salida; reutilización de refresh revoca la familia | 1 R |

### B1 — IA Local (M11): **prioridad de funcionalidad**

| Paquete | Contenido | RF | Se cierra cuando | Tamaño |
|---|---|---|---|---|
| **G0** Decisión y preparación | Cerrar el banco de modelos con RAM liberada; aceptar ADR-0009; imagen `pgvector/pgvector:pg17` en el compose y la CI; Ollama actualizado | RF-45 | Banco ejecutado y modelo elegido con los 9 criterios | 0,5 R |
| **G1** Datos y aislamiento | Migración con la extensión `vector`, documentos, versiones, trozos (`vector(1024)` con HNSW y `tsvector` en español), consultas y clasificaciones; RLS por centro con documentos regionales opcionales; rol `responsable_ia` | RF-46 | RLS probada entre dos centros | 1 R |
| **G2** Indexación | Sidecar: carga de PDF, DOCX, HTML y TXT; troceo por artículo; embeddings con `qwen3-embedding:0.6b`; versionado; detector de datos personales que bloquea el indexado; trabajo en cola | RF-46 | Un manual real se indexa con versión y fecha, sin datos personales | 1 R |
| **G3** Consulta citada | Recuperación híbrida (vector + texto + RRF), generación con `think:false`, salida en streaming, validación de citas en el servidor, «NO ENCONTRADO», defensas contra inyección, API proxy con rol, auditoría, límite y `@ModuleGate('local_ai')` | RF-43, RF-45 | Banco: ≥ 90 % de citas válidas, 4/4 negativas, 2/2 inyecciones resistidas | 1,5 R |
| **G4** Clasificación | Tema y tono con salida JSON validada, temperatura 0, entrada y salida auditables | RF-44 | Banco: tema ≥ 85 %, tono ≥ 75 %, JSON 100 % válido | 0,5 R |
| **G5** Interfaz | Consulta con citas y fragmentos, base documental, revisión de calidad, clasificador; 18 px, botones de 48 px, avisos «generado por IA» y «una persona revisa» | RF-43, 44, 46 | Flujo de punta a punta con datos sintéticos | 1 R |
| **G6** Aceptación | Criterios del banco en el hardware del área; prueba de aislamiento; guía de operación (memoria, calentamiento, modelos) | RNF-05, 06 | Informe de aceptación con mediciones | 0,5 R |

### B2 — Informes y cierre de requisitos parciales

| Paquete | Contenido | RF | Tamaño |
|---|---|---|---|
| **H1** Informes (M5) | Informe consolidado semanal y mensual, exportable a XLSX y PDF (`exceljs` y `pdfkit` ya están instalados), tablero con los indicadores del ámbito del rol y uso de la IA; secciones omitidas si el módulo está inactivo | RF-41, 42 | 1,5 R |
| **H2** Campañas y parciales | Programar campañas (RF-31); previsualizar el alcance (RF-30); desactivar programas (RF-06); acuses `delivered` y `read` y consulta por origen (RF-26); límite anti-spam probado y configurable (RF-25) | RF-06, 25, 26, 30, 31 | 1,5 R |

### B3 — PWA y accesibilidad

| Paquete | Contenido | Se cierra cuando | Tamaño |
|---|---|---|---|
| **P1** PWA mínima | `vite-plugin-pwa` con manifest e iconos, instalable; caché de la carcasa; sin cachear datos personales; limpiar al cerrar sesión | Auditoría de instalabilidad aprobada | 1 R |
| **P2** Enrutamiento y accesibilidad | Router con URL y «Atrás», `lazy()` en páginas grandes, WCAG 2.1 AA medido con axe y Lighthouse, 48 px en todos los controles | Informe con cero violaciones graves | 1 R |

### B4 — Operación y despliegue

| Paquete | Contenido | Se cierra cuando | Tamaño |
|---|---|---|---|
| **F1** Imágenes y Compose de producción | Dockerfiles de API, web (con Caddy) y sidecar con versiones fijas; migrador programático; `GET /api/ready`; tiempos de espera del pool | Despliegue desde cero con un comando | 1 R |
| **F2** Respaldo, observabilidad y runbook | `pg_dump` programado y prueba de restauración, métricas y alertas básicas, rotación de secretos, rollback | Restauración probada en una máquina limpia | 1 R |
| **F3** E2E y CI | Humo Playwright (inicio de sesión con TOTP, publicar, responder encuesta, consulta de IA) en CI contra el Compose | CI verde con el humo E2E | 0,5 R |

### B5 — Aceptación y piloto

Sesiones de campo y **línea base** de indicadores con el área; prueba de aceptación con usuarios reales (datos sintéticos primero); escala SUS; capacitación y cartilla; registro de software ante la DNDA; acta de entrega. Depende de decisiones externas (§9).

### B6 — Módulos opcionales posteriores al MVP

| Paquete | Contenido | Tamaño |
|---|---|---|
| **M1** Reincorporación del servicio de alimentación | Activarlo tras `@ModuleGate('snacks')`; corregir SEG-08 (estado de la confirmación pública y unicidad de entregas); desacoplar M2 del identificador de evento (`source_type` y `source_id`); pruebas de dos centros | 1 R |
| **M3** Control de equipos portátiles | Diagnóstico de portería con el área, diseño, kiosco con operación sin conexión y sincronización sin duplicados, visitantes, historial, reportes, rol Vigilante con TOTP | 3 R (más el diagnóstico) |

**Estimación gruesa** (con el ritmo de octubre; sin contar trámites externos): B0 ≈ 6,5 R · B1 ≈ 6 R · B2 ≈ 3 R · B3 ≈ 2 R · B4 ≈ 2,5 R → **≈ 20 rebanadas para el MVP**; B6 ≈ 4 R. A ocho rebanadas por semana de trabajo concentrado serían 3 semanas, pero el ritmo real depende de las revisiones y de las ventanas con el área; úsese como orden de magnitud, no como compromiso.

---

## 6. Orden y ruta crítica

```
B0 (A1 ✔ → S2a ✔ → S2b → C → D1 → D2 → E)
        └──▶ G0 ─▶ G1 ─▶ G2 ─▶ G3 ─▶ G4 ─▶ G5 ─▶ G6      (B1: IA Local)
                     └──▶ H1, H2 (B2) pueden ir en paralelo tras C
B3, B4 tras B1;  B5 en paralelo desde ya (trámites);  B6 después del MVP
```

- **G0 puede empezar ya** (solo requiere liberar RAM y ejecutar el banco). **G1 requiere C** (el módulo se registra y se protege con `@ModuleGate`). D1, D2 y E **no bloquean** a M11 y pueden intercalarse.
- **Ruta crítica real:** las decisiones y trámites externos (§9): jurídica (Ley 1581), titularidad y licencia (ADR-0010), el servidor del SENA (ADR-0020) y las sesiones de campo.

---

## 7. Gates y definición de hecho por paquete

1. `pnpm -r lint`, `build`, `typecheck` y `test` en verde; `ruff` y `pytest` en verde; `pnpm audit --prod --audit-level=high` limpio.
2. Pruebas nuevas por cada cambio de comportamiento. Para módulos: `MODULE_DISABLED` y aislamiento entre **dos** centros.
3. Suite de la API estable en tres corridas seguidas.
4. Trazabilidad actualizada (RF ↔ CU ↔ HU ↔ prueba ↔ evidencia) y columna «Estado de la corrección» del documento de hallazgos.
5. Revisión: `lawliet` (código) y `levi` (seguridad) al cierre de cada bloque, no de cada paquete.
6. Verificación local reproducible: `bash /tmp/opencode/bp/verify.sh` (copia en `infra/scripts/` cuando B4 la formalice). **Ejecutar las pruebas con la máquina descargada**: con el swap lleno las pruebas de la web agotan su tiempo y pnpm corta la suite de la API (ocurrió el 2026-10-30).

---

## 8. Riesgos principales

| Riesgo | Efecto | Mitigación |
|---|---|---|
| Latencia de la IA en CPU (la primera palabra está en el límite de 30 s con un modelo de 4 B) | Experiencia pobre para usuarios con baja alfabetización digital | Contexto de 3 trozos, respuesta en streaming con estado visible, nivel `qwen3.5:2b` como contingencia, GPU en el servidor del área si se necesita concurrencia |
| Modelos 2026 aún sin medir en esta máquina | La elección podría cambiar | Banco ejecutado antes de G3; criterios de aceptación escritos |
| Memoria del equipo de desarrollo (swap lleno por navegador y otras aplicaciones) | Pruebas inestables y procesos terminados por el sistema | Cerrar Chrome, LibreOffice y WhatsApp antes del banco y de las verificaciones |
| Alcance regional sin los otros centros confirmados | Requisitos y módulos de más o de menos | Pregunta abierta en ADR-0019; empezar con CCYT y activar módulos por centro |
| Datos personales (Ley 1581) | Bloqueo legal del piloto | Solo datos sintéticos hasta que jurídica apruebe; paquete técnico en D1 |
| Repositorio público con el documento de hallazgos | Expone debilidades abiertas con ruta y línea | No publicar (push) hasta cerrar altos, o mover el documento a un repositorio privado |
| Una sola persona opera todo | Cuello de botella | Pocas piezas, versiones fijas, runbook, automatización de despliegue |

---

## 9. Decisiones y acciones pendientes del autor

**Acciones que solo puede hacer el autor**

1. **Liberar la RAM** (cerrar Chrome, LibreOffice, WhatsApp y Firefox; conectar el cargador) y ejecutar el banco: `bash apps/ai/eval/run-bakeoff.sh --rapido --modelos qwen3.5:2b` (≈ 10 min, confirma que Qwen3.5 carga) y luego `bash apps/ai/eval/run-bakeoff.sh --modelos qwen3.5:4b,gemma4:e4b,qwen3.5:2b`.
2. **Actualizar el Ollama del sistema** (requiere `sudo`): `curl -fsSL https://ollama.com/install.sh | OLLAMA_VERSION=0.40.13 sh`. Hasta entonces el banco usa el Ollama de usuario (`~/.local/opt/ollama-0.40.13`, detenido, retirable según el §9 del informe de modelos).
3. **Habilitar «Private vulnerability reporting»** en GitHub (Settings → Code security): `SECURITY.md` depende de ello.
4. **Regenerar los secretos de `apps/api/.env`** si viene de la plantilla anterior (la API aborta y lo explica) y ejecutar `db:provision` con `APP_DB_PASSWORD` en la base de desarrollo existente.
5. **No hacer `git push`** de la rama hasta cerrar los hallazgos altos (el repositorio es público y el documento de hallazgos lista debilidades con ruta y línea) o mover ese documento a un lugar privado.

**Decisiones**

| # | Decisión | Propuesta por defecto |
|---|---|---|
| 1 | Centros de la Regional: nombres, códigos y coordinadores («tres» es un supuesto) | Crear el CCYT y los demás desde la interfaz «Centros» |
| 2 | ¿Rol «coordinación regional» y reportes agregados entre centros? | Fuera del MVP |
| 3 | Dónde correrá (ADR-0020): servidor del SENA con Compose y Caddy, acceso interno o también desde Internet | Servidor propio; capas gratuitas solo para demostraciones con datos sintéticos |
| 4 | Jurídica: base legal del tratamiento, menores y representante legal, inscripción en el RNBD, retención | Excluir menores del piloto hasta tener la evaluación |
| 5 | Titularidad y licencia (ADR-0010) | Sin cambios: no se agrega `LICENSE` |
| 6 | Alineación de los documentos de investigación (protocolo §10 y ficha §9 aún dicen «capas gratuitas»; `.docx` y póster) | Revisión del autor |
| 7 | `/api/me/modules` para un superadmin sin centro | `centerId: null`, `enabled` igual a `available` |

---

## 10. Registro de avance

| Fecha | Paquete | Estado | Evidencia |
|---|---|---|---|
| 2026-10-30 | Decisiones de alcance | ✔ | ADR-0019, ADR-0020, SPEC v0.4, ERS v0.3 |
| 2026-10-30 | Requisitos de 11 módulos y trazabilidad | ✔ | ERS §11: 57 RF · 53 CU · 57 HU · 14 RNF; matriz `05` |
| 2026-10-30 | SEG-14 Open Notebook expuesto | ✔ | API y UI en 127.0.0.1; verificado desde la IP del Wi-Fi y de Tailscale (código 000) |
| 2026-10-30 | A1 Configuración segura | ✔ | API 197/197, web 37/37, `pnpm audit --prod` en 0 |
| 2026-10-30 | S2a Autenticación y límites | ✔ | API 444/444 en tres corridas, web 37/37, ruff y pytest OK |
| 2026-10-30 | Banco de modelos de IA (`apps/ai/eval`) | ◐ | 284 pruebas del sidecar; recuperación medida (unidad@5 = 90,6 %); modelos de chat **pendientes de medir** (RAM) |
| 2026-10-30 | S2b Control de acceso, auditoría y aislamiento | ✔ | S2b-1: ABAC y auditoría atómica (API 482). S2b-2: helper `two-centers`, 7 archivos de aislamiento (146 pruebas) y matriz de permisos rol×ruta (79 pruebas; sabotaje comprobado). S2b-3: aislamiento de users, audit y centers (26; 16 mutantes detectados). Fugas reales halladas: ninguna |
| 2026-10-30 | Verificación global B0 (S2b) | ✔ | `verify.sh`: API 654/654 en 46 archivos, web 37/37, sidecar 284, lint 0 errores, build y tipos OK |
| 2026-10-30 | C1a Registro de módulos (núcleo) | ✔ | Catálogo y reglas puras, `MODULES_AVAILABLE`, migración 0023 (`center_modules` con RLS FORCE y `centers.code`), `CenterModulesService` con caché de 30 s, `@ModuleGate` + `ModuleEnabledGuard`, `GET /api/me/modules`, `GET` y `PUT /api/centers/:id/modules`. `verify.sh`: API 936/936 en 54 archivos (+282 pruebas, 8 archivos nuevos), web 37/37, sidecar 284, lint 0 errores, build y tipos OK; 17 de 17 defectos introducidos a propósito, detectados. **Falta** aplicar `@ModuleGate` a los controladores (C1b) y la interfaz «Centros» |
| 2026-10-30 | C1b Compuertas de módulo | ✔ | `@ModuleGate` + `ModuleEnabledGuard` último en M10 (por método, dentro del directorio), M6, M7, M8 y M1 (incluidos el historial de entregas y los acuses de eventos del controlador de notificaciones). Confirmación pública: 404 con `snacks` inactivo, idéntico a un token inexistente, y límite de uso intacto. Recordatorios de reuniones: reclamo por centro que omite los apagados, retoma lo vencido al reactivar y lo envía una sola vez; el relay entrega lo ya encolado (documentado y probado). Roles `cafeteria` y `porteria` ligados a `snacks` y `equipment`. `rolloutDefault` para lanzar M5 y M11 apagados en los centros existentes. Prueba de arquitectura (`module-gate.architecture.spec.ts`) y `MODULE_DISABLED` con dos centros por módulo. `verify.sh`: API 1115/1115 en 66 archivos (+179 pruebas, 12 archivos nuevos), web 37/37, sidecar 284, lint 0 errores, build y tipos OK; 18 de 18 defectos introducidos a propósito, detectados. **Falta** la interfaz (C2): menú y rutas que ocultan lo inactivo, aviso ante `MODULE_DISABLED` y la página «Centros»; y, antes de activar `snacks`, SEG-08 (B6/M1) |
| 2026-10-31 | C2 Interfaz de módulos y página «Centros» | ✔ | `ModulesProvider`, menú por módulos activos, aviso `MODULE_DISABLED`, `CentersPage` con interruptores y confirmación; web 139/139 en 18 archivos. Defecto hallado en la verificación: desactivar se aplicaba sin confirmar (8 pruebas lo detectaron) y se corrigió |
| 2026-10-31 | D1a Notificaciones fiables | ✔ | Migraciones 0024 (arrendamiento del outbox y del envío) y 0025 (`source_type`/`source_id`: M2 desacoplado de M1); 106 pruebas del hub; 4/4 sabotajes detectados (sin `jobId`, publicar antes de encolar, encolar fuera de la transacción, publicar sin condición de estado) |
| 2026-10-31 | P1 PWA instalable y segura | ✔ | `vite-plugin-pwa` 2.0 con Workbox 7.4 (`injectManifest`), manifest e iconos, página «Sin conexión», aviso de actualización y botón de instalación; web 294/294; humo real en Chromium 5/5 en dos corridas; el sabotaje «cachear `/api`» fue detectado |
| 2026-10-31 | D1b Preferencias, silencio y consentimiento en todo envío real | ✔ (técnico) | L4 corregido y SEG-07 parcial (falta lo jurídico). Migración 0026: `learners.user_id` (índice único parcial) e `is_minor`, correo normalizado y único por centro (relleno centro por centro; se detiene si hay repetidos), `consents` con titular o representante legal y evidencia, `notifications.recipient_learner_id` y `status_reason`. `enqueue` resuelve la cuenta en lote dentro de la transacción del productor; consentimiento vigente exigido en segmentos, `enqueue` y despacho; estados `skipped` y `cancelled` con motivo; crítico = cancelación de una reunión en las próximas 24 h. `verify.sh`: API 1256/1256 en 79 archivos (+49 pruebas, 4 archivos nuevos), web 294/294, sidecar 284, lint 0 errores, build y tipos OK; `drizzle-kit check` sin diferencias; 12 de 12 mutaciones detectadas |
| 2026-11-02 | D2 Anonimato de encuestas | ✔ | Migraciones 0028 (participación, fecha y RLS) y 0029 (relleno y CHECK de k ≥ 5): `survey_participation` `(survey_id, learner_id)` PK, sin vínculo con la respuesta ni hora, RLS+GRANT; `submitted_at` pasa a `date`; participación obligatoria también en anónimas (409 al repetir) y `answered` se calcula desde ella; resultados anónimos solo con encuesta `cerrada` y k ≥ 5; supresión complementaria fusiona los grupos bajo k en «Otros»; `POST /surveys/:id/close` audita; `csvCell` neutraliza fórmulas. Encuestas 21/21, seguridad 132/132, API 1286/1286; 5/5 mutaciones detectadas. |
| 2026-11-02 | E Sesión y cuenta | ✔ | ADR-0021 implementado: token de acceso solo en memoria, refresh rotativo en cookie `httpOnly` con reutilización detectada, cambio de contraseña obligatorio, reinicio de TOTP por superadmin y diálogo de expiración sin perder la vista. API de sesión 21/21; web 316/316 en 30 archivos; 3/3 mutaciones web (vuelo único, reintento y token en `sessionStorage`) detectadas. |
| 2026-11-02 | M5 Informes (H1) | ✔ | Backend `/reports/summary`, comparación de periodos, exportación CSV/XLSX/PDF y envío programado por el hub; tablero `ReportsPage`, `@ModuleGate('reports')` y rollout; 7/7 integración y 3/3 web. |
| 2026-11-02 | M11 IA Local (G1–G5) | ✔ | Migraciones 0030/0031 con pgvector (documentos, fragmentos, HNSW, RLS), sidecar FastAPI (embeddings, RAG con citas, clasificación, TXT/MD/HTML/PDF/DOCX), API NestJS con permisos/auditoría, pantalla `LocalAiPage`, versión documental y política de datos; 9/9 sidecar, 8/8 integración con doble, **1/1 RAG real con `qwen3.5:2b`**; prueba de red aislada y detector avanzado de nombres pendientes. |
