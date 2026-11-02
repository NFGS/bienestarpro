# Infraestructura de BienestarPro

Esta carpeta reúne lo necesario para correr BienestarPro en desarrollo y la receta mínima para producción. La topología de producción de referencia (servidor propio con Docker Compose y Caddy) está **propuesta** en [ADR-0020](../docs/adr/ADR-0020-topologia-de-despliegue-de-referencia.md); todavía no existen el Dockerfile de la API, el compose de producción, el Caddyfile, los respaldos ni el runbook (ver «Pendiente» al final).

| Ruta | Contenido |
|---|---|
| `docker-compose.dev.yml` | PostgreSQL 17 y Redis 7 de **desarrollo**, enlazados solo a `127.0.0.1` |
| `scripts/verify.sh` | Gates completos con PostgreSQL/pgvector y Redis efímeros |
| `scripts/verify-ai-network-isolation.sh` | Prueba real en Docker: loopback disponible y egreso bloqueado |
| `scripts/` | Respaldo, reindexado y configuración de proveedores de **Open Notebook** |
| `open-notebook/` | Copia versionada, sin secretos, del stack de Open Notebook (**aparte** de BienestarPro; ver el final de este documento) |

## Desarrollo local

Requisitos: Docker, Node 24 o superior y pnpm (la versión exacta está en `packageManager` del `package.json` de la raíz).

```bash
# 1. Servicios: PostgreSQL en 127.0.0.1:5434 y Redis en 127.0.0.1:6381
docker compose -f infra/docker-compose.dev.yml up -d

# 2. Variables: copia la plantilla y ajústala (el archivo .env no se versiona)
cp apps/api/.env.example apps/api/.env
pnpm install

# 3. Orden obligatorio: migrar -> aprovisionar -> (sembrar) -> arrancar
pnpm --filter @bienestarpro/api db:migrate      # crea el esquema con el rol propietario
pnpm --filter @bienestarpro/api db:provision    # fija la clave del rol de aplicación y activa su LOGIN
DEMO_PASSWORD='<una clave local de 12+ caracteres>' \
  pnpm --filter @bienestarpro/api db:seed -- --demo   # cuenta de demostración (solo desarrollo)

# 4. API y web
pnpm --filter @bienestarpro/api build && pnpm --filter @bienestarpro/api start
pnpm dev:web                                    # http://localhost:5173
```

Por qué dos roles: las migraciones las ejecuta el rol **propietario** (`bienestarpro`), y la API trabaja con el rol de **aplicación** (`bienestarpro_app`), que no es superusuario ni omite RLS. Así las políticas de aislamiento entre centros se aplican siempre. La migración `0005` crea ese rol sin clave y sin LOGIN; `db:provision` le pone la clave y activa el LOGIN. La clave no está en ninguna migración ni en el repositorio.

En lugar de `--demo` puedes crear tu propio primer administrador (rol `superadmin`) con `BOOTSTRAP_ADMIN_EMAIL`, `BOOTSTRAP_ADMIN_DOCUMENT`, `BOOTSTRAP_ADMIN_PASSWORD` y `BOOTSTRAP_CENTER_NAME`; el seed es idempotente y nunca restablece una contraseña. Los scripts de evidencia (`apps/web/scripts/`) reciben sus credenciales por `EVIDENCE_*`.

### Variables de entorno

La plantilla comentada es [`apps/api/.env.example`](../apps/api/.env.example). Al arrancar, la API valida la configuración y, si hay errores, **se detiene mostrando todos los problemas juntos** (código de salida 1).

| Variable | La leen | Notas |
|---|---|---|
| `NODE_ENV` | API, `db:provision`, `db:seed` | `production` activa las reglas estrictas de abajo |
| `DATABASE_URL` | API | Rol de **aplicación** (`bienestarpro_app`). Obligatoria |
| `MIGRATIONS_DATABASE_URL` | `db:migrate`, `db:provision`, `db:seed` | Rol **propietario**. Sin valor de respaldo |
| `APP_DB_PASSWORD` | `db:provision` | Clave del rol de aplicación; debe ser la misma que lleva `DATABASE_URL` |
| `JWT_SECRET` | API | Obligatoria, sin valor por defecto |
| `TOTP_ENCRYPTION_KEY` | API | Obligatoria: hexadecimal de 32 bytes (64 caracteres) |
| `REDIS_URL` | API | Colas de notificaciones. Obligatoria en producción |
| `SMTP_URL`, `SMTP_FROM` | API | Correo. `SMTP_URL` es obligatoria en producción |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | API y PWA | Web Push (M2/RF-23). Sin el par VAPID el canal push queda apagado y la cascada sigue con WhatsApp/correo. Genera las claves con `npx web-push generate-vapid-keys`; la pública se entrega a la PWA y la privada nunca sale del servidor |
| `CORS_ORIGINS` | API | Orígenes separados por coma. En producción: https, sin comodines, con el origen exacto (sin barra final) |
| `JWT_ACCESS_TTL`, `PORT` | API | Opcionales (900 s y 3001) |
| `HOST` | API | Dirección de escucha. Por defecto `127.0.0.1`; **obligatoria y explícita en producción** (ver «Red, límites de uso y cabeceras») |
| `TRUST_PROXY` | API | Proxy inverso de confianza (`false` por defecto). **Detrás de Caddy hay que activarla** |
| `BODY_LIMIT_BYTES` | API | Tamaño máximo del cuerpo de una petición (1 MiB por defecto) |
| `RATE_LIMIT_MAX`, `RATE_LIMIT_WINDOW`, `RATE_LIMIT_LOGIN_MAX`, `RATE_LIMIT_PUBLIC_MAX`, `RATE_LIMIT_ENABLED` | API | Límites de uso por IP (300, 60 s, 10 y 30 por defecto; activado) |
| `LOG_LEVEL` | API | Nivel de los registros JSON: `info` por defecto |
| `NOTIFICATIONS_DEV_ECHO` | API | Solo desarrollo: el canal de correo de consola también escribe el cuerpo del mensaje. Se rechaza en producción |
| `MODULES_AVAILABLE` | API | Opcional. Módulos que ofrece el despliegue, por clave y separados por coma. Vacía o ausente = todos los implementados. Ver «Módulos disponibles y activos» |
| `BOOTSTRAP_*`, `ALLOW_PRODUCTION_SEED`, `DEMO_PASSWORD` | `db:seed` | Ver arriba |
| `VITE_API_URL` | `pnpm --filter @bienestarpro/web build:release` | Obligatoria en ese build; en el resto de builds no |

Con `NODE_ENV=production` la API exige además: `JWT_SECRET` de 32 caracteres o más y sin marcadores de ejemplo; `TOTP_ENCRYPTION_KEY` sin patrones repetitivos; `REDIS_URL`, `SMTP_URL`, `CORS_ORIGINS` y `HOST` definidas; `NOTIFICATIONS_DEV_ECHO` distinto de `true`; y una clave de base de datos que no sea la de desarrollo. Si falta `TRUST_PROXY` en producción la API arranca, pero avisa (ver más abajo). Fuera de producción, un secreto débil solo produce una advertencia, así que **todo despliegue accesible desde Internet, incluida una demostración, debe arrancar con `NODE_ENV=production`**.

### Web Push (M2)

El hub entrega por push solo si la cuenta tiene una suscripción registrada desde la PWA; sin
suscripción, el canal se omite y la cascada sigue con WhatsApp o correo. La PWA pide permiso y
registra el navegador desde **Preferencias → Activar push en este navegador**. La API expone
`GET /api/me/push-subscriptions/public-key`, `POST /api/me/push-subscriptions` y
`DELETE /api/me/push-subscriptions`; cada fila queda aislada por centro con RLS. Las
suscripciones que el proveedor rechaza con 404/410 se eliminan automáticamente. Para producción,
genera el par VAPID una sola vez, guárdalo fuera del repositorio y define también un
`VAPID_SUBJECT` de contacto (`mailto:` o `https:`).

### Red, límites de uso y cabeceras

**Dirección de escucha (`HOST`).** Fuera de producción la API escucha solo en `127.0.0.1`, de modo que no queda abierta a la red local de quien desarrolla. En producción no hay valor por defecto: hay que escribirlo. Usa `0.0.0.0` si la API corre dentro de un contenedor detrás de Caddy (el puerto de la API no se publica; solo Caddy publica el 80 y el 443) y `127.0.0.1` si Caddy corre en el mismo equipo.

**Proxy inverso (`TRUST_PROXY`).** Por defecto la API toma como IP del cliente la de la conexión e ignora `X-Forwarded-For`. Detrás de Caddy esa IP sería la de Caddy para todo el mundo, y los límites de uso se agotarían para todos a la vez, así que **hay que activarla**:

| Despliegue | Valor |
|---|---|
| Caddy y la API en la misma red de Docker (ADR-0020) | `TRUST_PROXY=uniquelocal` (o el CIDR exacto de esa red, p. ej. `172.18.0.0/16`) |
| Caddy en el mismo equipo que la API | `TRUST_PROXY=loopback` |
| La API se expone sin proxy | sin definir, o `false` |

También acepta una lista de IP, CIDR y preajustes separados por coma, o `true` (confía en cualquier origen: úsalo solo si la API no es alcanzable sin pasar por el proxy, porque un cliente podría escribir su propio `X-Forwarded-For`). **No admite un número de saltos:** Fastify 5 lo trata como «no confiar en nadie», y la validación de arranque lo rechaza para que no falle en silencio. Para comprobarlo, `GET /api/health` desde otro equipo debe registrar la IP real del cliente en el campo `req.remoteAddress` del registro.

**Límites de uso por IP.** Hay tres grupos con contador propio por IP y ventana de `RATE_LIMIT_WINDOW` segundos (60 por defecto):

| Grupo | Rutas | Máximo por defecto |
|---|---|---|
| ingreso | `POST /api/auth/login` | `RATE_LIMIT_LOGIN_MAX` = 10 |
| públicos | `/api/public/*` | `RATE_LIMIT_PUBLIC_MAX` = 30 |
| general | todo lo demás | `RATE_LIMIT_MAX` = 300 |

Al excederlos la API responde `429` con un mensaje en español y la cabecera `Retry-After` (segundos). El contador vive en Redis si hay `REDIS_URL` (se comparte entre instancias de la API) y en memoria si no. Si Redis no responde, el limitador deja pasar las peticiones y lo avisa una vez en el registro: la API sigue disponible y el bloqueo por cuenta de `/api/auth/login` (5 intentos fallidos, 15 minutos) sigue activo. `RATE_LIMIT_ENABLED=false` apaga el limitador y la API lo advierte en producción.

> **Redes con una sola IP de salida.** Un centro de formación suele salir a Internet por una única IP (NAT): todas sus personas comparten los cupos. Los 10 ingresos por minuto son un buen valor para empezar, pero una clase que ingresa a la vez para responder una encuesta puede agotarlos. Si ocurre, sube `RATE_LIMIT_LOGIN_MAX`; cada cuenta sigue bloqueándose tras 5 intentos fallidos, pero un tope mayor deja más margen para probar una misma clave contra muchas cuentas.

**Cabeceras de seguridad (`@fastify/helmet`).** Toda respuesta de la API lleva `Content-Security-Policy: default-src 'none'` (sin `'self'`), `frame-ancestors 'none'`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer` y `X-Content-Type-Options: nosniff`. `Strict-Transport-Security` se envía solo con `NODE_ENV=production`. Las respuestas `429` también llevan las cabeceras CORS y de seguridad.

**Tamaño del cuerpo.** `BODY_LIMIT_BYTES` (1 MiB por defecto); un cuerpo mayor recibe `413`.

### Módulos disponibles y activos (ADR-0019)

Son dos niveles distintos, y conviene no confundirlos:

| Nivel | Quién lo fija | Dónde vive | Qué significa |
|---|---|---|---|
| **Disponible** | Quien despliega | Variable `MODULES_AVAILABLE` | El despliegue ofrece el módulo. Si no está disponible, no se puede activar en ningún centro y se comporta como inactivo en todos, aunque tenga una fila `enabled = true` |
| **Activo** | El superadmin | Tabla `center_modules` (una fila por centro y módulo, con RLS) | El centro usa el módulo. Sin fila rige el valor por defecto del registro, así que agregar un módulo nuevo no exige rellenar filas |

`MODULES_AVAILABLE` es una lista de claves separadas por coma: `administration`, `directory`, `notifications`, `emergency_contacts`, `publications`, `surveys`, `meetings`, `reports`, `local_ai`, `snacks` y `equipment`. Vacía o ausente significa «todos los módulos implementados» (hoy ocho: los tres núcleo, `emergency_contacts`, `publications`, `surveys`, `meetings` y `snacks`). Los núcleo (`administration`, `directory`, `notifications`) siempre están disponibles aunque no se listen. Una clave desconocida **detiene el arranque** con un mensaje que lista las válidas; listar `reports`, `local_ai` o `equipment`, que todavía no existen, solo genera un aviso. Por ejemplo, un despliegue que no ofrece refrigerios: `MODULES_AVAILABLE=administration,directory,notifications,emergency_contacts,publications,surveys,meetings`.

El estado de cada centro se consulta con `GET /api/centers/:id/modules` (superadmin; coordinación, solo el suyo) y se cambia con `PUT /api/centers/:id/modules/:key` (solo superadmin). Los núcleo no se desactivan, las dependencias se validan y cada cambio queda en la bitácora (`center_module.enabled` o `center_module.disabled`). **Desactivar no borra datos.** El estado se guarda en una caché de 30 s por proceso, que se invalida al cambiar un módulo: con una sola instancia de la API el cambio se ve de inmediato; con varias, hasta 30 s después. Al arrancar, la API registra qué módulos están disponibles.

> **Estado de la implementación (paquete C1a).** El registro, la tabla `center_modules`, el decorador `@ModuleGate`, su guard y la API de arriba ya existen. Las compuertas todavía **no** están aplicadas a los controladores de cada módulo (paquete C1b): hasta entonces, desactivar un módulo cambia su estado y queda auditado, pero sus endpoints siguen respondiendo.

### Registros

La API escribe una línea JSON por evento en la salida estándar (pino), con `level`, `time` ISO, `service`, `context` y, en las líneas de una petición, `reqId`. Se recoge con `docker compose logs api` o el recolector que use el servidor; para leerlos en desarrollo: `pnpm --filter @bienestarpro/api dev | npx pino-pretty`.

- **Identificador de petición.** Se conserva el `x-request-id` que envíe el cliente o el proxy si tiene entre 8 y 128 caracteres seguros (`A-Z a-z 0-9 . _ : -`); si no, se genera un UUID. Se devuelve en la cabecera `x-request-id` de la respuesta y acompaña a todas las líneas de esa petición (incluidas las de los servicios), de modo que una persona puede reportar el identificador y quien opera encuentra todo lo ocurrido.
- **Qué nunca se escribe.** Las cabeceras `authorization`, `cookie` y `set-cookie`, y los campos `password`, `passwordHash`, `token`, `accessToken`, `refreshToken`, `secret`, `totpSecret` y `totpCode`, se sustituyen por `[REDACTED]`. La ruta de la petición se registra sin la cadena de consulta. Un error de consulta de la base de datos se registra sin los valores de sus parámetros (drizzle los pega al mensaje) ni el campo `detail` de PostgreSQL. El correo de los destinatarios no se escribe en claro: el canal de consola muestra `a***@dominio` y el asunto.
- **Auditoría de ingresos.** `login.failed` y `login.locked` guardan el tipo de identificador (`email`, `document`, `other`) y un HMAC-SHA256 con una clave derivada de `JWT_SECRET`; nunca lo tecleado, que puede ser una contraseña escrita en el campo equivocado. Rotar `JWT_SECRET` cambia los HMAC: las correlaciones anteriores a la rotación dejan de coincidir.
- **`LOG_LEVEL`** acepta `fatal`, `error`, `warn`, `info` (por defecto), `debug`, `trace` y `silent`.
- Los programas de línea de comandos (`db:provision`, `db:seed`) escriben su resultado en la salida estándar, no en JSON.

### Comprobación del rol de base de datos al arrancar

Con `NODE_ENV=production` la API consulta `pg_roles` antes de escuchar y **se niega a arrancar** si el rol de `DATABASE_URL` es superusuario o tiene `BYPASSRLS`, porque con él las políticas RLS no aíslan los datos entre centros. El mensaje nombra el rol y el motivo, y el proceso termina con código 1. Corrección: usa `bienestarpro_app` en `DATABASE_URL` y deja el rol propietario solo para `MIGRATIONS_DATABASE_URL`.

### Pruebas

Las pruebas de integración de la API usan la base de datos real: corre `db:migrate` y `db:provision` antes de `pnpm -r --if-present test`. La CI hace lo mismo con valores efímeros (ver `.github/workflows/ci.yml`).

### Problemas frecuentes

| Síntoma | Causa y solución |
|---|---|
| `role "bienestarpro_app" is not permitted to log in` | Falta `db:provision` tras migrar |
| `password authentication failed for user "bienestarpro_app"` | La clave de `DATABASE_URL` no coincide con la que fijó `db:provision` (`APP_DB_PASSWORD`) |
| `Configuración inválida: N problemas...` | Corrige cada variable que lista el mensaje |
| `El seed se niega a ejecutarse con NODE_ENV=production` | Es lo esperado; ver el paso 5 de «Producción (receta mínima)» |
| `HOST: falta. En producción debe definirse de forma explícita` | Define `HOST` (`0.0.0.0` en un contenedor detrás de Caddy, `127.0.0.1` si Caddy está en el mismo equipo) |
| `429` «Hiciste demasiados intentos de ingreso…» para personas que no han fallado | Falta `TRUST_PROXY` y todos comparten la IP del proxy, o el centro sale por una sola IP: ver «Red, límites de uso y cabeceras» |
| `La API está conectada a PostgreSQL con el rol «…», que es superusuario` | `DATABASE_URL` apunta al rol propietario; usa `bienestarpro_app` (ver «Comprobación del rol de base de datos al arrancar») |

## Producción (receta mínima)

Mientras no exista el compose de producción (ADR-0020), esta es la secuencia que debe cumplir cualquier despliegue. Reglas de ADR-0020: solo Caddy publica puertos (80 y 443); PostgreSQL, Redis, el sidecar de IA y Ollama quedan en la red interna.

1. **Genera los secretos** (no los escribas en el repositorio ni en el historial del shell compartido) y guárdalos en el gestor de secretos del servidor, p. ej. un archivo con permisos `600` fuera del repositorio:
   ```bash
   python3 -c "import secrets; print(secrets.token_hex(32))"      # JWT_SECRET
   python3 -c "import secrets; print(secrets.token_hex(32))"      # TOTP_ENCRYPTION_KEY
   python3 -c "import secrets; print(secrets.token_urlsafe(32))"  # APP_DB_PASSWORD (24+ caracteres)
   ```
2. **Define el entorno** con `NODE_ENV=production`, `DATABASE_URL` (rol de aplicación con esa clave), `MIGRATIONS_DATABASE_URL` (rol propietario), `REDIS_URL`, `SMTP_URL`, `CORS_ORIGINS` (con el mismo origen de Caddy basta el origen público, p. ej. `https://bienestarpro.ejemplo.edu.co`), `HOST` (`0.0.0.0` dentro del contenedor), `TRUST_PROXY` (`uniquelocal` o el CIDR de la red de Docker, para que los límites de uso cuenten por cliente y no por Caddy) y los secretos del paso 1. Compila la web con `VITE_API_URL=/api pnpm --filter @bienestarpro/web build:release`.
3. **Migra** con el rol propietario: `pnpm --filter @bienestarpro/api db:migrate`.
4. **Aprovisiona** el rol de aplicación: `pnpm --filter @bienestarpro/api db:provision`. En producción rechaza claves de menos de 24 caracteres o con marcadores de ejemplo. Comprueba el resultado:
   ```sql
   select rolname, rolcanlogin, rolsuper, rolbypassrls from pg_roles where rolname = 'bienestarpro_app';
   -- esperado: login = true, super = false, bypassrls = false
   ```
5. **Primer administrador** (solo en el primer despliegue): el seed se niega con `NODE_ENV=production` salvo que declares `ALLOW_PRODUCTION_SEED=true`, y exige `BOOTSTRAP_ADMIN_EMAIL`, `BOOTSTRAP_ADMIN_DOCUMENT` y `BOOTSTRAP_ADMIN_PASSWORD` (12+ caracteres, sin valores de ejemplo), más `BOOTSTRAP_CENTER_NAME` si la base aún no tiene centros. Retira `ALLOW_PRODUCTION_SEED` después. `--demo` queda siempre prohibido en producción. El superadmin configura su segundo factor (TOTP) en el primer ingreso.
6. **Arranca la API** y verifica `GET /api/health`. En producción la API comprueba antes de escuchar que su rol de base de datos no es superusuario ni `BYPASSRLS` (ver arriba) y registra «Rol de base de datos verificado». Desde otro equipo, comprueba que el registro de esa petición muestra la IP real del cliente (si muestra la de Caddy, revisa `TRUST_PROXY`).

> **Bases de datos que ya estaban migradas antes de este cambio** conservan la clave pública anterior del rol de aplicación (estaba escrita en la migración `0005` y en el historial de git). Rota esa clave con `db:provision` antes de usar la base con datos reales.

> **Registros de PostgreSQL:** `db:provision` envía la clave como parámetro de una consulta. No tengas activos `log_statement = 'all'` ni `log_min_duration_statement = 0` en el servidor mientras la ejecutas, porque PostgreSQL registraría los parámetros.

### Rotación de la clave del rol de aplicación

Rótala cada 90 días, cuando alguien con acceso deje el proyecto o ante cualquier sospecha de filtración.

1. Genera la clave nueva (`secrets.token_urlsafe(32)`) y guárdala en el gestor de secretos.
2. Ejecuta `db:provision` con `APP_DB_PASSWORD=<clave nueva>` y `MIGRATIONS_DATABASE_URL` del propietario. Es idempotente: solo cambia la clave y reafirma los atributos del rol.
3. Actualiza `DATABASE_URL` con la clave nueva (si tuviera caracteres especiales, codifícalos en la URL; `token_urlsafe` solo usa `-` y `_`) y **reinicia la API de inmediato**. Las conexiones que el pool ya tenía abiertas siguen funcionando hasta que se renueven, pero toda conexión nueva con la clave anterior es rechazada; reiniciar acorta esa ventana a segundos.
4. Verifica `GET /api/health` y una consulta autenticada. Comprobado en una base de pruebas: tras la rotación, la clave anterior ya no conecta y la nueva sí.

Sobre las demás claves: cambiar `JWT_SECRET` cierra todas las sesiones (cada persona debe ingresar de nuevo). **No cambies `TOTP_ENCRYPTION_KEY` a la ligera:** los segundos factores ya configurados dejan de funcionar y cada persona debe enrolarse otra vez (todavía no hay herramienta de recifrado). La clave del rol propietario se cambia con `ALTER ROLE` por quien administra PostgreSQL.

## Open Notebook es un stack aparte

Open Notebook (herramienta de investigación documental; ver [`docs/02-arquitectura/open-notebook-motor-investigacion.md`](../docs/02-arquitectura/open-notebook-motor-investigacion.md)) **no forma parte del runtime de BienestarPro** y no hace falta para correrlo. Su despliegue vive en `~/open-notebook/` y [`open-notebook/`](./open-notebook/README.md) es su copia versionada sin secretos; los scripts de `scripts/` son suyos. Desde 2026-10-30 su API y su interfaz escuchan solo en `127.0.0.1` (detalle en [`open-notebook/README.md`](./open-notebook/README.md)).

## Pendiente (ADR-0020)

Dockerfile de la API y del sidecar de IA, compose de producción, Caddyfile, endpoint de readiness, respaldos de PostgreSQL con restauración probada y runbook de operación. Los registros estructurados ya están (ver «Registros»); falta recogerlos y rotarlos en el servidor.
