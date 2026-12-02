/* Open sign-in before downloading the signed-in workspace. */
(function (root) {
  'use strict';
  const doc = root.document,
    page = doc.documentElement,
    $ = id => doc.getElementById(id),
    auth = root.WorkHubCloudAuth;
  const config = JSON.parse($('cloudConfig')?.textContent || 'null');
  const client = config && auth.createClient(config);
  let loading,
    subscription,
    unbind,
    handedOff = false,
    recoveryUser = '';

  function loadAsset(item) {
    const tag = doc.createElement(item.localName);
    // Classic scripts still execute in document order while their downloads overlap.
    if (item.localName === 'script') tag.async = false;
    for (const { name, value } of item.attributes) tag.setAttribute(name, value);
    return new Promise((resolve, reject) => {
      tag.onload = resolve;
      tag.onerror = () =>
        reject(Error('WorkHub could not finish downloading. Reload to try again.'));
      doc.head.append(tag);
    });
  }
  function openWorkspace() {
    if (loading) return loading;
    $('cloudAuthMessage').textContent = 'Opening your workspace…';
    const styles = [...$('workspaceStyles').content.querySelectorAll('link')];
    const scripts = [...$('workspaceScripts').content.querySelectorAll('script')];
    const app = scripts.pop();
    const preload = doc.createElement('link');
    preload.rel = 'preload';
    preload.as = 'script';
    preload.href = app.getAttribute('src');
    doc.head.append(preload);
    loading = Promise.all([...styles, ...scripts].map(loadAsset))
      .then(() => loadAsset(app))
      .then(() => {
        if (config && !handedOff) throw Error('WorkHub could not start. Reload to try again.');
      })
      .catch(error => {
        $('cloudAuthMessage').textContent = error.message;
        $('cloudStartReload').hidden = false;
      });
    return loading;
  }

  function showSignIn(message = '') {
    if (loading || page.hasAttribute('data-workhub-signin')) return;
    page.setAttribute('data-workhub-signin', '');
    $('cloudAuthMessage').textContent = message;
    root.WorkHubStartup?.finish({ ready: true });
    if (!client) {
      $('cloudStartReload').hidden = false;
      return;
    }
    const unbindSignIn = auth.bindSignIn(client, openWorkspace);
    const modal = $('modal'),
      forgot = $('cloudGate').querySelector('[data-action="cloud-forgot-password"]');
    function openReset() {
      $('modalTitle').textContent = 'Reset your password';
      $('modalBody').innerHTML = auth.resetForm();
      $('passwordResetEmail').value = $('cloudEmail').value.trim();
      if (!modal.open) modal.showModal();
    }
    function closeReset(event) {
      if (event.target.closest('[data-action="cancel"], #closeModal')) modal.close();
    }
    function submitReset(event) {
      if (event.target.id !== 'passwordResetRequestForm') return;
      event.preventDefault();
      void auth.sendReset(client, event.target);
    }
    forgot.addEventListener('click', openReset);
    modal.addEventListener('click', closeReset);
    modal.addEventListener('submit', submitReset);
    unbind = () => {
      unbindSignIn();
      if (modal.open) modal.close();
      forgot.removeEventListener('click', openReset);
      modal.removeEventListener('click', closeReset);
      modal.removeEventListener('submit', submitReset);
    };
  }

  // Keep a single client across the transition. Auth callbacks never await SDK work.
  root.WorkHubWorkspaceLoader = {
    takeCloud() {
      handedOff = true;
      unbind?.();
      subscription?.unsubscribe();
      page.removeAttribute('data-workhub-signin');
      $('cloudAuthMessage').textContent = '';
      $('cloudStartReload').hidden = true;
      return { client, recoveryUser };
    },
  };
  if (!config) {
    void openWorkspace();
  } else if (!client) {
    showSignIn('Cloud sign-in could not load. Reload to try again.');
  } else {
    subscription = client.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY') recoveryUser = session?.user?.id || '';
      else if (event === 'SIGNED_OUT') recoveryUser = '';
      if (session?.user && ['INITIAL_SESSION', 'SIGNED_IN', 'PASSWORD_RECOVERY'].includes(event))
        void openWorkspace();
    }).data.subscription;

    // A stored session only starts asset downloads early. App access still comes from Supabase.
    let returning = false;
    try {
      returning = !!JSON.parse(root.localStorage.getItem('mm-tracker.auth.v1:' + config.project))
        ?.user;
    } catch {}
    const query = new URLSearchParams(root.location.search),
      hash = new URLSearchParams(root.location.hash.slice(1));
    if (returning || query.has('code') || hash.has('access_token') || hash.has('error')) {
      void openWorkspace();
    } else {
      const timer = root.setTimeout(() => showSignIn('Sign-in is taking longer than usual.'), 8000);
      client.auth.getSession().then(
        ({ data, error }) => {
          root.clearTimeout(timer);
          if (data?.session?.user) void openWorkspace();
          else showSignIn(error ? 'Could not verify your session. Sign in to continue.' : '');
        },
        () => {
          root.clearTimeout(timer);
          showSignIn('Could not verify your session. Sign in to continue.');
        }
      );
    }
  }
})(window);
