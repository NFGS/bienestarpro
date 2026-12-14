import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import type { SessionResponse } from '@bienestarpro/contracts';

/** Llamadas de autenticación al API (mismo contrato que la web React, ADR-0021). */
@Injectable({ providedIn: 'root' })
export class AuthApi {
  private readonly http = inject(HttpClient);

  login(
    identifier: string,
    password: string,
    sharedDevice: boolean,
    totpCode?: string,
  ): Promise<SessionResponse> {
    return firstValueFrom(
      this.http.post<SessionResponse>('/api/auth/login', {
        identifier,
        password,
        ...(sharedDevice ? { sharedDevice: true } : {}),
        ...(totpCode ? { totpCode } : {}),
      }),
    );
  }

  refresh(): Promise<SessionResponse> {
    return firstValueFrom(this.http.post<SessionResponse>('/api/auth/refresh', {}));
  }

  /** CU-44 / SEG-12: devuelve una sesión nueva. */
  changePassword(currentPassword: string, newPassword: string): Promise<SessionResponse> {
    return firstValueFrom(
      this.http.post<SessionResponse>('/api/auth/change-password', { currentPassword, newPassword }),
    );
  }

  /** Siempre responde `ok` aunque el correo no exista (no revela cuentas). */
  forgotPassword(email: string): Promise<{ ok: true }> {
    return firstValueFrom(this.http.post<{ ok: true }>('/api/auth/forgot-password', { email }));
  }

  resetPassword(token: string, newPassword: string): Promise<{ ok: true }> {
    return firstValueFrom(
      this.http.post<{ ok: true }>('/api/auth/reset-password', { token, newPassword }),
    );
  }

  logout(): Promise<void> {
    return firstValueFrom(this.http.post<void>('/api/auth/logout', {}));
  }
}
