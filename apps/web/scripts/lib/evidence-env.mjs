/**
 * Lectura de las variables de entorno de los scripts de evidencia (SEG-01).
 *
 * Los scripts `evidence-rebanada*.mjs` no contienen usuarios, contraseñas ni
 * secretos TOTP: todo llega por variables EVIDENCE_*. Si falta alguna, el
 * script se detiene con un mensaje que las lista todas juntas.
 *
 *   EVIDENCE_USER               correo o documento de la cuenta de coordinación
 *   EVIDENCE_PASSWORD           contraseña de esa cuenta
 *   EVIDENCE_TOTP_SECRET        secreto TOTP (base32) de esa cuenta
 *   EVIDENCE_LEARNER_USER / EVIDENCE_LEARNER_PASSWORD         (rebanada 7)
 *   EVIDENCE_INSTRUCTOR_USER / EVIDENCE_INSTRUCTOR_PASSWORD   (rebanada 8)
 *   EVIDENCE_LEARNER_EMAIL      correo de la cuenta de aprendiz (rebanada 4)
 *   EVIDENCE_URL, EVIDENCE_OUT  opcionales (web y carpeta de salida)
 */

const DEFAULT_URL = 'http://localhost:5173';
const DEFAULT_OUT = '../../docs/04-construccion/evidencias';

/**
 * @param {{ learner?: boolean, instructor?: boolean, learnerEmail?: boolean }} [options]
 *   Cuentas adicionales que necesita el script.
 * @param {Record<string, string | undefined>} [env] Origen de las variables (por defecto `process.env`).
 */
export function readEvidenceEnv(options = {}, env = process.env) {
  const { learner = false, instructor = false, learnerEmail = false } = options;
  /** @type {string[]} */
  const missing = [];

  /** Devuelve el valor tal cual (sin recortar contraseñas) y anota las ausentes. */
  const required = (name, description) => {
    const value = env[name];
    if (value === undefined || value.trim() === '') {
      missing.push(`${name}: ${description}`);
      return '';
    }
    return value;
  };

  const result = {
    baseUrl: env.EVIDENCE_URL || DEFAULT_URL,
    outDir: env.EVIDENCE_OUT || DEFAULT_OUT,
    totpSecret: required('EVIDENCE_TOTP_SECRET', 'secreto TOTP de la cuenta de coordinación'),
    coordinator: {
      identifier: required('EVIDENCE_USER', 'correo o documento de la cuenta de coordinación'),
      password: required('EVIDENCE_PASSWORD', 'contraseña de esa cuenta'),
    },
  };
  if (learner) {
    result.learner = {
      identifier: required('EVIDENCE_LEARNER_USER', 'correo o documento de la cuenta de aprendiz'),
      password: required('EVIDENCE_LEARNER_PASSWORD', 'contraseña de esa cuenta'),
    };
  }
  if (instructor) {
    result.instructor = {
      identifier: required('EVIDENCE_INSTRUCTOR_USER', 'correo o documento de la cuenta de instructor'),
      password: required('EVIDENCE_INSTRUCTOR_PASSWORD', 'contraseña de esa cuenta'),
    };
  }
  if (learnerEmail) {
    result.learnerEmail = required(
      'EVIDENCE_LEARNER_EMAIL',
      'correo de la cuenta de aprendiz que recibirá las convocatorias',
    );
  }

  if (missing.length > 0) {
    const lines = [
      'Faltan variables de entorno para el script de evidencia:',
      ...missing.map((entry) => `  - ${entry}`),
    ];
    if (env.TOTP_SECRET && !env.EVIDENCE_TOTP_SECRET) {
      lines.push('TOTP_SECRET ya no se usa: renómbrala a EVIDENCE_TOTP_SECRET.');
    }
    lines.push(
      'Los scripts no incluyen credenciales. Usa las de tu entorno de desarrollo. Con el modo `--demo` del seed',
      '(solo desarrollo) la cuenta es coordinacion.demo@bienestarpro.local y su contraseña es la que definiste',
      'en DEMO_PASSWORD (pásala como EVIDENCE_PASSWORD).',
    );
    throw new Error(lines.join('\n'));
  }
  return result;
}
