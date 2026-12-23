// Feed de mensajes predefinidos ("provocaciones").
import { supabase } from './supabase.js';
import { COPY, TAUNTS } from './copy.js';
import { CHEERS, NOTICES, messageText } from './taunts.js';
import { h, icon, render, toast, isNetworkError } from './ui.js';

const MAX_MESSAGES = 50;    // mensajes que se cargan y se muestran
const MAX_TEXT = 100;       // largo máximo de una frase propia
const SEND_ICON = '<path d="M12 19V5"/><path d="M6 11l6-6 6 6"/>';

export async function loadMessages(duelId) {
  const { data, error } = await supabase
    .from('messages')
    .select('*')
    .eq('duel_id', duelId)
    .order('created_at', { ascending: false })
    .limit(MAX_MESSAGES);
  if (error) throw error;
  return data;
}

/** `fields`: { message_key } para una frase de la app o { body } para un texto propio. */
export async function sendMessage(duelId, senderId, fields) {
  const { data, error } = await supabase
    .from('messages')
    .insert({ duel_id: duelId, sender_id: senderId, ...fields })
    .select()
    .single();
  if (error) throw error;
  // Aviso push al rival (best effort: si falla, el mensaje igual quedó enviado)
  supabase.functions.invoke('notify-message', { body: { message_id: data.id } }).catch(() => {});
  return data;
}

const SLOTS = 4;            // frases visibles a la vez en la nube
const ROTATE_MS = 2600;    // cada cuánto cambia una frase
const SWAP_MS = 320;       // duración de la salida/entrada de una frase
const TOUCH_PAUSE_MS = 2500;

const SVG_NS = 'http://www.w3.org/2000/svg';
function bolt(cls) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 48');
  svg.setAttribute('class', cls);
  svg.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS(SVG_NS, 'polygon');
  p.setAttribute('points', '14,0 3,27 11,27 7,48 22,17 14,17 19,0');
  svg.append(p);
  return svg;
}

function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/**
 * Nube de tormenta con frases flotando. Cada pocos segundos una frase se
 * desvanece y aparece otra; al tocar una se envía y cae un rayo.
 */
function createStorm({ onPick }) {
  let keys = Object.keys(TAUNTS);
  let deck = [];
  const showing = new Set();
  const timers = new Set();
  let enabled = true;
  let hover = false;
  let focusInside = false;
  let pausedUntil = 0;

  const later = (fn, ms) => { const t = setTimeout(() => { timers.delete(t); fn(); }, ms); timers.add(t); return t; };

  function nextKey() {
    for (let tries = 0; tries < keys.length * 2; tries++) {
      if (!deck.length) deck = shuffle(keys);
      const k = deck.pop();
      if (!showing.has(k)) return k;
    }
    return keys.find((k) => !showing.has(k));
  }

  const flashEl = h('div', { class: 'storm__flash', 'aria-hidden': 'true' });
  const bolts = [bolt('storm__bolt'), bolt('storm__bolt storm__bolt--small')];
  const rain = h('div', { class: 'storm__rain', 'aria-hidden': 'true' },
    Array.from({ length: 16 }, (_, i) => h('span', {
      class: 'storm__drop',
      style: { left: `${4 + i * 6 + (i % 3) * 1.5}%`, animationDelay: `${-(i * 0.37) % 1.2}s`, animationDuration: `${0.7 + (i % 4) * 0.12}s` },
    })),
    bolts,
  );

  const slots = Array.from({ length: SLOTS }, (_, i) => {
    const text = h('span', { class: 'storm__text' });
    const btn = h('button', {
      class: 'storm__phrase', type: 'button',
      style: { animationDuration: `${3.4 + i * 0.6}s`, animationDelay: `${-i * 0.9}s` },
    }, text);
    const slot = { btn, text, key: null, busy: false };
    btn.addEventListener('click', () => pick(slot));
    return slot;
  });

  function setKey(slot, key) {
    if (slot.key) showing.delete(slot.key);
    slot.key = key;
    showing.add(key);
    slot.text.textContent = messageText(key);
  }

  /** Sale la frase actual (con la clase `outClass`) y entra otra nueva. */
  function swap(slot, outClass = 'is-out') {
    slot.busy = true;
    slot.btn.classList.add('is-swapping');
    slot.text.classList.add(outClass);
    later(() => {
      setKey(slot, nextKey());
      slot.text.classList.remove(outClass);
      slot.text.classList.add('is-pre');      // estado inicial de entrada, sin transición
      void slot.text.offsetWidth;              // fuerza el reflow
      slot.text.classList.remove('is-pre');
      later(() => { slot.busy = false; slot.btn.classList.remove('is-swapping'); }, SWAP_MS);
    }, SWAP_MS);
  }

  let lastSlot = -1;
  function rotate() {
    const paused = hover || focusInside || Date.now() < pausedUntil || document.hidden || !el.isConnected;
    if (paused) return;
    const free = slots.map((s, i) => i).filter((i) => !slots[i].busy && i !== lastSlot);
    if (!free.length) return;
    lastSlot = free[Math.floor(Math.random() * free.length)];
    swap(slots[lastSlot]);
  }

  function flash(big = false) {
    if (reducedMotion()) return;
    const b = bolts[big ? 0 : Math.floor(Math.random() * bolts.length)];
    b.style.left = `${15 + Math.random() * 65}%`;
    el.classList.remove('is-flash', 'is-flash-big');
    void el.offsetWidth;
    el.classList.add(big ? 'is-flash-big' : 'is-flash');
    b.classList.remove('is-on');
    void b.getBoundingClientRect();
    b.classList.add('is-on');
    later(() => { el.classList.remove('is-flash', 'is-flash-big'); b.classList.remove('is-on'); }, 700);
  }

  function ambientThunder() {
    later(() => { if (!document.hidden) flash(false); ambientThunder(); }, 6000 + Math.random() * 7000);
  }

  async function pick(slot) {
    if (!enabled || slot.busy || !slot.key) return;
    slot.busy = true;
    slot.btn.disabled = true;
    const key = slot.key;
    flash(true);
    slot.text.classList.add('is-zap');
    const ok = await onPick(key);
    slot.btn.disabled = !enabled;
    slot.text.classList.remove('is-zap');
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
  },
    h('div', { class: 'storm__cloud' },
      h('span', { class: 'storm__puff storm__puff--1', 'aria-hidden': 'true' }),
      h('span', { class: 'storm__puff storm__puff--2', 'aria-hidden': 'true' }),
      h('span', { class: 'storm__puff storm__puff--3', 'aria-hidden': 'true' }),
      h('div', { class: 'storm__body' },
        flashEl,
        h('div', { class: 'storm__grid' }, slots.map((s) => s.btn)),
      ),
    ),
    rain,
  );

  slots.forEach((s) => setKey(s, nextKey()));
  const rotation = setInterval(rotate, ROTATE_MS);
  ambientThunder();

  return {
    el,
    /** Tregua: solo frases de ánimo. */
    setTruce(on) {
      if (el.classList.contains('is-truce') === on) return;
      el.classList.toggle('is-truce', on);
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
    },
  };
}

/** Fecha local 'YYYY-MM-DD' de un instante, para separar los mensajes por día. */
function localDay(date) {
  return new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
}

function daySeparator(date) {
  const now = new Date();
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  const day = localDay(date);
  const text = day === localDay(now) ? COPY.today
    : day === localDay(yesterday) ? COPY.yesterday
    : new Intl.DateTimeFormat('es', { day: 'numeric', month: 'long' }).format(date);
  return h('li', { class: 'chat__day' }, text);
}

const clock = new Intl.DateTimeFormat('es', { hour: 'numeric', minute: '2-digit' });

/**
 * Crea la nube y el chat. `allowText`: muestra la caja para escribir frases propias.
 * Devuelve { el, setMessages, addMessage, tick, setTruce, setEnabled, destroy }.
 */
export function createFeed({ duelId, myId, names, onSent, allowText = false }) {
  let messages = [];          // de la más antigua a la más nueva
  let truce = false;
  let online = true;
  let sending = false;
  const list = h('ul', { class: 'chat__list', 'aria-live': 'polite', 'aria-label': COPY.chatLabel, tabindex: '0' });

  async function send(fields) {
    try {
      const msg = await sendMessage(duelId, myId, fields);
      addMessage(msg);
      onSent?.(msg);
      return true;
    } catch (err) {
      // 42501: la RLS lo rechazó (el rival se enfermó y empezó la tregua)
      toast(isNetworkError(err) ? COPY.networkError
        : err?.code === '42501' ? COPY.truceBlocked : COPY.duelErrors.generic);
      return false;
    }
  }

  const storm = createStorm({ onPick: (key) => send({ message_key: key }) });

  // ---------- Caja de texto ----------
  const input = h('input', {
    type: 'text', class: 'chat__input', maxlength: MAX_TEXT, autocomplete: 'off', enterkeyhint: 'send',
    'aria-label': COPY.chatPlaceholder, oninput: () => syncComposer(),
  });
  const count = h('span', { class: 'chat__count', 'aria-hidden': 'true' });
  const sendBtn = h('button', { class: 'chat__send', type: 'submit', 'aria-label': COPY.chatSend }, icon(SEND_ICON, 22));
  const composer = h('form', { class: 'chat__composer', onsubmit: onSubmit }, input, count, sendBtn);

  function syncComposer() {
    const open = online && !truce;
    input.disabled = !open;
    input.placeholder = truce ? COPY.chatPlaceholderTruce : COPY.chatPlaceholder;
    sendBtn.disabled = !open || sending || !input.value.trim();
    count.textContent = input.value ? COPY.chatCount(input.value.length, MAX_TEXT) : '';
  }

  async function onSubmit(e) {
    e.preventDefault();
    const body = input.value.trim();
    if (!body || sending || truce || !online) return;
    sending = true;
    syncComposer();
    const ok = await send({ body });
    sending = false;
    if (ok) input.value = '';
    syncComposer();
  }

  // ---------- Mensajes ----------
  function draw() {
    if (!messages.length) {
      render(list, h('li', { class: 'chat__empty muted' }, COPY.feedEmpty));
      return;
    }
    // Solo baja al final si ya estaba ahí: no interrumpe a quien lee mensajes viejos.
    const atEnd = list.scrollHeight - list.scrollTop - list.clientHeight < 48;
    const top = list.scrollTop;
    let prevDay = null;
    render(list, messages.map((m) => {
      const date = new Date(m.created_at);
      const day = localDay(date);
      const sep = day !== prevDay && daySeparator(date);
      prevDay = day;
      const mine = m.sender_id === myId;
      const who = mine ? COPY.you : names.rival;
      const text = m.body || messageText(m.message_key);
      const time = h('time', { class: 'chat__time', datetime: m.created_at }, clock.format(date));
      const item = m.message_key in NOTICES
        ? h('li', { class: 'chat__notice' }, `${who}: ${text}`)
        : h('li', { class: `chat__msg chat__msg--${mine ? 'me' : 'rival'}` },
            h('span', { class: mine ? 'sr-only' : 'chat__who' }, who),
            h('span', { class: 'chat__text' }, text),
            time);
      return [sep, item];
    }).flat());
    list.scrollTop = atEnd ? list.scrollHeight : top;
  }

  const toEnd = () => { list.scrollTop = list.scrollHeight; };

  function setMessages(ms) {
    messages = ms.slice().sort((a, b) => a.created_at.localeCompare(b.created_at)).slice(-MAX_MESSAGES);
    draw();
  }
  function addMessage(m) {
    if (messages.some((x) => x.id === m.id)) return;
    setMessages([...messages, m]);
    if (m.sender_id === myId) toEnd();
  }

  const hint = h('p', { class: 'hint center' }, COPY.stormHint);
  const el = h('section', { class: 'card stack feed', 'aria-labelledby': 'feed-title' },
    h('h2', { id: 'feed-title', class: 'subtitle' }, COPY.feedTitle),
    storm.el,
    hint,
    h('div', { class: 'chat' }, list, allowText && composer),
  );
  // Al aparecer en pantalla por primera vez, empieza en el mensaje más nuevo.
  const firstView = new ResizeObserver(() => { if (list.clientHeight) { toEnd(); firstView.disconnect(); } });
  firstView.observe(list);
  draw();
  syncComposer();

  return {
    el, setMessages, addMessage, tick: draw,
    setTruce(on) {
      truce = on;
      storm.setTruce(on);
      hint.textContent = on ? COPY.truceHint : COPY.stormHint;
      syncComposer();
    },
    setEnabled(on) {
      online = on;
      storm.setEnabled(on);
      syncComposer();
    },
    destroy() { firstView.disconnect(); storm.destroy(); },
  };
}
