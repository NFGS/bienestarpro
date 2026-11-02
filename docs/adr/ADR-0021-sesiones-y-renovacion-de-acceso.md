# ADR-0021: Sesiones y renovación de acceso

- **Estado:** Aceptada e implementada (2026-11-02); validación formal del autor pendiente
- **Fecha:** 2026-10-31
- **Decisores:** propuesta de fAb Orq; decide Nelson Fabián Gallego Sánchez (semillerista, autor del proyecto).
- **Ámbito:** cómo se mantiene, renueva y cierra la sesión en la web y en la API, y las operaciones de cuenta que revocan sesiones (cambio de contraseña en el primer ingreso y reinicio del TOTP). Precisa la decisión D1 de ADR-0006 sin reemplazarla.
- **Relacionados:** [ADR-0006](./ADR-0006-identidad-propia-puerto-federacion.md) · [ADR-0008](./ADR-0008-pwa-offline-first-kiosco.md) · [ADR-0019](./ADR-0019-alcance-regional-y-modulos-activables.md) · [ADR-0020](./ADR-0020-topologia-de-despliegue-de-referencia.md) (regla 2, mismo origen) · RF-01, RF-48, RNF-08 · CU-01, CU-43, CU-44, CU-45 · HU-01.3, HU-46 a HU-48 · T-07, T-24 · L5, SEG-11, SEG-12

## Contexto y problema

Punto de partida en el código:

- La API firma con `JWT_SECRET` un token de acceso que vence a los `JWT_ACCESS_TTL` segundos, 900 por defecto (`apps/api/src/auth/jwt-config.module.ts`), con los claims `sub`, `role`, `centerId` y `totp` (`auth.service.ts:183-188`). `AuthController` solo expone `login`, `me`, `totp/enroll` y `totp/activate`: no hay renovación ni cierre en el servidor.
- `JwtAuthGuard` verifica la firma y vuelve a leer el usuario en cada petición. Cualquier error, también una caída de la base, sale como 401 «Token inválido o expirado» (`jwt-auth.guard.ts:36-59`).
- La web guarda `{ accessToken, user }` en `sessionStorage` (`apps/web/src/auth/session.ts`); el propio archivo lo declara temporal hasta este ADR. En desarrollo llama a `http://localhost:3001/api`, otro origen, con CORS.

Problemas:

1. **L5 (alto).** A los 15 minutos la interfaz queda sin salida: las peticiones fallan y nada lo explica. Los usuarios tienen baja alfabetización digital, y que la sesión venza en medio de un formulario sin explicación es un fallo grave: pierden lo escrito y no saben qué hacer.
2. **SEG-11.** El token es legible por JavaScript. Un XSS puede copiarlo y usarlo desde otro equipo hasta que venza.
3. **SEG-12.** No hay cambio ni recuperación de contraseña, ni reinicio del TOTP. Una cuenta creada con contraseña temporal la conserva.
4. **Compromisos sin cumplir.** ADR-0006 (D1) y el threat model (T-07, T-24) prometen tokens de acceso cortos, refresh rotativo y revocación. RF-48 figura como «FALTA» en la matriz de trazabilidad.
5. **Sesión por pestaña.** `sessionStorage` no se comparte entre pestañas: abrir en otra el enlace de una notificación (M2) obliga a ingresar de nuevo.

Con ADR-0020, la web y la API comparten origen detrás de Caddy (`/` y `/api`), y eso hace posible una cookie `SameSite=Strict`. Restricciones: una sola persona desarrolla y opera; ningún servicio nuevo debe competir por memoria con la IA local; la solución debe funcionar en desarrollo, en las demostraciones (ADR-0007) y en producción; los datos son de aprendices, algunos menores de edad (Ley 1581 de 2012).

## Drivers de decisión

Atributos de calidad (ISO/IEC 25010), en orden de prioridad:

1. **Seguridad** (confidencialidad, autenticidad, responsabilidad): un token robado sirve poco tiempo, se puede revocar y su reutilización se detecta (T-07, RF-48, RNF-08).
2. **Usabilidad** (protección frente a errores del usuario): la sesión no vence sin aviso ni borra lo escrito, y un enlace de notificación abre la app con la sesión activa.
3. **Fiabilidad:** una caída de la base no debe parecer una sesión vencida.
4. **Mantenibilidad:** el cambio queda en `auth/` y en el cliente HTTP de la web; los módulos siguen usando `JwtAuthGuard` sin cambios.
5. **Eficiencia de desempeño:** ninguna consulta extra por petición; la base solo trabaja al renovar.
6. **Costo y operabilidad:** ningún servicio nuevo que operar.

## Alternativas consideradas

1. **Opción A: token de acceso largo en `sessionStorage`** (p. ej., 8 horas; es el paliativo que sugiere L5).
   - Pros: se cambia una variable (`JWT_ACCESS_TTL`); sin tabla, cookies ni lógica nueva en la web; quita el síntoma de L5 en horas.
   - Contras: un token robado vale horas y no se puede revocar, porque el JWT no tiene estado y la guarda solo mira `status`. Sigue legible por JavaScript (SEG-11 abierto). El cierre de sesión es solo local. No cumple RF-48 ni T-07, y la sesión sigue atada a la pestaña.
2. **Opción B (elegida): token de acceso en memoria y refresh rotativo en cookie `httpOnly`.** El acceso (15 min) vive en una variable de la web. El refresh es opaco, viaja en una cookie `httpOnly; Secure; SameSite=Strict; Path=/api/auth`, se guarda como hash, se agrupa en familias, rota en cada uso y su reutilización revoca la familia.
   - Pros: el refresh no es legible desde la página y el acceso no queda en el almacenamiento del navegador. Revocación real en el servidor. La reutilización de un token rotado delata un robo (patrón de RFC 9700, §4.14). La sesión sobrevive a recargas y pestañas nuevas. `JwtAuthGuard` y los módulos no cambian. Usa el mismo origen de ADR-0020 y quita CORS de la web.
   - Contras: más piezas (tabla, endpoints, verificación de origen, proxy de Vite, reintento en la web). Un acceso ya emitido vale hasta 15 minutos tras una revocación. Un XSS todavía actúa como el usuario mientras la página está abierta. Las carreras entre pestañas o una respuesta perdida pueden disparar falsas detecciones. Depende del mismo origen.
3. **Opción C: sesión de servidor con cookie opaca y Redis.**
   - Pros: revocación inmediata; ningún token al alcance de JavaScript; el servidor controla la inactividad.
   - Contras: la cookie viaja en todas las peticiones, así que toda la API necesita defensa CSRF y no solo tres rutas. Reemplaza `JwtAuthGuard` y toca todos los módulos antes de la entrega. Cada petición depende de Redis, que hoy solo sostiene colas: si Redis cae, nadie usa la app. Contradice ADR-0006 (D1).
4. **Opción D: proveedor OIDC externo (Keycloak autoalojado)**, el puerto de federación futuro de ADR-0006.
   - Pros: rotación, MFA, recuperación de contraseña, bloqueo y auditoría ya resueltos y probados; abre la puerta a cuentas institucionales.
   - Contras: otro servicio que operar y actualizar, con su propia memoria y esquema, en el mismo servidor que la IA local y a cargo de una sola persona. Exige migrar usuarios, roles y TOTP, y adaptar sus pantallas a usuarios con baja alfabetización digital. Una SPA sigue necesitando un intermediario para no exponer tokens, así que no evita esta decisión. Un proveedor en la nube sacaría datos personales del SENA (RNF-06).

## Decisión

Proponemos la **opción B**.

**Por qué B.** En lo técnico, es la única opción que cumple RF-48 (criterios 1 a 4), cierra L5 y la parte de sesión de SEG-11 sin tocar la autorización de los módulos, y aprovecha el mismo origen que ADR-0020 ya exige. En lo económico, no agrega servicios: C añade una dependencia de Redis en cada petición y D un servidor de identidad. Su costo es un paquete de trabajo (E, en el plan del MVP regional) y una escritura en la base por usuario activo cada 15 minutos.

### Valores propuestos (a confirmar por el autor)

| Parámetro | Variable | Propuesta |
|---|---|---|
| Vida del token de acceso | `JWT_ACCESS_TTL` (ya existe) | 15 min |
| Ventana deslizante del refresh | `REFRESH_IDLE_TTL` | 12 h sin renovar |
| Máximo absoluto de una familia | `REFRESH_ABSOLUTE_TTL` | 7 días |
| Inactividad en computador compartido | `SHARED_DEVICE_IDLE_TTL` | 30 min |
| Conservación de filas tras el máximo absoluto | constante de la purga | 30 días |
| Casilla «Estoy en un computador compartido» | interfaz de ingreso | desmarcada |

`config/env.validation.ts` valida las variables con rangos (p. ej., el acceso no pasa de 30 min).

### Servidor

1. **Tabla `refresh_tokens`:** `id`, `user_id`, `family_id`, `token_hash`, `created_at`, `expires_at`, `absolute_expires_at`, `rotated_at`, `revoked_at` y `revoked_reason`, más `totp_verified` y `shared_device`, que esta redacción agrega para cumplir las reglas 4 y 5. Sin IP ni agente de usuario (minimización, Ley 1581). Índice único en `token_hash` e índices en `family_id` y `user_id`.
2. **Solo el servicio de autenticación accede a la tabla.** En el código, solo `auth/` la importa (regla de lint). En la base, RLS con FORCE y una política que exige `app.auth_scope = 'sessions'`, un ajuste que solo fija el repositorio de sesiones, igual que `withTenant` con `app.centro_id`. Migración con `drizzle-kit generate --custom` (ADR-0016).
3. **Token y cookie.** El refresh son 32 bytes aleatorios en base64url; la base guarda solo su SHA-256 (con 256 bits aleatorios un hash lento no aporta, y el SHA-256 permite buscar por índice). Cookie `bp_refresh`: `HttpOnly; Secure; SameSite=Strict; Path=/api/auth`, sin `Domain`, con `Max-Age` igual a la vida restante. Las respuestas de `/api/auth/*` llevan `Cache-Control: no-store`. Dependencia nueva: `@fastify/cookie`.
4. **`POST /api/auth/login`** crea una familia solo tras la contraseña y, si el rol lo exige, el TOTP. Devuelve el acceso en el cuerpo y el refresh en la cookie. Con `sharedDevice: true`, la familia usa `SHARED_DEVICE_IDLE_TTL` como ventana y la cookie es de sesión (sin `Max-Age`).
5. **`POST /api/auth/refresh`** rota de forma atómica, como el contador de SEG-04: `UPDATE … SET rotated_at = now() WHERE token_hash = $1 AND rotated_at IS NULL AND revoked_at IS NULL AND expires_at > now() RETURNING …`. Inserta el sucesor en la misma familia con `expires_at = min(ahora + ventana, absolute_expires_at)` y emite un acceso nuevo con rol y centro leídos de la base. El claim `totp` sale de `totp_verified`: la renovación lo conserva dentro del máximo absoluto y nunca lo eleva. Si llega un token ya rotado, revoca la familia entera (`reuse_detected`), lo audita y responde 401. Un token vencido, revocado o desconocido recibe 401 sin otros efectos.
6. **`POST /api/auth/logout`** revoca la familia de la cookie (`logout`), lo audita, borra la cookie y responde 204 aunque no haya cookie.
7. **Se revocan todas las familias del usuario** al cambiar la contraseña (`password_changed`), al desactivar la cuenta (`account_disabled`) y al reiniciar el TOTP (`totp_reset`).
8. **CSRF.** Además de `SameSite=Strict`, `login`, `refresh` y `logout` responden 403 si `Sec-Fetch-Site` llega con un valor distinto de `same-origin`, si `Origin` llega y no está en `CORS_ORIGINS` (lista ya validada en `env.validation.ts`), o si no llega ninguna de las dos. En desarrollo, el servidor de Vite hace proxy de `/api` a la API y la web usa `/api` por defecto, así que también hay un solo origen.
9. **Primer ingreso.** `users.must_change_password` se activa al crear una cuenta con contraseña temporal. Mientras siga activa, la guarda responde 403 `password_change_required` en toda ruta protegida salvo `POST /api/auth/change-password`. El cambio verifica la contraseña actual, aplica la política vigente, exige que difiera de la temporal, revoca las familias y abre una nueva en el dispositivo actual (CU-44).
10. **Reinicio del TOTP** (p. ej., `POST /api/users/:id/totp/reset`): solo el superadmin, con motivo obligatorio. Borra el secreto, revoca las familias del usuario y audita quién, a quién, cuándo y por qué (`user.totp_reset`, CU-45). En el siguiente ingreso, el usuario enrola de nuevo.
11. **Guarda.** Las rutas protegidas solo responden 401 desde la guarda y solo por token ausente, inválido o vencido; si falla la base, 503 (L5).
12. **Purga.** Una tarea diaria borra las filas cuya `absolute_expires_at` pasó hace más de 30 días.

### Web

1. El token de acceso vive en una variable del módulo de sesión. Nunca va a `localStorage`, `sessionStorage`, IndexedDB ni a la caché del service worker. `/api/auth/*` va en `NetworkOnly` y fuera de las colas offline (ADR-0008).
2. Al cargar, la web llama una vez a `refresh` para recuperar la sesión desde la cookie.
3. Ante un 401 de una ruta fuera de `/api/auth/*`, renueva en silencio: una sola renovación en vuelo por navegador (Web Locks API, porque las pestañas comparten la cookie; si no existe, una por pestaña) y un único reintento de la petición original. Reintentar es seguro también en `POST`, porque el 401 sale de la guarda antes de ejecutar el caso de uso.
4. Si la renovación falla, muestra «Tu sesión venció. Ingresa de nuevo.» en un diálogo sobre la vista actual, sin desmontarla. Lo escrito se conserva en memoria y vuelve si ingresa la misma persona; si ingresa otra, se descarta. Tras una recarga se pierde, porque los borradores no se guardan en el navegador.
5. Ante 403 `password_change_required`, muestra la pantalla de cambio de contraseña.
6. En modo computador compartido, avisa un minuto antes y cierra la sesión tras `SHARED_DEVICE_IDLE_TTL` sin actividad, sin conservar nada. Si la pestaña se cierra sin salir, el servidor rechaza la cookie pasados 30 minutos desde la última renovación.
7. El cierre de sesión se avisa a las demás pestañas con `BroadcastChannel` y limpia las cachés (`clearAppCaches`, ADR-0008).

**Fuera de alcance:** recuperación de contraseña por correo, lista de sesiones activas, tokens ligados al emisor (DPoP) y federación (ADR-0006).

## Consecuencias

### Positivas

- La sesión no queda sin salida (L5) y un vencimiento no borra lo escrito.
- El refresh no es legible por JavaScript y el acceso no persiste en el navegador (parte de sesión de SEG-11).
- Cerrar sesión, cambiar la contraseña o reiniciar el TOTP invalida la renovación en el servidor. Desactivar la cuenta corta además el acceso de inmediato, porque la guarda ya revisa el estado.
- El robo de un refresh se detecta cuando el atacante y la víctima presentan el mismo token (T-07).
- Un enlace de notificación abre la app con la sesión activa, también en una pestaña nueva.
- Quedan cubiertos los criterios 1 a 4 de RF-48 y SEG-12, salvo la recuperación por correo.

### Negativas y trade-offs

- Más código en una zona donde un error deja a la gente por fuera: tabla, endpoints, cookie, verificación de origen, proxy y un cliente con bloqueo y reintento.
- Un acceso ya emitido vale hasta 15 minutos tras el cierre, el cambio de contraseña o el reinicio del TOTP. Mitigación posible sin consulta extra: `users.sessions_valid_after`, que la guarda compararía con `iat`.
- `httpOnly` protege el valor del refresh, no la sesión: un XSS puede pedir renovaciones y llamar a la API mientras la página está abierta. El CSP pendiente de SEG-11 sigue siendo necesario.
- Cada renovación lee y escribe en la base: unas 32 filas por usuario activo en una jornada de 8 horas. La purga mantiene la tabla acotada.
- Las demostraciones de ADR-0007 sirven la web y la API desde orígenes distintos: necesitan reescribir `/api` hacia la API en el hosting de la web, o la renovación no funciona.
- Tras recargar sin conexión no hay token de acceso hasta que vuelva la red.
- Cada persona ingresa de nuevo al menos cada 7 días, o tras 12 horas sin usar la app.

### Deuda técnica asumida

- Sin recuperación por correo, quien olvide la contraseña depende de que la coordinación o el superadmin le asigne una temporal, función que todavía no existe.
- Sin ventana de gracia para respuestas perdidas (ver Riesgos).
- `users`, `centers` y `audit_log` siguen sin RLS (SEG-15); se trata fuera de este ADR.

### Riesgos

- **Falsas detecciones de reutilización.** Si se pierde la respuesta de una renovación en una red móvil inestable, el siguiente intento presenta el token rotado y la familia se revoca. Se mide con los eventos `reuse_detected`; si aparecen sin un incidente real, se evalúa una ventana de gracia de 30 s como máximo.
- **Intermediarios que quitan `Origin` o `Sec-Fetch-Site`.** La renovación fallaría cerrada (403). Se prueba en el despliegue real con Caddy.
- **Superadmin único sin su dispositivo TOTP.** Nadie podría reiniciárselo: hace falta un procedimiento por consola en el servidor, dentro del runbook de ADR-0020.
- **Computador compartido sin la casilla marcada.** La sesión queda abierta hasta 12 horas para quien llegue después. Se mitiga con un botón de cierre visible, la capacitación y el valor por defecto de la casilla, que el autor debe confirmar.

### Neutrales

- `Secure` funciona en `http://localhost` (MDN), así que desarrollo usa los mismos atributos que producción.
- La cookie no viaja en la navegación que abre un enlace desde WhatsApp o el correo, pero sí en la renovación que la app hace después, que ya es del mismo sitio.
- Las rutas de `/api/auth` son del núcleo (M4) y no llevan `@ModuleGate` (ADR-0019).
- `login` sigue devolviendo el acceso en el cuerpo; la forma de las respuestas se actualiza en `packages/contracts`.

## Cumplimiento / verificación

1. **API**, en `auth/session.integration.spec.ts` (prevista en la matriz de trazabilidad):
   - «renueva el acceso y rota el token de renovación», con la cookie `HttpOnly`, `Secure`, `SameSite=Strict` y `Path=/api/auth`;
   - «reutilizar un token rotado revoca la sesión»: cae la familia entera, también el token vigente, y queda auditado;
   - «dos renovaciones simultáneas con el mismo token: solo una rota»;
   - «cerrar sesión invalida la renovación»;
   - «cambiar la contraseña, desactivar la cuenta o reiniciar el TOTP revoca todas las familias»;
   - «el primer ingreso exige cambiar la contraseña y revoca las sesiones»;
   - «el Superadmin reinicia el TOTP, revoca sesiones y audita»;
   - «la renovación conserva `totp`, nunca lo eleva y respeta el máximo absoluto»;
   - «rechaza renovación y cierre con `Origin` ajeno, con `Sec-Fetch-Site: cross-site` o sin cabeceras (403)»;
   - «sin `app.auth_scope` no se ven filas de `refresh_tokens`»;
   - «la guarda responde 503, no 401, si falla la base».
2. **Web:** «ante un 401 renueva una sola vez y reintenta la petición original» (varias peticiones a la vez provocan una sola renovación); «si la renovación falla muestra "Tu sesión venció. Ingresa de nuevo." y conserva lo escrito»; «el token no aparece en `localStorage` ni en `sessionStorage`»; «en modo compartido avisa y cierra por inactividad».
3. **E2E** con el proxy de Vite y `JWT_ACCESS_TTL=5`: ingresar, esperar el vencimiento y guardar un formulario sin volver a ingresar. La captura del mensaje de vencimiento queda como evidencia.
4. **Registros:** `logging/logger.spec.ts` ya comprueba que `cookie` y `set-cookie` no salen en los logs.
5. **Métricas del piloto:** eventos `reuse_detected` y renovaciones fallidas por semana.
6. **Revisión:** revisión de seguridad del paquete E antes de integrarlo; RF-48 y la matriz se actualizan con las pruebas reales.
7. **Código:** implementado 2026-11-02 (sesión en memoria, refresh rotativo, revocación y pruebas de integración).

## Enlaces

- [ADR-0006](./ADR-0006-identidad-propia-puerto-federacion.md) (D1), [ADR-0007](./ADR-0007-topologia-free-tier-migracion-vps.md), [ADR-0008](./ADR-0008-pwa-offline-first-kiosco.md), [ADR-0016](./ADR-0016-orm-drizzle-migraciones-sql.md), [ADR-0019](./ADR-0019-alcance-regional-y-modulos-activables.md), [ADR-0020](./ADR-0020-topologia-de-despliegue-de-referencia.md) (regla 2)
- [`docs/02-arquitectura/03-threat-model.md`](../02-arquitectura/03-threat-model.md) (T-07, T-24)
- [Hallazgos de la auditoría previa a la entrega del 2026-10-30](../04-construccion/02-hallazgos-auditoria-pre-entrega-2026-10-30.md): [L5](../04-construccion/02-hallazgos-auditoria-pre-entrega-2026-10-30.md#l5), [SEG-04](../04-construccion/02-hallazgos-auditoria-pre-entrega-2026-10-30.md#seg-04), [SEG-11](../04-construccion/02-hallazgos-auditoria-pre-entrega-2026-10-30.md#seg-11), [SEG-12](../04-construccion/02-hallazgos-auditoria-pre-entrega-2026-10-30.md#seg-12)
- [ERS](../01-requisitos/01-ers-borrador-v0.1.md) (RF-01, RF-48, RNF-08), [casos de uso](../01-requisitos/02-casos-de-uso.md) (CU-01, CU-43, CU-44, CU-45) y [matriz de trazabilidad](../01-requisitos/05-matriz-trazabilidad.md) (RF-48)
- Fuentes consultadas el 2026-10-31:
  - RFC 9700, OAuth 2.0 Security BCP, §4.14 (rotación del refresh): <https://www.rfc-editor.org/rfc/rfc9700.html#section-4.14>
  - OWASP, Cross-Site Request Forgery Prevention Cheat Sheet (Fetch Metadata y verificación de `Origin`): <https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html>
  - MDN, `Set-Cookie` (`Secure` en localhost y cookies de sesión): <https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Set-Cookie>
