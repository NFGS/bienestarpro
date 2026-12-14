import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import type { components } from '@bienestarpro/contracts';

export type CenterRow = components['schemas']['CenterResponseDto'];

/**
 * Campos editables de un centro (`PATCH /centers/:id`). El contrato generado (`UpdateCenterDto`)
 * está vacío; el DTO real del API acepta estos tres campos, así que se tipan aquí.
 */
export interface CenterPatch {
  name?: string;
  region?: string;
  /** `null` quita el código; omitirlo lo deja como está. */
  code?: string | null;
}

/** Módulo tal como lo describe el registro del API (`GET /centers/:id/modules`). */
export interface CenterModule {
  key: string;
  name: string;
  core: boolean;
  enabled: boolean;
  available: boolean;
  requires: readonly string[];
  requiredBy: readonly string[];
}

export interface CenterModulesView {
  centerId: string;
  modules: CenterModule[];
}

/** Centros de la regional (RF-03, ADR-0019): solo el superadmin. */
@Injectable({ providedIn: 'root' })
export class CentersApi {
  private readonly http = inject(HttpClient);

  list(): Promise<CenterRow[]> {
    return firstValueFrom(this.http.get<CenterRow[]>('/api/centers'));
  }

  create(name: string): Promise<CenterRow> {
    return firstValueFrom(this.http.post<CenterRow>('/api/centers', { name }));
  }

  update(id: string, patch: CenterPatch): Promise<CenterRow> {
    return firstValueFrom(this.http.patch<CenterRow>(`/api/centers/${id}`, patch));
  }

  modules(id: string): Promise<CenterModulesView> {
    return firstValueFrom(this.http.get<CenterModulesView>(`/api/centers/${id}/modules`));
  }

  setModule(id: string, key: string, enabled: boolean): Promise<CenterModulesView> {
    return firstValueFrom(
      this.http.put<CenterModulesView>(`/api/centers/${id}/modules/${key}`, { enabled }),
    );
  }
}
