import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';

/**
 * La firma de tokens no tiene valor por defecto (SEG-03): sin JWT_SECRET el
 * proceso no arranca. La validación completa (longitud, marcadores) vive en
 * config/env.validation.ts; esta guarda evita firmar con un secreto vacío si
 * el módulo se importa fuera de main.ts.
 */
function requireJwtSecret(): string {
  const secret = process.env.JWT_SECRET;
  if (secret === undefined || secret.trim() === '') {
    throw new Error(
      'JWT_SECRET no está definida. Defínela en apps/api/.env o en el entorno del despliegue (ver apps/api/.env.example).',
    );
  }
  return secret;
}

/**
 * Configuración JWT compartida (firma y expiración).
 * Cualquier módulo cuyos controladores usen JwtAuthGuard debe importarla,
 * para que el guard resuelva JwtService en su propio contexto.
 */
@Module({
  imports: [
    JwtModule.register({
      secret: requireJwtSecret(),
      signOptions: {
        expiresIn: Number(process.env.JWT_ACCESS_TTL ?? 900),
      },
    }),
  ],
  exports: [JwtModule],
})
export class JwtConfigModule {}
