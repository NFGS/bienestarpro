import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { SessionService } from './session.service';

/** Contraseña temporal: el usuario debe elegir una propia antes de seguir (CU-44). */
@Component({
  selector: 'app-change-password-page',
  imports: [FormsModule],
  templateUrl: './change-password.page.html',
  styleUrl: './change-password.page.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChangePasswordPage {
  private readonly session = inject(SessionService);
  private readonly router = inject(Router);

  readonly current = signal('');
  readonly next = signal('');
  readonly confirmation = signal('');
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);

  async submit(event: Event): Promise<void> {
    event.preventDefault();
    if (this.busy()) return;
    if (this.next().length < 12) {
      this.error.set('La nueva contraseña debe tener al menos 12 caracteres.');
      return;
    }
    if (this.next() !== this.confirmation()) {
      this.error.set('La confirmación no coincide con la nueva contraseña.');
      return;
    }
    this.busy.set(true);
    this.error.set(null);
    try {
      await this.session.changePassword(this.current(), this.next());
      this.current.set('');
      this.next.set('');
      this.confirmation.set('');
      await this.router.navigateByUrl('/');
    } catch (failure: unknown) {
      if (failure instanceof HttpErrorResponse && failure.status === 401) {
        await this.session.signOut();
        await this.router.navigateByUrl('/ingresar');
        return;
      }
      this.error.set(
        failure instanceof HttpErrorResponse && failure.status === 400
          ? 'La contraseña actual no es correcta o la nueva no cumple los requisitos.'
          : 'No pudimos cambiar la contraseña. Revise su conexión e intente de nuevo.',
      );
    } finally {
      this.busy.set(false);
    }
  }
}
