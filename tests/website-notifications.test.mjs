import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';

const source = readFileSync(new URL('../website-notifications.js', import.meta.url), 'utf8');

test('Shared notifications follow nested dialogs and return to the page without popover support', async t => {
  const { window } = new JSDOM(
    '<dialog id="editor"><input id="draft" value="Keep editing"></dialog>' +
      '<dialog id="confirmation"><button>Cancel</button></dialog>' +
      '<div id="toast" role="status" aria-live="polite" hidden></div>',
    { runScripts: 'outside-only' }
  );
  t.after(() => window.close());
  const { document } = window;
  Object.defineProperty(window.HTMLElement.prototype, 'showPopover', { value: undefined });
  let expire;
  window.setTimeout = callback => { expire = callback; };
  window.eval(source);

  const editor = document.getElementById('editor');
  const confirmation = document.getElementById('confirmation');
  const draft = document.getElementById('draft');
  const toast = document.getElementById('toast');
  editor.open = true;
  draft.focus();
  window.WorkHubNotifications.show('Choose an empty range.', true);
  assert.equal(toast.parentElement, editor);
  assert.equal(toast.hidden, false);
  assert.equal(toast.getAttribute('aria-live'), 'assertive');
  assert.equal(document.activeElement, draft);
  assert.equal(draft.value, 'Keep editing');

  confirmation.open = true;
  await Promise.resolve();
  assert.equal(toast.parentElement, confirmation);
  window.WorkHubNotifications.show('Review the details.', true);
  confirmation.remove();
  await Promise.resolve();
  assert.equal(toast.parentElement, editor);
  assert.equal(toast.textContent, 'Review the details.');

  editor.open = false;
  await Promise.resolve();
  assert.equal(toast.parentElement, document.body);
  window.WorkHubNotifications.show('Saved.');
  assert.equal(toast.getAttribute('aria-live'), 'polite');
  expire();
  assert.equal(toast.hidden, true);
});
