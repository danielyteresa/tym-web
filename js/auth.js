// Login / registro con email + contraseña y Google OAuth.
import { supabase } from './supabase.js';
import { COPY } from './copy.js';
import { privacyDialog } from './account.js';
import { h, icon, ICONS, render, isNetworkError } from './ui.js';

function authError(err) {
  if (isNetworkError(err)) return COPY.networkError;
  const msg = String(err?.message || '');
  const map = COPY.authErrors;
  if (err?.code && map[err.code]) return map[err.code];
  if (/Invalid login credentials/i.test(msg)) return map.invalid_credentials;
  if (/already registered|already exists/i.test(msg)) return map.user_already_exists;
  if (/not confirmed/i.test(msg)) return map.email_not_confirmed;
  if (/at least 6|weak/i.test(msg)) return map.weak_password;
  if (/rate limit/i.test(msg)) return map.over_email_send_rate_limit;
  return map.generic;
}

export function show(root) {
  let mode = 'login';

  const status = h('p', { class: 'form__status', role: 'status', 'aria-live': 'polite' });
  const email = h('input', { id: 'auth-email', type: 'email', autocomplete: 'email', required: true, inputmode: 'email' });
  const password = h('input', { id: 'auth-password', type: 'password', autocomplete: 'current-password', required: true, minlength: 6 });
  const submit = h('button', { class: 'btn btn--me btn--block', type: 'submit' }, COPY.loginBtn);

  const tabLogin = h('button', { type: 'button', class: 'tab', role: 'tab', 'aria-selected': 'true', onclick: () => setMode('login') }, COPY.loginTab);
  const tabSignup = h('button', { type: 'button', class: 'tab', role: 'tab', 'aria-selected': 'false', onclick: () => setMode('signup') }, COPY.signupTab);

  function setMode(m) {
    mode = m;
    tabLogin.setAttribute('aria-selected', String(m === 'login'));
    tabSignup.setAttribute('aria-selected', String(m === 'signup'));
    submit.textContent = m === 'login' ? COPY.loginBtn : COPY.signupBtn;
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
    submit, status,
  );

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!email.value || password.value.length < 6) {
      setStatus(!email.value ? COPY.authErrors.invalid_credentials : COPY.authErrors.weak_password);
      return;
    }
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
      h('div', { class: 'card stack' },
        h('div', { class: 'tabs', role: 'tablist' }, tabLogin, tabSignup),
        form,
        h('div', { class: 'divider' }, h('span', {}, COPY.or)),
        google,
      ),
      h('div', { class: 'center' }, h('button', { class: 'link', type: 'button', onclick: () => privacyDialog() }, COPY.account.privacy)),
    ),
  );
}
