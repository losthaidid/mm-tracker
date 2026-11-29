import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createContext, runInContext } from 'node:vm';

const context = createContext({});
context.window = context;
for (const file of ['mm-screen-fields-data.js', 'mm-screen-fields.js']) {
  runInContext(readFileSync(new URL('../' + file, import.meta.url), 'utf8'), context);
}
const { groups, sources } = context.WorkHubMmScreenFieldsData;
const { find, install } = context.WorkHubMmScreenFields;

test('SAP MM screen field entries have unique keys, examples, configuration, follow-on behavior and sources', () => {
  const codes = new Set();
  const verifySource = id => {
    assert.ok(sources[id], id);
    const url = new URL(sources[id][1]);
    assert.equal(url.protocol, 'https:');
    assert.ok(url.hostname.endsWith('.sap.com'), url.href);
  };
  for (const group of groups) {
    assert.ok(group.refs.length > 0 && group.fields.length > 0, group.code);
    for (const code of [group.code, ...group.aliases]) {
      assert.ok(!codes.has(code), code);
      codes.add(code);
    }
    group.refs.forEach(verifySource);
    const keys = new Set();
    for (const field of group.fields) {
      assert.ok(!keys.has(field.key), group.code + '/' + field.key);
      keys.add(field.key);
      for (const value of [field.path, field.name, field.purpose, field.config.setting, field.config.detail, field.followOn]) {
        assert.ok(typeof value === 'string' && value.trim(), group.code + '/' + field.key);
      }
      assert.ok(typeof field.value === 'boolean' || field.value.trim());
      field.refs.forEach(verifySource);
    }
  }
  assert.ok(codes.size >= 46);
  assert.ok(find('', '').length >= 231);
});

test('SAP MM screen fields find configuration, shared screens and technical names', () => {
  const [entry] = find('ME21N', 'EKPO-ELIKZ');
  assert.equal(entry.id, 'ME21N/delivery-completed');
  assert.equal(find('ME23N', 'EKPO-ELIKZ')[0].id, entry.id);
  assert.match(entry.field.config.detail, /OMCD.*M7 433/);
  assert.match(entry.field.followOn, /subsequent GR.*MIGO.*Error/);
  assert.ok(find('', 'm7 433').some(entry => entry.group.code === 'MIGO'));
  assert.ok(find('', 'm7 433').some(entry => entry.group.code === 'OMCQ'));
  assert.equal(find('MEQ1', 'Delivery Completed').length, 0);
});

test('SAP MM screen fields open directly to an illustrated ME21N follow-on scenario', () => {
  context.document = { addEventListener() {} };
  const reader = install({ active: () => true });
  const html = reader.render();
  assert.match(html, /data-access-feature="knowledge"/);
  assert.match(html, /id="mmfFieldName" tabindex="-1">Delivery Completed/);
  assert.match(html, /role="img" aria-label="ME21N, Item Details → Delivery, Delivery Completed highlighted\. Example value Checked"/);
  assert.match(html, /Open OMCD fields/);
  assert.match(html, /Open OMCQ fields/);
  assert.match(html, /Field locator illustration/);
});
