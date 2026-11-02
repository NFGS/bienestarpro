import 'reflect-metadata';
import { Controller, Get, Module, UseGuards } from '@nestjs/common';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { JwtConfigModule } from '../auth/jwt-config.module';
import { RequireTotpGuard } from '../auth/require-totp.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { createTwoCenters, type TwoCenters } from '../test-utils/two-centers';
import { CenterModulesModule } from './center-modules.module';
import { ModuleEnabledGuard } from './module-enabled.guard';
import { ModuleGate } from './module-gate.decorator';

vi.setConfig({ testTimeout: 30_000, hookTimeout: 60_000 });

/**
 * Controlador de prueba mínimo con el orden de guards que deben usar los módulos reales
 * (ADR-0019): JwtAuthGuard → RolesGuard → RequireTotpGuard → ModuleEnabledGuard.
 * La clase pide «surveys»; `method` lo sustituye por «meetings».
 */
@Controller('gate-probe')
@UseGuards(JwtAuthGuard, RolesGuard, RequireTotpGuard, ModuleEnabledGuard)
@ModuleGate('surveys')
class GateProbeController {
  @Get('class')
  @Roles('superadmin', 'coordinacion')
  byClass() {
    return { ok: 'class' };
  }

  @Get('method')
  @Roles('superadmin', 'coordinacion')
  @ModuleGate('meetings')
  byMethod() {
    return { ok: 'method' };
  }

  /** Sin @Roles: cualquier rol autenticado llega hasta la compuerta. */
  @Get('anyone')
  anyone() {
    return { ok: 'anyone' };
  }
}

/** Orden equivocado a propósito: el guard de módulos antes de la autenticación. */
@Controller('gate-misordered')
@UseGuards(ModuleEnabledGuard, JwtAuthGuard)
@ModuleGate('surveys')
class MisorderedProbeController {
  @Get()
  get() {
    return { ok: 'misordered' };
  }
}

@Module({
  imports: [JwtConfigModule, CenterModulesModule],
  controllers: [GateProbeController, MisorderedProbeController],
})
class GateProbeModule {}

/** Cuerpo exacto de un módulo inactivo (ADR-0019, regla 3). */
const disabledBody = (module: string, name: string) => ({
  statusCode: 403,
  code: 'MODULE_DISABLED',
  module,
  message: `El módulo «${name}» no está activo para tu centro.`,
});

describe('@ModuleGate + ModuleEnabledGuard con los guards reales (HTTP)', () => {
  let ctx: TwoCenters;
  const toggle = (centerId: string, key: string, enabled: boolean) =>
    ctx.call(ctx.regionalSuperadmin, 'PUT', `/api/centers/${centerId}/modules/${key}`, { enabled });

  beforeAll(async () => {
    ctx = await createTwoCenters({ tag: 'cm-gate', imports: [GateProbeModule] });
  });

  afterAll(async () => {
    await ctx?.cleanup();
  });

  it('con el módulo activo (valor por defecto) la ruta funciona', async () => {
    const res = await ctx.call(ctx.A.users.coordinacion, 'GET', '/api/gate-probe/class');
    expect(res.statusCode, res.body).toBe(200);
    expect(res.json()).toEqual({ ok: 'class' });
  });

  it('con el módulo inactivo responde 403 con el cuerpo EXACTO, solo para el centro afectado', async () => {
    expect((await toggle(ctx.A.id, 'surveys', false)).statusCode).toBe(200);

    const res = await ctx.call(ctx.A.users.coordinacion, 'GET', '/api/gate-probe/class');
    expect(res.statusCode).toBe(403);
    expect(res.json()).toStrictEqual(disabledBody('surveys', 'Encuestas'));
    expect(Object.keys(res.json()).sort()).toEqual(['code', 'message', 'module', 'statusCode']);
    expect(res.headers['content-type']).toMatch(/application\/json/);

    // El centro B conserva su módulo activo: el estado es por centro.
    const other = await ctx.call(ctx.B.users.coordinacion, 'GET', '/api/gate-probe/class');
    expect(other.statusCode, other.body).toBe(200);
  });

  it('a nivel de clase alcanza a todas las rutas del controlador, también las sin @Roles', async () => {
    for (const role of ['superadmin', 'coordinacion', 'aprendiz', 'instructor'] as const) {
      const res = await ctx.call(ctx.A.users[role], 'GET', '/api/gate-probe/anyone');
      expect(res.statusCode, `${role}: ${res.body}`).toBe(403);
      expect(res.json(), role).toStrictEqual(disabledBody('surveys', 'Encuestas'));
    }
  });

  it('a nivel de método, el @ModuleGate de la ruta manda sobre el de la clase', async () => {
    // «surveys» sigue inactivo en A, pero esta ruta pide «meetings», que está activo.
    const open = await ctx.call(ctx.A.users.coordinacion, 'GET', '/api/gate-probe/method');
    expect(open.statusCode, open.body).toBe(200);
    expect(open.json()).toEqual({ ok: 'method' });

    expect((await toggle(ctx.A.id, 'meetings', false)).statusCode).toBe(200);
    const closed = await ctx.call(ctx.A.users.coordinacion, 'GET', '/api/gate-probe/method');
    expect(closed.statusCode).toBe(403);
    expect(closed.json()).toStrictEqual(disabledBody('meetings', 'Reuniones y agenda'));
  });

  describe('orden de los guards: quien no está autorizado nunca averigua el estado del módulo', () => {
    it('sin sesión (o con un token falso): 401, aunque el módulo esté inactivo', async () => {
      for (const actor of [null, 'esto.no.es.un.token']) {
        const res = await ctx.call(actor, 'GET', '/api/gate-probe/class');
        expect(res.statusCode).toBe(401);
        expect(res.body).not.toContain('MODULE_DISABLED');
      }
    });

    it('un rol sin permiso recibe el 403 de roles, no el de módulo', async () => {
      for (const role of ['aprendiz', 'instructor', 'auxiliar', 'vocero', 'cafeteria', 'porteria'] as const) {
        const res = await ctx.call(ctx.A.users[role], 'GET', '/api/gate-probe/class');
        expect(res.statusCode, role).toBe(403);
        expect(res.json().message, role).toBe('No tienes permisos para esta acción');
        expect(res.body, role).not.toContain('MODULE_DISABLED');
        expect(res.body, role).not.toContain('Encuestas');
      }
    });

    it('un rol con TOTP obligatorio sin segundo factor recibe el 403 del TOTP, no el de módulo', async () => {
      const withoutTotp = await ctx.signToken(ctx.A.users.coordinacion, { totp: false });
      const res = await ctx.call(withoutTotp, 'GET', '/api/gate-probe/class');
      expect(res.statusCode).toBe(403);
      expect(res.json().message).toMatch(/segundo factor/);
      expect(res.body).not.toContain('MODULE_DISABLED');
    });

    it('el rol permitido con el segundo factor verificado sí llega a la compuerta', async () => {
      const verified = await ctx.signToken(ctx.A.users.coordinacion, { totp: true });
      const res = await ctx.call(verified, 'GET', '/api/gate-probe/class');
      expect(res.statusCode).toBe(403);
      expect(res.json().code).toBe('MODULE_DISABLED');
    });
  });

  it('una cuenta sin centro no se decide en el guard: la petición llega al servicio del módulo', async () => {
    const res = await ctx.call(ctx.regionalSuperadmin, 'GET', '/api/gate-probe/class');
    expect(res.statusCode, res.body).toBe(200);
  });

  it('reactivar el módulo restablece el acceso de inmediato (misma instancia de la API)', async () => {
    expect((await toggle(ctx.A.id, 'surveys', true)).statusCode).toBe(200);
    expect((await toggle(ctx.A.id, 'meetings', true)).statusCode).toBe(200);
    for (const route of ['class', 'method', 'anyone']) {
      const res = await ctx.call(ctx.A.users.coordinacion, 'GET', `/api/gate-probe/${route}`);
      expect(res.statusCode, `${route}: ${res.body}`).toBe(200);
    }
  });

  it('con el guard mal ordenado (antes de JwtAuthGuard) NO deja pasar nunca: falla cerrado con un error', async () => {
    for (const actor of [null, ctx.A.users.coordinacion] as const) {
      const res = await ctx.call(actor, 'GET', '/api/gate-misordered');
      expect(res.statusCode).toBe(500);
      expect(res.json().message).toMatch(/después de JwtAuthGuard/);
      expect(res.body).not.toContain('misordered');
    }
  });
});
