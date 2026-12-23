// Onboarding: nombre visible y foto opcional (la de Google, si existe).
import { supabase } from './supabase.js';
import { COPY } from './copy.js';
import { h, render, avatar, isNetworkError } from './ui.js';
import { createFigurePicker } from './figure-picker.js';

export function show(root, { user, onDone }) {
  const meta = user.user_metadata || {};
  const googlePhoto = meta.avatar_url || meta.picture || null;
  const suggested = String(meta.full_name || meta.name || '').trim().slice(0, 30);

  const name = h('input', {
    id: 'ob-name', type: 'text', maxlength: 30, required: true, autocomplete: 'nickname',
    value: suggested, 'aria-describedby': 'ob-hint',
  });
  const usePhoto = h('input', { id: 'ob-photo', type: 'checkbox', checked: !!googlePhoto });
  const preview = h('div', { class: 'onboarding__avatar' });
  const status = h('p', { class: 'form__status form__status--error', role: 'status', 'aria-live': 'polite' });
  const submit = h('button', { class: 'btn btn--me btn--block', type: 'submit' }, COPY.onboardingBtn);
  const picker = createFigurePicker({ onChange: () => { status.textContent = ''; } });

  const refreshPreview = () => render(preview, avatar({
    display_name: name.value || '?',
    avatar_url: googlePhoto && usePhoto.checked ? googlePhoto : null,
  }, 'me', 'lg'));
  name.addEventListener('input', refreshPreview);
  usePhoto.addEventListener('change', refreshPreview);
  refreshPreview();

  const form = h('form', { class: 'form', novalidate: true },
    preview,
    h('label', { for: 'ob-name' }, COPY.displayName), name,
    h('p', { id: 'ob-hint', class: 'hint' }, COPY.displayNameHint),
    googlePhoto && h('label', { class: 'check', for: 'ob-photo' }, usePhoto, COPY.useGooglePhoto),
    h('p', { class: 'subtitle', style: { marginTop: '12px' } }, COPY.figureTitle),
    picker.el,
    submit, status,
  );

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const displayName = name.value.trim();
    if (displayName.length < 1 || displayName.length > 30) {
      status.textContent = COPY.nameRequired;
      return;
    }
    if (!picker.value) {
      status.textContent = COPY.figureRequired;
      return;
    }
    submit.disabled = true;
    const { error } = await supabase.from('profiles').upsert({
      id: user.id,
      display_name: displayName,
      avatar_url: googlePhoto && usePhoto.checked ? googlePhoto : null,
      figure: picker.value,
    });
    submit.disabled = false;
    if (error) {
      status.textContent = isNetworkError(error) ? COPY.networkError : COPY.authErrors.generic;
      return;
    }
    onDone();
  });

  render(root,
    h('div', { class: 'stack stack--lg' },
      h('h1', { class: 'title' }, COPY.onboardingTitle),
      h('div', { class: 'card' }, form),
    ),
  );
  name.focus();
}
