// Nube arcade: escena de píxeles (canvas) y las provocaciones como menú de ataques.
//
// El cielo no tiene marco: sus bordes de arriba y abajo se deshacen en píxeles
// sueltos sobre la tarjeta, así que funciona igual en tema claro y oscuro.
import { COPY, TAUNTS } from './copy.js';
import { CHEERS, messageText } from './taunts.js';
import { h, icon, render } from './ui.js';

const SLOTS = 4;            // frases visibles a la vez
const ROTATE_MS = 2600;     // cada cuánto cambia una frase
const SWAP_MS = 260;        // duración de la salida/entrada de una frase
const TOUCH_PAUSE_MS = 2500;
const TICK_MS = 90;         // cadencia de la animación
const FLASH_TICKS = 7;
const PX = 4;               // tamaño de cada píxel del dibujo, en px de CSS
const ROWS = 58;            // alto de la escena, en píxeles del dibujo
const SOUND_KEY = 'tym-sound';

// Cielo: de arriba abajo; `null` es transparente (se ve la tarjeta).
const SCENES = {
  light: {
    sky: [null, '#ebe6ff', '#d3c8fd', '#b9a9f6', '#e3b4e0', '#ffcabd'],
    flash: [null, '#ffffff', '#fff6d6', '#ffedb0', '#ffe9c9', '#ffe2da'],
    city: '#9a87ec', window: '#fff0b8', rain: '#5b3fd9',
    cloud: { edge: '#2f2370', hi: '#b5abf5', mid: '#7c6fd6', low: '#5a4bbd' },
  },
  dark: {
    sky: [null, '#2b2447', '#3b2d6b', '#5a3a86', '#8f4a80', '#c9605f'],
    flash: [null, '#55479a', '#7a68c8', '#a893e0', '#d3a6dc', '#ffc2b0'],
    city: '#15131f', window: '#ffd447', rain: '#9fb4ff',
    cloud: { edge: '#15131f', hi: '#e4defc', mid: '#a99ff0', low: '#7466cc' },
  },
  truceLight: {
    sky: [null, '#ebf7f0', '#d5eee1', '#bfe6d2', '#d8eed6', '#fff0c2'],
    city: '#7cc5a2', window: '#fff0c2',
    cloud: { edge: '#1f5740', hi: '#ffffff', mid: '#a9dcc3', low: '#6cbf98' },
  },
  truceDark: {
    sky: [null, '#23362f', '#27493d', '#2f6350', '#4a7f64', '#8fa86f'],
    city: '#15131f', window: '#ffe9a8',
    cloud: { edge: '#12241c', hi: '#eafaf1', mid: '#97cfb3', low: '#4fa27c' },
  },
};
const LOBES = [[30, 21, 9], [41, 14, 10], [54, 12, 11], [66, 16, 9], [75, 21, 8], [50, 21, 9]];
const CLOUD_TOP = 5;        // filas de cielo por encima de la nube
const CITY = [7, 7, 7, 4, 4, 10, 10, 10, 10, 5, 5, 8, 8, 8];   // alturas de los edificios
const CITY_BASE = ROWS - 12; // desde aquí hacia abajo la ciudad se deshace
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);

/** Ruido fijo por píxel (0 a 1): la ciudad se deshace en puntos sueltos, no en rayas. */
const grain = (x, y) => { const v = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453; return v - Math.floor(v); };

const ICON_ON = '<path d="M4 10v4h4l5 4V6l-5 4z"/><path d="M16.5 9a4.5 4.5 0 0 1 0 6"/><path d="M19 6.5a8 8 0 0 1 0 11"/>';
const ICON_OFF = '<path d="M4 10v4h4l5 4V6l-5 4z"/><path d="M17 10l4 4M21 10l-4 4"/>';

const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const isDark = () => {
  const t = document.documentElement.dataset.theme;
  return t ? t === 'dark' : window.matchMedia('(prefers-color-scheme: dark)').matches;
};

function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const rgbCache = new Map();
function rgb(hex) {
  if (!rgbCache.has(hex)) rgbCache.set(hex, [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)));
  return rgbCache.get(hex);
}

// ---------- Sonido ----------
let audio = null;
/** Disparo de consola antigua: un tono cuadrado que cae. */
function zap() {
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return;
  audio ??= new Ctx();      // se crea al tocar: el navegador lo exige
  audio.resume();
  const t = audio.currentTime;
  const osc = audio.createOscillator();
  const gain = audio.createGain();
  osc.type = 'square';
  osc.frequency.setValueAtTime(880, t);
  osc.frequency.exponentialRampToValueAtTime(55, t + 0.45);
  gain.gain.setValueAtTime(0.08, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);
  osc.connect(gain).connect(audio.destination);
  osc.start(t);
  osc.stop(t + 0.45);
}

// ---------- Escena ----------
function createScene() {
  const canvas = h('canvas', { class: 'storm__canvas', height: ROWS, width: 100 });
  const el = h('div', { class: 'storm__scene', 'aria-hidden': 'true' }, canvas);
  const ctx = canvas.getContext('2d');
  let truce = false;
  let tick = 0;
  let flash = 0;
  let bolt = [];

  function draw() {
    const w = canvas.width;
    const img = ctx.createImageData(w, ROWS);
    const put = (x, y, hex) => {
      if (x < 0 || x >= w || y < 0 || y >= ROWS) return;
      const [r, g, b] = rgb(hex);
      const i = (y * w + x) * 4;
      img.data[i] = r; img.data[i + 1] = g; img.data[i + 2] = b; img.data[i + 3] = 255;
    };
    const dark = isDark();
    const s = truce ? (dark ? SCENES.truceDark : SCENES.truceLight) : (dark ? SCENES.dark : SCENES.light);
    const sky = flash > 4 && s.flash ? s.flash : s.sky;
    const threshold = (x, y) => BAYER[(y % 4) * 4 + (x % 4)];

    // Cielo y ciudad. Bajo CITY_BASE cada fila pierde más píxeles hasta desaparecer.
    for (let y = 0; y < ROWS; y++) {
      const v = (y / CITY_BASE) * (sky.length - 1);
      const keep = 1 - (y - CITY_BASE) / (ROWS - CITY_BASE);
      for (let x = 0; x < w; x++) {
        const t = threshold(x, y);
        const tall = CITY[Math.floor(x / 2) % CITY.length];
        if (y >= CITY_BASE - tall) {
          if (keep > grain(x, y)) put(x, y, tall > 6 && x % 4 === 1 && y === CITY_BASE - tall + 2 ? s.window : s.city);
          continue;
        }
        const band = Math.min(sky.length - 1, Math.floor(v) + (v % 1 > t ? 1 : 0));
        if (sky[band]) put(x, y, sky[band]);
      }
    }

    const ox = Math.round((w - 104) / 2);
    const oy = CLOUD_TOP + (Math.floor(tick / 6) % 2);
    if (!truce && !reducedMotion()) {
      for (let i = 0; i < 13; i++) {
        const y = CLOUD_TOP + 26 + ((i * 7 + tick * 2) % 19);
        const x = ox + 24 + i * 4 + (i % 3);
        put(x, y, s.rain); put(x, y + 1, s.rain);
      }
    }
    if (flash) {
      // Contorno, relleno amarillo y un filo blanco, por capas
      for (const [x, y, n] of bolt) for (let i = -1; i <= n; i++) for (const d of [-1, 0, 1]) put(x + i, y + d, s.cloud.edge);
      for (const [x, y, n] of bolt) for (let i = 0; i < n; i++) put(x + i, y, i ? '#ffd447' : '#ffffff');
    }

    const inside = (x, y) => y < 28 && LOBES.some(([a, b, r]) => (x - a) ** 2 + (y - b) ** 2 < r * r);
    for (let y = 0; y < 29; y++) {
      for (let x = 20; x < 85; x++) {
        if (!inside(x, y)) continue;
        const edge = !inside(x - 1, y) || !inside(x + 1, y) || !inside(x, y - 1) || !inside(x, y + 1);
        const depth = y + (x - 50) * 0.12 + (threshold(x, y) - 0.5) * 3;
        const c = s.cloud;
        put(x + ox, y + oy, edge ? c.edge : depth > 21 ? c.low : depth < 9 || flash > 4 ? c.hi : c.mid);
      }
    }
    ctx.putImageData(img, 0, 0);
  }

  const ro = new ResizeObserver(() => {
    const cols = Math.ceil(el.clientWidth / PX);
    if (!cols) return;
    canvas.width = cols;
    canvas.style.width = `${cols * PX}px`;
    draw();
  });
  ro.observe(el);
  let visible = true;
  const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; });
  io.observe(el);

  const clock = setInterval(() => {
    if (document.hidden || !visible || !el.isConnected) return;
    if (!reducedMotion()) tick++;
    if (flash) flash--;
    draw();       // también recoge los cambios de tema
  }, TICK_MS);

  return {
    el,
    setTruce(on) { truce = on; flash = 0; draw(); },
    strike() {
      if (truce || reducedMotion()) return;
      // Tres tramos inclinados con un salto a la derecha entre ellos: la forma clásica del rayo
      let x = Math.round(canvas.width / 2) + Math.floor(Math.random() * 25) - 8;
      const top = CLOUD_TOP + 24;
      const end = top + 23;
      bolt = [];
      for (let y = top; y <= end; y++) {
        const step = y - top;
        if (step && step % 8 === 0) x += step === 8 ? 4 : 2;
        else if (step % 8 !== 1) x -= 1;
        bolt.push([x, y, Math.max(1, Math.round(6 * (1 - step / (end - top))))]);   // [x, y, ancho]
      }
      flash = FLASH_TICKS;
      draw();
    },
    destroy() { clearInterval(clock); ro.disconnect(); io.disconnect(); },
  };
}

/**
 * Escena + menú de frases. Cada pocos segundos cambia una; al tocar una se
 * envía (`onPick(clave)` devuelve si salió bien) y cae un rayo.
 */
export function createStorm({ onPick }) {
  let keys = Object.keys(TAUNTS);
  let deck = [];
  const showing = new Set();
  const timers = new Set();
  let enabled = true;
  let truce = false;
  let hover = false;
  let focusInside = false;
  let pausedUntil = 0;
  let sound = localStorage.getItem(SOUND_KEY) !== 'off';

  const later = (fn, ms) => { const t = setTimeout(() => { timers.delete(t); fn(); }, ms); timers.add(t); };

  function nextKey() {
    for (let tries = 0; tries < keys.length * 2; tries++) {
      if (!deck.length) deck = shuffle(keys);
      const k = deck.pop();
      if (!showing.has(k)) return k;
    }
    return keys.find((k) => !showing.has(k));
  }

  const scene = createScene();

  const soundBtn = h('button', { class: 'storm__sound', type: 'button', onclick: () => {
    sound = !sound;
    localStorage.setItem(SOUND_KEY, sound ? 'on' : 'off');
    drawSound();
  } });
  function drawSound() {
    const label = sound ? COPY.soundOff : COPY.soundOn;
    soundBtn.setAttribute('aria-label', label);
    soundBtn.title = label;
    render(soundBtn, icon(sound ? ICON_ON : ICON_OFF, 20));
  }
  drawSound();

  const slots = Array.from({ length: SLOTS }, () => {
    const text = h('span', { class: 'storm__text' });
    const btn = h('button', { class: 'storm__phrase', type: 'button' }, text);
    const slot = { btn, text, key: null, busy: false };
    btn.addEventListener('click', () => pick(slot));
    btn.addEventListener('pointerenter', () => setCursor(slot));
    btn.addEventListener('focus', () => setCursor(slot));
    return slot;
  });

  function setCursor(slot) {
    slots.forEach((s) => s.btn.classList.toggle('is-current', s === slot));
  }

  function setKey(slot, key) {
    if (slot.key) showing.delete(slot.key);
    slot.key = key;
    showing.add(key);
    slot.text.textContent = messageText(key);
  }

  /** Sale la frase actual (con la clase `outClass`) y entra otra nueva. */
  function swap(slot, outClass = 'is-out') {
    slot.busy = true;
    slot.text.classList.add(outClass);
    later(() => {
      setKey(slot, nextKey());
      slot.text.classList.remove(outClass);
      slot.text.classList.add('is-pre');      // estado inicial de entrada, sin transición
      void slot.text.offsetWidth;             // fuerza el reflow
      slot.text.classList.remove('is-pre');
      later(() => { slot.busy = false; }, SWAP_MS);
    }, SWAP_MS);
  }

  let lastSlot = -1;
  function rotate() {
    if (hover || focusInside || Date.now() < pausedUntil || document.hidden || !el.isConnected) return;
    const free = slots.map((s, i) => i).filter((i) => !slots[i].busy && i !== lastSlot);
    if (!free.length) return;
    lastSlot = free[Math.floor(Math.random() * free.length)];
    swap(slots[lastSlot]);
  }

  async function pick(slot) {
    if (!enabled || slot.busy || !slot.key) return;
    slot.busy = true;
    slot.btn.disabled = true;
    setCursor(slot);
    scene.strike();
    if (sound && !truce) zap();
    if (!truce) {
      el.classList.add('is-shaking');
      later(() => el.classList.remove('is-shaking'), 320);
    }
    const ok = await onPick(slot.key);
    slot.btn.disabled = !enabled;
    slot.busy = false;
    if (ok) swap(slot, 'is-launch');
  }

  const el = h('div', {
    class: 'storm', role: 'group', 'aria-label': COPY.stormLabel,
    onpointerenter: (e) => { if (e.pointerType === 'mouse') hover = true; },
    onpointerleave: (e) => { if (e.pointerType === 'mouse') hover = false; },
    onpointerdown: (e) => { if (e.pointerType !== 'mouse') pausedUntil = Date.now() + TOUCH_PAUSE_MS; },
    onfocusin: () => { focusInside = true; },
    onfocusout: () => { focusInside = false; },
  }, scene.el, soundBtn, h('div', { class: 'storm__menu' }, slots.map((s) => s.btn)));

  slots.forEach((s) => setKey(s, nextKey()));
  setCursor(slots[0]);
  const rotation = setInterval(rotate, ROTATE_MS);

  return {
    el,
    /** Tregua: solo frases de ánimo, sin lluvia ni rayos. */
    setTruce(on) {
      if (truce === on) return;
      truce = on;
      el.classList.toggle('is-truce', on);
      scene.setTruce(on);
      keys = Object.keys(on ? CHEERS : TAUNTS);
      deck = [];
      showing.clear();
      slots.forEach((s) => { s.key = null; });
      slots.forEach((s) => setKey(s, nextKey()));
    },
    setEnabled(on) {
      enabled = on;
      el.classList.toggle('is-off', !on);
      slots.forEach((s) => { s.btn.disabled = !on; });
    },
    destroy() {
      clearInterval(rotation);
      timers.forEach(clearTimeout);
      timers.clear();
      scene.destroy();
    },
  };
}
