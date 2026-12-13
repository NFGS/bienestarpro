import { Injectable, OnDestroy, signal } from '@angular/core';

/**
 * Cierre por inactividad en computador compartido (ADR-0021 §Web.6). Cualquier interacción reinicia
 * la cuenta; `warningSeconds` antes del cierre aparece el aviso «¿Sigues ahí?».
 */
@Injectable({ providedIn: 'root' })
export class IdleService implements OnDestroy {
  private readonly warningFlag = signal(false);
  readonly warning = this.warningFlag.asReadonly();

  private timeoutSeconds: number | null = null;
  private onExpire: (() => void) | null = null;
  private warnTimer: ReturnType<typeof setTimeout> | undefined;
  private expireTimer: ReturnType<typeof setTimeout> | undefined;
  private readonly warningSeconds = 60;
  private readonly activity = (): void => this.schedule();
  private readonly events: readonly (keyof DocumentEventMap)[] = [
    'pointerdown',
    'keydown',
    'touchstart',
    'scroll',
  ];

  /** Activa el cierre si `timeoutSeconds` es un número positivo; si no, lo desactiva. */
  configure(timeoutSeconds: number | null, onExpire: () => void): void {
    this.onExpire = onExpire;
    if (timeoutSeconds === this.timeoutSeconds && this.isActive()) {
      return;
    }
    this.stop();
    this.timeoutSeconds = timeoutSeconds;
    if (!this.isActive()) return;
    for (const name of this.events) {
      document.addEventListener(name, this.activity, { passive: true });
    }
    this.schedule();
  }

  /** Cuenta de nuevo (botón «Seguir aquí»). */
  stay(): void {
    this.schedule();
  }

  ngOnDestroy(): void {
    this.stop();
  }

  private isActive(): boolean {
    return this.timeoutSeconds !== null && this.timeoutSeconds > 0;
  }

  private schedule(): void {
    if (!this.isActive() || this.timeoutSeconds === null) return;
    this.clearTimers();
    this.warningFlag.set(false);
    const totalMs = this.timeoutSeconds * 1000;
    const warnMs = Math.max(0, totalMs - this.warningSeconds * 1000);
    this.warnTimer = setTimeout(() => this.warningFlag.set(true), warnMs);
    this.expireTimer = setTimeout(() => this.onExpire?.(), totalMs);
  }

  private clearTimers(): void {
    if (this.warnTimer !== undefined) clearTimeout(this.warnTimer);
    if (this.expireTimer !== undefined) clearTimeout(this.expireTimer);
  }

  private stop(): void {
    this.clearTimers();
    this.warningFlag.set(false);
    for (const name of this.events) {
      document.removeEventListener(name, this.activity);
    }
    this.timeoutSeconds = null;
  }
}
