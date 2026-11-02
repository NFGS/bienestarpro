import { HttpException, HttpStatus } from '@nestjs/common';
import { formatWaitTime } from '../common/wait-time';

/**
 * Cuenta bloqueada por intentos fallidos (RF-01). Solo se lanza cuando la contraseña ES
 * correcta (SEG-19): quien no la conoce recibe el mismo 401 genérico que ante cualquier
 * credencial inválida. El controlador traduce `retryAfterSeconds` a la cabecera Retry-After.
 */
export class AccountLockedException extends HttpException {
  constructor(readonly retryAfterSeconds: number) {
    super(
      {
        statusCode: HttpStatus.TOO_MANY_REQUESTS,
        error: 'Too Many Requests',
        code: 'account_locked',
        message: `Tu cuenta está bloqueada temporalmente por varios intentos fallidos. Intenta de nuevo en ${formatWaitTime(retryAfterSeconds)}.`,
      },
      HttpStatus.TOO_MANY_REQUESTS,
    );
  }
}
