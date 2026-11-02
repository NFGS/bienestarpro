import { Logger } from '@nestjs/common';
import nodemailer from 'nodemailer';
import { WebPushError, sendNotification, setVapidDetails } from 'web-push';
import type { Transporter } from 'nodemailer';
import { parseBoolean } from '../config/env-values';
import { isSafePushEndpoint } from './push-endpoint';
import type { DbService } from '../db/db.module';
import { pushSubscriptions } from '../db/schema';
import { and, eq } from 'drizzle-orm';
import { maskEmail } from '../logging/sanitize';

export type NotificationChannel = 'push' | 'whatsapp' | 'email';

/** Token de inyección de los adaptadores de canal (las pruebas lo sustituyen por adaptadores falsos). */
export const NOTIFICATION_ADAPTERS = Symbol('NOTIFICATION_ADAPTERS');

export interface OutgoingMessage {
  to: string;
  subject: string;
  body: string;
  /**
   * Clave de idempotencia del mensaje: el identificador de la notificación. La entrega es «al
   * menos una vez» (ver `notification-states.ts`): si un corte repite el envío, el receptor puede
   * deduplicar por esta clave. En el correo viaja como `Message-ID`, igual en cada reintento.
   */
  idempotencyKey?: string;
  /** Centro y cuenta del destinatario; push los necesita para resolver sus suscripciones. */
  centerId?: string;
  userId?: string;
}

export interface NotificationChannelAdapter {
  readonly channel: NotificationChannel;
  send(message: OutgoingMessage): Promise<{ providerId: string }>;
}

/**
 * Correo en desarrollo (sin SMTP_URL): no envía nada. Registra el destinatario enmascarado
 * (a***@dominio) y el asunto. El cuerpo lleva enlaces con tokens de confirmación, así que solo
 * se escribe con NOTIFICATIONS_DEV_ECHO=true (opt-in explícito; la API lo rechaza en producción).
 */
export class ConsoleEmailAdapter implements NotificationChannelAdapter {
  readonly channel = 'email' as const;
  private readonly logger = new Logger('ConsoleEmailAdapter');

  async send(message: OutgoingMessage): Promise<{ providerId: string }> {
    const to = maskEmail(message.to);
    this.logger.log(`Correo simulado para ${to}: ${message.subject}`);
    if (parseBoolean(process.env.NOTIFICATIONS_DEV_ECHO) === true) {
      this.logger.log(`NOTIFICATIONS_DEV_ECHO=true; cuerpo del correo para ${to}:\n${message.body}`);
    }
    return { providerId: `console-${Date.now()}` };
  }
}

export const SMTP_CONNECTION_TIMEOUT_MS = 15_000;
export const SMTP_GREETING_TIMEOUT_MS = 15_000;
export const SMTP_SOCKET_TIMEOUT_MS = 30_000;

/** `Message-ID` estable para una clave de idempotencia: `<clave@dominio-del-remitente>`. */
export function messageIdFor(idempotencyKey: string, from: string): string {
  const domain = /@([^>\s]+)>?\s*$/.exec(from)?.[1] ?? 'bienestarpro.local';
  return `<${idempotencyKey}@${domain}>`;
}

/** Correo real cuando existe SMTP_URL (despliegue). No registra el cuerpo del mensaje. */
export class SmtpEmailAdapter implements NotificationChannelAdapter {
  readonly channel = 'email' as const;
  private readonly transporter: Transporter;
  private readonly logger = new Logger('SmtpEmailAdapter');

  constructor(smtpUrl: string, private readonly from: string) {
    // Plazos cortos: un servidor SMTP colgado debe fallar mucho antes de que venza el arrendamiento
    // del envío (`sendLeaseSeconds`, 120 s). Con los plazos por defecto de nodemailer (hasta 10 min de
    // inactividad) otra instancia reclamaría la notificación mientras esta sigue esperando.
    this.transporter = nodemailer.createTransport({
      url: smtpUrl,
      connectionTimeout: SMTP_CONNECTION_TIMEOUT_MS,
      greetingTimeout: SMTP_GREETING_TIMEOUT_MS,
      socketTimeout: SMTP_SOCKET_TIMEOUT_MS,
    });
  }

  async send(message: OutgoingMessage): Promise<{ providerId: string }> {
    const info = await this.transporter.sendMail({
      from: this.from,
      to: message.to,
      subject: message.subject,
      text: message.body,
      ...(message.idempotencyKey
        ? { messageId: messageIdFor(message.idempotencyKey, this.from) }
        : {}),
    });
    this.logger.log(`Correo enviado a ${maskEmail(message.to)} (${info.messageId})`);
    return { providerId: info.messageId };
  }
}

/**
 * WhatsApp y push quedan como adaptadores pendientes de configuración
 * (trámite Meta en ADR-0001 y VAPID en el despliegue). Al no estar
 * configurados reportan error y la cascada pasa al siguiente canal.
 */
export class WhatsAppAdapter implements NotificationChannelAdapter {
  readonly channel = 'whatsapp' as const;

  async send(): Promise<{ providerId: string }> {
    throw new Error(
      'Canal WhatsApp no configurado (trámite Meta pendiente, ADR-0001)',
    );
  }
}

export class PushAdapter implements NotificationChannelAdapter {
  readonly channel = 'push' as const;
  private readonly logger = new Logger('PushAdapter');

  constructor(private readonly dbService?: DbService) {}

  async send(message: OutgoingMessage): Promise<{ providerId: string }> {
    const publicKey = process.env.VAPID_PUBLIC_KEY;
    const privateKey = process.env.VAPID_PRIVATE_KEY;
    const subject = process.env.VAPID_SUBJECT ?? 'mailto:soporte@bienestarpro.local';
    if (!publicKey || !privateKey) {
      throw new Error('Canal push no configurado (faltan VAPID_PUBLIC_KEY/VAPID_PRIVATE_KEY)');
    }
    if (!this.dbService || !message.centerId || !message.userId) {
      throw new Error('Canal push sin centro o cuenta destinataria');
    }
    setVapidDetails(subject, publicKey, privateKey);
    const subscriptions = await this.dbService.withTenant(message.centerId, (db) =>
      db
        .select()
        .from(pushSubscriptions)
        .where(
          and(
            eq(pushSubscriptions.centerId, message.centerId as string),
            eq(pushSubscriptions.userId, message.userId as string),
          ),
        ),
    );
    if (subscriptions.length === 0) {
      throw new Error('La cuenta no tiene suscripciones push');
    }
    let delivered = 0;
    for (const subscription of subscriptions) {
      if (!isSafePushEndpoint(subscription.endpoint)) {
        continue;
      }
      try {
        await sendNotification(
          {
            endpoint: subscription.endpoint,
            keys: { p256dh: subscription.p256dh, auth: subscription.auth },
          },
          JSON.stringify({ title: message.subject, body: message.body }),
          { TTL: 3600, urgency: 'normal' },
        );
        delivered += 1;
      } catch (error) {
        if (error instanceof WebPushError && (error.statusCode === 404 || error.statusCode === 410)) {
          await this.dbService.withTenant(message.centerId, (db) =>
            db
              .delete(pushSubscriptions)
              .where(eq(pushSubscriptions.id, subscription.id)),
          );
        } else {
          this.logger.warn(
            `Push falló para una suscripción (${error instanceof Error ? error.message : 'error'})`,
          );
        }
      }
    }
    if (delivered === 0) {
      throw new Error('Ninguna suscripción push aceptó el mensaje');
    }
    return { providerId: `push-${delivered}` };
  }
}

export function buildAdapters(dbService?: DbService): NotificationChannelAdapter[] {
  const smtpUrl = process.env.SMTP_URL;
  const email: NotificationChannelAdapter = smtpUrl
    ? new SmtpEmailAdapter(
        smtpUrl,
        process.env.SMTP_FROM ?? 'BienestarPro <no-reply@bienestarpro.local>',
      )
    : new ConsoleEmailAdapter();
  return [new PushAdapter(dbService), new WhatsAppAdapter(), email];
}
