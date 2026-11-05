import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  Logger,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { eq } from 'drizzle-orm';
import { DbService } from '../db/db.module';
import { users } from '../db/schema';
import { serializeError } from '../logging/sanitize';
import type { AuthenticatedUser } from './auth.service';
import {
  ALLOW_WHILE_PASSWORD_CHANGE_REQUIRED,
  PASSWORD_CHANGE_REQUIRED_CODE,
} from './password-change.decorator';

/** Petición con usuario autenticado adjunto por el guard. */
export interface AuthenticatedRequest {
  headers: { authorization?: string; cookie?: string | string[] };
  user?: AuthenticatedUser;
  /** Claims del token verificado (p. ej. `totp`). */
  authPayload?: { sub: string; totp?: boolean };
}

/**
 * Verifica el token de acceso y vuelve a leer al usuario en cada petición (su estado manda sobre
 * el token). L5 / ADR-0021 §11: solo responde 401 por token ausente, inválido o vencido, o por una
 * cuenta inexistente o inactiva; si la base de datos falla responde 503, para que la interfaz no lo
 * confunda con una sesión vencida. Con contraseña temporal responde 403 `password_change_required`
 * salvo en las rutas marcadas con `@AllowWhilePasswordChangeRequired()`.
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  private readonly logger = new Logger(JwtAuthGuard.name);

  constructor(
    private readonly jwt: JwtService,
    private readonly dbService: DbService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context
      .switchToHttp()
      .getRequest<AuthenticatedRequest>();
    const header = request.headers.authorization;
    if (!header?.startsWith('Bearer ')) {
      throw new UnauthorizedException('Token requerido');
    }
    let payload: { sub: string; totp?: boolean };
    try {
      payload = await this.jwt.verifyAsync<{ sub: string; totp?: boolean }>(
        header.slice(7),
      );
    } catch {
      throw new UnauthorizedException('Token inválido o expirado');
    }

    let user: typeof users.$inferSelect | undefined;
    try {
      [user] = await this.dbService.identityDb
        .select()
        .from(users)
        .where(eq(users.id, payload.sub))
        .limit(1);
    } catch (error) {
      this.logger.error(
        'No se pudo leer la cuenta al verificar el token de acceso.',
        serializeError(error).stack,
      );
      throw new ServiceUnavailableException(
        'El servicio no está disponible en este momento. Intenta de nuevo en unos minutos.',
      );
    }
    if (!user || user.status !== 'activo') {
      throw new UnauthorizedException('Token inválido o expirado');
    }

    if (
      user.mustChangePassword &&
      !this.reflector.getAllAndOverride<boolean>(ALLOW_WHILE_PASSWORD_CHANGE_REQUIRED, [
        context.getHandler(),
        context.getClass(),
      ])
    ) {
      throw new ForbiddenException({
        statusCode: 403,
        error: 'Forbidden',
        code: PASSWORD_CHANGE_REQUIRED_CODE,
        message: 'Antes de continuar debes cambiar tu contraseña temporal.',
      });
    }

    request.authPayload = payload;
    request.user = {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      centerId: user.centerId,
    };
    return true;
  }
}
