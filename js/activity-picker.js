// Diálogo para elegir qué se hizo un día: gym o una actividad especial.
import { COPY } from './copy.js';
import { h } from './ui.js';
import { ACTIVITIES, GYM } from './activities.js';
import { POINTS } from './scoring.js';

/**
 * Resuelve con la clave de la actividad elegida, o null si se cancela.
 * `pauses`: [{ key, label, emoji, ok, note }] — opciones de pausa (descanso / enfermo).
 */
export function activityDialog({ dayLabel, pauses = [], specialPoints = POINTS.special }) {
  return new Promise((resolve) => {
    let chosen = null;
    const pick = (key) => { chosen = key; dlg.close(); };

    const gym = ACTIVITIES.find((a) => a.key === GYM);
    const specials = ACTIVITIES.filter((a) => a.key !== GYM);

    const dlg = h('dialog', { class: 'dialog act-dialog', 'aria-labelledby': 'act-title' },
      h('p', { id: 'act-title', class: 'dialog__text' }, COPY.activityTitle(dayLabel)),
      h('button', { class: 'act act--gym', type: 'button', onclick: () => pick(GYM) },
        h('span', { class: 'act__emoji', 'aria-hidden': 'true' }, gym.emoji),
        h('span', { class: 'act__text' },
          h('span', { class: 'act__label' }, gym.label),
          h('span', { class: 'act__note' }, COPY.activityGymNote)),
        h('span', { class: 'act__pts' }, COPY.activityPoints(POINTS.base))),
      h('p', { class: 'act__section' }, COPY.activitySpecialTitle),
      h('p', { class: 'act__hint' }, COPY.activitySpecialNote),
      h('div', { class: 'act__grid' },
        specials.map((a) => h('button', { class: 'act act--special', type: 'button', onclick: () => pick(a.key) },
          h('span', { class: 'act__emoji', 'aria-hidden': 'true' }, a.emoji),
          h('span', { class: 'act__label' }, a.label),
          h('span', { class: 'act__pts' }, COPY.activityPoints(specialPoints))))),
      pauses.length > 0 && h('p', { class: 'act__section' }, COPY.pauseSection),
      pauses.length > 0 && h('p', { class: 'act__hint' }, COPY.pauseHint),
      pauses.length > 0 && h('div', { class: 'act__grid' },
        pauses.map((p) => h('button', {
          class: 'act act--pause', type: 'button', disabled: !p.ok, onclick: () => pick(p.key),
        },
          h('span', { class: 'act__emoji', 'aria-hidden': 'true' }, p.emoji),
          h('span', { class: 'act__label' }, p.label),
          h('span', { class: 'act__note' }, p.note)))),
      h('div', { class: 'dialog__actions', style: { marginTop: '16px' } },
        h('button', { class: 'btn btn--text', type: 'button', onclick: () => dlg.close() }, COPY.activityCancel)),
    );
    dlg.addEventListener('close', () => { resolve(chosen); dlg.remove(); });
    document.body.append(dlg);
    if (typeof dlg.showModal === 'function') dlg.showModal();
    else { dlg.remove(); resolve(window.confirm(COPY.activityTitle(dayLabel)) ? GYM : null); }
  });
}
