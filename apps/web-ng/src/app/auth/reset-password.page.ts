import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject, signal, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { AuthApi } from './auth.api';

/**
 * Recuperación de clave, paso 2 (RF-48). Recibe el token del enlace del correo (`?token=`).
 * El API valida la política de contraseña; su mensaje se muestra tal cual.
 */
@Component({
  selector: 'app-reset-password-page',
  imports: [FormsModule],
  templateUrl: './reset-password.page.html',
  styleUrl: './forgot-password.page.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ResetPasswordPage implements OnInit {
  private readonly api = inject(AuthApi);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  readonly token = signal('');
  readonly password = signal('');
  readonly confirm = signal('');
  readonly busy = signal(false);
  readonly done = signal(false);
  readonly error = signal<string | null>(null);

  ngOnInit(): void {
    this.token.set(this.route.snapshot.queryParamMap.get('token') ?? '');
  }

  async submit(event: Event): Promise<void> {
    event.preventDefault();
    if (this.busy()) return;
    if (this.password() !== this.confirm()) {
      this.error.set('Las dos contraseñas no coinciden.');
      return;
    }
    this.busy.set(true);
    this.error.set(null);
    try {
      await this.api.resetPassword(this.token(), this.password());
      this.done.set(true);
      this.password.set('');
      this.confirm.set('');
    } catch (failure: unknown) {
      this.error.set(this.messageFor(failure));
    } finally {
      this.busy.set(false);
    }
  }

  goToLogin(): void {
    void this.router.navigateByUrl('/ingresar');
  }

  private messageFor(failure: unknown): string {
    if (failure instanceof HttpErrorResponse) {
      if (failure.status === 0) return 'No hay conexión con el servidor. Intente de nuevo.';
      const message = (failure.error as { message?: unknown } | null)?.message;
      if (typeof message === 'string') return message;
      if (Array.isArray(message) && message.every((item) => typeof item === 'string')) {
        return message.join(' ');
      }
      if (failure.status === 400 || failure.status === 401) {
        return 'El enlace no es válido o ya venció. Solicite uno nuevo.';
      }
    }
    return 'No pudimos cambiar la contraseña. Intente de nuevo.';
  }
}
