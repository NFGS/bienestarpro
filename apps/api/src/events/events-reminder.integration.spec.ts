import 'reflect-metadata';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { events } from '../db/schema';
import { EventsReminderScheduler } from './events-reminder.scheduler';
import { createTwoCenters, type TestCenter, type TwoCenters } from '../test-utils/two-centers';

describe('RF-27 recordatorios de eventos', () => {
  let ctx: TwoCenters;
  let A: TestCenter;
  let eventId: string;

  beforeAll(async () => {
    ctx = await createTwoCenters({ tag: 'rf27', enableModules: ['snacks'], learnerConsent: true });
    A = ctx.A;
    const created = await ctx.call(A.users.coordinacion, 'POST', '/api/events', {
      date: '2099-12-20',
      journey: 'manana',
      reminderAt: new Date(Date.now() - 60_000).toISOString(),
    });
    expect(created.statusCode, created.body).toBe(201);
    eventId = (created.json() as { id: string }).id;
    const published = await ctx.call(A.users.coordinacion, 'POST', `/api/events/${eventId}/publish`);
    expect(published.statusCode, published.body).toBe(200);
  });

  afterAll(async () => {
    await ctx?.cleanup();
  });

  it('encola el recordatorio una sola vez para los convocados', async () => {
    const scheduler = ctx.app.get(EventsReminderScheduler);
    const first = await scheduler.runNow({ centerIds: [A.id] });
    expect(first.reminders).toBe(1);
    const [event] = await ctx.inTenant(A, (db) =>
      db.select().from(events).where(eq(events.id, eventId)),
    );
    expect(event.reminderSentAt).not.toBeNull();
    expect((await scheduler.runNow({ centerIds: [A.id] })).reminders).toBe(0);
  });
});
