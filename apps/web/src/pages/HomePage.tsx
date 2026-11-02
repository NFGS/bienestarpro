import Banner from '../components/Banner';
import type { ModuleKey, SessionUser } from '../lib/api';
import { useModules } from '../modules/useModules';
import InstallPrompt from '../pwa/InstallPrompt';

type HomeView =
  | 'users'
  | 'audit'
  | 'groups'
  | 'equipment'
  | 'events'
  | 'preferences'
  | 'templates'
  | 'publications'
  | 'surveys'
  | 'meetings'
  | 'centers'
  | 'reports'
  | 'local-ai';

interface Props {
  user: SessionUser;
  onLogout: () => void;
  onNavigate: (view: HomeView) => void;
}

/** Un acceso del inicio: lo ve quien tenga el rol y, si es de un módulo opcional, el centro lo tenga activo. */
interface Shortcut {
  view: HomeView;
  label: string;
  /** Roles que lo ven; sin este campo, todos. */
  roles?: readonly string[];
  /** Módulo opcional al que pertenece (ADR-0019); sin este campo es de núcleo. */
  module?: ModuleKey;
}

const ADMIN_ROLES = ['superadmin', 'coordinacion'];
const EVENTS_ROLES = ['superadmin', 'coordinacion', 'instructor', 'auxiliar'];

const SHORTCUTS: readonly Shortcut[] = [
  { view: 'preferences', label: 'Preferencias' },
  { view: 'publications', label: 'Noticias', module: 'publications' },
  { view: 'surveys', label: 'Encuestas', module: 'surveys' },
  { view: 'meetings', label: 'Reuniones', module: 'meetings' },
  { view: 'reports', label: 'Informes', module: 'reports', roles: ADMIN_ROLES },
  { view: 'local-ai', label: 'IA Local', module: 'local_ai' },
  { view: 'equipment', label: 'Equipos', module: 'equipment', roles: ['superadmin', 'coordinacion', 'auxiliar', 'porteria'] },
  { view: 'events', label: 'Refrigerios', module: 'snacks', roles: EVENTS_ROLES },
  { view: 'groups', label: 'Fichas', roles: EVENTS_ROLES },
  { view: 'templates', label: 'Plantillas', roles: ADMIN_ROLES },
  { view: 'users', label: 'Usuarios', roles: ADMIN_ROLES },
  { view: 'audit', label: 'Auditoría', roles: ADMIN_ROLES },
  // Administración regional de centros y de sus módulos (RF-03, ADR-0019): solo el superadmin.
  { view: 'centers', label: 'Centros', roles: ['superadmin'] },
];

export default function HomePage({ user, onLogout, onNavigate }: Props) {
  const { isEnabled, modules, ready } = useModules();

  const visible = SHORTCUTS.filter(
    (shortcut) =>
      (shortcut.roles === undefined || shortcut.roles.includes(user.role)) &&
      (shortcut.module === undefined || isEnabled(shortcut.module)),
  );
  // Solo se afirma que no hay módulos opcionales si la lista se cargó: con la carga
  // fallida la franja de error ya explica por qué solo se ve el núcleo.
  const noOptionalModules =
    ready && !modules.some((item) => !item.core && item.enabled);

  return (
    <main className="home">
      <header className="home__header">
        <h1>Hola, {user.name}</h1>
        <button className="btn btn--secondary" type="button" onClick={onLogout}>
          Cerrar sesión
        </button>
      </header>

      <InstallPrompt />

      <section className="card">
        <h2>Inicio</h2>
        <p className="muted">
          Sesión activa como <strong>{user.email}</strong> (rol: {user.role}).
        </p>
        {noOptionalModules ? (
          <Banner tone="info">
            <p>
              {user.role === 'superadmin'
                ? 'Aún no hay módulos opcionales activos. Actívalos para cada centro desde «Centros».'
                : 'Tu centro aún no tiene módulos opcionales activos. Pide a tu coordinación que los active.'}
            </p>
          </Banner>
        ) : null}
        <div className="home__actions">
          {visible.map((shortcut) => (
            <button
              key={shortcut.view}
              className="btn btn--secondary"
              type="button"
              onClick={() => onNavigate(shortcut.view)}
            >
              {shortcut.label}
            </button>
          ))}
        </div>
      </section>
    </main>
  );
}
