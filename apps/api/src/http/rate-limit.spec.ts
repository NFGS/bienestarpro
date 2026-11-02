import { HttpException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { buildRateLimitError, classifyRoute } from './rate-limit';

describe('classifyRoute', () => {
  it.each([
    ['POST', '/api/auth/login', 'login'],
    ['POST', '/api/public/confirmations', 'public'],
    ['GET', '/api/public/cualquier-cosa', 'public'],
    ['GET', '/api/health', 'global'],
    ['GET', '/api/auth/me', 'global'],
    ['POST', '/api/auth/totp/activate', 'global'],
    ['GET', '/api/users', 'global'],
  ])('%s %s cae en el grupo %s', (method, route, expected) => {
    expect(classifyRoute(method, route)).toBe(expected);
  });

  it('el límite de ingreso es solo para POST', () => {
    expect(classifyRoute('GET', '/api/auth/login')).toBe('global');
    expect(classifyRoute('PUT', '/api/auth/login')).toBe('global');
  });

  it('una ruta no resuelta (404, otra mayúscula o barra final) usa el grupo general', () => {
    expect(classifyRoute('POST', undefined)).toBe('global');
    expect(classifyRoute('POST', '/api/Auth/login')).toBe('global');
    expect(classifyRoute('POST', '/api/auth/login/')).toBe('global');
    expect(classifyRoute('GET', '/api/public')).toBe('global');
    expect(classifyRoute('GET', '/api/publico/x')).toBe('global');
  });
});

describe('buildRateLimitError', () => {
  function bodyOf(error: HttpException): Record<string, unknown> {
    return error.getResponse() as Record<string, unknown>;
  }

  it('responde 429 con cuerpo en español', () => {
    const error = buildRateLimitError('global', 42);
    expect(error).toBeInstanceOf(HttpException);
    expect(error.getStatus()).toBe(429);
    expect(bodyOf(error)).toEqual({
      statusCode: 429,
      error: 'Too Many Requests',
      code: 'rate_limited',
      message: 'Hiciste demasiadas solicitudes desde esta conexión. Espera 42 segundos e inténtalo de nuevo.',
    });
  });

  it('el grupo de ingreso tiene su propio texto y redondea a minutos', () => {
    const error = buildRateLimitError('login', 61);
    expect(bodyOf(error).message).toBe(
      'Hiciste demasiados intentos de ingreso desde esta conexión. Espera 2 minutos e inténtalo de nuevo.',
    );
  });
});
