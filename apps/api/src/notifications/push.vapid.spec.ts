import { generateKeyPairSync, randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  generateRequestDetails,
  generateVAPIDKeys,
  setVapidDetails,
} from 'web-push';

/**
 * Prueba de criptografía real (sin red): genera un par VAPID efímero, una suscripción P-256 y
 * construye la solicitud que `web-push` enviaría. Falla si el JWT VAPID o el cifrado AES128GCM
 * dejan de producirse.
 */
describe('Web Push VAPID real', () => {
  it('genera el JWT VAPID y el cuerpo cifrado para una suscripción válida', () => {
    const vapid = generateVAPIDKeys();
    const pair = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
    const publicKey = pair.publicKey
      .export({ type: 'spki', format: 'der' })
      .subarray(-65)
      .toString('base64url');
    const auth = randomBytes(16).toString('base64url');

    setVapidDetails('mailto:test@bienestarpro.local', vapid.publicKey, vapid.privateKey);
    const request = generateRequestDetails(
      {
        endpoint: 'https://push.example.test/send/real',
        keys: { p256dh: publicKey, auth },
      },
      JSON.stringify({ title: 'Prueba', body: 'VAPID real' }),
      { TTL: 3600 },
    );

    expect(request.headers.Authorization).toMatch(/^vapid t=/);
    expect(request.headers['Content-Encoding']).toBe('aes128gcm');
    expect(request.body?.length ?? 0).toBeGreaterThan(0);
  });
});
