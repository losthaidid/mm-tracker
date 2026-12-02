import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';

const source = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const REL = 'http://schemas.openxmlformats.org/package/2006/relationships';
const CT = 'http://schemas.openxmlformats.org/package/2006/content-types';
const WP = 'http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing';
const A = 'http://schemas.openxmlformats.org/drawingml/2006/main';
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9WlE6VIAAAAASUVORK5CYII=', 'base64');
function setup(t) {
  const dom = new JSDOM('<div id="view"></div>', { url: 'https://workhub.test/', runScripts: 'outside-only' });
  t.after(() => dom.window.close());
  const w = dom.window;
  Object.assign(w, { Blob, setImmediate, clearImmediate });
  for (const path of ['vendor/jszip.min.js', 'fds-engine.js', 'fds-builder.js']) w.eval(source(path));
  return { w, d: w.document, E: w.WorkHubFdsEngine };
}
async function template(w, { typedDefault = true } = {}) {
  const zip = new w.JSZip();
  const picture = '<w:r><w:drawing><wp:inline><wp:extent cx="1500000" cy="600000"/><wp:docPr id="5" name="Example"/><a:graphic><a:blip r:embed="rIdImage"/></a:graphic></wp:inline></w:drawing></w:r>';
  const row = (a, b, props = '') => '<w:tr>' + props +
    [a, b].map(value => '<w:tc><w:tcPr><w:tcW w:w="1200" w:type="dxa"/></w:tcPr>' +
      '<w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:rPr><w:b/></w:rPr><w:t>' +
      value + '</w:t></w:r></w:p></w:tc>').join('') + '</w:tr>';
  zip.file('[Content_Types].xml', '<Types xmlns="' + CT + '">' +
    (typedDefault ? '<Default Extension="png" ContentType="image/png"/>' :
      '<Override PartName="/word/media/sample.png" ContentType="image/png"/>') +
    '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>');
  zip.file('word/document.xml',
    `<w:document xmlns:w="${W}" xmlns:r="${R}" xmlns:wp="${WP}" xmlns:a="${A}"><w:body>
    <w:p><w:pPr><w:pStyle w:val="Heading1"/><w:jc w:val="center"/></w:pPr><w:r><w:rPr><w:b/></w:rPr><w:t>Old</w:t></w:r><w:r><w:rPr><w:b/></w:rPr><w:t> title</w:t></w:r><w:r><w:rPr><w:i/></w:rPr><w:t>Italic</w:t></w:r></w:p>
    <w:tbl><w:tblPr><w:tblW w:w="2400" w:type="dxa"/></w:tblPr><w:tblGrid><w:gridCol w:w="1200"/><w:gridCol w:w="1200"/></w:tblGrid>
    ${row('Field', 'Description', '<w:trPr><w:tblHeader/></w:trPr>')}
    ${row('One', 'First')}
    ${row('Two', 'Second')}
    </w:tbl>
    <w:p>${picture}</w:p>
    <w:sectPr><w:headerReference w:type="default" r:id="rIdHeader"/><w:footerReference w:type="default" r:id="rIdFooter"/><w:pgMar w:top="1388" w:right="799" w:bottom="1388" w:left="723"/></w:sectPr>
    </w:body></w:document>`);
  zip.file('word/header1.xml', `<w:hdr xmlns:w="${W}"><w:p><w:r><w:t>Header</w:t></w:r></w:p></w:hdr>`);
  zip.file('word/footer1.xml', `<w:ftr xmlns:w="${W}"><w:p><w:r><w:t>Footer</w:t></w:r></w:p></w:ftr>`);
  zip.file('word/styles.xml', `<w:styles xmlns:w="${W}"/>`);
  zip.file('word/media/sample.png', w.Uint8Array.from(PNG));
  zip.file('word/_rels/document.xml.rels', `<Relationships xmlns="${REL}"><Relationship Id="rIdHeader" Type="${R}/header" Target="header1.xml"/><Relationship Id="rIdFooter" Type="${R}/footer" Target="footer1.xml"/><Relationship Id="rIdImage" Type="${R}/image" Target="media/sample.png"/></Relationships>`);
  return zip.generateAsync({ type: 'arraybuffer' });
}
function structure(w, model, name) {
  return Array.from(model.xml.getElementsByTagNameNS(W, name), node =>
    new w.XMLSerializer().serializeToString(node));
}

test('FDS fills original text and headings and copies Word row formatting with untouched layout parts', async t => {
  const { w, E } = setup(t);
  const bytes = await template(w);
  const model = await E.open(bytes);
  assert.equal(await E.generate(model, E.empty()), bytes);
  const [heading, italic] = model.sections[0].fields;
  assert.equal(heading.value, 'Old title');
  assert.equal(italic.value, 'Italic');
  assert.equal(model.pictures.length, 1);
  const { rows } = model.tables[0];
  assert.equal(rows[0].copyable, false);
  const updated = E.empty();
  updated.values[heading.id] = ' New & title😃';
  updated.values[rows[0].cells[1].fields[0].id] = 'Business rule';
  updated.added.push({ id: 'aTest', rowId: rows[1].id });
  updated.omitted.push(rows[2].id);
  updated.values[E.addedField('aTest', rows[1].cells[0].fields[0])] = 'Extra field';
  updated.images[model.pictures[0].id] = new Blob([PNG], { type: 'image/png' });
  const generated = await E.open(await E.generate(model, updated));
  assert.equal(generated.sections[0].fields[0].value, ' New & title😃');
  assert.equal(generated.sections[0].fields[1].value, 'Italic');
  assert.equal(generated.tables[0].rows[0].cells[1].fields[0].value, 'Business rule');
  assert.equal(generated.tables[0].rows.length, 3);
  assert.equal(generated.tables[0].rows[2].cells[0].fields[0].value, 'Extra field');
  assert.equal(generated.tables[0].rows[2].cells[1].fields[0].value, '');
  for (const name of ['pPr', 'rPr', 'tblPr', 'tblGrid', 'tcPr', 'sectPr'])
    assert.deepEqual(structure(w, generated, name), structure(w, model, name), name);
  for (const path of ['word/header1.xml', 'word/footer1.xml', 'word/styles.xml', 'word/media/sample.png', '[Content_Types].xml'])
    assert.deepEqual(Buffer.from(await generated.zip.file(path).async('uint8array')),
      Buffer.from(await model.zip.file(path).async('uint8array')), path);
  const frame = record => Array.from(record.xml.getElementsByTagNameNS(WP, 'extent'), element =>
    [element.getAttribute('cx'), element.getAttribute('cy')]);
  assert.deepEqual(frame(generated), frame(model));
  assert.notEqual(generated.pictures[0].path, model.pictures[0].path);
  assert.equal((await E.open(bytes)).sections[0].fields[0].value, 'Old title');
});

test('FDS keeps a protected template row and adds a content type only when the new picture needs it', async t => {
  const { w, E } = setup(t);
  const model = await E.open(await template(w, { typedDefault: false }));
  const changes = E.empty();
  changes.added.push({ id: 'aHeader', rowId: model.tables[0].rows[0].id });
  await assert.rejects(E.generate(model, changes), /no longer matches/);
  changes.added = [];
  changes.omitted.push(model.tables[0].rows[0].id);
  await assert.rejects(E.generate(model, changes), /protected/);
  changes.omitted = [];
  changes.images[model.pictures[0].id] = new Blob([PNG], { type: 'image/png' });
  const zip = await w.JSZip.loadAsync(await E.generate(model, changes));
  const types = await zip.file('[Content_Types].xml').async('string');
  assert.match(types, /PartName="\/word\/media\/fds-picture-1.png" ContentType="image\/png"/);
  await assert.rejects(E.open(new ArrayBuffer(1)), /readable/);
});

test('FDS Studio opens a Word file, edits a heading and downloads the edited template', async t => {
  const { w, d, E } = setup(t);
  let owner = 'user-a';
  let mayExport = true;
  const downloads = [];
  const ui = w.WorkHubFdsBuilder.install({
    owner: () => owner, active: () => true,
    can: (_, permission) => permission !== 'export' || mayExport,
    download: (...args) => downloads.push(args),
  });
  const view = d.getElementById('view');
  view.innerHTML = ui.render();
  const bytes = await template(w);
  const input = d.getElementById('fdsInput');
  Object.defineProperty(input, 'files', { value: [{ name: 'Template.docx', size: bytes.byteLength, arrayBuffer: async () => bytes }] });
  input.dispatchEvent(new w.Event('change', { bubbles: true }));
  await until(() => d.querySelector('#fdsRow'));
  const field = d.querySelector('[data-fds-field]');
  field.value = 'Revised header';
  field.dispatchEvent(new w.Event('input', { bubbles: true }));
  assert.equal(ui.hasDraft(), true);
  d.querySelector('[data-fds="download"]').click();
  await until(() => downloads.length === 1);
  assert.equal(downloads[0][1], 'Template.docx');
  assert.equal(downloads[0][3], 'studio');
  const result = await E.open(downloads[0][0]);
  assert.equal(result.tables[0].rows[0].cells[0].fields[0].value, 'Revised header');
  mayExport = false;
  view.innerHTML = ui.render();
  assert.equal(d.querySelector('[data-fds="download"]').disabled, true);
  owner = 'user-b';
  view.innerHTML = ui.render();
  assert.equal(d.querySelector('[data-fds-field]'), null);
  assert.equal(ui.hasDraft(), false);
});

async function until(met) {
  for (let i = 0; i < 200 && !met(); i++)
    await new Promise(resolve => setTimeout(resolve, 5));
  assert.ok(met(), 'Expected browser state did not arrive');
}
