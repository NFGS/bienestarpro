import { Injectable, signal } from '@angular/core';
import { registerServiceWorker, type ServiceWorkerHandle } from './register-sw';

/** Aviso de versión nueva: la persona decide cuándo actualizar (nunca se aplica sola). */
@Injectable({ providedIn: 'root' })
export class UpdateService {
  private handle: ServiceWorkerHandle | null = null;
  private readonly readyFlag = signal(false);
  readonly updateReady = this.readyFlag.asReadonly();

  start(): void {
    this.handle ??= registerServiceWorker(() => this.readyFlag.set(true));
  }

  apply(): void {
    this.handle?.applyUpdate();
  }
}
