import assert from 'node:assert/strict';
import { test } from 'node:test';
import '../calculator-engine.js';
import '../draw-board-engine.js';
import '../draw-board-handwriting.js';

const E = globalThis.WorkHubDrawEngine;
const H = globalThis.WorkHubDrawHandwriting;
const style = { color: '#172d38', size: 5 };
test('phone pad and display use the same world point after a pan and zoom', () => {
  const camera = E.navigate(E.home, [500,312.5], [610,355], 1.5);
  assert.deepEqual(E.world([610,355], camera), [500,312.5]);
  const pad = { left: 20, top: 84, width: 320, height: 200 };
  const display = { left: 30, top: 110, width: 960, height: 600 };
  assert.deepEqual(
    E.world(E.local(180,184,pad),camera),
    E.world(E.local(510,410,display),camera)
  );
});

test('smart shapes regularize a circle and rectangle while leaving an open sketch in ink', () => {
  const points=Array.from({length:41}, (_,i)=>[
    360+101*Math.cos(i*Math.PI/20), 210+96*Math.sin(i*Math.PI/20)
  ]);
  const circle=E.cleanShape(points,style);
  assert.equal(circle.kind,'ellipse');
  assert.equal(circle.rx,circle.ry);
  assert.ok(Math.abs(circle.cx-360)<1);
  assert.ok(Math.abs(circle.cy-210)<1);
  const box=E.cleanShape([[20,20],[55,21],[100,20],[100,90],[20,90],[20,20]],style);
  assert.deepEqual(box.points,[[20,20],[100,20],[100,90],[20,90]]);
  assert.equal(E.cleanShape([[20,20],[50,50],[95,95]],style).kind,'line');
  assert.equal(E.cleanShape([[20,20],[50,40],[95,21]],style).kind,'stroke');
  const arrow = E.cleanShape([[10,50],[60,50],[115,50],[91,32],[115,50],[90,69]], style);
  assert.equal(arrow.kind,'ink');
  assert.equal(arrow.paths.length,2);
});

test('recognition combines multiple strokes and preserves spacing for printed text', () => {
  const letter = (positions, offset) => positions.split('/').map(stroke=>
    stroke.split(' ').map(pair=>[offset+Number(pair[0])*5, Number(pair[1])*5]));
  const k=letter('00 09/90 04 99',0);
  assert.equal(H.recognize(k),'K');
  const h=letter('00 09/90 99/04 94',0);
  const i=letter('00 90/50 59/09 99',55);
  assert.equal(H.recognize([...h,...i, ...letter('00 09/90 04 99',130)]),'HI K');
});

test('large and tall canvases preserve square geometry and share their center', () => {
  const wide = { width: 1600, height: 750, left: 0, top: 0 };
  const tall = { width: 400, height: 600, left: 12, top: 24 };
  assert.deepEqual(E.viewport(wide), { scale: 1.2, left: 200, top: 0 });
  assert.deepEqual(E.local(800, 375, wide), [500, 312.5]);
  assert.deepEqual(E.local(212, 324, tall), [500, 312.5]);
});

test('text inside a later circle can be selected, moved and resized independently', () => {
  const text = { ...style, kind: 'text', text: 'Total', x: 90, y: 95, w: 35, h: 14 };
  const circle = { ...style, kind: 'ellipse', cx: 100, cy: 100, rx: 80, ry: 80 };
  const objects = new Map([['text', text], ['circle', circle]]);
  assert.equal(E.hitObject(objects, [100, 100], 3), 'text');
  assert.equal(E.hitObject(objects, [70, 120], 3), 'circle');
  assert.equal(E.hitObject(objects, [20, 100], 3), 'circle');
  assert.equal(E.hitObject(objects, [0, 100], 3), undefined);
  const box = E.selectionBounds(text);
  const moved = E.transform(text, box, E.reshape(box, [30, -15], -1));
  assert.deepEqual(moved, { ...text, x: 120, y: 80 });
  const circleBounds = E.selectionBounds(circle);
  const resized = E.transform(circle, circleBounds, E.reshape(circleBounds, [-40, -20], 0));
  assert.deepEqual([resized.cx, resized.cy, resized.rx, resized.ry], [80, 90, 100, 90]);
  assert.equal(resized.cx + resized.rx, circle.cx + circle.rx);
  assert.equal(resized.cy + resized.ry, circle.cy + circle.ry);
  const line = { ...style, kind: 'line', points: [[12, 10], [12, 50]] };
  const lineBounds = E.selectionBounds(line);
  assert.ok(E.valid(E.transform(line, lineBounds, E.reshape(lineBounds, [0, 30], 2))));
});

test('board math uses operator precedence and accepts grouped expressions', () => {
  for (const [formula, expected] of [['(8 + 4) / 3', '4'], ['20 - 3 × 4 + 1', '9'], ['{10 + [4 - 2]} ÷ 3', '4'], ['-1.5 * 2', '-3']])
    assert.equal(E.arithmetic(formula).result, expected);
  assert.ok(E.arithmetic('4 / 0').error);
  assert.ok(E.arithmetic('(8 + 4]').error);
  assert.equal(E.arithmetic('text'), null);
});
