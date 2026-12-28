// Helpers mínimos de DOM. Todo texto de usuario entra como textContent (sin innerHTML).

/** Crea un elemento: h('button', { class: 'btn', onclick }, 'Texto', otroNodo) */
export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (v === true) el.setAttribute(k, '');
    else el.setAttribute(k, String(v));
  }
  for (const c of children.flat()) {
    if (c == null || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

/** SVG inline (iconos lineales, trazo 1.5px). `paths` es markup estático propio. */
export function icon(paths, size = 20) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', size);
  svg.setAttribute('height', size);
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.5');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  svg.innerHTML = paths;
  return svg;
}

export const ICONS = {
  duel: '<path d="M4 9v6M7 7v10M17 7v10M20 9v6M7 12h10"/>',
  chat: '<path d="M20 11.5a7.5 7.5 0 0 1-11 6.6L4 19.5l1.4-4.6A7.5 7.5 0 1 1 20 11.5z"/>',
  trophy: '<path d="M8 4h8v5a4 4 0 0 1-8 0z"/><path d="M8 5.5H5a3 3 0 0 0 3 4M16 5.5h3a3 3 0 0 1-3 4M12 13v4M8.5 20h7M10 17h4"/>',
  google: '<path d="M20 12.2c0-.6-.1-1.2-.2-1.7H12v3.3h4.5a3.9 3.9 0 0 1-1.7 2.5v2h2.7c1.6-1.5 2.5-3.6 2.5-6.1z"/><path d="M12 20.5c2.3 0 4.2-.8 5.5-2.1l-2.7-2a5 5 0 0 1-7.5-2.7H4.5v2.1A8.5 8.5 0 0 0 12 20.5z"/><path d="M7.3 13.7a5 5 0 0 1 0-3.4V8.2H4.5a8.5 8.5 0 0 0 0 7.6z"/><path d="M12 6.9c1.3 0 2.4.4 3.3 1.3l2.4-2.4A8.5 8.5 0 0 0 4.5 8.2l2.8 2.1A5 5 0 0 1 12 6.9z"/>',
  copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/>',
  share: '<path d="M12 3v12"/><path d="M8 7l4-4 4 4"/><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/>',
  logout: '<path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3"/><path d="M10 16l-4-4 4-4"/><path d="M6 12h10"/>',
  flame: '<path d="M12 21c-3.9 0-7-2.7-7-6.5 0-3.3 2.4-5.4 4-7.5.3 2 1.5 3 2.5 3 0-3 1-5.5 3.5-7 .5 3 4 5.5 4 10.5 0 4.5-3.1 7.5-7 7.5z"/>',
  camera: '<path d="M4 8.5a2 2 0 0 1 2-2h2l1.5-2h5l1.5 2h2a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z"/><circle cx="12" cy="12.5" r="3.25"/>',
  user: '<circle cx="12" cy="8" r="3.75"/><path d="M4.5 20a7.5 7.5 0 0 1 15 0"/>',
  bell: '<path d="M6 9a6 6 0 0 1 12 0c0 6 2.5 7.5 2.5 7.5h-17S6 15 6 9z"/><path d="M10 20a2 2 0 0 0 4 0"/>',
  wifiOff: '<path d="M2 8.5a15 15 0 0 1 4.5-2.8"/><path d="M10.7 5.1A15 15 0 0 1 22 8.5"/><path d="M5 12a10 10 0 0 1 3.5-2"/><path d="M15.5 10.3A10 10 0 0 1 19 12"/><path d="M8.5 15.5a5 5 0 0 1 7 0"/><path d="M12 19h.01"/><path d="M3 3l18 18"/>',
};

/** Avatar: foto si hay URL, si no, círculo con la inicial. */
export function avatar(profile, side = 'me', size = 'md') {
  const name = profile?.display_name || '?';
  const wrap = h('span', { class: `avatar avatar--${side} avatar--${size}`, 'aria-hidden': 'true' });
  const initial = h('span', { class: 'avatar__initial' }, name.trim().charAt(0).toUpperCase() || '?');
  if (profile?.avatar_url) {
    const img = h('img', { src: profile.avatar_url, alt: '', referrerpolicy: 'no-referrer', loading: 'lazy' });
    img.addEventListener('error', () => img.replaceWith(initial));
    wrap.append(img);
  } else {
    wrap.append(initial);
  }
  return wrap;
}

/** Reemplaza el contenido de un nodo. */
export function render(root, ...nodes) {
  root.replaceChildren(...nodes.flat().filter(Boolean));
}

let toastTimer;
/** Mensaje breve en la parte inferior (aria-live). */
export function toast(text, ms = 3500) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = text;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, ms);
}

/** Confirmación simple con <dialog>. Devuelve una promesa booleana. */
export function confirmDialog({ text, yes, no }) {
  return new Promise((resolve) => {
    const dlg = h('dialog', { class: 'dialog' },
      h('p', { class: 'dialog__text' }, text),
      h('div', { class: 'dialog__actions' },
        h('button', { class: 'btn btn--ghost', value: 'no', onclick: () => dlg.close('no') }, no),
        h('button', { class: 'btn btn--me', value: 'yes', onclick: () => dlg.close('yes') }, yes),
      ),
    );
    dlg.addEventListener('close', () => { resolve(dlg.returnValue === 'yes'); dlg.remove(); });
    document.body.append(dlg);
    if (typeof dlg.showModal === 'function') dlg.showModal();
    else { dlg.remove(); resolve(window.confirm(text)); }
  });
}

/** Mapea un error de Supabase a un texto del diccionario dado. */
export function errorText(err, dict) {
  if (!err) return dict.generic;
  if (isNetworkError(err)) return null;
  const msg = String(err.message || '');
  const key = err.code && dict[err.code] ? err.code : Object.keys(dict).find((k) => msg.includes(k));
  return dict[key] || dict.generic;
}

export function isNetworkError(err) {
  if (!navigator.onLine) return true;
  const msg = String(err?.message || err || '');
  return /Failed to fetch|NetworkError|Load failed|network/i.test(msg);
}
