import { describe, expect, it } from 'vitest';
import {
  describeLowQuality,
  detectLowQualitySecret,
  findPlaceholderMarker,
  hasLowDiversity,
  isRepetitivePattern,
} from './secret-quality';

// Valores de prueba sin significado: no son secretos reales.
const STRONG = 'nYOWhkGx1SE0O1qx30iQPnI_Pt8E2NL3nzdslsNCHE4';

describe('findPlaceholderMarker', () => {
  it.each([
    ['cambia-este-secreto-genera-uno-propio', 'cambia-este'],
    ['SECRETO-SOLO-DESARROLLO', 'secreto-solo-desarrollo'],
    ['bienestarpro_app_dev', 'bienestarpro_app_dev'],
    ['Mi-Contraseña-2026', 'contraseña'],
  ])('reconoce el marcador en %s sin distinguir mayúsculas', (value, marker) => {
    expect(findPlaceholderMarker(value)).toBe(marker);
  });

  it('no encuentra marcadores en un secreto aleatorio', () => {
    expect(findPlaceholderMarker(STRONG)).toBeUndefined();
  });

  it('rechaza las contraseñas de demostración que estuvieron versionadas', () => {
    // Se arman por partes para que el repositorio no las contenga como literal.
    const legacy = [
      ['Demo', '1234', '*'],
      ['Instructor', '123', '*'],
      ['Aprendiz', '123', '*'],
    ].map((parts) => parts.join(''));
    for (const password of legacy) {
      expect(findPlaceholderMarker(password)).toBeDefined();
      expect(detectLowQualitySecret(`${password}-con-relleno-Z9q`)).toBe('placeholder');
    }
  });
});

describe('isRepetitivePattern', () => {
  it.each(['a'.repeat(48), 'abab'.repeat(8), '0123456789abcdef'.repeat(4)])(
    'detecta un bloque que se repite (%s)',
    (value) => {
      expect(isRepetitivePattern(value)).toBe(true);
    },
  );

  it('no marca un valor sin bloque repetido', () => {
    expect(isRepetitivePattern(STRONG)).toBe(false);
    expect(isRepetitivePattern('abcabcabd')).toBe(false);
  });
});

describe('hasLowDiversity', () => {
  it('exige al menos 8 caracteres distintos', () => {
    expect(hasLowDiversity('abcdefg'.repeat(5))).toBe(true);
    expect(hasLowDiversity('abcdefgh'.repeat(5))).toBe(false);
  });
});

describe('detectLowQualitySecret', () => {
  it('prioriza marcador, luego patrón repetitivo y luego baja diversidad', () => {
    expect(detectLowQualitySecret('changeme-changeme-changeme')).toBe('placeholder');
    expect(detectLowQualitySecret('xYz9'.repeat(8))).toBe('repetitive');
    expect(detectLowQualitySecret('abcabcabcabcabcabcabcabcabcabcabcabd')).toBe('low-diversity');
  });

  it('acepta un secreto aleatorio', () => {
    expect(detectLowQualitySecret(STRONG)).toBeUndefined();
  });

  it('describe cada razón en español', () => {
    expect(describeLowQuality('placeholder')).toMatch(/valor de ejemplo/);
    expect(describeLowQuality('repetitive')).toMatch(/patrón repetitivo/);
    expect(describeLowQuality('low-diversity')).toMatch(/pocos caracteres distintos/);
  });
});
