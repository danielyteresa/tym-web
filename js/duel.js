// Emparejamiento (crear, unirse por código, buscar rival) y sala de espera.
import { supabase } from './supabase.js';
import { themeButton } from './theme.js';
import { accountButton } from './account.js';
import { COPY } from './copy.js';
import { deviceTimeZone } from './dates.js';
import { h, icon, ICONS, render, toast, isNetworkError } from './ui.js';

const CODE_RE = /^[A-HJ-NP-Z2-9]{6}$/;

function duelError(err) {
  if (isNetworkError(err)) return COPY.networkError;
  const msg = String(err?.message || '');
  const key = Object.keys(COPY.duelErrors).find((k) => msg.includes(k));
  return COPY.duelErrors[key] || COPY.duelErrors.generic;
}

/** Carga el duelo del usuario (o null). RLS ya limita a sus duelos. */
export async function loadMyDuel(userId) {
  const { data, error } = await supabase
    .from('duels')
    .select('*')
    .or(`player_a.eq.${userId},player_b.eq.${userId}`)
    .maybeSingle();
  if (error) throw error;
  return data;
}

// ---------- Emparejamiento ----------
export function showMatchmaking(root, { onDuel, account }) {
  const status = h('p', { class: 'form__status form__status--error', role: 'status', 'aria-live': 'polite' });
  const buttons = [];
  const busy = (on) => buttons.forEach((b) => { b.disabled = on; });

  async function run(fn) {
    status.textContent = '';
    busy(true);
    try {
      const { data, error } = await fn();
      if (error) throw error;
      onDuel(data);
    } catch (err) {
      status.textContent = duelError(err);
    } finally {
      busy(false);
    }
  }

  const tz = deviceTimeZone();
  const createBtn = h('button', {
    class: 'btn btn--me btn--block', type: 'button',
    onclick: () => run(() => supabase.rpc('create_duel', { p_timezone: tz })),
  }, COPY.createDuel);

  const code = h('input', {
    id: 'duel-code', type: 'text', maxlength: 6, autocomplete: 'off', autocapitalize: 'characters',
    spellcheck: 'false', class: 'input--code', placeholder: 'ABC234',
  });
  code.addEventListener('input', () => { code.value = code.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); });
  const joinBtn = h('button', { class: 'btn btn--ghost', type: 'submit' }, COPY.joinBtn);
  const codeForm = h('form', { class: 'form' },
    h('label', { for: 'duel-code' }, COPY.codeLabel),
    h('div', { class: 'row' }, code, joinBtn),
  );
  codeForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const c = code.value.trim().toUpperCase();
    if (!CODE_RE.test(c)) { status.textContent = COPY.duelErrors.bad_code; return; }
    run(() => supabase.rpc('join_duel', { p_code: c, p_timezone: tz }));
  });

  const findBtn = h('button', {
    class: 'btn btn--ghost btn--block', type: 'button',
    onclick: () => run(() => supabase.rpc('join_duel', { p_code: null, p_timezone: tz })),
  }, COPY.findRival);

  buttons.push(createBtn, joinBtn, findBtn);

  render(root,
    h('div', { class: 'stack stack--lg' },
      topbar(account),
      h('div', { class: 'stack' },
        h('h1', { class: 'title' }, COPY.matchTitle),
        h('p', { class: 'muted' }, COPY.matchBody),
      ),
      h('div', { class: 'card stack' }, createBtn),
      h('div', { class: 'card stack' }, h('h2', { class: 'subtitle' }, COPY.haveCode), codeForm),
      h('div', { class: 'card stack' }, findBtn, h('p', { class: 'hint' }, COPY.findRivalHint)),
      status,
    ),
  );
}

// ---------- Sala de espera ----------
let waitingCleanup = null;

export function showWaiting(root, { duel, onActive, onCancelled, account }) {
  hideWaiting();

  const copyBtn = h('button', {
    class: 'btn btn--ghost', type: 'button',
    onclick: async () => {
      try { await navigator.clipboard.writeText(duel.code); toast(COPY.copied); } catch { /* sin permiso */ }
    },
  }, icon(ICONS.copy), COPY.copy);

  const shareBtn = navigator.share && h('button', {
    class: 'btn btn--ghost', type: 'button',
    onclick: () => navigator.share({ title: COPY.appName, text: COPY.shareText(duel.code) }).catch(() => {}),
  }, icon(ICONS.share), COPY.share);

  const cancelBtn = h('button', {
    class: 'btn btn--text', type: 'button',
    onclick: async () => {
      cancelBtn.disabled = true;
      const { error } = await supabase.rpc('cancel_waiting_duel');
      cancelBtn.disabled = false;
      if (error) { toast(duelError(error)); return; }
      hideWaiting();
      onCancelled();
    },
  }, COPY.cancel);

  render(root,
    h('div', { class: 'stack stack--lg' },
      topbar(account),
      h('div', { class: 'stack' },
        h('h1', { class: 'title' }, COPY.waitingTitle),
        h('p', { class: 'muted' }, COPY.waitingBody),
      ),
      h('div', { class: 'card stack center' },
        h('p', { class: 'code', 'aria-label': `Código ${duel.code.split('').join(' ')}` }, duel.code),
        h('div', { class: 'row row--center' }, copyBtn, shareBtn),
      ),
      h('div', { class: 'center' }, cancelBtn),
    ),
  );

  // Si el duelo se activa (llega el rival), pasar al dashboard.
  let done = false;
  const check = async () => {
    if (done) return;
    const { data, error } = await supabase.from('duels').select('*').eq('id', duel.id).maybeSingle();
    if (error || done) return;
    if (!data) { done = true; hideWaiting(); onCancelled(); }
    else if (data.status === 'active') { done = true; hideWaiting(); onActive(data); }
  };

  const channel = supabase
    .channel(`duel-wait-${duel.id}`)
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'duels', filter: `id=eq.${duel.id}` },
      (payload) => {
        if (payload.new?.status === 'active' && !done) { done = true; hideWaiting(); onActive(payload.new); }
      })
    .subscribe((st) => { if (st === 'SUBSCRIBED') check(); });

  // Respaldo por si el canal realtime se cae.
  const poll = setInterval(check, 15000);
  const onVis = () => { if (document.visibilityState === 'visible') check(); };
  document.addEventListener('visibilitychange', onVis);

  waitingCleanup = () => {
    clearInterval(poll);
    document.removeEventListener('visibilitychange', onVis);
    supabase.removeChannel(channel);
  };
}

export function hideWaiting() {
  if (waitingCleanup) { waitingCleanup(); waitingCleanup = null; }
}

// ---------- Barra superior compartida ----------
/** `account`: contexto de js/account.js. */
export function topbar(account) {
  return h('header', { class: 'topbar' },
    h('span', { class: 'topbar__brand' }, COPY.appName),
    h('div', { class: 'topbar__end' },
      themeButton(),
      accountButton(account)),
  );
}
