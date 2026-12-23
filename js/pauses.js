// Días de pausa: "Estoy descansando" y "Estoy enfermo". FUNCIONES PURAS.
//
// Ninguna suma ni resta puntos. Las reglas viven aquí y en la función SQL public.pause_check
// (supabase/migrations/009_weekly_league.sql). Si cambias una, cambia la otra.
//
//  - Descanso: libre, sin tope. No da ventaja: solo le cuenta al rival que hoy toca descansar.
//    Se elige el mismo día. Tampoco es obligatorio marcarlo: un día vacío no resta.
//  - Enfermo: baja la meta de la semana (js/scoring.js), por eso tiene límites: hasta 5 días
//    por mes, máximo 5 seguidos, y solo hoy o ayer (si ayer es de esta semana).
//  - Si ese día ya marcaste algo (ejercicio o pausa), no se puede.

import { addDays, weekStart } from './dates.js';

export const REST = 'descanso';
export const SICK = 'enfermo';

export const PAUSES = Object.freeze([
  { key: REST, label: 'Descansando', emoji: '🛌' },
  { key: SICK, label: 'Enfermo',     emoji: '🤒' },
]);

export const PAUSE_LIMITS = Object.freeze({
  sickPerMonth: 5,
  maxRun: 5,          // días enfermo seguidos
});

export function isPause(key) {
  return key === REST || key === SICK;
}

export function pauseInfo(key) {
  return PAUSES.find((p) => p.key === key) || null;
}

/** día -> actividad, sin rechazados. Un día con dos filas (no debería pasar) se queda con la primera. */
function dayMap(checkins) {
  const m = new Map();
  for (const c of checkins || []) {
    if (c.rejected_at) continue;
    if (!m.has(c.day)) m.set(c.day, c.activity || 'gym');
  }
  return m;
}

/** Días enfermo seguidos que quedarían alrededor de `day` si se marcara. */
function sickRun(map, day) {
  let n = 1;
  for (let d = addDays(day, -1); map.get(d) === SICK; d = addDays(d, -1)) n += 1;
  for (let d = addDays(day, 1); map.get(d) === SICK; d = addDays(d, 1)) n += 1;
  return n;
}

/** Primer día en que se puede marcar "enfermo": ayer, salvo que sea de otra semana o antes del duelo. */
export function firstSickDay(today, startDate) {
  return [addDays(today, -1), weekStart(today), startDate].reduce((a, b) => (a > b ? a : b));
}

/**
 * ¿Se puede marcar `kind` el día `day`?
 * @param {Object} p
 * @param {Array<{day:string, activity?:string, rejected_at?:string|null}>} p.checkins  los del jugador
 * @param {string} p.startDate
 * @param {string} p.today
 * @param {string} p.day
 * @param {'descanso'|'enfermo'} p.kind
 * @returns {{ ok: true } | { ok: false, reason: string }}
 */
export function pauseCheck({ checkins, startDate, today, day, kind }) {
  const no = (reason) => ({ ok: false, reason });
  if (!isPause(kind)) return no('bad_kind');
  if (day > today || day < startDate) return no('day_closed');
  if (kind === REST && day !== today) return no('rest_today_only');
  if (kind === SICK && day < firstSickDay(today, startDate)) return no('day_closed');

  const all = (checkins || []).filter((c) => c.day <= today);
  if (all.some((c) => c.day === day)) return no('day_taken');
  const map = dayMap(all);

  if (kind === REST) return { ok: true };

  if (sickInMonth(map, day.slice(0, 7)) >= PAUSE_LIMITS.sickPerMonth) return no('sick_limit');
  if (sickRun(map, day) > PAUSE_LIMITS.maxRun) return no('pause_run');
  return { ok: true };
}

function sickInMonth(map, ym) {
  return [...map].filter(([d, a]) => a === SICK && d.slice(0, 7) === ym).length;
}

/** Días de enfermedad que le quedan al jugador en el mes 'YYYY-MM'. */
export function sickLeft(checkins, ym) {
  return Math.max(0, PAUSE_LIMITS.sickPerMonth - sickInMonth(dayMap(checkins), ym));
}
