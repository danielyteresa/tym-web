// Alertas contextuales. FUNCIÓN PURA. Si no hay ninguna, el marcador muestra la frase de coach.js.
import { COPY } from './copy.js';

/**
 * @param {Object} p
 * @param {object} p.me, p.rival      estado de hoy (computeToday)
 * @param {object} p.wk               mi semana (computeWeek)
 * @param {object|null} p.prevWk      mi semana antes del último toque (solo al marcar)
 * @param {number} p.daysLeft         días que quedan de semana, hoy incluido
 * @param {string|null} p.kudos       emoji con que el rival felicitó mi entrenamiento de hoy o ayer
 * @returns {Array<{ id:string, text:string, ephemeral:boolean }>}
 */
export function deriveAlerts({ me, rival, wk, prevWk = null, daysLeft, kudos = null }) {
  const out = [];
  const push = (id, text, ephemeral = false) => out.push({ id, text, ephemeral });

  if (prevWk && !prevWk.goalMet && wk.goalMet) push('goal', COPY.alertGoal, true);

  const meFree = !me.checkedToday && !me.pauseToday;   // hoy sin marcar nada
  if (rival.pauseToday === 'enfermo') push('rivalSick', COPY.alertRivalSick);
  if (kudos) push('kudos', COPY.alertKudos(kudos));
  if (meFree && me.comebackToday) push('comeback', COPY.alertComeback);
  if (meFree && wk.trained >= 6) push('overtrain', COPY.alertOvertrain);
  else if (meFree && !wk.goalMet && wk.left >= daysLeft) push('tight', COPY.alertTight(wk.left));
  else if (meFree && rival.checkedToday) push('rivalChecked', COPY.alertRivalChecked);
  if (rival.pauseToday === 'descanso') push('rivalRest', COPY.alertRivalRest);
  return out;
}
