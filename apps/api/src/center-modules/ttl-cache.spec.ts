import { describe, expect, it } from 'vitest';
import { TtlCache } from './ttl-cache';

/** Reloj controlado por la prueba. */
function clock(start = 1_000) {
  let now = start;
  return {
    now: () => now,
    advance(ms: number) {
      now += ms;
    },
  };
}

describe('TtlCache', () => {
  it('devuelve lo guardado mientras no venza y undefined si no existe', () => {
    const time = clock();
    const cache = new TtlCache<string>(30_000, time.now);
    expect(cache.get('a')).toBeUndefined();
    cache.set('a', 'uno');
    expect(cache.get('a')).toBe('uno');
    time.advance(29_999);
    expect(cache.get('a')).toBe('uno');
  });

  it('vence exactamente al cumplirse el TTL y descarta la entrada', () => {
    const time = clock();
    const cache = new TtlCache<string>(30_000, time.now);
    cache.set('a', 'uno');
    time.advance(30_000);
    expect(cache.get('a')).toBeUndefined();
    expect(cache.size).toBe(0);
  });

  it('cada clave tiene su propio vencimiento y su propio valor', () => {
    const time = clock();
    const cache = new TtlCache<number>(1_000, time.now);
    cache.set('a', 1);
    time.advance(600);
    cache.set('b', 2);
    time.advance(500); // a lleva 1100 ms (vencida); b, 500 ms
    expect(cache.get('a')).toBeUndefined();
    expect(cache.get('b')).toBe(2);
  });

  it('volver a guardar renueva el vencimiento', () => {
    const time = clock();
    const cache = new TtlCache<string>(1_000, time.now);
    cache.set('a', 'viejo');
    time.advance(900);
    cache.set('a', 'nuevo');
    time.advance(900);
    expect(cache.get('a')).toBe('nuevo');
  });

  it('invalidate descarta solo esa clave', () => {
    const cache = new TtlCache<string>(30_000, clock().now);
    cache.set('a', 'uno');
    cache.set('b', 'dos');
    cache.invalidate('a');
    expect(cache.get('a')).toBeUndefined();
    expect(cache.get('b')).toBe('dos');
    cache.invalidate('no-existe'); // no falla
  });

  it('una lectura que empezó antes de la invalidación no guarda su resultado viejo', () => {
    const cache = new TtlCache<string>(30_000, clock().now);
    const generation = cache.generation('a'); // la lectura anota la marca y consulta la fuente...
    cache.invalidate('a'); // ...mientras otro proceso cambia el dato e invalida
    expect(cache.set('a', 'dato viejo', generation)).toBe(false);
    expect(cache.get('a')).toBeUndefined();
    // La lectura siguiente anota la marca nueva y sí guarda.
    expect(cache.set('a', 'dato nuevo', cache.generation('a'))).toBe(true);
    expect(cache.get('a')).toBe('dato nuevo');
  });

  it('sin invalidaciones entremedias, set con generación guarda', () => {
    const cache = new TtlCache<string>(30_000, clock().now);
    const generation = cache.generation('a');
    expect(cache.set('a', 'dato', generation)).toBe(true);
    expect(cache.get('a')).toBe('dato');
  });

  it('la invalidación de una clave no afecta la generación de otra', () => {
    const cache = new TtlCache<string>(30_000, clock().now);
    const generation = cache.generation('b');
    cache.invalidate('a');
    expect(cache.set('b', 'dato', generation)).toBe(true);
  });

  it('clear descarta todo e invalida las lecturas en curso', () => {
    const cache = new TtlCache<string>(30_000, clock().now);
    cache.set('a', '1');
    cache.set('b', '2');
    const generation = cache.generation('a');
    cache.clear();
    expect(cache.size).toBe(0);
    expect(cache.set('a', 'viejo', generation)).toBe(false);
  });

  it.each([0, -1, Number.NaN, Number.POSITIVE_INFINITY])('rechaza un TTL inválido (%s)', (ttl) => {
    expect(() => new TtlCache<string>(ttl)).toThrow(/TTL/);
  });

  it('por defecto usa el reloj del sistema', () => {
    const cache = new TtlCache<string>(60_000);
    cache.set('a', 'uno');
    expect(cache.get('a')).toBe('uno');
  });
});
