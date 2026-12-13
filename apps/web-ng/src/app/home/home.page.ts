import { ChangeDetectionStrategy, Component, computed, inject, OnInit } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { SessionService } from '../auth/session.service';
import { ModulesService } from '../modules/modules.service';

const ADMIN_ROLES = ['superadmin', 'coordinacion'];

/**
 * Inicio (Fase 2). Muestra la sesión, los módulos del centro y qué pantallas ya están migradas.
 * Los accesos se agregan a medida que cada pantalla pase sus pruebas (ADR-0023).
 */
@Component({
  selector: 'app-home-page',
  imports: [RouterLink],
  templateUrl: './home.page.html',
  styleUrl: './home.page.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HomePage implements OnInit {
  private readonly sessionService = inject(SessionService);
  private readonly modulesService = inject(ModulesService);
  private readonly router = inject(Router);

  readonly session = this.sessionService.session;
  readonly modules = this.modulesService.modules;
  readonly modulesLoaded = this.modulesService.loaded;
  readonly modulesError = this.modulesService.error;

  readonly optionalActive = computed(() => this.modules().filter((m) => !m.core && m.enabled));
  readonly noOptionalModules = computed(
    () => this.modulesLoaded() && this.optionalActive().length === 0,
  );
  readonly isSuperadmin = computed(() => this.session()?.user.role === 'superadmin');
  readonly isAdmin = computed(() => ADMIN_ROLES.includes(this.session()?.user.role ?? ''));

  ngOnInit(): void {
    if (!this.modulesLoaded()) {
      void this.modulesService.load();
    }
  }

  retryModules(): void {
    void this.modulesService.load();
  }

  async signOut(): Promise<void> {
    await this.sessionService.signOut();
    await this.router.navigateByUrl('/ingresar');
  }
}
