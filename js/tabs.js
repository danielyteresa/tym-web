// Pestañas del duelo: un solo panel visible, con flechas del teclado y un punto de "nuevo".
import { h, icon } from './ui.js';

/**
 * `tabs`: [{ key, text, icon, panel, dotLabel? }]. `onShow(key)` se llama después de cambiar.
 * Cada panel recuerda por dónde iba al volver.
 */
export function createTabs({ label, tabs, onShow }) {
  let current = tabs[0].key;
  const scroll = {};

  for (const t of tabs) {
    t.dot = h('span', { class: 'seg__dot', hidden: true }, h('span', { class: 'sr-only' }, t.dotLabel));
    t.btn = h('button', {
      class: 'seg__tab', type: 'button', role: 'tab', id: `tab-${t.key}`, 'aria-controls': `panel-${t.key}`,
      onclick: () => show(t.key),
    }, icon(t.icon, 18), h('span', null, t.text), t.dot);
    t.panel.id = `panel-${t.key}`;
    t.panel.setAttribute('role', 'tabpanel');
    t.panel.setAttribute('aria-labelledby', t.btn.id);
  }

  function sync() {
    for (const t of tabs) {
      const on = t.key === current;
      t.btn.setAttribute('aria-selected', String(on));
      t.btn.tabIndex = on ? 0 : -1;
      t.panel.hidden = !on;
    }
  }

  function show(key) {
    if (key === current) { window.scrollTo(0, 0); return; }
    scroll[current] = window.scrollY;
    current = key;
    sync();
    window.scrollTo(0, scroll[key] || 0);
    onShow?.(key);
  }

  const bar = h('div', { class: 'seg', role: 'tablist', 'aria-label': label, onkeydown: (e) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const i = tabs.findIndex((t) => t.key === current);
    const next = tabs[(i + step + tabs.length) % tabs.length];
    show(next.key);
    next.btn.focus();
  } }, tabs.map((t) => t.btn));
  sync();

  return {
    el: h('div', { class: 'segbar' }, bar),
    show,
    get current() { return current; },
    setDot(key, on) { tabs.find((t) => t.key === key).dot.hidden = !on; },
  };
}
