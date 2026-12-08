import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync,readdirSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {PGlite} from '@electric-sql/pglite';
const read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');
const owner='11111111-1111-4111-8111-111111111111',member='22222222-2222-4222-8222-222222222222';
await import('../access-catalog.js');
const C=globalThis.WorkHubAccessCatalog;
async function setup(t){
 const db=new PGlite();t.after(()=>db.close());
 await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;create schema auth;
 create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,encrypted_password text,created_at timestamptz default now(),last_sign_in_at timestamptz);
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 grant usage on schema auth to anon,authenticated;grant execute on function auth.uid() to anon,authenticated;
 insert into auth.users(id,email,encrypted_password,email_confirmed_at) values('${owner}','owner@example.test','hashed',now());`);
 await db.exec(read('cloud-schema.sql'));
 await db.exec(read('supabase/user-management.sql'));
 await db.exec(read('supabase/access-catalog.sql'));
 await db.exec(read('supabase/bootstrap-owner.sql'));
 const sign=async(id=owner,role='authenticated')=>{await db.exec('reset role;set role '+role);await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);};
 const command=async(action,target=null,payload={})=>(await db.query('select public.workhub_admin_command($1,$2,$3::jsonb) as value',[action,target,JSON.stringify(payload)])).rows[0].value;
 const add=async(perms=C.preset())=>{await sign('','anon');await db.query("select public.workhub_request_access('member@example.test','Sample member','Testing')");await sign();const request=(await command('list')).requests[0];await command('approve',request.id,{permissions:perms});await db.exec('reset role');await db.query('insert into auth.users(id,email,encrypted_password) values($1,$2,$3)',[member,'member@example.test','hashed']);await sign(member);};
 return{db,sign,command,add};
}
const doc=data=>({app:'mm-ticket-tracker',version:9,data:{tickets:[],trackers:[],tasks:[],specs:[],schedule:[],projects:[{id:'p1',name:'Private project',code:'ABC'}],activeProjectId:'p1',projectCompanies:[],lists:{codes:[]},calendarMonth:'2026-10',source:'',preferences:{hiddenTabs:[]},workhub:{},...data}});
const save=(db,d,rev,id=randomUUID())=>db.query('select * from public.save_mm_tracker($1::jsonb,$2,$3)',[JSON.stringify(d),rev,id]);
test('Access database: requests do not create accounts; only owner approval provisions immutable member permissions',async t=>{
 const {db,sign,command,add}=await setup(t);
 await db.exec('reset role');await assert.rejects(db.query('insert into auth.users(id,email) values($1,$2)',[member,'member@example.test']),/owner approval/i);
 await sign('','anon');await db.query("select public.workhub_request_access('member@example.test','Sample member','Testing')");
 await assert.rejects(db.query('select * from public.workhub_access_requests'),e=>e.code==='42501');
 await assert.rejects(command('list'),e=>e.code==='42501');
 await db.exec('reset role');assert.equal((await db.query('select count(*) from auth.users')).rows[0].count,1);
 await add();
 assert.equal((await db.query('select public.workhub_my_access() as value')).rows[0].value.role,'member');
 await assert.rejects(command('list'),e=>e.code==='42501');
 await assert.rejects(db.query("update public.workhub_members set role='owner' where user_id=$1",[member]),e=>e.code==='42501');
 await sign();assert.equal((await command('list')).requests[0].status,'invited');
});
test('Access database: checked saving, projected reads and CRUD permissions preserve blocked data and deny escalation',async t=>{
 const {db,sign,command,add}=await setup(t);await add();
 const before=doc({tasks:[{id:'t1',task:'Original'}],workhub:{notebook:{notes:[{id:'secret-note',title:'PRIVATE_NOTE_MARKER'}]},validator:{templates:[]}}});
 await save(db,before,0);
 await sign();const perms=C.preset();perms.notes={mode:'hidden'};perms.tasks={mode:'use',create:true,edit:false,delete:false};perms.validator={mode:'view'};
 await command('permissions',member,{version:1,permissions:perms});await sign(member);
 assert.equal((await db.query('select * from public.mm_tracker_documents')).rows.length,0);
 const view=(await db.query('select * from public.load_mm_tracker()')).rows[0];assert.doesNotMatch(JSON.stringify(view),/PRIVATE_NOTE_MARKER/);
 const edited=structuredClone(view.document);edited.data.tasks[0].task='Tampered';await assert.rejects(save(db,edited,1),e=>e.code==='42501');
 const extra=structuredClone(view.document);extra.data.tasks.push({id:'t2',task:'New'});extra.data.workhub.notebook={notes:[]};await save(db,extra,1);
 await db.exec('reset role');const full=(await db.query('select document from public.mm_tracker_documents where user_id=$1',[member])).rows[0].document;assert.match(JSON.stringify(full),/PRIVATE_NOTE_MARKER/);
 await sign(member);const deleted=structuredClone(extra);deleted.data.tasks=[];await assert.rejects(save(db,deleted,2),e=>e.code==='42501');
 await db.query("select public.save_mm_tracker($1::jsonb,2,$2)",[JSON.stringify(extra),randomUUID()]);
 await sign();assert.equal((await db.query('select * from public.load_mm_tracker()')).rows.length,0);
});
test('Access database: suspension takes effect for existing JWT claims, version checks and owner protections hold',async t=>{
 const {db,sign,command,add}=await setup(t);await add();await save(db,doc({}),0);await sign();
 await assert.rejects(command('suspend',owner,{version:1}),/Owner account is protected/);
 await assert.rejects(command('permissions',member,{version:99,permissions:C.preset()}),e=>e.code==='PT409');
 await command('suspend',member,{version:1});await sign(member);
 await assert.rejects(db.query('select * from public.load_mm_tracker()'),e=>e.code==='42501');await assert.rejects(save(db,doc({}),1),e=>e.code==='42501');
 await sign();await command('activate',member,{version:2});await sign(member);assert.equal((await db.query('select * from public.load_mm_tracker()')).rows.length,1);
});
test('Access database: deletion preview is guarded against workspace changes, cascades records and prevents re-registration',async t=>{
 const {db,sign,command,add}=await setup(t);await add();await save(db,doc({tasks:[{id:'t1',task:'Demo'}]}),0);await sign();
 const p=await command('preview-delete',member);assert.equal(p.counts.tasks,1);assert.equal(p.revision,1);
 await assert.rejects(command('begin-delete',member,{version:1,email:'wrong@example.test',revision:1}),/Type the account email/);
 await assert.rejects(command('begin-delete',member,{version:1,email:p.email,revision:0}),e=>e.code==='PT409');
 await command('begin-delete',member,{version:1,email:p.email,revision:1});await sign(member);await assert.rejects(db.query('select * from public.load_mm_tracker()'),e=>e.code==='42501');
 await db.exec('reset role');await db.query('delete from auth.users where id=$1',[member]);assert.equal((await db.query('select * from public.mm_tracker_documents')).rows.length,0);
 await assert.rejects(db.query('insert into auth.users(id,email) values($1,$2)',[member,'member@example.test']),/owner approval/i);
 await assert.rejects(db.query('delete from auth.users where id=$1',[owner]),/Owner account is protected/);
 await sign();assert.ok((await command('list')).history.some(h=>h.action==='account-deleted'));
});

test('Access database: validation runs are permitted independently of template editing and a new restricted workspace stays loadable',async t=>{
 const {db,sign,command,add}=await setup(t);await add();
 const full=doc({workhub:{validator:{templates:[{id:'schema-1',name:'Keep this'}],runs:[]}}});await save(db,full,0);
 await sign();const perms=C.preset('view');perms.workspace=C.preset().workspace;perms.validator={mode:'use',run:true,export:true,create:false,edit:false,delete:false};
 await command('permissions',member,{version:1,permissions:perms});await sign(member);
 const run=structuredClone(full);run.data.workhub.validator.runs.push({id:'run-1',rows:5,errors:0});await save(db,run,1);
 const changed=structuredClone(run);changed.data.workhub.validator.templates[0].name='Tampered';await assert.rejects(save(db,changed,2),e=>e.code==='42501');
 await db.exec('reset role');await db.query('delete from public.mm_tracker_documents where user_id=$1',[member]);await sign();
 const tasks=C.preset('hidden');tasks.tasks={mode:'use',create:true,edit:true,delete:true,run:true,export:true};tasks.workspace=C.preset().workspace;
 await command('permissions',member,{version:2,permissions:tasks});await sign(member);await save(db,doc({tasks:[{id:'new-task',task:'Hello'}]}),0);
 const loaded=(await db.query('select * from public.load_mm_tracker()')).rows[0];assert.equal(loaded.document.data.projects.length,1);assert.equal(loaded.document.data.projects[0].id,'project-default');assert.equal(loaded.document.data.tasks[0].task,'Hello');
});
test('Access database: saved validation profiles enforce create, edit and delete permissions, including a first profile',async t=>{
 const {db,sign,command,add}=await setup(t);await db.exec("update public.workhub_feature_catalog set paths=array_remove(paths,'workhub.validator.profiles') where id='validator'");for(let i=0;i<2;i++)await db.exec(read('supabase/migrations/20261029024903_validation_profiles_access_path.sql'));assert.equal((await db.query("select cardinality(array_positions(paths,'workhub.validator.profiles')) as copies from public.workhub_feature_catalog where id='validator'")).rows[0].copies,1);await add();const full=doc({workhub:{validator:{templates:[{id:'schema',name:'Keep'}],runs:[]}}});await save(db,full,0);
 const profile={id:'profile',templateId:'schema',name:'PRIVATE_PROFILE',ruleIds:['a'],referenceChecks:[]},first=structuredClone(full);first.data.workhub.validator.profiles=[profile];
 await sign();const perms=C.preset('view');perms.validator={mode:'use',run:true,export:true,create:true,edit:false,delete:false};await command('permissions',member,{version:1,permissions:perms});await sign(member);
 C.assertChange({role:'member',status:'active',permissions:perms},full.data,first.data);const restored=structuredClone(first.data);C.restoreDerived({role:'member',status:'active',permissions:perms},full.data,restored);assert.equal(restored.workhub.validator.profiles.length,1);
 await save(db,first,1);const edited=structuredClone(first);edited.data.workhub.validator.profiles[0].name='Changed';await assert.rejects(save(db,edited,2),e=>e.code==='42501');const deleted=structuredClone(first);deleted.data.workhub.validator.profiles=[];await assert.rejects(save(db,deleted,2),e=>e.code==='42501');
 await sign();perms.validator={mode:'use',run:true,create:false,edit:true,delete:false};await command('permissions',member,{version:2,permissions:perms});await sign(member);await save(db,edited,2);const extra=structuredClone(edited);extra.data.workhub.validator.profiles.push({...profile,id:'another'});await assert.rejects(save(db,extra,3),e=>e.code==='42501');
 await sign();perms.validator={mode:'hidden'};await command('permissions',member,{version:3,permissions:perms});await sign(member);const projected=(await db.query('select * from public.load_mm_tracker()')).rows[0].document;assert.doesNotMatch(JSON.stringify(projected),/PRIVATE_PROFILE|Changed|ruleIds/);
 await sign();perms.validator={mode:'use',run:true,create:false,edit:false,delete:true};await command('permissions',member,{version:4,permissions:perms});await sign(member);await save(db,deleted,3);
});

test('Access database: SAP Tables uses scoped record creation and retains private annotations when access is hidden', async t => {
  const { db, sign, command, add } = await setup(t);
  await db.exec("delete from public.workhub_feature_catalog where id='studio.tables'");
  const registration = read('supabase/sap-tables-access.sql');
  await db.exec(registration);
  await db.exec(registration);
  const permissions = C.preset('view');
  permissions.studio = { mode: 'use', create: true, edit: true };
  permissions.workspace = C.preset().workspace;
  permissions['studio.tables'] = { mode: 'use', create: true };
  const legacyPermissions = { ...permissions };
  delete legacyPermissions['studio.tables'];
  await add(legacyPermissions);
  const profile = {
    status: 'active',
    role: 'member',
    permissions: C.normalize(legacyPermissions),
  };
  assert.equal(C.can(profile, 'studio.tables'), false);
  await sign();
  await command('permissions', member, { version: 1, permissions });
  await sign(member);
  const initial = doc({ projects: [{ id: 'project-default', name: 'SAP Projects', code: '' }], activeProjectId: 'project-default' });
  const created = structuredClone(initial);
  created.data.workhub.sapTables = { records: [{ id: 'z-1', code: 'ZMM_AUDIT', notes: 'PRIVATE_TABLE' }] };
  C.assertChange({ ...profile, permissions }, initial.data, created.data);
  await save(db, created, 0);
  const changed = structuredClone(created);
  changed.data.workhub.sapTables.records[0].notes = 'Updated';
  await assert.rejects(save(db, changed, 1), error => error.code === '42501');
  await sign();
  permissions['studio.tables'] = { mode: 'use', edit: true };
  await command('permissions', member, { version: 2, permissions });
  await sign(member);
  changed.data.workhub.sapTables.standard = {
    EKPO: { favorite: true, archived: false, notes: 'PRIVATE_NOTE' },
  };
  await save(db, changed, 1);
  await sign();
  permissions['studio.tables'] = { mode: 'hidden' };
  await command('permissions', member, { version: 3, permissions });
  await sign(member);
  const view = (await db.query('select * from public.load_mm_tracker()')).rows[0].document;
  assert.doesNotMatch(JSON.stringify(view), /ZMM_AUDIT|PRIVATE_NOTE/);
  await save(db, view, 2);
  await db.exec('reset role');
  const saved = (await db.query('select document from public.mm_tracker_documents where user_id=$1', [member])).rows[0].document;
  assert.deepEqual(saved.data.workhub.sapTables, changed.data.workhub.sapTables);
});

test('Access database: unrelated edits retain filtered history, reminders and record metadata with idempotent retries',async t=>{
 const {db,sign,command,add}=await setup(t);await add();
 const before=doc({tickets:[{id:'ticket-1',description:'Before'}],tasks:[{id:'task-1',task:'PRIVATE_TASK'}],workhub:{
  workLibrary:{events:[{id:'event-secret',kind:'tasks',title:'PRIVATE_HISTORY'},{id:'event-visible',kind:'tickets',title:'Ticket created'}],eventsDropped:0},
  reminders:[{id:'reminder-secret',kind:'tasks',title:'PRIVATE_REMINDER'},{id:'reminder-visible',kind:'tickets',title:'Ticket reminder'}],
  batchA:{records:[{id:'metadata-secret',kind:'tasks',title:'PRIVATE_METADATA'},{id:'metadata-visible',kind:'tickets',title:'Ticket metadata'}]}
 }});await save(db,before,0);await sign();const perms=C.preset();perms.tasks={mode:'hidden'};await command('permissions',member,{version:1,permissions:perms});await sign(member);
 const view=(await db.query('select * from public.load_mm_tracker()')).rows[0].document;assert.doesNotMatch(JSON.stringify(view),/PRIVATE_/);
 view.data.tickets[0].description='After';const mutation=randomUUID();await save(db,view,1,mutation);await save(db,view,1,mutation);
 await db.exec('reset role');const stored=(await db.query('select document,revision from public.mm_tracker_documents where user_id=$1',[member])).rows[0];assert.equal(stored.revision,2);assert.equal(stored.document.data.tickets[0].description,'After');for(const marker of ['PRIVATE_TASK','PRIVATE_HISTORY','PRIVATE_REMINDER','PRIVATE_METADATA'])assert.ok(JSON.stringify(stored.document).includes(marker));
});

test('Access database: Files metadata is projected away and preserved across denied writes; existing Members default to hidden new features',async t=>{
 const {db,sign,command,add}=await setup(t);const permissions=C.preset();delete permissions.files;delete permissions.handover;await add(permissions);const profile=(await db.query('select public.workhub_my_access() as value')).rows[0].value;assert.equal(profile.permissions.files.mode,'hidden');assert.equal(profile.permissions.handover.mode,'hidden');
 await db.exec('reset role');await db.query('insert into public.mm_tracker_documents(user_id,document,revision,mutation_id) values($1,$2::jsonb,1,gen_random_uuid())',[member,JSON.stringify(doc({workhub:{driveFiles:{version:1,clientId:'PUBLIC_CLIENT',files:[{id:'f1',name:'PRIVATE_DRIVE_FILENAME',webViewLink:'https://drive.google.com/PRIVATE_DRIVE_LINK'}]}}}))]);await sign(member);const view=(await db.query('select * from public.load_mm_tracker()')).rows[0];assert.doesNotMatch(JSON.stringify(view),/PRIVATE_DRIVE_FILENAME|PRIVATE_DRIVE_LINK|PUBLIC_CLIENT/);
 const tampered=structuredClone(view.document);tampered.data.workhub.driveFiles={version:1,clientId:'',files:[]};await save(db,tampered,1);await db.exec('reset role');const full=(await db.query('select document from public.mm_tracker_documents where user_id=$1',[member])).rows[0].document;assert.match(JSON.stringify(full),/PRIVATE_DRIVE_FILENAME/);
});
test('Access database: website design uses the existing personal settings path and keeps legacy and unrelated records intact',async t=>{
 const {db,sign,command,add}=await setup(t);await add();const initial=doc({tasks:[{id:'t1',task:'Original'}],workhub:{preferences:{theme:'forest'}}});await save(db,initial,0);
 await sign();const permissions=C.preset('view');permissions.tasks=C.preset().tasks;await command('permissions',member,{version:1,permissions});await sign(member);const edited=structuredClone(initial);edited.data.tasks[0].task='Task edit';await save(db,edited,1);const denied=structuredClone(edited);denied.data.workhub.preferences.design='clear-desk';await assert.rejects(save(db,denied,2),e=>e.code==='42501');
 await sign();permissions.workspace=C.preset().workspace;await command('permissions',member,{version:2,permissions});await sign(member);await save(db,denied,2);const loaded=(await db.query('select * from public.load_mm_tracker()')).rows[0].document;assert.deepEqual(loaded.data.tasks,edited.data.tasks);assert.deepEqual(loaded.data.workhub.preferences,{theme:'forest',design:'clear-desk'});
 let revision=3;for(const design of ['editorial','canvas','compact-pro']){const next=structuredClone(denied);next.data.workhub.preferences.design=design;await save(db,next,revision++);const current=(await db.query('select * from public.load_mm_tracker()')).rows[0].document;assert.deepEqual(current.data.tasks,edited.data.tasks);assert.deepEqual(current.data.workhub.preferences,{theme:'forest',design});}
});

test('Access database: Go-Live issues follow project edit and visibility permissions',async t=>{
 const {db,sign,command,add}=await setup(t);await add();
 const before=doc({});await save(db,before,0);
 await sign();const perms=C.preset('view');perms.specs={mode:'use',create:false,edit:true,delete:false,export:true};
 await command('permissions',member,{version:1,permissions:perms});await sign(member);
 const changed=structuredClone(before);changed.data.projects[0].goLiveIssues=[{id:'i1',title:'PRIVATE_ISSUE',extras:[{header:'Site',value:'North'}]}];
 C.assertChange({role:'member',status:'active',permissions:perms},before.data,changed.data);
 await save(db,changed,1);
 await sign();perms.specs={mode:'view'};await command('permissions',member,{version:2,permissions:perms});await sign(member);
 const readonly=structuredClone(changed);readonly.data.projects[0].goLiveIssues[0].title='Unauthorized edit';
 await assert.rejects(save(db,readonly,2),e=>e.code==='42501');
 await sign();perms.specs={mode:'hidden'};await command('permissions',member,{version:3,permissions:perms});await sign(member);
 const projected=(await db.query('select * from public.load_mm_tracker()')).rows[0].document;
 assert.doesNotMatch(JSON.stringify(projected),/PRIVATE_ISSUE|North|goLiveIssues/);
});

test('Access database: MM Configuration protects material, movement, plant and G/L settings independently of Process Hub work', async t => {
  const { db, sign, command, add } = await setup(t);
  await db.exec("delete from public.workhub_feature_catalog where id='processhub.configuration'");
  const patch = read('supabase/mm-configuration-access.sql');
  await db.exec(patch);
  await db.exec(patch);
  const legacy = C.preset('view');
  delete legacy['processhub.configuration'];
  legacy.processhub = { mode: 'use', create: true, edit: true, delete: true, run: true };
  legacy.workspace = C.preset().workspace;
  await add(legacy);
  const initial = doc({ projects: [{ id: 'project-default', name: 'SAP Projects', code: '' }], activeProjectId: 'project-default' });
  await save(db, initial, 0);
  const rights = { ...legacy, 'processhub.configuration': { mode: 'use', create: true, run: true } };
  await sign();
  await command('permissions', member, { version: 1, permissions: rights });
  await sign(member);
  const created = structuredClone(initial);
  created.data.workhub.mmConfiguration = {
    materials: [{ id: 'custom', code: 'ZSEC', notes: 'PRIVATE CONFIG' }],
    movements: [{ id: 'mov', code: 'Z09' }],
    plants: [{ id: 'plant', code: '1100' }],
    accounts: [{ id: 'account', gl: '0000001234' }],
  };
  C.assertChange({ role: 'member', status: 'active', permissions: C.normalize(rights) }, initial.data, created.data);
  await save(db, created, 1);
  const updated = structuredClone(created);
  updated.data.workhub.mmConfiguration.materials[0].notes = 'Changed';
  await assert.rejects(save(db, updated, 2), e => e.code === '42501');
  await sign();
  rights['processhub.configuration'].edit = true;
  await command('permissions', member, { version: 2, permissions: rights });
  await sign(member);
  await save(db, updated, 2);
  await sign();
  rights['processhub.configuration'] = { mode: 'hidden' };
  await command('permissions', member, { version: 3, permissions: rights });
  await sign(member);
  const view = (await db.query('select * from public.load_mm_tracker()')).rows[0].document;
  assert.doesNotMatch(JSON.stringify(view), /ZSEC|Z09|0000001234/);
  await save(db, view, 3);
  await db.exec('reset role');
  const saved = (await db.query('select document from public.mm_tracker_documents where user_id=$1', [member])).rows[0].document;
  assert.deepEqual(saved.data.workhub.mmConfiguration, updated.data.workhub.mmConfiguration);
});

test('Access database: Knowledge folders and chapter changes persist, respect hidden access and survive unrelated saves', async t => {
  const { db, sign, command, add } = await setup(t);
  await db.exec("update public.workhub_feature_catalog set paths = array['workhub.notes'] where id='knowledge'");
  const migration = read('supabase/migrations/20261123082531_knowledge_library_paths.sql');
  await db.exec(migration);
  await db.exec(migration);
  const paths = (await db.query("select paths from public.workhub_feature_catalog where id='knowledge'")).rows[0].paths;
  assert.deepEqual(paths, C.byId.get('knowledge').paths.filter(path => !['workhub.reviewCards', 'workhub.passageComments'].includes(path)));
  await add();
  const full = doc({workhub:{notes:[],knowledgeFolders:[{id:'a',parentId:'',name:'Private reading'}],knowledgeChapters:{chapter:{folderId:'a',body:'Private case study'}}}});
  await save(db,full,0);
  const perms = C.preset('view');
  perms.knowledge = {mode:'hidden'};
  perms.tasks = C.preset().tasks;
  await sign();
  await command('permissions',member,{version:1,permissions:perms});
  await sign(member);
  const load = async () => (await db.query('select * from public.load_mm_tracker()')).rows[0].document;
  const hidden = await load();
  assert.doesNotMatch(JSON.stringify(hidden),/Private reading|Private case study/);
  hidden.data.tasks.push({id:'task',task:'Prepare receipt'});
  await save(db,hidden,1);
  await sign();
  perms.knowledge = {mode:'view'};
  await command('permissions',member,{version:2,permissions:perms});
  await sign(member);
  const restored = await load();
  assert.equal(restored.data.workhub.knowledgeChapters.chapter.body,'Private case study');
  restored.data.workhub.knowledgeFolders[0].name = 'Another name';
  await assert.rejects(save(db,restored,2),e=>e.code==='42501');
});

test('Access database: break remotes only accept commands from the signed-in owner of the live break', async t => {
  const { db, sign, add } = await setup(t);
  const migration = read('supabase/migrations/20261130153500_study_capture_and_break_remote.sql');
  await db.exec(migration);
  await db.exec(migration);
  const paths = (await db.query("select paths from public.workhub_feature_catalog where id='knowledge'")).rows[0].paths;
  assert.deepEqual(paths, C.byId.get('knowledge').paths);
  const permissions = C.preset();
  permissions['presentation-break'] = { mode: 'use', run: true };
  await add(permissions);
  const id = randomUUID();
  const invoke = async (action, end = null, paused = null) => (await db.query(
    'select public.workhub_break_remote($1,$2,$3,$4) value', [action, id, end, paused])).rows[0].value;
  const end = new Date(Date.now() + 60000).toISOString();
  await sign();
  assert.equal((await invoke('start', end)).extensions, 0);
  await sign(member);
  assert.equal(await invoke('read'), null);
  assert.equal(await invoke('end'), null);
  await assert.rejects(db.query('select * from workhub_private.break_remotes'), error => error.code === '42501');
  await sign('', 'anon');
  await assert.rejects(invoke('extend'), error => error.code === '42501');
  await sign();
  assert.equal((await invoke('extend')).extensions, 1);
  assert.equal((await invoke('start', end)).extensions, 1);
  assert.equal((await invoke('end')).endRequested, true);
  await invoke('close');
  assert.equal(await invoke('read'), null);
  assert.equal(await invoke('start', end), null);
});

test('Draw Board database: concurrent objects merge and private topics isolate accounts', async t => {
 const {db,sign,command,add}=await setup(t);
 await db.exec(`create schema realtime;
   create table realtime.messages(extension text, payload jsonb);
   create function realtime.topic() returns text language sql stable as $$select current_setting('realtime.topic',true)$$;
   grant usage on schema realtime to authenticated;
   grant select,insert on realtime.messages to authenticated;
   alter table realtime.messages enable row level security;`);
 const migrations=new URL('../supabase/migrations/',import.meta.url);
 const migration=readdirSync(migrations).find(name=>name.endsWith('_draw_board.sql'));
 await db.exec(readFileSync(new URL(migration,migrations),'utf8'));
 const editing=readdirSync(migrations).find(name=>name.endsWith('_draw_board_editing.sql'));
 await db.exec(readFileSync(new URL(editing,migrations),'utf8'));
 const snapshot=async revision=>(await db.query('select public.workhub_draw_board($1) as board',[revision])).rows[0].board;
 const put=async (id,object)=>(await db.query('select public.workhub_draw_board(null,$1,$2) as board',[id,object===null ? null : JSON.stringify(object)])).rows[0].board;
 const clear=async revision=>(await db.query(`select public.workhub_draw_board($1,null,'{"clear":true}') as board`,[revision])).rows[0].board;
 const topic=async user=>db.query("select set_config('realtime.topic',$1,false)",['workhub-draw:'+user]);
 const id=randomUUID(), second=randomUUID(), data={kind:'stroke',color:'#172d38',size:5,points:[[100,120],[110,125]]};
 await sign();
 assert.deepEqual(await snapshot(null),{revision:0,objects:[]});
 assert.equal((await put(id,data)).revision,1);
 assert.equal((await put(id,data)).revision,1);
 assert.equal((await put(second,{...data,size:8})).objects.length,2);
 assert.equal(await snapshot(2),null);
 assert.deepEqual((await put(id,{...data,size:6})).objects.map(row=>row.id),[id,second]);
 assert.deepEqual((await put(id,null)).objects.map(row=>row.id),[second]);
 assert.deepEqual((await clear(3)).objects.map(row=>row.id),[second]);
 assert.equal((await clear(3)).applied,false);
 assert.deepEqual(await clear(4),{revision:5,objects:[]});
 const lateEdit=(await db.query('select public.workhub_draw_board($1,$2,$3) as board',[4,second,JSON.stringify(data)])).rows[0].board;
 assert.deepEqual(lateEdit,{revision:5,objects:[],applied:false});
 assert.equal((await put(id,data)).revision,6);
 assert.equal((await clear(4)).applied,false);
 assert.deepEqual((await snapshot(null)).objects.map(row=>row.id),[id]);
 await topic(owner);
 await db.exec("insert into realtime.messages values ('broadcast','{\"marker\":\"authorized\"}')");
 assert.equal((await db.query("select * from realtime.messages")).rows.length,1);
 await assert.rejects(db.query('select * from workhub_private.draw_boards'),e=>e.code==='42501');
 await add();
 assert.deepEqual(await snapshot(null),{revision:0,objects:[]});
 await clear(0);
 await sign();
 assert.equal((await snapshot(null)).objects.length,1);
 await sign(member);
 await topic(owner);
 assert.equal((await db.query('select * from realtime.messages')).rows.length,0);
 await assert.rejects(db.exec("insert into realtime.messages values ('broadcast','{}')"),e=>e.code==='42501');
 await sign();
 await command('suspend',member,{version:1});
 await sign(member);
 await assert.rejects(snapshot(null),e=>e.code==='42501');
 await assert.rejects(clear(0),e=>e.code==='42501');
 await sign('','anon');
 await assert.rejects(snapshot(null),e=>e.code==='42501');
 await assert.rejects(clear(0),e=>e.code==='42501');
});

test('Tonight’s Drafts database uses private Process Hub topics and atomic Draw Board edits', async t => {
 const {db,sign,add}=await setup(t);
 await db.exec(`create schema realtime;
   create table realtime.messages(id serial, extension text);
   create function realtime.topic() returns text language sql stable as $$select current_setting('realtime.topic',true)$$;
   grant usage on schema realtime to authenticated;
   grant select,insert on realtime.messages to authenticated;
   alter table realtime.messages enable row level security;`);
 const migrations = new URL('../supabase/migrations/', import.meta.url);
 for (const suffix of ['_draw_board.sql', '_draw_board_editing.sql'])
   await db.exec(readFileSync(new URL(readdirSync(migrations).find(name => name.endsWith(suffix)), migrations), 'utf8'));
 const name = readdirSync(migrations).find(name => name.endsWith('_process_remote_draw_edits.sql'));
 await db.exec(readFileSync(new URL(name, migrations), 'utf8'));
 await sign();
 const first = randomUUID(), second = randomUUID(), group = randomUUID();
 const data = { kind: 'line', size: 5, color: '#172d38', points: [[5, 5], [10, 10]] };
 for (const id of [first, second])
   await db.query('select public.workhub_draw_board(null,$1,$2)', [id, data]);
 const edit = async (revision, changes) => (await db.query(
   'select public.workhub_draw_board_batch($1,$2) as board', [revision, changes])).rows[0].board;
 const changes = { [first]: { ...data, group, locked: true }, [second]: { ...data, group, locked: true } };
 assert.equal((await edit(1, changes)).applied, false);
 assert.equal((await edit(2, { ...changes, [randomUUID()]: data })).applied, false);
 const result = await edit(2, changes);
 assert.equal(result.revision, 3);
 assert.deepEqual(result.objects.map(row => row.data.group), [group, group]);
 assert.equal((await edit(2, { [first]: null, [second]: null })).applied, false);
 const topic = 'workhub-process:' + owner + ':' + randomUUID();
 await db.query("select set_config('realtime.topic',$1,false)", [topic]);
 await db.exec("insert into realtime.messages(id,extension) values (1,'broadcast')");
 assert.equal((await db.query('select * from realtime.messages')).rows.length, 1);
 await add();
 assert.equal((await db.query('select * from realtime.messages')).rows.length, 0);
 await assert.rejects(db.exec("insert into realtime.messages(id,extension) values (2,'broadcast')"), e => e.code === '42501');
 assert.equal((await edit(3, changes)).applied, false);
});
