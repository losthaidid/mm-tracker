import assert from 'node:assert/strict';
import { test } from 'node:test';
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
