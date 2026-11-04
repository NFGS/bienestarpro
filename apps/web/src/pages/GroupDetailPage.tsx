import { useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import {
  assignInstructor,
  createEmergencyContact,
  createLearner,
  deleteEmergencyContact,
  getGroupDetail,
  grantConsent,
  listEmergencyContacts,
  listUsers,
  removeInstructor,
  revokeConsent,
  updateLearner,
} from '../lib/api';
import type {
  ConsentRow,
  EmergencyContactRow,
  GroupDetail,
  UserRow,
} from '../lib/api';
import { useModules } from '../modules/useModules';

const POLICY_VERSION = 'aviso-privacidad-v1';
const CONTACTS_ROLES = ['superadmin', 'coordinacion'];

interface Props {
  token: string;
  role: string;
  groupId: string;
  onBack: () => void;
}

function consentState(
  consents: ConsentRow[],
  learnerId: string,
): 'vigente' | 'revocado' | 'sin' {
  const list = consents.filter((consent) => consent.learnerId === learnerId);
  if (list.length === 0) {
    return 'sin';
  }
  return list.some((consent) => consent.revokedAt === null) ? 'vigente' : 'revocado';
}

export default function GroupDetailPage({ token, role, groupId, onBack }: Props) {
  const [detail, setDetail] = useState<GroupDetail | null>(null);
  const [learnerLimit, setLearnerLimit] = useState(50);
  const [users, setUsers] = useState<UserRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [learnerForm, setLearnerForm] = useState({
    document: '',
    fullName: '',
    email: '',
  });
  const [assignmentForm, setAssignmentForm] = useState({
    instructorId: '',
    roleInGroup: 'director',
  });
  const [expandedLearner, setExpandedLearner] = useState<string | null>(null);
  const [contacts, setContacts] = useState<EmergencyContactRow[]>([]);
  const [contactForm, setContactForm] = useState({
    name: '',
    relationship: '',
    phone: '',
  });
  const { isEnabled } = useModules();
  // Los contactos de emergencia son el módulo opcional M10 (ADR-0019): sin él no se ofrecen.
  const canSeeContacts =
    CONTACTS_ROLES.includes(role) && isEnabled('emergency_contacts');

  const load = useCallback(async () => {
    try {
      const [groupDetail, userList] = await Promise.all([
        getGroupDetail(token, groupId),
        listUsers(token),
      ]);
      setDetail(groupDetail);
      setUsers(userList.filter((user) => user.role === 'instructor'));
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo cargar la ficha.');
    } finally {
      setLoading(false);
    }
  }, [token, groupId]);

  useEffect(() => {
    queueMicrotask(() => void load());
  }, [load]);

  async function handleAddLearner(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      await createLearner(token, {
        groupId,
        document: learnerForm.document,
        fullName: learnerForm.fullName,
        ...(learnerForm.email ? { email: learnerForm.email } : {}),
      });
      setNotice(`Aprendiz registrado: ${learnerForm.fullName}`);
      setLearnerForm({ document: '', fullName: '', email: '' });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo registrar el aprendiz.');
    } finally {
      setSaving(false);
    }
  }

  async function toggleLearnerStatus(learnerId: string, current: string): Promise<void> {
    setError(null);
    setNotice(null);
    try {
      const next = current === 'activo' ? 'retirado' : 'activo';
      await updateLearner(token, learnerId, { status: next });
      setNotice(`Estado del aprendiz actualizado: ${next}`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo actualizar el aprendiz.');
    }
  }

  async function handleGrantConsent(learnerId: string): Promise<void> {
    setError(null);
    setNotice(null);
    try {
      await grantConsent(token, learnerId, POLICY_VERSION);
      setNotice('Consentimiento registrado');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo registrar el consentimiento.');
    }
  }

  async function handleRevokeConsent(consentId: string): Promise<void> {
    setError(null);
    setNotice(null);
    try {
      await revokeConsent(token, consentId);
      setNotice('Consentimiento revocado');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo revocar el consentimiento.');
    }
  }

  async function handleAssign(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      await assignInstructor(token, groupId, assignmentForm);
      setNotice('Instructor asignado');
      setAssignmentForm({ instructorId: '', roleInGroup: 'director' });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo asignar el instructor.');
    } finally {
      setSaving(false);
    }
  }

  async function handleRemoveInstructor(assignmentId: string): Promise<void> {
    setError(null);
    setNotice(null);
    try {
      await removeInstructor(token, groupId, assignmentId);
      setNotice('Instructor retirado de la ficha');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo retirar el instructor.');
    }
  }

  async function toggleContacts(learnerId: string): Promise<void> {
    if (expandedLearner === learnerId) {
      setExpandedLearner(null);
      return;
    }
    setError(null);
    setNotice(null);
    try {
      setContacts(await listEmergencyContacts(token, learnerId));
      setExpandedLearner(learnerId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudieron cargar los contactos.');
    }
  }

  async function handleAddContact(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!expandedLearner) {
      return;
    }
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      await createEmergencyContact(token, expandedLearner, contactForm);
      setNotice('Contacto registrado');
      setContactForm({ name: '', relationship: '', phone: '' });
      setContacts(await listEmergencyContacts(token, expandedLearner));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo registrar el contacto.');
    } finally {
      setSaving(false);
    }
  }

  async function removeContact(contactId: string): Promise<void> {
    if (!expandedLearner) {
      return;
    }
    setError(null);
    setNotice(null);
    try {
      await deleteEmergencyContact(token, contactId);
      setNotice('Contacto eliminado');
      setContacts(await listEmergencyContacts(token, expandedLearner));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo eliminar el contacto.');
    }
  }

  if (loading) {
    return (
      <main className="admin">
        <p className="muted">Cargando ficha…</p>
      </main>
    );
  }

  if (!detail) {
    return (
      <main className="admin">
        <div className="banner banner--error" role="alert">
          {error ?? 'Ficha no disponible'}
        </div>
        <button className="btn btn--secondary" type="button" onClick={onBack}>
          Volver
        </button>
      </main>
    );
  }

  const availableInstructors = users.filter(
    (user) =>
      user.status === 'activo' &&
      !detail.instructors.some((assignment) => assignment.instructorId === user.id),
  );

  return (
    <main className="admin">
      <header className="home__header">
        <h1>Ficha {detail.code}</h1>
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
        <h2>Datos de la ficha</h2>
        <p className="muted">
          {detail.programName} · jornada {detail.journey}
          {detail.startDate ? ` · inicia ${detail.startDate}` : ''}
        </p>
        <span
          className={detail.status === 'activa' ? 'chip chip--ok' : 'chip chip--off'}
        >
          {detail.status}
        </span>
      </section>

      <section className="card">
        <h2>Aprendices ({detail.learners.length})</h2>
        <form className="admin__form" onSubmit={handleAddLearner} noValidate>
          <div className="field">
            <label htmlFor="learner-document">Documento</label>
            <input
              id="learner-document"
              value={learnerForm.document}
              onChange={(event) =>
                setLearnerForm({ ...learnerForm, document: event.target.value })
              }
              required
              minLength={6}
            />
          </div>
          <div className="field">
            <label htmlFor="learner-name">Nombre completo</label>
            <input
              id="learner-name"
              value={learnerForm.fullName}
              onChange={(event) =>
                setLearnerForm({ ...learnerForm, fullName: event.target.value })
              }
              required
              minLength={3}
            />
          </div>
          <div className="field">
            <label htmlFor="learner-email">Correo (opcional)</label>
            <input
              id="learner-email"
              type="email"
              value={learnerForm.email}
              onChange={(event) =>
                setLearnerForm({ ...learnerForm, email: event.target.value })
              }
            />
          </div>
          <button className="btn btn--primary" type="submit" disabled={saving}>
            {saving ? 'Registrando…' : 'Registrar aprendiz'}
          </button>
        </form>

        {detail.learners.length === 0 ? (
          <p className="muted">Aún no hay aprendices en esta ficha.</p>
        ) : (
          <ul className="admin__list">
            {detail.learners.slice(0, learnerLimit).map((learner) => {
              const consent = consentState(detail.consents, learner.id);
              const activeConsent = detail.consents.find(
                (item) => item.learnerId === learner.id && item.revokedAt === null,
              );
              return (
                <li key={learner.id} className="admin__row">
                  <div className="admin__info">
                    <strong>{learner.fullName}</strong>
                    <span className="muted">
                      {learner.document}
                      {learner.email ? ` · ${learner.email}` : ''}
                    </span>
                    <span className="admin__chips">
                      <span
                        className={
                          learner.status === 'activo' ? 'chip chip--ok' : 'chip chip--off'
                        }
                      >
                        {learner.status}
                      </span>
                      <span
                        className={
                          consent === 'vigente'
                            ? 'chip chip--ok'
                            : consent === 'revocado'
                              ? 'chip chip--warn'
                              : 'chip'
                        }
                      >
                        {consent === 'vigente'
                          ? 'Consentimiento vigente'
                          : consent === 'revocado'
                            ? 'Consentimiento revocado'
                            : 'Sin consentimiento'}
                      </span>
                    </span>
                  </div>
                  <div className="admin__actions">
                    {consent === 'vigente' && activeConsent ? (
                      <button
                        className="btn btn--secondary btn--small"
                        type="button"
                        onClick={() => void handleRevokeConsent(activeConsent.id)}
                      >
                        Revocar consentimiento
                      </button>
                    ) : (
                      <button
                        className="btn btn--secondary btn--small"
                        type="button"
                        onClick={() => void handleGrantConsent(learner.id)}
                      >
                        Registrar consentimiento
                      </button>
                    )}
                    <button
                      className="btn btn--secondary btn--small"
                      type="button"
                      onClick={() => void toggleLearnerStatus(learner.id, learner.status)}
                    >
                      {learner.status === 'activo' ? 'Retirar' : 'Reactivar'}
                    </button>
                    {canSeeContacts ? (
                      <button
                        className="btn btn--secondary btn--small"
                        type="button"
                        onClick={() => void toggleContacts(learner.id)}
                      >
                        {expandedLearner === learner.id
                          ? 'Ocultar contactos'
                          : 'Contactos de emergencia'}
                      </button>
                    ) : null}
                  </div>
                  {canSeeContacts && expandedLearner === learner.id ? (
                    <div className="contacts-panel">
                      {contacts.length === 0 ? (
                        <p className="muted">
                          Sin contactos registrados (requiere consentimiento
                          vigente).
                        </p>
                      ) : (
                        <ul className="admin__list">
                          {contacts.map((contact) => (
                            <li key={contact.id} className="admin__row">
                              <div className="admin__info">
                                <strong>{contact.name}</strong>
                                <span className="muted">
                                  {contact.relationship} · {contact.phone}
                                </span>
                              </div>
                              <button
                                className="btn btn--secondary btn--small"
                                type="button"
                                onClick={() => void removeContact(contact.id)}
                              >
                                Eliminar
                              </button>
                            </li>
                          ))}
                        </ul>
                      )}
                      <form
                        className="admin__form"
                        onSubmit={(event) => void handleAddContact(event)}
                        noValidate
                      >
                        <div className="field">
                          <label htmlFor={`contact-name-${learner.id}`}>
                            Nombre del contacto
                          </label>
                          <input
                            id={`contact-name-${learner.id}`}
                            value={contactForm.name}
                            onChange={(event) =>
                              setContactForm({
                                ...contactForm,
                                name: event.target.value,
                              })
                            }
                            required
                            minLength={3}
                          />
                        </div>
                        <div className="field">
                          <label htmlFor={`contact-rel-${learner.id}`}>
                            Parentesco
                          </label>
                          <input
                            id={`contact-rel-${learner.id}`}
                            value={contactForm.relationship}
                            onChange={(event) =>
                              setContactForm({
                                ...contactForm,
                                relationship: event.target.value,
                              })
                            }
                            required
                            minLength={3}
                          />
                        </div>
                        <div className="field">
                          <label htmlFor={`contact-phone-${learner.id}`}>
                            Teléfono
                          </label>
                          <input
                            id={`contact-phone-${learner.id}`}
                            value={contactForm.phone}
                            onChange={(event) =>
                              setContactForm({
                                ...contactForm,
                                phone: event.target.value,
                              })
                            }
                            required
                            minLength={7}
                          />
                        </div>
                        <button
                          className="btn btn--primary"
                          type="submit"
                          disabled={saving}
                        >
                          Agregar contacto
                        </button>
                      </form>
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
        {detail.learners.length > learnerLimit ? (
          <button
            className="btn btn--secondary"
            type="button"
            onClick={() => setLearnerLimit((current) => current + 50)}
          >
            Cargar más aprendices
          </button>
        ) : null}
      </section>

      <section className="card">
        <h2>Instructores ({detail.instructors.length})</h2>
        {detail.instructors.length === 0 ? (
          <p className="muted">Sin instructores asignados.</p>
        ) : (
          <ul className="admin__list">
            {detail.instructors.map((assignment) => (
              <li key={assignment.id} className="admin__row">
                <div className="admin__info">
                  <strong>{assignment.name}</strong>
                  <span className="muted">{assignment.email}</span>
                  <span className="chip">{assignment.roleInGroup}</span>
                </div>
                <div className="admin__actions">
                  <button
                    className="btn btn--secondary btn--small"
                    type="button"
                    onClick={() => void handleRemoveInstructor(assignment.id)}
                  >
                    Retirar de la ficha
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}

        {availableInstructors.length > 0 ? (
          <form className="admin__form" onSubmit={handleAssign} noValidate>
            <div className="field">
              <label htmlFor="assign-instructor">Instructor</label>
              <select
                id="assign-instructor"
                value={assignmentForm.instructorId}
                onChange={(event) =>
                  setAssignmentForm({
                    ...assignmentForm,
                    instructorId: event.target.value,
                  })
                }
                required
              >
                <option value="">Selecciona…</option>
                {availableInstructors.map((user) => (
                  <option key={user.id} value={user.id}>
                    {user.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="assign-role">Rol en la ficha</label>
              <select
                id="assign-role"
                value={assignmentForm.roleInGroup}
                onChange={(event) =>
                  setAssignmentForm({
                    ...assignmentForm,
                    roleInGroup: event.target.value,
                  })
                }
              >
                <option value="director">Director</option>
                <option value="instructor">Instructor</option>
              </select>
            </div>
            <button
              className="btn btn--primary"
              type="submit"
              disabled={saving || !assignmentForm.instructorId}
            >
              Asignar instructor
            </button>
          </form>
        ) : (
          <p className="muted">
            No hay instructores disponibles por asignar (se crean desde Usuarios).
          </p>
        )}
      </section>
    </main>
  );
}
