import { Logger } from '@nestjs/common';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  sendMail: vi.fn(async () => ({ messageId: '<mensaje-1@servidor.local>' })),
}));

vi.mock('nodemailer', () => ({
  default: { createTransport: vi.fn(() => ({ sendMail: mocks.sendMail })) },
}));

import {
  ConsoleEmailAdapter,
  SMTP_CONNECTION_TIMEOUT_MS,
  SMTP_GREETING_TIMEOUT_MS,
  SMTP_SOCKET_TIMEOUT_MS,
  SmtpEmailAdapter,
  buildAdapters,
  messageIdFor,
} from './adapters';

const MESSAGE = {
  to: 'ana.perez@sena.edu.co',
  subject: 'Convocatoria de refrigerio',
  body: 'Confirma tu asistencia: https://app.local/confirmar?token=TOKEN-SECRETO-123',
};

describe('canales de correo sin datos sensibles en los registros (SEG-18)', () => {
  const spyOnLog = () => vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
  const spyOnConsole = () => vi.spyOn(console, 'log').mockImplementation(() => undefined);
  let logSpy: ReturnType<typeof spyOnLog>;
  let consoleSpy: ReturnType<typeof spyOnConsole>;

  const logged = (): string => logSpy.mock.calls.map((call) => call.join(' ')).join('\n');

  beforeEach(() => {
    logSpy = spyOnLog();
    consoleSpy = spyOnConsole();
    mocks.sendMail.mockClear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  describe('ConsoleEmailAdapter', () => {
    it('registra solo el destinatario enmascarado y el asunto', async () => {
      const result = await new ConsoleEmailAdapter().send(MESSAGE);
      expect(result.providerId).toMatch(/^console-\d+$/);
      expect(logged()).toContain('a***@sena.edu.co');
      expect(logged()).toContain('Convocatoria de refrigerio');
      expect(logged()).not.toContain('ana.perez');
      expect(logged()).not.toContain('TOKEN-SECRETO-123');
      expect(logged()).not.toContain('Confirma tu asistencia');
      expect(consoleSpy).not.toHaveBeenCalled();
    });

    it('con NOTIFICATIONS_DEV_ECHO=true agrega el cuerpo, pero el destinatario sigue enmascarado', async () => {
      vi.stubEnv('NOTIFICATIONS_DEV_ECHO', 'true');
      await new ConsoleEmailAdapter().send(MESSAGE);
      expect(logged()).toContain('TOKEN-SECRETO-123');
      expect(logged()).toContain('a***@sena.edu.co');
      expect(logged()).not.toContain('ana.perez');
    });

    it.each(['false', '', '1', 'yes', 'tru'])('NOTIFICATIONS_DEV_ECHO=%j no activa el eco', async (value) => {
      vi.stubEnv('NOTIFICATIONS_DEV_ECHO', value);
      await new ConsoleEmailAdapter().send(MESSAGE);
      expect(logged()).not.toContain('TOKEN-SECRETO-123');
    });

    it('enmascara también un destinatario que no parece correo', async () => {
      await new ConsoleEmailAdapter().send({ ...MESSAGE, to: 'sin-arroba' });
      expect(logged()).toContain('***');
      expect(logged()).not.toContain('sin-arroba');
    });
  });

  describe('SmtpEmailAdapter', () => {
    it('entrega el mensaje completo al servidor SMTP, pero no registra el cuerpo ni el correo en claro', async () => {
      const adapter = new SmtpEmailAdapter('smtps://usuario:clave-smtp@smtp.interno:465', 'BienestarPro <no-reply@sena.edu.co>');
      const result = await adapter.send(MESSAGE);

      expect(result.providerId).toBe('<mensaje-1@servidor.local>');
      expect(mocks.sendMail).toHaveBeenCalledWith({
        from: 'BienestarPro <no-reply@sena.edu.co>',
        to: MESSAGE.to,
        subject: MESSAGE.subject,
        text: MESSAGE.body,
      });
      expect(logged()).toContain('a***@sena.edu.co');
      expect(logged()).not.toContain('ana.perez');
      expect(logged()).not.toContain('TOKEN-SECRETO-123');
      expect(logged()).not.toContain('clave-smtp');
    });
  });

  describe('clave de idempotencia (D1a, entrega «al menos una vez»)', () => {
    it('el identificador de la notificación viaja como Message-ID y es idéntico en cada reintento', async () => {
      const adapter = new SmtpEmailAdapter('smtps://usuario:clave-smtp@smtp.interno:465', 'BienestarPro <no-reply@sena.edu.co>');
      const notificationId = '4f6c1d52-7a0b-4a57-9d63-0c1f2e3a4b5c';
      await adapter.send({ ...MESSAGE, idempotencyKey: notificationId });
      await adapter.send({ ...MESSAGE, idempotencyKey: notificationId });

      const calls = mocks.sendMail.mock.calls as unknown as [{ messageId?: string }][];
      const sentIds = calls.map((call) => call[0].messageId);
      expect(sentIds).toEqual([`<${notificationId}@sena.edu.co>`, `<${notificationId}@sena.edu.co>`]);
    });

    it('sin clave no se fija Message-ID (el servidor genera el suyo)', async () => {
      const adapter = new SmtpEmailAdapter('smtps://usuario:clave-smtp@smtp.interno:465', 'BienestarPro <no-reply@sena.edu.co>');
      await adapter.send(MESSAGE);
      const calls = mocks.sendMail.mock.calls as unknown as [Record<string, unknown>][];
      expect(calls[0][0]).not.toHaveProperty('messageId');
    });

    it('el SMTP usa plazos cortos: una conexión colgada falla antes de que venza el arrendamiento del envío', async () => {
      const nodemailer = (await import('nodemailer')).default;
      new SmtpEmailAdapter('smtps://usuario:clave-smtp@smtp.interno:465', 'BienestarPro <no-reply@sena.edu.co>');
      const create = nodemailer.createTransport as unknown as ReturnType<typeof vi.fn>;
      const options = create.mock.calls.at(-1)?.[0] as Record<string, unknown>;
      expect(options.url).toBe('smtps://usuario:clave-smtp@smtp.interno:465');
      expect(options.connectionTimeout).toBe(SMTP_CONNECTION_TIMEOUT_MS);
      expect(options.greetingTimeout).toBe(SMTP_GREETING_TIMEOUT_MS);
      expect(options.socketTimeout).toBe(SMTP_SOCKET_TIMEOUT_MS);
      // Cada plazo, por sí solo, queda muy por debajo del arrendamiento de 120 s.
      expect(Math.max(SMTP_CONNECTION_TIMEOUT_MS, SMTP_GREETING_TIMEOUT_MS, SMTP_SOCKET_TIMEOUT_MS)).toBeLessThanOrEqual(30_000);
    });

    it('el dominio sale del remitente; sin dominio reconocible se usa uno local', () => {
      expect(messageIdFor('abc', 'BienestarPro <no-reply@sena.edu.co>')).toBe('<abc@sena.edu.co>');
      expect(messageIdFor('abc', 'no-reply@correo.interno')).toBe('<abc@correo.interno>');
      expect(messageIdFor('abc', 'sin-dominio')).toBe('<abc@bienestarpro.local>');
    });
  });

  describe('buildAdapters', () => {
    it('sin SMTP_URL usa el canal de consola; con SMTP_URL, el SMTP real', () => {
      vi.stubEnv('SMTP_URL', '');
      expect(buildAdapters().find((adapter) => adapter.channel === 'email')).toBeInstanceOf(ConsoleEmailAdapter);

      vi.stubEnv('SMTP_URL', 'smtps://usuario:clave@smtp.interno:465');
      expect(buildAdapters().find((adapter) => adapter.channel === 'email')).toBeInstanceOf(SmtpEmailAdapter);
    });
  });
});
