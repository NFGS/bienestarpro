import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import Banner from '../../components/Banner';
import StatusIcon from '../../components/StatusIcon';
import { ApiError, createCenter, updateCenter } from '../../lib/api';
import type { CenterRow } from '../../lib/api';
import { describeError } from '../../lib/errors';

/** Mismas reglas que la API (`CreateCenterDto`/`center-code.ts`): nombre de 3 a 120, código de 2 a 12. */
const NAME_MIN = 3;
const TEXT_MAX = 120;
const CODE_PATTERN = /^[A-Z0-9]{2,12}$/;
const DEFAULT_REGION = 'Quindío';

const NAME_ERROR = 'Escribe el nombre del centro, de 3 a 120 caracteres.';
const CODE_ERROR =
  'Usa de 2 a 12 letras o números, sin espacios, tildes ni símbolos. Ejemplo: CCYT.';
const REGION_ERROR = 'Escribe la región, de 1 a 120 caracteres. Ejemplo: Quindío.';
const SAVE_ERROR =
  'No pudimos guardar el centro. Revisa la conexión e intenta de nuevo.';

type Field = 'name' | 'code' | 'region';
type FieldErrors = Partial<Record<Field, string>>;

interface Props {
  token: string;
  /** Centro que se edita; sin él, el formulario crea uno nuevo. */
  center?: CenterRow;
  onSaved: (center: CenterRow) => void;
  onCancel: () => void;
}

/**
 * Alta y edición de un centro (RF-03). Valida en el cliente con las mismas reglas del API y
 * traduce el 409 de «código repetido» en un error del propio campo. El código se escribe en
 * minúsculas o mayúsculas: se normaliza (sin espacios, en mayúsculas) antes de enviarlo, igual
 * que hace el servidor.
 */
export default function CenterForm({ token, center, onSaved, onCancel }: Props) {
  const editing = center !== undefined;
  const [values, setValues] = useState({
    name: center?.name ?? '',
    code: center?.code ?? '',
    region: center?.region ?? DEFAULT_REGION,
  });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const inputs = useRef<Record<Field, HTMLInputElement | null>>({
    name: null,
    code: null,
    region: null,
  });
  const focusField = useRef<Field | null>(null);

  // Lleva el foco al primer campo con error una vez pintado su mensaje.
  useEffect(() => {
    if (focusField.current !== null) {
      inputs.current[focusField.current]?.focus();
      focusField.current = null;
    }
  });

  function update(field: Field, value: string): void {
    setValues((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
    setFormError(null);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (saving) {
      return;
    }
    const name = values.name.trim();
    const code = values.code.trim().toUpperCase();
    const region = values.region.trim();

    const found: FieldErrors = {};
    if (name.length < NAME_MIN || name.length > TEXT_MAX) {
      found.name = NAME_ERROR;
    }
    if (code !== '' && !CODE_PATTERN.test(code)) {
      found.code = CODE_ERROR;
    }
    if (region === '' || region.length > TEXT_MAX) {
      found.region = REGION_ERROR;
    }
    setErrors(found);
    setFormError(null);
    const firstInvalid = (['name', 'code', 'region'] as const).find(
      (field) => found[field] !== undefined,
    );
    if (firstInvalid !== undefined) {
      focusField.current = firstInvalid;
      return;
    }

    // Al editar solo se envía lo que cambió (el API rechaza un cuerpo vacío).
    const changes: { name?: string; region?: string; code?: string | null } = {};
    if (editing) {
      if (name !== center.name) {
        changes.name = name;
      }
      if (region !== center.region) {
        changes.region = region;
      }
      if (code !== (center.code ?? '')) {
        changes.code = code === '' ? null : code;
      }
      if (Object.keys(changes).length === 0) {
        setFormError('No hay cambios por guardar.');
        return;
      }
    }

    setSaving(true);
    try {
      const saved = editing
        ? await updateCenter(token, center.id, changes)
        : await createCenter(token, { name, region, ...(code ? { code } : {}) });
      onSaved(saved);
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        // El código repetido es la única restricción de unicidad de un centro.
        setErrors({ code: err.message });
        focusField.current = 'code';
      } else {
        setFormError(describeError(err, SAVE_ERROR));
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={(event) => void handleSubmit(event)} noValidate>
      {formError ? (
        <Banner tone="error" role="alert">
          <p>{formError}</p>
        </Banner>
      ) : null}

      <div className="field">
        <label htmlFor="center-name">Nombre del centro</label>
        <input
          id="center-name"
          ref={(element) => {
            inputs.current.name = element;
          }}
          value={values.name}
          onChange={(event) => update('name', event.target.value)}
          required
          autoComplete="organization"
          aria-invalid={errors.name ? true : undefined}
          aria-describedby={errors.name ? 'center-name-error' : undefined}
        />
        {errors.name ? (
          <p id="center-name-error" className="field__error" role="alert">
            <StatusIcon name="alert" size={16} />
            <span>{errors.name}</span>
          </p>
        ) : null}
      </div>

      <div className="field">
        <label htmlFor="center-code">Código del centro (opcional)</label>
        <input
          id="center-code"
          ref={(element) => {
            inputs.current.code = element;
          }}
          className="input--code"
          value={values.code}
          onChange={(event) => update('code', event.target.value)}
          autoCapitalize="characters"
          autoComplete="off"
          spellCheck={false}
          aria-invalid={errors.code ? true : undefined}
          aria-describedby={
            errors.code ? 'center-code-help center-code-error' : 'center-code-help'
          }
        />
        <p id="center-code-help" className="field__help">
          De 2 a 12 letras o números, sin espacios. Ejemplo: CCYT.
        </p>
        {errors.code ? (
          <p id="center-code-error" className="field__error" role="alert">
            <StatusIcon name="alert" size={16} />
            <span>{errors.code}</span>
          </p>
        ) : null}
      </div>

      <div className="field">
        <label htmlFor="center-region">Región</label>
        <input
          id="center-region"
          ref={(element) => {
            inputs.current.region = element;
          }}
          value={values.region}
          onChange={(event) => update('region', event.target.value)}
          required
          aria-invalid={errors.region ? true : undefined}
          aria-describedby={errors.region ? 'center-region-error' : undefined}
        />
        {errors.region ? (
          <p id="center-region-error" className="field__error" role="alert">
            <StatusIcon name="alert" size={16} />
            <span>{errors.region}</span>
          </p>
        ) : null}
      </div>

      <div className="form-actions">
        <button className="btn btn--primary" type="submit" disabled={saving}>
          {saving ? 'Guardando…' : editing ? 'Guardar cambios' : 'Crear centro'}
        </button>
        <button className="btn btn--secondary" type="button" onClick={onCancel}>
          Cancelar
        </button>
      </div>
    </form>
  );
}
