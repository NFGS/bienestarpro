import { Injectable, computed, inject, signal } from '@angular/core';
import type { SessionResponse, SessionUser } from '@bienestarpro/contracts';
import { AuthApi } from './auth.api';
import { TokenStore } from './token-store';
import { clearPersonalCaches } from '../pwa/clear-app-caches';
import { DeliveryQueue } from '../offline/delivery-queue';

export interface SessionState {
  user: SessionUser;
  /** Contraseña temporal: falta cambiarla antes de usar el resto de la aplicación. */
  mustChangePassword: boolean;
  /** La persona marcó «computador compartido» al ingresar. */
  sharedDevice: boolean;
  /** Inactividad tras la cual se cierra la sesión; `null` si no es compartido. */
  idleTimeoutSeconds: number | null;
}

/**
 * Estado de sesión (ADR-0021). Usa signals: la interfaz solo lee `session()`, `expired()` e
 * `isAuthenticated()`. `recover()` comparte una única renovación en vuelo para que varias
 * peticiones 401 no disparen varias llamadas a `/auth/refresh`.
 */
@Injectable({ providedIn: 'root' })
export class SessionService {
  private readonly api = inject(AuthApi);
  private readonly tokens = inject(TokenStore);
  private readonly queue = inject(DeliveryQueue);

  private readonly state = signal<SessionState | null>(null);
  readonly session = this.state.asReadonly();
  readonly isAuthenticated = computed(() => this.state() !== null);

  /** La sesión se venció con la aplicación abierta: se muestra el diálogo de ingreso (ADR-0021 §Web.4). */
  private readonly expiredFlag = signal(false);
  readonly expired = this.expiredFlag.asReadonly();

  private inflightRecover: Promise<boolean> | null = null;

  async signIn(
    identifier: string,
    password: string,
    sharedDevice: boolean,
    totpCode?: string,
  ): Promise<void> {
    this.adopt(await this.api.login(identifier, password, sharedDevice, totpCode));
  }

  /** Recupera la sesión con la cookie de renovación. Devuelve `false` si no hay sesión válida. */
  async restore(): Promise<boolean> {
    try {
      this.adopt(await this.api.refresh());
      return true;
    } catch {
      this.clear();
      return false;
    }
  }

  recover(): Promise<boolean> {
    this.inflightRecover ??= this.restore().finally(() => {
      this.inflightRecover = null;
    });
    return this.inflightRecover;
  }

  /** Marca la sesión como vencida (la renovación falló con la aplicación abierta). */
  markExpired(): void {
    if (this.state() !== null) {
      this.expiredFlag.set(true);
    }
    this.clear();
  }

  /** Cambio de contraseña (CU-44): devuelve una sesión nueva y limpia la marca de contraseña temporal. */
  async changePassword(currentPassword: string, newPassword: string): Promise<void> {
    this.adopt(await this.api.changePassword(currentPassword, newPassword));
  }

  async signOut(): Promise<void> {
    try {
      await this.api.logout();
    } catch {
      // Sin conexión: la cookie queda en el navegador, pero el token de memoria desaparece igual.
    } finally {
      await this.clearLocalData();
      this.clear();
    }
  }

  /** Vuelve a entrar tras un vencimiento: el diálogo se cierra y la pantalla se conserva. */
  resumeAfterExpiry(): void {
    this.expiredFlag.set(false);
  }

  private async clearLocalData(): Promise<void> {
    await Promise.allSettled([clearPersonalCaches(), this.queue.clear()]);
  }

  private adopt(response: SessionResponse): void {
    this.tokens.set(response.accessToken);
    this.expiredFlag.set(false);
    this.state.set({
      user: response.user,
      mustChangePassword: response.mustChangePassword,
      sharedDevice: response.sharedDevice,
      idleTimeoutSeconds: response.idleTimeoutSeconds,
    });
  }

  private clear(): void {
    this.tokens.set(null);
    this.state.set(null);
  }
}
