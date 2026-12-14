import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { describe, it, expect, beforeEach } from 'vitest';
import { AuthApi } from './auth.api';

describe('AuthApi · recuperación de contraseña', () => {
  let api: AuthApi;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    api = TestBed.inject(AuthApi);
    http = TestBed.inject(HttpTestingController);
  });

  it('pide el enlace enviando solo el correo', async () => {
    const pending = api.forgotPassword('persona@sena.edu.co');
    const req = http.expectOne('/api/auth/forgot-password');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ email: 'persona@sena.edu.co' });
    req.flush({ ok: true });
    await expect(pending).resolves.toEqual({ ok: true });
  });

  it('restablece la clave con el token del enlace', async () => {
    const pending = api.resetPassword('token-del-correo-de-prueba-1234', 'NuevaClave2026*');
    const req = http.expectOne('/api/auth/reset-password');
    expect(req.request.body).toEqual({ token: 'token-del-correo-de-prueba-1234', newPassword: 'NuevaClave2026*' });
    req.flush({ ok: true });
    await pending;
  });
});
