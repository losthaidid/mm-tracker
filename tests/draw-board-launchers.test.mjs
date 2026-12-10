import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';

const source = readFileSync(new URL('../draw-board-launchers.js', import.meta.url), 'utf8');
const ids = ['draw', 'notes', 'tasks', 'start-work'];
const storageKey = id => 'workhub.launcher:owner:' + id;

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
  window.requestAnimationFrame = callback => frames.push(callback);
  for (const [id, point] of Object.entries(preferred))
    window.localStorage.setItem(storageKey(id), JSON.stringify(point));
  Object.defineProperties(window.HTMLButtonElement.prototype, {
    offsetWidth: { get() { return this.hidden ? 0 : 56; } },
    offsetHeight: { get() { return this.offsetWidth; } },
    offsetLeft: { get() { return parseFloat(this.style.left || window.innerWidth - 72); } },
    offsetTop: {
      get() {
        return parseFloat(
          this.style.top || window.innerHeight - 72 - 64 * +this.style.getPropertyValue('--launcher-index')
        );
      },
    },
  });
  window.eval(source);
  const launcher = window.WorkHubDrawLaunchers.install({
    owner: () => 'owner',
    draw,
    shortcuts: ids.slice(1).map(id => ({
      id, label: id, icon: '', allowed: () => true, open() {},
    })),
  });
  launcher.sync();
  function resize(width, height) {
    window.innerWidth = width;
    window.innerHeight = height;
    window.dispatchEvent(new window.Event('resize'));
    while (frames.length) frames.shift()();
  }
  return {
    resize,
    placements: () => Object.fromEntries(
      [...document.querySelectorAll('button')].map(button => [
        button.dataset.shortcut || 'draw', [button.offsetLeft, button.offsetTop],
      ])
    ),
    saved: () => Object.fromEntries(ids.map(id => [id, JSON.parse(window.localStorage.getItem(storageKey(id)))])),
    keyboardMove(id, key) {
      const button = id === 'draw' ? draw : document.querySelector('[data-shortcut="' + id + '"]');
      button.dispatchEvent(new window.KeyboardEvent('keydown', { altKey: true, key }));
    },
  };
}

function checkFit(placements, width, height) {
  const points = Object.values(placements);
  assert.equal(points.length, 4);
  for (const [i, [x, y]] of points.entries()) {
    assert.ok(x >= 0 && y >= 0 && x + 56 <= width && y + 56 <= height);
    for (const [otherX, otherY] of points.slice(i + 1))
      assert.ok(Math.abs(x - otherX) >= 56 || Math.abs(y - otherY) >= 56);
  }
}

test('floating shortcuts restore independently after sharing a clamped corner', t => {
  const preferred = { draw: [1840, 1000], notes: [1840, 928], tasks: [1770, 1000], 'start-work': [1770, 928] };
  const board = install(t, preferred);
  board.resize(960, 660);
  checkFit(board.placements(), 960, 660);
  assert.deepEqual(board.saved(), preferred);
  board.resize(1920, 1080);
  assert.deepEqual(board.placements(), preferred);
});

test('floating shortcut keyboard moves keep neighboring shortcuts clear', t => {
  const preferred = { draw: [320, 360], notes: [384, 360] };
  const board = install(t, preferred);
  board.resize(800, 600);
  const before = board.placements();
  board.keyboardMove('draw', 'ArrowRight');
  checkFit(board.placements(), 800, 600);
  assert.deepEqual(board.placements().notes, before.notes);
  board.keyboardMove('draw', 'ArrowDown');
  assert.equal(board.placements().draw[1], before.draw[1] + 16);
  assert.deepEqual(board.saved().draw, board.placements().draw);
});
