import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import type { components } from '@bienestarpro/contracts';

export type CenterRow = components['schemas']['CenterResponseDto'];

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
}
