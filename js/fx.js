// Celebraciones: confeti y puntos que suben. Respetan "reducir movimiento".
import { h } from './ui.js';

const COLORS = ['#5b3fd9', '#a48dff', '#35a7dc', '#ffc83d', '#e6deff'];
const still = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export function confetti(n = 44, host = document.body) {
  if (still()) return;
  const box = h('div', { class: 'confetti', 'aria-hidden': 'true' }, Array.from({ length: n }, (_, i) => h('i', {
    style: {
      left: `${Math.random() * 100}%`,
      background: COLORS[i % COLORS.length],
      animationDelay: `${Math.random() * 0.35}s`,
      animationDuration: `${1.3 + Math.random() * 0.9}s`,
    },
  })));
  host.append(box);
  setTimeout(() => box.remove(), 2700);
}

/** "+4" que sube desde un elemento. */
export function popPoints(anchor, points) {
  if (!anchor || points <= 0 || still()) return;
  const r = anchor.getBoundingClientRect();
  const el = h('span', { class: 'pop', 'aria-hidden': 'true', style: { left: `${r.left + r.width / 2}px`, top: `${r.top}px` } }, `+${points}`);
  document.body.append(el);
  setTimeout(() => el.remove(), 1500);
}
