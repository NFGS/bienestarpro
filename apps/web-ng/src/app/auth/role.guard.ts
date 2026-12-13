import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { SessionService } from './session.service';

/** Rutas solo para los roles indicados en `data.roles`. Si no aplica, vuelve al inicio. */
export const roleGuard: CanActivateFn = (route) => {
  const session = inject(SessionService);
  const router = inject(Router);
  const roles = (route.data['roles'] as readonly string[] | undefined) ?? [];
  const role = session.session()?.user.role ?? '';
  return roles.includes(role) ? true : router.createUrlTree(['/']);
};
