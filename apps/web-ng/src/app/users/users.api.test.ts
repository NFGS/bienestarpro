import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { describe, it, expect, beforeEach } from 'vitest';
import { UsersApi } from './users.api';

const USER_ID = '22222222-2222-4222-8222-222222222222';

describe('UsersApi', () => {
  let api: UsersApi;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    api = TestBed.inject(UsersApi);
    http = TestBed.inject(HttpTestingController);
  });

  it('lista usuarios desde /api/users', async () => {
    const pending = api.list();
    const req = http.expectOne('/api/users');
    expect(req.request.method).toBe('GET');
    req.flush([]);
    await expect(pending).resolves.toEqual([]);
  });

  it('crea un usuario con clave temporal y rol', async () => {
    const pending = api.create({ document: '123', email: 'a@b.co', name: 'Ana', password: 'ClaveTemporal1*', role: 'auxiliar' });
    const req = http.expectOne('/api/users');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toMatchObject({ role: 'auxiliar' });
    req.flush({ id: USER_ID });
    await expect(pending).resolves.toMatchObject({ id: USER_ID });
  });

  it('edita solo los campos enviados con PATCH', async () => {
    const pending = api.update(USER_ID, { status: 'inactivo' });
    const req = http.expectOne(`/api/users/${USER_ID}`);
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({ status: 'inactivo' });
    req.flush({ id: USER_ID });
    await pending;
  });

  it('reinicia la clave con motivo y devuelve la temporal', async () => {
    const pending = api.resetPassword(USER_ID, 'Olvidó su clave');
    const req = http.expectOne(`/api/users/${USER_ID}/password/reset`);
    expect(req.request.body).toEqual({ reason: 'Olvidó su clave' });
    req.flush({ userId: USER_ID, temporaryPassword: 'X', sessionsRevoked: 0 });
    await expect(pending).resolves.toMatchObject({ sessionsRevoked: 0 });
  });
});
