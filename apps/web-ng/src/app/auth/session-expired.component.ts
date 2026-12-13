import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { SessionService } from './session.service';

/**
 * Diálogo de sesión vencida (ADR-0021 §Web.4). La pantalla de atrás NO se desmonta: si vuelve a
 * entrar la misma persona conserva lo que estaba escribiendo.
 */
@Component({
  selector: 'app-session-expired',
  imports: [FormsModule],
  templateUrl: './session-expired.component.html',
  styleUrl: './session-expired.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SessionExpiredComponent {
  private readonly session = inject(SessionService);
  private readonly router = inject(Router);

  readonly identifier = signal('');
  readonly password = signal('');
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);

  async submit(event: Event): Promise<void> {
    event.preventDefault();
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set(null);
    try {
      await this.session.signIn(this.identifier().trim(), this.password(), false);
      this.password.set('');
      this.session.resumeAfterExpiry();
    } catch {
      this.error.set('Usuario o contraseña incorrectos, o no hay conexión.');
    } finally {
      this.busy.set(false);
    }
  }

  async discard(): Promise<void> {
    await this.session.signOut();
    this.session.resumeAfterExpiry();
    await this.router.navigateByUrl('/ingresar');
  }
}
