import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';

const script = readFileSync(new URL('../filter-memory.js', import.meta.url), 'utf8');

test('filter memory isolates accounts and project scopes and can restore a new view', t => {
  const dom = new JSDOM('', { url: 'https://workhub.test', runScripts: 'outside-only' });
  t.after(() => dom.window.close());
  const { window } = dom;
  window.eval(script);
  const storage = window.WorkHubFilterMemory;
  const view = () => {
    let query = '', columns = [];
    const remember = storage.track('issues', () => ({ query, columns }), v => {
      query = v.query;
      columns = v.columns;
    });
    return { remember, get: () => [query, columns.length], filter: () => {
      query = 'Open issues';
      columns = [['priority', ['High']]];
    } };
  };

  storage.account('one');
  const first = view();
  first.remember(undefined, 'project-a');
  first.filter();
  first.remember(undefined, 'project-a');
  first.remember(undefined, 'project-b');
  assert.deepEqual(first.get(), ['', 0]);
  storage.account('two');
  first.remember(undefined, 'project-a');
  assert.deepEqual(first.get(), ['', 0]);
  storage.account('');
  first.remember(undefined, 'project-a');
  assert.deepEqual(first.get(), ['', 0]);
  storage.account('one');
  const reopened = view();
  reopened.remember(undefined, 'project-a');
  assert.deepEqual(reopened.get(), ['Open issues', 1]);
  reopened.remember(undefined, 'project-b');
  assert.deepEqual(reopened.get(), ['', 0]);
});
