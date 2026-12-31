// Diálogos de la semana: desglose, meta, detalle de un día, resultado, revancha y vitrina.
// Cada función abre un <dialog> y resuelve con lo que eligió la persona (o null).
import { COPY } from './copy.js';
import { h, render } from './ui.js';
import { GOALS, GOAL_BONUS, groupEvents } from './scoring.js';
import { LEAGUES, SHIELD_MAX } from './season.js';
import { KUDOS } from './kudos.js';
import { figure, hasAura } from './figure.js';
import { photoUrl, pickPhoto } from './photos.js';
import { confetti } from './fx.js';

let sheets = 0;

/** `build(close)` devuelve el contenido; close(valor) cierra y resuelve. */
export function openSheet(cls, title, build) {
  return new Promise((resolve) => {
    let value = null;
    const id = `sheet-title-${sheets += 1}`;   // puede haber una ventana sobre otra
    const close = (v = null) => { value = v; dlg.close(); };
    const dlg = h('dialog', { class: `dialog sheet ${cls}`, 'aria-labelledby': id },
      h('h2', { id, class: 'dialog__text' }, title), build(close));
    dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
    dlg.addEventListener('close', () => { resolve(value); dlg.remove(); });
    document.body.append(dlg);
    dlg.showModal();
    dlg.scrollTop = 0;   // el foco inicial puede caer en un botón del final
  });
}

const actions = (...btns) => h('div', { class: 'dialog__actions sheet__actions' }, btns);
const btn = (cls, text, onclick, extra = {}) => h('button', { class: `btn ${cls}`, type: 'button', onclick, ...extra }, text);

export function breakdownDialog({ name, wk }) {
  return openSheet('sheet--points', COPY.pointsTitle(name), (close) => [
    wk.events.length
      ? h('ul', { class: 'lines' }, groupEvents(wk.events).map((g) => h('li', null,
          h('span', null, `${COPY.pointTypes[g.type]}${g.count > 1 ? ` × ${g.count}` : ''}`),
          h('strong', null, `+${g.points}`))))
      : h('p', { class: 'muted' }, COPY.pointsEmpty),
    h('p', { class: 'lines__total' }, h('span', null, COPY.pointsTotal), h('strong', null, String(wk.points))),
    h('p', { class: 'hint' }, COPY.pointsHint),
    actions(btn('btn--text', COPY.close, () => close())),
  ]);
}

export function goalButtons({ value, onPick }) {
  return h('div', { class: 'goals', role: 'group', 'aria-label': COPY.goalTitle }, GOALS.map((g) => h('button', {
    class: 'goals__opt', type: 'button', 'aria-pressed': String(value === g), onclick: () => onPick(g),
  },
    h('strong', null, COPY.goalDays(g)),
    h('span', null, COPY.goalRest(7 - g)),
    h('span', { class: 'goals__bonus' }, COPY.goalBonus(GOAL_BONUS[g])))));
}

export function goalDialog({ value }) {
  return openSheet('sheet--goal', COPY.goalTitle, (close) => [
    goalButtons({ value, onPick: close }),
    h('p', { class: 'hint' }, COPY.goalNextWeek),
    actions(btn('btn--text', COPY.close, () => close())),
  ]);
}

export function kudosButtons({ value, onPick, disabled = false }) {
  return h('div', { class: 'kudos', role: 'group', 'aria-label': COPY.kudosTitle }, KUDOS.map((k) => h('button', {
    class: 'kudos__btn', type: 'button', disabled, 'aria-pressed': String(value === k.key), 'aria-label': k.label, title: k.label,
    onclick: () => onPick(value === k.key ? null : k.key),
  }, k.emoji)));
}

/**
 * Detalle de un día marcado. Resuelve con { do: 'uncheck'|'addPhoto'|'removePhoto'|'reject' }
 * o { do: 'kudos', kind }, o null.
 */
export function dayDialog({ title, detail, photoPath, photoNote, kudosText, kudosValue, can }) {
  return openSheet('sheet--day', title, (close) => {
    const frame = photoPath && h('div', { class: 'photo' }, h('p', null, COPY.loading));
    // Marco de foto instantánea: la actividad y la fecha van escritas en el papel.
    const print = frame && h('div', { class: 'pola' }, frame,
      h('p', { class: 'pola__note' }, h('span', null, photoNote.text), h('small', null, photoNote.date)));
    if (frame) {
      photoUrl(photoPath)
        .then((src) => render(frame, h('img', { src, alt: COPY.photoAlt(title) })))
        .catch(() => render(frame, h('p', null, COPY.photoFailed)));
    }
    return [
      detail && h('p', { class: 'sheet__lead' }, detail),
      print,
      kudosText && h('p', { class: 'sheet__kudos' }, kudosText),
      can.kudos && kudosButtons({ value: kudosValue, onPick: (kind) => close({ do: 'kudos', kind }) }),
      can.addPhoto && btn('btn--block', photoPath ? COPY.photoChange : COPY.photoAdd, () => close({ do: 'addPhoto' })),
      can.addPhoto && photoPath && btn('btn--text btn--block', COPY.photoRemove, () => close({ do: 'removePhoto' })),
      can.reject && btn('btn--text btn--block', COPY.rejectThis, () => close({ do: 'reject' })),
      actions(
        can.uncheck && btn('btn--ghost', COPY.confirmYes, () => close({ do: 'uncheck' })),
        btn('btn--text', COPY.close, () => close())),
    ];
  });
}

/** Android: cámara o galería. Resuelve con el archivo, o null. El selector se abre dentro del toque. */
export function photoSourceDialog() {
  return openSheet('sheet--source', COPY.photoAdd, (close) => [
    btn('btn--me btn--block', COPY.photoTake, () => close(pickPhoto({ camera: true }))),
    btn('btn--ghost btn--block', COPY.photoPick, () => close(pickPhoto())),
    actions(btn('btn--text', COPY.close, () => close())),
  ]);
}

/** Resultado de una semana cerrada. `onShare`: abre la imagen para compartir. Resuelve 'rematch', 'stake' o null. */
export function resultDialog({ w, myId, rivalId, rivalName, figures, totals, canPropose, onShare }) {
  const mine = w.stats[myId]; const theirs = w.stats[rivalId];
  const won = w.winner === myId;
  const lost = w.winner === rivalId;
  const title = w.truce ? COPY.resultTruce : won ? COPY.resultWon : lost ? COPY.resultLost(rivalName)
    : w.tie ? COPY.resultTie : COPY.resultNone;
  const side = lost ? 'rival' : 'me';
  const shown = totals[side === 'me' ? myId : rivalId];
  if (won) setTimeout(() => confetti(60, document.querySelector('.sheet--result') || document.body), 250);
  return openSheet('sheet--result', title, (close) => [
    h('div', { class: 'result' },
      h('div', { class: 'result__fig' }, figure({
        kind: figures[side], size: 160, state: w.winner || w.tie ? 'flex' : 'rest',
        league: shown.league, aura: hasAura(shown.streakShown) ? side : null,
      })),
      w.winner && h('p', { class: 'result__medal' }, '🥇'.repeat(w.medals)),
      h('p', { class: 'result__score' },
        h('strong', { class: 'is-me' }, String(mine.points)), h('span', null, '–'),
        h('strong', { class: 'is-rival' }, String(theirs.points))),
      h('p', null, COPY.goalResult(mine.trained, mine.needed, mine.goalMet)),
      h('p', { class: 'result__move' }, COPY.moves[w.moves[myId]](LEAGUES[totals[myId].league].name)),
    ),
    canPropose && lost && btn('btn--me btn--block', COPY.rematchAsk, () => close('rematch')),
    onShare && btn('btn--block', COPY.poster.ask, onShare),
    canPropose && !lost && btn('btn--block', COPY.stakeAsk, () => close('stake')),
    actions(btn('btn--text', COPY.close, () => close())),
  ]);
}

/** Pedir revancha o proponer una apuesta. Resuelve { rematch, stake } o null. */
export function pactDialog({ rematch }) {
  return openSheet('sheet--pact', rematch ? COPY.rematchTitle : COPY.stakeTitle, (close) => {
    const input = h('input', { type: 'text', id: 'pact-stake', maxlength: 80, autocomplete: 'off', placeholder: COPY.stakePlaceholder });
    const status = h('p', { class: 'form__status form__status--error', role: 'alert' });
    return h('form', { class: 'form', onsubmit: (e) => {
      e.preventDefault();
      const stake = input.value.trim();
      if (!rematch && !stake) { status.textContent = COPY.stakeRequired; input.focus(); return; }
      close({ rematch, stake: stake || null });
    } },
      rematch && h('p', { class: 'muted' }, COPY.rematchBody),
      h('label', { for: 'pact-stake' }, rematch ? COPY.stakeOptional : COPY.stakeLabel),
      input,
      h('div', { class: 'chips' }, COPY.stakeIdeas.map((t) => h('button', { class: 'chip', type: 'button', onclick: () => { input.value = t; } }, t))),
      status,
      actions(btn('btn--text', COPY.close, () => close()), h('button', { class: 'btn btn--me', type: 'submit' }, COPY.pactSend)));
  });
}

/**
 * Logros de los dos jugadores, con un selector. `league` y `more` van en sitios distintos de la
 * pestaña; `set(players)` los actualiza sin perder a quién se está viendo.
 */
export function createTrophies() {
  let players = [];
  let side = 'me';
  const tabs = h('div', { class: 'cal__tabs', role: 'group', 'aria-label': COPY.trophiesWho });
  const league = h('section', { class: 'card stack', 'aria-label': COPY.leagueTitle });
  const more = h('div', { class: 'stack' });

  function draw() {
    const { totals, badges, achievements } = players.find((p) => p.side === side);
    render(tabs, players.map((p) => h('button', {
      class: `cal__tab cal__tab--${p.side}`, type: 'button', 'aria-pressed': String(p.side === side),
      onclick: () => { side = p.side; draw(); tabs.querySelector('[aria-pressed="true"]').focus(); },
    }, p.name)));
    render(league,
      h('h2', { class: 'subtitle' }, COPY.leagueTitle),
      h('div', { class: 'ladder', role: 'img', 'aria-label': COPY.leagueNow(LEAGUES[totals.league].name) }, LEAGUES.map((l, i) => h('span', {
        class: `ladder__step ${i === totals.league ? 'is-now' : i < totals.league ? 'is-past' : ''}`,
      }, h('span', null, l.emoji), h('small', null, l.name)))),
      h('p', { class: 'hint center' }, COPY.leagueRule),
      h('div', { class: 'tiles' },
        tile('🥇', totals.medals, COPY.statMedals),
        tile('🔥', totals.streakShown, COPY.statStreak),
        tile('🛡️', `${totals.shields}/${SHIELD_MAX}`, COPY.statShields)),
      h('p', { class: 'hint center' }, COPY.shieldRule));
    render(more,
      h('section', { class: 'card stack' },
        h('h2', { class: 'subtitle' }, COPY.badgesTitle),
        badges.length
          ? h('div', { class: 'badges' }, badges.map((b) => h('span', { class: 'badge' }, h('span', { class: 'badge__icon', 'aria-hidden': 'true' }, b.emoji), h('b', null, b.name), h('small', null, COPY.monthYear(b.ym)))))
          : h('p', { class: 'muted' }, COPY.badgesEmpty)),
      h('section', { class: 'card stack' },
        h('h2', { class: 'subtitle' }, COPY.achievementsTitle),
        h('ul', { class: 'achs' }, achievements.map((a) => h('li', { class: a.done ? 'is-done' : '' },
          h('span', { class: 'achs__icon', 'aria-hidden': 'true' }, a.emoji),
          h('span', { class: 'achs__text' }, h('b', null, a.name), h('small', null, a.detail)),
          h('span', { class: 'achs__n' }, a.done ? '✓' : `${a.count}/${a.target}`))))));
  }

  return { tabs, league, more, set(list) { players = list; draw(); } };
}

/** Semanas cerradas, con el resultado de la última y su imagen para compartir. */
export function weeksCard({ weeks, onResult, onShare }) {
  return [
    h('h2', { class: 'subtitle' }, COPY.weeksTitle),
    weeks.length
      ? h('ul', { class: 'lines' }, weeks.map((w) => h('li', null, h('span', null, w.label), h('strong', null, w.text))))
      : h('p', { class: 'muted' }, COPY.weeksEmpty),
    onShare && btn('btn--me btn--block', COPY.poster.askWeek(weeks[0].number), onShare),
    weeks.length > 0 && btn('btn--block', COPY.lastResult, onResult),
  ];
}

function tile(emoji, n, label) {
  return h('div', { class: 'tile' }, h('span', { 'aria-hidden': 'true' }, emoji), h('strong', null, String(n)), h('small', null, label));
}
