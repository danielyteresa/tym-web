// Tema claro, oscuro o el del dispositivo. Se guarda en este navegador.
import { COPY } from './copy.js';
import { h, icon, render } from './ui.js';

const KEY = 'tym-theme';
const ORDER = ['auto', 'light', 'dark'];
const ICON = {
  auto: '<circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 1 0 16z" fill="currentColor"/>',
  light: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M18.4 5.6 17 7M7 17l-1.4 1.4"/>',
  dark: '<path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5z"/>',
};

function saved() {
  const v = localStorage.getItem(KEY);
  return ORDER.includes(v) ? v : 'auto';
}
function apply(theme) {
  if (theme === 'auto') delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = theme;
}

export function themeButton() {
  const btn = h('button', { class: 'btn btn--text btn--sm btn--icon', type: 'button', onclick: () => {
    const next = ORDER[(ORDER.indexOf(saved()) + 1) % ORDER.length];
    localStorage.setItem(KEY, next);
    apply(next);
    draw();
  } });
  function draw() {
    const t = saved();
    btn.setAttribute('aria-label', COPY.theme[t]);
    btn.title = COPY.theme[t];
    render(btn, icon(ICON[t], 20));
  }
  draw();
  return btn;
}

if (typeof document !== 'undefined') apply(saved());
