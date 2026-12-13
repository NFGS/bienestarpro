import { TestBed } from '@angular/core/testing';
import { HttpClient, HttpErrorResponse, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { firstValueFrom } from 'rxjs';
import type { SessionResponse } from '@bienestarpro/contracts';
import { authInterceptor } from './auth.interceptor';
import { SessionService } from './session.service';
import { TokenStore } from './token-store';

const sessionBody = (token: string): SessionResponse =>
  ({
    accessToken: token,
    user: { id: 'u1', name: 'Ana Pérez', email: 'ana@example.org', role: 'aprendiz', centerId: 'c1' },
    mustChangePassword: false,
    sharedDevice: false,
    idleTimeoutSeconds: null,
  }) as unknown as SessionResponse;

describe('SessionService', () => {
  let http: HttpTestingController;
  let session: SessionService;
  let tokens: TokenStore;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    session = TestBed.inject(SessionService);
    tokens = TestBed.inject(TokenStore);
  });

  afterEach(() => {
    http.verify();
  });

  it('signIn guarda el token solo en memoria y marca la sesión como activa', async () => {
    const pending = session.signIn('ana', 'secreta', false);
    const req = http.expectOne('/api/auth/login');
    expect(req.request.method).toBe('POST');
    req.flush(sessionBody('token-1'));
    await pending;

    expect(session.isAuthenticated()).toBe(true);
    expect(tokens.get()).toBe('token-1');
    expect(session.session()?.user.name).toBe('Ana Pérez');
  });

  it('restore usa la cookie de renovación y devuelve false si no hay sesión', async () => {
    const pending = session.restore();
    http.expectOne('/api/auth/refresh').flush({ message: 'x' }, { status: 401, statusText: 'Unauthorized' });
    await expect(pending).resolves.toBe(false);
    expect(session.isAuthenticated()).toBe(false);
    expect(tokens.get()).toBeNull();
  });

  it('una petición 401 renueva la sesión una vez y reintenta con el token nuevo', async () => {
    tokens.set('token-viejo');
    const client = TestBed.inject(HttpClient);
    const data = firstValueFrom(client.get<{ ok: boolean }>('/api/centros'));
    const first = http.expectOne('/api/centros');
    expect(first.request.headers.get('Authorization')).toBe('Bearer token-viejo');
    first.flush({ message: 'expirado' }, { status: 401, statusText: 'Unauthorized' });

    const refresh = http.expectOne('/api/auth/refresh');
    refresh.flush(sessionBody('token-nuevo'));
    // La renovación se resuelve en un turno de cola de microtareas: se espera antes del reintento.
    await new Promise((resolve) => setTimeout(resolve, 0));

    const retry = http.expectOne('/api/centros');
    expect(retry.request.headers.get('Authorization')).toBe('Bearer token-nuevo');
    retry.flush({ ok: true });

    await expect(data).resolves.toEqual({ ok: true });
  });

  it('signOut limpia el token aunque el servidor no responda', async () => {
    tokens.set('token-1');
    const pending = session.signOut();
    http.expectOne('/api/auth/logout').flush(null, { status: 0, statusText: 'Unknown Error' });
    await pending;
    expect(tokens.get()).toBeNull();
    expect(session.isAuthenticated()).toBe(false);
  });

  it('un error 401 sin renovación válida se propaga sin bucles', async () => {
    tokens.set('token-viejo');
    const client = TestBed.inject(HttpClient);
    const pending = firstValueFrom(client.get('/api/centros'));
    http.expectOne('/api/centros').flush(null, { status: 401, statusText: 'Unauthorized' });
    http.expectOne('/api/auth/refresh').flush(null, { status: 401, statusText: 'Unauthorized' });
    await expect(pending).rejects.toBeInstanceOf(HttpErrorResponse);
  });
});
