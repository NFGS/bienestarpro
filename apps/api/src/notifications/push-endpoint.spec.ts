import { describe, expect, it } from 'vitest';
import { isSafePushEndpoint } from './push-endpoint';

describe('endpoint Web Push seguro', () => {
  it.each([
    'https://fcm.googleapis.com/fcm/send/abc',
    'https://updates.push.services.mozilla.com/wpush/v2/abc',
    'https://push.example.test/send/abc',
  ])('acepta HTTPS público: %s', (endpoint) => {
    expect(isSafePushEndpoint(endpoint)).toBe(true);
  });

  it.each([
    'http://push.example.test/send/abc',
    'https://localhost/send/abc',
    'https://127.0.0.1/send/abc',
    'https://10.0.0.5/send/abc',
    'https://192.168.1.10/send/abc',
    'https://172.20.0.5/send/abc',
    'https://169.254.169.254/latest/meta-data',
    'https://[::1]/send/abc',
    'https://[fd00::1]/send/abc',
    'https://user:pass@push.example.test/send/abc',
  ])('rechaza endpoint privado, HTTP o con credenciales: %s', (endpoint) => {
    expect(isSafePushEndpoint(endpoint)).toBe(false);
  });
});
