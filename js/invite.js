// Enlace de invitación: https://…/#duelo=ABC234
// El código va detrás de "#" para que no llegue a los registros del servidor. Se guarda en
// este navegador porque quien lo abre quizá deba crear su cuenta y confirmar el correo antes.
export const CODE_RE = /^[A-HJ-NP-Z2-9]{6}$/;
const KEY = 'tym-invite';
const KEEP = 7 * 24 * 60 * 60 * 1000;   // después de una semana ya no se ofrece

export const inviteLink = (code, base = location.origin + location.pathname) => `${base}#duelo=${code}`;

/** Código de un `location.hash`, o null. */
export function codeFromHash(hash) {
  const code = new URLSearchParams(String(hash).replace(/^#/, '')).get('duelo')?.trim().toUpperCase();
  return code && CODE_RE.test(code) ? code : null;
}

/** Si la dirección trae una invitación, la guarda y limpia la dirección. */
export function catchInvite() {
  const code = codeFromHash(location.hash);
  if (!code) return false;
  localStorage.setItem(KEY, JSON.stringify({ code, at: Date.now() }));
  history.replaceState(null, '', location.pathname + location.search);
  return true;
}

export function pendingInvite(now = Date.now()) {
  try {
    const { code, at } = JSON.parse(localStorage.getItem(KEY));
    if (CODE_RE.test(code) && now - at < KEEP) return code;
  } catch { /* no hay, o está dañado */ }
  localStorage.removeItem(KEY);
  return null;
}

export const forgetInvite = () => localStorage.removeItem(KEY);
