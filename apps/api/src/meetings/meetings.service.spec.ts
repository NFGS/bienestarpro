import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AuditService } from '../audit/audit.service';
import type { CenterModulesService } from '../center-modules/center-modules.service';
import type { DbService } from '../db/db.module';
import type { NotificationsService } from '../notifications/notifications.service';
import { MeetingsService, URGENT_CANCELLATION_WINDOW_MS, isUrgentCancellation } from './meetings.service';

/**
 * Compuerta de módulo del planificador de recordatorios (ADR-0019, regla 3), sin base de datos: lo
 * que se fija aquí es QUÉ se consulta y A QUIÉN se reclama. El comportamiento con datos reales
 * (marcas, avisos, reactivar sin perder nada) está en `meetings.modules.integration.spec.ts`.
 */
function serviceWith(options: {
  centerIds: string[];
  inactive?: string[];
  claims?: Record<string, string[]>;
  /** Centros cuyo reclamo falla (p. ej. la base de datos se cae justo en ese momento). */
  failClaimFor?: string[];
}) {
  const inactive = new Set(options.inactive ?? []);
  const claimed: string[] = [];
  const filterEnabled = vi.fn(async (ids: readonly string[], _key: string) => ids.filter((id) => !inactive.has(id)));
  // Reclamos y procesamiento comparten el contexto de centro: la reunión «no existe» y no se avisa a nadie.
  const tenantDb = (centerId: string) => ({
    execute: vi.fn(async () => {
      if (options.failClaimFor?.includes(centerId)) {
        throw new Error('conexión perdida');
      }
      claimed.push(centerId);
      return (options.claims?.[centerId] ?? []).map((id) => ({ id }));
    }),
    select: () => ({ from: () => ({ where: () => ({ limit: async () => [] }) }) }),
  });
  const withTenant = vi.fn(async (centerId: string, fn: (db: unknown) => Promise<unknown>) => fn(tenantDb(centerId)));
  const dbService = {
    db: { select: () => ({ from: async () => options.centerIds.map((id) => ({ id })) }) },
    identityDb: { select: () => ({ from: async () => options.centerIds.map((id) => ({ id })) }) },
    withTenant,
  } as unknown as DbService;
  // Solo `filterEnabled` existe: si el código consultara el módulo por recordatorio (`isEnabled`), fallaría.
  const modules = { filterEnabled } as unknown as CenterModulesService;
  const service = new MeetingsService(dbService, {} as AuditService, {} as NotificationsService, modules);
  return { service, filterEnabled, withTenant, claimed };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('MeetingsService.runReminders: compuerta de módulo', () => {
  it('consulta el módulo UNA vez para todos los centros y reclama solo en los activos', async () => {
    const { service, filterEnabled, claimed } = serviceWith({ centerIds: ['c1', 'c2', 'c3'], inactive: ['c2'] });
    await service.runReminders();
    expect(filterEnabled).toHaveBeenCalledExactlyOnceWith(['c1', 'c2', 'c3'], 'meetings');
    expect(claimed).toEqual(['c1', 'c3']);
  });

  it('un centro con el módulo apagado no abre transacción alguna: no se reclama, no se marca, no se cuenta', async () => {
    const { service, withTenant, claimed } = serviceWith({
      centerIds: ['c1', 'c2'],
      inactive: ['c1', 'c2'],
      claims: { c1: ['m1', 'm2'], c2: ['m3'] },
    });
    expect(await service.runReminders()).toBe(0);
    expect(withTenant).not.toHaveBeenCalled();
    expect(claimed).toEqual([]);
  });

  it('cuenta solo lo reclamado en los centros activos', async () => {
    const { service } = serviceWith({
      centerIds: ['c1', 'c2', 'c3'],
      inactive: ['c2'],
      claims: { c1: ['m1', 'm2'], c2: ['m3', 'm4', 'm5'], c3: ['m6'] },
    });
    // c2 (apagado) tiene tres vencidos y no entra en la cuenta: 2 de c1 + 1 de c3.
    expect(await service.runReminders()).toBe(3);
  });

  it('sin centros no consulta nada más y devuelve 0', async () => {
    const { service, filterEnabled, withTenant } = serviceWith({ centerIds: [] });
    expect(await service.runReminders()).toBe(0);
    expect(filterEnabled).toHaveBeenCalledExactlyOnceWith([], 'meetings');
    expect(withTenant).not.toHaveBeenCalled();
  });

  it('con centerIds limita la pasada a esos centros: los demás ni se consultan ni se reclaman', async () => {
    const { service, filterEnabled, claimed } = serviceWith({ centerIds: ['c1', 'c2', 'c3'] });
    await service.runReminders({ centerIds: ['c3', 'c1', 'no-existe'] });
    expect(filterEnabled).toHaveBeenCalledExactlyOnceWith(['c1', 'c3'], 'meetings');
    expect(claimed).toEqual(['c1', 'c3']);
  });

  it('con centerIds vacío no hace nada (no se interpreta como «todos»)', async () => {
    const { service, filterEnabled, withTenant } = serviceWith({ centerIds: ['c1'] });
    expect(await service.runReminders({ centerIds: [] })).toBe(0);
    expect(filterEnabled).toHaveBeenCalledExactlyOnceWith([], 'meetings');
    expect(withTenant).not.toHaveBeenCalled();
  });

  it('si el reclamo de un centro falla, los demás siguen, el fallo se registra y nada se marca en ese centro', async () => {
    const error = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    const { service, claimed } = serviceWith({
      centerIds: ['c1', 'c2', 'c3'],
      failClaimFor: ['c2'],
      claims: { c1: ['m1'], c2: ['m2', 'm3'], c3: ['m4'] },
    });
    expect(await service.runReminders()).toBe(2);
    expect(claimed).toEqual(['c1', 'c3']);
    expect(error).toHaveBeenCalledTimes(1);
    expect(error.mock.calls[0][0]).toBe('No se pudieron reclamar los recordatorios del centro c2.');
  });

  it('el reclamo de cada centro se hace con el contexto de ese centro (RLS), no con uno global', async () => {
    const { service, withTenant } = serviceWith({ centerIds: ['c1', 'c2'], claims: { c1: [], c2: [] } });
    await service.runReminders();
    expect(withTenant.mock.calls.map(([centerId]) => centerId)).toEqual(['c1', 'c2']);
  });
});

describe('isUrgentCancellation: qué cancelación es un aviso crítico (RN-05, D1b)', () => {
  const now = new Date();
  const at = (offsetMs: number) => new Date(now.getTime() + offsetMs);
  const HOUR = 3_600_000;

  it('crítica si la reunión empieza dentro de las próximas 24 horas o ya empezó', () => {
    expect(isUrgentCancellation(at(2 * HOUR), now)).toBe(true);
    expect(isUrgentCancellation(at(URGENT_CANCELLATION_WINDOW_MS), now)).toBe(true);
    expect(isUrgentCancellation(at(-HOUR), now)).toBe(true);
  });

  it('no crítica si falta más de un día', () => {
    expect(isUrgentCancellation(at(URGENT_CANCELLATION_WINDOW_MS + 1), now)).toBe(false);
    expect(isUrgentCancellation(at(3 * 24 * HOUR), now)).toBe(false);
  });
});
