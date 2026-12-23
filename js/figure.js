// Personajes de Tym: figura geométrica musculosa, masculina o femenina, de cuerpo completo.
// El dibujo es markup estático propio (no contiene datos de usuario). Las animaciones
// viven en css/styles.css y dependen de la clase de estado del contenedor:
//   fig--curl  (entrenando, por defecto) · fig--flex (marcó hoy) · fig--tired (días sin marcar)
//   fig--rest  (día de descanso) · fig--sick (enfermo)

const SVG_NS = 'http://www.w3.org/2000/svg';

const LOOKS = {
  m: { skin: '#E0A67C', hair: '#2B2118' },
  f: { skin: '#C98B62', hair: '#4A2C1E' },
};

const SHIRTS = { me: '#E5664F', rival: '#4E86E8' };

const MARKUP = {
  m: "<g class=\"all\"><path d=\"M60 152 q-8 16 0 30 l2 16 h10 l2 -16 q8 -14 0 -30z\" fill=\"__SKIN__\"></path><ellipse cx=\"67\" cy=\"201\" rx=\"12\" ry=\"6\" fill=\"#2A2838\"></ellipse><g transform=\"translate(26 0)\"><path d=\"M60 152 q-8 16 0 30 l2 16 h10 l2 -16 q8 -14 0 -30z\" fill=\"__SKIN__\"></path><ellipse cx=\"67\" cy=\"201\" rx=\"12\" ry=\"6\" fill=\"#2A2838\"></ellipse></g><rect x=\"54\" y=\"118\" width=\"52\" height=\"22\" rx=\"7\" fill=\"#3B3A55\"></rect><rect x=\"54\" y=\"124\" width=\"25\" height=\"34\" rx=\"9\" fill=\"#3B3A55\"></rect><rect x=\"81\" y=\"124\" width=\"25\" height=\"34\" rx=\"9\" fill=\"#3B3A55\"></rect><g class=\"body\" style=\"transform-origin:80px 124px\"><path d=\"M45 68 Q80 59 115 68 L103 122 Q80 128 57 122 Z\" fill=\"__SHIRT__\" stroke=\"__SHIRT__\" stroke-width=\"6\" stroke-linejoin=\"round\"></path><path d=\"M64 84 q8 7 16 2 q8 5 16 -2\" fill=\"none\" stroke=\"rgba(31,29,43,0.18)\" stroke-width=\"2.2\" stroke-linecap=\"round\"></path><path d=\"M80 92 v24 M72 102 h16 M73 111 h14\" stroke=\"rgba(31,29,43,0.18)\" stroke-width=\"1.8\" stroke-linecap=\"round\"></path><path d=\"M70 50 h20 l16 18 h-52z\" fill=\"__SKIN__\"></path><g class=\"head\" style=\"transform-origin:80px 52px\"><rect x=\"72\" y=\"42\" width=\"16\" height=\"16\" rx=\"5\" fill=\"__SKIN__\"></rect><circle cx=\"80\" cy=\"34\" r=\"17\" fill=\"__SKIN__\"></circle><path d=\"M63 33c-1-13 7-20 17-20s18 7 17 19c-4-5-9-8-17-8s-13 3-17 9z\" fill=\"__HAIR__\"></path><path d=\"M71 31 l5 1.2 M89 31 l-5 1.2\" stroke=\"__HAIR__\" stroke-width=\"2\" stroke-linecap=\"round\"></path><circle cx=\"75\" cy=\"36\" r=\"1.9\" fill=\"#1F1D2B\"></circle><circle cx=\"85\" cy=\"36\" r=\"1.9\" fill=\"#1F1D2B\"></circle><path class=\"smile\" d=\"M74 42 q6 4.5 12 0\" fill=\"none\" stroke=\"#1F1D2B\" stroke-width=\"2\" stroke-linecap=\"round\"></path><path class=\"meh\" d=\"M75 44 q5 -2.5 10 0\" fill=\"none\" stroke=\"#1F1D2B\" stroke-width=\"2\" stroke-linecap=\"round\"></path></g><g class=\"arm armL\" style=\"transform-origin:46px 74px\"><ellipse class=\"bicep\" cx=\"42\" cy=\"95\" rx=\"12.5\" ry=\"18\" fill=\"__SKIN__\"></ellipse><path d=\"M36 92 q6 -8 12 0\" fill=\"none\" stroke=\"rgba(31,29,43,0.18)\" stroke-width=\"2\" stroke-linecap=\"round\"></path><g class=\"fore\" style=\"transform-origin:42px 112px\"><g class=\"db\"><rect x=\"27\" y=\"145\" width=\"30\" height=\"5\" rx=\"2.5\" fill=\"#5B5870\"></rect><rect x=\"23\" y=\"138\" width=\"8\" height=\"19\" rx=\"2.5\" fill=\"#5B5870\"></rect><rect x=\"53\" y=\"138\" width=\"8\" height=\"19\" rx=\"2.5\" fill=\"#5B5870\"></rect></g><rect x=\"34.5\" y=\"108\" width=\"15\" height=\"36\" rx=\"7.5\" fill=\"__SKIN__\"></rect><circle cx=\"42\" cy=\"147\" r=\"8\" fill=\"__SKIN__\"></circle></g><circle cx=\"44\" cy=\"74\" r=\"14\" fill=\"__SKIN__\"></circle></g><g transform=\"translate(160 0) scale(-1 1)\"><g class=\"arm armR\" style=\"transform-origin:46px 74px\"><ellipse class=\"bicep\" cx=\"42\" cy=\"95\" rx=\"12.5\" ry=\"18\" fill=\"__SKIN__\"></ellipse><path d=\"M36 92 q6 -8 12 0\" fill=\"none\" stroke=\"rgba(31,29,43,0.18)\" stroke-width=\"2\" stroke-linecap=\"round\"></path><g class=\"fore\" style=\"transform-origin:42px 112px\"><g class=\"db\"><rect x=\"27\" y=\"145\" width=\"30\" height=\"5\" rx=\"2.5\" fill=\"#5B5870\"></rect><rect x=\"23\" y=\"138\" width=\"8\" height=\"19\" rx=\"2.5\" fill=\"#5B5870\"></rect><rect x=\"53\" y=\"138\" width=\"8\" height=\"19\" rx=\"2.5\" fill=\"#5B5870\"></rect></g><rect x=\"34.5\" y=\"108\" width=\"15\" height=\"36\" rx=\"7.5\" fill=\"__SKIN__\"></rect><circle cx=\"42\" cy=\"147\" r=\"8\" fill=\"__SKIN__\"></circle></g><circle cx=\"44\" cy=\"74\" r=\"14\" fill=\"__SKIN__\"></circle></g></g></g></g><g class=\"zzz\"><text x=\"104\" y=\"18\" font-size=\"13\" font-weight=\"800\" fill=\"#7C6FD6\" font-family=\"Nunito, sans-serif\">z</text><text x=\"114\" y=\"8\" font-size=\"10\" font-weight=\"800\" fill=\"#7C6FD6\" font-family=\"Nunito, sans-serif\">z</text></g><g class=\"spark\"><path d=\"M22 30 l3 7 7 3 -7 3 -3 7 -3 -7 -7 -3 7 -3z\" fill=\"#FFC83D\"></path><path d=\"M136 22 l2.5 5.5 5.5 2.5 -5.5 2.5 -2.5 5.5 -2.5 -5.5 -5.5 -2.5 5.5 -2.5z\" fill=\"#FFC83D\"></path></g>",
  f: "<g class=\"all\"><path d=\"M58 118 h22 l-3 44 q-1 6 0 10 l-2 26 h-10 l-2 -26 q-7 -22 -5 -54z\" fill=\"#3B3A55\"></path><ellipse cx=\"67\" cy=\"201\" rx=\"11\" ry=\"5.5\" fill=\"#2A2838\"></ellipse><g transform=\"translate(160 0) scale(-1 1)\"><path d=\"M58 118 h22 l-3 44 q-1 6 0 10 l-2 26 h-10 l-2 -26 q-7 -22 -5 -54z\" fill=\"#3B3A55\"></path><ellipse cx=\"67\" cy=\"201\" rx=\"11\" ry=\"5.5\" fill=\"#2A2838\"></ellipse></g><g class=\"body\" style=\"transform-origin:80px 124px\"><path d=\"M57 94 Q80 98 103 94 L100 124 Q80 128 60 124 Z\" fill=\"__SKIN__\"></path><path d=\"M80 100 v20 M71 106 h18 M72 114 h16\" stroke=\"rgba(31,29,43,0.18)\" stroke-width=\"1.6\" stroke-linecap=\"round\"></path><rect x=\"57\" y=\"118\" width=\"46\" height=\"10\" rx=\"4\" fill=\"#3B3A55\"></rect><path d=\"M50 68 Q80 61 110 68 L104 96 Q80 101 56 96 Z\" fill=\"__SHIRT__\" stroke=\"__SHIRT__\" stroke-width=\"5\" stroke-linejoin=\"round\"></path><path d=\"M71 50 h18 l13 18 h-44z\" fill=\"__SKIN__\"></path><g class=\"head\" style=\"transform-origin:80px 52px\"><rect x=\"72\" y=\"42\" width=\"16\" height=\"16\" rx=\"5\" fill=\"__SKIN__\"></rect><g class=\"pony\" style=\"transform-origin:94px 26px\"><path d=\"M92 22 q20 4 16 34 q-10 -6 -14 -20z\" fill=\"__HAIR__\"></path></g><circle cx=\"80\" cy=\"34\" r=\"17\" fill=\"__SKIN__\"></circle><path d=\"M63 33c0-12 8-19 17-19s17 7 17 18c-8 0-14-3-17-8-3 5-9 9-17 9z\" fill=\"__HAIR__\"></path><path d=\"M71 31 l5 1.2 M89 31 l-5 1.2\" stroke=\"#1F1D2B\" stroke-width=\"2\" stroke-linecap=\"round\"></path><circle cx=\"75\" cy=\"36\" r=\"1.9\" fill=\"#1F1D2B\"></circle><circle cx=\"85\" cy=\"36\" r=\"1.9\" fill=\"#1F1D2B\"></circle><path class=\"smile\" d=\"M74 42 q6 4.5 12 0\" fill=\"none\" stroke=\"#1F1D2B\" stroke-width=\"2\" stroke-linecap=\"round\"></path><path class=\"meh\" d=\"M75 44 q5 -2.5 10 0\" fill=\"none\" stroke=\"#1F1D2B\" stroke-width=\"2\" stroke-linecap=\"round\"></path></g><g class=\"arm armL\" style=\"transform-origin:50px 74px\"><ellipse class=\"bicep\" cx=\"46\" cy=\"95\" rx=\"10\" ry=\"16\" fill=\"__SKIN__\"></ellipse><path d=\"M40 92 q6 -8 12 0\" fill=\"none\" stroke=\"rgba(31,29,43,0.18)\" stroke-width=\"2\" stroke-linecap=\"round\"></path><g class=\"fore\" style=\"transform-origin:46px 112px\"><g class=\"db\"><rect x=\"31\" y=\"145\" width=\"30\" height=\"5\" rx=\"2.5\" fill=\"#5B5870\"></rect><rect x=\"27\" y=\"138\" width=\"8\" height=\"19\" rx=\"2.5\" fill=\"#5B5870\"></rect><rect x=\"57\" y=\"138\" width=\"8\" height=\"19\" rx=\"2.5\" fill=\"#5B5870\"></rect></g><rect x=\"40.0\" y=\"108\" width=\"12\" height=\"36\" rx=\"6.0\" fill=\"__SKIN__\"></rect><circle cx=\"46\" cy=\"147\" r=\"7\" fill=\"__SKIN__\"></circle></g><circle cx=\"48\" cy=\"74\" r=\"11.5\" fill=\"__SKIN__\"></circle></g><g transform=\"translate(160 0) scale(-1 1)\"><g class=\"arm armR\" style=\"transform-origin:50px 74px\"><ellipse class=\"bicep\" cx=\"46\" cy=\"95\" rx=\"10\" ry=\"16\" fill=\"__SKIN__\"></ellipse><path d=\"M40 92 q6 -8 12 0\" fill=\"none\" stroke=\"rgba(31,29,43,0.18)\" stroke-width=\"2\" stroke-linecap=\"round\"></path><g class=\"fore\" style=\"transform-origin:46px 112px\"><g class=\"db\"><rect x=\"31\" y=\"145\" width=\"30\" height=\"5\" rx=\"2.5\" fill=\"#5B5870\"></rect><rect x=\"27\" y=\"138\" width=\"8\" height=\"19\" rx=\"2.5\" fill=\"#5B5870\"></rect><rect x=\"57\" y=\"138\" width=\"8\" height=\"19\" rx=\"2.5\" fill=\"#5B5870\"></rect></g><rect x=\"40.0\" y=\"108\" width=\"12\" height=\"36\" rx=\"6.0\" fill=\"__SKIN__\"></rect><circle cx=\"46\" cy=\"147\" r=\"7\" fill=\"__SKIN__\"></circle></g><circle cx=\"48\" cy=\"74\" r=\"11.5\" fill=\"__SKIN__\"></circle></g></g></g></g><g class=\"zzz\"><text x=\"104\" y=\"18\" font-size=\"13\" font-weight=\"800\" fill=\"#7C6FD6\" font-family=\"Nunito, sans-serif\">z</text><text x=\"114\" y=\"8\" font-size=\"10\" font-weight=\"800\" fill=\"#7C6FD6\" font-family=\"Nunito, sans-serif\">z</text></g><g class=\"spark\"><path d=\"M22 30 l3 7 7 3 -7 3 -3 7 -3 -7 -7 -3 7 -3z\" fill=\"#FFC83D\"></path><path d=\"M136 22 l2.5 5.5 5.5 2.5 -5.5 2.5 -2.5 5.5 -2.5 -5.5 -5.5 -2.5 5.5 -2.5z\" fill=\"#FFC83D\"></path></g>",
};

// Accesorios que se desbloquean con la liga: cinta (Plata), medalla (Oro), capa (Platino), corona (Diamante).
const CAPE = '<path class="cape" d="M50 64 Q24 124 34 176 Q80 192 126 176 Q136 124 110 64 Z" fill="#7a5ff0"></path>';
const MEDAL = '<path d="M69 66 L80 89 L91 66" fill="none" stroke="#5b3fd9" stroke-width="4"></path><circle cx="80" cy="94" r="8" fill="#ffc83d" stroke="#d99a00" stroke-width="2"></circle>';
const BAND = '<path d="M63 27 Q80 20 97 27 L97 33 Q80 26 63 33 Z" fill="#fff" stroke="#d8d3ea" stroke-width="1"></path>';
const CROWN = '<path d="M65 18 L62 1 L72 9 L80 -4 L88 9 L98 1 L95 18 Z" fill="#ffc83d" stroke="#d99a00" stroke-width="2" stroke-linejoin="round"></path>';

function dress(markup, league) {
  let m = markup;
  if (league >= 3) m = m.replace('<g class="all">', `<g class="all">${CAPE}`);
  if (league >= 2) m = m.replace('<g class="head"', `${MEDAL}<g class="head"`);
  if (league >= 1) m = m.replace('<path class="smile"', `${league >= 4 ? CROWN : BAND}<path class="smile"`);
  return m;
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

/**
 * Crea el personaje. `kind`: 'm' | 'f'; `side`: 'me' | 'rival' (color de la camiseta);
 * `state`: 'curl' | 'flex' | 'tired' | 'rest' | 'sick'; `size`: ancho en px.
 */
export function figure({ kind = 'm', side = 'me', state = 'curl', size = 120, league = 0 } = {}) {
  const k = figureKind(kind);
  const look = LOOKS[k];
  const wrap = document.createElement('span');
  wrap.className = `fig-wrap fig--${state}`;
  wrap.setAttribute('aria-hidden', 'true');
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('class', 'fig');
  svg.setAttribute('viewBox', '0 0 160 215');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(Math.round((size * 215) / 160)));
  svg.setAttribute('overflow', 'visible');
  svg.innerHTML = dress(MARKUP[k], league)
    .replaceAll('__SHIRT__', SHIRTS[side] || SHIRTS.me)
    .replaceAll('__SKIN__', look.skin)
    .replaceAll('__HAIR__', look.hair);
  wrap.append(svg);
  return wrap;
}

/** Cambia la animación sin volver a dibujar (las transiciones quedan suaves). */
export function setFigureState(wrap, state) {
  wrap.className = `fig-wrap fig--${state}`;
}
