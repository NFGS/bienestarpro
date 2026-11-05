/**
 * URL de la conexión de identidad. Reutiliza el mismo rol de aplicación, pero fija el ajuste
 * `app.users_scope=identity` en el arranque de cada conexión. Solo los servicios de identidad
 * (login, sesiones, JWT, reset y administración de usuarios) usan este pool.
 */
export function identityDatabaseUrl(url: string): string {
  const parsed = new URL(url);
  parsed.searchParams.set('options', '-c app.users_scope=identity');
  return parsed.toString();
}
