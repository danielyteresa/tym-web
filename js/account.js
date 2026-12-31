// Cuenta: privacidad, bloqueos, reportar, salir del duelo, cerrar sesión y borrar la cuenta.
// Las reglas viven en supabase/migrations/010_account_safety.sql.
import { forgetPhotos } from './photos.js';
import { supabase } from './supabase.js';
import { COPY } from './copy.js';
import { h, icon, ICONS, render, toast, isNetworkError } from './ui.js';
import { openSheet } from './week-ui.js';

const T = COPY.account;
// Las claves deben coincidir con el CHECK de reports.reason.
export const REPORT_REASONS = Object.freeze(['mensajes', 'foto', 'nombre', 'acoso', 'otro']);
const DELETE_WORD = 'BORRAR';

/**
 * Botón de la barra superior.
 * ctx: { myId, duel (el que se ve, o null), duelIds() (todos los activos), rivalName(), onLogout(), onLeft(), onDeleted() }
 */
export function accountButton(ctx) {
  return h('button', {
    class: 'btn btn--text btn--sm btn--icon', type: 'button', 'aria-label': T.title, title: T.title,
    onclick: () => openAccount(ctx),
  }, icon(ICONS.user, 22));
}

async function openAccount(ctx) {
  const rival = ctx.duel ? ctx.rivalName() : null;
  const pick = await openSheet('sheet--account', T.title, (close) => {
    const row = (key, text, cls = '') => h('button', { class: `menu__item ${cls}`, type: 'button', onclick: () => close(key) }, text);
    return [
      h('div', { class: 'menu' },
        row('privacy', T.privacy),
        row('blocked', T.blocked),
        row('logout', T.logout)),
      rival && h('h3', { class: 'subtitle' }, T.duelSection(rival)),
      rival && h('div', { class: 'menu' },
        row('report', T.report(rival)),
        row('block', T.block(rival), 'is-danger'),
        row('leave', T.leave, 'is-danger')),
      h('div', { class: 'menu' }, row('delete', T.delete, 'is-danger')),
      h('div', { class: 'dialog__actions' }, h('button', { class: 'btn btn--text', type: 'button', onclick: () => close() }, COPY.close)),
    ];
  });
  if (pick === 'privacy') privacyDialog();
  if (pick === 'blocked') blockedDialog();
  if (pick === 'logout') ctx.onLogout();
  if (pick === 'report') reportDialog(ctx, rival);
  if (pick === 'block') block(ctx, rival);
  if (pick === 'leave') leave(ctx, rival);
  if (pick === 'delete') deleteAccount(ctx);
}

// ---------- Privacidad ----------
export function privacyDialog() {
  return openSheet('sheet--privacy', T.privacy, (close) => [
    T.privacyText.map(([title, text]) => h('div', null, h('h3', { class: 'privacy__title' }, title), h('p', null, text))),
    h('div', { class: 'dialog__actions' }, h('button', { class: 'btn btn--text', type: 'button', onclick: () => close() }, COPY.close)),
  ].flat());
}

// ---------- Personas bloqueadas ----------
async function blockedDialog() {
  const list = h('div', { class: 'stack' }, h('p', { class: 'muted' }, COPY.loading));
  async function draw() {
    const { data, error } = await supabase.from('blocks').select('blocked_id');
    const ids = (data || []).map((b) => b.blocked_id);
    const res = !error && ids.length ? await supabase.from('profiles').select('id, display_name').in('id', ids) : { data: [], error };
    if (res.error) { render(list, h('p', { class: 'muted' }, errorText(res.error))); return; }
    if (!res.data.length) { render(list, h('p', { class: 'muted' }, T.blockedEmpty)); return; }
    render(list, h('ul', { class: 'lines' }, res.data.map((p) => h('li', { class: 'blocked' },
      h('span', null, p.display_name),
      h('button', {
        class: 'btn btn--sm', type: 'button', 'aria-label': `${T.unblock} ${p.display_name}`,
        onclick: async (e) => {
          e.currentTarget.disabled = true;
          const { error: err } = await supabase.from('blocks').delete().eq('blocked_id', p.id);
          if (err) toast(errorText(err));
          draw();
        },
      }, T.unblock)))));
  }
  draw();
  await openSheet('sheet--blocked', T.blocked, (close) => [
    list,
    h('p', { class: 'hint' }, T.blockedHint),
    h('div', { class: 'dialog__actions' }, h('button', { class: 'btn btn--text', type: 'button', onclick: () => close() }, COPY.close)),
  ]);
}

// ---------- Reportar ----------
async function reportDialog(ctx, rival) {
  const r = await openSheet('sheet--report', T.report(rival), (close) => {
    const details = h('textarea', { id: 'report-details', maxlength: 500, rows: 3 });
    const status = h('p', { class: 'form__status form__status--error', role: 'alert' });
    const form = h('form', { class: 'form' },
      h('fieldset', { class: 'reasons' },
        h('legend', null, T.reportWhy),
        REPORT_REASONS.map((k) => h('label', { class: 'check' }, h('input', { type: 'radio', name: 'reason', value: k }), T.reasons[k]))),
      h('label', { for: 'report-details' }, T.reportDetails), details,
      h('p', { class: 'hint' }, T.reportHint(rival)),
      status,
      h('div', { class: 'dialog__actions' },
        h('button', { class: 'btn btn--text', type: 'button', onclick: () => close() }, T.cancel),
        h('button', { class: 'btn btn--me', type: 'submit' }, T.reportSend)));
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const reason = new FormData(form).get('reason');
      const text = details.value.trim();
      if (!reason) { status.textContent = T.reportPick; return; }
      if (reason === 'otro' && !text) { status.textContent = T.reportNeedsText; details.focus(); return; }
      close({ p_reason: reason, p_details: text || null });
    });
    return form;
  });
  if (!r) return;
  const { error } = await supabase.rpc('report_rival', { p_duel: ctx.duel.id, ...r });
  if (error) { toast(errorText(error)); return; }
  block(ctx, rival, T.reportSent);
}

// ---------- Acciones que no se pueden deshacer ----------
/** Pide confirmación y ejecuta `run` con el diálogo abierto. Resuelve true si salió bien. */
function danger(ctx, { title, lead, points, yes, no = T.cancel, word, run }) {
  return openSheet('sheet--danger', title, (close) => {
    const status = h('p', { class: 'form__status form__status--error', role: 'alert' });
    const input = word && h('input', { type: 'text', id: 'danger-word', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false' });
    const ok = h('button', { class: 'btn btn--danger', type: 'submit', disabled: !!word }, yes);
    const back = h('button', { class: 'btn btn--ghost', type: 'button', onclick: () => close() }, no);
    const ready = () => !word || input.value.trim().toUpperCase() === word;
    input?.addEventListener('input', () => { ok.disabled = !ready(); });
    const form = h('form', { class: 'form' },
      lead && h('p', { class: 'sheet__kudos' }, lead),
      h('ul', { class: 'bullets' }, points.map((p) => h('li', null, p))),
      word && h('label', { for: 'danger-word' }, T.typeWord(word)), input,
      status,
      h('div', { class: 'dialog__actions' }, back, ok));
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (ok.disabled || !ready()) return;
      ok.disabled = true; back.disabled = true; status.textContent = '';
      let error = null;
      ctx.busy = true;   // el dashboard ignora el aviso de "duelo borrado" que causo yo
      try { ({ error } = await run()); } catch (err) { error = err; }
      // Si el duelo ya no existe (el otro salió antes), el resultado es el mismo.
      if (!error || (!word && /duel_gone/.test(error.message || ''))) { close(true); return; }
      ctx.busy = false;
      status.textContent = errorText(error);
      ok.disabled = false; back.disabled = false;
    });
    return form;
  });
}

async function leave(ctx, rival) {
  const duelId = ctx.duel.id;
  const ok = await danger(ctx, {
    title: T.leaveTitle, points: T.leavePoints(rival), yes: T.leaveYes,
    run: () => supabase.rpc('leave_duel', { p_duel: duelId }),
  });
  if (!ok) return;
  purgePhotos(duelId);
  ctx.onLeft();
  toast(T.leaveDone);
}

async function block(ctx, rival, lead = null) {
  const duelId = ctx.duel.id;
  const ok = await danger(ctx, {
    title: lead ? T.blockAlso(rival) : T.blockTitle(rival), lead, points: T.blockPoints(rival), yes: T.blockYes, no: lead ? T.notNow : T.cancel,
    run: () => supabase.rpc('block_rival', { p_duel: duelId }),
  });
  if (!ok) return;
  purgePhotos(duelId);
  ctx.onLeft();
  toast(T.blockDone(rival));
}

async function deleteAccount(ctx) {
  const ids = ctx.duelIds();
  const ok = await danger(ctx, {
    title: T.deleteTitle, points: T.deletePoints(ids.length), yes: T.deleteYes, word: DELETE_WORD,
    run: async () => {
      for (const id of ids) await removeOwnPhotos(id, ctx.myId);
      return supabase.rpc('delete_my_account');
    },
  });
  if (!ok) return;
  ids.forEach(purgePhotos);
  await ctx.onDeleted();
  toast(T.deleteDone, 6000);
}

/** Borra mis archivos con mi propia sesión, sin depender de la función de limpieza. */
async function removeOwnPhotos(duelId, userId) {
  const bucket = supabase.storage.from('workout-photos');
  const { data, error } = await bucket.list(`${duelId}/${userId}`, { limit: 1000 });
  if (error) throw error;
  if (!data?.length) return;
  const { error: rmErr } = await bucket.remove(data.map((f) => `${duelId}/${userId}/${f.name}`));
  if (rmErr) throw rmErr;
}

/** Limpia los archivos de un duelo ya borrado. Nadie puede abrirlos desde que el duelo desaparece. */
function purgePhotos(duelId) {
  forgetPhotos();   // y las copias de este dispositivo
  supabase.functions.invoke('purge-photos', { body: { duel_id: duelId } }).then(() => {}, () => {});
}

function errorText(err) {
  if (isNetworkError(err)) return COPY.networkError;
  const key = Object.keys(T.errors).find((k) => String(err?.message || '').includes(k));
  return T.errors[key] || T.errors.generic;
}
