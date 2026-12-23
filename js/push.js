// Notificaciones push: activar/desactivar en este dispositivo.
// El envío lo hace la Edge Function `notify-message`.
import { supabase } from './supabase.js';
import { VAPID_PUBLIC_KEY } from './push-config.js';
import { COPY } from './copy.js';
import { h, icon, ICONS, render, toast, isNetworkError } from './ui.js';

function isIOS() {
  return /iphone|ipad|ipod/i.test(navigator.userAgent)
    || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

function isStandalone() {
  return window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
}

/** 'ok' | 'ios-install' | 'denied' | 'unsupported' */
export function pushSupport() {
  const apis = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  if (!apis) return isIOS() && !isStandalone() ? 'ios-install' : 'unsupported';
  if (!VAPID_PUBLIC_KEY) return 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  return 'ok';
}

// navigator.serviceWorker.ready nunca se resuelve si el SW no se registró.
function swReady(ms = 4000) {
  return Promise.race([
    navigator.serviceWorker.ready,
    new Promise((_, rej) => setTimeout(() => rej(new Error('sw_not_ready')), ms)),
  ]);
}

function b64urlToBytes(b64) {
  const pad = '='.repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

async function currentSubscription() {
  const reg = await swReady();
  return reg.pushManager.getSubscription();
}

async function saveSubscription(sub) {
  const j = sub.toJSON();
  const { error } = await supabase.rpc('save_push_subscription', {
    p_endpoint: j.endpoint, p_p256dh: j.keys.p256dh, p_auth: j.keys.auth,
  });
  if (error) throw error;
}

/** Pide permiso (debe llamarse desde un toque del usuario) y guarda la suscripción. */
export async function enablePush() {
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') return perm;
  const reg = await swReady();
  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: b64urlToBytes(VAPID_PUBLIC_KEY),
    });
  }
  await saveSubscription(sub);
  return 'granted';
}

export async function disablePush() {
  const sub = await currentSubscription();
  if (!sub) return;
  await supabase.from('push_subscriptions').delete().eq('endpoint', sub.endpoint);
  await sub.unsubscribe();
}

/** ¿Este dispositivo tiene los avisos activos? Si sí, re-sincroniza la suscripción con la BD. */
export async function isPushEnabled() {
  if (pushSupport() !== 'ok' || Notification.permission !== 'granted') return false;
  try {
    const sub = await currentSubscription();
    if (!sub) return false;
    await saveSubscription(sub);   // por si cambió de cuenta o el navegador rotó la suscripción
    return true;
  } catch {
    return false;
  }
}

/** Al cerrar sesión: este dispositivo deja de recibir avisos de esa cuenta. */
export async function forgetDevice() {
  if (pushSupport() === 'unsupported' || !('serviceWorker' in navigator)) return;
  try { await disablePush(); } catch { /* sin SW o sin red: no bloquea el logout */ }
}

/** Fila del dashboard para activar/desactivar los avisos. */
export function createPushControl() {
  const el = h('section', { class: 'card push', 'aria-live': 'polite' });

  async function draw() {
    const support = pushSupport();
    if (support === 'unsupported') { el.hidden = true; return; }
    el.hidden = false;

    if (support === 'ios-install') {
      render(el, icon(ICONS.bell, 20), h('p', { class: 'push__text' }, COPY.pushIosInstall));
      return;
    }
    if (support === 'denied') {
      render(el, icon(ICONS.bell, 20), h('p', { class: 'push__text' }, COPY.pushDenied));
      return;
    }

    const enabled = await isPushEnabled();
    const btn = h('button', {
      class: `btn btn--sm ${enabled ? 'btn--text' : 'btn--ghost'}`, type: 'button',
      onclick: async () => {
        btn.disabled = true;
        try {
          if (enabled) {
            await disablePush();
          } else {
            const res = await enablePush();
            if (res === 'granted') toast(COPY.pushEnabledToast);
          }
        } catch (err) {
          toast(isNetworkError(err) ? COPY.networkError : COPY.pushError);
        }
        draw();
      },
    }, enabled ? COPY.pushDisable : COPY.pushEnable);

    render(el,
      icon(ICONS.bell, 20),
      h('p', { class: 'push__text' }, enabled ? COPY.pushOn : COPY.pushOff),
      btn,
    );
  }

  draw();
  return el;
}
