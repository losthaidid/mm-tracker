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
  for (const path of ['vendor/jszip.min.js', 'fds-engine.js', 'fds-clear.js', 'fds-builder.js']) w.eval(source(path));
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

test('FDS preview shows the edited export in a sandbox and rejects messages from other frames', async t => {
  const { w, d, E } = setup(t);
  const previews = [];
  let active = true;
  let cloudUploads = 0;
  w.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  w.HTMLDialogElement.prototype.close = function () { this.open = false; };
  w.eval(source('fds-preview.js'));
  const ui = w.WorkHubFdsBuilder.install({
    owner: () => 'local-user',
    active: () => active,
    can: () => true,
    driveIdentity: () => ({ id: 'drive-user' }),
    previewWordPdf: () => { cloudUploads++; },
  });
  d.getElementById('view').innerHTML = ui.render();
  const bytes = await template(w);
  const fileInput = d.getElementById('fdsInput');
  Object.defineProperty(fileInput, 'files', { value: [{ name: 'Template.docx', size: bytes.byteLength, arrayBuffer: async () => bytes }] });
  fileInput.dispatchEvent(new w.Event('change', { bubbles: true }));
  await until(() => d.querySelector('#fdsRow'));
  const field = d.querySelector('[data-fds-field]');
  field.value = 'Preview current draft';
  field.dispatchEvent(new w.Event('input', { bubbles: true }));
  d.querySelector('[data-fds="preview"]').click();
  const frame = d.querySelector('[data-fdsp-frame] iframe');
  assert.equal(frame.getAttribute('sandbox'), 'allow-scripts');
  frame.contentWindow.postMessage = (...args) => previews.push(args);
  const ready = { type: 'fds-preview-ready' };
  w.dispatchEvent(new w.MessageEvent('message', { source: w, origin: 'null', data: ready }));
  w.dispatchEvent(new w.MessageEvent('message', { source: frame.contentWindow, origin: w.location.origin, data: ready }));
  assert.equal(previews.length, 0);
  w.dispatchEvent(new w.MessageEvent('message', { source: frame.contentWindow, origin: 'null', data: ready }));
  await until(() => previews.length >= 1);
  const [{ bytes: previewBytes }] = previews[0];
  assert.notEqual(previewBytes, bytes);
  assert.equal((await E.open(previewBytes)).tables[0].rows[0].cells[0].fields[0].value, 'Preview current draft');
  assert.equal((await E.open(bytes)).tables[0].rows[0].cells[0].fields[0].value, 'Field');
  assert.equal(cloudUploads, 0);
  d.querySelector('[data-fdsp-close]').click();
  assert.equal(d.querySelectorAll('dialog').length, 0);
  assert.equal(d.querySelector('[data-fds-field]').value, 'Preview current draft');
  d.querySelector('[data-fds="preview"]').click();
  active = false;
  ui.sync();
  assert.equal(d.querySelectorAll('dialog').length, 0);
});

test('FDS preview renderer keeps page dimensions, section content and printed headers and footers', async t => {
  const { w, d } = setup(t);
  Object.assign(w, { TextEncoder, TextDecoder });
  const original = await template(w);
  const zip = await w.JSZip.loadAsync(original);
  zip.file('_rels/.rels', `<Relationships xmlns="${REL}"><Relationship Id="rIdDocument" Type="${R}/officeDocument" Target="word/document.xml"/></Relationships>`);
  const xml = await zip.file('word/document.xml').async('string');
  zip.file('word/document.xml', xml.replace('<w:pgMar', '<w:pgSz w:w="11906" w:h="16838"/><w:pgMar').replace(/<w:drawing>.*?<\/w:drawing>/g, ''));
  const bytes = await zip.generateAsync({ type: 'uint8array' });
  w.eval(source('vendor/docx-preview/docx-preview.min.js'));
  const region = d.getElementById('view');
  await w.docx.renderAsync(bytes, region, undefined, {
    className: 'fds-word', useBase64URL: true, ignoreLastRenderedPageBreak: false, renderAltChunks: false,
  });
  const page = region.querySelector('section.fds-word');
  assert.ok(page);
  assert.equal(page.style.width, '595.3pt');
  assert.equal(page.style.paddingLeft, '36.15pt');
  assert.equal(page.querySelector('header').textContent, 'Header');
  assert.equal(page.querySelector('footer').textContent, 'Footer');
  assert.match(page.querySelector('table').textContent, /FieldDescription/);
});

test('FDS sends a document to the Drive PDF renderer only after confirmation', async t => {
  const { w, d } = setup(t);
  let approved = false;
  const conversionCalls = [];
  const pdfResults = [];
  const said = [];
  w.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  w.HTMLDialogElement.prototype.close = function () { this.open = false; };
  w.WorkHubDialogs = { confirm: async message => { said.push(message); return approved; } };
  w.WorkHubFilePreviews = {
    create: () => ({
      close() {},
      sync() {},
      async open(file, read) {
        const signal = new w.AbortController().signal;
        const result = await read(signal);
        assert.equal(file, result.file);
        pdfResults.push(result);
      },
    }),
  };
  w.eval(source('fds-preview.js'));
  const ui = w.WorkHubFdsPreview.create({
    context: () => 'workhub-user',
    valid: () => true,
    canDrive: () => true,
    driveReady: () => true,
    driveEmail: () => 'linked@example.test',
    driveAccount: () => 'linked-user-id',
    convert: async bytes => {
      conversionCalls.push(bytes);
      return new Blob(['%PDF-1.7'], { type: 'application/pdf' });
    },
    tell: assert.fail,
  });
  const bytes = await template(w);
  ui.open({ name: 'FDS.docx', bytes: async () => bytes });
  d.querySelector('[data-fdsp-drive]').click();
  await until(() => said.length === 1);
  assert.match(said[0], /linked@example.test/);
  assert.match(said[0], /temporary Google Doc/);
  assert.equal(conversionCalls.length, 0);
  assert.ok(d.querySelector('.fds-preview-dialog[open]'));
  approved = true;
  d.querySelector('[data-fdsp-drive]').click();
  await until(() => pdfResults.length === 1);
  assert.deepEqual(conversionCalls, [bytes]);
  assert.equal(pdfResults[0].file.name, 'FDS.pdf');
  assert.equal(pdfResults[0].blob.type, 'application/pdf');
  assert.equal(d.querySelector('.fds-preview-dialog'), null);
});

test('FDS clears one field or a selection across sections and safely undoes the last clear', async t => {
  const { w, d } = setup(t);
  w.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  w.HTMLDialogElement.prototype.close = function () { this.open = false; };
  const ui = w.WorkHubFdsBuilder.install({
    owner: () => 'user-a', active: () => true, can: () => true,
  });
  d.getElementById('view').innerHTML = ui.render();
  const bytes = await template(w);
  const input = d.getElementById('fdsInput');
  Object.defineProperty(input, 'files', { value: [{ name: 'Template.docx', size: bytes.byteLength, arrayBuffer: async () => bytes }] });
  input.dispatchEvent(new w.Event('change', { bubbles: true }));
  await until(() => d.querySelector('#fdsRow'));
  const open = () => d.querySelector('[data-fds="clear-content"]').click();
  const apply = () => d.querySelector('[data-fdsc-apply]').click();
  const rows = () => [...d.querySelectorAll('[data-fds-field]')].map(field => field.value);
  function chooseItem(groupIndex, itemIndex) {
    const details = d.querySelectorAll('[data-fdsc-groups] details')[groupIndex];
    details.open = true;
    details.dispatchEvent(new w.Event('toggle'));
    details.querySelectorAll('[data-fdsc-item]')[itemIndex].click();
  }
  open();
  assert.equal(d.querySelector('[data-fdsc-apply]').disabled, true);
  chooseItem(1, 0);
  apply();
  assert.deepEqual(rows(), ['', 'Description']);
  assert.ok(ui.hasDraft());
  d.querySelector('[data-fds="undo-clear"]').click();
  assert.deepEqual(rows(), ['Field', 'Description']);

  open();
  chooseItem(0, 0);
  chooseItem(1, 0);
  chooseItem(1, 1);
  assert.equal(d.querySelector('[data-fdsc-count]').textContent, '3 selected');
  apply();
  assert.deepEqual(rows(), ['', '']);
  const field = d.querySelector('[data-fds-field]');
  field.value = 'New content';
  field.dispatchEvent(new w.Event('input', { bubbles: true }));
  d.querySelector('[data-fds="undo-clear"]').click();
  assert.deepEqual(rows(), ['New content', 'Description']);
  assert.equal(d.querySelector('[data-fds="undo-clear"]'), null);
});

test('FDS clearing all removes body values and unshared pixels while preserving rows, frames and header/footer parts', async t => {
  const { w, d, E } = setup(t);
  w.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  w.HTMLDialogElement.prototype.close = function () { this.open = false; };
  const downloads = [];
  const ui = w.WorkHubFdsBuilder.install({
    owner: () => 'user-a', active: () => true, can: () => true,
    download: bytes => downloads.push(bytes),
  });
  d.getElementById('view').innerHTML = ui.render();
  const bytes = await template(w, { typedDefault: false });
  const input = d.getElementById('fdsInput');
  Object.defineProperty(input, 'files', { value: [{ name: 'Template.docx', size: bytes.byteLength, arrayBuffer: async () => bytes }] });
  input.dispatchEvent(new w.Event('change', { bubbles: true }));
  await until(() => d.querySelector('#fdsRow'));

  d.querySelector('[data-fds="clear-content"]').click();
  d.querySelector('[data-fdsc-all]').click();
  d.querySelector('[data-fdsc-apply]').click();
  d.querySelector('[data-fds="download"]').click();
  await until(() => downloads.length);
  const original = await E.open(bytes);
  const blank = await E.open(downloads[0]);
  for (const name of ['pPr', 'rPr', 'tblPr', 'tblGrid', 'tcPr', 'sectPr', 'tr', 'tc']) {
    if (['tr', 'tc'].includes(name))
      assert.equal(structure(w, blank, name).length, structure(w, original, name).length, name);
    else assert.deepEqual(structure(w, blank, name), structure(w, original, name), name);
  }
  assert.equal(blank.fields.size, original.fields.size);
  assert.ok([...blank.fields.values()].every(field => field.value === ''));
  assert.equal(blank.pictures[0].width, original.pictures[0].width);
  assert.equal(blank.pictures[0].height, original.pictures[0].height);
  assert.equal(blank.zip.file('word/media/sample.png'), null);
  assert.doesNotMatch(blank.relationships, /rIdImage|sample\.png/);
  assert.doesNotMatch(blank.typesSource, /sample\.png/);
  assert.match(blank.typesSource, /fds-picture-1\.png/);
  for (const path of ['word/header1.xml', 'word/footer1.xml', 'word/styles.xml'])
    assert.equal(await blank.zip.file(path).async('string'), await original.zip.file(path).async('string'), path);
  assert.equal(original.tables[0].rows[0].cells[0].fields[0].value, 'Field');
});

test('FDS keeps original media when a separate header still uses the cleared picture', async t => {
  const { w, E } = setup(t);
  const zip = await w.JSZip.loadAsync(await template(w));
  const rels = `<Relationships xmlns="${REL}"><Relationship Id="logo" Type="${R}/image" Target="media/sample.png"/></Relationships>`;
  zip.file('word/_rels/header1.xml.rels', rels);
  const model = await E.open(await zip.generateAsync({ type: 'arraybuffer' }));
  const changes = E.empty();
  changes.images[model.pictures[0].id] = null;
  const edited = await E.open(await E.generate(model, changes));
  assert.ok(edited.zip.file('word/media/sample.png'));
  assert.equal(await edited.zip.file('word/_rels/header1.xml.rels').async('string'), rels);
  assert.notEqual(edited.pictures[0].path, model.pictures[0].path);
});
