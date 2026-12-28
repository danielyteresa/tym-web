// Primer duelo (invitar o usar un código) y sala de espera.
import { supabase } from './supabase.js';
import { themeButton } from './theme.js';
import { accountButton } from './account.js';
import { COPY } from './copy.js';
import { cancelInvite, codeActions, codeDialog, codeText, createInvite, duelError } from './rivals.js';
import { figure, figureKind } from './figure.js';
import { h, render, toast } from './ui.js';

/** Todos mis duelos, activos y en espera, del más antiguo al más nuevo. */
export async function loadMyDuels(userId) {
  const { data, error } = await supabase
    .from('duels')
    .select('*')
    .or(`player_a.eq.${userId},player_b.eq.${userId}`)
    .order('created_at');
  if (error) throw error;
  return data;
}

// ---------- Sin duelos ----------
/** Portada. `kind`: mi personaje. `onChange(idPreferido?)`: se creó o se aceptó una invitación. */
export function showMatchmaking(root, { kind, onChange, account }) {
  const mine = figureKind(kind);
  const status = h('p', { class: 'form__status form__status--error', role: 'status', 'aria-live': 'polite' });
  const createBtn = h('button', {
    class: 'checkin', type: 'button',
    onclick: async () => {
      status.textContent = '';
      createBtn.disabled = true;
      try { await createInvite(); await onChange(); } catch (err) { status.textContent = duelError(err); }
      createBtn.disabled = false;
    },
  }, COPY.helloBtn);
  const code = h('button', {
    class: 'btn btn--text btn--block', type: 'button',
    onclick: async () => { const d = await codeDialog(); if (d) onChange(d.id); },
  }, COPY.haveCode);

  render(root,
    h('div', { class: 'hello' },
      h('div', { class: 'hello__hero' },
        topbar(account),
        h('div', { class: 'hello__figs' },
          figure({ kind: mine, state: 'flex', size: 262, league: 4, aura: 'me' }),
          figure({ kind: mine === 'm' ? 'f' : 'm', state: 'flex', size: 246, league: 4, aura: 'rival' }))),
      h('div', { class: 'hello__body' },
        h('h1', { class: 'hello__title' }, COPY.helloTitle[0], h('br'), COPY.helloTitle[1]),
        h('p', { class: 'muted' }, COPY.helloBody),
        createBtn, status, code)));
}

// ---------- Sala de espera ----------
let waitingCleanup = null;

export function showWaiting(root, { duel, rivals, onChange, account }) {
  hideWaiting();

  const cancelBtn = h('button', {
    class: 'btn btn--text', type: 'button',
    onclick: async () => {
      cancelBtn.disabled = true;
      try { await cancelInvite(duel.id); await onChange(); } catch (err) { toast(duelError(err)); }
      cancelBtn.disabled = false;
    },
  }, COPY.rivals.cancelInvite);

  render(root,
    h('div', { class: 'stack stack--lg' },
      topbar(account),
      rivals.el,
      h('div', { class: 'stack' },
        h('h1', { class: 'title' }, COPY.waitingTitle),
        h('p', { class: 'muted' }, COPY.waitingBody),
      ),
      h('div', { class: 'card stack center' }, codeText(duel.code), codeActions(duel.code)),
      h('div', { class: 'center' }, cancelBtn),
    ),
  );
  rivals.restoreScroll();

  // Si la invitación se acepta (o desaparece), la app decide qué pantalla mostrar.
  let done = false;
  const changed = () => { if (!done) { done = true; hideWaiting(); onChange(); } };
  const check = async () => {
    if (done) return;
    const { data, error } = await supabase.from('duels').select('status').eq('id', duel.id).maybeSingle();
    if (!error && data?.status !== 'waiting') changed();
  };

  const channel = supabase
    .channel(`duel-wait-${duel.id}`)
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'duels', filter: `id=eq.${duel.id}` }, check)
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
