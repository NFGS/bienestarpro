/**
 * Carga el `.env` local (si existe) y valida la configuración antes de que los
 * módulos lean variables de entorno. En CI y despliegue las variables vienen
 * del entorno y el archivo no existe: el try/catch lo tolera.
 *
 * Si la configuración es inválida, registra todos los problemas juntos (una línea JSON
 * con la lista en `problems`) y termina el proceso con código 1 (sin traza de pila:
 * el mensaje ya es accionable).
 *
 * Importar este módulo como efecto secundario y ANTES que cualquier otro
 * módulo que lea `process.env` (ver main.ts).
 */
import { getRootLogger } from '../logging/logger';
import { EnvValidationError, validateEnv } from './env.validation';

try {
  process.loadEnvFile();
} catch {
  // Sin archivo .env: se usan las variables del entorno.
}

try {
  const { strict, warnings } = validateEnv(process.env);
  const logger = getRootLogger().child({ context: 'Config' });
  for (const warning of warnings) {
    logger.warn(`Advertencia de configuración: ${warning}`);
  }
  if (!strict) {
    logger.warn(
      'NODE_ENV distinto de «production»: validaciones estrictas desactivadas ' +
        '(los secretos débiles solo generan advertencias; REDIS_URL, SMTP_URL, CORS_ORIGINS y HOST no son obligatorios).',
    );
  }
} catch (error) {
  if (error instanceof EnvValidationError) {
    const [header = '', ...rest] = error.message.split('\n');
    const hint = rest[rest.length - 1] ?? '';
    getRootLogger()
      .child({ context: 'Config' })
      .fatal({ problems: error.problems }, `${header} ${hint}`.trim());
    process.exit(1);
  }
  throw error;
}
