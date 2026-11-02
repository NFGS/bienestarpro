import { defineConfig } from 'drizzle-kit';

// drizzle-kit no carga el `.env` por sí mismo. Se carga aquí sin pisar las
// variables que ya existan en el entorno (CI y despliegue mandan sobre el archivo).
try {
  process.loadEnvFile();
} catch {
  // Sin archivo .env: se usan las variables del entorno.
}

// Migraciones con el rol propietario (puede crear/alterar objetos y roles);
// la API en ejecución usa DATABASE_URL con el rol de aplicación (RLS activo).
// No hay credenciales de respaldo: los comandos que se conectan a la base (migrate,
// push, pull, studio) se detienen si no hay URL explícita. `generate` solo compara el
// esquema con las migraciones, no abre conexión y funciona sin credenciales.
const url = process.env.MIGRATIONS_DATABASE_URL || process.env.DATABASE_URL;
const CONNECTING_COMMANDS = ['migrate', 'push', 'pull', 'introspect', 'studio'];
if (!url && process.argv.some((arg) => CONNECTING_COMMANDS.includes(arg))) {
  throw new Error(
    'Falta MIGRATIONS_DATABASE_URL (rol propietario, recomendado) o DATABASE_URL. ' +
      'Defínela en apps/api/.env o en el entorno; ver apps/api/.env.example.',
  );
}

export default defineConfig({
  dialect: 'postgresql',
  schema: './src/db/schema.ts',
  out: './drizzle',
  ...(url ? { dbCredentials: { url } } : {}),
});
