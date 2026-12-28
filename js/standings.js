// Cómo va la semana en un duelo, para la fila de rivales. FUNCIÓN PURA.
// Da los mismos puntos que computeSeason (js/season.js), pero solo necesita los check-ins
// de esta semana y del día anterior, así no hay que descargar el historial de cada duelo.
import { weekStart } from './dates.js';
import { computeToday, computeWeek } from './scoring.js';
import { goalFor } from './season.js';

/**
 * @param {Object} p
 * @param {Object} p.duel      { id, player_a, player_b, start_date, league_start }
 * @param {string} p.myId
 * @param {Array}  p.checkins  de cualquier duelo: aquí se filtran
 * @param {Array}  p.goals     de cualquier duelo
 * @param {string} p.today     hoy en la zona horaria del duelo
 * @returns {{ rivalId: string, diff: number, rivalToday: boolean }}
 */
export function standing({ duel, myId, checkins, goals, today }) {
  const rivalId = duel.player_a === myId ? duel.player_b : duel.player_a;
  const week = weekStart(today);
  const own = goals.filter((g) => g.duel_id === duel.id);
  const of = (id) => checkins.filter((c) => c.duel_id === duel.id && c.user_id === id);
  const points = (id) => computeWeek({
    checkins: of(id), week, from: duel.league_start || duel.start_date, today, goal: goalFor(own, id, week),
  }).points;
  return {
    rivalId,
    diff: points(myId) - points(rivalId),
    rivalToday: computeToday({ checkins: of(rivalId), startDate: duel.start_date, today }).checkedToday,
  };
}
