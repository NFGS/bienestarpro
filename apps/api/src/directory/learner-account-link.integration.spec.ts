import 'reflect-metadata';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { CURRENT_POLICY_VERSION } from '../common/consent';
import { normalizeEmail } from '../common/email';
import { learners, users } from '../db/schema';
import {
  createTwoCenters,
  expectDenied,
  type TestCenter,
  type TestUser,
  type TwoCenters,
} from '../test-utils/two-centers';

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

const PASSWORD = 'ClaveSegura123*';

/**
 * Vínculo aprendiz↔cuenta y correo normalizado (paquete D1b, hallazgo L4). Antes el vínculo era la
 * igualdad EXACTA de correos: un aprendiz registrado con mayúsculas no veía ni respondía encuestas, y
 * dos aprendices con el mismo correo se confundían (`limit(1)`). Ahora el correo se guarda normalizado
 * y único por centro, `learners.user_id` es el vínculo explícito y el respaldo es el correo normalizado.
 */
describe('Vínculo aprendiz↔cuenta y correo normalizado (D1b, L4)', () => {
  let ctx: TwoCenters;
  let A: TestCenter;
  let B: TestCenter;
  let sequence = 0;

  const coord = (center: TestCenter = A) => center.users.coordinacion;
  const linkOf = async (center: TestCenter, learnerId: string) =>
    (
      await ctx.inTenant(center, (tx) =>
        tx.select({ userId: learners.userId, email: learners.email }).from(learners).where(eq(learners.id, learnerId)),
      )
    )[0];

  async function createAccount(center: TestCenter, label: string, role = 'aprendiz'): Promise<TestUser> {
    const address = ctx.email(label);
    const res = await ctx.call(coord(center), 'POST', '/api/users', {
      document: ctx.document(),
      email: address,
      name: `Cuenta ${label}`,
      password: PASSWORD,
      role,
    });
    expect(res.statusCode, res.body).toBe(201);
    const user = res.json() as { id: string; role: string; centerId: string | null };
    // La cuenta nace con contraseña temporal (SEG-12); aquí se prueba el vínculo con la ficha,
    // no el cambio obligatorio, así que se habilita el resto de rutas para este usuario de prueba.
    await ctx.inTenant(center, (tx) =>
      tx.update(users).set({ mustChangePassword: false }).where(eq(users.id, user.id)),
    );
    return {
      ...user,
      email: address,
      document: '',
      name: `Cuenta ${label}`,
      role: user.role as TestUser['role'],
      token: await ctx.signToken(user),
    };
  }

  async function createLearner(center: TestCenter, email: string | undefined) {
    sequence += 1;
    const created = await ctx.call(coord(center), 'POST', '/api/learners', {
      groupId: center.groupId,
      document: ctx.document(),
      fullName: `Aprendiz vínculo ${sequence}`,
      ...(email === undefined ? {} : { email }),
    });
    if (created.statusCode === 201) {
      const id = (created.json() as { id: string }).id;
      await ctx.call(coord(center), 'POST', `/api/learners/${id}/consents`, {
        policyVersion: CURRENT_POLICY_VERSION,
      });
    }
    return created;
  }

  async function publishSurvey(title: string): Promise<{ id: string; questionId: string }> {
    const made = await ctx.call(coord(), 'POST', '/api/surveys', {
      title,
      description: 'Descripción',
      anonymous: false,
      segments: [{ segmentType: 'ficha', segmentValue: A.groupId }],
      questions: [{ text: '¿Cómo te fue?', type: 'escala', scaleMin: 1, scaleMax: 5 }],
    });
    expect(made.statusCode, made.body).toBe(201);
    const id = made.json().id as string;
    expect((await ctx.call(coord(), 'POST', `/api/surveys/${id}/publish`)).statusCode).toBe(200);
    const detail = await ctx.call(coord(), 'GET', `/api/surveys/${id}`);
    return { id, questionId: (detail.json().questions as { id: string }[])[0].id };
  }

  const availableIds = async (user: TestUser) => {
    const res = await ctx.call(user, 'GET', '/api/surveys/available');
    expect(res.statusCode, res.body).toBe(200);
    return (res.json() as { id: string }[]).map((survey) => survey.id);
  };

  beforeAll(async () => {
    ctx = await createTwoCenters({ tag: 'd1b-link', learnerConsent: true });
    ({ A, B } = ctx);
  });

  afterAll(async () => {
    await ctx?.cleanup();
  });

  it('normalizeEmail: minúsculas, sin espacios alrededor y vacío = sin correo', () => {
    expect(normalizeEmail('  Ana.Pérez@Correo.CO ')).toBe('ana.pérez@correo.co');
    expect(normalizeEmail('   ')).toBeNull();
    expect(normalizeEmail(undefined)).toBeNull();
  });

  it('crear un aprendiz con mayúsculas y espacios guarda el correo normalizado y lo vincula a la cuenta del centro', async () => {
    const account = await createAccount(A, 'ana');
    const created = await createLearner(A, `  ${account.email.toUpperCase()} `);
    expect(created.statusCode, created.body).toBe(201);
    expect(created.json()).toMatchObject({ email: account.email, userId: account.id, isMinor: false });
  });

  it('un correo repetido en el mismo centro (sin distinguir mayúsculas) se rechaza con 409 claro; en otro centro se permite y no se vincula a la cuenta de A', async () => {
    const address = ctx.email('repetido');
    expect((await createLearner(A, address)).statusCode).toBe(201);
    const duplicate = await createLearner(A, address.toUpperCase());
    expect(duplicate.statusCode).toBe(409);
    expect(duplicate.json().message).toBe('Ya existe un aprendiz con ese correo en el centro');

    const account = await createAccount(A, 'cruce');
    const inB = await createLearner(B, account.email);
    expect(inB.statusCode, inB.body).toBe(201);
    expect(inB.json().userId).toBeNull();
    // Editar para que choque también responde 409.
    const other = await createLearner(A, ctx.email('otro'));
    const clash = await ctx.call(coord(), 'PATCH', `/api/learners/${other.json().id}`, { email: ` ${address} ` });
    expect(clash.statusCode).toBe(409);
  });

  it('la base de datos rechaza un correo sin normalizar aunque se escriba sin pasar por la API', async () => {
    await expect(
      ctx.inTenant(A, (tx) =>
        tx.insert(learners).values({
          centerId: A.id,
          groupId: A.groupId,
          document: ctx.document(),
          fullName: 'Aprendiz directo',
          email: 'Directo@BienestarPro.local',
        }),
      ),
    ).rejects.toThrow();
  });

  it('si la cuenta se crea DESPUÉS del aprendiz, la cuenta nueva queda vinculada', async () => {
    const address = ctx.email('beto');
    const learner = await createLearner(A, address);
    expect(learner.json().userId).toBeNull();
    const account = await createAccount(A, 'beto');
    expect((await linkOf(A, learner.json().id as string)).userId).toBe(account.id);
  });

  it('el vínculo sigue al correo: al cambiarlo se recalcula', async () => {
    const account = await createAccount(A, 'carla');
    const learner = await createLearner(A, account.email);
    const id = learner.json().id as string;
    expect(learner.json().userId).toBe(account.id);

    const changed = await ctx.call(coord(), 'PATCH', `/api/learners/${id}`, { email: ctx.email('carla.nueva') });
    expect(changed.statusCode, changed.body).toBe(200);
    expect(changed.json().userId).toBeNull();

    const back = await ctx.call(coord(), 'PATCH', `/api/learners/${id}`, { email: account.email.toUpperCase() });
    expect(back.json()).toMatchObject({ email: account.email, userId: account.id });
  });

  describe('encuestas (CU-28): el aprendiz se reconoce por el vínculo o, sin él, por el correo normalizado', () => {
    it('un aprendiz registrado con mayúsculas ve y responde la encuesta de su ficha (antes no la veía)', async () => {
      const account = await createAccount(A, 'dora');
      // Primero el aprendiz (sin cuenta aún) con mayúsculas; la cuenta llega después.
      const learner = await createLearner(A, account.email.toUpperCase());
      expect(learner.statusCode, learner.body).toBe(201);
      const survey = await publishSurvey('Encuesta para Dora');
      expect(await availableIds(account)).toContain(survey.id);
      const answered = await ctx.call(account, 'POST', `/api/surveys/${survey.id}/responses`, {
        answers: [{ questionId: survey.questionId, scaleValue: 4 }],
      });
      expect(answered.statusCode, answered.body).toBe(200);
    });

    it('con el vínculo explícito vale aunque el correo del aprendiz sea otro', async () => {
      const account = await createAccount(A, 'elena');
      const learner = await createLearner(A, ctx.email('elena.directorio'));
      await ctx.inTenant(A, (tx) =>
        tx.update(learners).set({ userId: account.id }).where(eq(learners.id, learner.json().id as string)),
      );
      const survey = await publishSurvey('Encuesta para Elena');
      expect(await availableIds(account)).toContain(survey.id);
    });

    it('sin vínculo, el respaldo por correo funciona (aprendiz del centro creado antes de la migración)', async () => {
      const survey = await publishSurvey('Encuesta por correo');
      expect(await availableIds(A.users.aprendiz)).toContain(survey.id);
    });

    it('un aprendiz vinculado a OTRA cuenta no se toma por correo', async () => {
      const owner = await createAccount(A, 'fede');
      const intruder = await createAccount(A, 'fede.intruso');
      const learner = await createLearner(A, owner.email);
      // Dato heredado: el aprendiz (vinculado a `owner`) quedó con el correo de otra cuenta.
      await ctx.inTenant(A, (tx) =>
        tx.update(learners).set({ email: intruder.email }).where(eq(learners.id, learner.json().id as string)),
      );
      const survey = await publishSurvey('Encuesta de Fede');
      expect(await availableIds(owner)).toContain(survey.id);
      expect(await availableIds(intruder)).not.toContain(survey.id);
    });

    it('aislamiento: una cuenta de B con el correo de un aprendiz de A no ve ni responde las encuestas de A', async () => {
      const bAccount = await createAccount(B, 'gina');
      const inA = await createLearner(A, bAccount.email);
      expect(inA.statusCode, inA.body).toBe(201);
      expect(inA.json().userId).toBeNull();
      const survey = await publishSurvey('Encuesta solo de A');
      expect(await availableIds(bAccount)).not.toContain(survey.id);
      expectDenied(
        'una cuenta de B responde una encuesta de A',
        await ctx.call(bAccount, 'POST', `/api/surveys/${survey.id}/responses`, {
          answers: [{ questionId: survey.questionId, scaleValue: 3 }],
        }),
        [...A.needles, survey.id],
      );
    });
  });
});
