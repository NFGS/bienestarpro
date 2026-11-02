import 'reflect-metadata';
import { ForbiddenException, InternalServerErrorException } from '@nestjs/common';
import type { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { describe, expect, it, vi } from 'vitest';
import type { CenterModulesService } from './center-modules.service';
import { ModuleEnabledGuard } from './module-enabled.guard';
import { MODULE_DISABLED_CODE, ModuleDisabledException } from './module-disabled.exception';
import { MODULE_GATE_KEY, ModuleGate } from './module-gate.decorator';
import { MODULE_CATALOG } from './module-catalog';
import type { ModuleKey } from './module-catalog';

const CENTER = '11111111-1111-4111-8111-111111111111';

@ModuleGate('surveys')
class GatedClass {
  inherits(): void {}

  @ModuleGate('meetings')
  overrides(): void {}
}

class PlainClass {
  open(): void {}

  @ModuleGate('snacks')
  gated(): void {}
}

/** Servicio de prueba: lista de módulos activos y registro de consultas. */
function fakeService(active: readonly ModuleKey[], options: { fail?: boolean } = {}) {
  const isEnabled = vi.fn(async (_centerId: string, key: ModuleKey) => {
    if (options.fail) {
      throw new Error('base de datos caída');
    }
    return active.includes(key);
  });
  const moduleName = vi.fn(
    (key: ModuleKey) => MODULE_CATALOG.find((definition) => definition.key === key)?.name ?? key,
  );
  return { service: { isEnabled, moduleName } as unknown as CenterModulesService, isEnabled, moduleName };
}

function contextFor(
  target: new () => object,
  method: string,
  user: { centerId: string | null } | undefined,
): ExecutionContext {
  const handler = (target.prototype as Record<string, () => void>)[method];
  return {
    getHandler: () => handler,
    getClass: () => target,
    switchToHttp: () => ({ getRequest: () => ({ user }) }),
  } as unknown as ExecutionContext;
}

function guardWith(active: readonly ModuleKey[], options: { fail?: boolean } = {}) {
  const fake = fakeService(active, options);
  return { guard: new ModuleEnabledGuard(new Reflector(), fake.service), ...fake };
}

const asUser = { centerId: CENTER };

describe('@ModuleGate', () => {
  it('guarda la clave como metadato en el método y en la clase', () => {
    expect(Reflect.getMetadata(MODULE_GATE_KEY, GatedClass)).toBe('surveys');
    expect(Reflect.getMetadata(MODULE_GATE_KEY, GatedClass.prototype.overrides)).toBe('meetings');
    expect(Reflect.getMetadata(MODULE_GATE_KEY, PlainClass)).toBeUndefined();
  });

  it('rechaza al decorar una clave que no es de un módulo (el arranque falla, no la ruta)', () => {
    expect(() => ModuleGate('encuestas' as ModuleKey)).toThrow(/@ModuleGate: «encuestas» no es una clave de módulo conocida/);
    expect(() => ModuleGate('' as ModuleKey)).toThrow(/@ModuleGate/);
    expect(() => ModuleGate('constructor' as ModuleKey)).toThrow(/@ModuleGate/);
  });
});

describe('ModuleEnabledGuard', () => {
  it('sin @ModuleGate deja pasar y ni siquiera consulta el estado', async () => {
    const { guard, isEnabled } = guardWith([]);
    await expect(guard.canActivate(contextFor(PlainClass, 'open', asUser))).resolves.toBe(true);
    expect(isEnabled).not.toHaveBeenCalled();
  });

  it('con el módulo activo para el centro de quien llama, deja pasar y consulta con ese centro', async () => {
    const { guard, isEnabled } = guardWith(['snacks']);
    await expect(guard.canActivate(contextFor(PlainClass, 'gated', asUser))).resolves.toBe(true);
    expect(isEnabled).toHaveBeenCalledExactlyOnceWith(CENTER, 'snacks');
  });

  it('con el módulo inactivo responde 403 con el cuerpo exacto de MODULE_DISABLED', async () => {
    const { guard } = guardWith([]);
    const error = await guard.canActivate(contextFor(PlainClass, 'gated', asUser)).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(ForbiddenException);
    expect(error).toBeInstanceOf(ModuleDisabledException);
    const exception = error as ForbiddenException;
    expect(exception.getStatus()).toBe(403);
    expect(exception.getResponse()).toStrictEqual({
      statusCode: 403,
      code: 'MODULE_DISABLED',
      module: 'snacks',
      message: 'El módulo «Servicio de alimentación (refrigerios)» no está activo para tu centro.',
    });
    expect(MODULE_DISABLED_CODE).toBe('MODULE_DISABLED');
  });

  it('el nombre del módulo en el mensaje sale del servicio (catálogo en uso)', async () => {
    const { guard, moduleName } = guardWith([]);
    await expect(guard.canActivate(contextFor(GatedClass, 'inherits', asUser))).rejects.toMatchObject({
      response: { module: 'surveys', message: 'El módulo «Encuestas» no está activo para tu centro.' },
    });
    expect(moduleName).toHaveBeenCalledWith('surveys');
  });

  describe('metadato a nivel de clase y de método', () => {
    it('un método sin @ModuleGate hereda el de la clase', async () => {
      const off = guardWith(['meetings']);
      await expect(off.guard.canActivate(contextFor(GatedClass, 'inherits', asUser))).rejects.toMatchObject({
        response: { code: 'MODULE_DISABLED', module: 'surveys' },
      });
      const on = guardWith(['surveys']);
      await expect(on.guard.canActivate(contextFor(GatedClass, 'inherits', asUser))).resolves.toBe(true);
    });

    it('el @ModuleGate del método manda sobre el de la clase (en los dos sentidos)', async () => {
      // La clase pide «surveys»; el método, «meetings».
      const onlyClassModule = guardWith(['surveys']);
      await expect(onlyClassModule.guard.canActivate(contextFor(GatedClass, 'overrides', asUser))).rejects.toMatchObject({
        response: { module: 'meetings' },
      });
      expect(onlyClassModule.isEnabled).toHaveBeenCalledExactlyOnceWith(CENTER, 'meetings');

      const onlyMethodModule = guardWith(['meetings']);
      await expect(onlyMethodModule.guard.canActivate(contextFor(GatedClass, 'overrides', asUser))).resolves.toBe(true);
    });

    it('el @ModuleGate de un método no alcanza a los demás métodos de una clase sin compuerta', async () => {
      const { guard } = guardWith([]);
      await expect(guard.canActivate(contextFor(PlainClass, 'open', asUser))).resolves.toBe(true);
      await expect(guard.canActivate(contextFor(PlainClass, 'gated', asUser))).rejects.toBeInstanceOf(ForbiddenException);
    });
  });

  describe('casos límite (falla cerrado)', () => {
    it('una cuenta sin centro no se decide aquí: pasa y no consulta (lo rechazará el servicio del módulo)', async () => {
      const { guard, isEnabled } = guardWith([]);
      await expect(guard.canActivate(contextFor(PlainClass, 'gated', { centerId: null }))).resolves.toBe(true);
      expect(isEnabled).not.toHaveBeenCalled();
    });

    it('sin usuario (guard antes de JwtAuthGuard) NO deja pasar: error de configuración, no 403 engañoso', async () => {
      const { guard, isEnabled } = guardWith(['snacks']);
      const error = await guard.canActivate(contextFor(PlainClass, 'gated', undefined)).catch((caught: unknown) => caught);
      expect(error).toBeInstanceOf(InternalServerErrorException);
      expect((error as Error).message).toMatch(/después de JwtAuthGuard/);
      expect(isEnabled).not.toHaveBeenCalled();
    });

    it('sin usuario pero sin @ModuleGate no estorba', async () => {
      const { guard } = guardWith([]);
      await expect(guard.canActivate(contextFor(PlainClass, 'open', undefined))).resolves.toBe(true);
    });

    it('si el estado no se puede leer, el error se propaga y la petición no pasa', async () => {
      const { guard } = guardWith(['snacks'], { fail: true });
      await expect(guard.canActivate(contextFor(PlainClass, 'gated', asUser))).rejects.toThrow('base de datos caída');
    });
  });
});
