import { SetMetadata } from '@nestjs/common';

/**
 * Contraseña temporal (ADR-0021 §9, SEG-12): mientras `users.must_change_password` sea `true`,
 * `JwtAuthGuard` responde 403 `password_change_required` en toda ruta protegida, salvo en las
 * marcadas con este decorador: la sesión actual (`GET /auth/me`), el propio cambio y el
 * enrolamiento del segundo factor. Cerrar sesión no usa el token de acceso y nunca se bloquea.
 */
export const ALLOW_WHILE_PASSWORD_CHANGE_REQUIRED = 'allow_while_password_change_required';

export const PASSWORD_CHANGE_REQUIRED_CODE = 'password_change_required';

export const AllowWhilePasswordChangeRequired = (): MethodDecorator & ClassDecorator =>
  SetMetadata(ALLOW_WHILE_PASSWORD_CHANGE_REQUIRED, true);
