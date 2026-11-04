import { useCallback, useEffect, useRef, useState } from 'react';
import ChangePasswordPage from './auth/ChangePasswordPage';
import SessionExpiredDialog from './auth/SessionExpiredDialog';
import {
  adoptSession,
  clearLocalSession,
  endSession,
  expireLocalSession,
  onRemoteSignOut,
  restoreSession,
} from './auth/session';
import type { Session } from './auth/session';
import { onAccessTokenChange } from './auth/token-store';
import {
  onPasswordChangeRequired,
  onSessionExpired,
} from './auth/session-events';
import { useIdleLogout } from './auth/useIdleLogout';
import { useHashView } from './router/useHashView';
import type { ModuleKey, SessionResponse } from './lib/api';
import ModuleDisabledNotice from './modules/ModuleDisabledNotice';
import ModulesProvider from './modules/ModulesProvider';
import { moduleNameFromMessage } from './modules/module-names';
import { useModules } from './modules/useModules';
import AuditPage from './pages/AuditPage';
import CentersPage from './pages/CentersPage';
import DeliveryPage from './pages/DeliveryPage';
import EventDetailPage from './pages/EventDetailPage';
import EquipmentPage from './pages/EquipmentPage';
import EventsPage from './pages/EventsPage';
import ForgotPasswordPage from './pages/ForgotPasswordPage';
import GroupDetailPage from './pages/GroupDetailPage';
import GroupsPage from './pages/GroupsPage';
import HomePage from './pages/HomePage';
import InvitedMeetingsPage from './pages/InvitedMeetingsPage';
import LocalAiPage from './pages/LocalAiPage';
import LoginPage from './pages/LoginPage';
import MeetingDetailPage from './pages/MeetingDetailPage';
import MeetingsPage from './pages/MeetingsPage';
import PreferencesPage from './pages/PreferencesPage';
import PublicationsPage from './pages/PublicationsPage';
import ReportsPage from './pages/ReportsPage';
import ResetPasswordPage from './pages/ResetPasswordPage';
import SurveyAnswerPage from './pages/SurveyAnswerPage';
import SurveysPage from './pages/SurveysPage';
import TemplatesPage from './pages/TemplatesPage';
import UsersPage from './pages/UsersPage';

type View =
  | 'home'
  | 'users'
  | 'audit'
  | 'groups'
  | 'group-detail'
  | 'equipment'
  | 'events'
  | 'event-detail'
  | 'delivery'
  | 'preferences'
  | 'templates'
  | 'publications'
  | 'surveys'
  | 'meetings'
  | 'meeting-detail'
  | 'centers'
  | 'reports'
  | 'local-ai';

const HASHES: Partial<Record<View, string>> = {
  home: '/inicio',
  users: '/usuarios',
  audit: '/auditoria',
  groups: '/fichas',
  'group-detail': '/fichas/detalle',
  equipment: '/equipos',
  events: '/refrigerios',
  'event-detail': '/refrigerios/detalle',
  delivery: '/refrigerios/entrega',
  preferences: '/preferencias',
  templates: '/plantillas',
  publications: '/noticias',
  surveys: '/encuestas',
  meetings: '/reuniones',
  'meeting-detail': '/reuniones/detalle',
  centers: '/centros',
  reports: '/informes',
  'local-ai': '/ia-local',
};
const VIEW_BY_HASH = new Map(
  Object.entries(HASHES).map(([view, hash]) => [hash, view as View]),
);
const DETAIL_ROUTES: { prefix: string; view: View }[] = [
  { prefix: '/fichas/detalle/', view: 'group-detail' },
  { prefix: '/refrigerios/detalle/', view: 'event-detail' },
  { prefix: '/refrigerios/entrega/', view: 'delivery' },
  { prefix: '/reuniones/detalle/', view: 'meeting-detail' },
];
const detailIdFromHash = (hash: string): string | null => {
  const clean = hash.replace(/^#/, '');
  for (const route of DETAIL_ROUTES) {
    if (clean.startsWith(route.prefix)) {
      const id = clean.slice(route.prefix.length).split('/')[0];
      return id ? decodeURIComponent(id) : null;
    }
  }
  return null;
};
const parseView = (hash: string): View | null => {
  const clean = hash.replace(/^#/, '');
  const detail = DETAIL_ROUTES.find((route) => clean.startsWith(route.prefix));
  return detail?.view ?? VIEW_BY_HASH.get(clean) ?? null;
};
const formatView = (view: View): string => HASHES[view] ?? '/inicio';

const MANAGER_ROLES = ['superadmin', 'coordinacion'];

/**
 * Vistas que pertenecen por completo a un módulo opcional (ADR-0019). Con el módulo inactivo
 * (lo diga la lista de módulos o un 403 MODULE_DISABLED) la vista se reemplaza por el aviso.
 * Las vistas de núcleo no figuran aquí.
 */
const MODULE_OF_VIEW: Partial<Record<View, ModuleKey>> = {
  publications: 'publications',
  surveys: 'surveys',
  meetings: 'meetings',
  'meeting-detail': 'meetings',
  equipment: 'equipment',
  events: 'snacks',
  'event-detail': 'snacks',
  delivery: 'snacks',
  reports: 'reports',
  'local-ai': 'local_ai',
};

function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [booting, setBooting] = useState(true);
  const [expired, setExpired] = useState(false);
  // Remonta la vista solo cuando entra otra persona; la misma conserva borradores (ADR-0021).
  const [epoch, setEpoch] = useState(0);
  const lastUserId = useRef<string | null>(null);

  // El cliente puede renovar el token por su cuenta (401 → refresh): la sesión visible se entera.
  useEffect(
    () =>
      onAccessTokenChange((token) => {
        setSession((current) =>
          current && token ? { ...current, accessToken: token } : current,
        );
      }),
    [],
  );

  // La renovación falló (cookie vencida o revocada): se conserva la vista montada y se pide
  // volver a ingresar. La sesión NO se anula aquí (ADR-0021 §Web.4).
  useEffect(
    () =>
      onSessionExpired(() => {
        void expireLocalSession();
        setExpired(true);
      }),
    [],
  );

  useEffect(
    () =>
      onPasswordChangeRequired(() => {
        setSession((current) =>
          current ? { ...current, mustChangePassword: true } : current,
        );
      }),
    [],
  );

  // Otra pestaña cerró o agotó la sesión.
  useEffect(
    () =>
      onRemoteSignOut((reason) => {
        if (reason === 'expired') {
          void clearLocalSession();
          setExpired(true);
          return;
        }
        void clearLocalSession();
        lastUserId.current = null;
        setSession(null);
        setExpired(false);
      }),
    [],
  );

  // Al abrir o recargar se recupera la sesión con la cookie httpOnly; el token nunca se persiste.
  useEffect(() => {
    let active = true;
    void restoreSession().then((restored) => {
      if (!active) {
        return;
      }
      if (restored) {
        lastUserId.current = restored.user.id;
        setSession(restored);
      } else {
        setExpired(false);
      }
      setBooting(false);
    });
    return () => {
      active = false;
    };
  }, []);

  const adopt = useCallback((result: SessionResponse) => {
    const next = adoptSession(result);
    const differentPerson =
      lastUserId.current !== null && lastUserId.current !== next.user.id;
    lastUserId.current = next.user.id;
    setSession(next);
    setExpired(false);
    if (differentPerson) {
      window.location.hash = '/inicio';
      setEpoch((current) => current + 1);
    }
  }, []);

  const logout = useCallback(async () => {
    lastUserId.current = null;
    setSession(null);
    setExpired(false);
    await endSession();
  }, []);

  const idleSeconds =
    session !== null && !expired && session.sharedDevice
      ? session.idleTimeoutSeconds
      : null;
  const { warning: idleWarning, stay } = useIdleLogout({
    timeoutSeconds: idleSeconds,
    onExpire: () => {
      void logout();
    },
  });

  const publicPath = window.location.pathname;
  if (publicPath === '/forgot-password') {
    return <ForgotPasswordPage />;
  }
  if (publicPath === '/reset-password') {
    return <ResetPasswordPage />;
  }

  if (booting) {
    return (
      <main className="auth">
        <div className="auth__card card">
          <p role="status">Restaurando tu sesión…</p>
        </div>
      </main>
    );
  }

  if (!session) {
    return <LoginPage onAuthenticated={adopt} />;
  }

  if (session.mustChangePassword) {
    return (
      <ChangePasswordPage
        session={session}
        onChanged={adopt}
        onSignOut={logout}
      />
    );
  }

  return (
    <ModulesProvider token={session.accessToken}>
      <Views key={epoch} session={session} onLogout={logout} />

      {idleWarning && !expired ? (
        <div
          className="modal"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="idle-title"
        >
          <div className="modal__card card">
            <h2 id="idle-title">¿Sigues ahí?</h2>
            <p className="muted">
              Tu sesión se cerrará en 1 minuto por inactividad. Si quieres
              continuar, elige «Seguir aquí».
            </p>
            <button
              className="btn btn--primary modal__actions"
              type="button"
              onClick={stay}
            >
              Seguir aquí
            </button>
          </div>
        </div>
      ) : null}

      {expired ? (
        <SessionExpiredDialog onAuthenticated={adopt} onSignOut={logout} />
      ) : null}
    </ModulesProvider>
  );
}

interface ViewsProps {
  session: Session;
  onLogout: () => void;
}

/** Vista actual de la aplicación (sin router). Vive dentro de `ModulesProvider`. */
function Views({ session, onLogout }: ViewsProps) {
  const [view, setView] = useHashView<View>('home', parseView, formatView);
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
  const [selectedMeetingId, setSelectedMeetingId] = useState<string | null>(null);
  const modules = useModules();

  // Los enlaces profundos traen el id en la URL.
  useEffect(() => {
    const id = detailIdFromHash(window.location.hash);
    if (!id) return;
    queueMicrotask(() => {
      if (view === 'group-detail') setSelectedGroupId(id);
      if (view === 'event-detail' || view === 'delivery') setSelectedEventId(id);
      if (view === 'meeting-detail') setSelectedMeetingId(id);
    });
  }, [view]);

  // Una vista de detalle sin id (ni en estado ni en la URL) vuelve a su lista.
  useEffect(() => {
    const hashId = detailIdFromHash(window.location.hash);
    if (view === 'group-detail' && !selectedGroupId && !hashId) queueMicrotask(() => setView('groups'));
    if (view === 'event-detail' && !selectedEventId && !hashId) queueMicrotask(() => setView('events'));
    if (view === 'delivery' && !selectedEventId && !hashId) queueMicrotask(() => setView('events'));
    if (view === 'meeting-detail' && !selectedMeetingId && !hashId) queueMicrotask(() => setView('meetings'));
  }, [view, selectedGroupId, selectedEventId, selectedMeetingId, setView]);

  useEffect(() => {
    const labels: Record<View, string> = {
      home: 'Inicio', users: 'Usuarios', audit: 'Auditoría', groups: 'Fichas',
      'group-detail': 'Detalle de ficha', equipment: 'Equipos', events: 'Refrigerios',
      'event-detail': 'Detalle del evento', delivery: 'Entrega', preferences: 'Preferencias',
      templates: 'Plantillas', publications: 'Noticias', surveys: 'Encuestas',
      meetings: 'Reuniones', 'meeting-detail': 'Detalle de reunión', centers: 'Centros',
      reports: 'Informes', 'local-ai': 'IA Local',
    };
    document.title = `${labels[view]} · BienestarPro`;
    const heading = document.querySelector<HTMLElement>('main h1');
    if (heading) {
      heading.tabIndex = -1;
      heading.focus();
    }
  }, [view]);

  // Un módulo inactivo no deja la pantalla rota: se muestra el aviso en su lugar.
  const gatedModule = MODULE_OF_VIEW[view];
  if (
    gatedModule !== undefined &&
    (modules.disabledModule?.key === gatedModule ||
      (modules.ready && !modules.isEnabled(gatedModule)))
  ) {
    return (
      <ModuleDisabledNotice
        moduleName={
          modules.nameOf(gatedModule) ??
          (modules.disabledModule
            ? moduleNameFromMessage(modules.disabledModule.message)
            : null)
        }
        onBack={() => {
          modules.dismissDisabledModule();
          setView('home');
        }}
      />
    );
  }

  if (view === 'users') {
    return <UsersPage token={session.accessToken} onBack={() => setView('home')} />;
  }

  if (view === 'audit') {
    return <AuditPage token={session.accessToken} onBack={() => setView('home')} />;
  }

  if (view === 'groups') {
    return (
      <GroupsPage
        token={session.accessToken}
        onBack={() => setView('home')}
        onOpen={(groupId) => {
          setSelectedGroupId(groupId);
          window.location.hash = `/fichas/detalle/${encodeURIComponent(groupId)}`;
        }}
      />
    );
  }

  if (view === 'group-detail' && selectedGroupId) {
    return (
      <GroupDetailPage
        token={session.accessToken}
        role={session.user.role}
        groupId={selectedGroupId}
        onBack={() => setView('groups')}
      />
    );
  }

  if (view === 'equipment') {
    return (
      <EquipmentPage
        token={session.accessToken}
        role={session.user.role}
        onBack={() => setView('home')}
        onSignOut={onLogout}
      />
    );
  }

  if (view === 'events') {
    return (
      <EventsPage
        token={session.accessToken}
        onBack={() => setView('home')}
        onOpen={(eventId) => {
          setSelectedEventId(eventId);
          window.location.hash = `/refrigerios/detalle/${encodeURIComponent(eventId)}`;
        }}
      />
    );
  }

  if (view === 'event-detail' && selectedEventId) {
    return (
      <EventDetailPage
        token={session.accessToken}
        role={session.user.role}
        eventId={selectedEventId}
        onBack={() => setView('events')}
        onDeliver={(eventId) => {
          setSelectedEventId(eventId);
          window.location.hash = `/refrigerios/entrega/${encodeURIComponent(eventId)}`;
        }}
      />
    );
  }

  if (view === 'delivery' && selectedEventId) {
    return (
      <DeliveryPage
        token={session.accessToken}
        eventId={selectedEventId}
        onBack={() => {
          if (selectedEventId) window.location.hash = `/refrigerios/detalle/${encodeURIComponent(selectedEventId)}`;
          else setView('events');
        }}
      />
    );
  }

  if (view === 'preferences') {
    return (
      <PreferencesPage
        token={session.accessToken}
        onBack={() => setView('home')}
      />
    );
  }

  if (view === 'templates') {
    return (
      <TemplatesPage
        token={session.accessToken}
        onBack={() => setView('home')}
      />
    );
  }

  if (view === 'publications') {
    return (
      <PublicationsPage
        token={session.accessToken}
        role={session.user.role}
        onBack={() => setView('home')}
      />
    );
  }

  if (view === 'surveys') {
    return MANAGER_ROLES.includes(session.user.role) ? (
      <SurveysPage
        token={session.accessToken}
        onBack={() => setView('home')}
      />
    ) : (
      <SurveyAnswerPage
        token={session.accessToken}
        onBack={() => setView('home')}
      />
    );
  }

  if (view === 'meetings') {
    return MANAGER_ROLES.includes(session.user.role) ? (
      <MeetingsPage
        token={session.accessToken}
        onBack={() => setView('home')}
        onOpen={(meetingId) => {
          setSelectedMeetingId(meetingId);
          window.location.hash = `/reuniones/detalle/${encodeURIComponent(meetingId)}`;
        }}
      />
    ) : (
      <InvitedMeetingsPage
        token={session.accessToken}
        onBack={() => setView('home')}
        onOpen={(meetingId) => {
          setSelectedMeetingId(meetingId);
          window.location.hash = `/reuniones/detalle/${encodeURIComponent(meetingId)}`;
        }}
      />
    );
  }

  if (view === 'meeting-detail' && selectedMeetingId) {
    return (
      <MeetingDetailPage
        token={session.accessToken}
        role={session.user.role}
        meetingId={selectedMeetingId}
        onBack={() => setView('meetings')}
      />
    );
  }

  if (view === 'centers' && session.user.role === 'superadmin') {
    return (
      <CentersPage token={session.accessToken} onBack={() => setView('home')} />
    );
  }

  if (view === 'reports' && MANAGER_ROLES.includes(session.user.role)) {
    return (
      <ReportsPage
        token={session.accessToken}
        onBack={() => setView('home')}
      />
    );
  }

  if (view === 'local-ai') {
    return (
      <LocalAiPage
        token={session.accessToken}
        role={session.user.role}
        onBack={() => setView('home')}
      />
    );
  }

  return (
    <HomePage
      user={session.user}
      onNavigate={(next) => setView(next)}
      onLogout={onLogout}
    />
  );
}

export default App;
