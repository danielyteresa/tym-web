// Actividades que se pueden marcar. 'gym' es la normal; las demás son especiales:
// valen menos puntos, mantienen la racha y el rival puede rechazarlas (48 h).
// Las claves deben coincidir con supabase/migrations/007_activities.sql
// (lo comprueba `node --test`). Si cambias una CLAVE, cambia también el SQL.

export const GYM = 'gym';

export const ACTIVITIES = Object.freeze([
  { key: 'gym',    label: 'Gym',              emoji: '🏋️' },
  { key: 'cuerda', label: 'Saltar la cuerda', emoji: '🪢' },
  { key: 'pasos',  label: '10 mil pasos',     emoji: '👟' },
  { key: 'correr', label: 'Correr',           emoji: '🏃' },
  { key: 'bici',   label: 'Bici',             emoji: '🚲' },
  { key: 'nadar',  label: 'Nadar',            emoji: '🏊' },
]);

/** Horas que tiene el rival para rechazar una actividad especial. */
export const REJECT_WINDOW_HOURS = 48;

const BY_KEY = Object.fromEntries(ACTIVITIES.map((a) => [a.key, a]));

/** Datos de una actividad; las claves desconocidas se tratan como gym. */
export function activityInfo(key) {
  return BY_KEY[key] || BY_KEY[GYM];
}

/** Actividad especial: no es gym ni una pausa (descanso / enfermo, ver pauses.js). */
export function isSpecial(key) {
  const k = key || GYM;
  return k !== GYM && k !== 'descanso' && k !== 'enfermo';
}

/** true si el rival todavía puede rechazar este check-in. */
export function canReject(checkin, now = Date.now()) {
  if (!checkin || !isSpecial(checkin.activity) || checkin.rejected_at) return false;
  const created = new Date(checkin.created_at).getTime();
  if (Number.isNaN(created)) return false;
  return now - created < REJECT_WINDOW_HOURS * 3600 * 1000;
}
