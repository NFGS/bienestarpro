import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CentersApi, type CenterModule, type CenterRow } from './centers.api';

const LOAD_ERROR = 'No pudimos cargar los centros. Revise su conexión e intente de nuevo.';
const MODULES_ERROR = 'No pudimos cargar los módulos del centro. Intente de nuevo.';

/** Mensaje del API (campo `message`, texto o lista) o un texto de respaldo. */
function apiMessage(failure: unknown, fallback: string): string {
  if (failure instanceof HttpErrorResponse && failure.error && typeof failure.error === 'object') {
    const message = (failure.error as { message?: unknown }).message;
    if (typeof message === 'string') return message;
    if (Array.isArray(message) && message.every((item) => typeof item === 'string')) {
      return message.join(' ');
    }
  }
  return fallback;
}

/**
 * Centros de la regional (RF-03, ADR-0019). Lista ordenada por nombre, alta, edición de datos y
 * activación de módulos por centro. Los módulos del núcleo no se pueden desactivar y las
 * dependencias las valida el API (un 409 trae el motivo en `message`).
 */
@Component({
  selector: 'app-centers-page',
  imports: [FormsModule],
  templateUrl: './centers.page.html',
  styleUrl: './centers.page.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CentersPage implements OnInit {
  private readonly api = inject(CentersApi);

  readonly centers = signal<CenterRow[]>([]);
  readonly loading = signal(true);
  readonly loadError = signal<string | null>(null);

  readonly newName = signal('');
  readonly saving = signal(false);
  readonly formError = signal<string | null>(null);
  readonly notice = signal<string | null>(null);

  readonly selectedId = signal<string | null>(null);
  readonly selected = computed(() => this.centers().find((c) => c.id === this.selectedId()) ?? null);

  readonly editName = signal('');
  readonly editRegion = signal('');
  readonly editCode = signal('');
  readonly editing = signal(false);
  readonly editError = signal<string | null>(null);

  readonly modules = signal<CenterModule[]>([]);
  readonly modulesLoading = signal(false);
  readonly modulesError = signal<string | null>(null);
  readonly togglingKey = signal<string | null>(null);
  readonly moduleError = signal<string | null>(null);

  async ngOnInit(): Promise<void> {
    await this.load();
  }

  async load(): Promise<void> {
    this.loading.set(true);
    this.loadError.set(null);
    try {
      const rows = await this.api.list();
      this.centers.set([...rows].sort((a, b) => a.name.localeCompare(b.name, 'es')));
    } catch {
      this.loadError.set(LOAD_ERROR);
    } finally {
      this.loading.set(false);
    }
  }

  async create(event: Event): Promise<void> {
    event.preventDefault();
    const name = this.newName().trim();
    if (name.length < 2) {
      this.formError.set('El nombre del centro debe tener al menos 2 caracteres.');
      return;
    }
    if (this.saving()) return;
    this.saving.set(true);
    this.formError.set(null);
    try {
      const created = await this.api.create(name);
      this.newName.set('');
      this.notice.set(`Centro «${created.name}» creado.`);
      await this.load();
    } catch (failure: unknown) {
      this.formError.set(
        failure instanceof HttpErrorResponse && failure.status === 400
          ? 'Revise el nombre del centro e intente de nuevo.'
          : 'No pudimos crear el centro. Intente de nuevo.',
      );
    } finally {
      this.saving.set(false);
    }
  }

  /** Abre el panel de un centro: carga sus datos en el formulario y sus módulos. */
  async select(center: CenterRow): Promise<void> {
    this.selectedId.set(center.id);
    this.editName.set(center.name);
    this.editRegion.set(center.region);
    this.editCode.set(center.code ?? '');
    this.editError.set(null);
    this.notice.set(null);
    this.moduleError.set(null);
    await this.loadModules(center.id);
  }

  async saveEdit(event: Event): Promise<void> {
    event.preventDefault();
    const center = this.selected();
    if (!center || this.editing()) return;
    const name = this.editName().trim();
    if (name.length < 3) {
      this.editError.set('El nombre del centro debe tener al menos 3 caracteres.');
      return;
    }
    const code = this.editCode().trim();
    this.editing.set(true);
    this.editError.set(null);
    try {
      const updated = await this.api.update(center.id, {
        name,
        region: this.editRegion().trim(),
        code: code === '' ? null : code,
      });
      this.notice.set(`Datos de «${updated.name}» guardados.`);
      await this.load();
    } catch (failure: unknown) {
      this.editError.set(apiMessage(failure, 'No pudimos guardar los cambios. Intente de nuevo.'));
    } finally {
      this.editing.set(false);
    }
  }

  async toggle(module: CenterModule): Promise<void> {
    const center = this.selected();
    if (!center || this.togglingKey() || module.core) return;
    this.togglingKey.set(module.key);
    this.moduleError.set(null);
    try {
      const view = await this.api.setModule(center.id, module.key, !module.enabled);
      this.modules.set(view.modules);
    } catch (failure: unknown) {
      this.moduleError.set(
        apiMessage(failure, `No pudimos cambiar «${module.name}». Intente de nuevo.`),
      );
    } finally {
      this.togglingKey.set(null);
    }
  }

  private async loadModules(centerId: string): Promise<void> {
    this.modulesLoading.set(true);
    this.modulesError.set(null);
    try {
      const view = await this.api.modules(centerId);
      this.modules.set(view.modules);
    } catch {
      this.modules.set([]);
      this.modulesError.set(MODULES_ERROR);
    } finally {
      this.modulesLoading.set(false);
    }
  }
}
