// Imagen de la semana para compartir ("cartel de pelea"). Se dibuja en el teléfono: no se sube a ningún sitio.
import { COPY } from './copy.js';
import { figure } from './figure.js';
import { openSheet } from './week-ui.js';
import { h, icon, ICONS, render, toast } from './ui.js';

const W = 1080;
const H = 1920;
const ME = '#4a30c4';
const RIVAL = '#0e7fae';

/** Título (en líneas) y poses del cartel. null si esa semana no tiene nada que mostrar. */
export function posterFor(w, myId, rivalId) {
  if (!w || w.truce || (!w.winner && !w.tie)) return null;
  const won = w.winner === myId;
  return {
    title: won ? COPY.poster.won : w.tie ? COPY.poster.tie : COPY.poster.lost,
    me: { points: w.stats[myId].points, state: won || w.tie ? 'flex' : 'tired', aura: won ? 'me' : null },
    rival: { points: w.stats[rivalId].points, state: won ? 'tired' : 'flex', aura: w.winner === rivalId ? 'rival' : null },
  };
}

/** Las poses viven en css/styles.css: se copian al SVG, sin movimiento, porque una imagen no ve la hoja de estilos. */
function poseCss() {
  return [...document.styleSheets].flatMap((s) => { try { return [...s.cssRules]; } catch { return []; } })
    .filter((r) => /^\.fig(--\w+)? /.test(r.selectorText || '')).map((r) => r.cssText).join('\n')
    + '*{animation:none!important;transition:none!important}.zzz{display:none}';
}

function loadFigure({ kind, league, state, aura }, height) {
  const svg = figure({ kind, league, state, aura, size: height }).querySelector('svg');
  svg.setAttribute('class', `fig fig--${state}`);
  const style = document.createElementNS('http://www.w3.org/2000/svg', 'style');
  style.textContent = poseCss();
  svg.prepend(style);
  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)], { type: 'image/svg+xml' }));
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve({ img, w: Number(svg.getAttribute('width')), h: height, free: () => URL.revokeObjectURL(url) });
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('bad_image')); };
    img.src = url;
  });
}

/** Pinta el cartel. `people`: { me: { name, kind, league }, rival: {…} }. Devuelve un PNG. */
export async function drawPoster(poster, people, number) {
  await Promise.all(['800 48px Nunito', '900 154px Nunito'].map((f) => document.fonts.load(f)));
  const [a, b] = await Promise.all([
    loadFigure({ ...people.me, ...poster.me }, 703),
    loadFigure({ ...people.rival, ...poster.rival }, 617),
  ]);
  const canvas = h('canvas', { width: W, height: H });
  const g = canvas.getContext('2d');
  g.fillStyle = ME;
  g.fillRect(0, 0, W, H);
  g.fillStyle = RIVAL;
  g.beginPath();
  [[W, H * 0.24], [W, H], [0, H], [0, H * 0.74]].forEach(([x, y]) => g.lineTo(x, y));
  g.fill();

  g.drawImage(a.img, 7, 514, a.w, a.h);
  g.drawImage(b.img, W - 14 - b.w, 919, b.w, b.h);
  a.free(); b.free();

  g.fillStyle = '#fff';
  const text = (t, x, y, weight, size, align = 'left', max = W) => {
    g.textAlign = align;
    for (let s = size; ; s -= 2) {      // los nombres largos se achican; si ni así caben, se cortan
      g.font = `${weight} ${s}px Nunito, sans-serif`;
      if (g.measureText(t).width <= max) break;
      if (s <= size * 0.75) { while (g.measureText(`${t}…`).width > max) t = t.slice(0, -1); t = `${t.trimEnd()}…`; break; }
    }
    g.fillText(t, x, y);
  };
  poster.title.forEach((line, i) => text(line, 82, 222 + i * 151, 900, 154, 'left', W - 164));
  text(people.me.name, W - 82, 588, 800, 55, 'right', 420);
  text(String(poster.me.points), W - 82, 790, 900, 233, 'right', 460);
  text(people.rival.name, 82, 1512, 800, 55, 'left', 460);
  text(String(poster.rival.points), 82, 1714, 900, 233, 'left', 460);
  text(`${COPY.weekTitle(number)} · ${COPY.appName}`, 82, 1836, 800, 48);

  return new Promise((resolve, reject) => {
    canvas.toBlob((png) => (png ? resolve(png) : reject(new Error('bad_image'))), 'image/png');
  });
}

/** Vista previa con los botones para compartir o guardar. */
export async function shareWeek({ w, myId, rivalId, people }) {
  const poster = posterFor(w, myId, rivalId);
  if (!poster) return;
  const frame = h('div', { class: 'poster' }, h('p', { class: 'muted' }, COPY.poster.drawing));
  const buttons = h('div', { class: 'stack' });
  let url = null;
  const closed = openSheet('sheet--poster', COPY.poster.sheet, (close) => [
    frame, buttons,
    h('div', { class: 'dialog__actions' }, h('button', { class: 'btn btn--text', type: 'button', onclick: () => close() }, COPY.close)),
  ]);
  try {
    const png = await drawPoster(poster, people, w.number);
    const name = `tym-semana-${w.number}.png`;
    const file = new File([png], name, { type: 'image/png' });
    url = URL.createObjectURL(png);
    const alt = `${poster.title.join(' ')}. ${people.me.name} ${poster.me.points}, ${people.rival.name} ${poster.rival.points}.`;
    render(frame, h('img', { src: url, alt, width: W, height: H }));
    const canShare = !!navigator.canShare?.({ files: [file] });
    const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);   // ahí el menú de compartir ya trae "Guardar imagen"
    render(buttons,
      canShare && h('button', {
        class: 'btn btn--me btn--block', type: 'button',
        onclick: () => navigator.share({ files: [file] }).catch((err) => { if (err.name !== 'AbortError') toast(COPY.poster.failed); }),
      }, icon(ICONS.share), COPY.share),
      !(canShare && ios) && h('a', { class: `btn btn--block ${canShare ? 'btn--ghost' : 'btn--me'}`, href: url, download: name }, COPY.poster.save));
  } catch {
    render(frame, h('p', { class: 'muted' }, COPY.poster.failed));
  }
  await closed;
  if (url) URL.revokeObjectURL(url);
}
