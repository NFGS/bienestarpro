import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { SeedConfigError, resolveSeedPlan } from './seed';

// Valores de prueba sin significado: no son credenciales reales.
const bootstrapEnv = {
  BOOTSTRAP_ADMIN_EMAIL: 'Admin.TI@Ejemplo.edu.co',
  BOOTSTRAP_ADMIN_DOCUMENT: '1094000111',
  BOOTSTRAP_ADMIN_NAME: 'Administrador TI',
  BOOTSTRAP_ADMIN_PASSWORD: 'Vq7#mLx2-Rt9pWz4',
  BOOTSTRAP_CENTER_NAME: 'Centro de Comercio y Turismo',
};
const demoEnv = { DEMO_PASSWORD: 'Kd4$wRn8-Zt2yBq7' };

// Contraseñas de demostración que estuvieron versionadas. Se arman por partes para
// que el repositorio no las contenga como literal (la prueba de abajo lo comprueba).
const LEGACY_PASSWORDS = [
  ['Demo', '1234', '*'],
  ['Instructor', '123', '*'],
  ['Aprendiz', '123', '*'],
].map((parts) => parts.join(''));

function problemsOf(
  argv: string[],
  env: Record<string, string | undefined>,
): readonly string[] {
  try {
    resolveSeedPlan(argv, env);
  } catch (error) {
    if (error instanceof SeedConfigError) {
      return error.problems;
    }
    throw error;
  }
  return [];
}

describe('resolveSeedPlan — modo bootstrap', () => {
  it('lee el administrador y el centro desde el entorno y normaliza el correo', () => {
    const plan = resolveSeedPlan([], bootstrapEnv);
    expect(plan).toEqual({
      mode: 'bootstrap',
      admin: {
        email: 'admin.ti@ejemplo.edu.co',
        document: '1094000111',
        name: 'Administrador TI',
        password: 'Vq7#mLx2-Rt9pWz4',
      },
      centerName: 'Centro de Comercio y Turismo',
    });
  });

  it('el nombre del administrador y el del centro son opcionales', () => {
    const plan = resolveSeedPlan([], {
      ...bootstrapEnv,
      BOOTSTRAP_ADMIN_NAME: undefined,
      BOOTSTRAP_CENTER_NAME: undefined,
    });
    expect(plan).toMatchObject({ mode: 'bootstrap', centerName: undefined });
    expect(plan.mode === 'bootstrap' && plan.admin.name).toBe('Administración BienestarPro');
  });

  it('no tiene credenciales por defecto: sin variables acumula los tres faltantes', () => {
    const problems = problemsOf([], {});
    expect(problems).toHaveLength(3);
    expect(problems.join('\n')).toContain('BOOTSTRAP_ADMIN_EMAIL: falta');
    expect(problems.join('\n')).toContain('BOOTSTRAP_ADMIN_DOCUMENT: falta');
    expect(problems.join('\n')).toContain('BOOTSTRAP_ADMIN_PASSWORD: falta');
  });

  it('el mensaje agrupa los problemas en un único error en español', () => {
    expect(() => resolveSeedPlan([], {})).toThrow(/El seed no puede ejecutarse: 3 problemas/);
  });

  it('rechaza contraseñas de menos de 12 caracteres', () => {
    const problems = problemsOf([], { ...bootstrapEnv, BOOTSTRAP_ADMIN_PASSWORD: 'Corta#123' });
    expect(problems).toHaveLength(1);
    expect(problems[0]).toMatch(/BOOTSTRAP_ADMIN_PASSWORD: mide 9 caracteres y se requieren al menos 12/);
  });

  it('acepta una contraseña de exactamente 12 caracteres', () => {
    expect(problemsOf([], { ...bootstrapEnv, BOOTSTRAP_ADMIN_PASSWORD: 'Vq7#mLx2-Rt9' })).toEqual([]);
  });

  it.each([
    ['una contraseña de demostración que estuvo versionada', `${LEGACY_PASSWORDS[1]}-Zq9x`],
    ['un patrón repetitivo con símbolos', 'Clave123*Clave123*'],
    ['un valor de ejemplo', 'Cambia-Este-Secreto-1'],
    ['un patrón repetitivo', 'abcdabcdabcdabcd'],
    ['baja diversidad', 'aabbaabbaabb12'],
  ])('rechaza %s', (_caso, password) => {
    const problems = problemsOf([], { ...bootstrapEnv, BOOTSTRAP_ADMIN_PASSWORD: password });
    expect(problems.length).toBeGreaterThanOrEqual(1);
    expect(problems[0]).toContain('BOOTSTRAP_ADMIN_PASSWORD:');
  });

  it('rechaza una contraseña igual al correo o al documento', () => {
    const sameEmail = problemsOf([], {
      ...bootstrapEnv,
      BOOTSTRAP_ADMIN_EMAIL: 'administrador.ti@ejemplo.edu.co',
      BOOTSTRAP_ADMIN_PASSWORD: 'Administrador.TI@Ejemplo.edu.co',
    });
    expect(sameEmail.join('\n')).toMatch(/igual al correo ni al documento/);
    const sameDocument = problemsOf([], {
      ...bootstrapEnv,
      BOOTSTRAP_ADMIN_DOCUMENT: '109400011122',
      BOOTSTRAP_ADMIN_PASSWORD: '109400011122',
    });
    expect(sameDocument.join('\n')).toMatch(/igual al correo ni al documento/);
  });

  it('valida el formato del correo, el documento, el nombre y el centro', () => {
    expect(problemsOf([], { ...bootstrapEnv, BOOTSTRAP_ADMIN_EMAIL: 'sin-arroba' }).join('\n')).toContain(
      'BOOTSTRAP_ADMIN_EMAIL: no es un correo válido',
    );
    expect(problemsOf([], { ...bootstrapEnv, BOOTSTRAP_ADMIN_DOCUMENT: '123' }).join('\n')).toContain(
      'BOOTSTRAP_ADMIN_DOCUMENT: debe tener entre 6 y 20',
    );
    expect(problemsOf([], { ...bootstrapEnv, BOOTSTRAP_ADMIN_NAME: 'ab' }).join('\n')).toContain(
      'BOOTSTRAP_ADMIN_NAME: debe tener entre 3 y 120',
    );
    expect(problemsOf([], { ...bootstrapEnv, BOOTSTRAP_CENTER_NAME: 'x' }).join('\n')).toContain(
      'BOOTSTRAP_CENTER_NAME: debe tener entre 3 y 120',
    );
  });

  it('el mensaje de error no incluye la contraseña', () => {
    let message = '';
    try {
      resolveSeedPlan([], { ...bootstrapEnv, BOOTSTRAP_ADMIN_EMAIL: 'x', BOOTSTRAP_ADMIN_PASSWORD: 'corta-FILTRADA' });
    } catch (error) {
      message = (error as Error).message;
    }
    expect(message).not.toBe('');
    expect(message).not.toContain('FILTRADA');
  });
});

describe('resolveSeedPlan — modo --demo', () => {
  it('toma la contraseña de DEMO_PASSWORD: el código no trae ninguna', () => {
    expect(resolveSeedPlan(['--demo'], demoEnv)).toEqual({
      mode: 'demo',
      password: demoEnv.DEMO_PASSWORD,
    });
    expect(resolveSeedPlan(['--demo'], { ...demoEnv, NODE_ENV: 'development' })).toMatchObject({
      mode: 'demo',
    });
  });

  it('sin DEMO_PASSWORD se niega y explica por qué', () => {
    const problems = problemsOf(['--demo'], {});
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain('DEMO_PASSWORD: falta');
    expect(problems[0]).toContain('no trae una contraseña en el código');
  });

  it.each([
    ['corta', 'Corta#123', /DEMO_PASSWORD: mide 9 caracteres/],
    ['de ejemplo', 'Cambia-Este-Secreto-1', /DEMO_PASSWORD: parece un valor de ejemplo/],
    ['antigua versionada', `${LEGACY_PASSWORDS[0]}-Zq9x4`, /DEMO_PASSWORD: parece un valor de ejemplo/],
    ['igual al correo demo', 'coordinacion.demo@bienestarpro.local', /no puede ser igual al correo/],
  ])('rechaza una DEMO_PASSWORD %s', (_caso, password, expected) => {
    const problems = problemsOf(['--demo'], { DEMO_PASSWORD: password });
    expect(problems).toHaveLength(1);
    expect(problems[0]).toMatch(expected);
  });

  it('el mensaje de error no incluye la contraseña', () => {
    const message = problemsOf(['--demo'], { DEMO_PASSWORD: 'corta-FILT' }).join('\n');
    expect(message).toContain('DEMO_PASSWORD: mide 10 caracteres');
    expect(message).not.toContain('FILT');
  });

  it('ignora el separador -- que reenvían pnpm y npm', () => {
    expect(resolveSeedPlan(['--', '--demo'], demoEnv).mode).toBe('demo');
    expect(resolveSeedPlan(['--demo', '--'], demoEnv).mode).toBe('demo');
    expect(resolveSeedPlan(['--'], bootstrapEnv).mode).toBe('bootstrap');
  });

  it('se rechaza siempre con NODE_ENV=production, incluso con ALLOW_PRODUCTION_SEED=true', () => {
    expect(() => resolveSeedPlan(['--demo'], { ...demoEnv, NODE_ENV: 'production' })).toThrow(
      /--demo no se permite con NODE_ENV=production/,
    );
    expect(() =>
      resolveSeedPlan(['--demo'], { ...demoEnv, NODE_ENV: 'production', ALLOW_PRODUCTION_SEED: 'true' }),
    ).toThrow(/--demo no se permite con NODE_ENV=production/);
  });

  it('reconoce NODE_ENV=Production sin distinguir mayúsculas', () => {
    expect(() => resolveSeedPlan(['--demo'], { ...demoEnv, NODE_ENV: ' Production ' })).toThrow(
      SeedConfigError,
    );
  });
});

describe('seed.ts — sin credenciales en el código (SEG-01)', () => {
  const source = readFileSync(join(__dirname, 'seed.ts'), 'utf8');

  it.each(LEGACY_PASSWORDS)('no contiene la contraseña de demostración antigua %#', (password) => {
    expect(source).not.toContain(password);
  });

  it('no define una contraseña literal para la cuenta demo', () => {
    expect(source).not.toMatch(/DEMO_PASSWORD\s*=\s*['"`]/);
  });
});

describe('resolveSeedPlan — producción y argumentos', () => {
  it('se niega a ejecutarse con NODE_ENV=production sin ALLOW_PRODUCTION_SEED=true', () => {
    expect(() => resolveSeedPlan([], { ...bootstrapEnv, NODE_ENV: 'production' })).toThrow(
      /se niega a ejecutarse con NODE_ENV=production/,
    );
    for (const value of ['false', '1', 'yes', '']) {
      expect(() =>
        resolveSeedPlan([], { ...bootstrapEnv, NODE_ENV: 'production', ALLOW_PRODUCTION_SEED: value }),
      ).toThrow(/se niega a ejecutarse/);
    }
  });

  it('la negativa de producción se decide antes de leer las variables BOOTSTRAP_*', () => {
    expect(problemsOf([], { NODE_ENV: 'production' })).toHaveLength(1);
  });

  it('con ALLOW_PRODUCTION_SEED=true en producción sigue exigiendo las variables BOOTSTRAP_*', () => {
    const plan = resolveSeedPlan([], {
      ...bootstrapEnv,
      NODE_ENV: 'production',
      ALLOW_PRODUCTION_SEED: 'true',
    });
    expect(plan.mode).toBe('bootstrap');
    expect(problemsOf([], { NODE_ENV: 'production', ALLOW_PRODUCTION_SEED: 'true' })).toHaveLength(3);
  });

  it('rechaza argumentos desconocidos', () => {
    expect(() => resolveSeedPlan(['--reset'], bootstrapEnv)).toThrow(/Argumento no reconocido: --reset/);
    expect(() => resolveSeedPlan(['--demo', '--force'], {})).toThrow(/--force/);
  });
});
