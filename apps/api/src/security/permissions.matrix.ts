/**
 * MATRIZ DE PERMISOS rol × ruta (paquete S2b-2, hallazgos SEG-15 y L12).
 *
 * Es una tabla escrita a mano, independiente de los controladores: dice QUIÉN debe poder llamar
 * a cada ruta. `permissions.integration.spec.ts` la contrasta con las rutas realmente
 * registradas en la aplicación (hook `onRoute` de Fastify) y con el comportamiento real:
 *   - ruta registrada que NO está aquí            → la prueba falla;
 *   - entrada aquí sin ruta real                  → la prueba falla;
 *   - sin token en una ruta no pública            → debe responder 401;
 *   - cada rol NO permitido                       → debe responder 403;
 *   - cada rol permitido                          → ni 401 ni 403 (puede ser 400/404/200).
 *
 * CÓMO AÑADIR UN ENDPOINT
 *   1. En el controlador: `@UseGuards(JwtAuthGuard, RolesGuard, RequireTotpGuard)` y
 *      `@Roles(...)` con los roles permitidos (sin `@Roles` = cualquier rol autenticado).
 *   2. Aquí: UNA entrada `allow(método, ruta, roles, nota)`.
 *        - `ruta`: completa, como la ve el cliente: con `/api` y los parámetros `:nombre`
 *          (sin barra final).
 *        - `roles`: lista de roles permitidos, `ALL_ROLES` si basta con estar autenticado, o
 *          `'public'` solo para rutas sin sesión (ingreso, salud, capacidades por token). Una ruta
 *          pública nueva exige además revisión de seguridad y límite de uso propio.
 *        - `nota`: una línea con lo que el servicio añade (alcance por centro, por ficha…).
 *   3. Corre `pnpm --filter @bienestarpro/api exec vitest run src/security`.
 *   4. Si el endpoint es de un módulo opcional: `@ModuleGate('<clave>')` en el controlador o el
 *      método, `ModuleEnabledGuard` ÚLTIMO en `@UseGuards`, y la clave como QUINTO argumento de
 *      `allow` (campo `module`). La prueba comprueba que, con el módulo inactivo, cada rol permitido
 *      recibe 403 `MODULE_DISABLED` y cada rol no permitido, el 403 de siempre SIN ese código (el
 *      orden de los guards no filtra el estado del módulo). Además: `module-gate.architecture.spec.ts`
 *      (registrar el controlador), `<módulo>.modules.integration.spec.ts` (regla de oro 6 de
 *      AGENTS.md) y la prueba de aislamiento entre dos centros (`<módulo>.isolation.integration.spec.ts`,
 *      ver `test-utils/two-centers.ts`).
 *   5. Al cambiar los roles de una ruta existente, cambia la entrada en el mismo commit: la
 *      prueba existe para que el cambio de permisos sea siempre una decisión visible en la revisión.
 *
 * Los roles de cada conjunto reflejan las constantes de los controladores (`MANAGE_ROLES`,
 * `READ_ROLES`…); aquí se repiten a propósito: si alguien amplía un `@Roles` sin tocar la matriz,
 * la prueba lo detecta.
 */
import { APP_ROLES } from '../auth/roles.constants';
import type { AppRole } from '../auth/roles.constants';
import type { ModuleKey } from '../center-modules/module-catalog';

export type PermissionMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export interface PermissionEntry {
  readonly method: PermissionMethod;
  /** Ruta completa con el prefijo global y los parámetros como `:nombre`; sin barra final. */
  readonly path: string;
  /** Roles que pueden llamarla, o `'public'` si no requiere sesión. */
  readonly roles: readonly AppRole[] | 'public';
  readonly note: string;
  /**
   * Módulo OPCIONAL que protege la ruta con `@ModuleGate` (ADR-0019). Ausente = núcleo o pública.
   * Con el módulo inactivo en el centro de quien llama, la ruta responde 403 `MODULE_DISABLED` a los
   * roles permitidos. Las rutas públicas de un módulo opcional (la confirmación de refrigerios) no
   * llevan este campo: no hay sesión ni centro hasta resolver el token, y comprueban el módulo en el
   * servicio (responden 404 si está inactivo; ver `events/public-confirmation.modules.integration.spec.ts`).
   */
  readonly module?: ModuleKey;
  /**
   * `refresh-cookie`: la ruta no se autentica con el token de acceso sino con la cookie de
   * renovación (`bp_refresh`, ADR-0021). Es `'public'` para la matriz; sin cookie responde 401
   * (renovar) o 204 (cerrar sesión), y con un `Origin` ajeno, 403 (`SameOriginGuard`).
   */
  readonly credential?: 'refresh-cookie';
}

/** Cualquier rol autenticado (el servicio decide el alcance de cada uno). */
export const ALL_ROLES: readonly AppRole[] = APP_ROLES;
/** Administración del centro: crear, editar, publicar, consultar datos sensibles. */
const MANAGE: readonly AppRole[] = ['superadmin', 'coordinacion'];
/** Consulta del directorio y de los eventos; el instructor queda limitado a sus fichas. */
const READ: readonly AppRole[] = ['superadmin', 'coordinacion', 'auxiliar', 'instructor'];
/** Entregas y acuses: operación en el punto de entrega. */
const DELIVERY: readonly AppRole[] = ['superadmin', 'coordinacion', 'auxiliar'];
const KITCHEN: readonly AppRole[] = ['superadmin', 'coordinacion', 'auxiliar', 'cafeteria'];
/** Portería consulta el inventario y registra salidas/devoluciones; coordinación también administra. */
const EQUIPMENT_READ: readonly AppRole[] = ['superadmin', 'coordinacion', 'auxiliar', 'instructor', 'porteria'];
const EQUIPMENT_MANAGE: readonly AppRole[] = ['superadmin', 'coordinacion', 'porteria'];
const SUPERADMIN: readonly AppRole[] = ['superadmin'];

function allow(
  method: PermissionMethod,
  path: string,
  roles: readonly AppRole[] | 'public',
  note: string,
  module?: ModuleKey,
): PermissionEntry {
  return module === undefined ? { method, path, roles, note } : { method, path, roles, note, module };
}

/** Ruta de sesión autenticada por la cookie de renovación (ver `PermissionEntry.credential`). */
function cookieSession(method: PermissionMethod, path: string, note: string): PermissionEntry {
  return { method, path, roles: 'public', note, credential: 'refresh-cookie' };
}

/**
 * Rutas que siguen disponibles con una contraseña temporal (`users.must_change_password`): el
 * resto responde 403 `password_change_required` (ADR-0021 §9, `@AllowWhilePasswordChangeRequired`).
 * Cerrar sesión no aparece porque no usa el token de acceso.
 */
export const ALLOWED_WHILE_PASSWORD_CHANGE_REQUIRED: readonly string[] = [
  'GET /api/auth/me',
  'POST /api/auth/change-password',
  'POST /api/auth/totp/enroll',
  'POST /api/auth/totp/activate',
];

export const PERMISSIONS: readonly PermissionEntry[] = [
  // ---- Sin sesión ----
  allow('GET', '/api/health', 'public', 'Sondeo de salud; no expone datos.'),
  allow('GET', '/api/health/ready', 'public', 'Readiness; solo indica si PostgreSQL responde.'),
  allow('GET', '/api/health/metrics', 'public', 'Métricas Prometheus; exige METRICS_TOKEN fuera de desarrollo.'),
  allow('POST', '/api/auth/login', 'public', 'Ingreso; límite de uso propio, respuesta uniforme (SEG-10, SEG-19) y control de origen (CSRF, ADR-0021).'),
  cookieSession('POST', '/api/auth/refresh', 'Renueva el acceso con la cookie httpOnly y la rota; reutilizar un token rotado revoca la familia (ADR-0021); grupo estricto del limitador.'),
  cookieSession('POST', '/api/auth/logout', 'Revoca la familia de la cookie y la borra; 204 aunque no haya cookie (ADR-0021); grupo estricto del limitador.'),
  allow('POST', '/api/public/confirmations', 'public', 'M1: confirmación por token QR (la capacidad es el token); límite de uso propio; con `snacks` inactivo responde 404, igual que un token inexistente.'),

  // ---- Sesión propia (solo JwtAuthGuard: se usan antes de verificar el segundo factor) ----
  allow('GET', '/api/auth/me', ALL_ROLES, 'Sesión actual; permite restaurarla antes de verificar el TOTP.'),
  allow('POST', '/api/auth/totp/enroll', ALL_ROLES, 'Inicia el enrolamiento del segundo factor propio.'),
  allow('POST', '/api/auth/totp/activate', ALL_ROLES, 'Activa el segundo factor propio con un código real.'),
  allow('POST', '/api/auth/forgot-password', 'public', 'Solicita recuperación; respuesta no enumerable.'),
  allow('POST', '/api/auth/reset-password', 'public', 'Consume token de un solo uso y fija clave nueva.'),
  allow('POST', '/api/users/:id/password/reset', ['superadmin'], 'Clave temporal para otra cuenta; motivo y auditoría.'),
  allow('POST', '/api/auth/change-password', ALL_ROLES, 'Cambio de la contraseña propia (clave actual + política de personas); revoca todas las sesiones y abre una nueva en este dispositivo (SEG-12).'),

  // ---- M4 Administración ----
  allow('GET', '/api/users', MANAGE, 'Coordinación lista solo su centro (403 sin centro); superadmin, todos.'),
  allow('POST', '/api/users', MANAGE, 'Coordinación crea solo en su centro y nunca un superadmin; la cuenta nace con contraseña temporal (must_change_password).'),
  allow('PATCH', '/api/users/:id', MANAGE, 'Coordinación solo sobre usuarios de su centro y nunca sobre un superadmin; desactivar revoca sus sesiones.'),
  allow('POST', '/api/users/:id/totp/reset', SUPERADMIN, 'Reinicio del segundo factor de cualquier centro con motivo obligatorio; revoca sus sesiones y audita (CU-45).'),
  allow('GET', '/api/centers', MANAGE, 'Coordinación ve solo su centro; superadmin, todos.'),
  allow('POST', '/api/centers', SUPERADMIN, 'Solo el superadmin crea centros.'),
  allow('PATCH', '/api/centers/:id', SUPERADMIN, 'Solo el superadmin edita centros.'),
  allow('GET', '/api/audit', MANAGE, 'Bitácora de solo lectura; coordinación solo la de su centro (403 sin centro).'),

  // ---- Registro de módulos activables por centro (ADR-0019) ----
  allow('GET', '/api/me/modules', ALL_ROLES, 'Módulos del centro propio; el superadmin sin centro ve lo disponible y una cuenta sin centro, todo inactivo.'),
  allow('GET', '/api/centers/:id/modules', MANAGE, 'Estado de los módulos de un centro: superadmin de cualquiera; coordinación solo el suyo (404 en otro, 403 sin centro).'),
  allow('PUT', '/api/centers/:id/modules/:key', SUPERADMIN, 'Solo el superadmin cambia el estado: valida núcleo y dependencias (409), es idempotente y audita en la misma transacción.'),

  // ---- M9 Directorio (fichas por jornada) ----
  allow('GET', '/api/programs', READ, 'Programas del centro.'),
  allow('POST', '/api/programs', MANAGE, 'Alta de programa.'),
  allow('PATCH', '/api/programs/:id', MANAGE, 'Edición o desactivación de programa.'),
  allow('GET', '/api/groups', READ, 'Fichas del centro; el instructor ve solo las que imparte.'),
  allow('GET', '/api/groups/:id', READ, 'Detalle de ficha; el instructor, solo de las suyas (404 en otra).'),
  allow('POST', '/api/groups', MANAGE, 'Alta de ficha.'),
  allow('PATCH', '/api/groups/:id', MANAGE, 'Edición de ficha.'),
  allow('GET', '/api/learners', READ, 'Aprendices; el instructor, solo los de sus fichas (SEG-05).'),
  allow('POST', '/api/learners', MANAGE, 'Alta de aprendiz.'),
  allow('PATCH', '/api/learners/:id', MANAGE, 'Edición o retiro de aprendiz.'),
  allow('POST', '/api/groups/:id/instructors', MANAGE, 'Asigna un instructor del mismo centro a la ficha.'),
  allow('DELETE', '/api/groups/:id/instructors/:assignmentId', MANAGE, 'Quita la asignación de un instructor.'),
  allow('POST', '/api/learners/:id/consents', MANAGE, 'Registra el consentimiento de tratamiento de datos.'),
  allow('PATCH', '/api/consents/:id/revoke', MANAGE, 'Revoca un consentimiento.'),

  // ---- M10 Contactos de emergencia (datos sensibles: rol mínimo, cada lectura auditada) ----
  allow('POST', '/api/learners/:id/emergency-contacts', MANAGE, 'Exige consentimiento vigente.', 'emergency_contacts'),
  allow('GET', '/api/learners/:id/emergency-contacts', MANAGE, 'Cada lectura queda en la bitácora dentro de la misma transacción (SEG-09).', 'emergency_contacts'),
  allow('PATCH', '/api/emergency-contacts/:id', MANAGE, 'Edición; exige consentimiento vigente.', 'emergency_contacts'),
  allow('DELETE', '/api/emergency-contacts/:id', MANAGE, 'Baja de contacto.', 'emergency_contacts'),

  // ---- M2 Notificaciones ----
  allow('GET', '/api/notification-templates', MANAGE, 'Plantillas versionadas del centro.'),
  allow('POST', '/api/notification-templates', MANAGE, 'Nueva plantilla (versión 1 o siguiente por tipo y canal).'),
  allow('PATCH', '/api/notification-templates/:id', MANAGE, 'Crea la versión siguiente y deja la anterior como histórica.'),
  allow('GET', '/api/me/notification-preferences', ALL_ROLES, 'Preferencias propias; no hay forma de pedir las de otra persona.'),
  allow('PUT', '/api/me/notification-preferences', ALL_ROLES, 'Actualiza las preferencias propias.'),
  allow('GET', '/api/me/push-subscriptions/public-key', ALL_ROLES, 'Clave pública VAPID; no es un secreto.'),
  allow('POST', '/api/me/push-subscriptions', ALL_ROLES, 'Registra el navegador propio para recibir push.'),
  allow('DELETE', '/api/me/push-subscriptions', ALL_ROLES, 'Elimina una suscripción push propia.'),
  allow('POST', '/api/notifications/:id/receipt', MANAGE, 'Acuse de entrega o lectura de una notificación enviada.'),
  allow('GET', '/api/notifications', MANAGE, 'Acuses de los avisos de un origen (?sourceType=&sourceId=: publicación, encuesta, reunión o evento); núcleo M2, sin payload ni token (SEG-21); ambos parámetros obligatorios (400).'),
  allow('GET', '/api/events/:id/notifications', DELIVERY, 'Acuses de un evento; sin payload ni token (SEG-21); delega en GET /api/notifications con origen `event`.', 'snacks'),

  // ---- M1 Refrigerios (módulo obligatorio `snacks`) ----
  allow('GET', '/api/events', READ, 'Eventos del centro.', 'snacks'),
  allow('POST', '/api/events', MANAGE, 'Alta de evento.', 'snacks'),
  allow('GET', '/api/events/:id', READ, 'Detalle con cupos, participantes y entregas.', 'snacks'),
  allow('POST', '/api/events/:id/publish', MANAGE, 'Calcula cupos y convoca.', 'snacks'),
  allow('PATCH', '/api/events/:id/groups/:eventGroupId/quota', MANAGE, 'Ajuste de cupo con motivo auditado.', 'snacks'),
  allow('GET', '/api/events/:id/participants/search', DELIVERY, 'Búsqueda por documento para la entrega manual.', 'snacks'),
  allow('POST', '/api/events/:id/deliveries', DELIVERY, 'Entrega por QR o manual; idempotente.', 'snacks'),
  allow('GET', '/api/events/:id/cafeteria', KITCHEN, 'Consolidado para cafetería.', 'snacks'),
  allow('POST', '/api/events/:id/cafeteria/prepared', KITCHEN, 'Marca el pedido como preparado.', 'snacks'),
  allow('POST', '/api/events/:id/close', MANAGE, 'Cierre con cálculo de desperdicio.', 'snacks'),
  allow('GET', '/api/learners/:id/deliveries', READ, 'Historial de entregas; el instructor, solo de aprendices de sus fichas (SEG-05).', 'snacks'),

  // ---- M6 Noticias y campañas ----
  allow('GET', '/api/publications', ALL_ROLES, 'Gestión ve todo; el resto, solo lo publicado y dirigido a su segmento (SEG-16).', 'publications'),
  allow('POST', '/api/publications', MANAGE, 'Alta; los segmentos deben ser del centro.', 'publications'),
  allow('PATCH', '/api/publications/:id', MANAGE, 'Solo en borrador.', 'publications'),
  allow('POST', '/api/publications/:id/schedule', MANAGE, 'Programa una campaña o noticia; la publica el planificador.', 'publications'),
  allow('POST', '/api/publications/:id/publish', MANAGE, 'Publica y difunde por el hub de notificaciones.', 'publications'),
  allow('POST', '/api/publications/:id/metrics', ALL_ROLES, 'Interacción agregada; solo quien puede leer esa publicación (SEG-16).', 'publications'),
  allow('GET', '/api/publications/:id/metrics', MANAGE, 'Serie diaria agregada; solo gestión (SEG-16).', 'publications'),

  // ---- M7 Encuestas ----
  allow('GET', '/api/surveys/available', ALL_ROLES, 'Publicadas del segmento del aprendiz; quien no es aprendiz recibe lista vacía.', 'surveys'),
  allow('GET', '/api/surveys', MANAGE, 'Encuestas del centro.', 'surveys'),
  allow('POST', '/api/surveys', MANAGE, 'Alta; los segmentos deben ser del centro.', 'surveys'),
  allow('GET', '/api/surveys/:id', MANAGE, 'Definición de la encuesta.', 'surveys'),
  allow('PATCH', '/api/surveys/:id', MANAGE, 'Solo en borrador (la estructura se congela al publicar).', 'surveys'),
  allow('POST', '/api/surveys/:id/publish', MANAGE, 'Publica y difunde la invitación.', 'surveys'),
  allow('POST', '/api/surveys/:id/responses', ALL_ROLES, 'Responde; el servicio exige un aprendiz vinculado por correo y de ese segmento.', 'surveys'),
  allow('POST', '/api/surveys/:id/close', MANAGE, 'Cierra la encuesta; los resultados anónimos se publican desde ese momento.', 'surveys'),
  allow('GET', '/api/surveys/:id/results', MANAGE, 'Resultados agregados con umbral para anónimas.', 'surveys'),
  allow('GET', '/api/surveys/:id/results/export', MANAGE, 'CSV de los resultados agregados.', 'surveys'),

  // ---- M8 Reuniones y agenda ----
  allow('GET', '/api/meetings/invited', ALL_ROLES, 'Reuniones a las que la persona fue convocada.', 'meetings'),
  allow('GET', '/api/meetings', MANAGE, 'Agenda del centro.', 'meetings'),
  allow('POST', '/api/meetings', MANAGE, 'Agenda; los convocados deben ser del centro.', 'meetings'),
  allow('GET', '/api/meetings/:id', ALL_ROLES, 'Gestión ve cualquiera del centro; el resto, solo donde fue convocado (403 en otra).', 'meetings'),
  allow('PATCH', '/api/meetings/:id', MANAGE, 'Edita y notifica; los convocados deben ser del centro.', 'meetings'),
  allow('POST', '/api/meetings/:id/cancel', MANAGE, 'Cancela y notifica.', 'meetings'),
  allow('POST', '/api/meetings/:id/complete', MANAGE, 'Marca como realizada.', 'meetings'),
  allow('POST', '/api/meetings/:id/rsvp', ALL_ROLES, 'Confirma o rechaza; solo si fue convocado como persona.', 'meetings'),
  allow('PUT', '/api/meetings/:id/minutes', MANAGE, 'Registra o versiona el acta.', 'meetings'),
  allow('PATCH', '/api/meetings/:id/minutes/commitments/:commitmentId', MANAGE, 'Marca un compromiso del acta.', 'meetings'),

  // ---- M5 Informes ----
  allow('GET', '/api/reports/summary', MANAGE, 'Tablero consolidado del centro, sin aceptar centerId del cliente.', 'reports'),
  allow('GET', '/api/reports/summary/export', MANAGE, 'CSV del informe consolidado del centro.', 'reports'),
  allow('GET', '/api/reports/summary/export.xlsx', MANAGE, 'Excel del informe consolidado del centro.', 'reports'),
  allow('GET', '/api/reports/summary/export.pdf', MANAGE, 'PDF del informe consolidado del centro.', 'reports'),
  allow('GET', '/api/reports/comparison', MANAGE, 'Comparación del periodo solicitado con el anterior.', 'reports'),
  allow('GET', '/api/reports/events/:id/export', MANAGE, 'Planilla del evento en XLSX/PDF; requiere M1 activo.', 'snacks'),

  // ---- M3 Equipos portátiles (portería) ----
  allow('GET', '/api/equipment', EQUIPMENT_READ, 'Inventario y préstamo activo del centro.', 'equipment'),
  allow('GET', '/api/equipment/loans', EQUIPMENT_READ, 'Historial de préstamos; `?status=activo` filtra los vigentes.', 'equipment'),
  allow('POST', '/api/equipment', EQUIPMENT_MANAGE, 'Alta de equipo; código único por centro.', 'equipment'),
  allow('PATCH', '/api/equipment/:id/status', EQUIPMENT_MANAGE, 'Mantenimiento o baja; nunca con préstamo activo.', 'equipment'),
  allow('PATCH', '/api/equipment/:id/owner', EQUIPMENT_MANAGE, 'Cambia el propietario con motivo auditado.', 'equipment'),
  allow('DELETE', '/api/equipment/visitors/expired', EQUIPMENT_MANAGE, 'Purga visitantes fuera de la retención configurada.', 'equipment'),
  allow('POST', '/api/equipment/:id/loans', EQUIPMENT_MANAGE, 'Registra la salida; una sola activa por equipo.', 'equipment'),
  allow('POST', '/api/equipment/loans/:loanId/return', EQUIPMENT_MANAGE, 'Registra la devolución y libera el equipo.', 'equipment'),
  allow('GET', '/api/equipment/kiosk/inside', EQUIPMENT_READ, 'Equipos que están dentro del centro.', 'equipment'),
  allow('GET', '/api/equipment/history', EQUIPMENT_READ, 'Historial de ingresos y salidas.', 'equipment'),
  allow('GET', '/api/equipment/report', EQUIPMENT_READ, 'CSV del historial de portería.', 'equipment'),
  allow('GET', '/api/equipment/visitors', EQUIPMENT_READ, 'Visitantes registrados en el centro.', 'equipment'),
  allow('POST', '/api/equipment/kiosk/entry', EQUIPMENT_MANAGE, 'Registra el ingreso de un equipo.', 'equipment'),
  allow('POST', '/api/equipment/kiosk/exit', EQUIPMENT_MANAGE, 'Registra la salida y marca anomalías.', 'equipment'),
  allow('POST', '/api/equipment/visitors', EQUIPMENT_MANAGE, 'Registra o actualiza un visitante con consentimiento.', 'equipment'),

  // ---- M11 IA Local ----
  allow('GET', '/api/ai/documents', MANAGE, 'Base documental del centro; nunca regional en este corte.', 'local_ai'),
  allow('POST', '/api/ai/documents', MANAGE, 'Indexa un documento en la base local; no sale del equipo.', 'local_ai'),
  allow('PATCH', '/api/ai/documents/:id', MANAGE, 'Reindexa el documento y sube su versión.', 'local_ai'),
  allow('DELETE', '/api/ai/documents/:id', MANAGE, 'Borra el documento y sus fragmentos del centro.', 'local_ai'),
  allow('POST', '/api/ai/query', ALL_ROLES, 'Consulta RAG con citas; el servicio limita al centro del actor.', 'local_ai'),
  allow('POST', '/api/ai/classify', MANAGE, 'Clasificación de mensajes por tema y tono.', 'local_ai'),
];
