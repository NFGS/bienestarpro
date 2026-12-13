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
      await this.session.signIn(this.identifier().trim(), this.password(), this.sharedDevice());
      this.password.set('');
      await this.router.navigateByUrl('/');
    } catch (failure: unknown) {
      this.error.set(messageFor(failure));
    } finally {
      this.busy.set(false);
    }
  }
}

function messageFor(failure: unknown): string {
  if (failure instanceof HttpErrorResponse) {
    if (failure.status === 0) {
      return 'No hay conexión con el servidor. Revise su internet e intente de nuevo.';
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
