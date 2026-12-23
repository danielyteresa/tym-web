// Puntuación de una semana (lunes a domingo). FUNCIONES PURAS: sin DOM, sin red, sin Date.now().
// Con los mismos datos, ambos jugadores obtienen exactamente el mismo resultado.
//
// No hay penalizaciones: los puntos de la semana nunca bajan de 0 y descansar no resta.
//  - Gym 4 · actividad especial 2 (4 el día después de estar enfermo) · fin de semana +4.
//  - Bono al cumplir la meta semanal que eligió cada uno.
//  - Bono de equilibrio: meta cumplida y al menos un día sin entrenar.
//  - Solo suman 6 entrenamientos por semana: el 7.º no da puntos.
//  - Los días enfermo bajan la meta en proporción; con 4 o más, la semana queda en tregua.

import { addDays, dayRange, isWeekend } from './dates.js';
import { GYM } from './activities.js';
import { isPause, SICK } from './pauses.js';

export const POINTS = Object.freeze({
  base: 4,
  special: 2,      // actividad especial (saltar la cuerda, 10 mil pasos...)
  comeback: 4,     // regreso suave: actividad especial el día después de estar enfermo
  weekend: 4,
  balance: 4,      // meta cumplida y al menos un día de descanso
  overtrain: 0,    // 7.º entrenamiento de la semana
});

/** Metas que se pueden elegir (días de entrenamiento por semana) y su bono. */
export const GOAL_BONUS = Object.freeze({ 3: 10, 4: 12, 5: 14 });
export const GOALS = Object.freeze([3, 4, 5]);
export const DEFAULT_GOAL = 4;
export const MAX_SCORED = 6;       // entrenamientos por semana que suman
export const TRUCE_SICK_DAYS = 4;  // días enfermo que dejan la semana en tregua

/** día -> actividad, sin rechazados. Si hubiera dos filas, gana la de gym. */
export function dayMap(checkins) {
  const m = new Map();
  for (const c of checkins || []) {
    if (c.rejected_at) continue;
    if (m.get(c.day) !== GYM) m.set(c.day, c.activity || GYM);
  }
  return m;
}

/** Meta ajustada a los días disponibles (semana empezada a medias o días enfermo). */
export function neededDays(goal, available) {
  if (available >= 7) return goal;
  return Math.min(goal, Math.max(1, Math.ceil((goal * available) / 7)));
}

/**
 * @param {Object} p
 * @param {Array<{day:string, activity?:string, rejected_at?:string|null}>} p.checkins  los del jugador
 * @param {string} p.week   lunes de la semana
 * @param {string} p.from   primer día que cuenta (inicio del duelo si cae a mitad de semana)
 * @param {string} p.today
 * @param {number} p.goal   meta semanal elegida
 */
export function computeWeek({ checkins, week, from = week, today, goal = DEFAULT_GOAL }) {
  const map = dayMap(checkins);
  const days = dayRange(from > week ? from : week, addDays(week, 6));
  const past = days.filter((d) => d <= today);
  const sick = past.filter((d) => map.get(d) === SICK).length;
  const needed = neededDays(goal, days.length - sick);

  const events = [];
  const add = (day, type, points) => events.push({ day, type, points });
  let trained = 0;
  let rested = 0;
  for (const d of past) {
    const act = map.get(d);
    if (act && !isPause(act)) {
      trained += 1;
      if (trained > MAX_SCORED) { add(d, 'overtrain', POINTS.overtrain); continue; }
      if (act === GYM) add(d, 'base', POINTS.base);
      else if (map.get(addDays(d, -1)) === SICK) add(d, 'comeback', POINTS.comeback);
      else add(d, 'special', POINTS.special);
      if (isWeekend(d)) add(d, 'weekend', POINTS.weekend);
      if (trained === needed) add(d, 'goal', GOAL_BONUS[goal]);
    } else if (act || d < today) {
      rested += 1;      // pausa marcada, o día cerrado sin entrenar
    }
  }
  const goalMet = trained >= needed;
  if (goalMet && rested > 0) add(past[past.length - 1], 'balance', POINTS.balance);

  return {
    week,
    points: events.reduce((a, e) => a + e.points, 0),
    events,
    trained, rested, sick,
    goal, needed, goalMet,
    left: Math.max(0, needed - trained),
    truce: sick >= TRUCE_SICK_DAYS,
  };
}

/** Puntos de una semana agrupados por tipo: [{ type, count, points }]. */
export function groupEvents(events) {
  const out = new Map();
  for (const e of events) {
    const g = out.get(e.type) || { type: e.type, count: 0, points: 0 };
    g.count += 1; g.points += e.points;
    out.set(e.type, g);
  }
  return [...out.values()];
}

/** Cómo está el jugador hoy (para el botón, las alertas y el personaje). */
export function computeToday({ checkins, startDate, today }) {
  const map = dayMap((checkins || []).filter((c) => c.day >= startDate && c.day <= today));
  const act = map.get(today);
  let missRun = 0;      // días cerrados seguidos sin marcar nada
  for (let d = addDays(today, -1); d >= startDate && !map.has(d); d = addDays(d, -1)) missRun += 1;
  if (act) missRun = 0;
  return {
    checkedToday: !!act && !isPause(act),
    pauseToday: isPause(act) ? act : null,
    comebackToday: map.get(addDays(today, -1)) === SICK && !act,
    missRun,
  };
}
