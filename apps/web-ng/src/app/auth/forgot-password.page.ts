import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AuthApi } from './auth.api';

/** Recuperación de clave, paso 1 (RF-48). Mensaje neutro: nunca dice si el correo existe. */
@Component({
  selector: 'app-forgot-password-page',
  imports: [FormsModule],
  templateUrl: './forgot-password.page.html',
  styleUrl: './forgot-password.page.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ForgotPasswordPage {
  private readonly api = inject(AuthApi);

  readonly email = signal('');
  readonly busy = signal(false);
  readonly sent = signal(false);
  readonly error = signal<string | null>(null);

  async submit(event: Event): Promise<void> {
    event.preventDefault();
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set(null);
    try {
      await this.api.forgotPassword(this.email().trim());
      this.sent.set(true);
    } catch (failure: unknown) {
      this.error.set(
        failure instanceof HttpErrorResponse && failure.status === 0
          ? 'No hay conexión con el servidor. Revise su internet e intente de nuevo.'
          : failure instanceof HttpErrorResponse && failure.status === 429
            ? 'Hay demasiadas solicitudes. Espere unos minutos.'
            : 'No pudimos procesar la solicitud. Intente de nuevo.',
      );
    } finally {
      this.busy.set(false);
    }
  }
}
