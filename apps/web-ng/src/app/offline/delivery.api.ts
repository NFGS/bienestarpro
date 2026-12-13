import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';

export interface DeliveryPayload {
  method: 'qr' | 'manual';
  qrToken?: string;
  learnerId?: string;
  clientUuid: string;
  reason?: string;
  override?: boolean;
}

/** Entregas de refrigerio (contrato de `POST /events/:id/deliveries`). */
@Injectable({ providedIn: 'root' })
export class DeliveryApi {
  private readonly http = inject(HttpClient);

  register(eventId: string, payload: DeliveryPayload): Promise<unknown> {
    return firstValueFrom(this.http.post(`/api/events/${eventId}/deliveries`, payload));
  }
}
