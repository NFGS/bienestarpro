import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { hash } from 'argon2';
import { createHash, randomBytes } from 'node:crypto';
import nodemailer from 'nodemailer';
import { and, eq, gt, isNull } from 'drizzle-orm';
import { AuditService } from '../audit/audit.service';
import { parseBoolean } from '../config/env-values';
import { DbService } from '../db/db.module';
import { passwordResetTokens, users } from '../db/schema';
import { maskEmail } from '../logging/sanitize';
import { personPasswordProblem } from './password-policy';
import { SessionsService } from './sessions.service';

const TOKEN_TTL_MS = 30 * 60 * 1000;

function tokenHash(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

function appBaseUrl(): string {
  return (
    process.env.PUBLIC_APP_URL ??
    process.env.CORS_ORIGINS?.split(',')[0]?.trim() ??
    'http://localhost:5173'
  ).replace(/\/$/, '');
}

/** Recuperación de contraseña (SEG-12): token de un solo uso, hash en base y respuesta no enumerable. */
@Injectable()
export class PasswordResetService {
  private readonly logger = new Logger(PasswordResetService.name);

  constructor(
    private readonly db: DbService,
    private readonly sessions: SessionsService,
    private readonly audit: AuditService,
  ) {}

  async request(email: string): Promise<{ ok: true }> {
    const [user] = await this.db.db
      .select({ id: users.id, email: users.email, status: users.status })
      .from(users)
      .where(eq(users.email, email.trim().toLowerCase()))
      .limit(1);

    if (!user || user.status !== 'activo') {
      // Misma respuesta si la cuenta no existe: no se revela su existencia.
      return { ok: true };
    }

    const token = randomBytes(32).toString('base64url');
    await this.db.db.transaction(async (tx) => {
      await tx
        .update(passwordResetTokens)
        .set({ usedAt: new Date() })
        .where(and(eq(passwordResetTokens.userId, user.id), isNull(passwordResetTokens.usedAt)));
      await tx.insert(passwordResetTokens).values({
        userId: user.id,
        tokenHash: tokenHash(token),
        expiresAt: new Date(Date.now() + TOKEN_TTL_MS),
      });
    });

    try {
      await this.send(user.email, token);
    } catch (error) {
      // El correo es un efecto secundario: no se revela ni se convierte en un 500 enumerable.
      this.logger.error(
        `No se pudo enviar la recuperación a ${maskEmail(user.email)}: ${
          error instanceof Error ? error.message : 'error'
        }`,
      );
    }
    return { ok: true };
  }

  async reset(token: string, newPassword: string): Promise<{ ok: true }> {
    const [row] = await this.db.db
      .select({
        tokenId: passwordResetTokens.id,
        userId: users.id,
        email: users.email,
        document: users.document,
        centerId: users.centerId,
      })
      .from(passwordResetTokens)
      .innerJoin(users, eq(users.id, passwordResetTokens.userId))
      .where(
        and(
          eq(passwordResetTokens.tokenHash, tokenHash(token)),
          isNull(passwordResetTokens.usedAt),
          gt(passwordResetTokens.expiresAt, new Date()),
        ),
      )
      .limit(1);

    if (!row) {
      throw new BadRequestException('El enlace de recuperación no es válido o ya venció.');
    }
    const problem = personPasswordProblem(newPassword, {
      email: row.email,
      document: row.document,
    });
    if (problem) {
      throw new BadRequestException(problem);
    }
    const passwordHash = await hash(newPassword);

    await this.sessions.runInScope(async (tx) => {
      await tx
        .update(users)
        .set({ passwordHash, mustChangePassword: false })
        .where(eq(users.id, row.userId));
      await tx
        .update(passwordResetTokens)
        .set({ usedAt: new Date() })
        .where(eq(passwordResetTokens.id, row.tokenId));
      await this.sessions.revokeAllForUserIn(tx, row.userId, 'password_reset');
      await this.audit.recordIn(tx, {
        action: 'user.password_reset',
        entity: 'user',
        entityId: row.userId,
        actorId: row.userId,
        actorEmail: row.email,
        centerId: row.centerId,
        detail: { via: 'token' },
      });
    });
    return { ok: true };
  }

  private async send(to: string, token: string): Promise<void> {
    const link = `${appBaseUrl()}/reset-password?token=${encodeURIComponent(token)}`;
    const smtpUrl = process.env.SMTP_URL;
    if (!smtpUrl) {
      this.logger.log(`Recuperación solicitada para ${maskEmail(to)} (SMTP no configurado)`);
      if (parseBoolean(process.env.NOTIFICATIONS_DEV_ECHO) === true) {
        this.logger.log(`Enlace de recuperación para ${maskEmail(to)}: ${link}`);
      }
      return;
    }
    const transport = nodemailer.createTransport({
      url: smtpUrl,
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 15_000,
    });
    await transport.sendMail({
      from: process.env.SMTP_FROM ?? 'BienestarPro <no-reply@bienestarpro.local>',
      to,
      subject: 'Recupera tu contraseña de BienestarPro',
      text: `Abre este enlace para crear una contraseña nueva. Vence en 30 minutos y solo se puede usar una vez:\n\n${link}\n\nSi no lo solicitaste, ignora este mensaje.`,
    });
  }
}
