// Temporada del duelo: semanas cerradas, medallas, ligas, rachas y escudos. FUNCIONES PURAS.
// Todo se deduce de los check-ins, las metas y los pactos: no hay nada que "cerrar" en el
// servidor. Si se rechaza una actividad del domingo, el resultado se recalcula solo.

import { addDays, weekStart } from './dates.js';
import { computeWeek, DEFAULT_GOAL } from './scoring.js';

export const LEAGUES = Object.freeze([
  { key: 'bronce',   name: 'Bronce',   emoji: '🥉' },
  { key: 'plata',    name: 'Plata',    emoji: '🥈' },
  { key: 'oro',      name: 'Oro',      emoji: '🥇' },
  { key: 'platino',  name: 'Platino',  emoji: '💠' },
  { key: 'diamante', name: 'Diamante', emoji: '💎' },
]);
const TOP = LEAGUES.length - 1;

export const SHIELD_EVERY = 4;   // semanas seguidas cumpliendo la meta para ganar un escudo
export const SHIELD_MAX = 2;

/** Meta vigente en una semana: la última elegida hasta ese lunes. */
export function goalFor(goals, userId, week) {
  let best = null;
  for (const g of goals || []) {
    if (g.user_id !== userId || g.week_start > week) continue;
    if (!best || g.week_start > best.week_start) best = g;
  }
  return best ? best.goal : DEFAULT_GOAL;
}

/** Cambio de liga de una semana: 'up' | 'stay' | 'down'. */
export function leagueMove({ goalMet, result }) {
  if (goalMet) return result === 'lose' ? 'stay' : 'up';
  return result === 'win' ? 'stay' : 'down';
}

/** Resultado de `id` frente al otro. Con 0 a 0 nadie gana. */
function resultFor(mine, other) {
  if (mine.points === other.points) return mine.points === 0 ? 'none' : 'tie';
  return mine.points > other.points ? 'win' : 'lose';
}

/**
 * @param {Object} p
 * @param {Array}  p.checkins    de los dos jugadores ({ user_id, day, activity, rejected_at })
 * @param {Array}  p.goals       [{ user_id, week_start, goal }]
 * @param {Array}  p.pacts       [{ week_start, requested_by, rematch, stake, accepted_at }]
 * @param {[string,string]} p.players
 * @param {string} p.start       primer día de la temporada
 * @param {string} p.today
 */
export function computeSeason({ checkins, goals = [], pacts = [], players, start, today }) {
  const byUser = Object.fromEntries(players.map((id) => [id, (checkins || []).filter((c) => c.user_id === id)]));
  const state = Object.fromEntries(players.map((id) => [id, {
    league: 0, bestLeague: 0, medals: 0, wins: 0, streak: 0, bestStreak: 0, shields: 0, goalWeeks: 0,
  }]));
  const thisWeek = weekStart(today);
  const statsFor = (week) => Object.fromEntries(players.map((id) => [id, computeWeek({
    checkins: byUser[id], week, from: start, today, goal: goalFor(goals, id, week),
  })]));

  const weeks = [];
  for (let week = weekStart(start); week < thisWeek; week = addDays(week, 7)) {
    const stats = statsFor(week);
    const truce = players.some((id) => stats[id].truce);
    const [a, b] = players;
    const res = { [a]: resultFor(stats[a], stats[b]), [b]: resultFor(stats[b], stats[a]) };
    const winner = truce ? null : players.find((id) => res[id] === 'win') ?? null;
    const medals = isRematch(pacts, week, weeks.at(-1), players) ? 2 : 1;
    const moves = {};

    for (const id of players) {
      const s = state[id];
      if (id === winner) { s.wins += 1; s.medals += medals; }
      if (truce) { moves[id] = 'truce'; continue; }      // semana congelada: nada cambia
      const met = stats[id].goalMet;
      let move = leagueMove({ goalMet: met, result: res[id] });
      if (met) {
        s.goalWeeks += 1;
        s.streak += 1;
        s.bestStreak = Math.max(s.bestStreak, s.streak);
        if (s.streak % SHIELD_EVERY === 0) s.shields = Math.min(SHIELD_MAX, s.shields + 1);
      } else if (s.shields > 0 && s.streak > 0) {
        s.shields -= 1;            // el escudo guarda la racha y la liga
        move = 'shield';
      } else {
        s.streak = 0;
      }
      if (move === 'up') { if (s.league < TOP) s.league += 1; else move = 'stay'; }
      if (move === 'down') { if (s.league > 0) s.league -= 1; else move = 'stay'; }
      s.bestLeague = Math.max(s.bestLeague, s.league);
      moves[id] = move;
    }
    const tie = !truce && res[a] === 'tie';
    weeks.push({ week, stats, winner, tie, truce, medals, moves, number: weeks.length + 1 });
  }

  const current = statsFor(thisWeek);
  // La racha que se muestra ya incluye esta semana si la meta está cumplida.
  const totals = Object.fromEntries(players.map((id) => [id, {
    ...state[id], streakShown: state[id].streak + (current[id].goalMet && !current[id].truce ? 1 : 0),
  }]));
  return {
    week: thisWeek,
    number: weeks.length + 1,
    daysLeft: Math.round((Date.parse(addDays(thisWeek, 7)) - Date.parse(today)) / 86400000),
    current,
    truce: players.some((id) => current[id].truce),
    rematch: isRematch(pacts, thisWeek, weeks.at(-1), players),
    weeks,
    totals,
  };
}

/** Revancha aceptada: la pidió quien perdió la semana anterior. La medalla vale doble. */
export function isRematch(pacts, week, prev, players) {
  if (!prev?.winner) return false;
  const loser = players.find((id) => id !== prev.winner);
  return (pacts || []).some((p) => p.week_start === week && p.accepted_at && p.rematch && p.requested_by === loser);
}

/** Qué pasaría con la liga si la semana terminara ahora: 'up' | 'stay' | 'down' | 'truce'. */
export function projectedMove(season, id, rivalId) {
  if (season.truce) return 'truce';
  const mine = season.current[id];
  const move = leagueMove({ goalMet: mine.goalMet, result: resultFor(mine, season.current[rivalId]) });
  const { league } = season.totals[id];
  if ((move === 'up' && league === TOP) || (move === 'down' && league === 0)) return 'stay';
  return move;
}
