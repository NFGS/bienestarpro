import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { SessionService } from './session.service';

/**
 * Protege las rutas privadas: recupera la sesión si hace falta; sin sesión, envía a ingresar; con
 * contraseña temporal, envía a cambiarla (CU-44).
 */
export const authGuard: CanActivateFn = async () => {
  const session = inject(SessionService);
  const router = inject(Router);
  if (!session.isAuthenticated()) {
    const recovered = await session.recover();
    if (!recovered) {
      return router.createUrlTree(['/ingresar']);
    }
  }
  if (session.session()?.mustChangePassword) {
    return router.createUrlTree(['/cambiar-contrasena']);
  }
  return true;
};
