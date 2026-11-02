import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const MIGRATIONS_DIR = join(__dirname, '..', '..', 'drizzle');
const migrations = readdirSync(MIGRATIONS_DIR)
  .filter((file) => file.endsWith('.sql'))
  .sort();

describe('Migraciones: sin credenciales (SEG-02)', () => {
  it('encuentra las migraciones del repositorio', () => {
    expect(migrations.length).toBeGreaterThanOrEqual(20);
  });

  it.each(migrations)('%s no fija contraseñas literales', (file) => {
    const sql = readFileSync(join(MIGRATIONS_DIR, file), 'utf8');
    expect(sql).not.toMatch(/\bPASSWORD\s+(?:E)?'/i);
    expect(sql).not.toContain('bienestarpro_app_dev');
    expect(sql).not.toContain('bienestarpro_dev');
  });

  it('0005 crea el rol de aplicación sin clave, sin LOGIN y sin atributos peligrosos', () => {
    const file = migrations.find((name) => name.startsWith('0005_'));
    expect(file).toBeDefined();
    const sql = readFileSync(join(MIGRATIONS_DIR, file as string), 'utf8');
    expect(sql).toMatch(
      /CREATE ROLE bienestarpro_app NOLOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE;/,
    );
    expect(sql).not.toMatch(/ALTER ROLE bienestarpro_app/i);
    // Los permisos sobre tablas, secuencias y objetos futuros se conservan.
    expect(sql).toContain('GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO bienestarpro_app');
    expect(sql).toContain('ALTER DEFAULT PRIVILEGES FOR ROLE bienestarpro IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO bienestarpro_app');
  });
});
