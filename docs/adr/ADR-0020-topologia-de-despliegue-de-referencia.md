# ADR-0020: Topología de despliegue de referencia

- **Estado:** Propuesta (valor por defecto de fAb Orq; pendiente de confirmación del autor)
- **Fecha:** 2026-10-30
- **Decisores:** propuesta de fAb Orq; decide Nelson Fabián Gallego Sánchez (semillerista, autor del proyecto). Consultas pendientes: TI de la Regional (servidor, red, dominio y si el acceso es solo interno o también desde Internet) y oficina jurídica del SENA (tratamiento de datos personales).
- **Ámbito:** dónde y cómo corre BienestarPro en producción. Es una topología de referencia, no un manual de operación. La autenticación y las sesiones se deciden en un ADR aparte.
- **Relacionados:** [ADR-0007](./ADR-0007-topologia-free-tier-migracion-vps.md) (se mantiene, solo para demostraciones con datos sintéticos) · [ADR-0003](./ADR-0003-postgresql-rls-multi-tenant.md) · [ADR-0004](./ADR-0004-hub-notificaciones-outbox-bullmq.md) · ADR-0009 (IA local y RAG, en redacción) · [ADR-0019](./ADR-0019-alcance-regional-y-modulos-activables.md) · RF-38, RF-45 · RNF-03, RNF-05, RNF-06, RNF-11

## Contexto y problema

ADR-0007 (2026-10-09) decidió salir con capas gratuitas gestionadas, fijó cuatro criterios de migración a un VPS (D4) y dejó anotada una tensión pendiente con RNF-06. Desde entonces cambió el contexto:

1. **Entra la IA Local (M11).** RF-45 y RNF-06 exigen que la inferencia corra en la infraestructura del área y que los datos de la consulta no salgan de ella. Un modelo de lenguaje local necesita un servidor con memoria suficiente (ver «Dimensionamiento orientativo»). Las capas gratuitas no lo ofrecen.
2. **El alcance es regional (ADR-0019).** Un solo despliegue guarda datos personales de aprendices, algunos menores de edad, de varios centros. El aislamiento entre centros y la residencia de los datos dejan de ser un riesgo teórico.
3. **El código muestra límites de las capas gratuitas.** El relay del outbox (cada 10 s) y el planificador de recordatorios de reuniones (cada 30 s) son `setInterval` dentro del proceso de la API (`notifications.relay.ts` y `meetings.scheduler.ts`). Si la plataforma suspende el proceso por inactividad, esos temporizadores no corren y los avisos y recordatorios se atrasan hasta que llegue una petición (RF-38, RNF-05).

Con la IA Local y el alcance regional se cumple el criterio (d) de ADR-0007 D4, un requisito institucional de residencia de datos. Los temporizadores apuntan además al criterio (b), arranques en frío. Según ADR-0007 D5, la migración se documenta en su propio ADR: este es ese ADR.

**Marco legal.** El art. 26 de la Ley 1581 de 2012 prohíbe transferir datos personales a países que no ofrezcan un nivel adecuado de protección, según los estándares de la Superintendencia de Industria y Comercio (SIC). Exceptúa, entre otros casos, la autorización expresa e inequívoca del titular, y en los demás casos exige una declaración de conformidad de la SIC. Alojar datos en un proveedor extranjero puede calificarse como transferencia o como transmisión a un encargado (Decreto 1074 de 2015). La calificación y la lista vigente de países con nivel adecuado deben confirmarlas la oficina jurídica del SENA. Este ADR no es un concepto jurídico.

Estado actual de `infra/`: solo hay un `docker-compose.dev.yml` con PostgreSQL y Redis de desarrollo, el stack de Open Notebook y scripts auxiliares. No existen Dockerfile de la API, compose de producción, migrador, endpoint de readiness, respaldos ni runbook.

Restricciones: sin presupuesto de infraestructura; la operación recae en una persona; los datos de aprendices están bajo la Ley 1581 (RNF-03); la misma pila debe correr en el portátil de desarrollo, en una demostración y en producción.

## Drivers de decisión

Atributos de calidad (ISO/IEC 25010), en orden de prioridad:

1. **Seguridad y residencia de datos** (RNF-06, RNF-03). Datos e inferencia dentro de la infraestructura del SENA.
2. **Fiabilidad** (disponibilidad y recuperabilidad; RNF-05). El relay y el planificador siempre en marcha; respaldos que se puedan restaurar.
3. **Mantenibilidad y operabilidad.** Poco que operar para una sola persona: una topología reproducible (Compose) con versiones fijas.
4. **Eficiencia de desempeño** (RNF-05: latencia P95 menor a 300 ms en lecturas y disponibilidad de 99 % en horario operativo; ambos valores son propuestos y están por confirmar). Sin arranques en frío y con una inferencia local de latencia aceptable.
5. **Seguridad de sesión.** Web y API en el mismo origen, para poder usar cookies `httpOnly` con `SameSite=Strict`.
6. **Costo.** Sin gasto adicional en proveedores.
7. **Portabilidad.** La misma pila en el portátil de desarrollo, en un VPS y en un servidor del SENA.

## Alternativas consideradas

Los datos de los proveedores salen de su documentación, consultada el 2026-10-30 (ver Enlaces).

1. **Opción A: capas gratuitas** (ADR-0007): Neon (PostgreSQL), Upstash (Redis), Render (API) y Vercel (web).
   - Pros: costo directo cero. Sin servidores que mantener. TLS incluido. Despliegue rápido. Sirve para demostraciones con datos sintéticos.
   - Contras:
     - Los datos personales quedarían en proveedores externos a la infraestructura del SENA y, según la región, fuera del país. Choca con RNF-06 y obliga al análisis del art. 26 (ver Marco legal).
     - Los planes gratuitos no son para producción. Render indica que sus instancias gratuitas no deben usarse en producción, y Vercel Hobby se limita a uso personal y no comercial.
     - Arranques en frío. Render suspende un servicio web gratuito tras 15 minutos sin tráfico y tarda cerca de un minuto en reactivarlo. Con el proceso suspendido, el relay y el planificador no corren. Neon suspende el cómputo gratuito tras 5 minutos, pero lo reactiva en unos cientos de milisegundos.
     - Render bloquea en sus servicios gratuitos la salida por los puertos SMTP 25, 465 y 587. El adaptador de correo por SMTP tendría que cambiar a un proveedor con API HTTP.
     - Web y API quedan en orígenes distintos (Vercel y Render). Eso obliga a usar CORS y descarta una cookie `SameSite=Strict`: el token quedaría al alcance de JavaScript, con el riesgo que implica ante XSS ([SEG-11](../04-construccion/02-hallazgos-auditoria-pre-entrega-2026-10-30.md#seg-11)).
     - BullMQ consulta Redis incluso sin trabajo en cola. Upstash lo advierte como fuente de sobrecosto en su plan por petición.
     - No puede alojar Ollama ni el sidecar de IA. M11 no cabe, y RF-45 exige inferencia local.
2. **Opción B: VPS comercial.**
   - Pros: control total con la misma pila Compose. Sin arranques en frío. IP pública y DNS propios. Se aprovisiona en horas y no depende del calendario institucional.
   - Contras: tiene costo mensual y el proyecto no tiene presupuesto asignado (no se ha cotizado). Los datos quedan en un tercero: si el proveedor está fuera del país aplica lo mismo que en la opción A, y si es nacional hace falta un contrato de transmisión y revisión jurídica. Sin GPU la IA responde con más latencia (ver «Dimensionamiento orientativo»), y un VPS con GPU eleva el costo. Exige las mismas tareas de operación que la opción C (parches, firewall, respaldos) sin la ventaja de tener los datos en el SENA.
3. **Opción C (elegida): servidor propio del SENA con Docker Compose y Caddy.**
   - Pros: los datos, las colas, los vectores y la inferencia permanecen en infraestructura del SENA (RNF-06, RF-45). Costo directo adicional cero si el SENA aporta el equipo. Mismo origen: cookie `httpOnly` con `SameSite=Strict` y sin CORS en producción. Sin arranques en frío, así que el relay y el planificador corren de forma continua. La IA Local es viable en el mismo servidor. Solo Caddy publica puertos. La misma pila corre en el portátil, en una demostración y en producción.
   - Contras:
     - Depende de que el SENA aporte servidor, red, IP pública y dominio, sin plazo confirmado.
     - La operación recae en una persona (parches, imágenes, respaldos, monitoreo, rotación de secretos), sin runbook ni automatización hoy. El factor de bus es uno.
     - Es un solo nodo sin alta disponibilidad: la disponibilidad es la del servidor y la de la red del centro.
      - HTTPS: Caddy obtiene certificados públicos de forma automática con un dominio público y los puertos 80 o 443 alcanzables desde Internet. Sin puertos abiertos solo sirve el reto DNS, que exige compilar Caddy con el complemento del proveedor de DNS y entregarle credenciales. Si no, quedaría un certificado institucional o la CA interna de Caddy, confiable únicamente donde se instale su certificado raíz, algo inviable en cada teléfono de aprendiz.
     - Exponer un servidor con datos de menores a Internet exige endurecimiento: firewall, SSH por llave y actualizaciones de seguridad.
     - API, base de datos e IA comparten máquina y compiten por memoria.
4. **Opción D: híbrido.** La web estática en una CDN gratuita, o la API en la nube, con PostgreSQL y la IA en el SENA.
   - Pros: la web se sirve desde una CDN sin carga para el servidor del SENA.
   - Contras: dos orígenes, así que se pierde la cookie `SameSite=Strict` y vuelve CORS. Si la API queda en la nube, los datos personales viajan a un tercero en cada petición y reaparece el problema de RNF-06. Si la API queda en el SENA, el ahorro es solo servir archivos estáticos, algo que Caddy ya hace. Hay dos modelos de despliegue y dos de falla. No resuelve nada que la opción C no resuelva.

## Decisión

Proponemos la **opción C**: un servidor propio del SENA (de la Regional o de un centro) con Docker Compose y Caddy. Las capas gratuitas quedan **solo para demostraciones con datos sintéticos**; ADR-0007 se mantiene para ese uso.

**Por qué C.** En lo técnico, es la única opción que cumple a la vez RNF-06 (datos e inferencia en el SENA), RF-45 (inferencia local) y la necesidad de temporizadores siempre activos, y deja web y API en el mismo origen. En lo económico, el costo directo adicional es cero si el SENA aporta el equipo. El costo real se paga en tiempo de operación del autor, y en la espera de una decisión institucional que hoy no está confirmada.

### Servicios

| Servicio | Función | Exposición |
|---|---|---|
| `caddy` | HTTPS y proxy inverso. Sirve la web compilada en `/` y envía `/api` a la API sin reescribir la ruta (la API ya usa el prefijo `/api`) | Puertos 80 y 443 |
| `api` | NestJS: monolito modular, relay del outbox y planificadores | Red interna |
| `postgres` | PostgreSQL con `pgvector` (imagen `pgvector/pgvector:pg17`) | Red interna |
| `redis` | Colas BullMQ | Red interna |
| `ai` | Sidecar FastAPI (`apps/ai`): ETL, informes y RAG. Solo atiende a la API, con un token de servicio | Red interna |
| `ollama` | Inferencia local: modelo de chat y modelo de embeddings | Red interna |

### Reglas

1. **Solo Caddy publica puertos.** PostgreSQL, Redis, el sidecar y Ollama quedan en la red interna de Compose, sin puertos publicados en el anfitrión.
2. **Mismo origen.** El navegador solo habla con Caddy. En producción no hace falta CORS y se puede usar una cookie `httpOnly; Secure; SameSite=Strict` para el refresh token. La autenticación y las sesiones se deciden en un ADR aparte (previsto como ADR-0021). En desarrollo, el servidor de Vite hace proxy de `/api` para conservar el mismo origen.
3. **Datos e inferencia dentro del SENA.** La base, las colas, los vectores y los modelos corren en el servidor. Una consulta a la IA Local no sale de la máquina.
4. **Excepción explícita: los canales de notificación.** El correo, WhatsApp (Meta Cloud API) y el push web envían a sus proveedores el destinatario y el contenido del aviso. Esa salida es inherente al producto. Su base jurídica (autorización del titular, mensajes con los datos mínimos) se trata en ADR-0001 (pendiente) y ADR-0011, no en este ADR.
5. **Tres entornos.** Desarrollo: portátil con el Compose de desarrollo. Demostración: capas gratuitas con datos sintéticos (ADR-0007). Producción: esta topología.
6. **Condición para operar con datos reales.** La evaluación ética de SENNOVA (ADR-0007 D3) y el concepto jurídico sobre los canales de notificación.
7. **Límites de memoria.** Los contenedores `ai` y `ollama` llevan límite de memoria en Compose para que no desplacen a PostgreSQL.

### Dimensionamiento orientativo para el sidecar de IA

- El mínimo orientativo es una máquina con **16 GB de RAM y sin GPU**.
- Una GPU reduce la latencia de las respuestas.
- El modelo de chat, el de embeddings, la cuantización y las latencias medidas se deciden en **ADR-0009**. Este ADR no fija ninguno.

## Consecuencias

### Positivas

- Los datos personales y la inferencia permanecen en infraestructura del SENA (RNF-06, RF-45).
- Sin arranques en frío: el relay y el planificador corren de forma continua (RF-38).
- Mismo origen: cookie `httpOnly` con `SameSite=Strict` y sin CORS en producción.
- Una sola topología reproducible, igual en lo esencial en desarrollo, demostración y producción.
- Costo directo de infraestructura adicional cero, si el SENA aporta el servidor.
- Superficie de red mínima: solo los puertos 80 y 443.

### Negativas y trade-offs

- Depende de una decisión institucional no confirmada: servidor, red, IP pública y dominio, con los plazos propios del SENA.
- La carga operativa recae en el autor: parches del sistema, actualización de imágenes, respaldos, monitoreo y rotación de secretos. Hoy no hay runbook ni automatización.
- Un solo nodo: la disponibilidad es la del servidor y la de la red del centro. RNF-05 (99 % en horario operativo) no se puede garantizar todavía.
- Este ADR asume que el servicio debe poder alcanzarse también desde fuera de la red del SENA: el aprendiz confirma asistencia y responde encuestas desde su dispositivo (SPEC §3). En ese caso hace falta un dominio del SENA y los puertos 80 y 443 abiertos hacia Internet, y por tanto un trámite con TI. TI debe confirmar si el acceso es solo interno o también externo.
- La IA compite por RAM y CPU con la base de datos y la API. Si los límites de memoria no bastan, hay que separar la IA a otra máquina.
- Falta construir: Dockerfiles de la API y del sidecar, compose de producción, Caddyfile, migrador, endpoint de readiness, logs estructurados (RNF-11), respaldos y runbook. Es deuda hasta que se haga.

### Riesgos

| Riesgo | Mitigación |
|---|---|
| El SENA no aporta el servidor a tiempo. | Plan B: opción B (VPS con contrato de transmisión y concepto jurídico), o seguir con datos sintéticos en la demostración. Fecha límite por acordar con el autor. |
| Pérdida de datos por la falla del único nodo, con respaldos sin probar. | Respaldos de PostgreSQL en un destino distinto del servidor y restauración probada antes de cargar datos reales. RPO y RTO por definir. |
| Servidor expuesto a Internet con datos de menores. | Solo los puertos 80 y 443; firewall; SSH por llave; actualizaciones de seguridad; revisión de configuración segura previa al piloto (R-06 del threat model). |
| Factor de bus uno en la operación. | Runbook, automatización y una segunda persona con acceso (semillerista vinculado, ADR-0013 D5). |
| La IA desplaza a la base de datos por memoria. | Límites de memoria en Compose; separar la IA si hace falta. |

### Neutrales

- ADR-0007 queda vigente solo para demostraciones. Este ADR cumple su D5: documenta en un ADR propio la migración que dispara el criterio (d) de D4.
- La decisión de sesiones (cookie `httpOnly`) se apoya en el mismo origen que esta topología.

### Documentos que hoy describen el piloto en capas gratuitas

Si el autor confirma este ADR, deben revisarse para que digan lo mismo. Este ADR no los edita:

- `docs/02-arquitectura/00-arquitectura-referencia.md` (diagrama de contenedores free-tier).
- `docs/02-arquitectura/03-threat-model.md` (T-33 y R-01).
- `docs/04-construccion/00-plan-construccion.md` (staging en free-tier).
- `docs/sennova/01-protocolo-investigacion.md` (presupuesto: infraestructura en capas gratuitas, USD 0) y `docs/sennova/02-ficha-registro-proyecto.md` (ejecución en especie con capas gratuitas).
- El `.docx` del proyecto, el póster y la ponencia («costo directo mínimo: capas gratuitas»).

Actualización 2026-10-30: los documentos de `docs/` de esta lista ya llevan una nota de alcance fechada que remite a este ADR y a ADR-0019 (en el protocolo y la ficha se agregó solo la nota, sin tocar el presupuesto). El `.docx`, el póster y la ponencia siguen pendientes.

## Cumplimiento / verificación

1. **Aislamiento de red de la IA.** Con la salida a Internet bloqueada para los contenedores `ai` y `ollama`, una consulta a la IA Local se responde igual. Es la evidencia de RF-45 y RNF-06.
2. **Superficie de red.** `docker compose ps` y un escaneo de puertos desde otra máquina muestran solo los puertos 80 y 443 abiertos.
3. **Temporizadores continuos.** La edad del evento más antiguo pendiente en el outbox se mantiene bajo un umbral (propuesta: 60 s), y un recordatorio de reunión vencido se encola dentro de los 30 s siguientes, en una prueba de 24 horas.
4. **Disponibilidad y latencia.** Medición de P95 y de disponibilidad en horario operativo durante el piloto (RNF-05), y una prueba de carga antes de fijar el hardware definitivo.
5. **Respaldos.** Restauración completa en una máquina limpia antes de cargar datos reales.
6. **Mismo origen.** La aplicación funciona sin CORS en producción, y cuando exista el ADR de sesiones la cookie del refresh sale con `HttpOnly; Secure; SameSite=Strict`.
7. **Revisión formal.** TI del SENA confirma servidor, red y dominio. Jurídica confirma el tratamiento de datos y los canales de notificación. Se confirma o se reemplaza este ADR antes de operar con datos reales.
8. **Criterios para reabrir esta decisión.** El SENA no entrega servidor; la disponibilidad queda bajo 99 % en horario operativo; la IA exige una GPU y no hay presupuesto; cambia la normativa.
9. **Código.** Pendiente. `infra/` hoy solo contiene el compose de desarrollo.

## Enlaces

- [ADR-0007](./ADR-0007-topologia-free-tier-migracion-vps.md), [ADR-0019](./ADR-0019-alcance-regional-y-modulos-activables.md), ADR-0009 (IA local y RAG, en redacción)
- `SPEC.md` v0.4 §4 (arquitectura) y §9 (riesgos)
- `docs/01-requisitos/01-ers-borrador-v0.1.md` (RF-38, RF-45, RNF-03, RNF-05, RNF-06, RNF-11)
- `docs/02-arquitectura/03-threat-model.md` (T-33, R-01, R-06)
- [Hallazgos de la auditoría previa a la entrega del 2026-10-30](../04-construccion/02-hallazgos-auditoria-pre-entrega-2026-10-30.md) (commit auditado `875dbd2`): [SEG-11](../04-construccion/02-hallazgos-auditoria-pre-entrega-2026-10-30.md#seg-11), sesión y cabeceras de seguridad
- Fuentes consultadas el 2026-10-30:
  - Ley 1581 de 2012, art. 26: <http://www.secretariasenado.gov.co/senado/basedoc/ley_1581_2012.html>
  - Render, instancias gratuitas: <https://render.com/docs/free>
  - Neon, escala a cero: <https://neon.com/docs/introduction/scale-to-zero>
  - Upstash, BullMQ: <https://upstash.com/docs/redis/integrations/bullmq>
  - Vercel, plan Hobby: <https://vercel.com/docs/plans/hobby>
  - Caddy, HTTPS automático: <https://caddyserver.com/docs/automatic-https>
