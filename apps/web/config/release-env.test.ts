import { describe, expect, it } from 'vitest';
import { RELEASE_MODE, assertReleaseEnv, isValidApiUrl } from './release-env.ts';

describe('assertReleaseEnv', () => {
  it('el modo de despliegue es «release»', () => {
    expect(RELEASE_MODE).toBe('release');
  });

  it('no exige nada en los modos production, development ni test', () => {
    for (const mode of ['production', 'development', 'test']) {
      expect(() => assertReleaseEnv(mode, {})).not.toThrow();
    }
  });

  it('falla en modo release si VITE_API_URL falta o está en blanco', () => {
    expect(() => assertReleaseEnv('release', {})).toThrow(/falta VITE_API_URL/);
    expect(() => assertReleaseEnv('release', { VITE_API_URL: '' })).toThrow(/falta VITE_API_URL/);
    expect(() => assertReleaseEnv('release', { VITE_API_URL: '   ' })).toThrow(/falta VITE_API_URL/);
  });

  it('el mensaje de falta indica cómo resolverlo y qué comando no la exige', () => {
    expect(() => assertReleaseEnv('release', {})).toThrow(/VITE_API_URL=\/api/);
    expect(() => assertReleaseEnv('release', {})).toThrow(/pnpm build/);
  });

  it.each(['/api', 'https://bienestarpro.ejemplo.edu.co/api', 'http://10.0.0.5:3001/api'])(
    'acepta VITE_API_URL=%s en modo release',
    (value) => {
      expect(() => assertReleaseEnv('release', { VITE_API_URL: value })).not.toThrow();
    },
  );

  it.each(['api', 'localhost:3001/api', '//host/api', 'ftp://host/api', '/con espacio', 'no es url'])(
    'rechaza una VITE_API_URL mal formada (%s) en modo release',
    (value) => {
      expect(() => assertReleaseEnv('release', { VITE_API_URL: value })).toThrow(/no es válida/);
    },
  );

  it('ignora el valor mal formado fuera del modo release', () => {
    expect(() => assertReleaseEnv('production', { VITE_API_URL: 'api' })).not.toThrow();
  });
});

describe('isValidApiUrl', () => {
  it('distingue rutas del mismo origen de URLs sin esquema', () => {
    expect(isValidApiUrl('/api')).toBe(true);
    expect(isValidApiUrl('/')).toBe(true);
    expect(isValidApiUrl('//host/api')).toBe(false);
    expect(isValidApiUrl('api')).toBe(false);
  });
});
