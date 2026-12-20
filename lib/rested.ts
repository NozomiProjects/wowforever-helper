/** Estimación de experiencia de descanso (asume que el personaje salió en posada/ciudad). */

export const MAX_RESTED_HOURS = 240; // 10 días = tope
export const RESTED_MAX_LEVEL = 60;

export type Rested = {
  /** % del tope de descanso acumulado (0-100) */
  percent: number;
  hours: number;
  full: boolean;
};

/**
 * 5% de la barra de nivel cada 8 horas, con tope a las 240 h (10 días).
 * `percent` se expresa respecto a ese tope, de modo que 10+ días = 100%.
 * Devuelve null si el personaje ya es nivel 60 o no hay fecha de última conexión.
 */
export function estimateRested(level: number, lastLogin: number | null | undefined, now = Date.now()): Rested | null {
  if (!lastLogin || level >= RESTED_MAX_LEVEL) return null;
  const hours = Math.max(0, (now - lastLogin) / 3_600_000);
  const percent = Math.min(100, Math.floor((Math.min(hours, MAX_RESTED_HOURS) / MAX_RESTED_HOURS) * 100));
  return { percent, hours, full: hours >= MAX_RESTED_HOURS };
}

export const RESTED_TOOLTIP =
  "Estimación basada en la última conexión: asume que el personaje cerró sesión en una posada o ciudad (5% de la barra de nivel cada 8 horas, tope a los 10 días). No es el valor exacto del juego.";
