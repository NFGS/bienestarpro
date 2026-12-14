import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { describe, it, expect, beforeEach } from 'vitest';
import { CentersApi } from './centers.api';

const CENTER_ID = '11111111-1111-4111-8111-111111111111';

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

  it('edita solo los campos enviados con PATCH', async () => {
    const pending = api.update(CENTER_ID, { name: 'CCYT Armenia', code: null });
    const req = http.expectOne(`/api/centers/${CENTER_ID}`);
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({ name: 'CCYT Armenia', code: null });
    req.flush({ id: CENTER_ID, name: 'CCYT Armenia', region: 'Quindío', code: null, createdAt: '2026-01-01T00:00:00Z' });
    await expect(pending).resolves.toMatchObject({ name: 'CCYT Armenia' });
  });

  it('lee los módulos del centro', async () => {
    const pending = api.modules(CENTER_ID);
    const req = http.expectOne(`/api/centers/${CENTER_ID}/modules`);
    expect(req.request.method).toBe('GET');
    req.flush({ centerId: CENTER_ID, modules: [] });
    await expect(pending).resolves.toMatchObject({ centerId: CENTER_ID });
  });

  it('activa un módulo con PUT enviando { enabled }', async () => {
    const pending = api.setModule(CENTER_ID, 'surveys', true);
    const req = http.expectOne(`/api/centers/${CENTER_ID}/modules/surveys`);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ enabled: true });
    req.flush({ centerId: CENTER_ID, modules: [] });
    await expect(pending).resolves.toMatchObject({ centerId: CENTER_ID });
  });
});
