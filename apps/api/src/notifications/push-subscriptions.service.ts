import { BadRequestException, Injectable } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import { AuditService } from '../audit/audit.service';
import type { AuthenticatedUser } from '../auth/auth.service';
import { DbService } from '../db/db.module';
import { pushSubscriptions } from '../db/schema';
import { isSafePushEndpoint } from './push-endpoint';
import type {
  PushSubscriptionDto,
  RemovePushSubscriptionDto,
} from './dto/notifications.dto';

/** M2/RF-23: suscripciones Web Push del usuario, aisladas por centro. */
@Injectable()
export class PushSubscriptionsService {
  constructor(
    private readonly dbService: DbService,
    private readonly audit: AuditService,
  ) {}

  getPublicKey() {
    return { publicKey: process.env.VAPID_PUBLIC_KEY ?? null };
  }

  async subscribe(dto: PushSubscriptionDto, actor: AuthenticatedUser) {
    const centerId = this.requireCenter(actor);
    if (!isSafePushEndpoint(dto.endpoint)) {
      throw new BadRequestException('El endpoint push debe ser HTTPS público.');
    }
    const [subscription] = await this.dbService.withTenant(centerId, (db) =>
      db
        .insert(pushSubscriptions)
        .values({
          centerId,
          userId: actor.id,
          endpoint: dto.endpoint,
          p256dh: dto.p256dh,
          auth: dto.auth,
          userAgent: dto.userAgent?.trim() ?? null,
        })
        .onConflictDoUpdate({
          target: pushSubscriptions.endpoint,
          set: {
            centerId,
            userId: actor.id,
            p256dh: dto.p256dh,
            auth: dto.auth,
            userAgent: dto.userAgent?.trim() ?? null,
            updatedAt: new Date(),
          },
        })
        .returning({ id: pushSubscriptions.id }),
    );
    await this.audit.record({
      action: 'push.subscription_saved',
      entity: 'push_subscription',
      entityId: subscription?.id ?? null,
      actorId: actor.id,
      actorEmail: actor.email,
      centerId,
    });
    return { ok: true };
  }

  async remove(dto: RemovePushSubscriptionDto, actor: AuthenticatedUser) {
    const centerId = this.requireCenter(actor);
    await this.dbService.withTenant(centerId, (db) =>
      db
        .delete(pushSubscriptions)
        .where(
          and(
            eq(pushSubscriptions.endpoint, dto.endpoint),
            eq(pushSubscriptions.userId, actor.id),
            eq(pushSubscriptions.centerId, centerId),
          ),
        ),
    );
    await this.audit.record({
      action: 'push.subscription_removed',
      entity: 'push_subscription',
      actorId: actor.id,
      actorEmail: actor.email,
      centerId,
    });
    return { ok: true };
  }

  private requireCenter(actor: AuthenticatedUser): string {
    if (!actor.centerId) {
      throw new BadRequestException('Tu usuario no tiene centro asignado');
    }
    return actor.centerId;
  }
}
