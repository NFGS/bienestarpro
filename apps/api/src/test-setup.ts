import 'reflect-metadata';

/** Carga el `.env` local antes de que las pruebas importen la aplicación. */
try {
  process.loadEnvFile();
} catch {
  // Sin archivo .env: variables del entorno (CI).
}

// Pruebas deterministas: el relay de notificaciones no arranca solo; cada
// spec que lo necesite invoca `relay.tick()` explícitamente.
process.env.NOTIFICATIONS_RELAY_ENABLED = 'false';

// El planificador de recordatorios de reuniones (M8) tampoco arranca solo:
// las pruebas invocan `runReminders()` de forma explícita.
process.env.MEETINGS_SCHEDULER_ENABLED = 'false';

// El limitador de uso por IP no debe interferir con las suites (todas llaman desde
// 127.0.0.1 y varias inician sesión decenas de veces). Solo las pruebas propias del
// limitador (http/rate-limit.integration.spec.ts) lo encienden de forma explícita.
process.env.RATE_LIMIT_ENABLED = 'false';

// Sin ruido en la salida de las pruebas: las que verifican registros crean su propio
// registrador con un destino en memoria.
process.env.LOG_LEVEL = 'silent';

// El planificador de informes tampoco arranca en pruebas; cada spec invoca `runScheduled()`.
process.env.REPORTS_SCHEDULER_ENABLED = 'false';

// La purga diaria de visitantes se invoca explícitamente en las pruebas.
process.env.VISITORS_RETENTION_SCHEDULER_ENABLED = 'false';

process.env.PUBLICATIONS_SCHEDULER_ENABLED = 'false';

process.env.EVENTS_REMINDER_SCHEDULER_ENABLED = 'false';
