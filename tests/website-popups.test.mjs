import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';

const scripts = ['website-dialogs.js', 'website-popups.js'].map(file =>
  readFileSync(new URL('../' + file, import.meta.url), 'utf8')
);

function setup(t) {
  const dom = new JSDOM('<body><button id="page">Page action</button></body>', {
    runScripts: 'outside-only',
  });
  t.after(() => dom.window.close());
  const w = dom.window;
  const d = w.document;
  w.HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
    this.getBoundingClientRect = () => ({ left: 30, right: 200, top: 30, bottom: 200 });
  };
  w.HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
  for (const script of scripts) w.eval(script);
  const settle = () => new Promise(resolve => setImmediate(resolve));
  async function show(body = '') {
    const dialog = d.createElement('dialog');
    dialog.innerHTML = body;
    d.body.append(dialog);
    dialog.showModal();
    await settle();
    return dialog;
  }
  function click(target, start = 5, end = start) {
    for (const [type, x] of [['pointerdown', start], ['pointerup', end], ['click', end]])
      target.dispatchEvent(new w.MouseEvent(type, { bubbles: true, clientX: x, clientY: x }));
  }
  return { d, w, settle, show, click, confirmation: () => d.querySelector('#workhubConfirm') };
}

test('outside dismissal requires a complete backdrop click and respects native cancel', async t => {
  const { show, click, settle } = setup(t);
  const dialog = await show('<button>Inside</button>');
  click(dialog.firstElementChild);
  click(dialog, 50);
  click(dialog, 50, 5);
  click(dialog, 5, 50);
  assert.equal(dialog.open, true);
  dialog.addEventListener('cancel', event => event.preventDefault(), { once: true });
  click(dialog);
  await settle();
  assert.equal(dialog.open, true);
  click(dialog);
  assert.equal(dialog.open, false);
});

test('only the top popup closes and a backdrop click cancels confirmations', async t => {
  const { w, show, click, confirmation, settle } = setup(t);
  const first = await show();
  const second = await show();
  const result = w.WorkHubDialogs.confirm('Delete this note?');
  await settle();
  click(confirmation());
  assert.equal(await result, false);
  assert.equal(first.open, true);
  assert.equal(second.open, true);
  click(second);
  assert.equal(second.open, false);
  assert.equal(first.open, true);
});

test('dirty fields survive Keep editing and close only after Discard changes', async t => {
  const { d, show, click, confirmation, settle } = setup(t);
  const dialog = await show('<form id="entry"><textarea name="description">Original</textarea></form>');
  dialog.querySelector('textarea').value = 'New text';
  dialog.querySelector('textarea').focus();
  click(dialog);
  assert.equal(confirmation().querySelector('h2').textContent, 'Discard unsaved changes?');
  confirmation().querySelector('[data-wh-choice=cancel]').click();
  await settle();
  assert.equal(dialog.open, true);
  assert.equal(dialog.querySelector('textarea').value, 'New text');
  assert.equal(d.activeElement, dialog.querySelector('textarea'));
  click(dialog);
  confirmation().querySelector('form').dispatchEvent(new d.defaultView.Event('submit', {
    bubbles: true, cancelable: true,
  }));
  await settle();
  assert.equal(dialog.open, false);
});

test('shared modal retains draft status across an editor rebuild', async t => {
  const { w, show, click, confirmation, settle } = setup(t);
  const dialog = await show('<form id="entry" data-id="record"><input name="title" value="Original"></form>');
  dialog.querySelector('input').value = 'Changed';
  const previous = w.WorkHubPopups.capture(dialog);
  dialog.innerHTML = '<form id="entry" data-id="record"><input name="title" value="Changed"></form>';
  w.WorkHubPopups.refresh(dialog, previous);
  await settle();
  click(dialog);
  assert.ok(confirmation());
  confirmation().querySelector('[data-wh-choice=cancel]').click();
  await settle();
  const current = w.WorkHubPopups.capture(dialog);
  dialog.innerHTML = '<form id="entry" data-id="different"><input name="title" value="Fresh"></form>';
  w.WorkHubPopups.refresh(dialog, current);
  await settle();
  click(dialog);
  assert.equal(confirmation(), null);
  assert.equal(dialog.open, false);
});

test('the companion menu dismisses when a page control is clicked', t => {
  const { d, click } = setup(t);
  const page = d.getElementById('page');
  let clicks = 0;
  page.addEventListener('click', () => clicks++);
  d.body.insertAdjacentHTML(
    'beforeend',
    '<button id="hubPet">Momo</button><aside id="hubMomoMenu"><button>Inside Momo</button></aside>'
  );
  const menu = d.getElementById('hubMomoMenu');
  click(menu.querySelector('button'));
  click(d.getElementById('hubPet'));
  assert.equal(menu.isConnected, true);
  click(page);
  assert.equal(menu.isConnected, false);
  assert.equal(clicks, 1);
});

test('a touch on blank page content dismisses the companion menu without a click', t => {
  const { d, w } = setup(t);
  d.body.insertAdjacentHTML('beforeend', '<p id="blank">Page content</p><aside id="hubMomoMenu"></aside>');
  const menu = d.getElementById('hubMomoMenu');
  const blank = d.getElementById('blank');
  function touch(target, type, x) {
    target.dispatchEvent(new w.PointerEvent(type, {
      bubbles: true, pointerType: 'touch', pointerId: 1, isPrimary: true, clientX: x, clientY: 30,
    }));
  }
  touch(menu, 'pointerdown', 30);
  touch(menu, 'pointerup', 30);
  assert.equal(menu.isConnected, true);
  touch(blank, 'pointerdown', 30);
  touch(blank, 'pointerup', 80);
  assert.equal(menu.isConnected, true);
  touch(blank, 'pointerdown', 30);
  touch(blank, 'pointerup', 31);
  assert.equal(menu.isConnected, false);
});
