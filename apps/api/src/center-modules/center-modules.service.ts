import {
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import { eq, sql } from 'drizzle-orm';
import { AuditService } from '../audit/audit.service';
import type { AuthenticatedUser } from '../auth/auth.service';
import { DbService, type Database } from '../db/db.module';
import { centerModules, centers } from '../db/schema';
import { AVAILABLE_MODULE_KEYS, MODULE_CATALOG_TOKEN } from './available-modules';
import { serializeError } from '../logging/sanitize';
import {
  describeModules,
  findModule,
  resolveModuleStates,
  validateCatalog,
  validateToggle,
  withRolloutDefaults,
} from './module-catalog';
import type {
  ModuleCatalog,
  ModuleDescription,
  ModuleKey,
  ModuleStates,
  ToggleValidation,
} from './module-catalog';
import { TtlCache } from './ttl-cache';

/** Vida de la caché de estados por centro (ADR-0019, regla 6). */
export const MODULE_STATES_TTL_MS = 30_000;

/** Un módulo tal como lo ve quien consulta `GET /api/me/modules`. */
export interface MyModuleView {
  id: string;
  key: ModuleKey;
  name: string;
  core: boolean;
  enabled: boolean;
  available: boolean;
}

export interface MyModulesView {
  /** Centro de quien consulta; `null` si la cuenta no pertenece a ningún centro. */
  centerId: string | null;
  modules: MyModuleView[];
}

/** Estado completo de los módulos de un centro, con lo que necesita la pantalla de administración. */
export interface CenterModulesView {
  centerId: string;
  modules: ModuleDescription<ModuleKey>[];
}

export interface SetModuleEnabledResult extends CenterModulesView {
  /** `false` cuando el módulo ya estaba en el estado pedido (nada se escribió ni se auditó). */
  changed: boolean;
}

/**
 * Registro de módulos activables por centro (ADR-0019, CU-03 / RF-03).
 *
 * - Lectura: `getStates` / `isEnabled` con caché de 30 s por proceso, invalidada al cambiar un
 *   módulo del centro (en este mismo proceso es inmediato; en otro, hasta 30 s).
 * - Escritura: solo el superadmin, siempre sobre un centro explícito (`withTenant(centro)`; no
 *   hay suplantación ni cabecera X-Center-Id). Valida núcleo y dependencias, escribe y audita en
 *   la MISMA transacción: si la bitácora falla, el cambio se revierte.
 * - Desactivar no borra datos de los módulos; solo cambia la fila de `center_modules`.
 */
@Injectable()
export class CenterModulesService implements OnModuleInit {
  private readonly logger = new Logger(CenterModulesService.name);
  private readonly cache = new TtlCache<ModuleStates<ModuleKey>>(MODULE_STATES_TTL_MS);

  /** Solo se consulta la fecha de creación del centro si algún módulo declara `rolloutDefault`. */
  private readonly hasRollout: boolean;

  constructor(
    private readonly dbService: DbService,
    private readonly audit: AuditService,
    @Inject(AVAILABLE_MODULE_KEYS) private readonly availableKeys: ReadonlySet<string>,
    @Inject(MODULE_CATALOG_TOKEN) private readonly catalog: ModuleCatalog<ModuleKey>,
  ) {
    this.hasRollout = catalog.some((definition) => definition.rolloutDefault !== undefined);
  }

  onModuleInit(): void {
    const problems = validateCatalog(this.catalog);
    if (problems.length > 0) {
      throw new Error(`El catálogo de módulos es inconsistente: ${problems.join(' ')}`);
    }
    this.logger.log(
      `Módulos disponibles en el despliegue: ${this.catalog
        .filter((definition) => this.availableKeys.has(definition.key) || definition.core)
        .map((definition) => definition.key)
        .join(', ')}.`,
    );
  }

  /** Nombre del módulo para los mensajes (español). */
  moduleName(key: ModuleKey): string {
    return findModule(this.catalog, key)?.name ?? key;
  }

  /**
   * Estado efectivo de todos los módulos de un centro. Con caché; el objeto devuelto es
   * inmutable y se comparte entre llamadas.
   */
  async getStates(centerId: string, db?: Database): Promise<ModuleStates<ModuleKey>> {
    const cached = this.cache.get(centerId);
    if (cached !== undefined) {
      return cached;
    }
    // La marca se anota ANTES de leer: si el módulo cambia mientras se lee, no se guarda lo viejo.
    const generation = this.cache.generation(centerId);
    const states = await this.loadStates(centerId, db);
    this.cache.set(centerId, states, generation);
    return states;
  }

  /**
   * ¿Está activo el módulo para ese centro? Un módulo no disponible nunca lo está.
   *
   * `db` es opcional: una transacción que YA tiene el contexto de ese centro fijado
   * (`app.centro_id`). Con ella, un fallo de caché se lee por esa misma conexión y no se pide una
   * segunda al pool; hace falta cuando quien llama ya tiene una conexión tomada (p. ej. la
   * confirmación pública, que descubre el centro dentro de su propia transacción).
   */
  async isEnabled(centerId: string, key: ModuleKey, db?: Database): Promise<boolean> {
    const states = await this.getStates(centerId, db);
    return states[key]?.enabled === true;
  }

  /**
   * Centros de `centerIds` donde el módulo está activo, para los trabajos en segundo plano
   * (ADR-0019, regla 3: los planificadores omiten los centros con el módulo inactivo).
   *
   * Una lectura de estado por centro, en paralelo y con la caché de 30 s; nunca una por registro.
   * Si el estado de un centro no se puede leer, ese centro cuenta como inactivo (falla cerrado) y se
   * registra el fallo: como el trabajo no marca nada en un centro omitido, lo reintenta en la
   * pasada siguiente sin perder nada.
   */
  async filterEnabled(centerIds: readonly string[], key: ModuleKey): Promise<string[]> {
    const verdicts = await Promise.all(
      centerIds.map(async (centerId) => {
        try {
          return await this.isEnabled(centerId, key);
        } catch (error) {
          this.logger.error(
            `No se pudo leer el estado del módulo «${key}» del centro ${centerId}; se omite en esta pasada.`,
            serializeError(error).stack,
          );
          return false;
        }
      }),
    );
    return centerIds.filter((_centerId, index) => verdicts[index]);
  }

  /**
   * `GET /api/me/modules`: qué módulos tiene activos el centro de quien consulta.
   *
   * Sin centro: el superadmin (regional) recibe `enabled` igual a `available`, y el detalle por
   * centro vive en la pantalla «Centros». Cualquier otra cuenta sin centro (mal configurada)
   * recibe todo en `false`: falla cerrado.
   */
  async forActor(actor: AuthenticatedUser): Promise<MyModulesView> {
    if (actor.centerId) {
      const states = await this.getStates(actor.centerId);
      return { centerId: actor.centerId, modules: this.toMyModules(states) };
    }
    const regional = actor.role === 'superadmin';
    const states = resolveModuleStates(this.catalog, this.availableKeys, new Map());
    return {
      centerId: null,
      modules: this.toMyModules(states).map((module) => ({
        ...module,
        enabled: regional && module.available,
      })),
    };
  }

  /**
   * `GET /api/centers/:id/modules`. El superadmin lee cualquier centro; la coordinación solo el
   * suyo (404 en otro, para no confirmar que existe; 403 si su cuenta no tiene centro).
   */
  async listForActor(actor: AuthenticatedUser, centerId: string): Promise<CenterModulesView> {
    if (actor.role !== 'superadmin') {
      if (actor.role !== 'coordinacion') {
        throw new ForbiddenException('No tienes permisos para esta acción');
      }
      if (!actor.centerId) {
        throw new ForbiddenException('Tu usuario no tiene centro asignado');
      }
      if (actor.centerId !== centerId) {
        throw new NotFoundException('Centro no encontrado');
      }
    }
    return this.listForCenter(centerId);
  }

  /** Estado completo de un centro, leído de la base (sin caché: es una consulta de administración). */
  async listForCenter(centerId: string): Promise<CenterModulesView> {
    await this.requireCenter(centerId);
    const states = await this.loadStates(centerId);
    return { centerId, modules: describeModules(this.catalog, states) };
  }

  /**
   * `PUT /api/centers/:id/modules/:key`. Solo el superadmin.
   *
   * 404 si el módulo o el centro no existen; 409 si el cambio no procede (núcleo, módulo no
   * disponible, dependencias); 200 sin escribir ni auditar si ya estaba en ese estado.
   */
  async setEnabled(
    actor: AuthenticatedUser,
    centerId: string,
    key: string,
    enabled: boolean,
  ): Promise<SetModuleEnabledResult> {
    if (actor.role !== 'superadmin') {
      throw new ForbiddenException('No tienes permisos para esta acción');
    }
    const definition = findModule(this.catalog, key);
    if (definition === undefined) {
      throw new NotFoundException('Módulo no encontrado');
    }

    const outcome = await this.dbService.withTenant(centerId, async (db) => {
      // Un cambio a la vez por centro: bloquear la fila del centro (sin impedir las claves foráneas
      // de otras tablas) serializa las validaciones de dependencias y comprueba que existe.
      const [center] = await db
        .select({ id: centers.id, createdAt: centers.createdAt })
        .from(centers)
        .where(eq(centers.id, centerId))
        .for('no key update');
      if (center === undefined) {
        throw new NotFoundException('Centro no encontrado');
      }

      // Con filas virtuales del lanzamiento escalonado: «sin fila» en un centro existente no es el valor por defecto.
      const stored = withRolloutDefaults(this.catalog, await this.readRows(db, centerId), center.createdAt);
      const states = resolveModuleStates(this.catalog, this.availableKeys, stored);
      const wanted = stored.get(definition.key) ?? definition.defaultEnabled;
      if (states[definition.key].enabled === enabled && wanted === enabled) {
        return { changed: false, states };
      }

      const verdict = validateToggle(this.catalog, states, definition.key, enabled);
      if (!verdict.ok) {
        throw this.toException(definition.key, verdict);
      }

      await db
        .insert(centerModules)
        .values({ centerId, moduleKey: definition.key, enabled, updatedBy: actor.id })
        .onConflictDoUpdate({
          target: [centerModules.centerId, centerModules.moduleKey],
          set: { enabled, updatedBy: actor.id, updatedAt: sql`now()` },
        });
      // Misma transacción: si no se puede auditar, el cambio no queda (RF-04, SEG-09).
      await this.audit.recordIn(db, {
        action: enabled ? 'center_module.enabled' : 'center_module.disabled',
        entity: 'center',
        entityId: centerId,
        actorId: actor.id,
        actorEmail: actor.email,
        centerId,
        detail: {
          centerId,
          module: definition.key,
          userId: actor.id,
          previous: states[definition.key].enabled,
        },
      });
      const after = new Map(stored).set(definition.key, enabled);
      return { changed: true, states: resolveModuleStates(this.catalog, this.availableKeys, after) };
    });

    if (outcome.changed) {
      // Después de confirmar: una lectura que empezó antes no puede dejar el dato viejo en la caché.
      this.cache.invalidate(centerId);
    }
    return {
      centerId,
      changed: outcome.changed,
      modules: describeModules(this.catalog, outcome.states),
    };
  }

  private async loadStates(centerId: string, db?: Database): Promise<ModuleStates<ModuleKey>> {
    const read = async (handle: Database): Promise<ModuleStates<ModuleKey>> => {
      const stored = await this.readRows(handle, centerId);
      const createdAt = await this.readCreatedAt(handle, centerId);
      return resolveModuleStates(
        this.catalog,
        this.availableKeys,
        withRolloutDefaults(this.catalog, stored, createdAt),
      );
    };
    return db === undefined ? this.dbService.withTenant(centerId, read) : read(db);
  }

  /** Fecha de creación del centro, solo si algún módulo declara lanzamiento escalonado (`centers` tiene RLS por centro). */
  private async readCreatedAt(db: Database, centerId: string): Promise<Date | null> {
    if (!this.hasRollout) {
      return null;
    }
    const [center] = await db
      .select({ createdAt: centers.createdAt })
      .from(centers)
      .where(eq(centers.id, centerId))
      .limit(1);
    return center?.createdAt ?? null;
  }

  /** Filas de `center_modules` del centro (la política RLS ya las limita; el filtro explícito es doble seguro). */
  private async readRows(db: Database, centerId: string): Promise<Map<string, boolean>> {
    const rows = await db
      .select({ key: centerModules.moduleKey, enabled: centerModules.enabled })
      .from(centerModules)
      .where(eq(centerModules.centerId, centerId));
    return new Map(rows.map((row) => [row.key, row.enabled]));
  }

  /** `centers` tiene RLS por centro: la existencia se comprueba aquí. */
  private async requireCenter(centerId: string): Promise<void> {
    const [center] = await this.dbService.identityDb
      .select({ id: centers.id })
      .from(centers)
      .where(eq(centers.id, centerId))
      .limit(1);
    if (center === undefined) {
      throw new NotFoundException('Centro no encontrado');
    }
  }

  private toMyModules(states: ModuleStates<ModuleKey>): MyModuleView[] {
    return this.catalog.map((definition) => ({
      id: definition.id,
      key: definition.key,
      name: definition.name,
      core: definition.core,
      enabled: states[definition.key].enabled,
      available: states[definition.key].available,
    }));
  }

  private toException(key: ModuleKey, verdict: Extract<ToggleValidation, { ok: false }>) {
    if (verdict.code === 'MODULE_UNKNOWN') {
      return new NotFoundException('Módulo no encontrado');
    }
    return new ConflictException({
      statusCode: 409,
      code: verdict.code,
      module: key,
      message: verdict.message,
      related: verdict.related,
    });
  }
}
