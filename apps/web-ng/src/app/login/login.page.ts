import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { SessionService } from '../auth/session.service';

@Component({
  selector: 'app-login-page',
  imports: [FormsModule],
  templateUrl: './login.page.html',
  styleUrl: './login.page.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LoginPage {
  private readonly session = inject(SessionService);
  private readonly router = inject(Router);

  readonly identifier = signal('');
  readonly password = signal('');
  readonly sharedDevice = signal(false);
  /** Segundo factor: se pide solo cuando el API lo exige (roles administrativos y portería). */
  readonly totpRequired = signal(false);
  readonly totpCode = signal('');
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);

  async submit(event: Event): Promise<void> {
    event.preventDefault();
    if (this.busy()) {
      return;
    }
    this.busy.set(true);
    this.error.set(null);
    try {
      const totp = this.totpRequired() ? this.totpCode().trim() : undefined;
      await this.session.signIn(
        this.identifier().trim(),
        this.password(),
        this.sharedDevice(),
        totp,
      );
      this.password.set('');
      this.totpCode.set('');
      await this.router.navigateByUrl('/');
    } catch (failure: unknown) {
      if (isTotpRequired(failure)) {
        this.totpRequired.set(true);
      }
      this.error.set(messageFor(failure, this.totpRequired()));
    } finally {
      this.busy.set(false);
    }
  }
}

function errorCode(failure: unknown): string | undefined {
  if (failure instanceof HttpErrorResponse && failure.error && typeof failure.error === 'object') {
    const code = (failure.error as { code?: unknown }).code;
    return typeof code === 'string' ? code : undefined;
  }
  return undefined;
}

function isTotpRequired(failure: unknown): boolean {
  return errorCode(failure) === 'totp_required';
}

function messageFor(failure: unknown, totpAsked: boolean): string {
  if (failure instanceof HttpErrorResponse) {
    if (failure.status === 0) {
      return 'No hay conexión con el servidor. Revise su internet e intente de nuevo.';
    }
    if (isTotpRequired(failure)) {
      return 'Escriba el código de 6 dígitos de su aplicación de autenticación.';
    }
    if (failure.status === 403 && errorCode(failure) === 'origin_not_allowed') {
      return 'La aplicación no está autorizada para este servidor. Avise al administrador.';
    }
    if (failure.status === 401 && totpAsked) {
      return 'El código de verificación no es válido o ya fue usado. Espere el siguiente código e intente de nuevo.';
    }
    if (failure.status === 401 || failure.status === 400) {
      return 'Usuario o contraseña incorrectos.';
    }
    if (failure.status === 429) {
      return 'Hay demasiados intentos. Espere unos minutos.';
    }
  }
  return 'No fue posible ingresar. Intente de nuevo.';
}
