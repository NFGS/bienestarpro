import { useCallback, useEffect, useState } from 'react';
import { useIdleLogout } from '../auth/useIdleLogout';
import HistoryPanel from './equipment/HistoryPanel';
import KioskPanel from './equipment/KioskPanel';
import VisitorsPanel from './equipment/VisitorsPanel';
import type { FormEvent } from 'react';
import {
  changeEquipmentOwner,
  createEquipment,
  createEquipmentLoan,
  listEquipment,
  listEquipmentLoans,
  returnEquipmentLoan,
  updateEquipmentStatus,
} from '../lib/api';
import type { EquipmentLoanRow, EquipmentRow } from '../lib/api';
import { describeError } from '../lib/errors';

interface Props {
  token: string;
  role: string;
  onBack: () => void;
  onSignOut?: () => void | Promise<void>;
}

const MANAGE_ROLES = ['superadmin', 'coordinacion', 'porteria'];

/** M3: inventario y préstamos de equipos portátiles desde portería. */
export default function EquipmentPage({ token, role, onBack, onSignOut }: Props) {
  useIdleLogout({
    timeoutSeconds: role === 'porteria' ? 600 : null,
    onExpire: () => void onSignOut?.(),
  });
  const canManage = MANAGE_ROLES.includes(role);
  const [items, setItems] = useState<EquipmentRow[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [loans, setLoans] = useState<EquipmentLoanRow[]>([]);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [serial, setSerial] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [ownerDocument, setOwnerDocument] = useState('');
  const [selected, setSelected] = useState<EquipmentRow | null>(null);
  const [ownerEditing, setOwnerEditing] = useState<EquipmentRow | null>(null);
  const [newOwnerName, setNewOwnerName] = useState('');
  const [newOwnerDocument, setNewOwnerDocument] = useState('');
  const [ownerReason, setOwnerReason] = useState('');
  const [borrowerName, setBorrowerName] = useState('');
  const [borrowerDocument, setBorrowerDocument] = useState('');
  const [borrowerType, setBorrowerType] =
    useState<'aprendiz' | 'instructor' | 'funcionario' | 'visitante'>('aprendiz');
  const [dueAt, setDueAt] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async (): Promise<void> => {
    try {
      const [inventory, history] = await Promise.all([
        listEquipment(token, { limit: 50 }),
        listEquipmentLoans(token),
      ]);
      setItems(inventory);
      setHasMore(inventory.length === 50);
      setLoans(history);
    } catch (err) {
      setError(describeError(err, 'No se pudo cargar el inventario.'));
    }
  }, [token]);

  const loadMore = useCallback(async () => {
    try {
      const next = await listEquipment(token, { limit: 50, offset: items.length });
      setItems((current) => [...current, ...next]);
      setHasMore(next.length === 50);
    } catch (err) {
      setError(describeError(err, 'No se pudo cargar más inventario.'));
    }
  }, [token, items.length]);

  useEffect(() => {
    queueMicrotask(() => void load());
  }, [load]);

  async function handleCreate(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await createEquipment(token, {
        code,
        name,
        ...(description ? { description } : {}),
        ...(serial ? { serial } : {}),
        ...(ownerName ? { ownerName } : {}),
        ...(ownerDocument ? { ownerDocument } : {}),
        ...(ownerName || ownerDocument ? { ownerType: 'aprendiz' as const } : {}),
      });
      setNotice(`Equipo «${name}» agregado al inventario.`);
      setCode('');
      setName('');
      setDescription('');
      setSerial('');
      setOwnerName('');
      setOwnerDocument('');
      await load();
    } catch (err) {
      setError(describeError(err, 'No se pudo crear el equipo.'));
    } finally {
      setBusy(false);
    }
  }

  async function handleLoan(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!selected) return;
    setError(null);
    setBusy(true);
    try {
      await createEquipmentLoan(token, selected.id, {
        borrowerName,
        borrowerDocument,
        borrowerType,
        ...(dueAt ? { dueAt: new Date(dueAt).toISOString() } : {}),
      });
      setNotice(`Préstamo registrado para ${borrowerName}.`);
      setSelected(null);
      setBorrowerName('');
      setBorrowerDocument('');
      setDueAt('');
      await load();
    } catch (err) {
      setError(describeError(err, 'No se pudo registrar el préstamo.'));
    } finally {
      setBusy(false);
    }
  }

  async function handleReturn(loanId: string): Promise<void> {
    setError(null);
    setBusy(true);
    try {
      await returnEquipmentLoan(token, loanId);
      setNotice('Devolución registrada.');
      await load();
    } catch (err) {
      setError(describeError(err, 'No se pudo registrar la devolución.'));
    } finally {
      setBusy(false);
    }
  }

  async function handleOwnerChange(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!ownerEditing) return;
    setError(null);
    setBusy(true);
    try {
      await changeEquipmentOwner(token, ownerEditing.id, {
        ownerName: newOwnerName,
        ownerDocument: newOwnerDocument,
        ownerType: 'funcionario',
        reason: ownerReason,
      });
      setNotice('Propietario actualizado y auditado.');
      setOwnerEditing(null);
      setNewOwnerName('');
      setNewOwnerDocument('');
      setOwnerReason('');
      await load();
    } catch (err) {
      setError(describeError(err, 'No se pudo cambiar el propietario.'));
    } finally {
      setBusy(false);
    }
  }

  async function handleStatus(
    item: EquipmentRow,
    status: 'disponible' | 'mantenimiento' | 'baja',
  ): Promise<void> {
    setError(null);
    try {
      await updateEquipmentStatus(token, item.id, status);
      await load();
    } catch (err) {
      setError(describeError(err, 'No se pudo cambiar el estado.'));
    }
  }

  return (
    <main className="admin">
      <header className="home__header">
        <h1>Equipos portátiles</h1>
        <button className="btn btn--secondary" type="button" onClick={onBack}>
          Volver
        </button>
      </header>

      {error ? <div className="banner banner--error" role="alert">{error}</div> : null}
      {notice ? <div className="banner banner--success">{notice}</div> : null}

      {canManage ? (
        <section className="card">
          <h2>Agregar equipo</h2>
          <form className="admin__form" onSubmit={handleCreate} noValidate>
            <div className="field">
              <label htmlFor="equipment-code">Código</label>
              <input id="equipment-code" value={code} onChange={(e) => setCode(e.target.value)} required minLength={2} />
            </div>
            <div className="field">
              <label htmlFor="equipment-name">Nombre</label>
              <input id="equipment-name" value={name} onChange={(e) => setName(e.target.value)} required minLength={3} />
            </div>
            <div className="field">
              <label htmlFor="equipment-description">Descripción</label>
              <input id="equipment-description" value={description} onChange={(e) => setDescription(e.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="equipment-serial">Serial</label>
              <input id="equipment-serial" value={serial} onChange={(e) => setSerial(e.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="equipment-owner">Propietario</label>
              <input id="equipment-owner" value={ownerName} onChange={(e) => setOwnerName(e.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="equipment-owner-document">Documento del propietario</label>
              <input id="equipment-owner-document" value={ownerDocument} onChange={(e) => setOwnerDocument(e.target.value)} />
            </div>
            <button className="btn btn--primary" type="submit" disabled={busy}>
              Agregar
            </button>
          </form>
        </section>
      ) : null}

      <section className="card">
        <h2>Inventario ({items.length})</h2>
        {items.length === 0 ? <p className="muted">No hay equipos registrados.</p> : (
          <ul className="ai-documents">
            {items.map((item) => (
              <li key={item.id}>
                <div>
                  <strong>{item.code} · {item.name}</strong>
                  <span className="muted"> · {item.status}</span>
                  {item.loan ? (
                    <div className="muted">
                      Prestado a {item.loan.borrowerName} ({item.loan.borrowerDocument})
                      {item.loan.overdue ? ' · vencido' : ''}
                    </div>
                  ) : null}
                </div>
                {canManage ? (
                  <div className="admin__actions">
                    {item.status === 'disponible' ? (
                      <button className="btn btn--secondary btn--small" type="button" onClick={() => setSelected(item)}>
                        Prestar
                      </button>
                    ) : null}
                    {item.loan ? (
                      <button className="btn btn--secondary btn--small" type="button" onClick={() => void handleReturn(item.loan!.id)}>
                        Devolver
                      </button>
                    ) : null}
                    {item.status !== 'baja' ? (
                      <button className="btn btn--secondary btn--small" type="button" onClick={() => void handleStatus(item, item.status === 'mantenimiento' ? 'disponible' : 'mantenimiento')}>
                        {item.status === 'mantenimiento' ? 'Habilitar' : 'Mantenimiento'}
                      </button>
                    ) : null}
                    <button className="btn btn--secondary btn--small" type="button" onClick={() => setOwnerEditing(item)}>
                      Propietario
                    </button>
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>

      {ownerEditing ? (
        <section className="card">
          <h2>Cambiar propietario de {ownerEditing.code}</h2>
          <form onSubmit={handleOwnerChange} noValidate>
            <div className="field">
              <label htmlFor="owner-name">Nuevo propietario</label>
              <input id="owner-name" value={newOwnerName} onChange={(e) => setNewOwnerName(e.target.value)} required />
            </div>
            <div className="field">
              <label htmlFor="owner-document">Documento</label>
              <input id="owner-document" value={newOwnerDocument} onChange={(e) => setNewOwnerDocument(e.target.value)} required />
            </div>
            <div className="field">
              <label htmlFor="owner-reason">Motivo</label>
              <input id="owner-reason" value={ownerReason} onChange={(e) => setOwnerReason(e.target.value)} required minLength={5} />
            </div>
            <button className="btn btn--primary" type="submit" disabled={busy}>Guardar propietario</button>
            <button className="btn btn--secondary" type="button" onClick={() => setOwnerEditing(null)}>Cancelar</button>
          </form>
        </section>
      ) : null}

      {selected ? (
        <section className="card">
          <h2>Prestar {selected.code}</h2>
          <form onSubmit={handleLoan} noValidate>
            <div className="field">
              <label htmlFor="loan-name">Nombre del prestatario</label>
              <input id="loan-name" value={borrowerName} onChange={(e) => setBorrowerName(e.target.value)} required />
            </div>
            <div className="field">
              <label htmlFor="loan-document">Documento del prestatario</label>
              <input id="loan-document" value={borrowerDocument} onChange={(e) => setBorrowerDocument(e.target.value)} required />
            </div>
            <div className="field">
              <label htmlFor="loan-type">Tipo</label>
              <select id="loan-type" value={borrowerType} onChange={(e) => setBorrowerType(e.target.value as typeof borrowerType)}>
                <option value="aprendiz">Aprendiz</option>
                <option value="instructor">Instructor</option>
                <option value="funcionario">Funcionario</option>
                <option value="visitante">Visitante</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="loan-due">Devolución esperada (opcional)</label>
              <input id="loan-due" type="datetime-local" value={dueAt} onChange={(e) => setDueAt(e.target.value)} />
            </div>
            <button className="btn btn--primary" type="submit" disabled={busy}>Registrar préstamo</button>
            <button className="btn btn--secondary" type="button" onClick={() => setSelected(null)}>Cancelar</button>
          </form>
        </section>
      ) : null}

      {canManage ? <KioskPanel token={token} /> : null}
      {canManage ? <VisitorsPanel token={token} /> : null}
      {canManage ? <HistoryPanel token={token} /> : null}

      <section className="card">
        <h2>Historial reciente ({loans.length})</h2>
        {loans.length === 0 ? <p className="muted">Aún no hay préstamos.</p> : (
          <ul className="ai-documents">
            {loans.map((loan) => (
              <li key={loan.id}>
                <div>
                  <strong>{loan.equipmentCode} · {loan.equipmentName}</strong>
                  <span className="muted"> · {loan.borrowerName} · {loan.status}</span>
                  {loan.overdue ? <span className="muted"> · vencido</span> : null}
                </div>
                {loan.status === 'activo' && canManage ? (
                  <button className="btn btn--secondary btn--small" type="button" onClick={() => void handleReturn(loan.id)}>
                    Devolver
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>
          {hasMore ? (
        <button className="btn btn--secondary" type="button" onClick={() => void loadMore()}>
          Cargar más
        </button>
      ) : null}
</main>
  );
}
