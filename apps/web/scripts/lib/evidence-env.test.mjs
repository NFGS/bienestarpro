import { describe, expect, it } from 'vitest';
import { readEvidenceEnv } from './evidence-env.mjs';

const base = {
  EVIDENCE_USER: 'coordinacion@ejemplo.edu.co',
  EVIDENCE_PASSWORD: ' Clave con espacios ',
  EVIDENCE_TOTP_SECRET: 'JBSWY3DPEHPK3PXP',
};

describe('readEvidenceEnv', () => {
  it('lee usuario, clave y secreto TOTP del entorno y aplica los valores por defecto', () => {
    expect(readEvidenceEnv({}, base)).toEqual({
      baseUrl: 'http://localhost:5173',
      outDir: '../../docs/04-construccion/evidencias',
      totpSecret: 'JBSWY3DPEHPK3PXP',
      coordinator: { identifier: 'coordinacion@ejemplo.edu.co', password: ' Clave con espacios ' },
    });
  });

  it('respeta EVIDENCE_URL y EVIDENCE_OUT', () => {
    const result = readEvidenceEnv({}, { ...base, EVIDENCE_URL: 'http://127.0.0.1:4173', EVIDENCE_OUT: '/tmp/ev' });
    expect(result.baseUrl).toBe('http://127.0.0.1:4173');
    expect(result.outDir).toBe('/tmp/ev');
  });

  it('sin variables falla y las lista TODAS juntas', () => {
    expect(() => readEvidenceEnv({}, {})).toThrow(/Faltan variables de entorno/);
    for (const name of ['EVIDENCE_USER', 'EVIDENCE_PASSWORD', 'EVIDENCE_TOTP_SECRET']) {
      expect(() => readEvidenceEnv({}, {})).toThrow(new RegExp(name));
    }
  });

  it('trata una variable en blanco como ausente', () => {
    expect(() => readEvidenceEnv({}, { ...base, EVIDENCE_PASSWORD: '   ' })).toThrow(/EVIDENCE_PASSWORD/);
  });

  it('exige las cuentas adicionales solo cuando el script las pide', () => {
    expect(readEvidenceEnv({}, base)).not.toHaveProperty('learner');

    expect(() => readEvidenceEnv({ learner: true }, base)).toThrow(/EVIDENCE_LEARNER_USER[\s\S]*EVIDENCE_LEARNER_PASSWORD/);
    const learner = readEvidenceEnv(
      { learner: true },
      { ...base, EVIDENCE_LEARNER_USER: 'aprendiz@ejemplo.edu.co', EVIDENCE_LEARNER_PASSWORD: 'x-aprendiz' },
    );
    expect(learner.learner).toEqual({ identifier: 'aprendiz@ejemplo.edu.co', password: 'x-aprendiz' });

    expect(() => readEvidenceEnv({ instructor: true }, base)).toThrow(/EVIDENCE_INSTRUCTOR_USER/);
    const instructor = readEvidenceEnv(
      { instructor: true },
      { ...base, EVIDENCE_INSTRUCTOR_USER: 'instructor@ejemplo.edu.co', EVIDENCE_INSTRUCTOR_PASSWORD: 'x-instructor' },
    );
    expect(instructor.instructor).toEqual({ identifier: 'instructor@ejemplo.edu.co', password: 'x-instructor' });

    expect(() => readEvidenceEnv({ learnerEmail: true }, base)).toThrow(/EVIDENCE_LEARNER_EMAIL/);
    expect(
      readEvidenceEnv({ learnerEmail: true }, { ...base, EVIDENCE_LEARNER_EMAIL: 'aprendiz@ejemplo.edu.co' }).learnerEmail,
    ).toBe('aprendiz@ejemplo.edu.co');
  });

  it('avisa del cambio de nombre cuando solo existe la antigua TOTP_SECRET', () => {
    const { EVIDENCE_TOTP_SECRET: _omitido, ...withoutTotp } = base;
    expect(() => readEvidenceEnv({}, { ...withoutTotp, TOTP_SECRET: 'JBSWY3DPEHPK3PXP' })).toThrow(
      /renómbrala a EVIDENCE_TOTP_SECRET/,
    );
  });

  it('el error no repite los valores de las variables que sí existen', () => {
    let message = '';
    try {
      readEvidenceEnv({}, { EVIDENCE_PASSWORD: 'clave-FILTRADA', EVIDENCE_USER: 'usuario-FILTRADO' });
    } catch (error) {
      message = error.message;
    }
    expect(message).toContain('EVIDENCE_TOTP_SECRET');
    expect(message).not.toContain('FILTRAD');
  });
});
