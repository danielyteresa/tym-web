// Router simple por estado:
//   enlace para recuperar la cuenta → contraseña nueva
//   sin sesión → login · sin perfil → onboarding · sin duelos → invitar o usar un código
//   solo invitaciones sin aceptar → sala de espera · algún duelo activo → dashboard
// Con varios duelos, la fila de rivales (js/rivals.js) elige cuál se ve.
import { COPY } from './copy.js';
import './theme.js';   // aplica el tema guardado antes de dibujar
import { h, render, toast, isNetworkError } from './ui.js';
import { catchInvite, forgetInvite, pendingInvite } from './invite.js';

const root = document.getElementById('app');
const LAST_DUEL = 'tym-duel';   // último duelo visto en este dispositivo
const RECOVERY = 'tym-recovery';   // falta poner la contraseña nueva (sobrevive a una recarga)

// Lo que trae la dirección se lee antes de cargar supabase-js, que la limpia.
let notice = null;   // error de un enlace del correo, para la pantalla de entrada
{
  const link = new URLSearchParams(location.hash.slice(1));
  if (link.get('type') === 'recovery' && link.has('access_token')) sessionStorage.setItem(RECOVERY, '1');
  if (link.has('error_code') || link.has('error')) {
    notice = link.get('error_code') === 'otp_expired' ? COPY.authErrors.link_expired : COPY.authErrors.generic;
    history.replaceState(null, '', location.pathname + location.search);
  }
}
catchInvite();
window.addEventListener('hashchange', () => { if (catchInvite() && game) openInvite(); });

if ('serviceWorker' in navigator) {
  // Cuando una versión nueva toma el control, recargar una vez para no mezclar
  // módulos viejos y nuevos. No aplica a la primera instalación.
  const hadController = !!navigator.serviceWorker.controller;
  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController || reloading) return;
    reloading = true;
    location.reload();
  });
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}

function setOfflineClass() {
  document.body.classList.toggle('is-offline', !navigator.onLine);
}
window.addEventListener('online', setOfflineClass);
window.addEventListener('offline', setOfflineClass);
setOfflineClass();

function showMessage(title, body, retry) {
  render(root, h('div', { class: 'stack stack--lg center' },
    h('h1', { class: 'brand__name' }, COPY.appName),
    h('h2', { class: 'title' }, title),
    body && h('p', { class: 'muted' }, body),
    retry && h('button', { class: 'btn btn--ghost', type: 'button', onclick: retry }, COPY.retry),
  ));
}

function showOffline() {
  showMessage(COPY.offline, null, () => boot());
}

let mods = null;
let game = null;      // { user, duels, rivals, screen: { id, status, account } | null }
let routing = 0;

async function boot() {
  // Sin red no hay nada que mostrar: los datos viven en el servidor.
  if (!navigator.onLine) { showOffline(); return; }
  try {
    const [sb, auth, onboarding, duel, dashboard, push, rivals, photos] = await Promise.all([
      import('./supabase.js'),
      import('./auth.js'),
      import('./onboarding.js'),
      import('./duel.js'),
      import('./dashboard.js'),
      import('./push.js'),
      import('./rivals.js'),
      import('./photos.js'),
    ]);
    mods = { sb, auth, onboarding, duel, dashboard, push, rivals, photos };
  } catch {
    showOffline();
    return;
  }

  if (!mods.sb.isConfigured) {
    showMessage(COPY.notConfiguredTitle, COPY.notConfiguredBody);
    return;
  }

  const { supabase } = mods.sb;
  // Solo se re-enruta al arrancar o si cambia el usuario (SIGNED_IN también se
  // dispara al volver a la pestaña y no queremos reiniciar el dashboard).
  let lastUid;
  supabase.auth.onAuthStateChange((event, session) => {
    const uid = session?.user?.id ?? null;
    if (event === 'PASSWORD_RECOVERY' && !sessionStorage.getItem(RECOVERY)) {
      sessionStorage.setItem(RECOVERY, '1');
      lastUid = uid;
      setTimeout(route, 0);
      return;
    }
    if (event === 'INITIAL_SESSION' || uid !== lastUid) {
      lastUid = uid;
      setTimeout(route, 0);   // fuera del callback para no bloquear el cliente de auth
    }
  });
}

function teardown() {
  mods.duel.hideWaiting();
  mods.dashboard.hide();
}

/** Fin de la sesión actual: también se apaga la fila de rivales. */
function endSession() {
  teardown();
  game?.rivals.destroy();
  game = null;
}

async function logout() {
  endSession();
  await mods.photos.forgetPhotos();
  await mods.push.forgetDevice();   // este dispositivo deja de recibir avisos de esta cuenta
  await mods.sb.supabase.auth.signOut();
}

/** La cuenta ya no existe en el servidor: limpia este dispositivo y vuelve al inicio. */
async function accountDeleted() {
  endSession();
  await mods.photos.forgetPhotos();
  await mods.push.forgetDevice();
  Object.keys(localStorage).filter((k) => /^tym-(result|seen)-/.test(k) || k === LAST_DUEL).forEach((k) => localStorage.removeItem(k));
  await mods.sb.supabase.auth.signOut({ scope: 'local' });
}

async function route() {
  const id = ++routing;
  const stale = () => id !== routing;
  const { supabase } = mods.sb;
  endSession();

  try {
    const { data: { session }, error: sErr } = await supabase.auth.getSession();
    if (stale()) return;
    if (!session) {
      if (sErr && isNetworkError(sErr)) throw sErr;   // sin red no se pudo renovar: la sesión sigue ahí
      mods.photos.forgetPhotos();   // también si la sesión se cerró desde otro dispositivo
      if (sessionStorage.getItem(RECOVERY)) {
        sessionStorage.removeItem(RECOVERY);
        history.replaceState(null, '', location.pathname + location.search);
        notice ||= COPY.authErrors.link_expired;
      }
      mods.auth.show(root, { error: notice, info: pendingInvite() && COPY.invitedNotice });
      notice = null;
      return;
    }
    if (notice) { toast(notice, 6000); notice = null; }
    if (sessionStorage.getItem(RECOVERY)) {
      mods.auth.showNewPassword(root, { onDone: () => { sessionStorage.removeItem(RECOVERY); route(); } });
      return;
    }
    const user = session.user;

    render(root, h('p', { class: 'muted center' }, COPY.loading));

    const { data: profile, error: pErr } = await supabase
      .from('profiles').select('*').eq('id', user.id).maybeSingle();
    if (pErr) throw pErr;
    if (stale()) return;
    if (!profile) {
      mods.onboarding.show(root, { user, onDone: route });
      return;
    }

    const duels = await mods.duel.loadMyDuels(user.id);
    if (stale()) return;
    game = { user, duels, figure: profile.figure, screen: null };
    game.rivals = mods.rivals.createRivals({ myId: user.id, onSelect: showDuels, onChange: reloadDuels });
    // La invitación se abre antes que el duelo, para que no choque con el resultado de la semana.
    await openInvite(showDuels);
  } catch (err) {
    if (stale()) return;
    if (isNetworkError(err)) showOffline();
    else showMessage(COPY.networkError, null, route);
  }
}

/** Ofrece el duelo del enlace con el que se abrió la app, si hay uno. `draw` pinta lo que va detrás. */
async function openInvite(draw = () => {}) {
  const g = game;
  const code = pendingInvite();
  let from = null;
  let failed = null;
  if (code) {
    try { from = await mods.rivals.previewInvite(code); } catch (err) { failed = err; }
    if (g !== game) return;
    if (!failed || !isNetworkError(failed)) forgetInvite();   // sin red se vuelve a ofrecer al abrir
  }
  const answer = from && mods.rivals.acceptDialog(code, from);
  draw();
  if (failed) toast(mods.rivals.duelError(failed), 6000);
  const duel = await answer;
  if (!duel || g !== game) return;
  await reloadDuels(duel.id);
  toast(COPY.rivals.joined);
}

/** Vuelve a leer mis duelos: se aceptó, canceló o terminó alguno. */
async function reloadDuels(preferId) {
  const g = game;
  if (!g) return;
  try {
    const duels = await mods.duel.loadMyDuels(g.user.id);
    if (g !== game) return;
    g.duels = duels;
    showDuels(preferId);
  } catch (err) {
    if (g === game && preferId) toast(isNetworkError(err) ? COPY.networkError : COPY.duelErrors.generic);
  }
}

/** Un duelo dejó de existir: se quita sin esperar al servidor. */
function forgetDuel(id) {
  if (!game) return;
  if (game.screen) game.screen.account.busy = false;   // ya terminó: se puede cambiar de pantalla
  game.duels = game.duels.filter((d) => d.id !== id);
  showDuels();
}

/** Muestra el duelo pedido o, si no, el que ya se ve, el último visto o el primero. */
function showDuels(preferId) {
  const { user, duels, rivals, screen } = game;
  if (screen?.account.busy && duels.every((d) => d.id !== screen.id)) return;   // lo estoy cerrando yo: ya avisará
  const active = duels.filter((d) => d.status === 'active');
  const waiting = duels.filter((d) => d.status === 'waiting');
  const find = (list, id) => id && list.find((d) => d.id === id);
  const next = find(active, preferId) || find(active, screen?.id) || find(active, localStorage.getItem(LAST_DUEL)) || active[0]
    || find(waiting, screen?.id) || waiting[0] || null;

  if (screen?.status === 'active' && !find(active, screen.id)) {
    document.querySelectorAll('dialog[open]').forEach((d) => d.close());
    toast(COPY.duelEnded, 6000);   // si salí yo, js/account.js pone su propio texto enseguida
  }
  if (next?.status === 'active') localStorage.setItem(LAST_DUEL, next.id);
  rivals.set(duels, next?.id ?? null);
  if (screen && screen.id === (next?.id ?? null) && screen.status === (next?.status ?? null)) return;

  teardown();
  const account = {
    myId: user.id, duel: null, duelIds: rivals.duelIds,
    onLogout: logout, onLeft: () => forgetDuel(next.id), onDeleted: accountDeleted,
  };
  game.screen = { id: next?.id ?? null, status: next?.status ?? null, account };
  if (!next) {
    mods.duel.showMatchmaking(root, { kind: game.figure, account, onChange: reloadDuels });
  } else if (next.status === 'waiting') {
    mods.duel.showWaiting(root, { duel: next, rivals, account, onChange: reloadDuels });
  } else {
    mods.dashboard.show(root, {
      duel: next, myId: user.id, account, rivals,
      onEnded: () => forgetDuel(next.id),
      onLost: (err) => (isNetworkError(err) ? showOffline() : showMessage(COPY.networkError, null, route)),
    });
  }
}

boot();
