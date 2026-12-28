// Fila de rivales: un botón por duelo, las invitaciones sin aceptar y "Invitar".
// También los diálogos para invitar y para aceptar un código.
import { supabase } from './supabase.js';
import { COPY } from './copy.js';
import { addDays, deviceTimeZone, todayIn, weekStart } from './dates.js';
import { standing } from './standings.js';
import { figure, figureKind, FACE_VIEWBOX } from './figure.js';
import { CODE_RE, inviteLink } from './invite.js';
import { openSheet } from './week-ui.js';
import { h, icon, ICONS, render, toast, isNetworkError } from './ui.js';

const T = COPY.rivals;

export function duelError(err) {
  if (isNetworkError(err)) return COPY.networkError;
  const msg = String(err?.message || '');
  const key = Object.keys(COPY.duelErrors).find((k) => msg.includes(k));
  return COPY.duelErrors[key] || COPY.duelErrors.generic;
}

/** Cara del personaje dentro de un círculo. */
export function face(kind, { size = '', done = false } = {}) {
  const fig = figure({ kind: figureKind(kind), size: 56 });
  const svg = fig.querySelector('svg');
  svg.setAttribute('viewBox', FACE_VIEWBOX);
  svg.setAttribute('overflow', 'hidden');
  svg.querySelectorAll('.arm, .zzz, .spark, .meh').forEach((x) => x.remove());
  fig.className = 'face__pic';
  return h('span', { class: `face ${size}`, 'aria-hidden': 'true' }, fig, done && h('span', { class: 'face__ok' }, '✓'));
}

// ---------- Invitar ----------
/** Botones para copiar o compartir el enlace de una invitación. */
export function codeActions(code) {
  const copy = async () => {
    try { await navigator.clipboard.writeText(inviteLink(code)); toast(COPY.copied); } catch { /* sin permiso */ }
  };
  return h('div', { class: 'row row--center' },
    h('button', { class: 'btn btn--ghost', type: 'button', onclick: copy }, icon(ICONS.copy), COPY.copy),
    navigator.share && h('button', {
      class: 'btn btn--me', type: 'button',
      onclick: () => navigator.share({ title: COPY.appName, text: COPY.shareText(code), url: inviteLink(code) }).catch(() => {}),
    }, icon(ICONS.share), COPY.share));
}

export const codeText = (code) => h('p', { class: 'code', 'aria-label': `Código ${code.split('').join(' ')}` }, code);

/** Crea una invitación. Devuelve el duelo en espera. */
export async function createInvite() {
  const { data, error } = await supabase.rpc('create_duel', { p_timezone: deviceTimeZone() });
  if (error) throw error;
  return data;
}

/** Cancela una invitación. Si alguien ya la aceptó (o ya no existe), no es un fallo: devuelve false. */
export async function cancelInvite(duelId) {
  const { error } = await supabase.rpc('cancel_invite', { p_duel: duelId });
  if (error && !/invite_gone/.test(error.message || '')) throw error;
  return !error;
}

/** Formulario del código. `onJoined(duelo)` cuando se acepta la invitación. */
export function codeForm({ onJoined, id = 'duel-code' }) {
  const status = h('p', { class: 'form__status form__status--error', role: 'status', 'aria-live': 'polite' });
  const input = h('input', {
    id, type: 'text', maxlength: 6, autocomplete: 'off', autocapitalize: 'characters',
    spellcheck: 'false', class: 'input--code', placeholder: 'ABC234',
  });
  input.addEventListener('input', () => { input.value = input.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); });
  const btn = h('button', { class: 'btn btn--ghost', type: 'submit' }, T.seeInvite);
  const form = h('form', { class: 'form' },
    h('label', { for: id }, COPY.codeLabel), h('div', { class: 'row' }, input, btn), status);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const code = input.value.trim().toUpperCase();
    status.textContent = '';
    if (!CODE_RE.test(code)) { status.textContent = COPY.duelErrors.bad_code; return; }
    btn.disabled = true;
    try {
      const duel = await acceptDialog(code, await previewInvite(code));
      if (duel) onJoined(duel);
    } catch (err) {
      status.textContent = duelError(err);
    } finally {
      btn.disabled = false;
    }
  });
  return form;
}

/** Escribir un código recibido. Resuelve con el duelo aceptado, o null. */
export function codeDialog() {
  return openSheet('sheet--invite', COPY.haveCode, (close) => [
    codeForm({ onJoined: close }),
    h('div', { class: 'dialog__actions' }, h('button', { class: 'btn btn--text', type: 'button', onclick: () => close() }, COPY.close)),
  ]);
}

/** Quién manda una invitación: { display_name, figure }. */
export async function previewInvite(code) {
  const { data, error } = await supabase.rpc('preview_invite', { p_code: code });
  if (error) throw error;
  return Array.isArray(data) ? data[0] : data;
}

/** Quién invita: aceptar o no. Resuelve con el duelo aceptado, o null. */
export function acceptDialog(code, from) {
  return openSheet('sheet--invite', T.acceptTitle(from.display_name), (close) => {
    const status = h('p', { class: 'form__status form__status--error', role: 'alert' });
    const yes = h('button', {
      class: 'btn btn--me btn--block', type: 'button',
      onclick: async () => {
        yes.disabled = true;
        status.textContent = '';
        try {
          const { data, error } = await supabase.rpc('join_duel', { p_code: code, p_timezone: deviceTimeZone() });
          if (error) throw error;
          close(data);
        } catch (err) {
          status.textContent = duelError(err);
          yes.disabled = false;
        }
      },
    }, T.accept);
    return [
      h('div', { class: 'center' }, face(from.figure, { size: 'face--lg' })),
      h('p', { class: 'muted center' }, T.acceptBody),
      status, yes,
      h('button', { class: 'btn btn--text btn--block', type: 'button', onclick: () => close() }, T.decline),
    ];
  });
}

/** "+ Invitar": crear una invitación o usar un código recibido. Resuelve { created } | { joined } | null. */
function inviteDialog() {
  return openSheet('sheet--invite', T.inviteTitle, (close) => {
    const status = h('p', { class: 'form__status form__status--error', role: 'alert' });
    const create = h('button', {
      class: 'btn btn--me btn--block', type: 'button',
      onclick: async () => {
        create.disabled = true;
        status.textContent = '';
        try { close({ created: await createInvite() }); } catch (err) {
          status.textContent = duelError(err);
          create.disabled = false;
        }
      },
    }, T.create);
    return [
      h('p', { class: 'muted' }, T.inviteBody), create, status,
      h('p', { class: 'divider' }, T.orCode),
      codeForm({ id: 'invite-code', onJoined: (joined) => close({ joined }) }),
      h('div', { class: 'dialog__actions' }, h('button', { class: 'btn btn--text', type: 'button', onclick: () => close() }, COPY.close)),
    ];
  });
}

/** Una invitación sin aceptar. Resuelve 'cancel' si se canceló, o null. */
function waitingDialog(duel) {
  return openSheet('sheet--invite', T.waitingTitle, (close) => {
    const cancel = h('button', {
      class: 'btn btn--text', type: 'button',
      onclick: async () => {
        cancel.disabled = true;
        try { close(await cancelInvite(duel.id) ? 'cancel' : 'gone'); } catch (err) { toast(duelError(err)); cancel.disabled = false; }
      },
    }, T.cancelInvite);
    return [
      h('p', { class: 'muted' }, T.waitingBody),
      h('div', { class: 'center' }, codeText(duel.code)), codeActions(duel.code),
      h('div', { class: 'dialog__actions' }, cancel,
        h('button', { class: 'btn btn--ghost', type: 'button', onclick: () => close() }, COPY.close)),
    ];
  });
}

// ---------- Fila ----------
/**
 * Vive mientras dure la sesión: las pantallas solo colocan `el`.
 * onSelect(id): ver otro duelo · onChange(idPreferido?): la lista de duelos cambió.
 */
export function createRivals({ myId, onSelect, onChange }) {
  const el = h('nav', { class: 'rivals', 'aria-label': T.label });
  let duels = [];
  let selected = null;
  let checkins = [];
  let goals = [];
  let profiles = {};
  let live = null;        // { id, diff, rivalToday } del duelo en pantalla, siempre al día
  let alive = true;
  let run = 0;
  let scrollX = 0;
  el.addEventListener('scroll', () => { if (el.isConnected) scrollX = el.scrollLeft; });

  const active = () => duels.filter((d) => d.status === 'active');

  async function invite() {
    const r = await inviteDialog();
    if (!r || !alive) return;
    await onChange(r.joined?.id);
    if (r.joined) toast(T.joined);
    if (r.created && alive) openWaiting(r.created);
  }

  async function openWaiting(duel) {
    const r = await waitingDialog(duel);
    if (!r || !alive) return;
    if (r === 'cancel') toast(T.cancelled);
    await onChange();
  }

  function tile(d) {
    const s = live?.id === d.id ? live : standing({ duel: d, myId, checkins, goals, today: todayIn(d.timezone) });
    const rivalId = d.player_a === myId ? d.player_b : d.player_a;
    const p = profiles[rivalId];
    const name = p?.display_name || COPY.rival;
    const diff = s.diff > 0 ? `+${s.diff}` : s.diff < 0 ? `−${-s.diff}` : '0';
    return h('button', {
      class: 'rv', type: 'button', 'data-id': d.id, 'aria-pressed': String(d.id === selected),
      'aria-label': `${name}. ${COPY.lead(s.diff)}${s.rivalToday ? `. ${T.trainedToday}` : ''}`,
      onclick: () => { if (d.id !== selected) onSelect(d.id); },
    },
      face(p?.figure, { done: s.rivalToday }),
      h('span', { class: 'rv__name' }, name),
      h('small', { class: s.diff > 0 ? 'is-me' : s.diff < 0 ? 'is-rival' : '' }, diff));
  }

  function draw() {
    const focus = el.contains(document.activeElement) ? document.activeElement.dataset.id : null;
    render(el,
      active().map(tile),
      duels.filter((d) => d.status === 'waiting').map((d) => h('button', {
        class: 'rv', type: 'button', 'data-id': d.id, 'aria-label': `${T.waitingTitle}. Código ${d.code}`, onclick: () => openWaiting(d),
      }, h('span', { class: 'rv__ring', 'aria-hidden': 'true' }, '⏳'), h('span', { class: 'rv__name' }, T.waiting), h('small', null, d.code))),
      h('button', { class: 'rv', type: 'button', 'data-id': 'plus', onclick: invite },
        h('span', { class: 'rv__ring rv__ring--plus', 'aria-hidden': 'true' }, '+'), h('span', { class: 'rv__name' }, T.invite)));
    el.scrollLeft = scrollX;
    if (focus) el.querySelector(`[data-id="${focus}"]`)?.focus({ preventScroll: true });
  }

  /** Vuelve a pedir los datos de la semana de todos los duelos. */
  async function refresh() {
    const mine = ++run;
    const ids = active().map((d) => d.id);
    if (!ids.length) { draw(); return; }
    const since = addDays(active().map((d) => weekStart(todayIn(d.timezone))).sort()[0], -1);
    const players = [...new Set(active().flatMap((d) => [d.player_a, d.player_b]))];
    const [c, g, p] = await Promise.all([
      supabase.from('checkins').select('duel_id, user_id, day, activity, rejected_at, photo_path, mark_id').in('duel_id', ids).gte('day', since),
      supabase.from('weekly_goals').select('duel_id, user_id, week_start, goal').in('duel_id', ids),
      supabase.from('profiles').select('id, display_name, figure').in('id', players),
    ]);
    const error = c.error || g.error || p.error;
    if (error) throw error;
    if (!alive || mine !== run) return;
    checkins = c.data; goals = g.data;
    profiles = Object.fromEntries(p.data.map((x) => [x.id, x]));
    draw();
  }
  const refreshQuiet = () => refresh().catch(() => {});   // sin red: la fila conserva lo último

  // ---------- Tiempo real de los demás duelos ----------
  let t1; let t2;
  const soon = () => { clearTimeout(t1); t1 = setTimeout(refreshQuiet, 400); };
  const listChanged = () => { clearTimeout(t2); t2 = setTimeout(() => { if (alive) onChange(); }, 400); };
  const channel = supabase.channel(`rivals-${myId}`)
    // La RLS ya limita los avisos a mis duelos.
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'checkins' }, soon)
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'checkins' }, soon)
    .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'checkins' },
      (e) => { if (!e.old?.duel_id || duels.some((d) => d.id === e.old.duel_id)) soon(); })
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'duels' }, listChanged)
    .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'duels' },
      (e) => { if (duels.some((d) => d.id === e.old?.id)) listChanged(); })
    .subscribe();
  const onVis = () => { if (document.visibilityState === 'visible') listChanged(); };
  document.addEventListener('visibilitychange', onVis);

  return {
    el,
    refresh: refreshQuiet,
    /** Duelos (activos y en espera) y cuál está en pantalla. */
    set(list, selectedId) {
      if (live?.id !== selectedId) live = null;
      duels = list; selected = selectedId;
      draw();
      return refreshQuiet();
    },
    /** El duelo en pantalla ya sabe su marcador antes que el servidor. */
    setLive(s) { live = s; draw(); },
    /** Mis check-ins de otros duelos que se marcaron junto a este. */
    linked: (duelId, markId) => (markId ? checkins.filter((c) => c.mark_id === markId && c.user_id === myId && c.duel_id !== duelId) : []),
    duelIds: () => active().map((d) => d.id),
    restoreScroll() { el.scrollLeft = scrollX; },
    destroy() {
      alive = false;
      clearTimeout(t1); clearTimeout(t2);
      document.removeEventListener('visibilitychange', onVis);
      supabase.removeChannel(channel);
    },
  };
}
