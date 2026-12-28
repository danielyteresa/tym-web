// Personajes de Tym: figuras de vinilo 3D, en versión hombre y mujer.
// El dibujo es markup estático propio (no contiene datos de usuario). Las animaciones
// viven en css/styles.css y dependen de la clase de estado del contenedor:
//   fig--curl  (entrenando, por defecto) · fig--flex (marcó hoy) · fig--tired (días sin marcar)
//   fig--rest  (día de descanso) · fig--sick (enfermo)

const SVG_NS = 'http://www.w3.org/2000/svg';

// Trazos básicos. En los id de degradado, "@" se cambia por el id único de cada personaje.
const l = (d, w, c) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const f = (d, c, a = '') => `<path d="${d}" fill="${c}" ${a}/>`;
const c = (x, y, r, k, a = '') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${k}" ${a}/>`;
const e = (x, y, a, b, k, z = '') => `<ellipse cx="${x}" cy="${y}" rx="${a}" ry="${b}" fill="${k}" ${z}/>`;
const gr = (id, a, b, d) => `<radialGradient id="${id}@" cx=".35" cy=".25" r=".9"><stop offset="0" stop-color="${a}"/><stop offset=".55" stop-color="${b}"/><stop offset="1" stop-color="${d}"/></radialGradient>`;
const u = (id) => `url(#${id}@)`;
const tube = (d, w, a, b, h) => l(d, w, b) + `<g transform="translate(-1 -1)">${l(d, w * 0.72, a)}</g><g transform="translate(${-w * 0.16} ${-w * 0.14})" opacity=".75">${l(d, w * 0.2, h)}</g>`;
const db = (x, y, s, k) => `<g class="db" transform="translate(${x} ${y}) scale(${s})" fill="${k}"><rect x="-16" y="-3" width="32" height="6"/><rect x="-22" y="-12" width="9" height="24" rx="3"/><rect x="13" y="-12" width="9" height="24" rx="3"/></g>`;
const mir = (s) => `<g transform="translate(200 0) scale(-1 1)">${s}</g>`;
const MS = ['#EFA878', '#C97B4F', '#FFDDBF']; const FS = ['#F6BE98', '#D99468', '#FFE6D2'];

/** Brazo izquierdo articulado en hombro (s) y codo (e); el derecho es su espejo. */
const arm = (cls, [sx, sy], [ex, ey], [hx, hy], w, sk, hand, hr, weight) => `<g class="arm ${cls}" style="transform-origin:${sx}px ${sy}px">${tube(`M${sx} ${sy}L${ex} ${ey}`, w, ...sk)}`
  + `<g class="fore" style="transform-origin:${ex}px ${ey}px">${tube(`M${ex} ${ey}L${hx} ${hy}`, w * 0.92, ...sk)}${weight ? db(hx, hy + 6, weight, u('w')) : ''}${c(hx, hy + 5, hr, hand)}</g></g>`;

const DEFS = gr('gold', '#FFF0A8', '#FFC93C', '#C98A10') + gr('plat', '#FFFFFF', '#8FE3F0', '#2F8FB5') + gr('w', '#7C78AC', '#454070', '#26223F');
const HEAD = 'class="head" style="transform-origin:100px 100px"';
const medal = (metal) => l('M80 100L100 124L120 100', 5, '#5B3FD9') + c(100, 130, 9.5, u(metal)) + c(97, 127, 2.5, '#fff', 'opacity=".8"');
const CROWN = f('M76 26L70 -2L86 10L100 -10L114 10L130 -2L124 26Q100 17 76 26Z', u('gold'), 'stroke="#C98A10" stroke-width="1.5" stroke-linejoin="round"');

const LOOKS = {
  m: {
    defs: gr('a1', '#FFDDBF', '#EFA878', '#B9693F') + gr('a2', '#FF9C86', '#E9523A', '#A02A1C') + gr('a3', '#6E6A9A', '#3E3A63', '#231F40') + gr('a4', '#7A4E38', '#46281B', '#26130C') + gr('a5', '#fff', '#E6E2F2', '#AFA8CC'),
    back: '',
    legs: tube('M82 170V206', 25, ...MS) + tube('M118 170V206', 25, ...MS) + f('M62 228C60 208 76 206 96 210V228ZM138 228C140 208 124 206 104 210V228Z', u('a5')),
    body: f('M70 144H130C136 158 138 172 136 186Q118 192 102 186H98Q82 192 64 186C62 172 64 158 70 144Z', u('a3'))
      + f('M52 104C58 86 142 86 148 104C150 126 136 142 132 156Q100 166 68 156C64 142 50 126 52 104Z', u('a2')) + f('M80 92Q100 118 120 92Z', '#E09A6B'),
    arms: arm('armL', [59, 107], [42, 130], [44, 158], 25, MS, u('a1'), 12, 1.1) + mir(arm('armR', [59, 107], [42, 130], [44, 158], 25, MS, u('a1'), 12, 1.1)),
    head: c(64, 62, 8, u('a1')) + c(136, 62, 8, u('a1')) + f('M64 56C64 24 136 24 136 56C138 88 122 100 100 100S62 88 64 56Z', u('a1'))
      + f('M62 56C56 22 82 12 104 16C132 12 146 32 138 56C134 50 132 44 128 40C108 48 88 44 74 36C68 42 66 50 62 56Z', u('a4'))
      + e(86, 62, 4.5, 6, '#26130C') + e(114, 62, 4.5, 6, '#26130C') + c(84.5, 59.5, 1.6, '#fff') + c(112.5, 59.5, 1.6, '#fff') + l('M79 50L91 51M121 50L109 51', 4, '#46281B')
      + e(76, 74, 6, 4, '#F08A6A', 'opacity=".6"') + e(124, 74, 6, 4, '#F08A6A', 'opacity=".6"')
      + `<g class="smile">${l('M91 78Q100 86 109 78', 3.5, '#8E3F28')}</g><g class="meh">${l('M92 82Q100 76 108 82', 3.5, '#8E3F28')}</g>`,
    band: f('M63 42Q100 24 137 42L138 51Q100 33 62 51Z', '#fff', 'stroke="#CFC8E4" stroke-width="1"'),
  },
  f: {
    defs: gr('a1', '#FFE6D2', '#F6BE98', '#C98258') + gr('a2', '#A9C6FF', '#4E86E8', '#2752A6') + gr('a3', '#A08BFF', '#5B3FD9', '#33208C') + gr('a4', '#B8623C', '#7E3319', '#47180A') + gr('a5', '#fff', '#FFD3E0', '#E58FAE'),
    back: `<g ${HEAD}>${f('M66 44C40 60 48 92 40 116C36 136 58 146 72 132L128 132C142 146 164 136 160 116C152 92 160 60 134 44Z', u('a4'))}</g>`,
    legs: tube('M89 176L88 208', 17, '#5B3FD9', '#412AA8', '#A08BFF') + tube('M111 176L112 208', 17, '#5B3FD9', '#412AA8', '#A08BFF') + f('M70 228C68 210 82 208 97 211V228ZM130 228C132 210 118 208 103 211V228Z', u('a5')),
    body: f('M84 140H116C134 152 136 172 128 188Q114 194 102 186H98Q86 194 72 188C64 172 66 152 84 140Z', u('a3')) + f('M85 122H115L118 146Q100 152 82 146Z', u('a1'))
      + f('M74 106C82 94 118 94 126 106C128 120 118 126 116 132Q100 137 84 132C82 126 72 120 74 106Z', u('a2')) + f('M86 98Q100 118 114 98Z', '#EDB08A'),
    arms: arm('armL hip', [78, 109], [56, 127], [74, 142], 13.5, FS, u('a1'), 7.5, 0) + mir(arm('armR side', [78, 109], [62, 130], [62, 154], 13.5, FS, u('a1'), 8.5, 0.85)),
    head: f('M66 60C66 28 134 28 134 60C136 88 118 102 100 102S64 88 66 60Z', u('a1'))
      + f('M60 70C52 26 82 12 106 16C138 14 148 40 140 70C136 56 130 46 122 40C112 52 76 48 60 70Z', u('a4')) + l('M80 26C94 20 110 22 120 28', 4, '#D98A62')
      + e(86, 66, 5, 7, '#2B1230') + e(114, 66, 5, 7, '#2B1230') + c(84, 63, 2, '#fff') + c(112, 63, 2, '#fff') + l('M80 62L74 58M81 58L77 53M120 62L126 58M119 58L123 53', 2.8, '#2B1230')
      + e(76, 79, 7, 4.5, '#FF8FA0', 'opacity=".65"') + e(124, 79, 7, 4.5, '#FF8FA0', 'opacity=".65"')
      + `<g class="smile">${f('M92 82Q96 79 100 81Q104 79 108 82Q100 92 92 82Z', '#D8405C')}</g><g class="meh">${l('M94 86Q100 81 106 86', 3.2, '#D8405C')}</g>` + c(66, 82, 4, '#FFD23F') + c(134, 82, 4, '#FFD23F'),
    band: f('M64 44Q100 22 137 44L139 53Q100 31 61 53Z', '#fff', 'stroke="#CFC8E4" stroke-width="1"'),
  },
};

// Accesorios que se desbloquean con la liga: cinta (Plata), medalla dorada (Oro), medalla celeste (Platino), corona (Diamante).
const ZZZ = '<g class="zzz" fill="#7C6FD6" font-family="Nunito, sans-serif" font-weight="800"><text x="142" y="34" font-size="20">z</text><text x="157" y="20" font-size="15">z</text></g>';
const star = (x, y, r) => f(`M${x} ${y - r}L${x + r * 0.3} ${y - r * 0.3}L${x + r} ${y}L${x + r * 0.3} ${y + r * 0.3}L${x} ${y + r}L${x - r * 0.3} ${y + r * 0.3}L${x - r} ${y}L${x - r * 0.3} ${y - r * 0.3}Z`, '#FFC93C');

const SPARK = `<g class="spark" style="transform-origin:100px 60px">${star(40, 40, 11)}${star(162, 34, 9)}${star(170, 62, 6)}</g>`;

/** Semanas seguidas cumpliendo la meta para que se encienda el aura. */
export const AURA_WEEKS = 3;
export const hasAura = (weeks) => weeks >= AURA_WEEKS;

// Aura de racha "energía ascendente": anillos y destellos que suben desde el suelo.
// Violeta para ti y celeste para tu rival, como los colores de sus tarjetas.
const AURAS = { me: ['#5B3FD9', '#8F6BFF', '#C9B5FF'], rival: ['#0B7FB0', '#35A7DC', '#9ADFFA'] };
const FLOOR = 222;
// Azar fijo: cada destello cae siempre en el mismo sitio.
const rnd = (n) => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };
// `rise`: cuánto sube; `at`: dónde queda si el celular tiene las animaciones desactivadas.
const motion = (rise, secs, delay, at) => `style="--rise:${-Math.round(rise)}px;--at:${at.toFixed(2)};animation-duration:${secs.toFixed(2)}s;animation-delay:${-delay.toFixed(2)}s"`;

function streaks(colors, count, front) {
  let out = '';
  for (let i = 0; i < count; i += 1) {
    const s = i + (front ? 200 : 0);
    const a = ((i + 0.2 + 0.6 * rnd(s)) / count) * 2 - 1;
    const x = (100 + a * 84).toFixed(1);
    const y = Math.round(FLOOR + (front ? 1 : -1) * 15 * Math.sqrt(1 - a * a));
    const len = Math.round((front ? 22 : 44) + 28 * rnd(s + 7));
    const w = front ? 4 : 7;
    const secs = 0.9 + 0.8 * rnd(s + 40);
    out += `<path class="ray" d="M${x} ${y - len}q${w} ${len * 0.6} 0 ${len}q${-w} ${-len * 0.4} 0 ${-len}Z" fill="${colors[(i * 2) % 3]}" ${motion(front ? 80 : 190, secs, secs * rnd(s + 90), 0.1 + 0.7 * rnd(s + 5))}/>`;
  }
  return out;
}
const rings = (color, sweep) => [0, 1, 2].map((i) => `<path class="ring" d="M14 ${FLOOR}A86 17 0 0 ${sweep} 186 ${FLOOR}" fill="none" stroke="${color}" stroke-width="3" ${motion(150, 2.4, i * 0.8, 0.1 + i * 0.3)}/>`).join('');

/** Aura en dos capas: `back` va detrás del personaje y `front` por delante. */
export function auraMarkup(side) {
  const colors = AURAS[side] || AURAS.me;
  const [deep, mid, light] = colors;
  return {
    back: `<defs><linearGradient id="beam@" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="${mid}" stop-opacity=".75"/><stop offset=".55" stop-color="${light}" stop-opacity=".4"/><stop offset="1" stop-color="${light}" stop-opacity="0"/></linearGradient></defs>`
      + `<path class="beam" d="M14 ${FLOOR}L26 -24H174L186 ${FLOOR}A86 17 0 0 1 14 ${FLOOR}Z" fill="${u('beam')}"/>${rings(deep, 1)}${streaks(colors, 22, false)}`,
    front: rings(deep, 0) + streaks(colors, 8, true),
  };
}

/** Marcado del personaje. `uid`: id único (dos personajes no pueden compartir degradados). */
export function figureMarkup(kind, league = 0, uid = 'fig', aura = null) {
  const k = LOOKS[figureKind(kind)];
  const glow = aura ? auraMarkup(aura) : { back: '', front: '' };
  const prize = league >= 4 ? CROWN : league >= 1 ? k.band : '';
  return (`<defs>${DEFS}${k.defs}</defs>${glow.back}${e(100, 228, 62, 7, '#1F1D2B', 'opacity=".16"')}`
    + `<g class="all">${k.legs}<g class="bust">${k.back}<g class="body">${k.body}${league >= 2 ? medal(league >= 3 ? 'plat' : 'gold') : ''}${k.arms}</g>`
    + `<g ${HEAD}>${k.head}${prize}</g></g>${ZZZ}${SPARK}</g>${glow.front}`).replaceAll('@', `-${uid}`);
}

/** Estado de animación a partir de las stats del jugador (de computeToday). */
export function figureState(stats) {
  if (!stats) return 'curl';
  if (stats.checkedToday) return 'flex';
  if (stats.pauseToday === 'descanso') return 'rest';
  if (stats.pauseToday === 'enfermo') return 'sick';
  if (stats.missRun >= 3) return 'tired';   // uno o dos días libres son descanso normal
  return 'curl';
}

/** Normaliza el valor guardado en profiles.figure. */
export function figureKind(value) {
  return value === 'f' ? 'f' : 'm';
}

/** Parte del personaje que se ve en la carita redonda. */
export const FACE_VIEWBOX = '51 6 98 98';

let uids = 0;

/**
 * Crea el personaje. `kind`: 'm' | 'f'; `state`: 'curl' | 'flex' | 'tired' | 'rest' | 'sick';
 * `size`: alto en px; `league`: 0 a 4; `aura`: null, 'me' (violeta) o 'rival' (celeste).
 */
export function figure({ kind = 'm', state = 'curl', size = 160, league = 0, aura = null } = {}) {
  const wrap = document.createElement('span');
  wrap.className = `fig-wrap fig--${state}`;
  wrap.setAttribute('aria-hidden', 'true');
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('class', 'fig');
  // Con aura el dibujo se aleja un poco, para que quepa en el mismo espacio.
  const [x, y, w, hgt] = aura ? [-4, -26, 208, 271] : [4, -14, 192, 250];
  svg.setAttribute('viewBox', `${x} ${y} ${w} ${hgt}`);
  svg.setAttribute('width', String(Math.round((size * w) / hgt)));
  svg.setAttribute('height', String(size));
  svg.setAttribute('overflow', 'visible');
  uids += 1;
  svg.innerHTML = figureMarkup(kind, league, `f${uids}`, aura);
  wrap.append(svg);
  return wrap;
}

/** Cambia la animación sin volver a dibujar (las transiciones quedan suaves). */
export function setFigureState(wrap, state) {
  wrap.className = `fig-wrap fig--${state}`;
}
