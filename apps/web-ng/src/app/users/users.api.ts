import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';

/** Usuario tal como lo devuelve `GET /api/users` (sin datos sensibles). */
export interface UserRow {
  id: string;
  centerId: string | null;
  document: string;
  email: string;
  name: string;
  role: string;
  status: string;
  createdAt: string;
}

export interface CreateUserInput {
  document: string;
  email: string;
  name: string;
  /** Clave temporal: el usuario la cambia al ingresar. */
  password: string;
  role: string;
  centerId?: string;
}

export interface UpdateUserInput {
  name?: string;
  role?: string;
  status?: 'activo' | 'inactivo';
}

/** Respuesta de `POST /users/:id/password/reset`. La clave temporal se muestra una sola vez. */
export interface PasswordResetResult {
  userId: string;
  temporaryPassword: string;
  sessionsRevoked: number;
}

export interface TotpResetResult {
  userId: string;
  totpReset: true;
  sessionsRevoked: number;
}

/** Usuarios (CU-02 / CU-45, RF-02): superadmin y coordinación, con alcance por centro en el API. */
@Injectable({ providedIn: 'root' })
export class UsersApi {
  private readonly http = inject(HttpClient);

  list(): Promise<UserRow[]> {
    return firstValueFrom(this.http.get<UserRow[]>('/api/users'));
  }

  create(input: CreateUserInput): Promise<UserRow> {
    return firstValueFrom(this.http.post<UserRow>('/api/users', input));
  }

  update(id: string, input: UpdateUserInput): Promise<UserRow> {
    return firstValueFrom(this.http.patch<UserRow>(`/api/users/${id}`, input));
  }

  /** Solo superadmin; el motivo queda en la auditoría. */
  resetPassword(id: string, reason: string): Promise<PasswordResetResult> {
    return firstValueFrom(
      this.http.post<PasswordResetResult>(`/api/users/${id}/password/reset`, { reason }),
    );
  }

  /** Solo superadmin; el motivo queda en la auditoría. */
  resetTotp(id: string, reason: string): Promise<TotpResetResult> {
    return firstValueFrom(this.http.post<TotpResetResult>(`/api/users/${id}/totp/reset`, { reason }));
  }
}
