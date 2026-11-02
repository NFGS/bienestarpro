import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createOtpSecret,
  generateOtpCode,
  otpTimeStep,
  verifyOtpCode,
  verifyOtpCodeOnce,
} from './otp';

// Un instante fijo (mitad de un paso de 30 s) para que las pruebas sean deterministas.
const NOW_SECONDS = 1_800_000_015;
const STEP = otpTimeStep(NOW_SECONDS * 1000);

describe('verifyOtpCodeOnce (SEG-04)', () => {
  const secret = createOtpSecret();

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NOW_SECONDS * 1000);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('el paso de tiempo corresponde a floor(segundos / 30)', () => {
    expect(STEP).toBe(Math.floor(NOW_SECONDS / 30));
    expect(otpTimeStep(0)).toBe(0);
    expect(otpTimeStep(29_999)).toBe(0);
    expect(otpTimeStep(30_000)).toBe(1);
  });

  it('acepta el código actual y devuelve su paso', () => {
    expect(verifyOtpCodeOnce(generateOtpCode(secret), secret, null)).toEqual({ valid: true, timeStep: STEP });
  });

  it('acepta los pasos vecinos dentro de la tolerancia (±30 s)', () => {
    expect(verifyOtpCodeOnce(generateOtpCode(secret, NOW_SECONDS - 30), secret, null)).toEqual({
      valid: true,
      timeStep: STEP - 1,
    });
    expect(verifyOtpCodeOnce(generateOtpCode(secret, NOW_SECONDS + 30), secret, null)).toEqual({
      valid: true,
      timeStep: STEP + 1,
    });
  });

  it('rechaza un código fuera de la tolerancia', () => {
    expect(verifyOtpCodeOnce(generateOtpCode(secret, NOW_SECONDS + 120), secret, null)).toEqual({
      valid: false,
      reused: false,
    });
  });

  it('rechaza el paso ya usado y los anteriores, y lo marca como reutilizado', () => {
    const current = generateOtpCode(secret);
    expect(verifyOtpCodeOnce(current, secret, STEP)).toEqual({ valid: false, reused: true });
    expect(verifyOtpCodeOnce(current, secret, STEP + 1)).toEqual({ valid: false, reused: true });
    const previous = generateOtpCode(secret, NOW_SECONDS - 30);
    expect(verifyOtpCodeOnce(previous, secret, STEP)).toEqual({ valid: false, reused: true });
  });

  it('acepta un paso posterior al último usado', () => {
    expect(verifyOtpCodeOnce(generateOtpCode(secret, NOW_SECONDS + 30), secret, STEP)).toEqual({
      valid: true,
      timeStep: STEP + 1,
    });
    expect(verifyOtpCodeOnce(generateOtpCode(secret), secret, STEP - 1)).toEqual({ valid: true, timeStep: STEP });
  });

  it('un código incorrecto no se marca como reutilizado', () => {
    const wrong = generateOtpCode(secret, NOW_SECONDS + 600);
    expect(verifyOtpCodeOnce(wrong, secret, STEP)).toEqual({ valid: false, reused: false });
  });

  it('un último paso por delante de la ventana (reloj atrasado) se rechaza sin lanzar', () => {
    expect(verifyOtpCodeOnce(generateOtpCode(secret), secret, STEP + 50)).toEqual({ valid: false, reused: false });
  });

  it('un secreto inválido se rechaza sin lanzar', () => {
    expect(verifyOtpCodeOnce('123456', '!!!no-es-base32!!!', null)).toEqual({ valid: false, reused: false });
  });

  it('verifyOtpCode (activación) acepta el mismo código sin consumirlo', () => {
    const code = generateOtpCode(secret);
    expect(verifyOtpCode(code, secret)).toBe(true);
    expect(verifyOtpCode(code, secret)).toBe(true);
    expect(verifyOtpCode('000000', secret)).toBe(false);
  });
});
