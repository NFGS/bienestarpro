import { describe, expect, it } from 'vitest';
import { databasePoolMax } from './db.module';

describe('Tamaño del pool de conexiones (DATABASE_POOL_MAX)', () => {
  it('por defecto son 10 conexiones', () => {
    expect(databasePoolMax({})).toBe(10);
  });

  it('acepta un entero positivo', () => {
    expect(databasePoolMax({ DATABASE_POOL_MAX: '1' })).toBe(1);
    expect(databasePoolMax({ DATABASE_POOL_MAX: '25' })).toBe(25);
  });

  it.each(['0', '-3', '2.5', 'muchas', ''])('un valor inválido (%j) vuelve al valor por defecto', (value) => {
    expect(databasePoolMax({ DATABASE_POOL_MAX: value })).toBe(10);
  });
});
