/* Sign-in controls shared by the initial page and the full workspace. */
(function (root) {
  'use strict';
  const doc = root.document;
  const $ = id => doc.getElementById(id);

  function fetchWithTimeout(input, init = {}) {
    const controller = new AbortController(),
      timer = setTimeout(() => controller.abort(), 20000),
      abort = () => controller.abort();
    init.signal?.addEventListener('abort', abort, { once: true });
    if (init.signal?.aborted) controller.abort();
    return fetch(input, { ...init, signal: controller.signal }).finally(() => {
      clearTimeout(timer);
      init.signal?.removeEventListener('abort', abort);
    });
  }

  function createClient(config) {
    return root.MMTrackerSupabase?.createClient(config.url, config.publishableKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        storageKey: 'mm-tracker.auth.v1:' + config.project,
      },
      global: { fetch: fetchWithTimeout },
    });
  }

  function bindSignIn(client, openSession) {
    const form = $('cloudAuthForm'),
      mode = $('cloudAuthMode'),
      message = $('cloudAuthMessage'),
      password = $('cloudPassword'),
      requestName = $('cloudRequestName'),
      button = form.querySelector('button[type="submit"]');
    let active = true;

    function syncMode() {
      const request = mode.value === 'signup';
      $('cloudRequestFields').hidden = !request;
      requestName.required = request;
      $('cloudPasswordLabel').hidden = password.hidden = request;
      password.required = !request;
    }
    function changeMode() {
      syncMode();
      password.value = '';
      message.textContent = '';
    }
    async function submit(event) {
      event.preventDefault();
      if (button.disabled) return;
      const email = $('cloudEmail').value.trim(),
        signup = mode.value === 'signup';
      message.textContent = signup ? 'Sending your access request…' : 'Signing in…';
      button.disabled = mode.disabled = true;
      try {
        if (signup) {
          const { error } = await client.rpc('workhub_request_access', {
            p_email: email,
            p_name: requestName.value.trim(),
            p_reason: $('cloudRequestReason').value.trim(),
          });
          if (error) throw error;
          message.textContent =
            'Your request has been received. If approved, you will receive an invitation to finish account setup.';
          return;
        }
        const { data, error } = await client.auth.signInWithPassword({
          email,
          password: password.value,
        });
        if (error) throw error;
        password.value = '';
        if (data.session) {
          if (active) await openSession(data.session);
        } else
          message.textContent =
            'Check your email to confirm the tracker login, then return here and sign in.';
      } catch (err) {
        if (active) message.textContent = err.message || 'Sign-in failed.';
      } finally {
        if (active) button.disabled = mode.disabled = false;
      }
    }
    syncMode();
    button.disabled = mode.disabled = false;
    mode.addEventListener('change', changeMode);
    form.addEventListener('submit', submit);
    return () => {
      active = false;
      mode.removeEventListener('change', changeMode);
      form.removeEventListener('submit', submit);
    };
  }

  function resetForm() {
    return `<form id="passwordResetRequestForm"><p class="muted">Enter the email used for this tracker. Supabase will send a secure recovery link; no new account will be created.</p><label for="passwordResetEmail">Tracker email</label><input id="passwordResetEmail" name="email" type="email" autocomplete="username" required><p id="passwordResetMessage" class="hint" role="status" aria-live="polite"></p><div class="modal-actions"><button type="button" data-action="cancel">Cancel</button><button class="primary" type="submit">Send recovery email</button></div></form>`;
  }

  async function sendReset(client, form) {
    const message = form.querySelector('#passwordResetMessage'),
      button = form.querySelector('button[type="submit"]'),
      email = form.elements.namedItem('email');
    if (button.disabled) return;
    button.disabled = true;
    message.textContent = 'Sending recovery email…';
    try {
      const { error } = await client.auth.resetPasswordForEmail(email.value.trim(), {
        redirectTo: root.location.origin + root.location.pathname,
      });
      if (error) throw error;
      email.value = '';
      message.textContent =
        'If a tracker login exists for that email, a recovery link has been sent. Open it on this device to choose a new password.';
    } catch (err) {
      message.textContent =
        err.message || 'The recovery email could not be sent. Try again shortly.';
    } finally {
      button.disabled = false;
    }
  }

  root.WorkHubCloudAuth = { createClient, fetchWithTimeout, bindSignIn, resetForm, sendReset };
})(window);
