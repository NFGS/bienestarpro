import { notifyPasswordChangeRequired, notifySessionExpired } from '../auth/session-events';
import { getAccessToken, setAccessToken } from '../auth/token-store';

/**
 * En desarrollo la web habla con `/api` y Vite lo redirige a la API (`vite.config.ts`). Así la
 * cookie `httpOnly` de renovación es del mismo origen: la API no habilita CORS con credenciales.
 * En producción `VITE_API_URL` puede apuntar al dominio de la API detrás del mismo sitio.
 */
const API_URL: string = import.meta.env.VITE_API_URL ?? '/api';

function apiUrl(path: string): string {
  return `${API_URL}${path}`;
}

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  role: string;
  centerId: string | null;
}

/** Respuesta de ingreso, renovación y cambio de contraseña (ADR-0021, SEG-11/SEG-12). */
export interface SessionResponse {
  accessToken: string;
  /** Segundos de vida del token de acceso. */
  expiresIn: number;
  user: SessionUser;
  /** true cuando el rol exige TOTP y aún no está configurado (RF-05). */
  totpEnrollmentRequired: boolean;
  /** Hay que cambiar la contraseña temporal antes de continuar. */
  mustChangePassword: boolean;
  /** Sesión abierta como «computador compartido». */
  sharedDevice: boolean;
  /** Inactividad tras la cual la interfaz cierra la sesión (solo si es compartido). */
  idleTimeoutSeconds: number | null;
}

/** Nombre anterior de la respuesta de ingreso; se conserva por compatibilidad. */
export type LoginResponse = SessionResponse;

export interface UserRow {
  id: string;
  centerId: string | null;
  document: string;
  email: string;
  name: string;
  role: string;
  status: string;
  createdAt: string;
}

export interface AuditRow {
  id: string;
  action: string;
  actorEmail: string | null;
  entity: string | null;
  entityId: string | null;
  createdAt: string;
}

/** Código de negocio del 403 de un módulo que el centro no tiene activo (ADR-0019, regla 3). */
export const MODULE_DISABLED_CODE = 'MODULE_DISABLED';

/**
 * Error del API con el código de negocio (p. ej. totp_required), el estado HTTP y, cuando la
 * respuesta lo trae, la clave del módulo implicado (MODULE_DISABLED y los 409 del registro de
 * módulos).
 */
export class ApiError extends Error {
  readonly code?: string;
  /** Estado HTTP de la respuesta (403, 409…). */
  readonly status?: number;
  /** Clave del módulo implicado (p. ej. `surveys`). */
  readonly module?: string;

  constructor(
    message: string,
    code?: string,
    details?: { status?: number; module?: string },
  ) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.status = details?.status;
    this.module = details?.module;
  }
}

/** Aviso de que el API rechazó una llamada porque el módulo está inactivo para el centro. */
export interface ModuleDisabledEvent {
  module: string;
  message: string;
}

type ModuleDisabledListener = (event: ModuleDisabledEvent) => void;

const moduleDisabledListeners = new Set<ModuleDisabledListener>();

/**
 * Suscribe un oyente a toda respuesta `403 MODULE_DISABLED`, venga de la llamada que venga. Así
 * la aplicación reacciona en un solo lugar (recargar los módulos y mostrar el aviso) sin que
 * cada página lo repita. Devuelve la función que da de baja al oyente.
 */
export function onModuleDisabled(listener: ModuleDisabledListener): () => void {
  moduleDisabledListeners.add(listener);
  return () => {
    moduleDisabledListeners.delete(listener);
  };
}

function notifyModuleDisabled(error: ApiError): void {
  if (error.code !== MODULE_DISABLED_CODE || !error.module) {
    return;
  }
  const event: ModuleDisabledEvent = {
    module: error.module,
    message: error.message,
  };
  for (const listener of [...moduleDisabledListeners]) {
    listener(event);
  }
}

/** Convierte una respuesta de error en `ApiError` (mensaje, código, módulo y estado). */
async function readApiError(res: Response): Promise<ApiError> {
  let message = 'No se pudo completar la solicitud.';
  let code: string | undefined;
  let moduleKey: string | undefined;
  try {
    const body = (await res.json()) as {
      message?: string | string[];
      code?: unknown;
      module?: unknown;
    };
    if (Array.isArray(body.message) && body.message.length > 0) {
      message = body.message[0] as string;
    } else if (typeof body.message === 'string') {
      message = body.message;
    }
    code = typeof body.code === 'string' ? body.code : undefined;
    moduleKey = typeof body.module === 'string' ? body.module : undefined;
  } catch {
    // Respuesta sin cuerpo JSON: se conserva el mensaje genérico.
  }
  return new ApiError(message, code, { status: res.status, module: moduleKey });
}

// ---------- Sesión: renovación, reintento y cierre (ADR-0021) ----------

/** Rutas que no deben intentar renovar: su 401 es la respuesta legítima. */
const NO_REFRESH_PATHS = new Set(['/auth/login', '/auth/refresh', '/auth/logout']);

/** Una sola renovación por pestaña, aunque varias llamadas reciban 401 a la vez. */
let refreshInflight: Promise<SessionResponse> | null = null;

/**
 * Tras un 401 de renovación no se vuelve a intentar: evita una tormenta de peticiones cuando la
 * cookie ya no sirve. Se reinicia al ingresar o al renovar con éxito.
 */
let sessionDead = false;

/** Vuelve a permitir renovaciones (tras un ingreso o una renovación correctos). */
export function resetSessionCircuit(): void {
  sessionDead = false;
}

function markSessionDead(): void {
  if (sessionDead) {
    return;
  }
  sessionDead = true;
  setAccessToken(null);
  notifySessionExpired();
}

/**
 * Serializa la renovación entre pestañas con Web Locks: como el servidor no tiene ventana de
 * gracia, dos pestañas que renuevan a la vez revocarían la familia. La cookie es compartida, así
 * que la segunda pestaña rota el token que dejó la primera.
 */
function withRefreshLock<T>(task: () => Promise<T>): Promise<T> {
  const locks =
    typeof navigator === 'undefined'
      ? undefined
      : (
          navigator as Navigator & {
            locks?: {
              request: <R>(name: string, callback: () => Promise<R>) => Promise<R>;
            };
          }
        ).locks;
  return locks ? locks.request('bienestarpro.refresh', task) : task();
}

/**
 * Renueva el token de acceso con la cookie `httpOnly`. Un solo vuelo por pestaña y excluido
 * entre pestañas. Si la renovación responde 401, la sesión ya no es recuperable: se limpia el
 * token y se avisa a la aplicación.
 */
export function refreshSession(): Promise<SessionResponse> {
  if (sessionDead) {
    return Promise.reject(
      new ApiError('Tu sesión venció. Ingresa de nuevo.', 'session_expired', {
        status: 401,
      }),
    );
  }
  if (refreshInflight) {
    return refreshInflight;
  }

  const run = async (): Promise<SessionResponse> => {
    const res = await fetch(apiUrl('/auth/refresh'), {
      method: 'POST',
      credentials: 'same-origin',
    });
    if (!res.ok) {
      const error = await readApiError(res);
      if (res.status === 401) {
        markSessionDead();
      }
      throw error;
    }
    const session = (await res.json()) as SessionResponse;
    resetSessionCircuit();
    setAccessToken(session.accessToken);
    return session;
  };

  refreshInflight = withRefreshLock(run).finally(() => {
    refreshInflight = null;
  });
  return refreshInflight;
}

function isNoRefreshPath(path: string): boolean {
  return NO_REFRESH_PATHS.has(path.split('?')[0] ?? path);
}

/**
 * `fetch` con el token de memoria. Si la respuesta es 401 renueva una vez y reintenta; el token
 * del store manda sobre el que traiga la página (puede estar desactualizado). Las rutas de
 * ingreso/renovación/cierre no se reintentan.
 */
async function fetchWithSession(path: string, init?: RequestInit): Promise<Response> {
  const headers: Record<string, string> = {
    ...((init?.headers as Record<string, string> | undefined) ?? {}),
  };
  const token = getAccessToken();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const send = (): Promise<Response> =>
    fetch(apiUrl(path), {
      ...init,
      headers,
      credentials: init?.credentials ?? 'same-origin',
    });

  let res = await send();
  if (res.status !== 401 || isNoRefreshPath(path)) {
    return res;
  }

  const refreshed = await refreshSession();
  headers.Authorization = `Bearer ${refreshed.accessToken}`;
  res = await send();
  if (res.status === 401) {
    markSessionDead();
  }
  return res;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetchWithSession(path, {
    ...init,
    headers: {
      ...(init?.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...((init?.headers as Record<string, string> | undefined) ?? {}),
    },
  });

  if (!res.ok) {
    const error = await readApiError(res);
    notifyModuleDisabled(error);
    if (error.code === 'password_change_required') {
      notifyPasswordChangeRequired();
    }
    throw error;
  }

  return (await res.json()) as T;
}

function authHeaders(token: string): Record<string, string> {
  return { Authorization: `Bearer ${token}` };
}

/**
 * Cierre de sesión en el servidor (revoca la cookie). Sin cuerpo ni `Content-Type`: Fastify
 * rechaza un cuerpo vacío declarado como JSON. Es de mejor esfuerzo: la sesión local se limpia
 * aunque la red falle.
 */
export async function logoutRequest(): Promise<void> {
  try {
    await fetch(apiUrl('/auth/logout'), {
      method: 'POST',
      credentials: 'same-origin',
    });
  } catch {
    // Sin conexión: la cookie quedará en el navegador, pero el token de memoria ya no existe.
  }
}

/** CU-01 / RF-01 / RF-05: inicio de sesión con soporte de segundo factor. */
export function login(
  identifier: string,
  password: string,
  totpCode?: string,
  sharedDevice = false,
): Promise<SessionResponse> {
  return request<SessionResponse>('/auth/login', {
    method: 'POST',
    body: JSON.stringify({
      identifier,
      password,
      ...(totpCode ? { totpCode } : {}),
      ...(sharedDevice ? { sharedDevice: true } : {}),
    }),
  });
}

/** CU-44 / SEG-12: cambio de contraseña (devuelve una sesión nueva). */
export function changePassword(
  token: string,
  currentPassword: string,
  newPassword: string,
): Promise<SessionResponse> {
  return request<SessionResponse>('/auth/change-password', {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify({ currentPassword, newPassword }),
  });
}

/** Sesión actual (valida el token guardado). */
export function me(accessToken: string): Promise<SessionUser> {
  return request<SessionUser>('/auth/me', {
    headers: authHeaders(accessToken),
  });
}

/** CU-05 / RF-05: inicia el enrolamiento del segundo factor. */
export function enrollTotp(
  token: string,
): Promise<{ otpauthUrl: string; secret: string }> {
  return request('/auth/totp/enroll', {
    method: 'POST',
    headers: authHeaders(token),
  });
}

/** CU-05 / RF-05: activa el segundo factor con un código real. */
export function activateTotp(token: string, code: string): Promise<void> {
  return request('/auth/totp/activate', {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify({ code }),
  });
}

/** CU-02 / RF-02: usuarios del centro (según rol). */
export function listUsers(token: string): Promise<UserRow[]> {
  return request<UserRow[]>('/users', { headers: authHeaders(token) });
}

export function createUser(
  token: string,
  payload: {
    name: string;
    document: string;
    email: string;
    password: string;
    role: string;
  },
): Promise<UserRow> {
  return request<UserRow>('/users', {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify(payload),
  });
}

export function updateUser(
  token: string,
  id: string,
  payload: { role?: string; status?: string },
): Promise<UserRow> {
  return request<UserRow>(`/users/${id}`, {
    method: 'PATCH',
    headers: authHeaders(token),
    body: JSON.stringify(payload),
  });
}

/** CU-04 / RF-04: últimas entradas de auditoría. */
export function listAudit(
  token: string,
): Promise<{ items: AuditRow[]; total: number }> {
  return request('/audit?limit=25', { headers: authHeaders(token) });
}

// ---------- Directorio maestro (M9) ----------

export interface ProgramRow {
  id: string;
  name: string;
  status: string;
}

export interface GroupRow {
  id: string;
  programId: string;
  code: string;
  journey: string;
  status: string;
  startDate: string | null;
  endDate: string | null;
  programName: string;
}

export interface LearnerRow {
  id: string;
  groupId: string;
  document: string;
  fullName: string;
  email: string | null;
  status: string;
  retiredAt: string | null;
}

export interface ConsentRow {
  id: string;
  learnerId: string;
  policyVersion: string;
  grantedAt: string;
  revokedAt: string | null;
}

export interface InstructorAssignment {
  id: string;
  instructorId: string;
  roleInGroup: string;
  name: string;
  email: string;
}

export interface GroupDetail extends GroupRow {
  learners: LearnerRow[];
  instructors: InstructorAssignment[];
  consents: ConsentRow[];
}

export function listPrograms(token: string): Promise<ProgramRow[]> {
  return request<ProgramRow[]>('/programs', { headers: authHeaders(token) });
}

export function createProgram(token: string, name: string): Promise<ProgramRow> {
  return request<ProgramRow>('/programs', {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify({ name }),
  });
}

export function updateProgram(
  token: string,
  id: string,
  payload: { name?: string; status?: string },
): Promise<ProgramRow> {
  return request(`/programs/${id}`, {
    method: 'PATCH',
    headers: authHeaders(token),
    body: JSON.stringify(payload),
  });
}

export function listGroups(
  token: string,
  params?: { journey?: string; programId?: string },
): Promise<GroupRow[]> {
  const query = [
    params?.journey ? `journey=${encodeURIComponent(params.journey)}` : '',
    params?.programId ? `programId=${encodeURIComponent(params.programId)}` : '',
  ]
    .filter(Boolean)
    .join('&');
  return request<GroupRow[]>(`/groups${query ? `?${query}` : ''}`, {
    headers: authHeaders(token),
  });
}

export function createGroup(
  token: string,
  payload: {
    programId: string;
    code: string;
    journey: string;
    startDate?: string;
  },
): Promise<GroupRow> {
  return request<GroupRow>('/groups', {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify(payload),
  });
}

export function getGroupDetail(
  token: string,
  id: string,
): Promise<GroupDetail> {
  return request<GroupDetail>(`/groups/${id}`, {
    headers: authHeaders(token),
  });
}

export function createLearner(
  token: string,
  payload: {
    groupId: string;
    document: string;
    fullName: string;
    email?: string;
  },
): Promise<LearnerRow> {
  return request<LearnerRow>('/learners', {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify(payload),
  });
}

export function updateLearner(
  token: string,
  id: string,
  payload: { status?: string; fullName?: string; email?: string },
): Promise<LearnerRow> {
  return request<LearnerRow>(`/learners/${id}`, {
    method: 'PATCH',
    headers: authHeaders(token),
    body: JSON.stringify(payload),
  });
}

export function assignInstructor(
  token: string,
  groupId: string,
  payload: { instructorId: string; roleInGroup: string },
): Promise<InstructorAssignment> {
  return request<InstructorAssignment>(`/groups/${groupId}/instructors`, {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify(payload),
  });
}

export function removeInstructor(
  token: string,
  groupId: string,
  assignmentId: string,
): Promise<{ ok: boolean }> {
  return request(`/groups/${groupId}/instructors/${assignmentId}`, {
    method: 'DELETE',
    headers: authHeaders(token),
  });
}

export function grantConsent(
  token: string,
  learnerId: string,
  policyVersion: string,
): Promise<ConsentRow> {
  return request<ConsentRow>(`/learners/${learnerId}/consents`, {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify({ policyVersion }),
  });
}

export function revokeConsent(
  token: string,
  consentId: string,
): Promise<ConsentRow> {
  return request<ConsentRow>(`/consents/${consentId}/revoke`, {
    method: 'PATCH',
    headers: authHeaders(token),
  });
}

// ---------- Contactos de emergencia (M10) ----------

export interface EmergencyContactRow {
  id: string;
  learnerId: string;
  name: string;
  relationship: string;
  phone: string;
  createdAt: string;
}

export function listEmergencyContacts(
  token: string,
  learnerId: string,
): Promise<EmergencyContactRow[]> {
  return request<EmergencyContactRow[]>(
    `/learners/${learnerId}/emergency-contacts`,
    { headers: authHeaders(token) },
  );
}

export function createEmergencyContact(
  token: string,
  learnerId: string,
  payload: { name: string; relationship: string; phone: string },
): Promise<EmergencyContactRow> {
  return request<EmergencyContactRow>(
    `/learners/${learnerId}/emergency-contacts`,
    {
      method: 'POST',
      headers: authHeaders(token),
      body: JSON.stringify(payload),
    },
  );
}

export function deleteEmergencyContact(
  token: string,
  contactId: string,
): Promise<{ ok: boolean }> {
  return request(`/emergency-contacts/${contactId}`, {
    method: 'DELETE',
    headers: authHeaders(token),
  });
}

// ---------- Refrigerios (M1) ----------

export interface EventRow {
  id: string;
  date: string;
  journey: string;
  status: string;
  planned?: number;
  participantsByStatus?: Record<string, number>;
  confirmationDeadline: string | null;
  cafeteriaPreparedAt: string | null;
  closeSummary: Record<string, unknown> | null;
}

export interface EventGroupRow {
  id: string;
  groupId: string;
  groupCode: string;
  calculatedQuota: number;
  adjustedQuota: number | null;
}

export interface EventDetail extends EventRow {
  groups: EventGroupRow[];
  participantsByStatus: Record<string, number>;
  deliveriesTotal: number;
}

export interface CafeteriaSummary {
  eventId: string;
  date: string;
  journey: string;
  status: string;
  preparedAt: string | null;
  confirmed: number;
  delivered: number;
  totalToPrepare: number;
  groups: {
    eventGroupId: string;
    groupCode: string;
    calculatedQuota: number;
    effectiveQuota: number;
  }[];
}

export interface ParticipantSearch {
  participantId: string;
  learnerId: string;
  fullName: string;
  document: string;
  status: string;
  confirmed: boolean;
}

export interface DeliveryResult {
  delivery: { id: string; method: string; participantId: string };
  idempotent: boolean;
}

export function listEvents(token: string, status?: string): Promise<EventRow[]> {
  return request<EventRow[]>(`/events${status ? `?status=${status}` : ''}`, {
    headers: authHeaders(token),
  });
}

export function createEvent(
  token: string,
  payload: { date: string; journey: string },
): Promise<EventRow> {
  return request<EventRow>('/events', {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify(payload),
  });
}

export function getEventDetail(
  token: string,
  id: string,
): Promise<EventDetail> {
  return request<EventDetail>(`/events/${id}`, {
    headers: authHeaders(token),
  });
}

export function publishEvent(
  token: string,
  id: string,
): Promise<{ participants: number }> {
  return request(`/events/${id}/publish`, {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify({}),
  });
}

export function adjustQuota(
  token: string,
  eventId: string,
  eventGroupId: string,
  quota: number,
  reason: string,
): Promise<EventGroupRow> {
  return request<EventGroupRow>(
    `/events/${eventId}/groups/${eventGroupId}/quota`,
    {
      method: 'PATCH',
      headers: authHeaders(token),
      body: JSON.stringify({ quota, reason }),
    },
  );
}

export function registerDelivery(
  token: string,
  eventId: string,
  payload: {
    method: 'qr' | 'manual';
    qrToken?: string;
    learnerId?: string;
    clientUuid: string;
    reason?: string;
    override?: boolean;
  },
): Promise<DeliveryResult> {
  return request<DeliveryResult>(`/events/${eventId}/deliveries`, {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify(payload),
  });
}

export function searchParticipant(
  token: string,
  eventId: string,
  document: string,
): Promise<ParticipantSearch> {
  return request<ParticipantSearch>(
    `/events/${eventId}/participants/search?document=${encodeURIComponent(document)}`,
    { headers: authHeaders(token) },
  );
}

export function cafeteriaSummary(
  token: string,
  eventId: string,
): Promise<CafeteriaSummary> {
  return request<CafeteriaSummary>(`/events/${eventId}/cafeteria`, {
    headers: authHeaders(token),
  });
}

export function markCafeteriaPrepared(
  token: string,
  eventId: string,
): Promise<{ cafeteriaPreparedAt: string }> {
  return request(`/events/${eventId}/cafeteria/prepared`, {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify({}),
  });
}

export function closeEvent(token: string, id: string): Promise<EventRow> {
  return request<EventRow>(`/events/${id}/close`, {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify({}),
  });
}

// ---------- Notificaciones (M2) ----------

export interface NotificationPreferenceRow {
  channels: string[] | null;
  quietHoursStart: string | null;
  quietHoursEnd: string | null;
}

export interface NotificationRow {
  id: string;
  type: string;
  recipientName: string | null;
  recipientEmail: string | null;
  status: string;
  channelEffective: string | null;
  attempts: number;
  lastError: string | null;
  createdAt: string;
}

export interface TemplateRow {
  id: string;
  type: string;
  channel: string;
  version: number;
  content: string;
  status: string;
  createdAt: string;
}

export function getMyPreferences(
  token: string,
): Promise<NotificationPreferenceRow> {
  return request('/me/notification-preferences', {
    headers: authHeaders(token),
  });
}

/** SEG-12: solicita el enlace de recuperación; la respuesta es siempre genérica. */
export function requestPasswordReset(email: string): Promise<{ ok: boolean }> {
  return request('/auth/forgot-password', {
    method: 'POST',
    body: JSON.stringify({ email }),
  });
}

/** SEG-12: consume el token y fija la contraseña nueva. */
export function resetPassword(token: string, newPassword: string): Promise<{ ok: boolean }> {
  return request('/auth/reset-password', {
    method: 'POST',
    body: JSON.stringify({ token, newPassword }),
  });
}

export function updateMyPreferences(
  token: string,
  payload: {
    channels?: string[];
    quietHoursStart?: string;
    quietHoursEnd?: string;
  },
): Promise<NotificationPreferenceRow> {
  return request('/me/notification-preferences', {
    method: 'PUT',
    headers: authHeaders(token),
    body: JSON.stringify(payload),
  });
}

/** Clave pública VAPID; `null` si el despliegue no configuró push. */
export function getPushPublicKey(token: string): Promise<{ publicKey: string | null }> {
  return request('/me/push-subscriptions/public-key', {
    headers: authHeaders(token),
  });
}

/** Registra el navegador actual para Web Push. */
export function savePushSubscription(
  token: string,
  payload: { endpoint: string; p256dh: string; auth: string; userAgent?: string },
): Promise<{ ok: boolean }> {
  return request('/me/push-subscriptions', {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify(payload),
  });
}

/** Elimina la suscripción push de este navegador. */
export function removePushSubscription(
  token: string,
  endpoint: string,
): Promise<{ ok: boolean }> {
  return request('/me/push-subscriptions', {
    method: 'DELETE',
    headers: authHeaders(token),
    body: JSON.stringify({ endpoint }),
  });
}

export function listEventNotifications(
  token: string,
  eventId: string,
): Promise<NotificationRow[]> {
  return request<NotificationRow[]>(`/events/${eventId}/notifications`, {
    headers: authHeaders(token),
  });
}

export function listTemplates(token: string): Promise<TemplateRow[]> {
  return request<TemplateRow[]>('/notification-templates', {
    headers: authHeaders(token),
  });
}

export function createTemplate(
  token: string,
  payload: { type: string; channel: string; content: string },
): Promise<TemplateRow> {
  return request<TemplateRow>('/notification-templates', {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify(payload),
  });
}

export function updateTemplate(
  token: string,
  id: string,
  content: string,
): Promise<TemplateRow> {
  return request<TemplateRow>(`/notification-templates/${id}`, {
    method: 'PATCH',
    headers: authHeaders(token),
    body: JSON.stringify({ content }),
  });
}

// ---------- Noticias y campañas (M6) ----------

export interface PublicationSegment {
  segmentType: string;
  segmentValue: string;
}

export interface PublicationRow {
  id: string;
  type: string;
  title: string;
  content: string;
  status: string;
  publishedAt: string | null;
  createdAt: string;
  segments: PublicationSegment[];
  /** Solo la gestión (superadmin y coordinación) recibe los totales agregados (SEG-16). */
  totals?: { views: number; reads: number; clicks: number };
}

export function listPublications(token: string): Promise<PublicationRow[]> {
  return request<PublicationRow[]>('/publications', {
    headers: authHeaders(token),
  });
}

export function createPublication(
  token: string,
  payload: {
    type: string;
    title: string;
    content: string;
    segments?: PublicationSegment[];
  },
): Promise<PublicationRow> {
  return request<PublicationRow>('/publications', {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify(payload),
  });
}

export function publishPublication(
  token: string,
  id: string,
): Promise<PublicationRow & { recipients: number; notificationsQueued: number }> {
  return request(`/publications/${id}/publish`, {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify({}),
  });
}

export function addPublicationMetric(
  token: string,
  id: string,
  event: 'view' | 'read' | 'click',
): Promise<{ ok: boolean }> {
  return request(`/publications/${id}/metrics`, {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify({ event }),
  });
}

// ---------- Encuestas (M7) ----------

export interface SurveySegment {
  segmentType: string;
  segmentValue: string;
}

export interface QuestionOptionRow {
  id: string;
  label: string;
}

export interface SurveyQuestionRow {
  id: string;
  text: string;
  type: string;
  required: boolean;
  scaleMin: number | null;
  scaleMax: number | null;
  options: QuestionOptionRow[];
}

export interface SurveyRow {
  id: string;
  title: string;
  description: string;
  anonymous: boolean;
  status: string;
  minResponses: number;
  publishedAt: string | null;
  createdAt: string;
  questionCount: number;
  totalResponses: number;
  segments: SurveySegment[];
}

export interface SurveyDetail {
  id: string;
  title: string;
  description: string;
  anonymous: boolean;
  status: string;
  minResponses: number;
  publishedAt: string | null;
  totalResponses: number;
  segments: SurveySegment[];
  questions: SurveyQuestionRow[];
}

export interface QuestionInput {
  text: string;
  type: 'unica' | 'multiple' | 'escala';
  required?: boolean;
  options?: { label: string }[];
  scaleMin?: number;
  scaleMax?: number;
}

export interface AvailableSurvey {
  id: string;
  title: string;
  description: string;
  anonymous: boolean;
  publishedAt: string | null;
  answered: boolean;
  questions: SurveyQuestionRow[];
}

export interface ResultQuestion {
  id: string;
  text: string;
  type: string;
  required: boolean;
  respondents: number;
  scaleMin: number | null;
  scaleMax: number | null;
  average: number | null;
  distribution: { value: number; count: number }[];
  options: {
    optionId: string;
    label: string;
    count: number;
    percentage: number;
  }[];
}

export interface ResultSegment {
  /** `null` en el grupo fusionado «Otros» de una encuesta anónima (SEG-06). */
  groupId: string | null;
  groupCode: string | null;
  journey: string | null;
  responses: number;
  questions: ResultQuestion[];
}

export interface SurveyResults {
  survey: {
    id: string;
    title: string;
    description: string;
    anonymous: boolean;
    status: string;
    minResponses: number;
    publishedAt: string | null;
  };
  totalResponses: number;
  questions: ResultQuestion[];
  segments: ResultSegment[];
  hiddenSegments: number;
  /** Solo las anónimas cerradas y con k respuestas publican agregados (SEG-06). */
  available: boolean;
  reason: 'open' | 'below_threshold' | null;
}

export function listSurveys(token: string): Promise<SurveyRow[]> {
  return request<SurveyRow[]>('/surveys', { headers: authHeaders(token) });
}

export function getSurvey(token: string, id: string): Promise<SurveyDetail> {
  return request<SurveyDetail>(`/surveys/${id}`, {
    headers: authHeaders(token),
  });
}

export function createSurvey(
  token: string,
  payload: {
    title: string;
    description: string;
    anonymous: boolean;
    minResponses?: number;
    questions: QuestionInput[];
    segments?: SurveySegment[];
  },
): Promise<SurveyDetail> {
  return request<SurveyDetail>('/surveys', {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify(payload),
  });
}

export function publishSurvey(
  token: string,
  id: string,
): Promise<SurveyRow & { recipients: number; notificationsQueued: number }> {
  return request(`/surveys/${id}/publish`, {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify({}),
  });
}

/** CU-29: cierra la encuesta; desde ahí se publican los resultados anónimos (SEG-06). */
export function closeSurvey(
  token: string,
  id: string,
): Promise<{ id: string; status: string }> {
  return request(`/surveys/${id}/close`, {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify({}),
  });
}

export function listAvailableSurveys(token: string): Promise<AvailableSurvey[]> {
  return request<AvailableSurvey[]>('/surveys/available', {
    headers: authHeaders(token),
  });
}

export function submitSurveyResponse(
  token: string,
  id: string,
  answers: { questionId: string; optionIds?: string[]; scaleValue?: number }[],
): Promise<{ ok: boolean; anonymous: boolean }> {
  return request(`/surveys/${id}/responses`, {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify({ answers }),
  });
}

export function getSurveyResults(
  token: string,
  id: string,
): Promise<SurveyResults> {
  return request<SurveyResults>(`/surveys/${id}/results`, {
    headers: authHeaders(token),
  });
}

/** CU-29 FL-3: descarga el CSV agregado respetando el umbral de anonimato. */
export async function downloadSurveyCsv(
  token: string,
  id: string,
): Promise<void> {
  const res = await fetchWithSession(`/surveys/${id}/results/export`, {
    headers: authHeaders(token),
  });
  if (!res.ok) {
    // Esta llamada no pasa por `request`: se avisa igual si el módulo está inactivo.
    const cause = await readApiError(res);
    notifyModuleDisabled(cause);
    throw new ApiError('No se pudo exportar el CSV de resultados.', cause.code, {
      status: cause.status,
      module: cause.module,
    });
  }
  const disposition = res.headers.get('content-disposition') ?? '';
  const filename =
    /filename="([^"]+)"/.exec(disposition)?.[1] ?? `encuesta-${id.slice(0, 8)}.csv`;
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

// ---------- Reuniones y agenda (M8) ----------

export interface MeetingInviteeRow {
  id: string;
  inviteeType: string;
  inviteeId: string;
  rsvpStatus: string;
  respondedAt: string | null;
  name: string | null;
  email: string | null;
  groupCode: string | null;
}

export interface MeetingCommitmentRow {
  id: string;
  text: string;
  done: boolean;
}

export interface MeetingMinutesRow {
  id: string;
  meetingId: string;
  topics: string;
  attendees: string[];
  commitments: MeetingCommitmentRow[];
  createdAt: string;
  updatedAt: string;
}

export interface MeetingRow {
  id: string;
  title: string;
  description: string;
  startsAt: string;
  endsAt: string | null;
  location: string;
  status: string;
  organizerId: string;
  organizerName: string | null;
  reminderAt: string | null;
  reminderSentAt: string | null;
  createdAt: string;
  inviteesTotal: number;
  groupsTotal: number;
  confirmed: number;
  pending: number;
  rejected: number;
  hasMinutes: boolean;
}

export interface MeetingDetail {
  id: string;
  title: string;
  description: string;
  startsAt: string;
  endsAt: string | null;
  location: string;
  status: string;
  organizerId: string;
  organizerName: string | null;
  reminderAt: string | null;
  reminderSentAt: string | null;
  createdAt: string;
  myRsvpStatus: string | null;
  invitees: MeetingInviteeRow[];
  minutes: MeetingMinutesRow | null;
  minutesRevisions: number;
}

export interface InvitedMeetingRow {
  id: string;
  title: string;
  description: string;
  startsAt: string;
  endsAt: string | null;
  location: string;
  status: string;
  myRsvpStatus: string;
  hasMinutes: boolean;
}

export interface MeetingInviteeInput {
  inviteeType: 'usuario' | 'ficha';
  inviteeId: string;
}

export function listMeetings(token: string): Promise<MeetingRow[]> {
  return request<MeetingRow[]>('/meetings', { headers: authHeaders(token) });
}

export function listInvitedMeetings(
  token: string,
): Promise<InvitedMeetingRow[]> {
  return request<InvitedMeetingRow[]>('/meetings/invited', {
    headers: authHeaders(token),
  });
}

export function getMeeting(
  token: string,
  id: string,
): Promise<MeetingDetail> {
  return request<MeetingDetail>(`/meetings/${id}`, {
    headers: authHeaders(token),
  });
}

export function createMeeting(
  token: string,
  payload: {
    title: string;
    description?: string;
    startsAt: string;
    endsAt?: string;
    location: string;
    reminderAt?: string;
    invitees: MeetingInviteeInput[];
  },
): Promise<
  MeetingRow & {
    conflicts: { id: string; title: string; startsAt: string }[];
    notificationsQueued: number;
  }
> {
  return request('/meetings', {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify(payload),
  });
}

export function updateMeeting(
  token: string,
  id: string,
  payload: {
    title?: string;
    description?: string;
    startsAt?: string;
    endsAt?: string;
    location?: string;
    reminderAt?: string;
    invitees?: MeetingInviteeInput[];
  },
): Promise<MeetingRow & { rsvpReset: boolean; notificationsQueued: number }> {
  return request(`/meetings/${id}`, {
    method: 'PATCH',
    headers: authHeaders(token),
    body: JSON.stringify(payload),
  });
}

export function cancelMeeting(
  token: string,
  id: string,
  reason?: string,
): Promise<MeetingRow & { notificationsQueued: number }> {
  return request(`/meetings/${id}/cancel`, {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify(reason ? { reason } : {}),
  });
}

export function completeMeeting(
  token: string,
  id: string,
): Promise<MeetingRow> {
  return request(`/meetings/${id}/complete`, {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify({}),
  });
}

export function rsvpMeeting(
  token: string,
  id: string,
  status: 'confirmado' | 'rechazado',
): Promise<MeetingInviteeRow> {
  return request(`/meetings/${id}/rsvp`, {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify({ status }),
  });
}

export function upsertMeetingMinutes(
  token: string,
  id: string,
  payload: {
    topics: string;
    attendees: string[];
    commitments: { id?: string; text: string }[];
  },
): Promise<MeetingMinutesRow & { notificationsQueued: number }> {
  return request(`/meetings/${id}/minutes`, {
    method: 'PUT',
    headers: authHeaders(token),
    body: JSON.stringify(payload),
  });
}

export function updateMeetingCommitment(
  token: string,
  id: string,
  commitmentId: string,
  done: boolean,
): Promise<MeetingMinutesRow> {
  return request(`/meetings/${id}/minutes/commitments/${commitmentId}`, {
    method: 'PATCH',
    headers: authHeaders(token),
    body: JSON.stringify({ done }),
  });
}

// ---------- Módulos activables y centros (ADR-0019) ----------

/** Claves del registro de módulos. Los tres primeros son núcleo: siempre activos. */
export type ModuleKey =
  | 'administration'
  | 'directory'
  | 'notifications'
  | 'emergency_contacts'
  | 'publications'
  | 'surveys'
  | 'meetings'
  | 'reports'
  | 'local_ai'
  | 'snacks'
  | 'equipment';

/** Un módulo tal como lo ve quien inició sesión (`GET /me/modules`). */
export interface MyModule {
  id: string;
  key: ModuleKey;
  name: string;
  core: boolean;
  /** Activo para el centro de la sesión (ya descuenta lo no disponible y las dependencias). */
  enabled: boolean;
  /** El despliegue lo incluye (`MODULES_AVAILABLE`). */
  available: boolean;
}

export interface MyModulesResponse {
  /** `null` para quien no pertenece a ningún centro. */
  centerId: string | null;
  modules: MyModule[];
}

/** Si se puede activar o desactivar un módulo y, si no, por qué (texto en español). */
export interface ToggleCapability {
  allowed: boolean;
  reason: string | null;
}

/** Un módulo en la pantalla de administración de un centro. */
export interface CenterModule {
  id: string;
  key: ModuleKey;
  name: string;
  core: boolean;
  mvp: boolean;
  enabled: boolean;
  available: boolean;
  requires: ModuleKey[];
  requiredBy: ModuleKey[];
  canEnable: ToggleCapability;
  canDisable: ToggleCapability;
}

export interface CenterModulesResponse {
  centerId: string;
  modules: CenterModule[];
}

export interface SetCenterModuleResponse extends CenterModulesResponse {
  /** `false` cuando el módulo ya estaba en el estado pedido: no se escribió ni se auditó nada. */
  changed: boolean;
}

export interface CenterRow {
  id: string;
  name: string;
  region: string;
  /** Código corto único (mayúsculas y dígitos, de 2 a 12); opcional. */
  code: string | null;
  createdAt: string;
}

/** Módulos activos del centro de quien inició sesión. */
export function getMyModules(token: string): Promise<MyModulesResponse> {
  return request<MyModulesResponse>('/me/modules', {
    headers: authHeaders(token),
  });
}

/** CU-03 / RF-03: centros (el superadmin los ve todos; coordinación, el suyo). */
export function listCenters(token: string): Promise<CenterRow[]> {
  return request<CenterRow[]>('/centers', { headers: authHeaders(token) });
}

export function createCenter(
  token: string,
  payload: { name: string; region?: string; code?: string },
): Promise<CenterRow> {
  return request<CenterRow>('/centers', {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify(payload),
  });
}

/** `code: null` quita el código; omitirlo lo deja como está. */
export function updateCenter(
  token: string,
  id: string,
  payload: { name?: string; region?: string; code?: string | null },
): Promise<CenterRow> {
  return request<CenterRow>(`/centers/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: authHeaders(token),
    body: JSON.stringify(payload),
  });
}

/** Estado de los módulos de un centro (superadmin; coordinación solo el suyo). */
export function getCenterModules(
  token: string,
  centerId: string,
): Promise<CenterModulesResponse> {
  return request<CenterModulesResponse>(
    `/centers/${encodeURIComponent(centerId)}/modules`,
    { headers: authHeaders(token) },
  );
}

/**
 * Activa o desactiva un módulo en un centro (solo superadmin). Los rechazos llegan como 409
 * (`MODULE_CORE`, `MODULE_NOT_AVAILABLE`, `MODULE_DEPENDENCY_INACTIVE`,
 * `MODULE_DEPENDENTS_ACTIVE`) con el mensaje en español y la clave del módulo.
 */
export function setCenterModule(
  token: string,
  centerId: string,
  key: ModuleKey,
  enabled: boolean,
): Promise<SetCenterModuleResponse> {
  return request<SetCenterModuleResponse>(
    `/centers/${encodeURIComponent(centerId)}/modules/${encodeURIComponent(key)}`,
    {
      method: 'PUT',
      headers: authHeaders(token),
      body: JSON.stringify({ enabled }),
    },
  );
}

// ---------- M11 IA Local ----------

export interface AiDocumentRow {
  id: string;
  title: string;
  sourceName: string | null;
  sourceType: string;
  sizeBytes: number;
  version: number;
  createdAt: string;
  updatedAt: string;
  chunks: number;
}

export interface AiCitation {
  number: number;
  documentId: string;
  title: string;
  fragment: string;
  unit: string | null;
}

export interface AiAnswer {
  answer: string;
  found: boolean;
  citations: AiCitation[];
  model: string | null;
}

export interface AiClassification {
  tema: string | null;
  tono: string | null;
  valido: boolean;
}

export function listAiDocuments(token: string): Promise<AiDocumentRow[]> {
  return request<AiDocumentRow[]>('/ai/documents', { headers: authHeaders(token) });
}

export function createAiDocument(
  token: string,
  payload: {
    title: string;
    sourceName?: string;
    sourceType: 'txt' | 'md' | 'html' | 'pdf' | 'docx';
    content?: string;
    fileBase64?: string;
    fileName?: string;
  },
): Promise<{ id: string; title: string; sourceType: string; chunks: number }> {
  return request('/ai/documents', {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify(payload),
  });
}

export function deleteAiDocument(token: string, id: string): Promise<{ ok: boolean }> {
  return request(`/ai/documents/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: authHeaders(token),
  });
}

export function queryAi(
  token: string,
  question: string,
): Promise<AiAnswer> {
  return request<AiAnswer>('/ai/query', {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify({ question }),
  });
}

export function classifyAi(
  token: string,
  text: string,
): Promise<AiClassification> {
  return request<AiClassification>('/ai/classify', {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify({ text }),
  });
}

// ---------- M5 Informes ----------

export interface ReportSummary {
  generatedAt: string;
  centerId: string;
  learners: { total: number; active: number };
  groups: { total: number; active: number };
  programs: { total: number; active: number };
  users: { total: number; active: number };
  consents: { total: number; active: number };
  publications: { total: number; published: number };
  surveys: { total: number; published: number; responses: number };
  meetings: { total: number; scheduled: number; completed: number; upcoming: number };
  notifications: { total: number; sent: number; failed: number };
  ai: { documents: number; chunks: number };
}

export function getReportSummary(token: string): Promise<ReportSummary> {
  return request<ReportSummary>('/reports/summary', { headers: authHeaders(token) });
}

export interface ReportComparison {
  from: string;
  to: string;
  previousFrom: string;
  previousTo: string;
  metrics: {
    key: string;
    label: string;
    current: number;
    previous: number;
    deltaPercent: number;
  }[];
}

export function getReportComparison(
  token: string,
  from: string,
  to: string,
): Promise<ReportComparison> {
  const query = new URLSearchParams({ from, to }).toString();
  return request<ReportComparison>(`/reports/comparison?${query}`, {
    headers: authHeaders(token),
  });
}

/** Descarga el consolidado en CSV, XLSX o PDF. */
export async function downloadReportExport(
  token: string,
  format: 'csv' | 'xlsx' | 'pdf',
): Promise<void> {
  const suffix = format === 'csv' ? '' : `.${format}`;
  const res = await fetchWithSession(`/reports/summary/export${suffix}`, {
    headers: authHeaders(token),
  });
  if (!res.ok) {
    const cause = await readApiError(res);
    throw new ApiError('No se pudo exportar el informe.', cause.code, {
      status: cause.status,
      module: cause.module,
    });
  }
  const disposition = res.headers.get('content-disposition') ?? '';
  const filename =
    /filename="([^"]+)"/.exec(disposition)?.[1] ?? `informe-bienestarpro.${format}`;
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

export function downloadReportCsv(token: string): Promise<void> {
  return downloadReportExport(token, 'csv');
}

// ---------- M3 Control de equipos portátiles ----------

export interface EquipmentLoanSummary {
  id: string;
  borrowerName: string;
  borrowerDocument: string;
  borrowerType: string;
  loanedAt: string;
  dueAt: string | null;
  overdue: boolean;
}

export interface EquipmentRow {
  id: string;
  code: string;
  name: string;
  description: string;
  status: string;
  createdAt: string;
  updatedAt: string;
  loan: EquipmentLoanSummary | null;
}

export interface EquipmentLoanRow {
  id: string;
  equipmentId: string;
  equipmentCode: string;
  equipmentName: string;
  borrowerName: string;
  borrowerDocument: string;
  borrowerType: string;
  loanedAt: string;
  dueAt: string | null;
  returnedAt: string | null;
  status: string;
  notes: string | null;
  overdue: boolean;
}

export function listEquipment(token: string): Promise<EquipmentRow[]> {
  return request<EquipmentRow[]>('/equipment', { headers: authHeaders(token) });
}

export function createEquipment(
  token: string,
  payload: {
    code: string;
    name: string;
    description?: string;
    serial?: string;
    ownerName?: string;
    ownerDocument?: string;
    ownerType?: 'aprendiz' | 'instructor' | 'funcionario' | 'visitante';
  },
): Promise<EquipmentRow> {
  return request<EquipmentRow>('/equipment', {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify(payload),
  });
}

export function updateEquipmentStatus(
  token: string,
  id: string,
  status: 'disponible' | 'mantenimiento' | 'baja',
): Promise<EquipmentRow> {
  return request<EquipmentRow>(`/equipment/${id}/status`, {
    method: 'PATCH',
    headers: authHeaders(token),
    body: JSON.stringify({ status }),
  });
}

export function listEquipmentLoans(
  token: string,
  status?: 'activo',
): Promise<EquipmentLoanRow[]> {
  return request<EquipmentLoanRow[]>(
    `/equipment/loans${status ? `?status=${status}` : ''}`,
    { headers: authHeaders(token) },
  );
}

export function createEquipmentLoan(
  token: string,
  equipmentId: string,
  payload: {
    borrowerName: string;
    borrowerDocument: string;
    borrowerType: 'aprendiz' | 'instructor' | 'funcionario' | 'visitante';
    dueAt?: string;
    notes?: string;
  },
): Promise<EquipmentLoanRow> {
  return request<EquipmentLoanRow>(`/equipment/${equipmentId}/loans`, {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify(payload),
  });
}

export function returnEquipmentLoan(
  token: string,
  loanId: string,
): Promise<EquipmentLoanRow> {
  return request<EquipmentLoanRow>(`/equipment/loans/${loanId}/return`, {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify({}),
  });
}

// ---------- M3 portería: kiosco, visitantes e historial ----------

export interface EquipmentVisitRow {
  visit: {
    id: string;
    equipmentId: string;
    ownerName: string;
    ownerDocument: string;
    ownerType: string;
    enteredAt: string;
    exitedAt: string | null;
    anomaly: boolean;
    anomalyReason: string | null;
    exitReason: string | null;
  };
  equipmentCode: string;
  equipmentName: string;
  serial: string | null;
}

export interface EquipmentVisitorRow {
  id: string;
  document: string;
  name: string;
  phone: string | null;
  consentAt: string | null;
  createdAt: string;
}

export function kioskEntry(
  token: string,
  payload: {
    equipmentId?: string;
    serial?: string;
    ownerName: string;
    ownerDocument: string;
    ownerType: 'aprendiz' | 'instructor' | 'funcionario' | 'visitante';
    entryClientUuid: string;
  },
): Promise<{ visit: EquipmentVisitRow['visit']; idempotent: boolean }> {
  return request('/equipment/kiosk/entry', {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify(payload),
  });
}

export function kioskExit(
  token: string,
  payload: {
    equipmentId?: string;
    serial?: string;
    ownerDocument?: string;
    reason?: string;
    exitClientUuid: string;
  },
): Promise<{ visit: EquipmentVisitRow['visit']; idempotent: boolean }> {
  return request('/equipment/kiosk/exit', {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify(payload),
  });
}

export function listInside(token: string): Promise<EquipmentVisitRow[]> {
  return request<EquipmentVisitRow[]>('/equipment/kiosk/inside', {
    headers: authHeaders(token),
  });
}

export function listEquipmentHistory(
  token: string,
  filters: { from?: string; to?: string; owner?: string; serial?: string; status?: string } = {},
): Promise<EquipmentVisitRow[]> {
  const query = new URLSearchParams(
    Object.entries(filters).filter(([, value]) => value !== undefined && value !== '') as [string, string][],
  ).toString();
  return request<EquipmentVisitRow[]>(`/equipment/history${query ? `?${query}` : ''}`, {
    headers: authHeaders(token),
  });
}

export async function downloadEquipmentReport(
  token: string,
  from?: string,
  to?: string,
): Promise<void> {
  const query = new URLSearchParams({
    ...(from ? { from } : {}),
    ...(to ? { to } : {}),
  }).toString();
  const res = await fetchWithSession(`/equipment/report${query ? `?${query}` : ''}`, {
    headers: authHeaders(token),
  });
  if (!res.ok) {
    const cause = await readApiError(res);
    throw new ApiError('No se pudo exportar el reporte de portería.', cause.code, {
      status: cause.status,
      module: cause.module,
    });
  }
  const disposition = res.headers.get('content-disposition') ?? '';
  const filename = /filename="([^"]+)"/.exec(disposition)?.[1] ?? 'porteria.csv';
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

export function listVisitors(token: string): Promise<EquipmentVisitorRow[]> {
  return request<EquipmentVisitorRow[]>('/equipment/visitors', {
    headers: authHeaders(token),
  });
}

export function upsertVisitor(
  token: string,
  payload: { document: string; name: string; phone?: string; consentAt: string },
): Promise<EquipmentVisitorRow> {
  return request<EquipmentVisitorRow>('/equipment/visitors', {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify(payload),
  });
}

export function changeEquipmentOwner(
  token: string,
  id: string,
  payload: {
    ownerName: string;
    ownerDocument: string;
    ownerType: 'aprendiz' | 'instructor' | 'funcionario' | 'visitante';
    reason: string;
  },
): Promise<EquipmentRow> {
  return request<EquipmentRow>(`/equipment/${id}/owner`, {
    method: 'PATCH',
    headers: authHeaders(token),
    body: JSON.stringify(payload),
  });
}

export function purgeExpiredVisitors(
  token: string,
): Promise<{ deleted: number; retentionDays: number }> {
  return request('/equipment/visitors/expired', {
    method: 'DELETE',
    headers: authHeaders(token),
  });
}
