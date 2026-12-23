// Calendario mensual del duelo. monthCells y monthCounts son puras; calendarDialog dibuja.
import { COPY } from './copy.js';
import { addDays, dayRange, weekStart } from './dates.js';
import { isPause, REST } from './pauses.js';
import { h, icon, render } from './ui.js';

const PREV = '<path d="M15 5l-7 7 7 7"/>';
const NEXT = '<path d="M9 5l7 7-7 7"/>';

/** Suma n meses a un 'YYYY-MM'. */
export function addMonths(ym, n) {
  const [y, m] = ym.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7);
}

/** Casillas del mes, de lunes a domingo: null para los huecos iniciales y 'YYYY-MM-DD' para los días. */
export function monthCells(ym) {
  const first = `${ym}-01`;
  const last = addDays(`${addMonths(ym, 1)}-01`, -1);
  const lead = dayRange(weekStart(first), first).length - 1;
  return [...Array(lead).fill(null), ...dayRange(first, last)];
}

/** Días entrenados, de descanso y enfermo en el mes. Los rechazados no cuentan. */
export function monthCounts({ checkins, ym, startDate, today }) {
  const out = { trained: 0, rests: 0, sick: 0 };
  for (const c of checkins) {
    if (c.rejected_at || c.day.slice(0, 7) !== ym || c.day < startDate || c.day > today) continue;
    if (!isPause(c.activity)) out.trained += 1;
    else if (c.activity === REST) out.rests += 1;
    else out.sick += 1;
  }
  return out;
}

/**
 * Abre el calendario (solo lectura).
 * `players`: [{ side:'me'|'rival', name, checkins }]
 * `cellFor(side, day)`: { sym, cls, label }, los mismos símbolos del historial.
 */
export function calendarDialog({ players, startDate, today, cellFor }) {
  const minMonth = startDate.slice(0, 7);
  const maxMonth = today.slice(0, 7);
  let ym = maxMonth;
  let player = players[0];

  const title = h('h2', { id: 'cal-title', class: 'cal__title', 'aria-live': 'polite' });
  const prev = h('button', { class: 'cal__nav', type: 'button', 'aria-label': COPY.calPrev, onclick: () => go(-1) }, icon(PREV, 22));
  const next = h('button', { class: 'cal__nav', type: 'button', 'aria-label': COPY.calNext, onclick: () => go(1) }, icon(NEXT, 22));
  const tabs = players.map((p) => h('button', {
    class: `cal__tab cal__tab--${p.side}`, type: 'button', onclick: () => { player = p; draw(); },
  }, p.name));
  const grid = h('div');
  const summary = h('p', { class: 'cal__summary' });

  function go(n) { ym = addMonths(ym, n); draw(); }

  function draw() {
    const [y, m] = ym.split('-').map(Number);
    title.textContent = `${COPY.months[m - 1]} ${y}`;
    prev.disabled = ym <= minMonth;
    next.disabled = ym >= maxMonth;
    tabs.forEach((t, i) => t.setAttribute('aria-pressed', String(players[i] === player)));

    // hist__row--* solo aporta los colores del jugador a las casillas
    grid.className = `cal__grid hist__row--${player.side}`;
    render(grid,
      [1, 2, 3, 4, 5, 6, 0].map((d) => h('span', { class: 'hist__day', 'aria-hidden': 'true' }, COPY.weekdaysShort[d])),
      monthCells(ym).map((day) => {
        if (!day) return h('span');
        const num = Number(day.slice(8));
        const out = day < startDate || day > today;
        const c = out ? { sym: '', cls: 'is-none', label: '' } : cellFor(player.side, day);
        return h('div', { class: `cal__day${day === today ? ' is-today' : ''}` },
          h('span', { class: 'cal__num' }, String(num)),
          h('span', { class: `hist__cell ${c.cls}`, title: c.label || null, 'aria-hidden': 'true' }, c.sym),
          c.label && h('span', { class: 'sr-only' }, c.label));
      }));

    const n = monthCounts({ checkins: player.checkins, ym, startDate, today });
    summary.textContent = COPY.calSummary(player.side === 'me', player.name, n);
  }

  const dlg = h('dialog', { class: 'dialog cal', 'aria-labelledby': 'cal-title' },
    h('div', { class: 'cal__head' }, prev, title, next),
    h('div', { class: 'cal__tabs', role: 'group', 'aria-label': COPY.calWho }, tabs),
    grid,
    summary,
    h('div', { class: 'dialog__actions' },
      h('button', { class: 'btn btn--text', type: 'button', onclick: () => dlg.close() }, COPY.calClose)),
  );
  dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });   // tocar fuera
  dlg.addEventListener('close', () => dlg.remove());
  draw();
  document.body.append(dlg);
  dlg.showModal();
}
