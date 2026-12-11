import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';
const source = name => readFileSync(new URL('../' + name, import.meta.url), 'utf8');
const copy = value => JSON.parse(JSON.stringify(value));
function fixture(t, previous) {
  const dom = new JSDOM('<body><div id="view"></div></body>', {runScripts:'outside-only',url:'https://example.test/',pretendToBeVisual:true});
  t.after(() => dom.window.close());
  const w=dom.window,d=w.document; Object.assign(w,{Blob,TextEncoder,TextDecoder,setImmediate,clearImmediate});
  w.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  w.HTMLDialogElement.prototype.close = function () {
    this.open = false;
    this.dispatchEvent(new w.Event('close'));
  };
  for (const [key, value] of Object.entries(previous?.storage || {})) w.localStorage.setItem(key, value);
  for (const file of ['filter-memory.js','vendor/jszip.min.js','vendor/ssf.js','validator-engine.js','validator-files.js','vendor/sheetjs/xlsx.full.min.js','project-golive-engine.js','project-golive-files.js','project-golive.js']) w.eval(source(file));
  let data=previous?.state || {activeProjectId:'p',projects:[{id:'p',name:'Launch A'},{id:'q',name:'Launch B'}],workhub:{preferences:{workspace:'My WorkHub'}}};
  let owner='one',ready=true,edit=true,exportable=true,downloads=[];
  w.WorkHubCurrentAccess={can:(_,action)=>action==='edit'?edit:action==='export'?exportable:true};
  w.WorkHubDialogs={confirm:async()=>true};
  const api={state:()=>data,ready:()=>ready,owner:()=>owner,tell(){},download(blob,name,type){downloads.push({blob,name,type});},mutate(fn){const next=copy(data);fn(next);w.WorkHubGoLiveIssuesEngine.validate(next);data=next;render();return true;}};
  const ui=w.WorkHubGoLiveIssues.install(api);
  function render(){d.getElementById('view').innerHTML=ui.render(data.activeProjectId);}
  function input(id,value,type='input'){const el=d.getElementById(id);el.value=value;el.dispatchEvent(new w.Event(type,{bubbles:true}));}
  function file(bytes,name='source.xlsx'){const b=new Uint8Array(bytes);return {name,size:b.byteLength,arrayBuffer:async()=>b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength)};}
  render();
  return {w,d,ui,input,file,render,downloads,state:()=>data,setOwner(v){owner=v;ui.sync();render();},setProject(v){data.activeProjectId=v;ui.sync();render();},setEdit(v){edit=v;render();},setExport(v){exportable=v;render();}};
}

test('Go-Live imports map columns, preserve leading zeros, duplicate extras and skip empty rows explicitly', t=>{
  const {w}=fixture(t), E=w.WorkHubGoLiveIssuesEngine;
  const sheet={rows:[['Issue ID','Issue','Status','Area','Area'],['0007','Orders fail','Open','Sales','North'],[],['0008','Payment delayed','In progress','Finance','South']]};
  const cols=E.columns(sheet,1),mapping=E.suggest(cols);let n=0;
  const result=E.importRows(sheet,1,mapping,()=>String(++n));
  assert.equal(result.records[0].reference,'0007');
  assert.deepEqual(copy(result.records[0].extras),[{header:'Area',value:'Sales'},{header:'Area',value:'North'}]);
  assert.deepEqual(copy(result.emptyRows),[3]);
  E.validate({projects:[{goLiveIssues:result.records}]});
  assert.deepEqual(copy(E.metrics(result.records)),{total:2,open:1,progress:1,resolved:0,other:0});
  assert.throws(()=>E.importRows({rows:[['Issue','Status'],['','Open']]},1,{...E.suggest(E.columns({rows:[['Issue','Status'],['','Open']]},1))},()=>String(++n)),/source row 2/);
  assert.throws(()=>E.importRows(sheet,1,{...mapping,status:mapping.title},()=>String(++n)),/only be mapped once/);
  const list=E.textSheet('The client cannot log in, even after reset\nMissing documents','auto');
  assert.deepEqual(copy(list.rows),[['Issue'],['The client cannot log in, even after reset'],['Missing documents']]);
  const table=E.textSheet('Issue\tStatus\nFirst\tOpen','auto');assert.equal(table.rows[1][1],'Open');
});

test('Go-Live manual entry and paste import stay in their project, support edits and export complete Excel data', async t=>{
  const x=fixture(t),{w,d,ui,input}=x;
  await ui.handle({dataset:{gli:'new'}});
  input('gliEdit-title','Cannot submit order');input('gliEdit-reference','0001');input('gliEdit-status','Open');input('gliEdit-owner','Aisyah');
  d.getElementById('gliIssueForm').dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));
  assert.equal(x.state().projects[0].goLiveIssues[0].title,'Cannot submit order');
  await ui.handle({dataset:{gli:'open-import'}});
  input('gliPaste','Issue\tStatus\tPlant\tPlant\nLabel mismatch\tIn progress\t0007\tWest\nConnection slow\tClosed\t0008\tEast');
  await ui.handle({dataset:{gli:'preview-paste'}});
  assert.match(d.getElementById('gliWorkspace').textContent,/Review before import/i);
  await ui.handle({dataset:{gli:'commit-import'}});
  assert.equal(x.state().projects[0].goLiveIssues.length,3);
  assert.equal(x.state().projects[1].goLiveIssues,undefined);
  assert.equal(x.state().projects[0].goLiveIssues[1].extras[0].value,'0007');
  input('gliQuery','label');
  await ui.handle({dataset:{gli:'export-excel'}});
  assert.equal(x.downloads.length,1);assert.match(x.downloads[0].name,/\.xlsx$/);
  const bytes=new Uint8Array(await x.downloads[0].blob.arrayBuffer());
  const saved=await w.WorkHubValidatorFiles.read(x.file(bytes,'out.xlsx'),{displayValues:true});
  assert.deepEqual(copy(saved.sheets.map(s=>s.name)),['Overview','Issue details']);
  assert.deepEqual(copy(saved.sheets[1].rows[0].slice(-2)),['Extra · Plant','Extra · Plant (2)']);
  assert.deepEqual(copy(saved.sheets[1].rows[1].slice(-2)),['0007','West']);
  assert.equal(saved.sheets[1].rows.length,2);
  x.setProject('q');assert.equal(ui.snapshot().count,0);assert.doesNotMatch(d.getElementById('gliWorkspace').textContent,/Label mismatch/);
  x.setProject('p');assert.equal(ui.snapshot().count,3);
  x.setEdit(false);assert.equal(d.querySelector('[data-gli="new"]'),null);
  await assert.rejects(ui.handle({dataset:{gli:'new'}}),/cannot edit/);
  x.setExport(false);await assert.rejects(ui.handle({dataset:{gli:'export-excel'}}),/cannot export/);
  x.setOwner('other');assert.equal(ui.snapshot().owner,'other');
});

test('Go-Live reads formatted Excel and stores unmapped columns without altering the source', async t=>{
  const x=fixture(t),{w,ui}=x, book=w.XLSX.utils.book_new();
  const sheet=w.XLSX.utils.aoa_to_sheet([['ID','Issue','Status','Location'],[7,'Login problem','Open','HQ']]);sheet.A2.z='000000';
  w.XLSX.utils.book_append_sheet(book,sheet,'Issues');
  await ui.loadFile(x.file(w.XLSX.write(book,{bookType:'xlsx',type:'array'})));
  assert.equal(ui.snapshot().sourceName,'source.xlsx');
  await ui.handle({dataset:{gli:'commit-import'}});
  const issue=x.state().projects[0].goLiveIssues[0];
  assert.equal(issue.reference,'000007');assert.equal(issue.title,'Login problem');assert.deepEqual(copy(issue.extras),[{header:'Location',value:'HQ'}]);
});

test('Go-Live re-pastes update matching issue references and count each current status', async t => {
  const x = fixture(t);
  const paste = async text => {
    await x.ui.handle({ dataset: { gli: 'open-import' } });
    x.input('gliPaste', text);
    await x.ui.handle({ dataset: { gli: 'preview-paste' } });
    await x.ui.handle({ dataset: { gli: 'commit-import' } });
  };
  await paste([
    'Issue ID\tIssue\tStatus\tOwner\tResolution\tPlant\tPlant',
    '0007\tPrinter issue\tOpen\tAisyah\tFollow up next week\tA\tB',
    'INC-22\tWi-Fi issue\tPending\tAmir\t\t\t',
    '0011\tBlank status case\t\t\t\t\t',
  ].join('\n'));
  const records = () => x.state().projects[0].goLiveIssues;
  const firstId = records()[0].id;
  records()[0].linkedTaskId = 'existing-task';
  records()[0].subItems = [{ id: 'step-one', title: 'Call supplier', status: 'Not started' }];
  const change = [
    'Issue ID / reference\tStatus\tResolution\tPlant\tPlant',
    '0007\tResolved\t\t\tC',
    '  inc-22  \tClosed\t\t\t',
  ].join('\n');
  await paste(change);
  assert.equal(records().length, 3);
  assert.equal(records()[0].id, firstId);
  assert.equal(records()[0].title, 'Printer issue');
  assert.equal(records()[0].owner, 'Aisyah');
  assert.equal(records()[0].resolution, 'Follow up next week');
  assert.equal(records()[0].linkedTaskId, 'existing-task');
  assert.equal(records()[0].subItems[0].id, 'step-one');
  assert.deepEqual(copy(records()[0].extras), [
    { header: 'Plant', value: 'A' },
    { header: 'Plant', value: 'C' },
  ]);
  assert.equal(records()[1].reference, 'INC-22');
  assert.match(x.ui.snapshot().notice, /0 added · 2 updated · 0 unchanged/);
  await paste(change);
  assert.match(x.ui.snapshot().notice, /0 added · 0 updated · 2 unchanged/);
  const counts = [...x.d.querySelectorAll('.gli-status-breakdown dl > div')]
    .map(row => [row.querySelector('dt').textContent, row.querySelector('dd').textContent]);
  assert.deepEqual(counts, [['Closed', '1'], ['Resolved', '1'], ['Blank status', '1']]);

  x.setProject('q');
  await paste('Issue ID\tIssue\tStatus\n0007\tOther project\tOpen');
  assert.equal(x.state().projects[1].goLiveIssues[0].title, 'Other project');
  assert.equal(records()[0].title, 'Printer issue');
});

test('Go-Live imports report ambiguous references without changing existing records', t => {
  const { w } = fixture(t), E = w.WorkHubGoLiveIssuesEngine;
  let id = 0;
  const parse = (rows, existing = []) =>
    E.importRows({ rows }, 1, E.suggest(E.columns({ rows }, 1)), () => String(++id), existing);
  const existing = parse([['Issue ID', 'Issue'], ['INC-1', 'Keep this issue']]).records;
  const first = copy(existing[0]);
  assert.throws(() => parse([
    ['Issue ID', 'Status'], ['inc-1', 'Closed'], ['INC-1', 'Resolved'],
  ], existing), /same Issue ID.*source rows 2 and 3/);
  assert.throws(() => parse([
    ['Issue ID', 'Status'], ['INC-1', 'Closed'],
  ], [...existing, { ...first, id: 'legacy-copy' }]), /matches more than one existing issue/);
  assert.throws(() => parse([
    ['Issue ID', 'Status'], ['NEW-ID', 'Open'],
  ], existing), /New issues need an Issue \/ summary/);
  assert.deepEqual(copy(existing[0]), first);
  const distinct = parse([['Issue ID', 'Issue'], ['0001', 'Padded'], ['1', 'Unpadded']], existing);
  assert.equal(distinct.added, 2);
});

test('Go-Live Change Display keeps the current issue page and actions when switching to a table', async t => {
  const x = fixture(t), { d, ui, input } = x;
  await ui.handle({ dataset: { gli: 'open-import' } });
  const records = Array.from({ length: 23 }, (_, i) =>
    [String(i + 1).padStart(4, '0'), `Issue <${i + 1}>`, i % 2 ? 'Closed' : 'Open', 'Kuala Lumpur'].join('\t')
  );
  input('gliPaste', ['Issue ID\tIssue\tStatus\tPlant', ...records].join('\n'));
  await ui.handle({ dataset: { gli: 'preview-paste' } });
  await ui.handle({ dataset: { gli: 'commit-import' } });
  const before = copy(x.state());
  assert.equal(d.querySelectorAll('.gli-issue').length, 20);
  await ui.handle({ dataset: { gli: 'next' } });
  d.getElementById('gliDisplay').focus();
  input('gliDisplay', 'table', 'change');
  const table = () => d.querySelector('.gli-issue-table');
  assert.equal(d.activeElement.id, 'gliDisplay');
  assert.equal(d.querySelector('.gli-paging span').textContent, 'Page 2 of 2');
  assert.deepEqual([...table().tHead.rows[0].cells].slice(0, 3).map(cell => cell.textContent),
    ['Issue ID / reference', 'Issue / summary', 'Status']);
  assert.equal(table().tBodies[0].rows.length, 3);
  const row = table().tBodies[0].rows[0];
  assert.deepEqual([...row.cells].slice(0, 3).map(cell => cell.textContent), ['0021', 'Issue <21>', 'Open']);
  assert.match(row.querySelector('.gli-extra').textContent, /PlantKuala Lumpur/);
  await ui.handle(row.querySelector('[data-gli="edit"]'));
  assert.equal(d.getElementById('gliEdit-title').value, 'Issue <21>');
  await ui.handle({ dataset: { gli: 'cancel-editor' } });
  input('gliCategory', 'resolved', 'change');
  assert.equal(table().tBodies[0].rows.length, 11);
  input('gliQuery', '<22>');
  assert.equal(table().tBodies[0].rows.length, 1);
  assert.equal(table().tBodies[0].rows[0].cells[0].textContent, '0022');
  input('gliDisplay', 'cards', 'change');
  assert.equal(d.querySelectorAll('.gli-issue').length, 1);
  assert.match(d.querySelector('.gli-issue h3').textContent, /Issue <22>/);
  input('gliDisplay', 'table', 'change');
  x.setEdit(false);
  assert.equal(table().querySelector('[data-gli="edit"]'), null);
  x.setOwner('other');
  assert.equal(d.getElementById('gliDisplay').value, 'cards');
  x.setOwner('one');
  assert.equal(d.getElementById('gliDisplay').value, 'table');
  assert.deepEqual(copy(x.state()), before);
});

test('Go-Live table combines value filters, keeps headers available with no matches, and exports the filtered rows', async t => {
  const x = fixture(t), { d, ui, input, w } = x;
  await ui.handle({ dataset: { gli: 'open-import' } });
  input('gliPaste', 'Issue ID\tIssue\tStatus\tOwner\n0001\tVPN issue\tOpen\tAisyah\n0002\tLabel issue\tClosed\tAisyah\n0003\tPrinter issue\tOpen\tAmir\n0004\tPassword issue\tOpen\t');
  await ui.handle({ dataset: { gli: 'preview-paste' } });
  await ui.handle({ dataset: { gli: 'commit-import' } });
  input('gliDisplay', 'table', 'change');
  const visibleIds = () => [...d.querySelectorAll('.gli-issue-table tbody tr')]
    .map(row => row.cells[0].textContent);
  const filter = async key => {
    await ui.handle(d.getElementById('gliFilter-' + key));
    const dialog = d.getElementById('gliColumnDialog');
    assert.equal(dialog.open, true);
    return dialog;
  };
  const selectValue = (dialog, label, checked) => {
    const choice = [...dialog.querySelectorAll('.gli-filter-values label')]
      .find(option => option.textContent.trim() === label)?.querySelector('input');
    assert.ok(choice);
    if (choice.checked !== checked) choice.click();
  };
  const apply = dialog => dialog.querySelector('form')
    .dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true }));

  const edit = d.querySelector('.gli-issue-table [data-gli="edit"]');
  assert.equal(edit.getAttribute('aria-label'), 'Edit');
  assert.ok(edit.querySelector('svg'));
  assert.equal(edit.querySelector('.gli-action-label').textContent, 'Edit');
  const status = await filter('status');
  selectValue(status, 'Closed', false);
  apply(status);
  assert.deepEqual(visibleIds(), ['0001', '0003', '0004']);
  assert.match(d.getElementById('gliFilter-status').getAttribute('aria-label'), /active/);

  const owner = await filter('owner');
  owner.querySelector('[data-filter-search]').value = 'Aisyah';
  owner.querySelector('[data-filter-search]').dispatchEvent(new w.Event('input', { bubbles: true }));
  owner.querySelector('[data-filter-matching]').click();
  assert.deepEqual(visibleIds(), ['0001']);
  await ui.handle({ dataset: { gli: 'export-excel' } });
  const bytes = new Uint8Array(await x.downloads[0].blob.arrayBuffer());
  const workbook = await w.WorkHubValidatorFiles.read(x.file(bytes, 'out.xlsx'), { displayValues: true });
  assert.deepEqual(copy(workbook.sheets[1].rows.slice(1).map(row => row[0])), ['0001']);
  assert.match(workbook.sheets[0].rows.at(-1)[1], /Column filters: Status, Owner/);

  input('gliCategory', 'resolved', 'change');
  assert.deepEqual(visibleIds(), []);
  assert.match(d.querySelector('.gli-empty').textContent, /No issues match/);
  assert.ok(d.getElementById('gliFilter-status'));
  (await filter('status')).querySelector('[data-filter-clear]').click();
  assert.deepEqual(visibleIds(), ['0002']);
  await ui.handle(d.querySelector('[data-gli="clear-column-filters"]'));
  input('gliCategory', 'all', 'change');
  assert.deepEqual(visibleIds(), ['0001', '0002', '0003', '0004']);
  const blanks = await filter('owner');
  blanks.querySelector('[data-filter-all]').click();
  selectValue(blanks, '(Blanks)', true);
  apply(blanks);
  assert.deepEqual(visibleIds(), ['0004']);
  input('gliQuery', 'Password');
  input('gliCategory', 'open', 'change');
  x.setProject('q');
  assert.equal(d.getElementById('gliQuery').value, '');
  x.setProject('p');
  assert.equal(d.getElementById('gliQuery').value, 'Password');
  assert.equal(d.getElementById('gliCategory').value, 'open');
  assert.deepEqual(visibleIds(), ['0004']);
  const reopened = fixture(t, { state: copy(x.state()), storage: { ...w.localStorage } });
  assert.equal(reopened.d.getElementById('gliDisplay').value, 'table');
  assert.equal(reopened.d.getElementById('gliQuery').value, 'Password');
  assert.equal(reopened.d.querySelector('.gli-issue-table tbody tr td').textContent, '0004');
  reopened.setOwner('other');
  assert.equal(reopened.d.getElementById('gliQuery').value, '');
});

test('Go-Live reads a text file as issue lines and rejects stale imports after a project change', async t=>{
  const x=fixture(t),{ui}=x;
  await ui.loadFile({name:'issues.txt',size:40,text:async()=> 'First issue, with a comma\nSecond issue'});
  await ui.handle({dataset:{gli:'commit-import'}});
  assert.equal(x.state().projects[0].goLiveIssues[0].title,'First issue, with a comma');
  assert.equal(x.state().projects[0].goLiveIssues.length,2);
  let finish;
  const pending=ui.loadFile({name:'delayed.txt',size:10,text:()=>new Promise(resolve=>{finish=resolve;})});
  x.setProject('q');finish('Private issue');
  await assert.rejects(pending,/switching projects/);
  assert.equal(x.state().projects[1].goLiveIssues,undefined);
  assert.doesNotMatch(x.d.body.textContent,/Private issue/);
});

test('Issue tools share project statuses and apply personal views to the full pivot', async t => {
  const x = fixture(t);
  const {d, ui, input, w} = x;
  const action = gli => ui.handle({dataset:{gli}});
  const dialog = () => d.querySelector('#gliSettingsDialog');
  const field = name => dialog().querySelector('[name="'+name+'"]');
  const click = tool => dialog().querySelector('[data-gli-tool="'+tool+'"]').click();
  await action('open-import');
  input('gliPaste','Issue\tStatus\tCost\n' + Array.from({length:24},(_,i)=>
    'Order '+i+'\t'+(i===0?'Open':'Verified')+'\t2').join('\n'));
  await action('preview-paste');
  await action('commit-import');
  await action('statuses');
  field('name').value = 'Verified';
  field('group').value = 'resolved';
  click('save');
  assert.equal(d.querySelectorAll('.gli-stats strong')[3].textContent,'23');
  input('gliCategory','resolved','change');
  await action('views');
  field('name').value = 'Accepted';
  click('create');
  await action('clear-view');
  input('gliViews','0','change');
  assert.equal(d.getElementById('gliCategory').value,'resolved');
  await action('pivot');
  field('values').value = '["Cost",1]';
  field('calc').value = 'sum';
  field('calc').dispatchEvent(new w.Event('change',{bubbles:true}));
  assert.equal(dialog().querySelector('tbody tr:last-child td:last-child').textContent,'46');
  dialog().close();
  await action('columns');
  field('label').value = 'Reference';
  click('save');
  await action('format');
  field('key').value = 'status';
  field('value').value = 'Verified';
  click('save');
  assert.equal(d.querySelector('.gli-issue-table th').textContent,'Reference');
  assert.ok(d.querySelector('.gli-issue-table tbody td[style]'));
  x.setProject('q');
  assert.equal(d.getElementById('gliViews').options.length,1);
  x.setProject('p');
  assert.equal(d.getElementById('gliViews').options.length,2);
  x.setOwner('two');
  assert.equal(d.getElementById('gliViews').options.length,1);
  assert.equal(d.querySelectorAll('.gli-stats strong')[3].textContent,'23');
});
