import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as lib from 'pdf-lib';
import '../calculator-engine.js';
import '../pdf-contents.js';

globalThis.window = globalThis;
await import('../schedule-engine.js');
await import('../session-split.js');

test('Calculator evaluates a worksheet with variables, units, functions and a linear equation', () => {
  const { calculate } = globalThis.WorkHubCalculatorEngine;
  const rows = calculate([
    '# One line per calculation',
    '(125 + 48) × 15%',
    '7h 45m − 1h 30m',
    'distance = 240 km',
    'rate = RM0.60/km to RM/km',
    'distance * rate',
    'solve(x * (1 + 20%) = 180, x)',
    '120 km / 2 h to km/h',
    'if(1 == 2, 2/0, sqrt(81))',
    'ans^2',
    '2 ^ 3 ^ 2',
    '-2 ^ 2',
  ].join('\n'));
  assert.deepEqual(rows.map(row => row.result), [
    '25.95', '6h 15m', '240 km', '0.6 RM/km', 'RM 144.00', '150', '60 km/h', '9', '81', '512', '-4',
  ]);
  assert.equal(rows[0].line, 2);
  assert.equal(rows[2].name, 'distance');
});

test('Calculator reports unit, domain and syntax errors while retaining valid earlier values', () => {
  const { calculate } = globalThis.WorkHubCalculatorEngine;
  const rows = calculate([
    'value = 120', 'value = 2/0', 'value + 15', '2 h + 3 cm', 'solve(x^2 = 25, x)',
    'process.exit()', 'sum(2, 4)', 'sin(30 deg)', 'toString(2)',
  ].join('\n'));
  assert.match(rows[1].error, /zero/);
  assert.equal(rows[2].result, '135');
  assert.match(rows[3].error, /units/);
  assert.match(rows[4].error, /linear/);
  assert.ok(rows[5].error);
  assert.equal(rows[6].result, '6');
  assert.equal(rows[7].result, '0.5');
  assert.match(rows[8].error, /Unknown function/);
});

test('Splitting saved time honours pauses, exact boundaries, and the original milliseconds', () => {
  const { splitIntervals } = globalThis.WorkHubSessionSplit;
  const time = value => '2026-11-18T' + value + 'Z';
  const session = {
    id: 'saved-work', title: 'First task', kind: 'custom',
    start: time('08:00:00.123'), end: time('09:50:00.123'), seconds: 5400,
    intervals: [
      { start: time('08:00:00.123'), end: time('09:00:00.123') },
      { start: time('09:20:00.123'), end: time('09:50:00.123') },
    ],
  };
  assert.deepEqual(splitIntervals(session, 1800), {
    first: [session.intervals[0]], second: [session.intervals[1]],
  });
  assert.deepEqual(splitIntervals(session, 2400), {
    first: [{ start: time('08:00:00.123'), end: time('08:50:00.123') }],
    second: [{ start: time('08:50:00.123'), end: time('09:00:00.123') }, session.intervals[1]],
  });
  assert.throws(() => splitIntervals(session, 5400), /smaller/);
  assert.throws(() => splitIntervals({ ...session, intervals: [] }, 1800), /match the actual/);
  assert.equal(splitIntervals({ ...session, seconds: 6600, intervals: [] }, 1800).second[0].start, time('09:20:00.123'));
});

test('PDF export preserves existing outlines and links entries to original page references', async () => {
  const { build } = globalThis.WorkHubPdfContents;
  const sample = await lib.PDFDocument.create();
  sample.addPage();
  sample.addPage();
  const original = await build(await sample.save(), [{ title: 'Existing · 設定', page: 1 }], false, { lib });
  const result = await build(original, [
    { title: 'Second source page', page: 2 }, { title: 'First source page', page: 1 },
  ], true, { lib });
  const pdf = await lib.PDFDocument.load(result);
  const n = lib.PDFName.of;
  const outline = pdf.catalog.lookup(n('Outlines'), lib.PDFDict);
  assert.equal(pdf.getPageCount(), 3);
  assert.equal(outline.lookup(n('Count'), lib.PDFNumber).asNumber(), 3);
  const first = outline.lookup(n('First'), lib.PDFDict);
  const next = first.lookup(n('Next'), lib.PDFDict);
  const last = next.lookup(n('Next'), lib.PDFDict);
  assert.equal(first.lookup(n('Title'), lib.PDFHexString).decodeText(), 'Existing · 設定');
  assert.equal(next.lookup(n('Title'), lib.PDFHexString).decodeText(), 'First source page');
  assert.equal(last.lookup(n('Title'), lib.PDFHexString).decodeText(), 'Second source page');
  assert.equal(String(last.lookup(n('Dest'), lib.PDFArray).get(0)), String(pdf.getPage(2).ref));
  const annotations = pdf.getPage(0).node.Annots();
  assert.equal(annotations.size(), 2);
  for (const i of [0, 1]) {
    const link = annotations.lookup(i, lib.PDFDict);
    assert.equal(link.lookup(n('Subtype'), lib.PDFName).asString(), '/Link');
    assert.equal(String(link.lookup(n('Dest'), lib.PDFArray).get(0)), String(pdf.getPage(i + 1).ref));
  }
  await assert.rejects(build(original, [{ title: 'Outside', page: 3 }], false, { lib }), /page from 1 to 2/);
});

test('PDF contents can span several pages while retaining every bookmark and link', async () => {
  const original = await lib.PDFDocument.create();
  original.addPage();
  const entries = Array.from({length:50}, (_, i) => ({page:1,title:'Section ' + (i + 1)}));
  const result = await globalThis.WorkHubPdfContents.build(await original.save(), entries, true, {lib});
  const output = await lib.PDFDocument.load(result), n = lib.PDFName.of;
  assert.ok(output.getPageCount() >= 4);
  const addedPages = output.getPages().slice(0, -1);
  assert.equal(addedPages.reduce((count, page) => count + page.node.Annots().size(), 0), 50);
  const root = output.catalog.lookup(n('Outlines'), lib.PDFDict);
  assert.equal(root.lookup(n('Count'), lib.PDFNumber).asNumber(), 50);
  const final = root.lookup(n('Last'), lib.PDFDict);
  assert.equal(final.lookup(n('Title'), lib.PDFHexString).decodeText(), 'Section 50');
  assert.equal(String(final.lookup(n('Dest'), lib.PDFArray).get(0)), String(output.getPages().at(-1).ref));
});
