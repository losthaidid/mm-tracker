import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';

const read = name => readFileSync(new URL('../' + name, import.meta.url), 'utf8');
const html = read('index.html');
const session = { user: { id: 'test-user' } };
const settle = () => new Promise(resolve => setImmediate(resolve));

function boot(t, path = '') {
  const dom = new JSDOM(html, {
    url: 'https://workhub.test/mm-tracker/' + path,
    runScripts: 'outside-only',
  });
  const { window } = dom;
  const { document } = window;
  t.after(() => window.close());
  const assets = [];
  let authEvent, handedOff, clients = 0;
  const client = {
    auth: {
      getSession: async () => ({ data: { session: null } }),
      onAuthStateChange(callback) {
        authEvent = callback;
        return { data: { subscription: { unsubscribe: () => (authEvent = null) } } };
      },
      signInWithPassword: async () => {
        authEvent('SIGNED_IN', session);
        return { data: { session } };
      },
    },
  };
  window.MMTrackerSupabase = { createClient: () => (++clients, client) };
  const append = document.head.append.bind(document.head);
  document.head.append = element => {
    append(element);
    assets.push(element);
    queueMicrotask(() => {
      if (element.getAttribute('src')?.startsWith('./app.js?'))
        handedOff = window.WorkHubWorkspaceLoader.takeCloud();
      element.dispatchEvent(new window.Event('load'));
    });
  };
  window.eval(read('startup.js'));
  window.eval(read('cloud-auth.js'));
  window.eval(read('workspace-loader.js'));
  return {
    window,
    document,
    assets,
    emit: (...args) => authEvent(...args),
    handoff: () => handedOff,
    client,
    clients: () => clients,
  };
}

test('signed-out startup leaves workspace assets idle until sign-in and hands off one client', async t => {
  const { window, document, assets, handoff, client, clients } = boot(t);
  await settle();
  const page = document.documentElement;
  assert.equal(page.hasAttribute('data-workhub-startup'), false);
  assert.equal(page.hasAttribute('data-workhub-signin'), true);
  assert.equal(assets.length, 0);
  document.getElementById('cloudPassword').value = 'fixture-password';
  document
    .getElementById('cloudAuthForm')
    .dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
  await settle();
  const scripts = assets.filter(asset => asset.localName === 'script');
  assert.ok(scripts.slice(0, -1).every(asset => asset.async === false));
  assert.match(scripts.at(-1).getAttribute('src'), /^\.\/app\.js\?/);
  assert.equal(scripts.filter(asset => asset.getAttribute('src').startsWith('./app.js?')).length, 1);
  assert.equal(scripts.some(asset => asset.getAttribute('src').includes('pattern-characters')), false);
  assert.equal(handoff().client, client);
  assert.equal(clients(), 1);
  assert.equal(document.getElementById('cloudPassword').value, '');
});

test('recovery links start opening the workspace and preserve the SDK recovery event', async t => {
  const { document, emit, handoff } = boot(t, '?code=fixture');
  emit('PASSWORD_RECOVERY', session);
  await settle();
  assert.equal(document.documentElement.hasAttribute('data-workhub-signin'), false);
  assert.equal(handoff().recoveryUser, session.user.id);
});
