import { HttpErrorResponse, HttpInterceptorFn, HttpRequest } from '@angular/common/http';
import { inject } from '@angular/core';
import { from, switchMap, throwError, catchError } from 'rxjs';
import { SessionService } from './session.service';
import { TokenStore } from './token-store';

const API_PREFIX = '/api/';
const AUTH_PREFIX = '/api/auth/';

/**
 * Añade `Authorization: Bearer` a las peticiones del API y, ante un 401, intenta UNA renovación y
 * reenvía la petición. Las rutas `/api/auth/*` quedan fuera para evitar bucles.
 */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const tokens = inject(TokenStore);
  const session = inject(SessionService);

  const isProtected = req.url.startsWith(API_PREFIX) && !req.url.startsWith(AUTH_PREFIX);
  const token = tokens.get();
  const outgoing = isProtected && token ? withBearer(req, token) : req;

  return next(outgoing).pipe(
    catchError((error: unknown) => {
      if (!(error instanceof HttpErrorResponse) || error.status !== 401 || !isProtected) {
        return throwError(() => error);
      }
      return from(session.recover()).pipe(
        switchMap((recovered) => {
          if (!recovered) {
            session.markExpired();
            return throwError(() => error);
          }
          const fresh = tokens.get();
          return next(fresh ? withBearer(req, fresh) : req);
        }),
      );
    }),
  );
};

function withBearer(req: HttpRequest<unknown>, token: string): HttpRequest<unknown> {
  return req.clone({ setHeaders: { Authorization: `Bearer ${token}` } });
}
