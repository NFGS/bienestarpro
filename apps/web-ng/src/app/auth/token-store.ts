import { Injectable, signal } from '@angular/core';

/**
 * Token de acceso SOLO en memoria (ADR-0021 §Web.1). Nunca va a localStorage, sessionStorage ni a
 * una caché: al recargar la sesión se recupera con la cookie httpOnly de renovación.
 */
@Injectable({ providedIn: 'root' })
export class TokenStore {
  private readonly token = signal<string | null>(null);

  /** Token vigente, o `null` si no hay sesión. */
  get(): string | null {
    return this.token();
  }

  set(value: string | null): void {
    this.token.set(value);
  }
}
