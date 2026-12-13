import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject, signal, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CentersApi, type CenterRow } from './centers.api';

const LOAD_ERROR = 'No pudimos cargar los centros. Revise su conexión e intente de nuevo.';

/**
 * Centros de la regional (RF-03, ADR-0019). Lista ordenada por nombre y alta de un centro nuevo.
 * Edición y panel de módulos llegan en la siguiente iteración de la fase 2.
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
}
