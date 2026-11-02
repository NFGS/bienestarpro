import { describe, expect, it } from 'vitest';
import { formatWaitTime } from './wait-time';

describe('formatWaitTime', () => {
  it.each([
    [1, '1 segundo'],
    [30, '30 segundos'],
    [59, '59 segundos'],
    [60, '1 minuto'],
    [61, '2 minutos'],
    [600, '10 minutos'],
    [899, '15 minutos'],
    [900, '15 minutos'],
  ])('%i s se dice «%s»', (seconds, expected) => {
    expect(formatWaitTime(seconds)).toBe(expected);
  });

  it('nunca promete menos de un segundo', () => {
    expect(formatWaitTime(0)).toBe('1 segundo');
    expect(formatWaitTime(0.2)).toBe('1 segundo');
    expect(formatWaitTime(-5)).toBe('1 segundo');
  });
});
