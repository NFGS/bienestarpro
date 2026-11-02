/**
 * Defensa CSRF de las rutas que crean, renuevan o cierran la sesión (ADR-0021, servidor §8), además
 * de `SameSite=Strict`. Patrón de OWASP (Fetch Metadata + verificación de `Origin`):
 *   - `Sec-Fetch-Site` presente y distinto de `same-origin` → rechazo;
 *   - `Origin` presente y fuera de CORS_ORIGINS → rechazo;
 *   - ninguna de las dos cabeceras → rechazo (un navegador actual siempre envía al menos una en un
 *     `POST`; su ausencia delata un cliente que no es la web o un intermediario que las quita).
 * La web y la API comparten origen (ADR-0020; en desarrollo, el proxy de Vite), así que las
 * peticiones legítimas llegan con `same-origin` y un `Origin` de la lista.
 */
import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Inject,
  Injectable,
} from '@nestjs/common';
import { SESSION_CONFIG } from './session-config';
import type { SessionConfig } from './session-config';

export type OriginCheck = 'ok' | 'cross-site' | 'origin-not-allowed' | 'no-origin';

function single(value: string | string[] | undefined): string | undefined {
  const raw = Array.isArray(value) ? value[0] : value;
  const trimmed = raw?.trim();
  return trimmed === undefined || trimmed === '' ? undefined : trimmed;
}

export function checkSameOrigin(
  headers: Readonly<Record<string, string | string[] | undefined>>,
  allowedOrigins: readonly string[],
): OriginCheck {
  const fetchSite = single(headers['sec-fetch-site'])?.toLowerCase();
  const origin = single(headers.origin);
  if (fetchSite !== undefined && fetchSite !== 'same-origin') {
    return 'cross-site';
  }
  if (origin !== undefined && !allowedOrigins.includes(origin)) {
    return 'origin-not-allowed';
  }
  if (fetchSite === undefined && origin === undefined) {
    return 'no-origin';
  }
  return 'ok';
}

export const ORIGIN_REJECTED_MESSAGE =
  'Solicitud rechazada por seguridad: no llegó desde la dirección oficial de BienestarPro. Abre la aplicación desde su dirección habitual e inténtalo de nuevo.';

@Injectable()
export class SameOriginGuard implements CanActivate {
  constructor(@Inject(SESSION_CONFIG) private readonly config: SessionConfig) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context
      .switchToHttp()
      .getRequest<{ headers: Record<string, string | string[] | undefined> }>();
    if (checkSameOrigin(request.headers, this.config.allowedOrigins) === 'ok') {
      return true;
    }
    throw new ForbiddenException({
      statusCode: 403,
      error: 'Forbidden',
      code: 'origin_not_allowed',
      message: ORIGIN_REJECTED_MESSAGE,
    });
  }
}
