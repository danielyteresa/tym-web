// Selector de personaje (masculino / femenino). Se usa en el onboarding y en un diálogo del dashboard.
import { supabase } from './supabase.js';
import { COPY } from './copy.js';
import { h, toast, isNetworkError } from './ui.js';
import { figure } from './figure.js';

/**
 * Dos botones con el personaje animado. Devuelve { el, get value, setDisabled }.
 * `value`: 'm' | 'f' | null (ninguno elegido todavía).
 */
export function createFigurePicker({ value = null, onChange } = {}) {
  let current = value;
  const opts = [['m', COPY.figureMale], ['f', COPY.figureFemale]].map(([kind, label]) => {
    const btn = h('button', {
      class: 'picker__opt', type: 'button', 'aria-pressed': String(current === kind),
      onclick: () => {
        current = kind;
        opts.forEach((o) => o.btn.setAttribute('aria-pressed', String(o.kind === kind)));
        onChange?.(kind);
      },
    }, figure({ kind, side: 'me', state: 'curl', size: 92 }), label);
    return { kind, btn };
  });
  const el = h('div', { class: 'picker', role: 'group', 'aria-label': COPY.figureTitle }, opts.map((o) => o.btn));
  return {
    el,
    get value() { return current; },
    setDisabled(on) { opts.forEach((o) => { o.btn.disabled = on; }); },
  };
}

/** Guarda el personaje en el perfil. Lanza el error de Supabase si falla. */
export async function saveFigure(userId, kind) {
  const { error } = await supabase.from('profiles').update({ figure: kind }).eq('id', userId);
  if (error) throw error;
}

/**
 * Diálogo para elegir o cambiar el personaje. Resuelve con 'm' | 'f' si se guardó, o null.
 */
export function figureDialog({ userId, value = null }) {
  return new Promise((resolve) => {
    let saved = null;
    const picker = createFigurePicker({
      value,
      onChange: async (kind) => {
        picker.setDisabled(true);
        try {
          await saveFigure(userId, kind);
          saved = kind;
          dlg.close();
        } catch (err) {
          toast(isNetworkError(err) ? COPY.networkError : COPY.authErrors.generic);
          picker.setDisabled(false);
        }
      },
    });
    const dlg = h('dialog', { class: 'dialog picker-dialog', 'aria-labelledby': 'fig-title' },
      h('p', { id: 'fig-title', class: 'dialog__text' }, COPY.figureTitle),
      picker.el,
      h('div', { class: 'dialog__actions', style: { marginTop: '16px' } },
        h('button', { class: 'btn btn--text', type: 'button', onclick: () => dlg.close() }, COPY.figureLater)),
    );
    dlg.addEventListener('close', () => { resolve(saved); dlg.remove(); });
    document.body.append(dlg);
    if (typeof dlg.showModal === 'function') dlg.showModal();
    else { dlg.remove(); resolve(null); }
  });
}
