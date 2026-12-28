// Feed de mensajes predefinidos ("provocaciones").
import { supabase } from './supabase.js';
import { COPY } from './copy.js';
import { createStorm } from './storm.js';
import { NOTICES, messageText } from './taunts.js';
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
 * Crea la nube y el chat, a toda la altura de su pestaña. `head`: con quién hablo.
 * `allowText`: muestra la caja para escribir frases propias.
 * Devuelve { el, setMessages, addMessage, lastFrom, tick, setTruce, setEnabled, destroy }.
 */
export function createFeed({ duelId, myId, names, head, onSent, allowText = false }) {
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

  const hint = h('p', { class: 'hint center', hidden: true }, COPY.truceHint);
  const el = h('section', { class: 'feed', 'aria-labelledby': 'feed-title' },
    h('h2', { id: 'feed-title', class: 'sr-only' }, COPY.feedTitle),
    head,
    storm.el,
    hint,
    list,
    allowText && composer,
  );
  // Al abrir la pestaña empieza en el mensaje más nuevo; oculta, la lista no tiene altura.
  let shown = false;
  const onView = new ResizeObserver(() => {
    const now = list.clientHeight > 0;
    if (now && !shown) toEnd();
    shown = now;
  });
  onView.observe(list);
  draw();
  syncComposer();

  return {
    el, setMessages, addMessage, tick: draw,
    /** Último mensaje de una persona, para saber si hay algo sin leer. */
    lastFrom: (userId) => messages.findLast((m) => m.sender_id === userId) ?? null,
    setTruce(on) {
      truce = on;
      storm.setTruce(on);
      hint.hidden = !on;
      syncComposer();
    },
    setEnabled(on) {
      online = on;
      storm.setEnabled(on);
      syncComposer();
    },
    destroy() { onView.disconnect(); storm.destroy(); },
  };
}
