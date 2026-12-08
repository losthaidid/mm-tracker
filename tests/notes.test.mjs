import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {JSDOM} from 'jsdom';
const copy=x=>JSON.parse(JSON.stringify(x));
function setup(t,{ui=false}={}){
 const dom=new JSDOM('<div id="view"></div><dialog id="modal"><div id="modalBody"></div></dialog>',{url:'https://example.test',runScripts:'outside-only',pretendToBeVisual:true});t.after(()=>dom.window.close());const w=dom.window,d=w.document;w.Blob=Blob;w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};w.HTMLDialogElement.prototype.close=function(){this.open=false;};
 for(const file of ['notes-engine.js',...(ui?['notes.js']:[])])w.eval(readFileSync(new URL('../'+file,import.meta.url),'utf8'));
 const E=w.WorkHubNotesEngine;let state={projects:[{id:'p',name:'Project Alpha'},{id:'p2',name:'Project Beta'}],projectCompanies:[{id:'c1',projectId:'p',name:'Company Alpha',active:true},{id:'c2',projectId:'p',name:'Company Beta',active:true}],tickets:[{id:'t',ticket:'T-01',description:'Sample ticket'}],workhub:{notes:[{id:'legacy',title:'Knowledge note',body:'Keep this'}]}};E.upgrade(state);
 let owner='owner',ready=true,writes=0,fail=false,editor;const cloud={};const timers=new Map();let seq=0;w.setTimeout=fn=>{const id=++seq;timers.set(id,fn);return id;};w.clearTimeout=id=>timers.delete(id);w.setInterval=()=>0;
 const render=()=>{if(!editor.patchRender())d.getElementById('view').innerHTML=editor.render();editor.mount();};
 if(ui){editor=w.WorkHubNotes.install({state:()=>state,owner:()=>owner,ready:()=>ready,can:()=>true,cloud:()=>cloud,render,tell(){},navigate(){},download(){},mutate(fn){if(fail)throw Error('Save blocked for review');const next=copy(state);fn(next);E.validate(next);state=next;writes++;render();return true;},openModal(title,body){d.getElementById('modalBody').innerHTML=body;d.getElementById('modal').showModal();},closeModal(){d.getElementById('modal').close();}});render();}
 return{w,d,E,ui:editor,state:()=>state,writes:()=>writes,timers,cloud,advance(){for(const [id,fn]of [...timers]){timers.delete(id);fn();}},block(value){fail=value;},account(id){owner=id;editor.sync();},signOut(){ready=false;editor.sync();},edit(name,value){const el=d.querySelector('#ntEditorForm [name="'+name+'"]');el.value=value;el.dispatchEvent(new w.Event('input',{bubbles:true}));return el;},render};
}
test('Notes upgrades preserve Knowledge and add one empty bounded notebook store',t=>{const x=setup(t),before=copy(x.state().workhub.notes);assert.deepEqual(copy(x.E.store(x.state())),{version:1,notebooks:[],notes:[]});x.E.upgrade(x.state());assert.deepEqual(copy(x.state().workhub.notes),before);x.E.validate(x.state());});
test('Notes save defaults, bounds and notebook names survive a JSON backup round trip',t=>{const {E,state}=setup(t),d=state(),b=E.notebook(d,'','Meetings'),draft=E.create(b.id);draft.body='Remember this';const n=E.put(d,draft);assert.equal(n.title,'Untitled note');const restored=JSON.parse(JSON.stringify(d));E.upgrade(restored);E.validate(restored);assert.equal(E.store(restored).notes[0].body,'Remember this');assert.throws(()=>E.notebook(d,'',' meetings '),/different notebook names/);});
test('Notes reject stale edits without overwriting the other version and bound earlier text versions',t=>{const {E,state}=setup(t),d=state(),draft=E.create();draft.title='Original';let n=copy(E.put(d,draft));const base=copy(n);n.body='Other device';E.put(d,n,base);draft.body='My unsaved text';assert.throws(()=>E.put(d,draft,base),/changed elsewhere/);assert.equal(E.store(d).notes[0].body,'Other device');for(let i=0;i<6;i++){const old=copy(E.store(d).notes[0]);if(old.history[0])old.history[0].at='2020-01-01T00:00:00Z';E.store(d).notes[0]=copy(old);E.put(d,{...old,body:'Version '+i},old);}assert.equal(E.store(d).notes[0].history.length,3);E.validate(d);});
test('Notes search covers title, content and tags, with separate pin and recoverable trash views',t=>{const {E,state}=setup(t),d=state();for(const [title,body,tags,pinned,trashed]of [['A','meeting details','work',false,false],['B','idea','personal',true,false],['C','hidden','work',false,true]])E.put(d,{...E.create(),title,body,tags,pinned,trashed});assert.equal(E.find(d,{query:'DETAILS'}).length,1);assert.equal(E.find(d,{query:'personal',filter:'pinned'})[0].title,'B');assert.equal(E.find(d,{filter:'trash'})[0].title,'C');assert.equal(E.find(d).length,2);});
test('Notes validation rejects malformed backups and excessive body, company IDs or history',t=>{const {E,state}=setup(t),d=state(),note={...E.create(),title:'Safe'};E.put(d,note);for(const bad of [{body:'x'.repeat(32768)},{companyIds:['x','x']},{notebookId:'missing'},{history:[null]},{pinned:'yes'},{updatedAt:'bad'}]){const next=copy(d);Object.assign(E.store(next).notes[0],bad);assert.throws(()=>E.validate(next));}});
test('Notes Markdown escapes raw HTML and unsafe URLs while rendering headings, checklists and safe links',t=>{const {E,d}=setup(t);d.body.innerHTML=E.markdown('# Heading\n**Bold** and *italic*\n- [ ] Next action\n[Site](https://example.test/path)\n[Unsafe](javascript:alert(1))\n<img src=x onerror=alert(1)>\n[Trick](https://example.test/&quot;onmouseover=&quot;bad)');assert.equal(d.querySelector('h2').textContent,'Heading');assert.equal(d.querySelectorAll('input[type="checkbox"]').length,1);assert.equal(d.querySelectorAll('script,img,[onmouseover],[onerror]').length,0);assert.equal(d.querySelectorAll('a').length,2);assert.equal(d.querySelector('a').rel,'noopener noreferrer');});
test('Notes autosave retains the same editor, caret and pending text through application renders',t=>{const x=setup(t,{ui:true});x.ui.open();const title=x.edit('title','A calm page'),body=x.edit('body','Keep the words and cursor');body.focus();body.setSelectionRange(5,9);const form=x.d.getElementById('ntEditorForm');x.advance();assert.equal(x.writes(),1);assert.equal(x.d.getElementById('ntEditorForm'),form);assert.equal(x.d.getElementById('ntBody'),body);assert.equal(x.d.activeElement,body);assert.equal(body.selectionStart,5);assert.equal(body.selectionEnd,9);assert.equal(x.state().workhub.notebook.notes[0].title,title.value);assert.equal(x.state().workhub.notes[0].body,'Keep this');x.render();assert.equal(x.d.getElementById('ntBody'),body);assert.equal(x.ui.close(),true);assert.equal(x.d.getElementById('notesRoom'),null);});
test('Notes failed saves retain drafts, prevent closing and retry successfully',t=>{const x=setup(t,{ui:true});x.ui.open();x.edit('body','Unsaved draft');x.block(true);assert.equal(x.ui.close(),false);assert.ok(x.d.getElementById('notesRoom').open);assert.match(x.d.getElementById('ntSaveStatus').textContent,/blocked/);assert.equal(x.writes(),0);x.block(false);assert.equal(x.ui.close(),true);assert.equal(x.state().workhub.notebook.notes[0].body,'Unsaved draft');});
test('Notes account changes cancel queued writes and remove private editor and notebook forms',t=>{const x=setup(t,{ui:true});x.ui.open();x.edit('body','PRIVATE');x.account('other-owner');x.advance();assert.equal(x.writes(),0);assert.equal(x.d.getElementById('notesRoom'),null);x.ui.open();x.edit('body','SECOND');x.signOut();x.advance();assert.equal(x.writes(),0);assert.equal(x.d.getElementById('notesRoom'),null);});
test('Notes close flushes the debounce, blank drafts stay unsaved and Ctrl+S saves in place',t=>{const x=setup(t,{ui:true});x.ui.open();assert.equal(x.ui.close(),true);assert.equal(x.writes(),0);x.ui.open();x.edit('body','Immediate close');assert.equal(x.ui.close(),true);x.advance();assert.equal(x.writes(),1);const id=x.state().workhub.notebook.notes[0].id;x.ui.open(id);const body=x.edit('body','Explicit save');body.dispatchEvent(new x.w.KeyboardEvent('keydown',{key:'s',ctrlKey:true,bubbles:true,cancelable:true}));assert.equal(x.writes(),2);assert.equal(x.state().workhub.notebook.notes[0].body,'Explicit save');});
test('Notes preview toggles live checklists, formatting preserves focus and project changes clear old companies',async t=>{const x=setup(t,{ui:true});x.ui.open();const body=x.edit('body','- [ ] Prepare\nWords');body.focus();body.setSelectionRange(16,21);await x.ui.handle({dataset:{nt:'format',format:'bold'}});assert.equal(x.d.activeElement,body);assert.match(body.value,/\*\*/);await x.ui.handle({dataset:{nt:'preview'}});const check=x.d.querySelector('[data-nt-check]');check.checked=true;check.dispatchEvent(new x.w.Event('change',{bubbles:true}));assert.match(body.value,/- \[x\] Prepare/);const project=x.d.getElementById('ntProject');project.value='p';project.dispatchEvent(new x.w.Event('change',{bubbles:true}));const company=x.d.querySelector('[name="companyIds"]');company.checked=true;company.dispatchEvent(new x.w.Event('change',{bubbles:true}));x.ui.flush();assert.deepEqual(copy(x.state().workhub.notebook.notes[0].companyIds),['c1']);project.value='p2';project.dispatchEvent(new x.w.Event('change',{bubbles:true}));x.ui.flush();assert.deepEqual(copy(x.state().workhub.notebook.notes[0].companyIds),[]);});
test('Notes detect concurrent text edits and preserve both when saving a copy',async t=>{const x=setup(t,{ui:true}),n={...x.E.create(),title:'Original',body:'Text'};x.E.put(x.state(),n);x.ui.open(n.id);x.edit('body','My draft');x.state().workhub.notebook.notes[0].body='Other version';assert.equal(x.ui.flush(),false);assert.equal(x.d.getElementById('ntSaveCopy').hidden,false);await x.ui.handle({dataset:{nt:'save-copy'}});assert.equal(x.state().workhub.notebook.notes.length,2);assert.equal(x.state().workhub.notebook.notes[0].body,'Other version');assert.equal(x.state().workhub.notebook.notes[1].body,'My draft');});
test('Notes restore from Trash and filter/search without replacing the search control',async t=>{const x=setup(t,{ui:true});x.ui.open();x.edit('title','Find me');x.edit('body','Needle');x.ui.flush();const id=x.state().workhub.notebook.notes[0].id;await x.ui.handle({dataset:{nt:'trash'}});assert.equal(x.state().workhub.notebook.notes[0].trashed,true);await x.ui.handle({dataset:{nt:'filter',filter:'trash'}});assert.ok(x.d.querySelector('[data-nt="restore"]'));await x.ui.handle({dataset:{nt:'restore',id}});await x.ui.handle({dataset:{nt:'filter',filter:'all'}});const search=x.d.getElementById('ntSearch');search.focus();search.value='needle';search.dispatchEvent(new x.w.Event('input',{bubbles:true}));assert.equal(x.d.activeElement,search);assert.equal(x.d.querySelectorAll('.nt-card').length,1);});

test('Notes formatting shortcuts and editable tables persist as safe Markdown', async t => {
  const x = setup(t, { ui: true });
  x.ui.open();
  const body = x.edit('body', 'Highlight me\n\n- [ ] Check later');
  const key = (value, extra) => body.dispatchEvent(new x.w.KeyboardEvent('keydown', {
    key: value, bubbles: true, cancelable: true, ctrlKey: true, ...extra,
  }));
  body.focus();
  body.setSelectionRange(0, 12);
  key('H', { shiftKey: true });
  assert.match(body.value, /^==Highlight me==/);
  key('b');
  assert.match(body.value, /^==\*\*Highlight me\*\*==/);
  key('i');
  assert.match(body.value, /^==\*\*\*Highlight me\*\*\*==/);
  key('i');
  assert.match(body.value, /^==\*\*Highlight me\*\*==/);
  body.setSelectionRange(body.value.length, body.value.length);
  key('Enter', { shiftKey: true });
  const cell = (row, col) => x.d.querySelector('[data-nt-row="' + row + '"][data-nt-column="' + col + '"]');
  const fill = (input, value) => {
    input.value = value;
    input.dispatchEvent(new x.w.Event('input', { bubbles: true }));
  };
  fill(cell(0, 0), 'Name');
  fill(cell(1, 0), 'A|B||C');
  await x.ui.handle({ dataset: { nt: 'table-column' } });
  fill(cell(0, 2), 'Other');
  await x.ui.handle({ dataset: { nt: 'table-apply' } });
  body.setSelectionRange(body.value.indexOf('Name'), body.value.indexOf('Name'));
  key('Enter', { shiftKey: true });
  assert.equal(cell(0, 2).value, 'Other');
  fill(cell(1, 2), '<img src=x>');
  await x.ui.handle({ dataset: { nt: 'table-apply' } });
  assert.equal(x.ui.flush(), true);
  x.d.getElementById('view').innerHTML = x.E.markdown(x.state().workhub.notebook.notes[0].body, { readOnly: true });
  assert.equal(x.d.querySelector('mark strong').textContent, 'Highlight me');
  assert.equal(x.d.querySelector('thead th').textContent, 'Name');
  assert.equal(x.d.querySelector('tbody td').textContent, 'A|B||C');
  assert.equal(x.d.querySelector('tbody td:nth-child(3)').textContent, '<img src=x>');
  assert.equal(x.d.querySelector('tbody img'), null);
  assert.equal(x.d.querySelector('#view input').disabled, true);
});

test('Notes list uses safe formatted previews for existing notes and still opens the full note', t => {
  const x = setup(t, { ui: true });
  const body = [
    '==**BSX**== and *GBB*',
    '- [x] Review `OBYC`',
    '[Guide](https://example.test/) <img src=x onerror=alert(1)>',
    '| Key | Meaning |',
    '| --- | --- |',
    '| **BSX** | Inventory posting |',
    '',
    'Full note only',
  ].join('\n');
  x.E.put(x.state(), { ...x.E.create(), title: 'Inventory accounts', body });
  x.render();
  const card = x.d.querySelector('.nt-card');
  const preview = card.querySelector('.nt-card-preview');
  assert.equal(preview.querySelector('mark strong').textContent, 'BSX');
  assert.equal(preview.querySelector('em').textContent, 'GBB');
  assert.equal(preview.querySelector('code').textContent, 'OBYC');
  assert.equal(preview.querySelector('input').disabled, true);
  assert.equal(preview.querySelector('tbody strong').textContent, 'BSX');
  assert.equal(preview.querySelector('.nt-preview-link').textContent, 'Guide');
  assert.equal(preview.querySelector('img, a, [tabindex]'), null);
  assert.doesNotMatch(preview.textContent, /==|Full note only/);
  card.querySelector('[data-nt="open"]').click();
  assert.equal(x.d.getElementById('ntBody').value, body);
  assert.equal(x.writes(), 0);
});

test('Notes bulk selection respects the search, restores from Trash and deletes selected notes atomically', async t => {
  const x = setup(t, { ui: true });
  const notes = ['SAP first', 'SAP second', 'SAP leave this', 'Outside search'].map(title =>
    x.E.put(x.state(), { ...x.E.create(), title })
  );
  x.render();
  const handle = dataset => x.ui.handle({ dataset });
  const search = x.d.getElementById('ntSearch');
  search.value = 'SAP';
  search.dispatchEvent(new x.w.Event('input', { bubbles: true }));
  await handle({ nt: 'select-mode' });
  await handle({ nt: 'select-all' });
  const choose = (id, checked) => {
    const control = x.d.querySelector('[data-nt-select-note="' + id + '"]');
    control.checked = checked;
    control.dispatchEvent(new x.w.Event('change', { bubbles: true }));
  };
  choose(notes[2].id, false);
  assert.equal(x.d.querySelector('[data-nt-selected-count]').textContent, '2 selected');
  const remove = () => handle({ nt: 'delete-selected' });
  x.w.WorkHubDialogs = { confirm: async () => false };
  await remove();
  assert.equal(x.writes(), 0);
  x.w.WorkHubDialogs.confirm = async (message, options) => {
    assert.match(message, /2 selected notes/);
    assert.equal(options.confirmLabel, 'Move to Trash');
    return true;
  };
  await remove();
  const inTrash = () => x.E.find(x.state(), { filter: 'trash' }).map(note => note.id);
  assert.deepEqual(new Set(inTrash()), new Set(notes.slice(0, 2).map(note => note.id)));
  assert.equal(x.writes(), 1);
  await handle({ nt: 'filter', filter: 'trash' });
  await handle({ nt: 'restore', id: notes[0].id });
  await handle({ nt: 'select-all' });
  x.w.WorkHubDialogs.confirm = async (message, options) => {
    assert.match(message, /SAP second/);
    assert.equal(options.confirmLabel, 'Delete permanently');
    return true;
  };
  await remove();
  assert.equal(x.writes(), 3);
  assert.deepEqual(new Set(x.E.find(x.state()).map(note => note.id)), new Set([notes[0].id, notes[2].id, notes[3].id]));
});
