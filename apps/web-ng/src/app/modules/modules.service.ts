import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import type { MyModule, MyModulesResponse, ModuleKey } from '@bienestarpro/contracts';

/** Módulos del centro de la sesión (ADR-0019). Se cargan una vez al entrar. */
@Injectable({ providedIn: 'root' })
export class ModulesService {
  private readonly http = inject(HttpClient);

  private readonly state = signal<MyModulesResponse | null>(null);
  private readonly failed = signal(false);
  readonly modules = computed<readonly MyModule[]>(() => this.state()?.modules ?? []);
  readonly loaded = computed(() => this.state() !== null);
  readonly error = this.failed.asReadonly();

  async load(): Promise<void> {
    try {
      this.state.set(await firstValueFrom(this.http.get<MyModulesResponse>('/api/me/modules')));
      this.failed.set(false);
    } catch {
      this.failed.set(true);
    }
  }

  isEnabled(key: ModuleKey): boolean {
    return this.modules().some((item) => item.key === key && item.enabled);
  }

  clear(): void {
    this.state.set(null);
    this.failed.set(false);
  }
}
