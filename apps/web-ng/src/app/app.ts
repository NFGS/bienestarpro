import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  effect,
  inject,
  isDevMode,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterOutlet } from '@angular/router';
import { fromEvent } from 'rxjs';
import { SessionService } from './auth/session.service';
import { IdleService } from './auth/idle.service';
import { SessionExpiredComponent } from './auth/session-expired.component';
import { ModulesService } from './modules/modules.service';
import { DeliveryQueue } from './offline/delivery-queue';
import { UpdateService } from './pwa/update.service';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, SessionExpiredComponent],
  templateUrl: './app.html',
  styleUrl: './app.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class App {
  readonly session = inject(SessionService);
  readonly update = inject(UpdateService);
  readonly idle = inject(IdleService);
  private readonly modules = inject(ModulesService);
  private readonly queue = inject(DeliveryQueue);
  private readonly router = inject(Router);

  constructor() {
    if (!isDevMode()) {
      this.update.start();
    }

    // Sesión → módulos del centro y cierre por inactividad (solo en computador compartido).
    effect(() => {
      const state = this.session.session();
      untracked(() => {
        if (state) {
          void this.modules.load();
          this.idle.configure(state.idleTimeoutSeconds, () => void this.expireForInactivity());
        } else {
          this.modules.clear();
          this.idle.configure(null, () => undefined);
        }
      });
    });

    // Al recuperar la red se envían las entregas guardadas sin conexión.
    fromEvent(window, 'online')
      .pipe(takeUntilDestroyed(inject(DestroyRef)))
      .subscribe(() => {
        if (this.session.isAuthenticated()) {
          void this.queue.flush();
        }
      });
  }

  applyUpdate(): void {
    this.update.apply();
  }

  stay(): void {
    this.idle.stay();
  }

  private async expireForInactivity(): Promise<void> {
    await this.session.signOut();
    await this.router.navigateByUrl('/ingresar');
  }
}
