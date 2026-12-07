import assert from 'node:assert/strict';
import { test } from 'node:test';

globalThis.window = globalThis;
await import('../rehearsal-engine.js');
await import('../process-image-engine.js');

const I = globalThis.WorkHubProcessImageEngine;
const R = globalThis.WorkHubRehearsalEngine;

function diagram() {
  const width = 440, height = 390;
  const pixels = new Uint8Array(width * height).fill(255);
  function line([x, y], [tx, ty]) {
    const count = Math.max(Math.abs(tx - x), Math.abs(ty - y));
    for (let step = 0; step <= count; step++) {
      const a = Math.round(x + (tx - x) * step / count);
      const b = Math.round(y + (ty - y) * step / count);
      pixels[b * width + a] = 0;
    }
  }
  const path = points => points.slice(1).forEach((point, i) => line(points[i], point));
  const rectangle = (x, y, w, h) => path([[x,y], [x+w,y], [x+w,y+h], [x,y+h], [x,y]]);
  const arrow = (x, y, dx, dy) => {
    for (let n = 1; n <= 5; n++) {
      const r = Math.round(n * 0.65);
      line([x-dx*n-dy*r, y-dy*n-dx*r], [x-dx*n+dy*r, y-dy*n+dx*r]);
    }
  };
  rectangle(106, 25, 80, 31);
  rectangle(106, 106, 80, 41);
  path([[146,188], [189,216], [146,244], [103,216], [146,188]]);
  rectangle(276, 195, 83, 42);
  rectangle(106, 302, 80, 32);
  path([[146,56],[146,105]]);
  arrow(146,105,0,1);
  path([[146,147],[146,187]]);
  arrow(146,187,0,1);
  path([[146,244],[146,301]]);
  arrow(146,301,0,1);
  path([[189,216],[275,216]]);
  arrow(275,216,1,0);
  path([[316,195],[316,126],[187,126]]);
  arrow(187,126,-1,0);
  return {width,height,pixels};
}

test('shape and arrow tracing keeps a correction loop and a forward branch', () => {
  const layout = I.inspect(diagram());
  assert.equal(layout.boxes.length, 5);
  assert.equal(layout.boxes[2].type, 'decision');
  const model = I.draftFromReadings(layout, {
    name: 'Receiving and correction',
    steps: ['Start', 'Post goods receipt\nT-Code: MGO', 'GR correct?', 'Post cancellation of GR\nT-Code: MGO', 'End'].map(text => ({text,confidence:98})),
    lanes: [], notes: {1:['Movement Type 501\nSLoc BR01']}, labels: [],
  });
  const branch = model.edges.filter(edge => edge.from === '3');
  assert.deepEqual(new Map(branch.map(edge => [edge.to, edge.label])), new Map([['4','No'],['5','Yes']]));
  assert.ok(model.edges.some(edge => edge.from === '4' && edge.to === '2'));
  assert.equal(model.steps[1].tcode, 'MIGO');
  assert.match(model.steps[1].notes, /501/);
  let id = 0;
  const process = I.build(model, R, {uid:() => 'node-' + (++id),at:'2026-12-07T00:00:00.000Z'});
  const decision = process.steps[2];
  assert.deepEqual(decision.decision.answers.map(row => row.label), ['Yes','No']);
  assert.equal(process.steps[3].next, process.steps[1].id);
  assert.deepEqual(R.plan(process, process.scenarios[0]).entries.map(entry=>entry.id), [0,1,2,4].map(i=>process.steps[i].id));
});

test('review preserves multi-code references and joins a lettered connector pair', () => {
  const boxes = [
    {x:0,y:0,w:50,h:20,type:'task'},
    {x:20,y:40,w:75,h:46,type:'task'},
    {x:55,y:105,w:20,h:20,type:'task'},
    {x:195,y:60,w:20,h:20,type:'task'},
    {x:195,y:110,w:50,h:20,type:'task'},
  ];
  const model = I.draftFromReadings({boxes,frame:{lanes:[]},edges:[{source:0,target:1},{source:1,target:2},{source:3,target:4}]}, {
    name:'Procurement', lanes:[], notes:{}, labels:[],
    steps:['Start','F.2.4.1.090\nApprove PO\nT-Code: ME28 /\nME29N','A','A','End'].map(text=>({text,confidence:96})),
  });
  assert.equal(model.steps.length,3);
  assert.equal(model.steps[1].tcode,'ME28 / ME29N');
  assert.match(model.steps[1].notes,/F\.2\.4\.1\.090/);
  assert.ok(model.edges.some(row=>row.from==='2'&&row.to==='5'));
  assert.deepEqual(I.review(model),[]);
});

test('high-resolution text-line recognition keeps references and codes separate from cleaned step titles', () => {
  const boxes = Array.from({length:3}, (_,i)=>({x:40,y:80+i*65,w:84,h:42,type:'task'}));
  const model = I.draftFromReadings({boxes,frame:{lanes:[{top:0,bottom:300}]},edges:[{source:0,target:1},{source:1,target:2}]}, {
    name:'Receiving', lanes:['Wareh ouse/ Requestor'], notes:{}, labels:[],
    steps:[
      {text:'.25.7.020\nPostGoed Receipt\nFor Poduction\nT-Code:MIGO', confidence:96, precise:true},
      {text:'F2.4.1.090\nApprovePO\nT-Code:ME28 /\nME29N', confidence:99, precise:true},
      {text:'F2.5.13.020\nCekStockAwilbilit,\nT-Code: MBS2', confidence:93, precise:true},
    ],
  });
  assert.deepEqual(model.steps.map(step=>[step.title,step.tcode]), [
    ['Post Goods Receipt for Production','MIGO'], ['Approve PO','ME28 / ME29N'], ['Check Stock Availability','MB52'],
  ]);
  assert.ok(model.steps.every(step=>step.owner==='Warehouse / Requestor'));
  assert.match(model.steps[0].notes,/25\.7\.020/);
  assert.match(model.steps[2].recognizedText,/MBS2/);
  assert.ok(model.steps[2].checks.length);
});
