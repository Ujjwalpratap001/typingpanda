import { h, toast, openModal } from '../util.js';
import { cloud, validUsername } from '../backend.js';
import { cleanUsername } from '../username.js';
import { navigate } from '../router.js';
import { track } from '../analytics.js';

export function notConfigured() {
  return h('div', { class: 'card auth-card' },
    h('h2', {}, 'Accounts are not available yet'),
    h('p', { class: 'muted' }, 'You can still practise as a guest. Your settings and results will stay on this device.'),
    h('a', { href: '#/', class: 'btn primary' }, 'Back to Practice'));
}

export async function render(root, p, query = {}) {
  const page = h('section', { class: 'wrap pad auth-page' });
  root.append(page);
  if (!cloud.enabled) return page.append(notConfigured());

  page.append(h('div', { class: 'auth-brand' },
    h('span', { class: 'auth-brand-name' }, 'Typing ', h('b', {}, 'Panda'))));
  const card = h('section', { class: 'card auth-card', 'aria-labelledby': 'auth-heading' });
  page.append(card);
  card.append(h('a', { class: 'auth-back', href: '#/' }, '← Back to Practice'));
  const spinner = h('div', { class: 'spinner', role: 'status', 'aria-label': 'Loading account' });
  card.append(spinner);
  await cloud.ready;
  spinner.remove();
  if (!cloud.enabled) return card.append(notConfigured());
  if (cloud.user && cloud.profile) {
    card.append(h('h2', { id: 'auth-heading' }, 'You are signed in'),
      h('p', { class: 'muted' }, 'Your Typing Panda account is ready.'),
      h('a', { href: '#/account', class: 'btn primary auth-submit' }, 'Go to Account'));
    return;
  }
  if (cloud.user && cloud.profileError) {
    card.append(h('h2', { id: 'auth-heading' }, 'Could not load your profile'),
      h('p', { class: 'field-err', role: 'alert' }, cloud.errText(cloud.profileError)),
      h('button', { class: 'btn primary auth-submit', onClick: async e => {
        e.currentTarget.disabled = true;
        try {
          await cloud.reloadProfile();
          if (cloud.profile) navigate('/account');
          else navigate('/login?mode=complete');
        } catch (err) {
          toast(cloud.errText(err), 'err');
          e.currentTarget.disabled = false;
        }
      } }, 'Retry'),
      h('a', { class: 'auth-back', href: '#/' }, 'Back to Practice'));
    return;
  }

  let mode = cloud.user && !cloud.profile ? 'complete' : (query.mode === 'register' ? 'register' : 'login');
  let notice = cloud.authError ? cloud.errText(cloud.authError) : '';
  let pendingUsername = '';
  let checkTimer = null;
  let checkVersion = 0;

  const heading = () => mode === 'login' ? ['Welcome Back', 'Sign in to sync your progress across devices.']
    : mode === 'register' ? ['Create your account', 'Save your progress and build your typing streak.']
    : ['Choose your username', 'One last step — make your public Typing Panda username.'];

  function passwordField(id, label, autocomplete) {
    const input = h('input', { id, class: 'auth-input', type: 'password', autocomplete, required: true, minlength: mode === 'login' ? 1 : 6, placeholder: label });
    const toggle = h('button', { type: 'button', class: 'btn sm auth-show', 'aria-label': 'Show password', onClick: () => {
      input.type = input.type === 'password' ? 'text' : 'password';
      toggle.textContent = input.type === 'password' ? 'Show' : 'Hide';
      toggle.setAttribute('aria-label', input.type === 'password' ? 'Show password' : 'Hide password');
    } }, 'Show');
    return h('div', { class: 'auth-password' }, input, toggle);
  }

  function setBusy(form, busy, label) {
    form.querySelectorAll('button').forEach(button => { button.disabled = busy; });
    const submit = form.querySelector('[type="submit"]');
    if (submit) submit.textContent = busy ? label : submit.dataset.label;
    form.setAttribute('aria-busy', busy ? 'true' : 'false');
  }

  function draw(forcedMode) {
    if (forcedMode) mode = forcedMode;
    clearTimeout(checkTimer);
    checkVersion++;
    card.querySelectorAll('.auth-content').forEach(node => node.remove());
    const content = h('div', { class: 'auth-content' });
    card.append(content);
    const [title, subtitle] = heading();
    content.append(h('h1', { id: 'auth-heading', class: 'auth-title' }, title),
      h('p', { class: 'auth-subtitle' }, subtitle));
    if (notice) content.append(h('p', { class: 'auth-notice', role: 'status' }, notice));

    if (mode !== 'complete') {
      const google = h('button', { type: 'button', class: 'btn auth-google', onClick: async () => {
        google.disabled = true;
        google.textContent = 'Connecting to Google…';
        try {
          await cloud.signInProvider('google');
          if (cloud.redirecting) return;
          if (cloud.profile) { track('login', { method: 'google' }); navigate('/account'); }
          else { notice = ''; draw('complete'); }
        } catch (e) {
          google.disabled = false;
          google.textContent = 'Continue with Google';
          const err = content.querySelector('.auth-error') || h('p', { class: 'field-err auth-error', role: 'alert' });
          err.textContent = cloud.errText(e);
          if (!err.parentNode) content.append(err);
          if (cloud.user && !cloud.profile && cloud.profileLoaded && !cloud.profileError) {
            notice = 'Your account is signed in. Complete your username setup to continue.';
            draw('complete');
          } else if (cloud.user && cloud.profileError) {
            const retry = h('button', { type: 'button', class: 'btn auth-submit', onClick: async () => {
              retry.disabled = true;
              retry.textContent = 'Retrying…';
              try {
                await cloud.reloadProfile();
                if (cloud.profile) navigate('/account');
                else draw('complete');
              } catch (retryError) {
                const alert = content.querySelector('.auth-error');
                if (alert) alert.textContent = cloud.errText(retryError);
                retry.disabled = false;
                retry.textContent = 'Retry profile loading';
              }
            } }, 'Retry profile loading');
            content.append(retry);
          }
        }
      } }, 'Continue with Google');
      content.append(google,
        h('div', { class: 'auth-divider' }, h('span', {}, 'OR')));
    }

    const error = h('p', { class: 'field-err auth-error', role: 'alert', 'aria-live': 'polite' });
    const form = h('form', { class: 'auth-form', onSubmit: async event => {
      event.preventDefault();
      error.textContent = '';
      const submit = form.querySelector('[type="submit"]');
      setBusy(form, true, 'Please wait…');
      try {
        if (mode === 'login') {
          await cloud.signIn(email.value.trim(), password.querySelector('input').value);
          if (cloud.profile) { track('login', { method: 'email' }); navigate('/account'); }
          else draw('complete');
        } else {
          const username = cleanUsername(usernameInput.value);
          if (!validUsername(username)) throw new Error('Username must contain 3–20 letters, numbers or underscores.');
          pendingUsername = username;
          if (mode === 'register') {
            const pass = password.querySelector('input').value;
            if (pass.length < 6) throw new Error('Password must be at least 6 characters.');
            if (pass !== confirmPassword.querySelector('input').value) throw new Error('Passwords do not match.');
            if (!terms.checked) throw new Error('Please accept the Terms and Privacy Policy.');
            track('sign_up', { method: 'email' });
            const result = await cloud.signUp(email.value.trim(), pass, username, username);
            if (result.verificationSent === false) {
              toast('Account created, but the verification email could not be sent. You can resend it from Account Settings.', 'err');
            } else if (result.verificationSent === true) {
              toast('Account created. Check your inbox for the verification email.');
            } else {
              toast('Your profile has been completed.');
            }
          } else {
            await cloud.createProfile(username, username);
            toast('Username saved successfully.');
          }
          navigate('/account');
        }
      } catch (e) {
        if (cloud.user && cloud.profileError) {
          // Profile load failed (transient): never route an existing user to
          // username creation, which could overwrite their profile.
          error.textContent = cloud.errText(e) + ' Your profile could not be loaded. Please retry — your account is safe.';
          setBusy(form, false, 'Please wait…');
        } else if (cloud.user && !cloud.profile && mode !== 'complete') {
          notice = cloud.errText(e) + ' Your account exists; choose an available username to finish setup.';
          pendingUsername = cleanUsername(usernameInput?.value || pendingUsername);
          draw('complete');
        } else {
          error.textContent = cloud.errText(e);
          setBusy(form, false, 'Please wait…');
        }
      }
    } });

    let email = null, usernameInput = null, password = null, confirmPassword = null, terms = null;
    if (mode === 'login' || mode === 'register') {
      email = h('input', { id: 'auth-email', class: 'auth-input', type: 'email', autocomplete: 'email', required: true, placeholder: 'you@example.com' });
      const emailHint = h('span', { class: 'auth-hint', id: 'email-hint' });
      email.addEventListener('blur', () => { emailHint.textContent = email.value && !email.checkValidity() ? 'Enter a valid email address.' : ''; });
      form.append(h('label', { class: 'f auth-label', for: 'auth-email' }, 'Email'), email, emailHint);
    }

    if (mode === 'register' || mode === 'complete') {
      usernameInput = h('input', { id: 'auth-username', class: 'auth-input', type: 'text', autocomplete: 'username', required: true, maxlength: 20, minlength: 3, value: pendingUsername, placeholder: 'e.g. Ujju', 'aria-describedby': 'username-state username-count' });
      const usernameState = h('span', { class: 'auth-hint', id: 'username-state', role: 'status', 'aria-live': 'polite' }, '3–20 characters · letters, numbers and underscores');
      const usernameCount = h('span', { class: 'auth-hint auth-count', id: 'username-count' }, '0/20');
      const usernameWrap = h('div', { class: 'auth-username-wrap' }, usernameInput, usernameCount);
      const updateAvailability = () => {
        const version = ++checkVersion;
        clearTimeout(checkTimer);
        const candidate = cleanUsername(usernameInput.value);
        usernameCount.textContent = candidate.length + '/20';
        usernameState.className = 'auth-hint';
        usernameInput.setAttribute('aria-invalid', 'false');
        if (!candidate) {
          usernameState.textContent = '3–20 characters · letters, numbers and underscores';
          return;
        }
        if (!validUsername(candidate)) {
          usernameState.textContent = 'Use 3–20 letters, numbers or underscores.';
          usernameState.classList.add('is-error');
          usernameInput.setAttribute('aria-invalid', 'true');
          return;
        }
        usernameState.textContent = 'Checking availability…';
        checkTimer = setTimeout(async () => {
          try {
            const available = await cloud.checkUsername(candidate);
            if (version !== checkVersion || candidate !== cleanUsername(usernameInput.value)) return;
            usernameState.textContent = available ? 'Username available ✓' : 'Username already taken ✕';
            usernameState.classList.toggle('is-error', !available);
            usernameState.classList.toggle('is-success', available);
            usernameInput.setAttribute('aria-invalid', available ? 'false' : 'true');
          } catch (e) {
            if (version !== checkVersion) return;
            usernameState.textContent = 'Unable to check username. Please retry.';
            usernameState.classList.add('is-error');
            usernameInput.setAttribute('aria-invalid', 'true');
          }
        }, 320);
      };
      usernameInput.addEventListener('input', updateAvailability);
      usernameInput.addEventListener('blur', updateAvailability);
      updateAvailability();
      form.append(h('label', { class: 'f auth-label', for: 'auth-username' }, 'Username'),
        usernameWrap, usernameState);
    }

    if (mode === 'login' || mode === 'register') {
      const passId = mode === 'login' ? 'auth-password' : 'auth-new-password';
      password = passwordField(passId, 'Password', mode === 'login' ? 'current-password' : 'new-password');
      form.append(h('label', { class: 'f auth-label', for: passId }, 'Password'), password);
      if (mode === 'register') {
        confirmPassword = passwordField('auth-confirm-password', 'Confirm password', 'new-password');
        form.append(h('span', { class: 'auth-hint' }, 'Use at least 6 characters.' ),
          h('label', { class: 'f auth-label', for: 'auth-confirm-password' }, 'Confirm password'),
          confirmPassword);
        terms = h('input', { id: 'auth-terms', type: 'checkbox', required: true });
        form.append(h('label', { class: 'auth-terms', for: 'auth-terms' },
          terms, h('span', {}, 'I accept the ',
            h('a', { href: 'terms-of-service.html', target: '_blank', rel: 'noopener' }, 'Terms'),
            ' and ',
            h('a', { href: 'privacy-policy.html', target: '_blank', rel: 'noopener' }, 'Privacy Policy'))));
      } else {
        form.append(h('div', { class: 'auth-forgot-row' },
          h('a', { href: '#', onClick: e => { e.preventDefault(); forgotPassword(email.value); } }, 'Forgot password?')));
      }
    }

    form.append(error);
    const submitLabel = mode === 'login' ? 'Sign In' : mode === 'register' ? 'Create Account' : 'Save Username';
    const submit = h('button', { type: 'submit', class: 'btn primary auth-submit' }, submitLabel);
    submit.dataset.label = submitLabel;
    form.append(submit);
    content.append(form);

    if (mode !== 'complete') {
      content.append(h('p', { class: 'auth-switch' },
        mode === 'login' ? 'New to Typing Panda? ' : 'Already have an account? ',
        h('a', { href: '#', onClick: e => { e.preventDefault(); notice = ''; draw(mode === 'login' ? 'register' : 'login'); } },
          mode === 'login' ? 'Create Account' : 'Sign In')));
    }
    content.append(h('a', { class: 'auth-practice-link', href: '#/' }, 'Continue as Guest'));
  }

  function forgotPassword(prefill) {
    const input = h('input', { type: 'email', class: 'auth-input', value: prefill || '', placeholder: 'you@example.com', autocomplete: 'email', required: true });
    const error = h('p', { class: 'field-err', role: 'alert' });
    openModal({ title: 'Reset password', content: h('div', {}, h('p', { class: 'muted' }, 'We will send a secure password-reset link to your email address.'), input, error), actions: [
      { label: 'Cancel' },
      { label: 'Send reset link', kind: 'primary', onClick: async () => {
        if (!input.checkValidity()) { error.textContent = 'Enter a valid email address.'; return false; }
        try { await cloud.reset(input.value.trim()); toast('Password reset email sent. Check your inbox and spam folder.'); }
        catch (e) { error.textContent = cloud.errText(e); return false; }
      } }
    ] });
  }

  draw();
}
