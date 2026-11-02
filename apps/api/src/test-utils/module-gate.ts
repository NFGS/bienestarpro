/**
 * Utilidades de prueba para las compuertas de módulo (ADR-0019, regla de oro 6 de AGENTS.md).
 *
 * PATRÓN DE UNA PRUEBA `<módulo>.modules.integration.spec.ts` (ver `publications/` o `surveys/`)
 *   1. `createTwoCenters({ tag: 'mod-<módulo>' })`: dos centros, un usuario por rol y tokens listos.
 *      Si el módulo nace inactivo (hoy `snacks`) se parte de ese estado y se activa con `setModule`.
 *   2. Crea con la API los datos de A y de B antes de apagar nada.
 *   3. `setModule(ctx, A.id, '<clave>', false)` y comprueba, con `expectModuleDisabled`, que cada
 *      ruta del módulo responde el 403 EXACTO a la coordinación de A; que B sigue funcionando; que
 *      los datos de A siguen en la base (y que lo rechazado no creó nada); y que al reactivar
 *      vuelven por la API.
 *   4. Un rol sin permiso sobre la ruta debe recibir el 403 de siempre SIN rastro del módulo
 *      (`expectForbiddenWithoutModuleState`): el orden de los guards no filtra su estado.
 */
import type { LightMyRequestResponse } from 'fastify';
import { expect } from 'vitest';
import { MODULE_CATALOG } from '../center-modules/module-catalog';
import type { ModuleKey } from '../center-modules/module-catalog';
import type { TwoCenters } from './two-centers';

/** Nombre del módulo en la interfaz (el que aparece en el mensaje del 403). */
export function moduleNameOf(key: ModuleKey): string {
  const definition = MODULE_CATALOG.find((candidate) => candidate.key === key);
  if (definition === undefined) {
    throw new Error(`Módulo desconocido en el catálogo: ${key}`);
  }
  return definition.name;
}

/** Cuerpo exacto de un módulo inactivo (ADR-0019, regla 3). */
export function moduleDisabledBody(key: ModuleKey) {
  return {
    statusCode: 403,
    code: 'MODULE_DISABLED',
    module: key,
    message: `El módulo «${moduleNameOf(key)}» no está activo para tu centro.`,
  };
}

/** 403 con el cuerpo EXACTO de `MODULE_DISABLED` para ese módulo, en JSON. */
export function expectModuleDisabled(label: string, res: LightMyRequestResponse, key: ModuleKey): void {
  expect(res.statusCode, `${label}: ${res.statusCode} ${res.body.slice(0, 200)}`).toBe(403);
  expect(res.json(), label).toStrictEqual(moduleDisabledBody(key));
  expect(res.headers['content-type'], label).toMatch(/application\/json/);
}

/** 403 «de siempre» (rol, segundo factor…) que no deja ver si el módulo está activo. */
export function expectForbiddenWithoutModuleState(
  label: string,
  res: LightMyRequestResponse,
  key: ModuleKey,
): void {
  expect(res.statusCode, `${label}: ${res.statusCode} ${res.body.slice(0, 200)}`).toBe(403);
  expect(res.body, `${label}: revela el estado del módulo`).not.toContain('MODULE_DISABLED');
  expect(res.body, `${label}: nombra el módulo`).not.toContain(moduleNameOf(key));
}

/** El superadmin regional activa o desactiva un módulo de un centro por la API (200 esperado). */
export async function setModule(
  ctx: TwoCenters,
  centerId: string,
  key: ModuleKey,
  enabled: boolean,
): Promise<void> {
  const res = await ctx.call(ctx.regionalSuperadmin, 'PUT', `/api/centers/${centerId}/modules/${key}`, {
    enabled,
  });
  expect(res.statusCode, `PUT ${key} enabled=${enabled}: ${res.statusCode} ${res.body}`).toBe(200);
}
