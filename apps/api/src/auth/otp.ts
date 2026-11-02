import { generateSecret, generateSync, generateURI, verifySync } from 'otplib';

/**
 * Fachada delgada sobre otplib v13 (API funcional).
 * Aísla al resto del código de los cambios de API de la librería y centraliza
 * la política del proyecto (emisor, ventana de tolerancia).
 */
const ISSUER = 'BienestarPro';

/** Duración de un paso TOTP (RFC 6238); el valor por defecto de otplib y de las aplicaciones autenticadoras. */
export const OTP_PERIOD_SECONDS = 30;

/** Tolerancia de ±30 s (un paso) para desfases de reloj. */
const EPOCH_TOLERANCE_SECONDS = 30;

export function createOtpSecret(): string {
  return generateSecret();
}

export function otpauthUrl(label: string, secret: string): string {
  return generateURI({
    strategy: 'totp',
    issuer: ISSUER,
    label,
    secret,
  });
}

/** Paso de tiempo TOTP que corresponde a un instante (milisegundos desde 1970). */
export function otpTimeStep(epochMs: number = Date.now()): number {
  return Math.floor(epochMs / 1000 / OTP_PERIOD_SECONDS);
}

/** Código para un secreto en el instante dado (por defecto, el actual). Uso en pruebas y utilidades. */
export function generateOtpCode(secret: string, epochSeconds?: number): string {
  return generateSync({
    secret,
    ...(epochSeconds === undefined ? {} : { epoch: epochSeconds }),
  });
}

/** Verifica un código sin protección contra reutilización (activación del segundo factor). */
export function verifyOtpCode(token: string, secret: string): boolean {
  const result = verifySync({
    token,
    secret,
    epochTolerance: EPOCH_TOLERANCE_SECONDS,
  });
  return result.valid;
}

export type OtpStepResult =
  | { valid: true; timeStep: number }
  /** `reused`: el código habría sido válido, pero su paso de tiempo ya se había usado. */
  | { valid: false; reused: boolean };

/**
 * Verifica un código rechazando los pasos de tiempo ya usados (RFC 6238 §5.2, SEG-04):
 * un código de `lastAcceptedStep` o de un paso anterior no vale, aunque siga dentro de la
 * ventana de tolerancia. Quien llama debe guardar `timeStep` con una escritura condicional
 * (ver login-attempts.ts) para que dos peticiones paralelas no acepten el mismo código.
 */
export function verifyOtpCodeOnce(
  token: string,
  secret: string,
  lastAcceptedStep: number | null,
): OtpStepResult {
  try {
    const result = verifySync({
      token,
      secret,
      epochTolerance: EPOCH_TOLERANCE_SECONDS,
      ...(lastAcceptedStep === null ? {} : { afterTimeStep: lastAcceptedStep }),
    });
    if (result.valid) {
      // El tipo de la API funcional une los resultados de TOTP y HOTP; solo el de TOTP trae `timeStep`.
      return 'timeStep' in result
        ? { valid: true, timeStep: result.timeStep }
        : { valid: false, reused: false };
    }
    // Distingue "código erróneo" de "código bueno ya usado" (señal útil en la auditoría).
    const reused = lastAcceptedStep !== null && verifyOtpCode(token, secret);
    return { valid: false, reused };
  } catch {
    // otplib lanza si `afterTimeStep` queda por delante de la ventana (el reloj del
    // servidor retrocedió) o si el secreto no es válido: en ambos casos se rechaza.
    return { valid: false, reused: false };
  }
}
