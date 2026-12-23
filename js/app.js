// Router simple por estado:
//   sin sesión → login · sin perfil → onboarding · sin duelo → emparejamiento
//   duelo 'waiting' → sala de espera · duelo 'active' → dashboard
import { COPY } from './copy.js';
import './theme.js';   // aplica el tema guardado antes de dibujar
import { h, render, toast, isNetworkError } from './ui.js';

const root = document.getElementById('app');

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
let routing = 0;

async function boot() {
  // supabase-js viene del CDN: si no hay red, el import falla y mostramos el aviso offline.
  try {
    const [sb, auth, onboarding, duel, dashboard, push] = await Promise.all([
      import('./supabase.js'),
      import('./auth.js'),
      import('./onboarding.js'),
      import('./duel.js'),
      import('./dashboard.js'),
      import('./push.js'),
    ]);
    mods = { sb, auth, onboarding, duel, dashboard, push };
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

async function logout() {
  teardown();
  await mods.push.forgetDevice();   // este dispositivo deja de recibir avisos de esta cuenta
  await mods.sb.supabase.auth.signOut();
}

/** La cuenta ya no existe en el servidor: limpia este dispositivo y vuelve al inicio. */
async function accountDeleted() {
  teardown();
  await mods.push.forgetDevice();
  Object.keys(localStorage).filter((k) => k.startsWith('tym-result-')).forEach((k) => localStorage.removeItem(k));
  await mods.sb.supabase.auth.signOut({ scope: 'local' });
}

async function route() {
  const id = ++routing;
  const stale = () => id !== routing;
  const { supabase } = mods.sb;
  teardown();

  try {
    const { data: { session } } = await supabase.auth.getSession();
    if (stale()) return;
    if (!session) {
      mods.auth.show(root);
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

    const duel = await mods.duel.loadMyDuel(user.id);
    if (stale()) return;
    goToDuel(duel, user, profile);
  } catch (err) {
    if (stale()) return;
    if (isNetworkError(err)) showOffline();
    else showMessage(COPY.networkError, null, route);
  }
}

function goToDuel(duel, user, profile) {
  teardown();
  const account = { myId: user.id, duel: null, onLogout: logout, onLeft: () => goToDuel(null, user, profile), onDeleted: accountDeleted };
  if (!duel) {
    mods.duel.showMatchmaking(root, { account, onDuel: (d) => goToDuel(d, user, profile) });
  } else if (duel.status === 'waiting') {
    mods.duel.showWaiting(root, {
      duel, account,
      onActive: (d) => goToDuel(d, user, profile),
      onCancelled: () => goToDuel(null, user, profile),
    });
  } else {
    mods.dashboard.show(root, {
      duel, myId: user.id, account,
      onEnded: () => {
        document.querySelectorAll('dialog[open]').forEach((d) => d.close());
        goToDuel(null, user, profile);
        toast(COPY.duelEnded, 6000);
      },
      onLost: (err) => (isNetworkError(err) ? showOffline() : showMessage(COPY.networkError, null, route)),
    });
  }
}

boot();
