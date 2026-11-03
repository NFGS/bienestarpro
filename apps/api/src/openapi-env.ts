process.env.DATABASE_URL ??= 'postgres://bienestarpro_app:no-usar@127.0.0.1:1/bienestarpro';
process.env.JWT_SECRET ??= 'openapi-generation-secret-0123456789abcdef';
process.env.TOTP_ENCRYPTION_KEY ??=
  '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
process.env.MEETINGS_SCHEDULER_ENABLED = 'false';
process.env.REPORTS_SCHEDULER_ENABLED = 'false';
process.env.PUBLICATIONS_SCHEDULER_ENABLED = 'false';
process.env.EVENTS_REMINDER_SCHEDULER_ENABLED = 'false';
process.env.VISITORS_RETENTION_SCHEDULER_ENABLED = 'false';
