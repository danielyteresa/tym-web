// Desafío del mes (con insignia) y logros. FUNCIONES PURAS: se deducen de los datos del duelo.
import { addDays, isWeekend } from './dates.js';
import { isPause } from './pauses.js';
import { GYM } from './activities.js';

// Un desafío por mes del año. `type`: qué se cuenta.
//   days: días entrenados · variety: actividades distintas · weekend: días de fin de semana
//   goals: semanas con la meta cumplida que terminan en el mes · kudos: felicitaciones enviadas
// Los topes dejan siempre espacio para descansar (máximo 14 días al mes).
export const CHALLENGES = Object.freeze([
  { type: 'days',    target: 12, emoji: '🚀', name: 'Despegue' },
  { type: 'goals',   target: 3,  emoji: '❤️', name: 'Corazón constante' },
  { type: 'variety', target: 3,  emoji: '🎨', name: 'Todo terreno' },
  { type: 'weekend', target: 4,  emoji: '🌤️', name: 'Finde activo' },
  { type: 'days',    target: 14, emoji: '🔨', name: 'Mano firme' },
  { type: 'kudos',   target: 8,  emoji: '🤝', name: 'Buen rival' },
  { type: 'variety', target: 4,  emoji: '🧭', name: 'Explorador' },
  { type: 'goals',   target: 4,  emoji: '🎯', name: 'Puntería' },
  { type: 'days',    target: 14, emoji: '🌱', name: 'Raíces' },
  { type: 'weekend', target: 5,  emoji: '🎃', name: 'Sin miedo al finde' },
  { type: 'goals',   target: 3,  emoji: '🍂', name: 'Paso parejo' },
  { type: 'days',    target: 12, emoji: '🎆', name: 'Cierre fuerte' },
]);

export function nextMonth(ym) {
  const [y, m] = ym.split('-').map(Number);
  return new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 7);
}

/** Días entrenados del jugador (sin pausas ni rechazados). */
function trainedRows(checkins, userId) {
  return checkins.filter((c) => c.user_id === userId && !c.rejected_at && !isPause(c.activity));
}

/**
 * Avance del desafío de un mes. Si el duelo empezó a mitad de ese mes, el objetivo baja en proporción.
 * @returns {{ ym, type, target, emoji, name, count, done }}
 */
export function monthChallenge({ ym, userId, checkins, kudos = [], weeks = [], startDate }) {
  const ch = CHALLENGES[Number(ym.slice(5)) - 1];
  const first = `${ym}-01`;
  const last = addDays(`${nextMonth(ym)}-01`, -1);
  let target = ch.target;
  if (startDate > first) {
    const total = Number(last.slice(8));
    const avail = total - Number(startDate.slice(8)) + 1;
    target = Math.max(1, Math.ceil((ch.target * avail) / total));
  }
  const inMonth = (d) => d >= first && d <= last && d >= startDate;
  const rows = trainedRows(checkins, userId).filter((c) => inMonth(c.day));
  let count = 0;
  if (ch.type === 'days') count = new Set(rows.map((c) => c.day)).size;
  if (ch.type === 'variety') count = new Set(rows.map((c) => c.activity || GYM)).size;
  if (ch.type === 'weekend') count = rows.filter((c) => isWeekend(c.day)).length;
  if (ch.type === 'kudos') count = kudos.filter((k) => k.from_user === userId && inMonth(k.day)).length;
  if (ch.type === 'goals') count = weeks.filter((w) => w.met && inMonth(addDays(w.week, 6))).length;
  return { ...ch, ym, target, count: Math.min(count, target), done: count >= target };
}

/** Semanas (cerradas y la actual) con la meta cumplida o no, para los desafíos de tipo 'goals'. */
export function goalWeeks(season, userId) {
  return [
    ...season.weeks.map((w) => ({ week: w.week, met: w.stats[userId].goalMet })),
    { week: season.week, met: season.current[userId].goalMet },
  ];
}

/** Insignias ganadas, de la más nueva a la más antigua. */
export function monthBadges({ userId, checkins, kudos, weeks, startDate, today }) {
  const out = [];
  for (let ym = startDate.slice(0, 7); ym <= today.slice(0, 7); ym = nextMonth(ym)) {
    const c = monthChallenge({ ym, userId, checkins, kudos, weeks, startDate });
    if (c.done) out.unshift(c);
  }
  return out;
}

/** Logros permanentes: [{ key, emoji, name, detail, count, target, done }]. */
export function achievements({ userId, checkins, kudos = [], totals }) {
  const rows = trainedRows(checkins, userId);
  const variety = new Set(rows.map((c) => c.activity || GYM)).size;
  const sent = kudos.filter((k) => k.from_user === userId).length;
  return [
    { key: 'primera',   emoji: '👟', name: 'Primer paso',      detail: 'Marca tu primer entrenamiento',  count: rows.length, target: 1 },
    { key: 'meta',      emoji: '✅', name: 'Meta cumplida',    detail: 'Cumple tu meta una semana',      count: totals.goalWeeks, target: 1 },
    { key: 'mes',       emoji: '🔥', name: 'Mes de fuego',     detail: '4 semanas seguidas con meta',    count: totals.bestStreak, target: 4 },
    { key: 'victorias', emoji: '🏆', name: 'Coleccionista',    detail: 'Gana 5 semanas',                 count: totals.wins, target: 5 },
    { key: 'cincuenta', emoji: '💪', name: 'Medio centenar',   detail: '50 entrenamientos',              count: rows.length, target: 50 },
    { key: 'variado',   emoji: '🎨', name: 'De todo un poco',  detail: 'Prueba 4 actividades distintas', count: variety, target: 4 },
    { key: 'fairplay',  emoji: '🤝', name: 'Juego limpio',     detail: 'Felicita a tu rival 20 veces',   count: sent, target: 20 },
    { key: 'diamante',  emoji: '💎', name: 'Lo más alto',      detail: 'Llega a la liga Diamante',       count: totals.bestLeague, target: 4 },
  ].map((a) => ({ ...a, count: Math.min(a.count, a.target), done: a.count >= a.target }));
}
