import { sql, type SQL } from 'drizzle-orm';

/**
 * Versiones del aviso de privacidad (política de tratamiento de datos) que la API acepta al registrar
 * un consentimiento (RF-11; paquete D1b, SEG-07). Una versión desconocida se rechaza con 400.
 *
 * La política y el aviso son documentos JURÍDICOS: este código no los redacta ni decide su
 * contenido. Cuando la oficina jurídica publique una versión nueva, se agrega aquí (y en la
 * interfaz); si exige volver a consentir, se decide entonces cómo tratar los consentimientos de las
 * versiones anteriores. `aviso-privacidad-v1` es la versión que hoy registra la interfaz
 * (`apps/web/src/pages/GroupDetailPage.tsx`).
 */
export const KNOWN_POLICY_VERSIONS = ['aviso-privacidad-v1'] as const;
export type PolicyVersion = (typeof KNOWN_POLICY_VERSIONS)[number];

/** Versión vigente del aviso (la más reciente de `KNOWN_POLICY_VERSIONS`). */
export const CURRENT_POLICY_VERSION: PolicyVersion =
  KNOWN_POLICY_VERSIONS[KNOWN_POLICY_VERSIONS.length - 1];

/** Quién otorga la autorización: el titular o, si es menor de edad, su representante legal (ADR-0011 D4). */
export const CONSENT_SUBJECT_TYPES = ['titular', 'representante_legal'] as const;
export type ConsentSubjectType = (typeof CONSENT_SUBJECT_TYPES)[number];

/**
 * Condición SQL «el aprendiz tiene un consentimiento VIGENTE»: existe uno sin revocar y, si el
 * aprendiz está marcado como menor de edad, otorgado por su representante legal (RF-11, RN-09,
 * ADR-0011 D3 y D4).
 *
 * DECISIÓN DEL MVP (D1b): para notificar se exige consentimiento VIGENTE; no basta con «no
 * revocado». Un aprendiz sin ningún consentimiento registrado tampoco recibe avisos. RF-11 lo dice
 * expresamente («un aprendiz sin consentimiento registrado no recibe notificaciones ni aparece en
 * procesos que traten datos personales») y RN-09 exige consentimiento vigente para tratar cualquier
 * dato personal. El ERS no prevé avisos operativos exceptuados, así que no hay excepciones: tampoco
 * para los cambios de una reunión a la que el aprendiz fue convocado.
 *
 * Se usa al resolver destinatarios (`resolveSegmentLearners`, `enqueue`), al despachar cada aviso y
 * al leer o escribir contactos de emergencia. Correlaciona con la tabla `learners` de la consulta
 * exterior, que no debe llevar alias.
 *
 * Los nombres van escritos y calificados a mano a propósito: drizzle no califica las columnas que
 * se interpolan en un `sql` de la lista de SELECT (`"id"` dentro de la subconsulta sería el de
 * `consents`). Escrito así, la condición significa lo mismo en el SELECT y en el WHERE; las pruebas
 * de D1b (`directory/consent-lifecycle.integration.spec.ts`) la ejercitan en los dos lugares.
 */
export function hasValidConsent(): SQL<boolean> {
  return sql<boolean>`exists (
    select 1 from "consents" as "valid_consent"
     where "valid_consent"."learner_id" = "learners"."id"
       and "valid_consent"."revoked_at" is null
       and ("learners"."is_minor" = false or "valid_consent"."subject_type" = 'representante_legal')
  )`;
}
