import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
  vector,
} from 'drizzle-orm/pg-core';

/**
 * Esquema inicial (rebanada 1, M4 Administración).
 *
 * Nota RLS (ADR-0003): las políticas Row-Level Security y el contexto
 * `SET LOCAL app.centro_id` se añaden como migraciones SQL explícitas cuando
 * lleguen las tablas multi-tenant de M9/M1 (ADR-0016, D2). Las tablas de esta
 * rebanada son de identidad (pre-tenant) y se protegen por rol de aplicación.
 */

export const centers = pgTable(
  'centers',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    name: text('name').notNull(),
    region: text('region').notNull().default('Quindío'),
    /**
     * Código corto y único del centro (p. ej. «CCYT»), ADR-0019. Opcional: mayúsculas y
     * dígitos, de 2 a 12 caracteres (restricción `centers_code_format`, migración 0023).
     */
    code: text('code').unique(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check('centers_code_format', sql`${table.code} ~ '^[A-Z0-9]{2,12}$'`),
  ],
);

export const users = pgTable('users', {
  id: uuid('id').primaryKey().defaultRandom(),
  centerId: uuid('center_id').references(() => centers.id),
  document: text('document').notNull().unique(),
  email: text('email').notNull().unique(),
  name: text('name').notNull(),
  passwordHash: text('password_hash').notNull(),
  /** Rol global provisional; el RBAC por ámbito llega con el CRUD de usuarios (RF-02). */
  role: text('role').notNull().default('aprendiz'),
  status: text('status').notNull().default('activo'),
  failedAttempts: integer('failed_attempts').notNull().default(0),
  lockedUntil: timestamp('locked_until', { withTimezone: true }),
  /** Secreto TOTP cifrado con AES-256-GCM (TOTP_ENCRYPTION_KEY). */
  totpSecret: text('totp_secret'),
  /** Fecha de activación del segundo factor; nulo = no configurado. */
  totpEnabledAt: timestamp('totp_enabled_at', { withTimezone: true }),
  /**
   * Último paso de tiempo TOTP (RFC 6238) aceptado al iniciar sesión; nulo = ninguno.
   * Un código de ese paso o de uno anterior se rechaza: impide reutilizar un código
   * observado (SEG-04). El paso actual ronda 6e7, así que cabe en un `number` seguro.
   */
  totpLastStep: bigint('totp_last_step', { mode: 'number' }),
  /**
   * Contraseña temporal (ADR-0021, SEG-12): la cuenta que crea un administrador nace con `true` y,
   * mientras siga así, la guarda solo deja usar `/auth/me`, `/auth/change-password` y el
   * enrolamiento TOTP (`auth/password-change.decorator.ts`).
   */
  mustChangePassword: boolean('must_change_password').notNull().default(false),
  /** Último cambio de contraseña hecho por la propia persona; nulo = nunca la cambió. */
  passwordChangedAt: timestamp('password_changed_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

/**
 * Tokens de renovación (ADR-0021). Solo se guarda el SHA-256 del token (32 bytes aleatorios en
 * base64url): el valor viaja únicamente en la cookie `httpOnly`. Cada inicio de sesión abre una
 * FAMILIA; cada renovación marca el token usado (`rotated_at`) e inserta su sucesor en la misma
 * familia. Presentar un token ya rotado revoca la familia entera (reutilización, RFC 9700 §4.14).
 *
 * Sin IP ni agente de usuario (minimización, Ley 1581). RLS FORCE con la política
 * `app.auth_scope = 'sessions'` (migración 0027): solo `auth/sessions.service.ts` fija ese ajuste,
 * y `auth/refresh-tokens.architecture.spec.ts` impide importar la tabla fuera de `auth/`.
 */
/** Tokens de recuperación de contraseña: hash, un solo uso y vencimiento corto. */
export const passwordResetTokens = pgTable(
  'password_reset_tokens',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    tokenHash: text('token_hash').notNull().unique(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    usedAt: timestamp('used_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index('password_reset_user_idx').on(table.userId)],
);

export const refreshTokens = pgTable(
  'refresh_tokens',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    familyId: uuid('family_id').notNull(),
    /** SHA-256 (hexadecimal) del token; el token nunca se guarda. */
    tokenHash: text('token_hash').notNull(),
    /** El inicio de sesión verificó el segundo factor: la renovación lo conserva y nunca lo eleva. */
    totpVerified: boolean('totp_verified').notNull(),
    /** Computador compartido: ventana de inactividad corta y cookie de sesión. */
    sharedDevice: boolean('shared_device').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    /** Vencimiento deslizante: min(emisión + ventana, máximo absoluto de la familia). */
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    /** Máximo absoluto de la familia (se hereda en cada rotación). */
    absoluteExpiresAt: timestamp('absolute_expires_at', { withTimezone: true }).notNull(),
    rotatedAt: timestamp('rotated_at', { withTimezone: true }),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    /** logout | reuse_detected | password_changed | account_disabled | totp_reset */
    revokedReason: text('revoked_reason'),
  },
  (table) => [
    uniqueIndex('refresh_tokens_token_hash_unique').on(table.tokenHash),
    index('refresh_tokens_family_idx').on(table.familyId),
    index('refresh_tokens_user_idx').on(table.userId),
    check(
      'refresh_tokens_revoked_reason_valid',
      sql`${table.revokedReason} is null or ${table.revokedReason} in ('logout', 'reuse_detected', 'password_changed', 'account_disabled', 'totp_reset')`,
    ),
  ],
);

/**
 * Registro de módulos activables por centro (ADR-0019). Una fila por centro y módulo; sin fila
 * rige el valor por defecto del catálogo (`center-modules/module-catalog.ts`), así que agregar
 * un módulo nuevo no exige rellenar filas. Tabla multi-tenant con RLS FORCE (migración 0023):
 * toda consulta pasa por `DbService.withTenant` (el superadmin usa el centro objetivo, sin
 * suplantación). `config` queda reservada y sin consumidor en el MVP.
 */
export const centerModules = pgTable(
  'center_modules',
  {
    centerId: uuid('center_id')
      .notNull()
      .references(() => centers.id),
    moduleKey: text('module_key').notNull(),
    enabled: boolean('enabled').notNull(),
    config: jsonb('config').notNull().default({}),
    updatedBy: uuid('updated_by').references(() => users.id),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.centerId, table.moduleKey] })],
);

/**
 * Bitácora de auditoría (RF-04): solo inserción.
 * Registra accesos, cambios de rol y operaciones críticas.
 * `detail` nunca contiene datos sensibles (contraseñas, tokens, contactos).
 */
export const auditLog = pgTable(
  'audit_log',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    centerId: uuid('center_id'),
    actorId: uuid('actor_id'),
    actorEmail: text('actor_email'),
    action: text('action').notNull(),
    entity: text('entity'),
    entityId: uuid('entity_id'),
    detail: jsonb('detail'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index('audit_log_created_at_idx').on(table.createdAt),
    index('audit_log_action_idx').on(table.action),
    index('audit_log_actor_idx').on(table.actorId),
  ],
);

/**
 * M9 — Directorio maestro (rebanada 2). Tablas multi-tenant:
 * protegidas con Row-Level Security (ver migración SQL de políticas, ADR-0003).
 * Toda consulta pasa por `DbService.withTenant` (contexto `app.centro_id`).
 */

export const programs = pgTable('programs', {
  id: uuid('id').primaryKey().defaultRandom(),
  centerId: uuid('center_id')
    .notNull()
    .references(() => centers.id),
  name: text('name').notNull(),
  status: text('status').notNull().default('activo'),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

/** Fichas de formación (con jornada mañana/tarde/noche). */
export const groups = pgTable(
  'groups',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    centerId: uuid('center_id')
      .notNull()
      .references(() => centers.id),
    programId: uuid('program_id')
      .notNull()
      .references(() => programs.id),
    code: text('code').notNull(),
    journey: text('journey').notNull(),
    startDate: date('start_date', { mode: 'string' }),
    endDate: date('end_date', { mode: 'string' }),
    status: text('status').notNull().default('activa'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    unique('groups_center_code_unique').on(table.centerId, table.code),
    index('groups_center_journey_idx').on(table.centerId, table.journey),
  ],
);

/** Aprendices (historial conservado: el retiro cambia `status`). */
export const learners = pgTable(
  'learners',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    centerId: uuid('center_id')
      .notNull()
      .references(() => centers.id),
    groupId: uuid('group_id')
      .notNull()
      .references(() => groups.id),
    document: text('document').notNull(),
    fullName: text('full_name').notNull(),
    /**
     * Correo NORMALIZADO: minúsculas y sin espacios (`learners_email_normalized`, migración 0026).
     * Único por centro (`learners_center_email_unique`): sin vínculo explícito, con él se resuelve la
     * cuenta del aprendiz de forma inequívoca (D1b, hallazgo L4). Normalizar: `common/email.ts`.
     */
    email: text('email'),
    /**
     * Cuenta del aprendiz: vínculo explícito aprendiz↔usuario (D1b, hallazgo L4). Nulo = sin cuenta
     * o sin vínculo (rige el respaldo por correo normalizado, `common/learner-account.ts`). Un
     * usuario se vincula a lo sumo a un aprendiz (`learners_user_id_unique`).
     */
    userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
    /** Menor de edad: su consentimiento lo otorga el representante legal (ADR-0011 D4, SEG-07). */
    isMinor: boolean('is_minor').notNull().default(false),
    status: text('status').notNull().default('activo'),
    retiredAt: timestamp('retired_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    unique('learners_center_document_unique').on(
      table.centerId,
      table.document,
    ),
    uniqueIndex('learners_center_email_unique').on(table.centerId, table.email),
    uniqueIndex('learners_user_id_unique')
      .on(table.userId)
      .where(sql`${table.userId} is not null`),
    check(
      'learners_email_normalized',
      sql`${table.email} is null or (${table.email} = lower(btrim(${table.email})) and ${table.email} <> '')`,
    ),
  ],
);

/** Asignación de instructores a fichas (director o instructor). */
export const groupInstructors = pgTable(
  'group_instructors',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    centerId: uuid('center_id')
      .notNull()
      .references(() => centers.id),
    groupId: uuid('group_id')
      .notNull()
      .references(() => groups.id),
    instructorId: uuid('instructor_id')
      .notNull()
      .references(() => users.id),
    roleInGroup: text('role_in_group').notNull().default('instructor'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    unique('group_instructors_unique').on(table.groupId, table.instructorId),
  ],
);

/**
 * Consentimientos de tratamiento de datos (Ley 1581): versionados y revocables. «Vigente» =
 * no revocado y, si el aprendiz es menor de edad, otorgado por su representante legal
 * (`common/consent.ts`, D1b / SEG-07).
 */
export const consents = pgTable(
  'consents',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    centerId: uuid('center_id')
      .notNull()
      .references(() => centers.id),
    learnerId: uuid('learner_id')
      .notNull()
      .references(() => learners.id),
    /** Versión del aviso de privacidad aceptada: una de `KNOWN_POLICY_VERSIONS` (`common/consent.ts`). */
    policyVersion: text('policy_version').notNull(),
    /** Quién autoriza: `titular` o `representante_legal` (menores de edad, ADR-0011 D4). */
    subjectType: text('subject_type').notNull().default('titular'),
    /** Representante legal (obligatorio si `subject_type = 'representante_legal'`). */
    guardianName: text('guardian_name'),
    guardianDocument: text('guardian_document'),
    /** Referencia a la evidencia de la autorización (radicado, ubicación del formato); el documento NO se guarda aquí. */
    evidenceRef: text('evidence_ref'),
    grantedAt: timestamp('granted_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
  },
  (table) => [
    index('consents_learner_idx').on(table.learnerId),
    check(
      'consents_subject_type_valid',
      sql`${table.subjectType} in ('titular', 'representante_legal')`,
    ),
    check(
      'consents_guardian_required',
      sql`${table.subjectType} <> 'representante_legal' or (${table.guardianName} is not null and ${table.guardianDocument} is not null)`,
    ),
  ],
);

/**
 * M10 — Contactos de emergencia (rebanada 5). Datos sensibles: registro solo
 * con consentimiento vigente, acceso por rol mínimo y CADA LECTURA auditada
 * (RF-28/29, ADR-0011 D1).
 */
export const emergencyContacts = pgTable('emergency_contacts', {
  id: uuid('id').primaryKey().defaultRandom(),
  centerId: uuid('center_id')
    .notNull()
    .references(() => centers.id),
  learnerId: uuid('learner_id')
    .notNull()
    .references(() => learners.id),
  name: text('name').notNull(),
  relationship: text('relationship').notNull(),
  phone: text('phone').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

/**
 * M1 — Refrigerios (rebanada 3). Tablas multi-tenant con RLS
 * (ver migración 0008: políticas + función de confirmación pública).
 */

export const events = pgTable('events', {
  id: uuid('id').primaryKey().defaultRandom(),
  centerId: uuid('center_id')
    .notNull()
    .references(() => centers.id),
  date: date('date', { mode: 'string' }).notNull(),
  journey: text('journey').notNull(),
  /** borrador | activo | cerrado */
  status: text('status').notNull().default('borrador'),
  /** Reglas aplicadas al calcular los cupos (RF-13), congeladas al publicar. */
  rulesSnapshot: jsonb('rules_snapshot'),
  confirmationDeadline: timestamp('confirmation_deadline', {
    withTimezone: true,
  }),
  reminderAt: timestamp('reminder_at', { withTimezone: true }),
  reminderSentAt: timestamp('reminder_sent_at', { withTimezone: true }),
  publishedAt: timestamp('published_at', { withTimezone: true }),
  closedAt: timestamp('closed_at', { withTimezone: true }),
  closeSummary: jsonb('close_summary'),
  cafeteriaPreparedAt: timestamp('cafeteria_prepared_at', {
    withTimezone: true,
  }),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const eventGroups = pgTable(
  'event_groups',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    centerId: uuid('center_id')
      .notNull()
      .references(() => centers.id),
    eventId: uuid('event_id')
      .notNull()
      .references(() => events.id),
    groupId: uuid('group_id')
      .notNull()
      .references(() => groups.id),
    calculatedQuota: integer('calculated_quota').notNull().default(0),
    adjustedQuota: integer('adjusted_quota'),
  },
  (table) => [unique('event_groups_unique').on(table.eventId, table.groupId)],
);

export const eventParticipants = pgTable(
  'event_participants',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    centerId: uuid('center_id')
      .notNull()
      .references(() => centers.id),
    eventId: uuid('event_id')
      .notNull()
      .references(() => events.id),
    learnerId: uuid('learner_id')
      .notNull()
      .references(() => learners.id),
    /** convocado | confirmado | rechazado | entregado | no_reclamado */
    status: text('status').notNull().default('convocado'),
    qrToken: uuid('qr_token').notNull().unique(),
    confirmedAt: timestamp('confirmed_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    unique('event_participants_unique').on(table.eventId, table.learnerId),
  ],
);

export const deliveries = pgTable('deliveries', {
  id: uuid('id').primaryKey().defaultRandom(),
  centerId: uuid('center_id')
    .notNull()
    .references(() => centers.id),
  eventId: uuid('event_id')
    .notNull()
    .references(() => events.id),
  participantId: uuid('participant_id')
    .notNull()
    .references(() => eventParticipants.id),
  /** qr | manual */
  method: text('method').notNull(),
  registeredBy: uuid('registered_by')
    .notNull()
    .references(() => users.id),
  /** Idempotencia para sincronización offline (UUID generado en el cliente). */
  clientUuid: uuid('client_uuid').notNull().unique(),
  /** Motivo en entrega manual o autorización de excepción. */
  reason: text('reason'),
  deliveredAt: timestamp('delivered_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
}, (table) => [
  uniqueIndex('deliveries_participant_unique').on(table.participantId),
]);

/**
 * M6 — Noticias y campañas (rebanada 6). Publicación segmentada con
 * analítica AGREGADA por día (sin lectores individuales — privacidad por
 * diseño, ADR-0011).
 */

export const publications = pgTable('publications', {
  id: uuid('id').primaryKey().defaultRandom(),
  centerId: uuid('center_id')
    .notNull()
    .references(() => centers.id),
  /** noticia | campana */
  type: text('type').notNull(),
  title: text('title').notNull(),
  content: text('content').notNull(),
  /** borrador | programada | publicada */
  status: text('status').notNull().default('borrador'),
  scheduledAt: timestamp('scheduled_at', { withTimezone: true }),
  publishedAt: timestamp('published_at', { withTimezone: true }),
  authorId: uuid('author_id')
    .notNull()
    .references(() => users.id),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const publicationSegments = pgTable('publication_segments', {
  id: uuid('id').primaryKey().defaultRandom(),
  centerId: uuid('center_id')
    .notNull()
    .references(() => centers.id),
  publicationId: uuid('publication_id')
    .notNull()
    .references(() => publications.id),
  /** programa | ficha | jornada */
  segmentType: text('segment_type').notNull(),
  /** UUID del programa/ficha o nombre de la jornada. */
  segmentValue: text('segment_value').notNull(),
});

export const publicationMetrics = pgTable(
  'publication_metrics',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    centerId: uuid('center_id')
      .notNull()
      .references(() => centers.id),
    publicationId: uuid('publication_id')
      .notNull()
      .references(() => publications.id),
    day: date('day', { mode: 'string' }).notNull(),
    views: integer('views').notNull().default(0),
    reads: integer('reads').notNull().default(0),
    clicks: integer('clicks').notNull().default(0),
  },
  (table) => [
    unique('publication_metrics_day_unique').on(
      table.publicationId,
      table.day,
    ),
  ],
);

/**
 * M2 — Hub de notificaciones (rebanada 4). Patrón outbox (ADR-0004):
 * los eventos escriben en `outbox`; el relay publica a la cola y el worker
 * entrega por adaptadores con cascada push → WhatsApp → correo.
 */

export const notificationTemplates = pgTable(
  'notification_templates',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    centerId: uuid('center_id')
      .notNull()
      .references(() => centers.id),
    type: text('type').notNull(),
    channel: text('channel').notNull(),
    version: integer('version').notNull(),
    content: text('content').notNull(),
    /** vigente | historica */
    status: text('status').notNull().default('vigente'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    unique('notification_templates_version_unique').on(
      table.centerId,
      table.type,
      table.channel,
      table.version,
    ),
    index('notification_templates_lookup_idx').on(
      table.centerId,
      table.type,
      table.channel,
    ),
  ],
);

export const notificationPreferences = pgTable('notification_preferences', {
  id: uuid('id').primaryKey().defaultRandom(),
  centerId: uuid('center_id')
    .notNull()
    .references(() => centers.id),
  userId: uuid('user_id')
    .notNull()
    .unique()
    .references(() => users.id),
  /** Canales preferidos en orden (null = todos por defecto). */
  channels: jsonb('channels'),
  quietHoursStart: text('quiet_hours_start'),
  quietHoursEnd: text('quiet_hours_end'),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

/** Suscripciones Web Push por usuario y navegador (M2/RF-23). */
export const pushSubscriptions = pgTable(
  'push_subscriptions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    centerId: uuid('center_id')
      .notNull()
      .references(() => centers.id),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    endpoint: text('endpoint').notNull(),
    p256dh: text('p256dh').notNull(),
    auth: text('auth').notNull(),
    userAgent: text('user_agent'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    unique('push_subscriptions_endpoint_unique').on(table.endpoint),
    index('push_subscriptions_user_idx').on(table.centerId, table.userId),
  ],
);

export const outbox = pgTable(
  'outbox',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    centerId: uuid('center_id')
      .notNull()
      .references(() => centers.id),
    eventType: text('event_type').notNull(),
    payload: jsonb('payload').notNull(),
    /**
     * pendiente | reclamado | publicado. Transiciones y reglas en
     * `notifications/notification-states.ts` (D1a, hallazgo L2).
     */
    status: text('status').notNull().default('pendiente'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    publishedAt: timestamp('published_at', { withTimezone: true }),
    /** Arrendamiento del reclamo: una fila `reclamado` vencida vuelve a poder reclamarse. */
    claimedUntil: timestamp('claimed_until', { withTimezone: true }),
    /** Instancia del relay que sostiene el reclamo (solo `reclamado`). */
    claimedBy: text('claimed_by'),
  },
  (table) => [
    // El reclamo solo mira lo que aún no se publicó; las filas `publicado` no dejan de crecer.
    index('outbox_unpublished_idx')
      .on(table.createdAt)
      .where(sql`${table.status} <> 'publicado'`),
  ],
);

export const notifications = pgTable(
  'notifications',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    centerId: uuid('center_id')
      .notNull()
      .references(() => centers.id),
    outboxId: uuid('outbox_id')
      .notNull()
      .references(() => outbox.id),
    /** Se conserva por compatibilidad; el origen general es `source_type` + `source_id`. */
    eventId: uuid('event_id').references(() => events.id),
    /**
     * Origen del aviso (M2 no depende de M1): event | publication | survey | meeting. Sin clave
     * foránea a propósito: apunta a tablas de módulos distintos y opcionales.
     */
    sourceType: text('source_type'),
    sourceId: uuid('source_id'),
    type: text('type').notNull(),
    /**
     * Cuenta del destinatario: con ella el despachador aplica sus preferencias y su horario
     * silencioso. Si el productor no la indica, `enqueue` la resuelve (D1b, hallazgo L4).
     */
    recipientUserId: uuid('recipient_user_id').references(() => users.id),
    /**
     * Aprendiz destinatario, si lo es: el despachador exige su consentimiento vigente y la
     * revocación o el retiro cancelan sus avisos pendientes (D1b, SEG-07).
     */
    recipientLearnerId: uuid('recipient_learner_id').references(() => learners.id, {
      onDelete: 'set null',
    }),
    recipientName: text('recipient_name'),
    recipientEmail: text('recipient_email'),
    recipientPhone: text('recipient_phone'),
    channelAttempted: text('channel_attempted'),
    channelEffective: text('channel_effective'),
    /**
     * pendiente | enviando | sent | delivered | read | failed. Transiciones y reglas en
     * `notifications/notification-states.ts` (D1a, hallazgo L2).
     */
    status: text('status').notNull().default('pendiente'),
    /**
     * Motivo de un final sin envío (`skipped`, `cancelled`) o de una excepción registrada (aviso
     * crítico entregado en horario silencioso). Códigos de `NOTIFICATION_REASON` (D1b).
     */
    statusReason: text('status_reason'),
    templateVersion: integer('template_version'),
    /** Intentos por canal acumulados (la cascada cuenta uno por canal probado). */
    attempts: integer('attempts').notNull().default(0),
    lastError: text('last_error'),
    payload: jsonb('payload').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    /** Arrendamiento del envío (solo `enviando`): vencido, otra instancia puede reintentarlo. */
    lockedUntil: timestamp('locked_until', { withTimezone: true }),
    /** Ficha única del reclamo vigente: solo quien la tiene puede escribir el resultado. */
    lockedBy: text('locked_by'),
    /** Próximo intento (aviso diferido o reintento con retroceso). NULL = disponible ya. */
    nextAttemptAt: timestamp('next_attempt_at', { withTimezone: true }),
    /** Rondas de entrega fallidas hasta ahora (cada una recorre toda la cascada de canales). */
    retryCount: integer('retry_count').notNull().default(0),
  },
  (table) => [
    index('notifications_event_idx').on(table.eventId),
    index('notifications_status_idx').on(table.status),
    index('notifications_outbox_idx').on(table.outboxId),
    index('notifications_source_idx').on(table.sourceType, table.sourceId),
    index('notifications_recipient_learner_idx').on(table.recipientLearnerId),
    index('notifications_recipient_email_idx').on(table.recipientEmail),
  ],
);

/**
 * M7 — Encuestas (rebanada 7). Pulso institucional e investigación con
 * anonimato por diseño (RN-08): en modo anónimo la respuesta NO guarda
 * identificador de usuario; los desgloses por segmento se ocultan bajo el
 * umbral mínimo de respuestas. La estructura se congela al publicar.
 */

export const surveys = pgTable(
  'surveys',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    centerId: uuid('center_id')
      .notNull()
      .references(() => centers.id),
    title: text('title').notNull(),
    description: text('description').notNull(),
    /** true = no se almacena el identificador del respondiente (RN-08). */
    anonymous: boolean('anonymous').notNull().default(false),
    /** borrador | publicada | cerrada */
    status: text('status').notNull().default('borrador'),
    /** Umbral de respuestas para mostrar desgloses por segmento (k ≥ 5, SEG-06). */
    minResponses: integer('min_responses').notNull().default(5),
    authorId: uuid('author_id')
      .notNull()
      .references(() => users.id),
    publishedAt: timestamp('published_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check('surveys_min_responses_min', sql`${table.minResponses} >= 5`),
  ],
);

export const surveyQuestions = pgTable('survey_questions', {
  id: uuid('id').primaryKey().defaultRandom(),
  centerId: uuid('center_id')
    .notNull()
    .references(() => centers.id),
  surveyId: uuid('survey_id')
    .notNull()
    .references(() => surveys.id),
  position: integer('position').notNull(),
  text: text('text').notNull(),
  /** unica | multiple | escala */
  type: text('type').notNull(),
  required: boolean('required').notNull().default(true),
  /** Solo para preguntas de escala. */
  scaleMin: integer('scale_min'),
  scaleMax: integer('scale_max'),
});

export const surveyOptions = pgTable('survey_options', {
  id: uuid('id').primaryKey().defaultRandom(),
  centerId: uuid('center_id')
    .notNull()
    .references(() => centers.id),
  questionId: uuid('question_id')
    .notNull()
    .references(() => surveyQuestions.id),
  position: integer('position').notNull(),
  label: text('label').notNull(),
});

export const surveySegments = pgTable('survey_segments', {
  id: uuid('id').primaryKey().defaultRandom(),
  centerId: uuid('center_id')
    .notNull()
    .references(() => centers.id),
  surveyId: uuid('survey_id')
    .notNull()
    .references(() => surveys.id),
  /** programa | ficha | jornada */
  segmentType: text('segment_type').notNull(),
  segmentValue: text('segment_value').notNull(),
});

export const surveyResponses = pgTable('survey_responses', {
  id: uuid('id').primaryKey().defaultRandom(),
  centerId: uuid('center_id')
    .notNull()
    .references(() => centers.id),
  surveyId: uuid('survey_id')
    .notNull()
    .references(() => surveys.id),
  /** NULL en encuestas anónimas: jamás se almacena quién respondió (RN-08). */
  learnerId: uuid('learner_id').references(() => learners.id),
  /** Ficha del respondiente al momento de responder (segmento, no identidad). */
  groupId: uuid('group_id').references(() => groups.id),
  /**
   * Solo la fecha, sin hora (SEG-06): la marca exacta permitiría correlacionar una respuesta con
   * el momento en que una persona la envió. El desglose por fecha no forma parte de los resultados.
   */
  submittedAt: date('submitted_at').notNull().defaultNow(),
});

/**
 * Participación en una encuesta (SEG-06). Impide que un aprendiz responda dos veces —también en
 * las anónimas, donde la respuesta no guarda su identificador— y NO se vincula con la respuesta ni
 * con una hora: solo dice «esta persona participó en esta encuesta». La clave primaria compuesta
 * hace la unicidad en la base, no solo en el servicio.
 */
export const surveyParticipation = pgTable(
  'survey_participation',
  {
    centerId: uuid('center_id')
      .notNull()
      .references(() => centers.id),
    surveyId: uuid('survey_id')
      .notNull()
      .references(() => surveys.id, { onDelete: 'cascade' }),
    learnerId: uuid('learner_id')
      .notNull()
      .references(() => learners.id, { onDelete: 'cascade' }),
  },
  (table) => [
    primaryKey({ columns: [table.surveyId, table.learnerId] }),
    index('survey_participation_learner_idx').on(table.learnerId),
  ],
);

export const surveyAnswers = pgTable('survey_answers', {
  id: uuid('id').primaryKey().defaultRandom(),
  centerId: uuid('center_id')
    .notNull()
    .references(() => centers.id),
  responseId: uuid('response_id')
    .notNull()
    .references(() => surveyResponses.id),
  questionId: uuid('question_id')
    .notNull()
    .references(() => surveyQuestions.id),
  /** Opción elegida (unica/multiple); NULL en preguntas de escala. */
  optionId: uuid('option_id').references(() => surveyOptions.id),
  /** Valor de escala; NULL en unica/multiple. */
  scaleValue: integer('scale_value'),
});

/**
 * M8 — Reuniones y agenda (rebanada 8). Reunión con convocados (personas o
 * fichas), RSVP de las personas, recordatorios automáticos por el hub y acta
 * con compromisos versionada (RF-36 a RF-39).
 */

/** Compromiso de un acta de reunión (M8). */
export interface MeetingCommitment {
  id: string;
  text: string;
  done: boolean;
}

export const meetings = pgTable('meetings', {
  id: uuid('id').primaryKey().defaultRandom(),
  centerId: uuid('center_id')
    .notNull()
    .references(() => centers.id),
  title: text('title').notNull(),
  description: text('description').notNull().default(''),
  startsAt: timestamp('starts_at', { withTimezone: true }).notNull(),
  endsAt: timestamp('ends_at', { withTimezone: true }),
  /** Lugar físico o enlace virtual. */
  location: text('location').notNull(),
  /** agendada | realizada | cancelada */
  status: text('status').notNull().default('agendada'),
  organizerId: uuid('organizer_id')
    .notNull()
    .references(() => users.id),
  /** Momento configurado para el recordatorio (RF-38). */
  reminderAt: timestamp('reminder_at', { withTimezone: true }),
  reminderSentAt: timestamp('reminder_sent_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const meetingInvitees = pgTable(
  'meeting_invitees',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    centerId: uuid('center_id')
      .notNull()
      .references(() => centers.id),
    meetingId: uuid('meeting_id')
      .notNull()
      .references(() => meetings.id),
    /** usuario | ficha */
    inviteeType: text('invitee_type').notNull(),
    /** users.id o groups.id según el tipo. */
    inviteeId: uuid('invitee_id').notNull(),
    /** pendiente | confirmado | rechazado (aplica a convocados personas). */
    rsvpStatus: text('rsvp_status').notNull().default('pendiente'),
    respondedAt: timestamp('responded_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    unique('meeting_invitees_unique').on(
      table.meetingId,
      table.inviteeType,
      table.inviteeId,
    ),
  ],
);

export const meetingMinutes = pgTable(
  'meeting_minutes',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    centerId: uuid('center_id')
      .notNull()
      .references(() => centers.id),
    meetingId: uuid('meeting_id')
      .notNull()
      .references(() => meetings.id),
    topics: text('topics').notNull(),
    /** Asistentes reales (texto libre; la UI prellena con los confirmados). */
    attendees: jsonb('attendees').$type<string[]>().notNull().default([]),
    /** Compromisos: [{ id, text, done }]. */
    commitments: jsonb('commitments')
      .$type<MeetingCommitment[]>()
      .notNull()
      .default([]),
    authorId: uuid('author_id')
      .notNull()
      .references(() => users.id),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    unique('meeting_minutes_meeting_unique').on(table.meetingId),
  ],
);

export const meetingMinuteRevisions = pgTable('meeting_minute_revisions', {
  id: uuid('id').primaryKey().defaultRandom(),
  centerId: uuid('center_id')
    .notNull()
    .references(() => centers.id),
  minutesId: uuid('minutes_id')
    .notNull()
    .references(() => meetingMinutes.id),
  topics: text('topics').notNull(),
  attendees: jsonb('attendees').$type<string[]>().notNull().default([]),
  commitments: jsonb('commitments')
    .$type<MeetingCommitment[]>()
    .notNull()
    .default([]),
  editedBy: uuid('edited_by')
    .notNull()
    .references(() => users.id),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});


/**
 * M11 — IA Local (RF-43 a RF-46). Documentos y fragmentos indexados por centro.
 *
 * El texto se guarda en `ai_chunks.content`; el vector de 1024 dimensiones lo calcula el sidecar
 * con `qwen3-embedding:0.6b`. La columna `search` es un `tsvector` generado por PostgreSQL y se
 * declara solo en la migración (no en Drizzle) porque el ORM no la inserta.
 *
 * RLS FORCE por `center_id` (migración 0030). Los documentos NO son regionales en este primer
 * corte: cada centro indexa su propia base documental; la compartición regional queda para una
 * migración posterior.
 */
export const aiDocuments = pgTable(
  'ai_documents',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    centerId: uuid('center_id')
      .notNull()
      .references(() => centers.id),
    title: text('title').notNull(),
    sourceName: text('source_name'),
    /** txt | md | html | pdf | docx */
    sourceType: text('source_type').notNull().default('txt'),
    /** SHA-256 del texto normalizado: evita indexar dos veces el mismo documento en el centro. */
    checksum: text('checksum').notNull(),
    sizeBytes: integer('size_bytes').notNull().default(0),
    /** Versión explícita del documento en la base local (1 = primera indexación). */
    version: integer('version').notNull().default(1),
    createdBy: uuid('created_by').references(() => users.id),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex('ai_documents_center_checksum_unique').on(
      table.centerId,
      table.checksum,
    ),
  ],
);

export const aiChunks = pgTable(
  'ai_chunks',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    centerId: uuid('center_id')
      .notNull()
      .references(() => centers.id),
    documentId: uuid('document_id')
      .notNull()
      .references(() => aiDocuments.id, { onDelete: 'cascade' }),
    position: integer('position').notNull(),
    content: text('content').notNull(),
    tokens: integer('tokens').notNull().default(0),
    embedding: vector('embedding', { dimensions: 1024 }).notNull(),
  },
  (table) => [
    uniqueIndex('ai_chunks_document_position_unique').on(
      table.documentId,
      table.position,
    ),
    index('ai_chunks_center_idx').on(table.centerId),
  ],
);


/**
 * M3 — Control de equipos portátiles (portería). Inventario por centro y préstamos con una sola
 * salida activa por equipo (índice único parcial). RLS FORCE por centro en la migración 0032.
 */
export const equipment = pgTable(
  'equipment',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    centerId: uuid('center_id')
      .notNull()
      .references(() => centers.id),
    code: text('code').notNull(),
    name: text('name').notNull(),
    description: text('description').notNull().default(''),
    /** Serial del fabricante; único por centro cuando existe. */
    serial: text('serial'),
    ownerName: text('owner_name'),
    ownerDocument: text('owner_document'),
    /** aprendiz | instructor | funcionario | visitante */
    ownerType: text('owner_type').notNull().default('aprendiz'),
    /** disponible | prestado | mantenimiento | baja */
    status: text('status').notNull().default('disponible'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    unique('equipment_center_code_unique').on(table.centerId, table.code),
    uniqueIndex('equipment_center_serial_unique')
      .on(table.centerId, table.serial)
      .where(sql`${table.serial} is not null`),
  ],
);

export const equipmentLoans = pgTable(
  'equipment_loans',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    centerId: uuid('center_id')
      .notNull()
      .references(() => centers.id),
    equipmentId: uuid('equipment_id')
      .notNull()
      .references(() => equipment.id),
    borrowerName: text('borrower_name').notNull(),
    borrowerDocument: text('borrower_document').notNull(),
    /** aprendiz | instructor | funcionario | visitante */
    borrowerType: text('borrower_type').notNull().default('aprendiz'),
    borrowerUserId: uuid('borrower_user_id').references(() => users.id),
    borrowerLearnerId: uuid('borrower_learner_id').references(() => learners.id),
    loanedAt: timestamp('loaned_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    dueAt: timestamp('due_at', { withTimezone: true }),
    returnedAt: timestamp('returned_at', { withTimezone: true }),
    /** activo | devuelto */
    status: text('status').notNull().default('activo'),
    notes: text('notes'),
    createdBy: uuid('created_by').references(() => users.id),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index('equipment_loans_equipment_idx').on(table.equipmentId),
    index('equipment_loans_center_status_idx').on(table.centerId, table.status),
    uniqueIndex('equipment_loans_active_unique')
      .on(table.equipmentId)
      .where(sql`${table.returnedAt} is null`),
  ],
);


/** Visitantes de portería (M3, RF-52). Sin cuenta; consentimiento explícito y retención pendiente. */
export const visitors = pgTable(
  'visitors',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    centerId: uuid('center_id')
      .notNull()
      .references(() => centers.id),
    document: text('document').notNull(),
    name: text('name').notNull(),
    phone: text('phone'),
    consentAt: timestamp('consent_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [unique('visitors_center_document_unique').on(table.centerId, table.document)],
);

/**
 * Estancia de un equipo en portería (M3, RF-49/50/55). Una sola estancia abierta por equipo;
 * los UUID de cliente permiten sincronizar sin duplicados desde el kiosco offline.
 */
export const equipmentVisits = pgTable(
  'equipment_visits',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    centerId: uuid('center_id')
      .notNull()
      .references(() => centers.id),
    equipmentId: uuid('equipment_id')
      .notNull()
      .references(() => equipment.id),
    ownerName: text('owner_name').notNull(),
    ownerDocument: text('owner_document').notNull(),
    ownerType: text('owner_type').notNull().default('aprendiz'),
    enteredAt: timestamp('entered_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    exitedAt: timestamp('exited_at', { withTimezone: true }),
    entryClientUuid: uuid('entry_client_uuid').notNull().unique(),
    exitClientUuid: uuid('exit_client_uuid').unique(),
    exitReason: text('exit_reason'),
    anomaly: boolean('anomaly').notNull().default(false),
    anomalyReason: text('anomaly_reason'),
    registeredByEntry: uuid('registered_by_entry').references(() => users.id),
    registeredByExit: uuid('registered_by_exit').references(() => users.id),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index('equipment_visits_center_idx').on(table.centerId, table.enteredAt),
    uniqueIndex('equipment_visits_open_unique')
      .on(table.equipmentId)
      .where(sql`${table.exitedAt} is null`),
  ],
);
