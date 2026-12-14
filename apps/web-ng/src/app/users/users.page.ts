import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { SessionService } from '../auth/session.service';
import { CentersApi, type CenterRow } from '../centers/centers.api';
import { UsersApi, type UserRow } from './users.api';

const ROLE_LABELS: Record<string, string> = {
  superadmin: 'Superadministrador',
  coordinacion: 'Coordinación',
  auxiliar: 'Auxiliar',
  instructor: 'Instructor',
  vocero: 'Vocero',
  aprendiz: 'Aprendiz',
  cafeteria: 'Cafetería',
  porteria: 'Portería',
};

/** Roles que puede asignar cada perfil (el API aplica la misma regla). Superadmin asigna todos. */
const COORDINATOR_ROLES = Object.keys(ROLE_LABELS).filter((role) => role !== 'superadmin');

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
 * Usuarios de la regional o del centro (RF-02, CU-02 / CU-45). Lista, alta, edición de nombre,
 * rol y estado. Superadmin además reinicia claves y segundo factor, siempre con motivo.
 */
@Component({
  selector: 'app-users-page',
  imports: [FormsModule],
  templateUrl: './users.page.html',
  styleUrl: './users.page.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UsersPage implements OnInit {
  private readonly api = inject(UsersApi);
  private readonly centersApi = inject(CentersApi);
  private readonly session = inject(SessionService);

  readonly isSuperadmin = computed(() => this.session.session()?.user.role === 'superadmin');
  readonly roleOptions = computed(() => (this.isSuperadmin() ? Object.keys(ROLE_LABELS) : COORDINATOR_ROLES));
  readonly roleLabel = (role: string): string => ROLE_LABELS[role] ?? role;

  readonly users = signal<UserRow[]>([]);
  readonly centers = signal<CenterRow[]>([]);
  readonly loading = signal(true);
  readonly loadError = signal<string | null>(null);
  readonly notice = signal<string | null>(null);

  // Alta
  readonly newDocument = signal('');
  readonly newEmail = signal('');
  readonly newName = signal('');
  readonly newPassword = signal('');
  readonly newRole = signal('aprendiz');
  readonly newCenterId = signal('');
  readonly creating = signal(false);
  readonly createError = signal<string | null>(null);

  // Edición
  readonly selectedId = signal<string | null>(null);
  readonly selected = computed(() => this.users().find((u) => u.id === this.selectedId()) ?? null);
  readonly editName = signal('');
  readonly editRole = signal('');
  readonly editStatus = signal<'activo' | 'inactivo'>('activo');
  readonly saving = signal(false);
  readonly editError = signal<string | null>(null);

  // Reinicios (superadmin)
  readonly resetReason = signal('');
  readonly resetBusy = signal(false);
  readonly resetError = signal<string | null>(null);
  readonly temporaryPassword = signal<string | null>(null);

  async ngOnInit(): Promise<void> {
    await this.load();
    if (this.isSuperadmin()) {
      try {
        this.centers.set(await this.centersApi.list());
      } catch {
        this.centers.set([]);
      }
    }
  }

  async load(): Promise<void> {
    this.loading.set(true);
    this.loadError.set(null);
    try {
      const rows = await this.api.list();
      this.users.set([...rows].sort((a, b) => a.name.localeCompare(b.name, 'es')));
    } catch {
      this.loadError.set('No pudimos cargar los usuarios. Revise su conexión e intente de nuevo.');
    } finally {
      this.loading.set(false);
    }
  }

  async create(event: Event): Promise<void> {
    event.preventDefault();
    if (this.creating()) return;
    this.creating.set(true);
    this.createError.set(null);
    try {
      const created = await this.api.create({
        document: this.newDocument().trim(),
        email: this.newEmail().trim().toLowerCase(),
        name: this.newName().trim(),
        password: this.newPassword(),
        role: this.newRole(),
        ...(this.isSuperadmin() && this.newCenterId() ? { centerId: this.newCenterId() } : {}),
      });
      this.notice.set(`Usuario «${created.name}» creado. Debe cambiar su clave al ingresar.`);
      this.newDocument.set('');
      this.newEmail.set('');
      this.newName.set('');
      this.newPassword.set('');
      await this.load();
    } catch (failure: unknown) {
      this.createError.set(apiMessage(failure, 'No pudimos crear el usuario. Revise los datos e intente de nuevo.'));
    } finally {
      this.creating.set(false);
    }
  }

  select(user: UserRow): void {
    this.selectedId.set(user.id);
    this.editName.set(user.name);
    this.editRole.set(user.role);
    this.editStatus.set(user.status === 'activo' ? 'activo' : 'inactivo');
    this.editError.set(null);
    this.resetError.set(null);
    this.temporaryPassword.set(null);
    this.resetReason.set('');
    this.notice.set(null);
  }

  async saveEdit(event: Event): Promise<void> {
    event.preventDefault();
    const user = this.selected();
    if (!user || this.saving()) return;
    this.saving.set(true);
    this.editError.set(null);
    try {
      const updated = await this.api.update(user.id, {
        name: this.editName().trim(),
        role: this.editRole(),
        status: this.editStatus(),
      });
      this.notice.set(`Datos de «${updated.name}» guardados.`);
      await this.load();
      this.select(updated);
    } catch (failure: unknown) {
      this.editError.set(apiMessage(failure, 'No pudimos guardar los cambios. Intente de nuevo.'));
    } finally {
      this.saving.set(false);
    }
  }

  async resetPassword(): Promise<void> {
    const user = this.selected();
    const reason = this.resetReason().trim();
    if (!user || this.resetBusy()) return;
    if (reason.length < 5) {
      this.resetError.set('Escriba el motivo del reinicio (al menos 5 caracteres).');
      return;
    }
    this.resetBusy.set(true);
    this.resetError.set(null);
    try {
      const result = await this.api.resetPassword(user.id, reason);
      // La clave temporal solo se muestra en esta pantalla y no se guarda en ningún lado.
      this.temporaryPassword.set(result.temporaryPassword);
      this.resetReason.set('');
    } catch (failure: unknown) {
      this.resetError.set(apiMessage(failure, 'No pudimos reiniciar la clave. Intente de nuevo.'));
    } finally {
      this.resetBusy.set(false);
    }
  }

  dismissTemporaryPassword(): void {
    this.temporaryPassword.set(null);
  }

  async resetTotp(): Promise<void> {
    const user = this.selected();
    const reason = this.resetReason().trim();
    if (!user || this.resetBusy()) return;
    if (reason.length < 5) {
      this.resetError.set('Escriba el motivo del reinicio (al menos 5 caracteres).');
      return;
    }
    this.resetBusy.set(true);
    this.resetError.set(null);
    try {
      await this.api.resetTotp(user.id, reason);
      this.notice.set(`Segundo factor de «${user.name}» reiniciado. Deberá configurarlo de nuevo.`);
      this.resetReason.set('');
    } catch (failure: unknown) {
      this.resetError.set(apiMessage(failure, 'No pudimos reiniciar el segundo factor. Intente de nuevo.'));
    } finally {
      this.resetBusy.set(false);
    }
  }
}
