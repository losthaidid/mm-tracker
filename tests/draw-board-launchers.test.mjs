import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';

const source = readFileSync(new URL('../draw-board-launchers.js', import.meta.url), 'utf8');
const prefix = 'workhub.launcher:owner:';

function install(t, preferred) {
  const dom = new JSDOM('<button id="drawBoardLauncher"></button>', {
    url: 'https://workhub.test/',
    runScripts: 'outside-only',
  });
  const { window } = dom;
  const { document } = window;
  t.after(() => window.close());
  const draw = document.querySelector('#drawBoardLauncher');
  const frames = [];
  const opened = [];
  window.requestAnimationFrame = callback => frames.push(callback);
  for (const [id, point] of Object.entries(preferred))
    window.localStorage.setItem(prefix + id, JSON.stringify(point));

  window.eval(source);
  const launcher = window.WorkHubDrawLaunchers.install({
    owner: () => 'owner',
    draw,
    shortcuts: ['notes', 'tasks', 'start-work'].map(id => ({
      id, label: id, icon: '', allowed: () => true, open: () => opened.push(id),
    })),
  });
  const dock = document.querySelector('.db-floating-dock');
  const panel = document.querySelector('#workHubShortcutPanel');
  const { trigger } = launcher;
  dock.getBoundingClientRect = () => {
    const left = parseFloat(dock.style.left || window.innerWidth - 72);
    const top = parseFloat(dock.style.top || window.innerHeight - 72);
    return { left, top, width: 56, height: 56, right: left + 56, bottom: top + 56 };
  };
  Object.defineProperties(panel, {
    offsetWidth: { value: 130 },
    offsetHeight: { value: 130 },
  });

  launcher.sync();
  function resize(width, height) {
    window.innerWidth = width;
    window.innerHeight = height;
    window.dispatchEvent(new window.Event('resize'));
    while (frames.length) frames.shift()();
  }
  return {
    resize, trigger, dock, panel, opened,
    placement: () => {
      const { left, top } = dock.getBoundingClientRect();
      return [left, top];
    },
    saved: id => JSON.parse(window.localStorage.getItem(prefix + id)),
    key: (key, altKey) => trigger.dispatchEvent(new window.KeyboardEvent('keydown', {
      bubbles: true, key, altKey,
    })),
    privacy() {
      document.body.classList.add('hub-private');
      launcher.sync();
    },
  };
}

test('the dock uses the former Draw Board position and restores it when there is room', t => {
  const preferred = [1840, 1000];
  const board = install(t, { draw: preferred, tasks: [55, 160] });
  board.resize(960, 660);
  assert.deepEqual(board.placement(), [904, 604]);
  assert.equal(board.saved('dock'), null);
  board.resize(1920, 1080);
  assert.deepEqual(board.placement(), preferred);
  assert.deepEqual(board.saved('draw'), preferred);
});

test('moving the dock saves one position and the expanded panel fits the window', t => {
  const board = install(t, { dock: [320, 360] });
  board.resize(400, 440);
  board.key('ArrowRight', true);
  assert.deepEqual(board.placement(), [336, 360]);
  assert.deepEqual(board.saved('dock'), [336, 360]);
  board.trigger.click();
  const x = 336 + parseFloat(board.panel.style.left);
  const y = 360 + parseFloat(board.panel.style.top);
  assert.ok(x >= 0 && x + 130 <= 400 && y >= 0 && y + 130 <= 440);
});

test('one disclosure opens all permitted shortcuts and closes on selection or Escape', t => {
  const board = install(t, {});
  board.resize(960, 660);
  assert.equal(board.panel.hidden, true);
  board.trigger.click();
  assert.equal(board.trigger.getAttribute('aria-expanded'), 'true');
  assert.equal(board.panel.querySelectorAll('button:not([hidden])').length, 4);
  board.panel.querySelector('[data-shortcut=tasks]').click();
  assert.deepEqual(board.opened, ['tasks']);
  assert.equal(board.trigger.getAttribute('aria-expanded'), 'false');
  board.trigger.click();
  board.key('Escape');
  assert.equal(board.panel.hidden, true);
  board.trigger.click();
  board.privacy();
  assert.equal(board.dock.hidden, true);
  assert.equal(board.panel.hidden, true);
});
