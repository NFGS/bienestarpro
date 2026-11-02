/**
 * Texto de espera en español para mensajes al usuario ("1 minuto", "14 minutos",
 * "30 segundos"). Redondea hacia arriba: nunca promete menos tiempo del real.
 */
export function formatWaitTime(seconds: number): string {
  const total = Math.max(1, Math.ceil(seconds));
  if (total < 60) {
    return `${total} ${total === 1 ? 'segundo' : 'segundos'}`;
  }
  const minutes = Math.ceil(total / 60);
  return `${minutes} ${minutes === 1 ? 'minuto' : 'minutos'}`;
}
