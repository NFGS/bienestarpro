import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * SEG-18: el código de la API escribe con el `Logger` de Nest (pino: JSON, redacción de
 * credenciales, identificador de petición). Un `console.*` salta todo eso. Esta prueba
 * impide que vuelva a aparecer.
 */
const SRC_DIR = join(__dirname, '..');
const CONSOLE_CALL = /\bconsole\.(?:log|info|warn|error|debug|trace)\s*\(/;

/** Programas de línea de comandos: su salida estándar ES la interfaz (no corren dentro de la API). */
const CLI_PROGRAMS: ReadonlySet<string> = new Set(['db/seed.ts', 'db/provision.ts']);

/**
 * Deuda conocida: archivos que aún usan `console.*` y todavía no se migraron. Está vacía desde
 * el paquete S2b (auditoría y reuniones ya usan el Logger); si hace falta registrar una deuda
 * nueva se agrega aquí y la prueba exige quitarla cuando el archivo deje de usar `console.*`.
 * Sustitución: `private readonly logger = new Logger(Clase.name)` y
 * `this.logger.error(mensaje, serializeError(error).stack)` (logging/sanitize.ts), que no
 * escribe los parámetros de la consulta.
 */
const PENDING_MIGRATION: ReadonlySet<string> = new Set<string>([]);

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      return sourceFiles(path);
    }
    return entry.name.endsWith('.ts') && !entry.name.endsWith('.spec.ts') ? [path] : [];
  });
}

const filesWithConsole = sourceFiles(SRC_DIR)
  .filter((path) => CONSOLE_CALL.test(readFileSync(path, 'utf8')))
  .map((path) => relative(SRC_DIR, path).split(sep).join('/'));

describe('registro de eventos: sin console.* en el código de la API (SEG-18)', () => {
  it('ningún archivo usa console.* salvo los programas de línea de comandos y la deuda registrada', () => {
    const offenders = filesWithConsole.filter(
      (file) => !CLI_PROGRAMS.has(file) && !PENDING_MIGRATION.has(file),
    );
    expect(offenders).toEqual([]);
  });

  it.each([...PENDING_MIGRATION])(
    '%s sigue usando console.*; si ya usa Logger, quítalo de PENDING_MIGRATION',
    (file) => {
      expect(filesWithConsole).toContain(file);
    },
  );

  it('los programas de línea de comandos existen', () => {
    for (const file of CLI_PROGRAMS) {
      expect(filesWithConsole).toContain(file);
    }
  });
});
