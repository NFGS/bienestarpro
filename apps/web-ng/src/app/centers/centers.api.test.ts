import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { describe, it, expect, beforeEach } from 'vitest';
import { CentersApi } from './centers.api';

describe('CentersApi', () => {
  let api: CentersApi;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    api = TestBed.inject(CentersApi);
    http = TestBed.inject(HttpTestingController);
  });

  it('lista los centros desde /api/centers', async () => {
    const pending = api.list();
    const req = http.expectOne('/api/centers');
    expect(req.request.method).toBe('GET');
    req.flush([{ id: '1', name: 'CCYT', region: 'Quindío', code: 'CCYT', createdAt: '2026-01-01T00:00:00Z' }]);
    await expect(pending).resolves.toHaveLength(1);
  });

  it('crea un centro enviando solo el nombre (CreateCenterDto)', async () => {
    const pending = api.create('Centro Nuevo');
    const req = http.expectOne('/api/centers');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ name: 'Centro Nuevo' });
    req.flush({ id: '2', name: 'Centro Nuevo', region: 'Quindío', code: null, createdAt: '2026-01-01T00:00:00Z' });
    await expect(pending).resolves.toMatchObject({ name: 'Centro Nuevo' });
  });
});
