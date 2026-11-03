/** Enlace de confirmación que viaja en la convocatoria (RF-15). */
export function buildConfirmUrl(qrToken: string): string {
  const base = process.env.PUBLIC_CONFIRM_BASE_URL;
  return base ? `${base}?token=${qrToken}` : `token de confirmación: ${qrToken}`;
}
