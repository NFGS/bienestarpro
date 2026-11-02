import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import {
  getMyPreferences,
  getPushPublicKey,
  savePushSubscription,
  updateMyPreferences,
} from '../lib/api';

const CHANNELS = [
  { value: 'push', label: 'Notificación push' },
  { value: 'whatsapp', label: 'WhatsApp' },
  { value: 'email', label: 'Correo electrónico' },
];

interface Props {
  token: string;
  onBack: () => void;
}

export default function PreferencesPage({ token, onBack }: Props) {
  const [channels, setChannels] = useState<string[]>([
    'push',
    'whatsapp',
    'email',
  ]);
  const [quietStart, setQuietStart] = useState('');
  const [quietEnd, setQuietEnd] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);

  useEffect(() => {
    getMyPreferences(token)
      .then((prefs) => {
        if (Array.isArray(prefs.channels) && prefs.channels.length > 0) {
          setChannels(prefs.channels);
        }
        setQuietStart(prefs.quietHoursStart ?? '');
        setQuietEnd(prefs.quietHoursEnd ?? '');
      })
      .catch((err: unknown) => {
        setError(
          err instanceof Error ? err.message : 'No se pudieron cargar tus preferencias.',
        );
      })
      .finally(() => setLoading(false));
  }, [token]);

  function toggleChannel(value: string): void {
    setChannels((current) =>
      current.includes(value)
        ? current.filter((item) => item !== value)
        : [...current, value],
    );
  }

  async function handleSave(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      await updateMyPreferences(token, {
        channels,
        ...(quietStart && quietEnd
          ? { quietHoursStart: quietStart, quietHoursEnd: quietEnd }
          : {}),
      });
      setNotice('Preferencias guardadas');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'No se pudieron guardar tus preferencias.',
      );
    } finally {
      setSaving(false);
    }
  }

  async function enablePush(): Promise<void> {
    setPushBusy(true);
    setError(null);
    setNotice(null);
    try {
      if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
        throw new Error('Este navegador no admite notificaciones push.');
      }
      const { publicKey } = await getPushPublicKey(token);
      if (!publicKey) {
        throw new Error('El servidor no tiene configuradas las claves VAPID.');
      }
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') {
        throw new Error('No diste permiso para mostrar notificaciones.');
      }
      const registration = await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey),
      });
      const json = subscription.toJSON();
      if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) {
        throw new Error('El navegador devolvió una suscripción incompleta.');
      }
      await savePushSubscription(token, {
        endpoint: json.endpoint,
        p256dh: json.keys.p256dh,
        auth: json.keys.auth,
        userAgent: navigator.userAgent,
      });
      setNotice('Notificaciones push activadas en este navegador.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo activar push.');
    } finally {
      setPushBusy(false);
    }
  }

  if (loading) {
    return (
      <main className="admin">
        <p className="muted">Cargando preferencias…</p>
      </main>
    );
  }

  return (
    <main className="admin">
      <header className="home__header">
        <h1>Mis preferencias</h1>
        <button className="btn btn--secondary" type="button" onClick={onBack}>
          Volver
        </button>
      </header>

      {error ? (
        <div className="banner banner--error" role="alert">
          {error}
        </div>
      ) : null}
      {notice ? <div className="banner banner--success">{notice}</div> : null}

      <section className="card">
        <h2>Canales de notificación</h2>
        <p className="muted">
          Elige por dónde quieres recibir los avisos. Si un canal falla, el
          sistema intenta el siguiente.
        </p>
        <form onSubmit={handleSave} noValidate>
          {CHANNELS.map((channel) => (
            <label key={channel.value} className="check-row">
              <input
                type="checkbox"
                checked={channels.includes(channel.value)}
                onChange={() => toggleChannel(channel.value)}
              />
              <span>{channel.label}</span>
            </label>
          ))}

          <h2 className="prefs__subtitle">Horario silencioso</h2>
          <p className="muted">
            En este rango no se envían avisos no críticos (se envían apenas
            termine).
          </p>
          <div className="admin__form">
            <div className="field">
              <label htmlFor="quiet-start">Desde</label>
              <input
                id="quiet-start"
                type="time"
                value={quietStart}
                onChange={(event) => setQuietStart(event.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="quiet-end">Hasta</label>
              <input
                id="quiet-end"
                type="time"
                value={quietEnd}
                onChange={(event) => setQuietEnd(event.target.value)}
              />
            </div>
          </div>

          <button className="btn btn--primary" type="submit" disabled={saving}>
            {saving ? 'Guardando…' : 'Guardar preferencias'}
          </button>
        </form>
        <p className="muted">
          El canal push necesita permiso del navegador y una suscripción de este dispositivo.
        </p>
        <button
          className="btn btn--secondary"
          type="button"
          onClick={() => void enablePush()}
          disabled={pushBusy}
        >
          {pushBusy ? 'Activando…' : 'Activar push en este navegador'}
        </button>
      </section>
    </main>
  );
}

function urlBase64ToUint8Array(base64: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, '+').replace(/_/g, '/'));
  const bytes = new Uint8Array(new ArrayBuffer(raw.length));
  for (let index = 0; index < raw.length; index += 1) {
    bytes[index] = raw.charCodeAt(index);
  }
  return bytes;
}
