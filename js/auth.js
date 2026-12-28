// Login / registro con email + contraseña y Google OAuth, y recuperar la contraseña.
import { supabase } from './supabase.js';
import { COPY } from './copy.js';
import { privacyDialog } from './account.js';
import { openSheet } from './week-ui.js';
import { h, icon, ICONS, render, toast, isNetworkError } from './ui.js';

const MIN_PASSWORD = 8;   // solo para contraseñas nuevas: las antiguas de 6 o 7 siguen entrando

function authError(err) {
  if (isNetworkError(err)) return COPY.networkError;
  const msg = String(err?.message || '');
  const map = COPY.authErrors;
  if (err?.code && map[err.code]) return map[err.code];
  if (/Invalid login credentials/i.test(msg)) return map.invalid_credentials;
  if (/already registered|already exists/i.test(msg)) return map.user_already_exists;
  if (/not confirmed/i.test(msg)) return map.email_not_confirmed;
  if (/at least \d+|weak/i.test(msg)) return map.weak_password;
  if (/rate limit/i.test(msg)) return map.over_email_send_rate_limit;
  return map.generic;
}

/** `error` e `info`: avisos que se ven al abrir (enlace vencido, invitación pendiente). */
export function show(root, { error = null, info = null } = {}) {
  let mode = 'login';

  const status = h('p', { class: 'form__status', role: 'status', 'aria-live': 'polite' });
  const email = h('input', { id: 'auth-email', type: 'email', autocomplete: 'email', required: true, inputmode: 'email' });
  const password = h('input', { id: 'auth-password', type: 'password', autocomplete: 'current-password', required: true });
  const submit = h('button', { class: 'btn btn--me btn--block', type: 'submit' }, COPY.loginBtn);

  const forgot = h('button', { class: 'link', type: 'button', onclick: () => forgotDialog(email.value.trim()) }, COPY.forgot);

  const tabLogin = h('button', { type: 'button', class: 'tab', role: 'tab', 'aria-selected': 'true', onclick: () => setMode('login') }, COPY.loginTab);
  const tabSignup = h('button', { type: 'button', class: 'tab', role: 'tab', 'aria-selected': 'false', onclick: () => setMode('signup') }, COPY.signupTab);

  function setMode(m) {
    mode = m;
    tabLogin.setAttribute('aria-selected', String(m === 'login'));
    tabSignup.setAttribute('aria-selected', String(m === 'signup'));
    submit.textContent = m === 'login' ? COPY.loginBtn : COPY.signupBtn;
    forgot.hidden = m !== 'login';
    password.autocomplete = m === 'login' ? 'current-password' : 'new-password';
    status.textContent = '';
    status.className = 'form__status';
  }

  function setStatus(text, kind = 'error') {
    status.textContent = text;
    status.className = `form__status form__status--${kind}`;
  }

  const form = h('form', { class: 'form', novalidate: true },
    h('label', { for: 'auth-email' }, COPY.email), email,
    h('label', { for: 'auth-password' }, COPY.password), password,
    submit, status, forgot,
  );

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!email.value || !password.value) { setStatus(COPY.authErrors.invalid_credentials); return; }
    if (mode === 'signup' && password.value.length < MIN_PASSWORD) { setStatus(COPY.authErrors.weak_password); return; }
    submit.disabled = true;
    try {
      if (mode === 'login') {
        const { error } = await supabase.auth.signInWithPassword({ email: email.value.trim(), password: password.value });
        if (error) throw error;
        // onAuthStateChange se encarga de navegar
      } else {
        const { data, error } = await supabase.auth.signUp({
          email: email.value.trim(),
          password: password.value,
          options: { emailRedirectTo: location.origin + location.pathname },
        });
        if (error) throw error;
        if (!data.session) {
          setMode('login');
          setStatus(COPY.checkEmail, 'ok');
        }
      }
    } catch (err) {
      setStatus(authError(err));
    } finally {
      submit.disabled = false;
    }
  });

  const google = h('button', {
    class: 'btn btn--ghost btn--block', type: 'button',
    onclick: async () => {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: location.origin + location.pathname },
      });
      if (error) setStatus(authError(error));
    },
  }, icon(ICONS.google), COPY.google);

  render(root,
    h('div', { class: 'stack stack--lg' },
      h('header', { class: 'brand' },
        h('h1', { class: 'brand__name' }, COPY.appName),
        h('p', { class: 'muted' }, COPY.tagline),
      ),
      info && h('p', { class: 'alert' }, info),
      h('div', { class: 'card stack' },
        h('div', { class: 'tabs', role: 'tablist' }, tabLogin, tabSignup),
        form,
        h('div', { class: 'divider' }, h('span', {}, COPY.or)),
        google,
      ),
      h('div', { class: 'center' }, h('button', { class: 'link', type: 'button', onclick: () => privacyDialog() }, COPY.account.privacy)),
    ),
  );
  if (error) setStatus(error);
}

// ---------- Recuperar la contraseña ----------
/** Pide el correo y manda el enlace. No revela si la cuenta existe. */
function forgotDialog(value) {
  return openSheet('sheet--forgot', COPY.forgotTitle, (close) => {
    const email = h('input', { id: 'forgot-email', type: 'email', autocomplete: 'email', inputmode: 'email', required: true, value });
    const status = h('p', { class: 'form__status', role: 'status', 'aria-live': 'polite' });
    const send = h('button', { class: 'btn btn--me btn--block', type: 'submit' }, COPY.forgotBtn);
    const form = h('form', { class: 'form' },
      h('p', { class: 'muted' }, COPY.forgotBody),
      h('label', { for: 'forgot-email' }, COPY.email), email, send, status,
      h('button', { class: 'btn btn--text btn--block', type: 'button', onclick: () => close() }, COPY.forgotBack));
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      send.disabled = true;
      status.textContent = '';
      let failed = null;
      try {
        ({ error: failed } = await supabase.auth.resetPasswordForEmail(email.value.trim(), { redirectTo: location.origin + location.pathname }));
      } catch (err) { failed = err; }
      status.className = `form__status form__status--${failed ? 'error' : 'ok'}`;
      status.textContent = failed ? authError(failed) : COPY.forgotSent;
      send.disabled = !failed;   // enviado: no se repite sin querer
    });
    return form;
  });
}

/** Se llegó desde el enlace del correo: la sesión ya está abierta y falta la contraseña nueva. */
export function showNewPassword(root, { onDone }) {
  const password = h('input', { id: 'new-password', type: 'password', autocomplete: 'new-password', required: true, 'aria-describedby': 'new-password-hint' });
  const status = h('p', { class: 'form__status form__status--error', role: 'alert' });
  const save = h('button', { class: 'btn btn--me btn--block', type: 'submit' }, COPY.newPassBtn);
  const form = h('form', { class: 'form', novalidate: true },
    h('label', { for: 'new-password' }, COPY.newPassLabel), password,
    h('p', { id: 'new-password-hint', class: 'hint' }, COPY.newPassHint),
    save, status);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (password.value.length < MIN_PASSWORD) { status.textContent = COPY.authErrors.weak_password; return; }
    save.disabled = true;
    status.textContent = '';
    let failed = null;
    try { ({ error: failed } = await supabase.auth.updateUser({ password: password.value })); } catch (err) { failed = err; }
    if (failed) { status.textContent = authError(failed); save.disabled = false; return; }
    // Quien tuviera la contraseña vieja se queda fuera.
    try { await supabase.auth.signOut({ scope: 'others' }); } catch { /* la contraseña ya cambió */ }
    onDone();
    toast(COPY.newPassDone);
  });
  render(root, h('div', { class: 'stack stack--lg' },
    h('h1', { class: 'title' }, COPY.newPassTitle),
    h('div', { class: 'card' }, form)));
  password.focus();
}
