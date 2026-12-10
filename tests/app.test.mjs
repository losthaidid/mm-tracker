import assert from 'node:assert/strict';
import { readFileSync,writeFileSync } from 'node:fs';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';
process.env.TZ='Asia/Kuala_Lumpur';

const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const workspaceAssets=(document,selector,template)=>[...document.querySelectorAll(selector),...document.getElementById(template).content.querySelectorAll(selector)];
const copy=value=>JSON.parse(JSON.stringify(value));
const settle=async()=>{for(let i=0;i<12;i++)await Promise.resolve();};
async function unzipReport(blob){const bytes=Buffer.from(await blob.arrayBuffer()),entries={};let offset=0;while(bytes.readUInt32LE(offset)===0x04034b50){const size=bytes.readUInt32LE(offset+18),nameLength=bytes.readUInt16LE(offset+26),extraLength=bytes.readUInt16LE(offset+28),name=bytes.subarray(offset+30,offset+30+nameLength).toString(),start=offset+30+nameLength+extraLength;assert.equal(bytes.readUInt16LE(offset+8),0);entries[name]=bytes.subarray(start,start+size).toString();offset=start+size;}assert.equal(bytes.readUInt32LE(offset),0x02014b50);return entries;}
async function atmosphereChoices(ctx,values={},meet=false){
 const {api,document,window}=ctx;api.hub.atmosphere.settings();const form=document.getElementById('atmosphereForm');
 for(const [name,value]of Object.entries(values)){const field=form.elements.namedItem(name);if(field.type==='checkbox')field.checked=value;else field.value=value;}
 const submitter=form.querySelector('[value="'+(meet?'visit':'save')+'"]');form.dispatchEvent(new window.SubmitEvent('submit',{bubbles:true,cancelable:true,submitter}));await settle();
}

async function app(t,{storage={},rpcError=null,remote=null,login=true,styles=false,adventures=false,sessionLookup=null,read=null,cloudClient=true,startupTimers=null}={}){
 const dom=new JSDOM(html,{url:'https://losthaidid.github.io/mm-tracker/',runScripts:'outside-only',pretendToBeVisual:true});
 const {window}=dom;
 t.after(()=>window.close());
 window.TextEncoder=TextEncoder;window.TextDecoder=TextDecoder;window.Blob=Blob;window.setImmediate=setImmediate;window.clearImmediate=clearImmediate;
 const intervals=[],frames=new Map();let nextFrame=1;
 if(startupTimers){let timeoutId=0;window.setTimeout=(callback,delay)=>{startupTimers.set(++timeoutId,{callback,delay});return timeoutId;};window.clearTimeout=id=>startupTimers.delete(id);}else window.setTimeout=()=>0;window.setInterval=(callback,ms)=>{intervals.push({callback,ms});return intervals.length;};
 window.requestAnimationFrame=callback=>{const id=nextFrame++;frames.set(id,callback);return id;};window.cancelAnimationFrame=id=>frames.delete(id);
 const baseStyle=window.document.createElement('style');baseStyle.textContent=readFileSync(new URL('../base.css',import.meta.url),'utf8');window.document.head.append(baseStyle);
 if(styles){const style=window.document.createElement('style');style.textContent=workspaceAssets(window.document,'link[rel="stylesheet"]','workspaceStyles').map(link=>new URL(link.getAttribute('href'),window.document.baseURI).pathname.split('/').at(-1)).filter(file=>file!=='base.css').map(file=>readFileSync(new URL('../'+file,import.meta.url),'utf8')).join('\n');window.document.head.append(style);}
 window.HTMLDialogElement.prototype.showModal=function(){this.setAttribute('open','');};
 window.HTMLDialogElement.prototype.close=function(){this.removeAttribute('open');};
 window.confirm=()=>true; window.WorkHubDialogs={confirm:async(...args)=>window.confirm(...args),sync(){},configure(){}};
 if(!adventures&&!storage['mm-tracker.momo-adventures.v1'])window.localStorage.setItem('mm-tracker.momo-adventures.v1',JSON.stringify({greetings:false,antics:false,reminders:false,chases:false}));
 for(const [key,value]of Object.entries(storage))window.localStorage.setItem(key,value);
 const db={row:remote,calls:[],error:rpcError,read,selects:[]};
 const client={
  auth:{getSession:sessionLookup||(async()=>({data:{session:null},error:null})),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})},
  from:()=>({select:columns=>{db.selects.push(columns);return{eq:()=>({maybeSingle:async()=>db.read?db.read():({data:copy(db.row),error:null})})};}}),
  rpc:async(name,args)=>{
   if(name==='workhub_my_access'&&db.accessRead)return db.accessRead();
   if(name==='workhub_my_access')return{data:db.access||{userId:window.api?.cloud.user?.id||'11111111-1111-4111-8111-111111111111',role:'owner',status:'active',version:1,permissions:window.WorkHubAccessCatalog.preset(),needsPassword:false},error:db.accessError||null};
   if(name==='load_mm_tracker'||name==='load_mm_tracker_revision')return{data:db.row?[copy(db.row)]:[],error:null};
   if(name==='workhub_storage_usage')return{data:{recordBytes:1234,storedDocumentBytes:456,revision:db.row?.revision||0,project:{databaseBytes:1000000}},error:null};
   if(name==='workhub_request_access'){db.request=copy(args);return{data:{received:true},error:null};}
   db.calls.push({name,args:copy(args)});
   if(db.error)return{data:null,error:db.error};
   if(db.row?.mutation_id===args.p_mutation_id)return{data:[{revision:db.row.revision,mutation_id:db.row.mutation_id}],error:null};
   if((db.row?.revision||0)!==args.p_expected_revision)return{data:null,error:{code:'PT409',message:'Another device saved newer records.'}};
   db.row={document:copy(args.p_document),revision:(db.row?.revision||0)+1,mutation_id:args.p_mutation_id,updated_at:new Date().toISOString()};
   return{data:[{revision:db.row.revision,mutation_id:db.row.mutation_id,updated_at:db.row.updated_at}],error:null};
  }
 };
 if(cloudClient)window.MMTrackerSupabase={createClient:()=>client};
 // Use production's script order, replacing only the network client with the stub above.
 for(const script of workspaceAssets(window.document,'script[src]','workspaceScripts')){const file=new URL(script.getAttribute('src'),window.document.baseURI).pathname.split('/mm-tracker/')[1];if(!['supabase-client.js','workspace-loader.js','app.js','website-dialogs.js'].includes(file))window.eval(readFileSync(new URL('../'+file,import.meta.url),'utf8'));}
 window.eval(readFileSync(new URL('../app.js',import.meta.url),'utf8')+`\nwindow.api={
  hub,access,filesLibrary,handoverWorkspace,projectItemsWorkspace,userManagement,editVisibility,saveVisibility,workspaceReset,scheduleTimeStatus,reviewPastPlans,queueCloudReview,state:()=>state,steps:()=>STEPS,cloud,KEY,payload,parseBackup,emptyState,validate,mutate,loadCloud,flushCloud,refreshCloud,retryCloud,closeModal,
  openMMAreaManager,saveMMAreas,editLists,saveLists,editMMAreaDraft,canonicalArea,summarizeGovernanceRows,
  renderProjectCompanies,editCompany,saveCompany,editProcess,saveProcess,editProject,saveProject,
  browserMigrationAction,notice,action,projectMMAreas,editRecord,saveEdit,editSubItem,saveSubItem,openSubItems,editTaskSub,saveTaskSub,openRangeEditor,saveRange,scheduleEntries,viewBooking,workhubAction,workhubChange,rangeSegments,rangeTimes,editPlan,savePlan,reportModel,reportDashboard,exportReport,scheduleMonthMetrics,formatDuration,
  showTab(value){tab=value;render();},showProjectItems(){tab='specs';projectView='items';render();},setMonth(value){month=value;},
  async login(){cloud.user={id:'11111111-1111-4111-8111-111111111111',email:'owner@example.com'};await access.load(cloud.user);cloud.ready=true;cloud.key='mm-tracker.cloud.v1:'+cloudConfig.project+':'+cloud.user.id;cloud.status='Saved to Supabase';persistCloudCache();notice();render();},
  showCompanies(){tab='specs';projectView='companies';render();}
 };`);
 await settle();
 // Flush the initial auth promise chain without resolving deliberately stalled requests.
 await new Promise(resolve=>setImmediate(resolve));
 if(login)await window.api.login();
 return{window,document:window.document,api:window.api,db,intervals,frames};
}

async function solutionWorkspace(ctx,copySample=false){
 const {api,document}=ctx;api.showTab('specs');await api.action(document.querySelector('[data-action="project-view"][data-view="solution"]'));const ui=api.hub.solution;
 if(copySample){document.querySelector('[data-ss="sample-copy"]').click();const f=document.getElementById('ssStudioForm');ui.submit(f);await settle();}
 return ui;
}
test('Batch C: new-ticket twins preview earlier cases without replacing the draft, saving or duplicating a record',async t=>{
 const {api,document,db,window}=await app(t);api.editRecord('tickets');let form=document.getElementById('editForm');fill(form,{ticket:'OLD-01',description:'Connection timeout while uploading files',history:'Fixed by changing the endpoint configuration.',pic:'Rina'});api.saveEdit(form);await settle();const id=api.state().tickets[0].id,calls=db.calls.length;
 api.editRecord('tickets');form=document.getElementById('editForm');assert.ok(form.querySelector('.bc-twins'));fill(form,{ticket:'NEW-02',description:'Connection timeout while uploading files'});api.hub.batchC.decorateModal();assert.equal(form.querySelectorAll('.bc-twins article').length,1);assert.match(form.querySelector('.bc-twins').textContent,/Fixed by changing/);form.querySelector('.bc-twins details').open=true;assert.equal(document.getElementById('editForm'),form);assert.equal(form.elements.namedItem('ticket').value,'NEW-02');await settle();assert.equal(db.calls.length,calls);assert.equal(api.state().tickets.length,1);
 api.closeModal();api.editRecord('tickets',id);assert.equal(document.querySelectorAll('.bc-twins article').length,0);api.cloud.user={id:'different-owner'};api.showTab('home');assert.equal(document.querySelector('.bc-twins'),null);
});
test('Batch C: Studio tools and ticket screenshot shortcut use local editors and preserve existing record exports',async t=>{
 const {api,document,db}=await app(t);const id=addWishlistTicket(api,document);await settle();const before=api.payload(api.state()),calls=db.calls.length;await api.action({dataset:{action:'detail',id}});const shortcut=document.querySelector('.ticket-detail-tools [data-bc="privacy"]');assert.ok(shortcut);shortcut.click();assert.match(document.getElementById('bcRoomTitle').textContent,/Ready to share/);assert.equal(document.querySelector('[data-bc="undo"]').disabled,true);api.hub.batchC.close();assert.ok(document.querySelector('[data-ticket-detail]'));api.closeModal();
 api.hub.setTool('screenshots');api.showTab('studio');assert.ok(document.querySelector('[data-bc="guide"]'));document.querySelector('[data-bc="guide"]').click();assert.match(document.getElementById('bcRoomTitle').textContent,/Step|step/);api.hub.batchC.close();await settle();assert.equal(db.calls.length,calls);assert.deepEqual(JSON.parse(api.payload(api.state())).data,JSON.parse(before).data);assert.equal(api.parseBackup(before).tickets[0].id,id);
});
test('Batch C: account change during screenshot decoding cannot restore old images or leave a download behind',async t=>{
 const {api,document,window,db}=await app(t);let finish;window.WorkHubBatchCFiles.imageFromFile=()=>new Promise(resolve=>finish=resolve);api.hub.batchC.open('guide');const job=api.hub.batchC.add([{name:'private.png'}]);api.cloud.user={id:'next-owner'};api.showTab('home');finish({src:'data:image/png;base64,AA==',width:1,height:1});await job;assert.equal(document.getElementById('batchCRoom'),null);api.hub.batchC.open('guide');assert.equal(document.querySelectorAll('[data-bc="select"]').length,0);assert.equal(db.calls.length,0);
});
function solutionButton(document,op,attrs={}){const el=document.createElement('button');el.dataset.ss=op;for(const[k,v]of Object.entries(attrs))el.dataset[k]=v;return el;}
function experienceButton(document,op,attrs={}){const el=document.createElement('button');el.dataset.sx=op;for(const[k,v]of Object.entries(attrs))el.dataset[k]=v;return el;}
test('Solution Studio valuation: MAP, batch and split worked examples explain engine results without account writes',async t=>{
 const ctx=await app(t),{api,document,db,window}=ctx,ui=await solutionWorkspace(ctx);await settle();const writes=db.calls.length;
 assert.equal(document.querySelectorAll('.sv-example-cards [data-ss="learn-inventory"]').length,3);
 ui.handle(solutionButton(document,'learn-inventory',{kind:'map'}));assert.match(document.querySelector('.sv-price-cards').textContent,/RM 11.00/);assert.equal(ui.simulator.snapshot().snap.profile.priceControl,'V');
 ui.simulator.advance();ui.simulator.advance();assert.match(document.querySelector('.sg-balance-changes').textContent,/RM 330.00/);
 ui.handle(solutionButton(document,'learn-inventory',{kind:'batch'}));assert.equal(document.querySelectorAll('.sv-batches tbody tr').length,2);ui.simulator.advance();ui.simulator.advance();assert.equal(document.querySelector('[data-sim-status]').dataset.simStatus,'error');assert.match(document.querySelector('.sg-narrator').textContent,/LOT-A/);
 ui.handle(solutionButton(document,'learn-inventory',{kind:'split'}));assert.equal(document.querySelectorAll('.sv-valuation-table tbody tr').length,2);assert.match(document.querySelector('.sv-valuation-table').textContent,/3100/);assert.ok(document.getElementById('ssWarehouseType'));assert.ok(document.querySelector('#ssTransactionForm [name="valuationType"]'));
 for(let i=0;i<5;i++)ui.simulator.advance();assert.equal(document.querySelector('[data-sim-status]').dataset.simStatus,'success');const s=ui.simulator.snapshot(),r=window.WorkHubSolutionEngine.simulate(s.snap.profile,s.actions,s.snap.scenario,s.snap.engineVersion);assert.ok(r.events.every(e=>e.status==='success'));await settle();assert.equal(db.calls.length,writes);assert.equal(api.state().workhub.solutionStudio.products.length,0);
});
test('Solution Studio valuation: proposal S/V, valuation class and batch controls persist through backups and cloud reopening',async t=>{
 const ctx=await app(t),{api,document,window,db}=ctx,ui=await solutionWorkspace(ctx,true);ui.proposalEditor(ui.context().proposalId);let f=document.getElementById('ssStudioForm');
 fill(f,{priceControl:'V',movingAveragePrice:'10',valuationClass:'4000',openingQty:'100',openingBatch:'OPEN-LOT'});f.elements.namedItem('batchManaged').checked=true;f.elements.namedItem('priceControl').dispatchEvent(new window.Event('change',{bubbles:true}));assert.equal(f.elements.namedItem('standardPrice').disabled,true);ui.submit(f);await settle();
 const p=api.state().workhub.solutionStudio.proposals.find(p=>p.id===ui.context().proposalId);assert.equal(p.profile.valuationClass,'4000');assert.equal(p.profile.priceControl,'V');assert.equal(p.profile.batchManaged,true);
 ui.handle(solutionButton(document,'pane',{pane:'simulation'}));ui.simulator.advance();document.querySelector('[data-ss-sim="save"]').click();f=document.getElementById('ssStudioForm');f.elements.namedItem('title').value='MAP and batch evidence';ui.submit(f);await settle();const saved=api.state().workhub.solutionStudio.runs.at(-1);assert.equal(saved.snapshot.profile.openingBatch,'OPEN-LOT');assert.equal(saved.actions[0].batch,'BATCH-001');assert.match(saved.snapshot.engineVersion,/2026-10-22/);
 const backup=api.parseBackup(api.payload(api.state()));assert.equal(backup.workhub.solutionStudio.proposals.find(r=>r.id===p.id).profile.valuationClass,'4000');
 const restored=await app(t,{remote:copy(db.row),login:false});await restored.api.loadCloud(sessionUser);await solutionWorkspace(restored);const run=restored.api.state().workhub.solutionStudio.runs.at(-1);const replay=restored.window.WorkHubSolutionEngine.simulate(run.snapshot.profile,run.actions,run.snapshot.scenario,run.snapshot.engineVersion);assert.equal(replay.events[0].after.mapPrice,11);restored.api.validate(restored.api.state());
});
test('Solution Studio valuation: split-type editors total opening stock and warehouse transfers retain batch and type',async t=>{
 const ctx=await app(t),{api,document,window,db}=ctx,ui=await solutionWorkspace(ctx,true);ui.proposalEditor(ui.context().proposalId);let f=document.getElementById('ssStudioForm');f.elements.namedItem('splitValuation').checked=true;f.elements.namedItem('batchManaged').checked=true;f.elements.namedItem('splitValuation').dispatchEvent(new window.Event('change',{bubbles:true}));
 const rows=f.querySelectorAll('[data-valuation-type]');rows[0].querySelector('[name="vtOpeningQty"]').value='100';rows[0].querySelector('[name="vtOpeningBatch"]').value='LOC-OPEN';rows[1].querySelector('[name="vtOpeningQty"]').value='40';rows[1].querySelector('[name="vtOpeningBatch"]').value='IMP-OPEN';rows[1].querySelector('[name="vtPriceControl"]').value='S';rows[0].querySelector('[name="vtOpeningQty"]').dispatchEvent(new window.Event('input',{bubbles:true}));assert.equal(f.elements.namedItem('openingQty').value,'140');assert.equal(f.elements.namedItem('priceControl').value,'V');
 f.querySelector('[data-ss-sim="valuation-add"]').click();assert.equal(f.querySelectorAll('[data-valuation-type]').length,3);f.querySelectorAll('[data-ss-sim="valuation-remove"]')[2].click();assert.equal(f.querySelectorAll('[data-valuation-type]').length,2);ui.submit(f);await settle();const p=api.state().workhub.solutionStudio.proposals.find(p=>p.id===ui.context().proposalId);assert.equal(p.profile.valuationTypes[1].priceControl,'S');assert.equal(p.profile.valuationTypes[1].valuationClass,'3100');assert.equal(db.row.document.data.workhub.solutionStudio.proposals.find(x=>x.id===p.id).profile.openingQty,140);
 ui.handle(solutionButton(document,'pane',{pane:'simulation'}));ui.simulator.advance();document.getElementById('ssWarehouseType').value='LOCAL';document.getElementById('ssWarehouseBatch').value='BATCH-001';document.getElementById('ssWarehouseQty').value='5';document.querySelector('[data-ss-sim="warehouse-transfer"][data-from="MAIN"]').click();const snap=ui.simulator.snapshot();assert.equal(snap.actions[1].batch,'BATCH-001');assert.equal(snap.actions[1].valuationType,'LOCAL');assert.equal(document.querySelector('[data-sim-status]').dataset.simStatus,'success');api.validate(api.state());
});
test('Solution Studio valuation: batch/type labels escape markup and handovers retain valuation assumptions',async t=>{
 const ctx=await app(t),{api,document,window}=ctx,ui=await solutionWorkspace(ctx);ui.handle(solutionButton(document,'learn-inventory',{kind:'split'}));ui.handle(solutionButton(document,'pane',{pane:'simulation'}));let f=document.getElementById('ssTransactionForm');fill(f,{type:'gr',qty:'1',batch:'<svg>',valuationType:'LOCAL'});const trial=document.getElementById('ssTrialProfile');trial.elements.namedItem('unlimited').checked=true;ui.simulator.submit(trial);f=document.getElementById('ssTransactionForm');fill(f,{type:'gr',qty:'1',batch:'<svg>',valuationType:'LOCAL'});ui.simulator.submit(f);assert.equal(document.querySelector('.sv-batches svg'),null);assert.match(document.querySelector('.sv-batches').textContent,/<svg>/);
 ui.experience.handle(experienceButton(document,'handover'));assert.match(document.querySelector('.sx-handover').textContent,/Valuation and batch controls/);assert.match(document.querySelector('.sx-handover').textContent,/3100/);api.closeModal();document.body.classList.add('hub-private');assert.throws(()=>ui.handle(solutionButton(document,'learn-inventory',{kind:'map'})),/privacy/);
});
test('Solution Studio learning: Start here explains the journey and guided lessons open the real screens without saving',async t=>{
 const ctx=await app(t),{api,document,db}=ctx,ui=await solutionWorkspace(ctx);await settle();const writes=db.calls.length;
 assert.equal(ui.context().pane,'start');assert.ok(document.querySelector('.sg-welcome'));assert.equal(document.querySelectorAll('.sg-navigation > button').length,7);assert.equal(document.querySelectorAll('.sg-journey-stop').length,5);assert.match(document.querySelector('.sg-start').textContent,/Product \/ group/);
 document.querySelector('[data-ss="tour"]').click();assert.equal(ui.context().pane,'discovery');assert.equal(document.querySelectorAll('.sg-lesson-grid article').length,3);assert.match(document.querySelector('.sg-lesson').textContent,/bearing/i);assert.ok(document.querySelector('.ss-mapping-lines path'));
 document.querySelector('[data-ss="tour-step"][data-index="3"]').click();assert.equal(ui.context().pane,'simulation');assert.ok(document.querySelector('.sg-narrator.is-ready'));document.querySelector('[data-ss="lesson-transaction"]').click();assert.match(document.querySelector('.sg-narrator').textContent,/What just happened/);assert.match(document.querySelector('.sg-balance-changes').textContent,/\+100 units/);assert.match(document.querySelector('.sg-balance-changes').textContent,/\+RM 1,000.00/);
 document.querySelector('[data-ss="tour-step"][data-index="4"]').click();document.querySelector('[data-ss-sim="next"]').click();assert.ok(document.querySelector('.sg-narrator.is-error'));assert.match(document.querySelector('.sg-narrator').textContent,/cannot receive into inventory/);document.querySelector('[data-ss-sim="next"]').click();assert.ok(document.querySelector('.sg-narrator.is-success'));assert.match(document.querySelector('.sg-balance-changes').textContent,/RM 1,200.00/);await settle();assert.equal(db.calls.length,writes);assert.equal(api.state().workhub.solutionStudio.products.length,0);
});
test('Solution Studio learning: three worked cases stay isolated and glossary explains the selected term',async t=>{
 const ctx=await app(t),{api,document,db}=ctx,ui=await solutionWorkspace(ctx);await settle();const writes=db.calls.length;
 for(const [mode,status,stock]of [['valuated','success','100 in inventory'],['quantity','success','100 in inventory'],['nonstock','error','0 in inventory']]){ui.handle(solutionButton(document,'learn-case',{mode}));assert.equal(ui.context().isDemo,true);assert.equal(ui.simulator.snapshot().snap.profile.mode,mode);assert.equal(document.querySelector('[data-sim-status]').dataset.simStatus,status);assert.match(document.querySelector('.ss-theatre-balance').textContent,new RegExp(stock));}
 ui.handle(solutionButton(document,'glossary',{term:'grir'}));assert.equal(document.querySelectorAll('.sg-glossary details').length,19);assert.match(document.querySelector('.sg-glossary details[open]').textContent,/RM 1,200/);assert.equal(ui.simulator.snapshot().playing,false);api.closeModal();await settle();assert.equal(db.calls.length,writes);
});
test('Solution Studio learning: changing playback pace preserves the selected transaction and stopped attempts pause',async t=>{
 const ctx=await app(t),{document,window,intervals}=ctx,ui=await solutionWorkspace(ctx);ui.handle(solutionButton(document,'pane',{pane:'simulation'}));ui.simulator.play();assert.equal(ui.simulator.snapshot().cursor,0);assert.equal(ui.simulator.snapshot().pace,6000);assert.ok(intervals.some(i=>i.ms===6000));
 const control=document.getElementById('ssSimPace');control.value='3500';control.dispatchEvent(new window.Event('change',{bubbles:true}));assert.equal(ui.simulator.snapshot().cursor,0);assert.equal(ui.simulator.snapshot().playing,true);assert.equal(ui.simulator.snapshot().pace,3500);intervals.findLast(i=>i.ms===3500).callback();assert.equal(ui.simulator.snapshot().cursor,1);assert.match(document.querySelector('.sg-narrator').textContent,/Stock in MAIN/);assert.match(document.querySelector('.sg-narrator').textContent,/Stock in LINE/);
 ui.handle(solutionButton(document,'learn-case',{mode:'nonstock'}));const reset=document.createElement('button');reset.dataset.ssSim='restart';ui.simulator.handle(reset);ui.simulator.play();assert.equal(ui.simulator.snapshot().playing,false);assert.equal(ui.simulator.snapshot().cursor,0);assert.ok(document.querySelector('.sg-narrator.is-error'));
});
test('Solution Studio learning: form guidance and own discovery interview preserve the existing save controls',async t=>{
 const ctx=await app(t),{api,document,db}=ctx,ui=await solutionWorkspace(ctx);ui.proposalEditor(ui.context().proposalId);let form=document.getElementById('ssStudioForm');assert.ok(form.querySelector('.sg-form-help'));assert.equal(form.querySelector('.ss-profile-editor').open,false);const before=ui.data().workhub.solutionStudio.proposals.find(p=>p.id===ui.context().proposalId).profile.poPrice;ui.submit(form);assert.equal(ui.data().workhub.solutionStudio.proposals.find(p=>p.id===ui.context().proposalId).profile.poPrice,before);await settle();const writes=db.calls.length;
 ui.handle(solutionButton(document,'start-interview'));assert.equal(ui.context().isDemo,false);assert.equal(ui.context().pane,'tools');assert.ok(document.getElementById('ssExperienceForm'));assert.equal(api.state().workhub.solutionStudio.products.length,0);await settle();assert.equal(db.calls.length,writes);document.body.classList.add('hub-private');assert.throws(()=>ui.handle(solutionButton(document,'glossary')),/privacy/);
});
test('Solution Studio additions: material wizard, dependent controls and before/after comparisons stay local until saved',async t=>{
 const ctx=await app(t),{api,document,db,window}=ctx,ui=await solutionWorkspace(ctx);await settle();const writes=db.calls.length,x=ui.experience;
 x.handle(experienceButton(document,'wizard'));let f=document.getElementById('ssExperienceForm');fill(f,{kind:'spares',stored:'yes',valued:'no',route:'external'});x.submit(f);assert.match(document.querySelector('.sx-type-title').textContent,/UNBW/);
 x.handle(experienceButton(document,'apply-trial'));assert.equal(ui.simulator.snapshot().snap.profile.mode,'quantity');assert.match(document.querySelector('.sx-comparison').textContent,/Before/);assert.equal(document.querySelectorAll('.sx-storage-zone').length,2);
 f=document.getElementById('ssTrialProfile');f.elements.namedItem('materialValue').checked=true;submitLocal(window,f);assert.equal(ui.simulator.snapshot().snap.profile.mode,'valuated');assert.ok(document.querySelector('.sx-comparison'));
 await settle();assert.equal(db.calls.length,writes);assert.equal(api.state().workhub.solutionStudio.materialTypes.length,0);
});
test('Solution Studio additions: maintained profiles and independent product/proposal snapshots persist and survive ordinary editors',async t=>{
 const ctx=await app(t),{api,document,db}=ctx,ui=await solutionWorkspace(ctx,true),x=ui.experience;
 ui.handle(solutionButton(document,'product-select',{id:api.state().workhub.solutionStudio.products[0].id}));
 x.handle(experienceButton(document,'explorer'));x.handle(experienceButton(document,'type-edit'));let f=document.getElementById('ssExperienceForm');fill(f,{code:'ZSPR',name:'Client bearings',notes:'Confirmed plant 1100'});x.submit(f);await settle();assert.equal(api.state().workhub.solutionStudio.materialTypes[0].code,'ZSPR');
 x.handle(experienceButton(document,'apply-proposal'));x.submit(document.getElementById('ssExperienceForm'));x.handle(experienceButton(document,'apply-product'));x.submit(document.getElementById('ssExperienceForm'));await settle();
 let p=api.state().workhub.solutionStudio.proposals.find(p=>p.id===ui.context().proposalId),product=api.state().workhub.solutionStudio.products.find(p=>p.id===ui.context().productId);assert.equal(p.profile.materialType.code,'ZSPR');assert.equal(product.materialType.code,'ZSPR');
 ui.proposalEditor(p.id);f=document.getElementById('ssStudioForm');f.elements.namedItem('title').value='Revised bearing design';ui.submit(f);ui.productEditor(product.id);f=document.getElementById('ssStudioForm');f.elements.namedItem('name').value='Plant bearing';ui.submit(f);await settle();
 assert.equal(db.row.document.data.workhub.solutionStudio.proposals.find(r=>r.id===p.id).profile.materialType.code,'ZSPR');assert.equal(api.state().workhub.solutionStudio.products.find(r=>r.id===product.id).materialType.code,'ZSPR');
 const restored=await app(t,{remote:copy(db.row),login:false});await restored.api.loadCloud(sessionUser);await solutionWorkspace(restored);assert.equal(restored.api.state().workhub.solutionStudio.materialTypes[0].code,'ZSPR');restored.api.validate(restored.api.state());
});
test('Solution Studio additions: discovery interview previews safe text and creates a company-scoped editable process draft',async t=>{
 const ctx=await app(t),{api,document,window,db}=ctx,ui=await solutionWorkspace(ctx),x=ui.experience;x.handle(experienceButton(document,'interview'));let f=document.getElementById('ssExperienceForm');fill(f,{name:'Bearing discovery',product:'Maintenance bearing',buy:'Email <img src=x onerror=alert(1)>',store:'Engineering cupboard',consume:'Record the technician and cost centre',pain:'Late usage updates'});f.elements.namedItem('buy').dispatchEvent(new window.Event('input',{bubbles:true}));assert.equal(document.querySelector('#sxInterviewPreview img'),null);x.submit(f);assert.equal(ui.data().workhub.solutionStudio.processes.length,9);assert.equal(api.state().workhub.solutionStudio.processes.length,0);
 ui.handle(solutionButton(document,'mine'));x.handle(experienceButton(document,'interview'));f=document.getElementById('ssExperienceForm');fill(f,{name:'New client process',product:'New product',buy:'Buyer orders',store:'Storekeeper records delivery',make:'Production transforms it',pain:'Missing process ownership'});x.submit(f);await settle();const h=api.state().workhub.solutionStudio;assert.equal(h.products.length,1);assert.equal(h.processes[0].steps.length,3);assert.equal(h.processes[0].scenario,'context');assert.equal(h.processes[0].interview.make,'Production transforms it');assert.equal(db.row.document.data.workhub.solutionStudio.processes[0].name,'New client process');api.validate(api.state());
});
test('Solution Studio additions: business rules attach to stable steps, require re-review and reject stale edits',async t=>{
 const ctx=await app(t),{api,document}=ctx,ui=await solutionWorkspace(ctx,true),x=ui.experience;ui.decisionEditor();let f=document.getElementById('ssStudioForm');fill(f,{by:'Owner',outcome:'Agreed',note:'Approved'});ui.submit(f);const proposalId=ui.context().proposalId;
 x.handle(experienceButton(document,'rule-new'));f=document.getElementById('ssExperienceForm');fill(f,{title:'Approval above threshold',condition:'Order > RM5000',response:'Ask manager to approve',owner:'Purchasing',implementation:'Workflow'});f.querySelector('[name="stepIds"]').checked=true;x.submit(f);assert.equal(api.state().workhub.solutionStudio.proposals.find(p=>p.id===proposalId).status,'Under review');ui.handle(solutionButton(document,'pane',{pane:'discovery'}));assert.match(document.querySelector('.sx-rule-badge').textContent,/Approval/);
 const rule=api.state().workhub.solutionStudio.businessRules.at(-1);x.handle(experienceButton(document,'rule-edit',{id:rule.id}));f=document.getElementById('ssExperienceForm');api.mutate(d=>d.workhub.solutionStudio.businessRules.find(r=>r.id===rule.id).response='Fresh response');assert.throws(()=>x.submit(f),/rule changed/);api.closeModal();x.handle(experienceButton(document,'rule-delete',{id:rule.id}));x.submit(document.getElementById('ssExperienceForm'));assert.ok(!api.state().workhub.solutionStudio.businessRules.some(r=>r.id===rule.id));api.validate(api.state());
});
test('Solution Studio additions: preparation checks save independently of agreement and reset visibly for a revised profile',async t=>{
 const ctx=await app(t),{api,document,window}=ctx,ui=await solutionWorkspace(ctx,true),x=ui.experience;ui.decisionEditor();let f=document.getElementById('ssStudioForm');fill(f,{by:'Business owner',outcome:'Agreed',note:'Ready'});ui.submit(f);x.handle(experienceButton(document,'explorer'));x.handle(experienceButton(document,'material-tab',{tab:'preparation'}));
 let checkbox=document.querySelector('[data-sx-check="identity"]');checkbox.checked=true;checkbox.dispatchEvent(new window.Event('change',{bubbles:true}));assert.equal(api.state().workhub.solutionStudio.preparations.length,1);const id=ui.context().proposalId;assert.equal(api.state().workhub.solutionStudio.proposals.find(p=>p.id===id).status,'Agreed');
 ui.proposalEditor(id);f=document.getElementById('ssStudioForm');f.elements.namedItem('standardPrice').value='11';ui.submit(f);x.handle(experienceButton(document,'explorer'));x.handle(experienceButton(document,'material-tab',{tab:'preparation'}));assert.equal(document.querySelector('[data-sx-check="identity"]').checked,false);assert.match(document.querySelector('.sx-preparation').textContent,/profile changed/);api.validate(api.state());
});
test('Solution Studio additions: warehouse transfers and surprises insert after the selected step with engine-derived document and FI effects',async t=>{
 const ctx=await app(t),{api,document,window}=ctx,ui=await solutionWorkspace(ctx);ui.handle(solutionButton(document,'pane',{pane:'simulation'}));document.querySelector('[data-ss-sim="next"]').click();document.getElementById('ssWarehouseQty').value='15';const source=document.querySelector('[data-ss-stock="MAIN"]'),target=document.querySelector('[data-ss-drop="LINE"]');document.elementFromPoint=()=>target;for(const [type,x,y]of [['pointerdown',20,20],['pointermove',120,50],['pointerup',120,50]]){const event=new window.Event(type,{bubbles:true,cancelable:true});Object.assign(event,{pointerId:1,button:0,clientX:x,clientY:y});source.dispatchEvent(event);}assert.equal(document.querySelector('.sx-stock-ghost'),null);let snap=ui.simulator.snapshot();assert.equal(snap.actions[1].type,'transfer');assert.equal(snap.actions[1].qty,15);assert.equal(snap.cursor,1);assert.match(document.querySelector('.ss-outcome').textContent,/Stock transferred/);assert.match(document.querySelector('.sx-doc-flow').textContent,/No FI posting/);assert.match(document.querySelector('[data-ss-drop="LINE"]').textContent,/15/);
 document.getElementById('ssWarehouseQty').value='999';document.querySelector('[data-ss-sim="warehouse-transfer"][data-from="MAIN"]').click();assert.equal(document.querySelector('[data-sim-status]').dataset.simStatus,'error');assert.match(document.querySelector('.sx-doc-flow').textContent,/No document/);assert.match(document.querySelector('.sx-account-reason').textContent,/unchanged/);
 document.querySelector('[data-ss-sim="surprise"][data-event="damage"]').click();snap=ui.simulator.snapshot();const damage=snap.actions[snap.cursor];assert.equal(damage.type,'return');assert.equal(damage.reference,snap.actions[0].id);assert.match(document.querySelector('.ss-outcome').textContent,/Supplier return recorded/);assert.equal(api.state().workhub.solutionStudio.runs.length,0);
});
test('Solution Studio additions: workshop captures notes without granting agreement and handover download escapes user content',async t=>{
 const ctx=await app(t),{api,document,window,db}=ctx,ui=await solutionWorkspace(ctx,true),x=ui.experience;
 x.openWorkshop(3);assert.equal(ui.simulator.snapshot().playing,true);x.handle(experienceButton(document,'workshop-slide',{index:4}));assert.equal(ui.simulator.snapshot().playing,false);let f=document.getElementById('ssWorkshopNoteForm');fill(f,{kind:'Decision',text:'Discuss <script>alert(1)</script> later',by:'PM'});x.submit(f);await settle();assert.equal(api.state().workhub.solutionStudio.workshopNotes.length,1);assert.equal(document.querySelector('#sxWorkshopNotes script'),null);assert.equal(api.state().workhub.solutionStudio.proposals.find(p=>p.id===ui.context().proposalId).status,'Exploring');assert.equal(db.row.document.data.workhub.solutionStudio.workshopNotes[0].kind,'Decision');
 x.handle(experienceButton(document,'close'));x.handle(experienceButton(document,'tools'));x.handle(experienceButton(document,'perspective',{level:'finance'}));assert.match(document.getElementById('sxExplanation').value,/GR\/IR/);x.handle(experienceButton(document,'handover'));assert.match(document.querySelector('.sx-handover').textContent,/DRAFT/);assert.equal(document.querySelector('.sx-handover script'),null);
 let blob;window.URL.createObjectURL=value=>{blob=value;return'blob:qa';};window.URL.revokeObjectURL=()=>{};window.HTMLAnchorElement.prototype.click=function(){assert.equal(this.closest('dialog'),document.getElementById('modal'));};x.handle(experienceButton(document,'download-handover'));const html=await blob.text();assert.match(html,/Business rules/);assert.match(html,/&lt;script&gt;/);assert.ok(!html.includes('<script>'));assert.match(html,/Simulation coverage/);api.validate(api.state());
});
test('Solution Studio additions: replaced forms, changed contexts and screen privacy protect new design tools',async t=>{
 const ctx=await app(t),{api,document}=ctx,ui=await solutionWorkspace(ctx),x=ui.experience;x.handle(experienceButton(document,'interview'));const stale=document.getElementById('ssExperienceForm');x.handle(experienceButton(document,'wizard'));assert.throws(()=>x.submit(stale),/Reopen/);api.closeModal();x.handle(experienceButton(document,'interview'));const old=document.getElementById('ssExperienceForm');ui.handle(solutionButton(document,'mine'));assert.throws(()=>x.submit(old),/Reopen/);document.body.classList.add('hub-private');assert.throws(()=>x.handle(experienceButton(document,'handover')),/privacy/);assert.throws(()=>x.handle(experienceButton(document,'interview')),/privacy/);
});
test('Solution Studio: demo business, guided tour, comparison and edits stay separate from account records',async t=>{
 const ctx=await app(t),{api,document,window,db}=ctx,ui=await solutionWorkspace(ctx);await settle();const writes=db.calls.length;
 assert.equal(ui.context().isDemo,true);assert.equal(api.state().workhub.solutionStudio.products.length,0);assert.equal(ui.data().workhub.solutionStudio.products.length,5);assert.ok(document.querySelector('.sg-start'));ui.handle(solutionButton(document,'pane',{pane:'discovery'}));assert.ok(document.querySelector('.ss-mapping-lines path'));
 ui.productEditor('demo-bearing');let f=document.getElementById('ssStudioForm');f.elements.namedItem('name').value='Demo bearing <img src=x>';ui.submit(f);assert.equal(document.querySelector('.ss-product-card img'),null);assert.equal(api.state().workhub.solutionStudio.products.length,0);
 ui.handle(solutionButton(document,'compare'));assert.equal(document.querySelectorAll('.ss-comparison tbody tr').length,3);assert.match(document.querySelector('.ss-comparison').textContent,/non-stock|Non-stock/);api.closeModal();
 document.querySelector('[data-ss="tour"]').click();for(let i=0;i<4;i++)document.querySelector('[data-ss="tour-next"]').click();assert.equal(ui.context().pane,'simulation');ui.simulator.advance();assert.equal(document.querySelector('[data-sim-status]').dataset.simStatus,'error');assert.match(document.querySelector('.ss-outcome').textContent,/cannot receive into inventory/);ui.simulator.advance();assert.equal(document.querySelector('[data-sim-status]').dataset.simStatus,'success');assert.match(document.querySelector('.ss-outcome').textContent,/direct consumption/);assert.match(document.querySelector('.ss-theatre-balance').textContent,/0 in inventory/);await settle();assert.equal(db.calls.length,writes);
});
test('Solution Studio: explicit sample copy persists private blueprints, relationships, backups and cloud reopening',async t=>{
 const ctx=await app(t),{api,document,db}=ctx,ui=await solutionWorkspace(ctx,true);const h=api.state().workhub.solutionStudio;
 assert.equal(ui.context().isDemo,false);assert.equal(h.products.length,5);assert.equal(h.processes.length,8);assert.equal(h.proposals.length,10);assert.ok(h.proposals.every(p=>p.status==='Exploring'));assert.equal(h.decisions.length,0);assert.equal(h.runs.length,0);assert.equal(db.row.document.data.workhub.solutionStudio.processes.length,8);assert.equal(api.parseBackup(api.payload(api.state())).workhub.solutionStudio.proposals.length,10);
 ui.productEditor(h.products[0].id);const f=document.getElementById('ssStudioForm');fill(f,{name:'Real flour process',purpose:'Actual client requirement'});ui.submit(f);await settle();assert.equal(db.row.document.data.workhub.solutionStudio.products[0].name,'Real flour process');
 const restored=await app(t,{remote:copy(db.row),login:false});await restored.api.loadCloud(sessionUser);const reopened=await solutionWorkspace(restored);assert.equal(reopened.context().isDemo,false);assert.equal(reopened.data().workhub.solutionStudio.products[0].name,'Real flour process');restored.api.validate(restored.api.state());
});
test('Solution Studio: capture products, company-scoped shared processes, stable steps and business requirements through the forms',async t=>{
 const ctx=await app(t),{api,document,window}=ctx;addCompany(api,document,'Client A');addCompany(api,document,'Client B');await settle();const [a,b]=api.state().projectCompanies,ui=await solutionWorkspace(ctx);
 ui.handle(solutionButton(document,'mine'));for(const [name,company]of [['Part A',a],['Part B',a],['Other company part',b]]){ui.productEditor();const f=document.getElementById('ssStudioForm');fill(f,{name,companyId:company.id,unit:'EA'});ui.submit(f);}
 const [first,second,foreign]=api.state().workhub.solutionStudio.products;ui.processEditor();let f=document.getElementById('ssStudioForm');fill(f,{name:'Shared purchasing',companyId:a.id,objective:'Track requests consistently'});f.elements.namedItem('companyId').dispatchEvent(new window.Event('change',{bubbles:true}));assert.equal(f.querySelector('[name="productIds"][value="'+foreign.id+'"]'),null);for(const id of [first.id,second.id])f.querySelector('[name="productIds"][value="'+id+'"]').checked=true;ui.submit(f);
 let process=api.state().workhub.solutionStudio.processes[0];assert.deepEqual(copy(process.productIds),[first.id,second.id]);ui.stepEditor('as');f=document.getElementById('ssStudioForm');fill(f,{title:'Email the buyer',actor:'Warehouse team',detail:'Send an Excel request',pain:'Missing approval evidence'});ui.submit(f);const step=api.state().workhub.solutionStudio.processes[0].steps[0];
 ui.requirementEditor();f=document.getElementById('ssStudioForm');fill(f,{text:'Keep approval evidence',acceptance:'The business can retrieve the approved request'});ui.submit(f);ui.proposalEditor();f=document.getElementById('ssStudioForm');fill(f,{title:'SAP PR and PO',approach:'Capture approved purchasing demand'});f.querySelector('[name="requirementIds"]').checked=true;ui.submit(f);ui.stepEditor('to');f=document.getElementById('ssStudioForm');fill(f,{title:'Create a purchase requisition',detail:'Use the agreed approval approach'});f.querySelector('[name="sourceIds"][value="'+step.id+'"]').checked=true;ui.submit(f);
 const proposal=api.state().workhub.solutionStudio.proposals[0];assert.equal(proposal.steps[0].sourceIds[0],step.id);assert.equal(proposal.requirementIds.length,1);assert.equal(document.querySelectorAll('.ss-proposal-card').length,1);ui.handle(solutionButton(document,'pane',{pane:'discovery'}));assert.ok(document.querySelector('.ss-mapping-lines path'));api.validate(api.state());
});
test('Solution Studio: feedback gates delivery creation and creates valid project work once with acceptance notes',async t=>{
 const ctx=await app(t),{api,document,db}=ctx,ui=await solutionWorkspace(ctx,true);ui.handle(solutionButton(document,'pane',{pane:'decisions'}));assert.equal(document.querySelector('[data-ss="delivery"]'),null);
 ui.decisionEditor();let f=document.getElementById('ssStudioForm');fill(f,{by:'Client process owner',outcome:'Agreed',note:'Approved after workshop'});ui.submit(f);await settle();const proposal=api.state().workhub.solutionStudio.proposals.find(x=>x.id===ui.context().proposalId);assert.equal(proposal.status,'Agreed');assert.ok(document.querySelector('[data-ss="delivery"]'));
 document.querySelector('[data-ss="delivery"]').click();f=document.getElementById('ssStudioForm');f.elements.namedItem('title').value='Implement agreed ingredient process';ui.submit(f);await settle();assert.equal(api.state().specs.length,1);assert.equal(api.state().tasks.length,3);assert.equal(api.state().workhub.solutionStudio.deliveries[0].tests.length,2);assert.ok(api.state().tasks.every(t=>t.taskType==='Project'&&t.linkId===api.state().activeProjectId));assert.equal(db.row.document.data.workhub.solutionStudio.deliveries.length,1);assert.ok(document.querySelector('.ss-delivery-detail'));
 api.closeModal();ui.handle(solutionButton(document,'delivery'));f=document.getElementById('ssStudioForm');ui.submit(f);assert.equal(api.state().tasks.length,3);api.validate(api.state());api.closeModal();ui.proposalEditor(proposal.id);f=document.getElementById('ssStudioForm');f.elements.namedItem('approach').value='Revised approach';ui.submit(f);assert.equal(api.state().workhub.solutionStudio.proposals.find(x=>x.id===proposal.id).status,'Under review');assert.equal(api.state().workhub.solutionStudio.decisions.length,1);
});
test('Solution Studio: transfer playback, rule failures and trial inputs remain local until an explicit saved run',async t=>{
 const ctx=await app(t),{api,document,window,db}=ctx,ui=await solutionWorkspace(ctx,true);ui.handle(solutionButton(document,'pane',{pane:'simulation'}));await settle();const writes=db.calls.length;
 ui.simulator.advance();ui.simulator.advance();assert.equal(document.querySelector('[data-sim-status]').dataset.simStatus,'success');assert.match(document.querySelector('.ss-outcome').textContent,/transferred/);assert.match(document.querySelector('.ss-location-balances').textContent,/LINE 20 units/);assert.match(document.querySelector('.ss-location-balances').textContent,/MAIN 80 units/);
 document.querySelector('[data-ss-sim="invalid"]').click();assert.equal(document.querySelector('[data-sim-status]').dataset.simStatus,'error');assert.match(document.querySelector('.ss-outcome').textContent,/Insufficient unrestricted stock/);const before=ui.simulator.snapshot().snap.profile.poPrice;let f=document.getElementById('ssTrialProfile');f.elements.namedItem('poPrice').value='15';submitLocal(window,f);assert.equal(ui.simulator.snapshot().snap.profile.poPrice,15);assert.equal(api.state().workhub.solutionStudio.proposals.find(x=>x.id===ui.context().proposalId).profile.poPrice,before);await settle();assert.equal(db.calls.length,writes);
 document.querySelector('[data-ss-sim="save"]').click();f=document.getElementById('ssStudioForm');f.elements.namedItem('title').value='Workshop what-if';ui.submit(f);await settle();const saved=api.state().workhub.solutionStudio.runs[0];assert.equal(saved.snapshot.profile.poPrice,15);assert.equal(saved.actions.length,5);assert.equal(db.row.document.data.workhub.solutionStudio.runs[0].title,'Workshop what-if');ui.proposalEditor(ui.context().proposalId);f=document.getElementById('ssStudioForm');f.elements.namedItem('poPrice').value='99';ui.submit(f);ui.handle(solutionButton(document,'runs'));document.querySelector('[data-ss="run-open"][data-id="'+saved.id+'"]').click();assert.equal(ui.simulator.snapshot().snap.profile.poPrice,15);assert.match(document.querySelector('.ss-sim-heading').textContent,/Workshop what-if/);api.validate(api.state());
});
test('Solution Studio: saved transfer cancellation keeps its original reference when editing and replaying',async t=>{
 const ctx=await app(t),{api,document,window,db}=ctx,ui=await solutionWorkspace(ctx);await settle();const writes=db.calls.length;
 const run=ui.data().workhub.solutionStudio.runs.find(r=>r.title==='311 transfer and 312 cancellation');ui.handle(solutionButton(document,'run-open',{id:run.id}));ui.simulator.advance();ui.simulator.advance();ui.simulator.advance();assert.equal(document.querySelector('[data-sim-status]').dataset.simStatus,'success');assert.match(document.querySelector('.ss-outcome').textContent,/cancelled/);
 document.querySelector('[data-ss-sim="edit"][data-id="'+run.actions[2].id+'"]').click();const f=document.getElementById('ssTransactionForm');assert.equal(f.elements.namedItem('reference').value,run.actions[1].id);submitLocal(window,f);assert.equal(document.querySelector('[data-sim-status]').dataset.simStatus,'success');assert.match(document.querySelector('.ss-location-balances').textContent,/MAIN 100 units/);assert.equal(ui.simulator.snapshot().actions[2].reference,run.actions[1].id);await settle();assert.equal(db.calls.length,writes);
});
test('Solution Studio: stale edits, replaced forms, privacy and account changes cannot overwrite business records',async t=>{
 const ctx=await app(t),{api,document}=ctx,ui=await solutionWorkspace(ctx,true),product=api.state().workhub.solutionStudio.products[0];ui.productEditor(product.id);let stale=document.getElementById('ssStudioForm');stale.elements.namedItem('name').value='Stale overwrite';api.mutate(d=>d.workhub.solutionStudio.products[0].name='Fresh update');assert.throws(()=>ui.submit(stale),/record changed/);assert.equal(api.state().workhub.solutionStudio.products[0].name,'Fresh update');
 ui.productEditor(product.id);stale=document.getElementById('ssStudioForm');ui.productEditor();assert.throws(()=>ui.submit(stale),/Reopen/);api.closeModal();document.body.classList.add('hub-private');assert.throws(()=>ui.productEditor(product.id),/screen privacy/);document.body.classList.remove('hub-private');ui.productEditor(product.id);stale=document.getElementById('ssStudioForm');api.cloud.user={id:'another-owner'};api.showTab('home');assert.equal(document.getElementById('modal').open,false);assert.throws(()=>ui.submit(stale),/Reopen/);assert.equal(ui.simulator.snapshot().snap,null);
});

function standupFixture(api,document){
 api.editRecord('specs');let f=document.getElementById('editForm');f.elements.namedItem('description').value='PO configuration';f.elements.namedItem('status').value='In Progress';f.elements.namedItem('remarks').value='Core setup ready';api.saveEdit(f);const item=api.state().specs.at(-1);
 for(const [title,status,remarks]of [['Standard PO','Completed','Tested successfully'],['Subcontracting','Blocked','Awaiting business reply']]){api.editSubItem(item.id);f=document.getElementById('subItemForm');f.elements.namedItem('title').value=title;f.elements.namedItem('status').value=status==='Completed'?'In Progress':status;f.elements.namedItem('remarks').value=remarks;api.saveSubItem(f);}
 // Finish the first child after both exist, keeping this report fixture partially complete.
 api.hub.workbench.changeStatus('specSub',api.state().specs.find(r=>r.id===item.id).subItems[0].id,item.id,'Completed');
 api.closeModal();return api.state().specs.find(r=>r.id===item.id);
}

function peopleFixture(api,document,window){
 api.showTab('specs');document.querySelector('[data-action="project-view"][data-view="people"]').click();
 const ui=api.hub.people;
 for(const [name,email,department,title]of [['Aisyah','aisyah@example.com','Purchasing','Business owner'],['Daniel','daniel@example.com','Purchasing','Buyer']]){
  ui.personEditor();const f=document.getElementById('peForm');for(const [key,value]of Object.entries({name,email,department,title}))f.elements.namedItem(key).value=value;ui.submit(f);
 }
 const people=api.state().workhub.projectPeople.people;
 ui.personEditor(people[1].id);let f=document.getElementById('peForm');f.elements.namedItem('managerId').value=people[0].id;ui.submit(f);
 ui.activityEditor();f=document.getElementById('peForm');f.elements.namedItem('name').value='Create PO';ui.submit(f);
 return{ui,manager:api.state().workhub.projectPeople.people[0],buyer:api.state().workhub.projectPeople.people[1],activity:api.state().workhub.projectPeople.activities[0]};
}

test('people: project workspace saves contacts and assignments together, restores them and keeps MM area IDs',async t=>{
 const {api,document,window,db}=await app(t),{ui,buyer,activity}=peopleFixture(api,document,window);await settle();
 ui.place(buyer.id,{type:'activity',id:activity.id});await settle();
 assert.equal(api.state().workhub.projectPeople.assignments.length,1);assert.equal(db.row.document.data.workhub.projectPeople.assignments[0].personId,buyer.id);
 ui.place(buyer.id,{type:'activity',id:activity.id});assert.equal(api.state().workhub.projectPeople.assignments.length,1);
 ui.details(buyer.id);assert.match(document.querySelector('.pe-person-detail').textContent,/Create PO/);
 const link=api.state().workhub.projectPeople.assignments[0];ui.assignmentEditor(buyer.id,link.id);const f=document.getElementById('peForm');f.elements.namedItem('role').value='Tester';f.elements.namedItem('scope').value='Plant 1100';f.elements.namedItem('notes').value='UAT owner';ui.submit(f);await settle();
 const restored=api.parseBackup(api.payload(api.state()));assert.equal(restored.workhub.projectPeople.assignments[0].scope,'Plant 1100');assert.equal(restored.workhub.projectPeople.assignments[0].role,'Tester');
 const areaId=activity.areaId;api.mutate(d=>{d.projects[0].mmAreas.find(a=>a.id===areaId).name='Procurement renamed';});ui.details(buyer.id);assert.match(document.querySelector('.pe-person-detail').textContent,/Procurement renamed/);
});

test('people: drag-drop and tap mapping use the same assignment path and reverse lookup is local',async t=>{
 const {api,document,window,db}=await app(t),{buyer,activity}=peopleFixture(api,document,window);await settle();const calls=db.calls.length;
 const chip=document.querySelector('[data-chip-type="activity"][data-id="'+activity.id+'"]');chip.click();assert.ok(document.querySelector('.pe-armed-bar'));document.querySelector('[data-pe="place"][data-id="'+buyer.id+'"]').click();await settle();assert.equal(api.state().workhub.projectPeople.assignments.length,1);
 const payload={owner:api.cloud.user.id,projectId:api.state().activeProjectId,type:'area',id:api.state().projects[0].mmAreas[0].id};
 const card=document.querySelector('[data-pe-person="'+buyer.id+'"]'),event=new window.Event('drop',{bubbles:true,cancelable:true});Object.defineProperty(event,'dataTransfer',{value:{getData:()=>JSON.stringify(payload)}});card.dispatchEvent(event);await settle();assert.equal(api.state().workhub.projectPeople.assignments.length,2);
 const pointerChip=document.querySelector('[data-chip-type="area"][data-id="'+api.state().projects[0].mmAreas[1].id+'"]');document.elementFromPoint=()=>document.querySelector('[data-pe-person="'+buyer.id+'"]');
 for(const [type,x,y]of [['pointerdown',20,20],['pointermove',160,80],['pointerup',160,80]]){const e=new window.Event(type,{bubbles:true,cancelable:true});for(const [k,v]of Object.entries({pointerId:7,button:0,clientX:x,clientY:y}))Object.defineProperty(e,k,{value:v});(type==='pointerdown'?pointerChip:document).dispatchEvent(e);}
 await settle();assert.equal(api.state().workhub.projectPeople.assignments.length,3);assert.equal(document.querySelector('.pe-drag-ghost'),null);
 const before=db.calls.length;document.querySelector('[data-pe="lookup-activity"][data-id="'+activity.id+'"]').click();assert.equal(document.querySelectorAll('[data-pe-person]').length,1);assert.ok(document.querySelector('.pe-filter-notice'));assert.equal(db.calls.length,before);assert.ok(before>calls);
});

test('people: stale editors, replaced forms and foreign-account drops cannot overwrite contacts',async t=>{
 const {api,document,window}=await app(t),{ui,buyer,activity}=peopleFixture(api,document,window);await settle();
 ui.personEditor(buyer.id);let stale=document.getElementById('peForm');stale.elements.namedItem('name').value='Outdated';api.mutate(d=>d.workhub.projectPeople.people.find(p=>p.id===buyer.id).title='New title');assert.throws(()=>ui.submit(stale),/record changed/);assert.equal(api.state().workhub.projectPeople.people[1].name,'Daniel');
 ui.personEditor(buyer.id);stale=document.getElementById('peForm');ui.personEditor();assert.throws(()=>ui.submit(stale),/Reopen/);
 ui.personEditor(buyer.id);stale=document.getElementById('peForm');api.cloud.user={id:'another-owner'};api.showTab('home');assert.equal(document.getElementById('modal').open,false);assert.throws(()=>ui.submit(stale),/Reopen|signing in/);
 await api.access.load(api.cloud.user);
 api.showTab('specs');document.querySelector('[data-action="project-view"][data-view="people"]').click();await settle();const event=new window.Event('drop',{bubbles:true,cancelable:true});Object.defineProperty(event,'dataTransfer',{value:{getData:()=>JSON.stringify({owner:'old-owner',projectId:api.state().activeProjectId,type:'activity',id:activity.id})}});document.querySelector('[data-pe-person]').dispatchEvent(event);assert.equal(api.state().workhub.projectPeople.assignments.length,0);
});

test('people: pointer movement saves once, keyboard arrangement preserves assignments and privacy blocks exports',async t=>{
 const {api,document,window,db}=await app(t),{ui,buyer,activity}=peopleFixture(api,document,window);ui.place(buyer.id,{type:'activity',id:activity.id});await settle();
 document.querySelector('[data-pe="chart"]').click();const handle=document.querySelector('[data-pe-move="'+buyer.id+'"]'),x=api.state().workhub.projectPeople.people[1].x,calls=db.calls.length;
 function pointer(type,target,px,py){const e=new window.Event(type,{bubbles:true,cancelable:true});for(const [k,v]of Object.entries({pointerId:3,button:0,clientX:px,clientY:py}))Object.defineProperty(e,k,{value:v});target.dispatchEvent(e);}
 pointer('pointerdown',handle,100,100);pointer('pointermove',document,160,145);await settle();assert.equal(db.calls.length,calls);pointer('pointerup',document,160,145);await settle();assert.equal(db.calls.length,calls+1);assert.equal(api.state().workhub.projectPeople.people[1].x,x+60);assert.equal(api.state().workhub.projectPeople.assignments.length,1);
 document.querySelector('[data-pe-move="'+buyer.id+'"]').dispatchEvent(new window.KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true,cancelable:true}));assert.equal(api.state().workhub.projectPeople.people[1].x,x+84);
 const viewport=document.getElementById('peViewport'),tray=document.querySelector('.pe-area-list');viewport.scrollLeft=40;viewport.scrollTop=80;viewport.dispatchEvent(new window.Event('scroll'));tray.scrollTop=90;tray.dispatchEvent(new window.Event('scroll'));document.querySelector('[data-pe="zoom-in"]').click();assert.equal(document.getElementById('peViewport').scrollTop,80);assert.equal(document.querySelector('.pe-area-list').scrollTop,90);
 document.body.classList.add('hub-private');await assert.rejects(ui.exportFile('excel'),/screen privacy/);document.body.classList.remove('hub-private');
});

function peoplePointer(window,type,target,x,y,id=21){
 const event=new window.Event(type,{bubbles:true,cancelable:true});
 for(const [key,value]of Object.entries({pointerId:id,button:0,clientX:x,clientY:y}))Object.defineProperty(event,key,{value});
 target.dispatchEvent(event);
}

test('people: repeated card drags retain the page, cards, focus and scroll while saving each drop once',async t=>{
 const {api,document,window,db}=await app(t),{buyer}=peopleFixture(api,document,window);await settle();
 document.querySelector('[data-pe="chart"]').click();
 const page=document.getElementById('view').firstElementChild,workspace=document.getElementById('peWorkspace'),viewport=document.getElementById('peViewport'),tray=document.querySelector('.pe-area-list'),card=document.querySelector('[data-pe-person="'+buyer.id+'"]'),handle=card.querySelector('[data-pe-move]'),links=document.getElementById('peLinks'),path=links.querySelector('path'),original=copy(api.state().workhub.projectPeople.people.find(p=>p.id===buyer.id)),calls=db.calls.length;
 viewport.scrollLeft=180;viewport.scrollTop=120;viewport.dispatchEvent(new window.Event('scroll'));tray.scrollTop=80;tray.dispatchEvent(new window.Event('scroll'));handle.focus();
 let paths=path.getAttribute('d');
 for(let i=1;i<=2;i++){
  peoplePointer(window,'pointerdown',handle,100,100);peoplePointer(window,'pointermove',document,160,145);await settle();assert.equal(db.calls.length,calls+i-1);
  peoplePointer(window,'pointerup',document,160,145);await settle();
  assert.equal(db.calls.length,calls+i);assert.equal(document.getElementById('view').firstElementChild,page);assert.equal(document.getElementById('peWorkspace'),workspace);assert.equal(document.getElementById('peViewport'),viewport);assert.equal(document.querySelector('.pe-area-list'),tray);assert.equal(document.querySelector('[data-pe-person="'+buyer.id+'"]'),card);assert.equal(card.querySelector('[data-pe-move]'),handle);assert.equal(document.activeElement,handle);
  assert.equal(viewport.scrollLeft,180);assert.equal(viewport.scrollTop,120);assert.equal(tray.scrollTop,80);assert.equal(card.classList.contains('is-moving'),false);assert.equal(card.style.getPropertyValue('--pe-x'),original.x+i*60+'px');assert.equal(card.style.getPropertyValue('--pe-y'),original.y+i*45+'px');assert.equal(document.getElementById('peLinks'),links);assert.notEqual(links.querySelector('path').getAttribute('d'),paths);paths=links.querySelector('path').getAttribute('d');
 }
 handle.dispatchEvent(new window.KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true,cancelable:true}));await settle();assert.equal(db.calls.length,calls+3);assert.equal(document.activeElement,handle);assert.equal(document.querySelector('[data-pe-person="'+buyer.id+'"]'),card);assert.equal(card.style.getPropertyValue('--pe-x'),original.x+144+'px');
});

test('people: cancelled and rejected moves restore the same card without a save or page replacement',async t=>{
 const {api,document,window,db}=await app(t),{buyer}=peopleFixture(api,document,window);await settle();
 const workspace=document.getElementById('peWorkspace'),card=document.querySelector('[data-pe-person="'+buyer.id+'"]'),handle=card.querySelector('[data-pe-move]'),original=copy(api.state().workhub.projectPeople.people.find(p=>p.id===buyer.id)),calls=db.calls.length;
 for(const finish of ['pointercancel','pointerup']){
  peoplePointer(window,'pointerdown',handle,100,100);peoplePointer(window,'pointermove',document,200,180);
  if(finish==='pointerup')api.cloud.conflict=true;
  peoplePointer(window,finish,document,200,180);await settle();
  assert.equal(document.getElementById('peWorkspace'),workspace);assert.equal(document.querySelector('[data-pe-person="'+buyer.id+'"]'),card);assert.equal(card.style.getPropertyValue('--pe-x'),original.x+'px');assert.equal(card.style.getPropertyValue('--pe-y'),original.y+'px');assert.equal(card.classList.contains('is-moving'),false);assert.equal(db.calls.length,calls);assert.deepEqual(copy(api.state().workhub.projectPeople.people.find(p=>p.id===buyer.id)),original);
 }
 api.cloud.conflict=false;peoplePointer(window,'pointerdown',handle,100,100);peoplePointer(window,'pointerup',document,100,100);await settle();assert.equal(db.calls.length,calls);assert.equal(document.querySelector('[data-pe-person="'+buyer.id+'"]'),card);
});

test('people: responsibility drops keep stable targets and border sizes across nested card content',async t=>{
 const {api,document,window,db}=await app(t),{buyer,activity}=peopleFixture(api,document,window);await settle();
 const css=document.createElement('style');css.textContent=readFileSync(new URL('../project-people.css',import.meta.url),'utf8');document.head.append(css);
 const workspace=document.getElementById('peWorkspace'),viewport=document.getElementById('peViewport'),cards=[...document.querySelectorAll('[data-pe-person]')],card=cards.find(c=>c.dataset.pePerson===buyer.id),name=card.querySelector('.pe-person-name'),job=card.querySelector('.pe-job'),chip=document.querySelector('[data-chip-type="activity"][data-id="'+activity.id+'"]'),width=window.getComputedStyle(card).borderTopWidth,calls=db.calls.length;
 const payload={owner:api.cloud.user.id,projectId:api.state().activeProjectId,type:'activity',id:activity.id},transfer={types:['application/x-workhub-responsibility'],getData:()=>JSON.stringify(payload),setData(){}};
 function drag(type,target,relatedTarget=null){const event=new window.Event(type,{bubbles:true,cancelable:true});Object.defineProperties(event,{dataTransfer:{value:transfer},relatedTarget:{value:relatedTarget}});target.dispatchEvent(event);}
 drag('dragstart',chip);drag('dragover',name);assert.ok(card.classList.contains('is-over'));assert.equal(window.getComputedStyle(card).borderTopWidth,width);
 drag('dragleave',name,job);assert.ok(card.classList.contains('is-over'));drag('dragover',job);assert.ok(card.classList.contains('is-over'));
 drag('dragleave',job,document.body);assert.equal(card.classList.contains('is-over'),false);drag('dragover',name);drag('drop',name);await settle();
 assert.equal(db.calls.length,calls+1);assert.equal(api.state().workhub.projectPeople.assignments.length,1);assert.equal(document.getElementById('peWorkspace'),workspace);assert.equal(document.getElementById('peViewport'),viewport);assert.deepEqual([...document.querySelectorAll('[data-pe-person]')],cards);assert.equal(card.querySelector('.pe-person-name'),name);assert.match(card.querySelector('.pe-person-assignments').textContent,/Create PO/);assert.equal(document.querySelectorAll('.pe-person.is-over').length,0);assert.equal(workspace.classList.contains('is-dropping'),false);assert.equal(document.querySelector('.pe-metrics>div:nth-child(3) strong').textContent,'1');assert.equal(chip.closest('.pe-chip-row').querySelector('.pe-activity-state').textContent,'✓');
 drag('drop',name);await settle();assert.equal(db.calls.length,calls+1);assert.equal(api.state().workhub.projectPeople.assignments.length,1);
});

test('people: pointer assignments update the unassigned tray and keep the filtered board and search focus',async t=>{
 const {api,document,window,db}=await app(t),{ui,buyer,activity}=peopleFixture(api,document,window);
 ui.activityEditor();const form=document.getElementById('peForm');form.elements.namedItem('name').value='Review PO';ui.submit(form);await settle();
 const remainingId=api.state().workhub.projectPeople.activities.find(a=>a.name==='Review PO').id,remainingChip=document.querySelector('[data-chip-type="activity"][data-id="'+remainingId+'"]');
 const search=document.getElementById('peSearch');search.value='Daniel';search.focus();search.dispatchEvent(new window.Event('input',{bubbles:true}));assert.equal(document.activeElement,search);assert.equal(document.getElementById('peSearch'),search);
 const unassigned=document.getElementById('peUnassigned');unassigned.checked=true;unassigned.dispatchEvent(new window.Event('change',{bubbles:true}));
 const workspace=document.getElementById('peWorkspace'),viewport=document.getElementById('peViewport'),card=document.querySelector('[data-pe-person="'+buyer.id+'"]'),chip=document.querySelector('[data-chip-type="activity"][data-id="'+activity.id+'"]'),calls=db.calls.length;
 document.elementFromPoint=()=>card.querySelector('.pe-person-name');
 peoplePointer(window,'pointerdown',chip,20,20);peoplePointer(window,'pointermove',document,160,80);assert.ok(card.classList.contains('is-over'));peoplePointer(window,'pointerup',document,160,80);await settle();
 assert.equal(db.calls.length,calls+1);assert.equal(document.getElementById('peWorkspace'),workspace);assert.equal(document.getElementById('peViewport'),viewport);assert.equal(document.querySelector('[data-pe-person="'+buyer.id+'"]'),card);assert.equal(document.getElementById('peSearch'),search);assert.equal(document.activeElement,search);assert.equal(search.value,'Daniel');assert.equal(document.querySelectorAll('[data-pe-person]').length,1);assert.equal(document.querySelector('[data-chip-type="activity"][data-id="'+activity.id+'"]'),null);assert.equal(document.querySelector('[data-chip-type="activity"][data-id="'+remainingId+'"]'),remainingChip);assert.ok(unassigned.checked);assert.equal(document.querySelector('.pe-drag-ghost'),null);assert.equal(document.body.classList.contains('pe-is-assigning'),false);assert.match(card.textContent,/Create PO/);
});

test('people: Excel is project-scoped, text-safe, complete and cancelled if the account changes',async t=>{
 const {api,document,window}=await app(t),{ui,buyer,activity}=peopleFixture(api,document,window);ui.place(buyer.id,{type:'activity',id:activity.id});await settle();
 const E=window.WorkHubProjectPeopleEngine,sheets=E.sheets(api.state(),api.state().activeProjectId);assert.deepEqual(Array.from(sheets,s=>s.name),['People','Responsibility Assignments','Unassigned Activities','Area Coverage']);
 let finish;window.WorkHubProjectPeopleFiles.excel=()=>new Promise(resolve=>finish=resolve);const exporting=ui.exportFile('excel');api.cloud.user={id:'next-account'};api.showTab('home');finish(new window.Blob(['demo']));await assert.rejects(exporting,/Reopen/);
});

test('stand-up: overview card opens all item and sub-item remarks with independent progress and update times',async t=>{
 const {api,document,db}=await app(t),item=standupFixture(api,document);await settle();api.showTab('specs');const calls=db.calls.length;
 document.querySelector('.standup-overview-card').click();assert.ok(document.getElementById('modal').classList.contains('standup-dialog'));
 assert.equal(document.querySelectorAll('.standup-item').length,1);assert.equal(document.querySelectorAll('.standup-sub-row').length,2);assert.match(document.querySelector('.standup-report').textContent,/Core setup ready/);assert.match(document.querySelector('.standup-report').textContent,/Awaiting business reply/);
 assert.equal(document.querySelector('[aria-label="Project items completed"]').getAttribute('aria-valuenow'),'0');assert.equal(document.querySelector('[aria-label="Sub-items completed"]').getAttribute('aria-valuenow'),'50');assert.ok(document.querySelector('time[datetime]'));assert.equal(db.calls.length,calls);
 document.querySelector('[data-standup="collapse"]').click();assert.equal(document.querySelector('.standup-item').open,false);document.querySelector('[data-standup="expand"]').click();assert.equal(document.querySelector('.standup-item').open,true);assert.equal(api.state().specs[0].id,item.id);
});

test('stand-up: live search keeps sub-item context, highlights safely and restores collapsed groups without saves',async t=>{
 const {api,document,window,db}=await app(t),first=standupFixture(api,document),second=standupFixture(api,document);
 api.mutate(d=>{const a=d.specs.find(r=>r.id===first.id),b=d.specs.find(r=>r.id===second.id);a.itemId=a.ricefw='MM-042';a.subItems[1].remarks='Awaiting business reply <img src=x onerror=alert(1)>';b.description='Invoice verification';b.remarks='Finance sign-off';b.status='Completed';b.subItems=[];});await settle();
 api.hub.standup.open(first.projectId);document.querySelector('[data-standup="collapse"]').click();const calls=db.calls.length,input=document.getElementById('standupSearch');
 const search=q=>{input.value=q;input.dispatchEvent(new window.Event('input',{bubbles:true}));};
 search('MM-042 business');assert.equal(document.querySelectorAll('.standup-item:not([hidden])').length,1);assert.equal(document.querySelector('.standup-item:not([hidden])').open,false);assert.equal(document.querySelectorAll('.standup-sub-row').length,2);assert.match(document.querySelector('.standup-sub-row.is-search-match').textContent,/Subcontracting/);assert.match(document.getElementById('standupSearchResults').textContent,/1 of 2 project items · 1 matching sub-item/);assert.ok(document.querySelector('.standup-item mark'));assert.equal(document.querySelector('[aria-label="Project items completed"]').getAttribute('aria-valuenow'),'50');
 search('<img');assert.equal(document.querySelector('.standup-report img'),null);assert.equal(document.querySelector('.standup-remarks mark').textContent,'<img');
 search('missing.*');assert.equal(document.querySelectorAll('.standup-item:not([hidden])').length,0);assert.equal(document.querySelector('.standup-no-results').hidden,false);
 document.querySelector('[data-standup="clear-search"]').click();assert.equal(input.value,'');assert.equal(document.activeElement,input);assert.equal(document.querySelectorAll('.standup-item:not([hidden])').length,2);assert.ok([...document.querySelectorAll('.standup-item')].every(el=>!el.open));assert.equal(document.querySelector('.standup-report mark'),null);assert.equal(db.calls.length,calls);
});

test('stand-up: search survives refreshes and Action saves, preserves drafts and resets on reopen or account change',async t=>{
 const {api,document,window}=await app(t),item=standupFixture(api,document),ui=api.hub.standup;ui.open(item.projectId);
 const search=q=>{const input=document.getElementById('standupSearch');input.value=q;input.dispatchEvent(new window.Event('input',{bubbles:true}));return input;};
 search('PO');document.querySelector('.standup-sub-row [data-standup="add"]').click();let form=document.getElementById('standupActionForm');form.elements.namedItem('text').value='Email the business owner';submitLocal(window,form);await settle();assert.equal(document.getElementById('standupSearch').value,'PO');
 const task=api.state().tasks[0];let input=search('email');input.focus();input.setSelectionRange(2,4);api.hub.moveTask(task.id,'blocked');await settle();input=document.getElementById('standupSearch');assert.equal(input.value,'email');assert.equal(document.activeElement,input);assert.equal(input.selectionStart,2);assert.equal(input.selectionEnd,4);assert.match(document.querySelector('.standup-item:not([hidden])').textContent,/Blocked/);
 document.querySelector('.standup-sub-row [data-standup="add"]').click();form=document.getElementById('standupActionForm');form.elements.namedItem('text').value='Unsaved instruction';search('no-match');assert.equal(document.getElementById('standupActionForm'),form);document.querySelector('[data-standup="clear-search"]').click();assert.equal(form.elements.namedItem('text').value,'Unsaved instruction');assert.equal(api.state().tasks.length,1);document.querySelector('[data-standup="cancel-action"]').click();
 search('email');api.closeModal();ui.open(item.projectId);assert.equal(document.getElementById('standupSearch').value,'');search('private term');api.cloud.user={id:'next-account'};api.showTab('home');assert.equal(document.getElementById('modal').open,false);await api.login();ui.open(item.projectId);assert.equal(document.getElementById('standupSearch').value,'');
});

test('stand-up: saving Actions creates linked tasks once, persists together and shows task completion',async t=>{
 const {api,document,window,db}=await app(t),item=standupFixture(api,document),ui=api.hub.standup;ui.open(item.projectId);
 document.querySelector('.standup-sub-row [data-standup="add"]').click();let f=document.getElementById('standupActionForm');f.elements.namedItem('text').value='Email the business team';f.elements.namedItem('dueDate').value='2026-10-23';submitLocal(window,f);await settle();
 let action=api.state().workhub.projectStandup.actions[0],task=api.state().tasks[0];assert.equal(task.taskType,'Project');assert.equal(task.linkId,item.projectId);assert.equal(action.subItemId,item.subItems[0].id);assert.equal(task.task,'Email the business team');assert.equal(db.row.document.data.tasks[0].id,action.taskId);assert.equal(db.row.document.data.workhub.projectStandup.actions[0].taskId,task.id);
 document.querySelector('[data-standup="edit"]').click();f=document.getElementById('standupActionForm');f.elements.namedItem('text').value='Email the confirmed details';submitLocal(window,f);await settle();assert.equal(api.state().tasks.length,1);assert.equal(api.state().tasks[0].task,'Email the confirmed details');
 api.hub.moveTask(task.id,'done');await settle();assert.match(document.querySelector('.standup-actions').closest('.standup-item').textContent,/Completed/);assert.equal(api.state().specs[0].status,'In Progress');
 const restored=api.parseBackup(api.payload(api.state()));assert.equal(restored.workhub.projectStandup.actions[0].taskId,task.id);assert.equal(restored.tasks[0].done,true);
});

test('stand-up: task details and task editing retain the source link and synchronize instruction edits',async t=>{
 const {api,document,window}=await app(t),item=standupFixture(api,document),ui=api.hub.standup;ui.open(item.projectId);document.querySelector('[data-standup="add"]').click();let f=document.getElementById('standupActionForm');f.elements.namedItem('text').value='Request feedback';submitLocal(window,f);await settle();const task=api.state().tasks[0];
 document.querySelector('[data-standup="task"]').click();await settle();assert.match(document.querySelector('.standup-task-context').textContent,/PO configuration/);document.querySelector('[data-standup="source"]').click();assert.ok(document.querySelector('.standup-report'));
 api.editRecord('tasks',task.id);assert.equal(document.getElementById('modal').classList.contains('standup-dialog'),false);f=document.getElementById('editForm');f.elements.namedItem('task').value='Request updated feedback';f.elements.namedItem('feedback').value='Keep this feedback';api.saveEdit(f);await settle();assert.equal(api.state().workhub.projectStandup.actions[0].text,'Request updated feedback');ui.open(item.projectId);assert.match(document.querySelector('.standup-report').textContent,/Request updated feedback/);api.showTab('tasks');assert.ok(document.querySelector('#view .standup-task-context'));assert.equal(api.state().tasks[0].feedback,'Keep this feedback');
});

test('Project tasks: convert an existing task to a new item and share status and sub-items in both directions', async t => {
 const {api,document,window,db}=await app(t);
 const projectId=api.state().activeProjectId;
 const edit=(name,value)=>{
  const el=document.getElementById('editForm').elements.namedItem(name);
  el.value=value;
  el.dispatchEvent(new window.Event('change',{bubbles:true}));
 };
 api.editRecord('tasks');
 edit('task','Validate opening stock');
 edit('taskType','Project');
 edit('projectLink',projectId);
 document.querySelector('[data-action="task-draft-insert"]').click();
 await settle();
 document.querySelector('[data-task-field="title"]').value='Check opening balances';
 api.saveEdit(document.getElementById('editForm'));
 await settle();
 const taskId=api.state().tasks[0].id;
 const subId=api.state().tasks[0].subTasks[0].id;
 api.editRecord('tasks',taskId);
 edit('projectWorkType','item');
 edit('projectItemChoice','create');
 edit('newProjectItemType','Data Migration');
 edit('boardStatus','doing');
 api.saveEdit(document.getElementById('editForm'));
 await settle();
 const task=()=>api.state().tasks.find(row=>row.id===taskId);
 const item=()=>api.state().specs.find(row=>row.id===task().projectItemId);
 assert.equal(item().description,'Validate opening stock');
 assert.equal(item().itemType,'Data Migration');
 assert.equal(item().subItems[0].id,subId);
 assert.equal(item().subItems[0].status,'In Progress');
 assert.equal(db.row.document.data.tasks[0].subTasks.length,0);
 assert.equal(db.row.document.data.specs[0].subItems[0].id,subId);
 assert.equal(api.parseBackup(JSON.stringify(db.row.document)).tasks[0].boardStatus,'doing');

 api.editSubItem(item().id,subId);
 fill(document.getElementById('subItemForm'),{owner:'Inventory lead',dueDate:'2026-11-25',status:'Blocked'});
 api.saveSubItem(document.getElementById('subItemForm'));
 api.closeModal();
 assert.equal(task().subTasks[0].status,'Blocked');
 api.editRecord('tasks',taskId);
 document.querySelector('[data-task-field="remarks"]').value='Balance reconciled';
 document.querySelector('[data-task-field="status"]').value='Completed';
 api.saveEdit(document.getElementById('editForm'));
 await settle();
 assert.equal(item().status,'Completed');
 assert.equal(task().done,true);
 assert.equal(item().subItems[0].owner,'Inventory lead');
 assert.equal(item().subItems[0].dueDate,'2026-11-25');
 assert.equal(item().subItems[0].remarks,'Balance reconciled');
 api.hub.moveTask(taskId,'blocked');
 await settle();
 assert.equal(item().status,'Blocked');
 assert.equal(item().subItems[0].status,'Blocked');
 assert.equal(api.parseBackup(JSON.stringify(db.row.document)).tasks[0].boardStatus,'blocked');
});

test('Project tasks: existing items and general work appear once in stand-up with both groups collapsed', async t => {
 const {api,document,window}=await app(t),item=standupFixture(api,document);
 const editor=async(title,child)=>{
  api.editRecord('tasks');
  const form=document.getElementById('editForm');
  fill(form,{task:title,taskType:'Project',projectLink:item.projectId});
  form.elements.projectLink.dispatchEvent(new window.Event('change',{bubbles:true}));
  document.querySelector('[data-action="task-draft-insert"]').click();
  await settle();
  document.querySelector('[data-task-field="title"]').value=child;
  return form;
 };
 const linked=await editor('PO testing task','Spot check order types');
 linked.elements.projectItemChoice.value='item:'+item.id;
 linked.elements.projectItemChoice.dispatchEvent(new window.Event('change',{bubbles:true}));
 api.saveEdit(linked);
 await settle();
 const linkedId=api.state().tasks[0].id;
 assert.equal(api.state().tasks[0].parentItemId,item.id);
 assert.equal(api.state().specs.length,1);
 assert.equal(api.state().specs[0].subItems.length,2);
 assert.equal(api.state().tasks[0].boardStatus,'todo');

 const general=await editor('Schedule alignment call','Check workshop availability');
 api.saveEdit(general);
 await settle();
 const report=api.hub.standup;
 report.open(item.projectId);
 const itemCard=document.querySelector('[data-report-item]');
 const generalCard=document.querySelector('[data-report-task]');
 assert.equal(document.querySelectorAll('[data-report-row]').length,2);
 assert.equal(document.querySelectorAll('[data-report-row][open]').length,0);
 assert.match(generalCard.closest('section').textContent,/General project work/);
 assert.match(itemCard.textContent,/PO testing task/);
 assert.doesNotMatch(generalCard.textContent,/PO testing task/);
 const search=document.getElementById('standupSearch');
 search.value='workshop availability';
 search.dispatchEvent(new window.Event('input',{bubbles:true}));
 assert.equal(itemCard.hidden,true);
 assert.equal(generalCard.hidden,false);
 assert.equal(generalCard.open,false);
 generalCard.querySelector('summary').click();
 assert.equal(generalCard.open,true);
 api.mutate(d=>{d.tasks.at(-1).remarks='Call confirmed';});
 assert.equal(document.querySelector('[data-report-task]').open,true);
 assert.equal(document.querySelector('[data-report-item]').open,false);
 report.open(item.projectId);
 assert.equal(document.querySelectorAll('[data-report-row][open]').length,0);

 // Linking an existing item keeps all the item’s children when the task is switched back.
 api.editRecord('tasks',linkedId);
 const unlink=document.getElementById('editForm');
 unlink.elements.projectItemChoice.value='';
 unlink.elements.projectItemChoice.dispatchEvent(new window.Event('change',{bubbles:true}));
 api.saveEdit(unlink);
 await settle();
 assert.equal(api.state().tasks[0].parentItemId,undefined);
 assert.equal(api.state().specs[0].subItems.length,2);
 assert.equal(api.state().tasks[0].subTasks[0].title,'Spot check order types');
});

test('Project tasks: creating another main task under the same item preserves completed work', async t => {
 const {api,document,window,db}=await app(t);
 addCompany(api,document,'Receiving company');
 const company=api.state().projectCompanies.at(-1);
 const item=standupFixture(api,document);
 api.mutate(d=>Object.assign(d.specs[0],{companyId:company.id,status:'Completed'}));
 await settle();
 const getItem=()=>api.state().specs.find(row=>row.id===item.id);
 const parentBefore=copy(getItem());
 api.showProjectItems();
 const source=()=>document.querySelector('[data-action="project-source-task"][data-id="'+item.id+'"]');
 await api.action(source());
 let form=document.getElementById('editForm');
 assert.equal(form.elements.task.value,'');
 assert.equal(form.elements.projectLink.value,item.projectId);
 assert.equal(form.elements.companyId.value,company.id);
 assert.equal(form.elements.projectItemChoice.value,'item:'+item.id);
 assert.equal(form.elements.boardStatus.value,'todo');
 assert.equal(document.querySelectorAll('[data-task-draft]').length,0);
 fill(form,{task:'First release check',remarks:'Keep my completed evidence',trNumber:'D01K900001'});
 api.saveEdit(form);
 const firstId=api.state().tasks[0].id;
 addTaskSub(api,document,firstId,'Only my first check','Evidence','Signed off');
 api.hub.moveTask(firstId,'done');
 await settle();
 const firstBefore=copy(api.state().tasks[0]),storedBefore=copy(db.row.document.data.tasks[0]);
 assert.equal(firstBefore.done,true);
 api.showTab('tasks');
 await api.action(document.querySelector('.tasks-workspace [data-action="new"][data-group="tasks"]'));
 form=document.getElementById('editForm');
 const change=(name,value)=>{form.elements[name].value=value; form.elements[name].dispatchEvent(new window.Event('change',{bubbles:true}));};
 change('taskType','Project');change('projectLink',item.projectId);change('companyId',company.id);
 change('projectItemChoice','item:'+item.id);
 assert.equal(form.elements.boardStatus.disabled,false);
 assert.equal(form.querySelectorAll('[data-task-draft]').length,0);
 assert.ok(!form.textContent.includes('Only my first check'));
 fill(form,{task:'Second release check',trNumber:'D01K900002'});
 api.saveEdit(form);await settle();
 const second=api.state().tasks[1];
 assert.notEqual(firstId,second.id);assert.notEqual(firstBefore.number,second.number);
 assert.equal(second.parentItemId,item.id);assert.equal(second.done,false);
 assert.deepEqual(copy(second.subTasks),[]);
 addTaskSub(api,document,second.id,'Second task only','My notes','');
 api.hub.moveTask(second.id,'doing');await settle();
 assert.deepEqual(copy(getItem()),parentBefore);
 assert.deepEqual(copy(api.state().tasks[0]),firstBefore);
 assert.deepEqual(copy(db.row.document.data.tasks[0]),storedBefore);
 const reopened=await app(t,{remote:copy(db.row),login:false});await reopened.api.loadCloud(sessionUser);
 assert.deepEqual(copy(reopened.api.state().tasks[0]),firstBefore);
 assert.equal(reopened.api.state().tasks[1].subTasks[0].title,'Second task only');
 reopened.api.hub.standup.open(item.projectId);
 const card=reopened.document.querySelector('[data-report-item]');
 assert.match(card.textContent,/First release check/);assert.match(card.textContent,/Second release check/);
 assert.equal(reopened.document.querySelectorAll('[data-report-task]').length,0);
});

test('stand-up: saved item types group the newest items first and follow type edits', async t => {
 const {api,document,window}=await app(t);
 const older=standupFixture(api,document);
 const customType='Cutover & readiness';
 api.mutate(d=>d.lists.projectItemTypes.push(customType));
 api.editRecord('specs');
 fill(document.getElementById('editForm'),{description:'Confirm cutover checklist',itemType:customType});
 api.saveEdit(document.getElementById('editForm'));
 const middle=api.state().specs.at(-1);
 api.editRecord('specs');
 fill(document.getElementById('editForm'),{description:'Newest issue review',itemType:older.itemType});
 api.saveEdit(document.getElementById('editForm'));
 await settle();
 const newer=api.state().specs.at(-1);
 assert.ok(Date.parse(older.createdAt)<Date.parse(newer.createdAt));
 // An unrelated order change and a full edit both preserve the creation order.
 api.mutate(d=>d.specs.reverse());
 api.editRecord('specs',older.id);
 fill(document.getElementById('editForm'),{status:'Testing',remarks:'Updated just now'});
 api.saveEdit(document.getElementById('editForm'));
 await settle();
 assert.equal(api.state().specs.find(row=>row.id===older.id).createdAt,older.createdAt);
 api.hub.standup.open(older.projectId);
 const groups=()=>[...document.querySelectorAll('.standup-group[data-item-type]')];
 const rows=group=>[...group.querySelectorAll('[data-report-item]')].map(el=>el.dataset.reportItem);
 assert.deepEqual(groups().map(group=>group.dataset.itemType),[older.itemType,customType]);
 assert.deepEqual(rows(groups()[0]),[newer.id,older.id]);
 assert.deepEqual(rows(groups()[1]),[middle.id]);
 assert.match(groups()[1].querySelector('h3').textContent,/^Cutover & readiness/);
 assert.ok([...document.querySelectorAll('[data-report-item]')].every(el=>!el.open));

 const search=document.getElementById('standupSearch');
 search.value='cutover & readiness';
 search.dispatchEvent(new window.Event('input',{bubbles:true}));
 assert.deepEqual(groups().filter(group=>!group.hidden).map(group=>group.dataset.itemType),[customType]);
 document.querySelector('[data-standup="clear-search"]').click();
 document.querySelector(`[data-report-item="${older.id}"]`).open=true;
 api.mutate(d=>{d.specs.find(row=>row.id===older.id).itemType=customType;});
 assert.deepEqual(rows(groups()[0]),[newer.id]);
 assert.deepEqual(rows(groups()[1]),[middle.id,older.id]);
 assert.equal(document.querySelector(`[data-report-item="${older.id}"]`).open,true);
});

test('Project tasks: role restrictions protect legacy shared progress and exclude unavailable task details', async t => {
 const {api,document,window,db}=await app(t),item=standupFixture(api,document);
 const taskId=addMainTask(api,document,'Private delivery task');
 api.mutate(d=>Object.assign(d.tasks[0],{taskType:'Project',linkId:item.projectId,sourceProjectId:item.projectId,projectItemId:item.id}));
 await settle();
 const permissions=window.WorkHubAccessCatalog.preset();
 permissions.specs={mode:'view'};
 db.access={userId:api.cloud.user.id,role:'member',status:'active',version:2,permissions};
 await api.access.load(api.cloud.user);
 api.editRecord('tasks',taskId);
 let editForm=document.getElementById('editForm');
 assert.equal(editForm.elements.boardStatus.disabled,true);
 assert.equal(editForm.querySelector('[data-task-editor-children]').hidden,true);
 editForm.elements.task.value='Private delivery task renamed';
 api.saveEdit(editForm);
 await settle();
 assert.throws(()=>api.hub.moveTask(taskId,'done'),/cannot edit shared project item/);
 assert.equal(api.state().specs[0].status,'In Progress');

 permissions.specs=window.WorkHubAccessCatalog.preset().specs;
 permissions.tasks={mode:'hidden'};
 await api.access.load(api.cloud.user);
 api.hub.standup.open(item.projectId);
 assert.equal(document.getElementById('standupGeneralTitle'),null);
 assert.doesNotMatch(document.querySelector('.standup-report').textContent,/Private delivery task/);
 const savedTask=copy(db.row.document.data.tasks[0]);
 api.mutate(d=>{d.specs[0].status='Blocked';});
 await settle();
 assert.deepEqual(db.row.document.data.tasks[0],savedTask);
 assert.equal(api.state().tasks[0].boardStatus,'blocked');
 const projected=copy(db.row.document);
 projected.data.specs=[];
 const restored=api.parseBackup(JSON.stringify(projected));
 assert.equal(restored.tasks[0].projectItemId,item.id);
 assert.equal(restored.tasks[0].subTasks.length,0);
});

test('stand-up: cancelled drafts do not create tasks and account changes close the private report',async t=>{
 const {api,document}=await app(t),item=standupFixture(api,document),ui=api.hub.standup;ui.open(item.projectId);document.querySelector('[data-standup="add"]').click();const form=document.getElementById('standupActionForm');form.elements.namedItem('text').value='Private draft';document.querySelector('[data-standup="cancel-action"]').click();assert.equal(api.state().tasks.length,0);assert.equal(api.state().workhub.projectStandup.actions.length,0);
 document.querySelector('[data-standup="add"]').click();const stale=document.getElementById('standupActionForm');stale.elements.namedItem('text').value='Old account instruction';api.cloud.user={id:'22222222-2222-4222-8222-222222222222'};api.showTab('home');assert.equal(document.getElementById('modal').open,false);assert.throws(()=>ui.saveAction(stale),/signing in/);assert.equal(api.state().tasks.length,0);
});

function expireOpening(timers) {
 const timer=[...timers.values()].find(timer=>timer.delay===30000);
 assert.ok(timer,'an opening deadline is armed');timer.callback();
}
test('startup: a stalled session check opens retry controls, ignores its late result and can recover',async t=>{
 let resolveSession,retrying=false;
 const waiting=new Promise(resolve=>resolveSession=resolve),timers=new Map();
 const {api,document,db}=await app(t,{login:false,startupTimers:timers,sessionLookup:()=>retrying?Promise.resolve({data:{session:null},error:null}):waiting});
 expireOpening(timers);await settle();
 assert.equal(document.documentElement.hasAttribute('data-workhub-startup'),false);
 assert.match(api.cloud.status,/Sign-in verification timed out/);
 assert.equal(document.getElementById('cloudRetry').hidden,false);
 resolveSession({data:{session:sessionUser},error:null});await settle();
 assert.equal(api.cloud.user,null);assert.equal(api.cloud.ready,false);assert.equal(db.calls.length,0);
 retrying=true;await api.retryCloud();await settle();
 assert.equal(api.cloud.error,false);assert.equal(document.getElementById('cloudGate').hidden,false);
});
test('startup: failed optional code cannot pin the cover once the sign-in screen is ready',async t=>{
 let resolveSession;const waiting=new Promise(resolve=>resolveSession=resolve);
 const {api,document,window}=await app(t,{login:false,sessionLookup:()=>waiting});
 window.dispatchEvent(new window.ErrorEvent('error',{message:'Optional visual effect failed'}));
 resolveSession({data:{session:null},error:null});await settle();
 assert.equal(document.documentElement.hasAttribute('data-workhub-startup'),false);
 assert.equal(document.getElementById('cloudGate').hidden,false);assert.equal(api.cloud.ready,false);
});
test('startup: background retries never clear the account during its initial records request',async t=>{
 let resolveRow;const waiting=new Promise(resolve=>resolveRow=resolve);
 const {api,document}=await app(t,{login:false,sessionLookup:async()=>({data:{session:sessionUser},error:null}),read:()=>waiting});
 const generation=api.cloud.generation;
 assert.equal(api.cloud.loading,true);await api.retryCloud();await api.retryCloud();
 assert.equal(api.cloud.user.id,sessionUser.user.id);assert.equal(api.cloud.generation,generation);
 resolveRow({data:null,error:null});await settle();
 assert.equal(api.cloud.ready,true);assert.equal(document.documentElement.hasAttribute('data-workhub-startup'),false);
});
test('startup: an older initial session result cannot sign out an account that has already opened',async t=>{
 let resolveSession;const waiting=new Promise(resolve=>resolveSession=resolve);
 const {api,db}=await app(t,{login:false,sessionLookup:()=>waiting});
 await api.loadCloud(sessionUser);
 assert.equal(api.cloud.ready,true);
 resolveSession({data:{session:null},error:null});await settle();
 assert.equal(api.cloud.ready,true);assert.equal(api.cloud.user.id,sessionUser.user.id);assert.equal(db.calls.length,0);
});
test('startup: record timeouts recover the verified cache without accepting late document responses',async t=>{
 const seed=await app(t,{login:false}),data=seed.api.emptyState();data.workhub.preferences.workspace='Protected local copy';
 const key='mm-tracker.cloud.v1:aaotojqkiewbhtnrlcur:'+sessionUser.user.id;
 const cache=JSON.stringify({document:JSON.parse(seed.api.payload(data)),revision:7,pending:null,inFlight:null,baseDocument:null});
 for(const storage of [{[key]:cache},{}]) {
  let resolveRow;const waiting=new Promise(resolve=>resolveRow=resolve),timers=new Map();
  const {api,document,db}=await app(t,{login:false,storage,startupTimers:timers,sessionLookup:async()=>({data:{session:sessionUser},error:null}),read:()=>waiting});
  assert.equal(api.cloud.loading,true);expireOpening(timers);await settle();
  const cached=!!storage[key];
  assert.equal(api.cloud.loading,false);assert.equal(api.cloud.ready,cached);
  assert.equal(document.documentElement.hasAttribute('data-workhub-startup'),false);
  assert.equal(document.getElementById('storageNotice').hidden,false);
  if(cached)assert.equal(api.state().workhub.preferences.workspace,'Protected local copy');
  const before=copy(api.state());
  resolveRow({data:null,error:null});await settle();
  assert.deepEqual(copy(api.state()),before);assert.equal(db.calls.length,0);
 }
});
test('startup: access verification timeouts never expose a cache or accept late permissions',async t=>{
 const seed=await app(t,{login:false}),key='mm-tracker.cloud.v1:aaotojqkiewbhtnrlcur:'+sessionUser.user.id;
 const data=seed.api.emptyState();data.workhub.preferences.workspace='Private cached name';
 const storage={[key]:JSON.stringify({document:JSON.parse(seed.api.payload(data)),revision:1})};
 let resolveSession,resolveAccess;
 const session=new Promise(resolve=>resolveSession=resolve),access=new Promise(resolve=>resolveAccess=resolve),timers=new Map();
 const {api,db,document,window}=await app(t,{login:false,storage,startupTimers:timers,sessionLookup:()=>session});
 db.accessRead=()=>access;
 resolveSession({data:{session:sessionUser},error:null});await settle();
 expireOpening(timers);await settle();
 assert.equal(api.cloud.ready,false);assert.equal(api.access.snapshot(),null);
 assert.equal(document.documentElement.hasAttribute('data-workhub-startup'),false);
 assert.notEqual(api.state().workhub.preferences.workspace,'Private cached name');
 resolveAccess({data:{userId:sessionUser.user.id,role:'owner',status:'active',version:1,permissions:window.WorkHubAccessCatalog.preset()},error:null});await settle();
 assert.equal(api.access.snapshot(),null);assert.equal(api.cloud.ready,false);assert.equal(db.calls.length,0);
});

test('startup: signed-out visitors see the modern sign-in screen after layout preparation',async t=>{
 const {document,window,db}=await app(t,{login:false,styles:true});
 assert.equal(document.documentElement.hasAttribute('data-workhub-startup'),false);
 assert.ok(document.getElementById('hubHeader'));assert.ok(document.getElementById('hubShell'));
 assert.equal(document.getElementById('cloudGate').hidden,false);assert.equal(document.getElementById('tabs').hidden,true);
 assert.notEqual(window.getComputedStyle(document.querySelector('body > header')).visibility,'hidden');
 assert.equal(document.getElementById('workhubStartup').getAttribute('aria-hidden'),'true');assert.equal(db.calls.length,0);
});

test('startup: returning visitors stay covered through session lookup and slow record loading',async t=>{
 let resolveSession,resolveRow;const session=new Promise(resolve=>resolveSession=resolve),row=new Promise(resolve=>resolveRow=resolve);
 const {document,window,api,db}=await app(t,{login:false,sessionLookup:()=>session,read:()=>row});
 assert.equal(document.documentElement.dataset.workhubStartup,'loading');assert.equal(window.getComputedStyle(document.querySelector('body > header')).visibility,'hidden');
 resolveSession({data:{session:{user:{id:'11111111-1111-4111-8111-111111111111',email:'owner@example.com'}}},error:null});await settle();
 assert.equal(document.documentElement.dataset.workhubStartup,'loading');assert.match(document.getElementById('workhubStartupStatus').textContent,/Opening your records/);
 const data=api.emptyState();data.workhub.preferences.workspace='A calm desk';data.workhub.preferences.theme='forest';
 resolveRow({data:{document:JSON.parse(api.payload(data)),revision:1,mutation_id:'initial'},error:null});await settle();
 assert.equal(api.cloud.ready,true);assert.equal(document.documentElement.hasAttribute('data-workhub-startup'),false);
 assert.equal(document.getElementById('hubSiteTitle').textContent,'A calm desk');assert.equal(document.body.dataset.hubTheme,'forest');assert.equal(document.getElementById('cloudGate').hidden,true);assert.equal(db.calls.length,0);
});

test('startup: a renamed website stays branded during reload and follows verified account changes',async t=>{
 const seed=await app(t);seed.api.mutate(d=>{d.workhub.preferences.workspace='My renamed space 🌿';});await settle();
 const storage=Object.fromEntries(Array.from({length:seed.window.localStorage.length},(_,i)=>{const k=seed.window.localStorage.key(i);return[k,seed.window.localStorage.getItem(k)];}));
 storage['mm-tracker.auth.v1:aaotojqkiewbhtnrlcur']=JSON.stringify({user:{id:seed.api.cloud.user.id}});
 let resolveSession,resolveRow;const session=new Promise(resolve=>resolveSession=resolve),row=new Promise(resolve=>resolveRow=resolve);
 const ctx=await app(t,{login:false,storage,sessionLookup:()=>session,read:()=>row}),{api,document,db}=ctx,brand=document.getElementById('workhubStartupBrand');
 assert.equal(brand.textContent,'My renamed space 🌿');assert.equal(document.title,'My renamed space 🌿');assert.equal(document.documentElement.dataset.workhubStartup,'loading');
 resolveSession({data:{session:{user:{id:seed.api.cloud.user.id}}},error:null});await settle();assert.equal(brand.textContent,'My renamed space 🌿');
 const data=seed.api.emptyState();data.workhub.preferences.workspace='Renamed on another device';resolveRow({data:{document:JSON.parse(seed.api.payload(data)),revision:2,mutation_id:'remote'},error:null});await settle();
 assert.equal(brand.textContent,'Renamed on another device');assert.equal(document.getElementById('hubSiteTitle').textContent,brand.textContent);assert.equal(db.calls.length,0);
 db.read=()=>new Promise(()=>{});void api.loadCloud({user:{id:'22222222-2222-4222-8222-222222222222'}});await settle();assert.equal(brand.textContent,'Your workspace');
 await api.loadCloud(null);assert.equal(brand.textContent,'Your workspace');assert.equal(db.calls.length,0);
});

test('startup: failed session lookup exposes styled recovery for returned and rejected errors',async t=>{
 for(const sessionLookup of [async()=>({data:{session:null},error:{message:'Session unavailable'}}),async()=>{throw Error('Network unavailable');}]){
  const {document,api,db}=await app(t,{login:false,sessionLookup});
  assert.equal(document.documentElement.hasAttribute('data-workhub-startup'),false);assert.ok(document.getElementById('hubHeader'));assert.equal(api.cloud.error,true);
  assert.equal(document.getElementById('storageNotice').hidden,false);assert.equal(document.getElementById('cloudGate').hidden,false);assert.equal(db.calls.length,0);
 }
});

test('startup: offline record loading opens an existing recovery copy or the styled retry notice',async t=>{
 const seed=await app(t,{login:false}),data=seed.api.emptyState();data.workhub.preferences.workspace='My cached workspace';
 const key='mm-tracker.cloud.v1:aaotojqkiewbhtnrlcur:11111111-1111-4111-8111-111111111111',cache=JSON.stringify({document:JSON.parse(seed.api.payload(data)),revision:1,pending:null,inFlight:null,baseDocument:null});
 for(const storage of [{[key]:cache},{}]){
  const {document,api,db}=await app(t,{login:false,storage,sessionLookup:async()=>({data:{session:{user:{id:'11111111-1111-4111-8111-111111111111',email:'owner@example.com'}}},error:null}),read:async()=>({data:null,error:{message:'Failed to fetch'}})});
  assert.equal(document.documentElement.hasAttribute('data-workhub-startup'),false);assert.equal(document.getElementById('storageNotice').hidden,false);assert.equal(db.calls.length,0);
  assert.equal(api.cloud.ready,!!storage[key]);assert.equal(document.getElementById('cloudGate').hidden,!!storage[key]);
  if(storage[key])assert.equal(document.getElementById('hubSiteTitle').textContent,'My cached workspace');
 }
});

test('startup: an unavailable sign-in client leaves a usable modern recovery screen',async t=>{
 const {document,api,db}=await app(t,{login:false,cloudClient:false});
 assert.equal(document.documentElement.hasAttribute('data-workhub-startup'),false);assert.equal(api.cloud.error,true);assert.match(document.getElementById('storageNotice').textContent,/Cloud sign-in could not load/);assert.ok(document.getElementById('hubShell'));assert.equal(db.calls.length,0);
});

function addCompany(api,document,name='Farms'){
 api.editCompany();const form=document.getElementById('companyForm');
 form.elements.namedItem('name').value=name;api.saveCompany(form);
}
function addProcess(api,document,{area='Procurement',item='Purchase order',code='PO-001'}={}){
 api.editProcess();const form=document.getElementById('processForm');
 form.elements.namedItem('area').value=area;form.elements.namedItem('item').value=item;form.elements.namedItem('code').value=code;
 api.saveProcess(form);
}
function areaRow(document,name){return[...document.querySelectorAll('[data-area-id]')].find(row=>row.querySelector('[data-area-name]').value===name);}

function addMainTask(api,document,title='Main deliverable'){
 api.editRecord('tasks');const form=document.getElementById('editForm');form.elements.namedItem('task').value=title;api.saveEdit(form);return api.state().tasks.at(-1).id;
}
function addTaskSub(api,document,parent,title,remarks,feedback,status='Not started'){
 api.editTaskSub(parent);const form=document.getElementById('taskSubForm');
 for(const [name,value]of Object.entries({title,remarks,feedback,status}))form.elements.namedItem(name).value=value;
 api.saveTaskSub(form);return api.state().tasks.find(task=>task.id===parent).subTasks.at(-1).id;
}

test('Tasks workspace drafts sub-items in the main editor and saves once across status changes', async t => {
 const {api, document, window, db} = await app(t);
 api.showTab('tasks');
 api.editRecord('tasks');
 let form = document.getElementById('editForm');
 const insert = async (title, remarks, feedback) => {
   form.querySelector('[data-action="task-draft-insert"]').click();
   await settle();
   const row = [...form.querySelectorAll('[data-task-draft]')].at(-1);
   for (const [key, value] of Object.entries({title, remarks, feedback}))
     row.querySelector('[data-task-field="' + key + '"]').value = value;
   return row;
 };
 const status = value => {
   form.elements.boardStatus.value = value;
   form.elements.boardStatus.dispatchEvent(new window.Event('change', {bubbles:true}));
 };
 form.elements.task.value = 'Prepare workstream';
 const first = await insert('Review design', 'Original remarks', 'Approved');
 await insert('Build configuration', '', '');
 status('blocked');
 assert.equal(first.querySelector('select').disabled, true);
 assert.equal(first.querySelector('select').value, 'Blocked');
 status('todo');
 assert.equal(first.querySelector('select').disabled, false);
 assert.equal(first.querySelector('select').value, 'Not started');
 status('blocked');
 assert.match(form.querySelector('[data-task-status-preview]').textContent, /all 2 sub-items to Blocked/);
 assert.equal(db.calls.length, 0);
 api.saveEdit(form);
 await settle();
 assert.equal(db.calls.length, 1);
 const saved = copy(api.state().tasks[0]);
 assert.deepEqual(saved.subTasks.map(s => s.status), ['Blocked', 'Blocked']);
 assert.equal(saved.subTasks[0].feedback, 'Approved');
 assert.equal(db.row.document.data.tasks[0].subTasks.length, 2);

 api.editRecord('tasks', saved.id);
 form = document.getElementById('editForm');
 form.querySelector('[data-action="task-draft-discard"]').click();
 await settle();
 api.closeModal();
 assert.deepEqual(copy(api.state().tasks[0]), saved);
 assert.equal(db.calls.length, 1);

 api.editRecord('tasks', saved.id);
 form = document.getElementById('editForm');
 const rows = form.querySelectorAll('[data-task-draft]');
 rows[0].querySelector('[data-task-field="title"]').value = 'Review revised design';
 rows[1].querySelector('[data-action="task-draft-discard"]').click();
 await settle();
 await insert('Capture sign-off', 'Next step', 'Awaiting review');
 status('doing');
 api.saveEdit(form);
 await settle();
 const edited = copy(api.state().tasks[0]);
 assert.equal(db.calls.length, 2);
 assert.equal(edited.boardStatus, 'doing');
 assert.deepEqual(edited.subTasks.map(s => s.status), ['In Progress', 'In Progress']);
 assert.deepEqual(edited.subTasks.map(s => s.title), ['Review revised design', 'Capture sign-off']);
 assert.equal(edited.subTasks[0].id, saved.subTasks[0].id);
 assert.equal(edited.subTasks[0].remarks, 'Original remarks');
 assert.equal(edited.subTasks[1].feedback, 'Awaiting review');
 assert.ok(document.querySelector('.tasks-workspace .task-subitems[open] .task-child'));
 document.querySelector('[data-action="task-edit-children"]').click();
 await settle();
 const reopened = document.getElementById('editForm');
 assert.equal(reopened.dataset.id, saved.id);
 assert.equal(reopened.querySelectorAll('[data-task-draft]').length, 3);
 assert.equal(reopened.querySelector('[data-task-draft]:last-child select').value, 'In Progress');
 assert.equal(db.calls.length, 2);
});

test('Tasks workspace rejects a stale inline editor after a newer task change', async t => {
 const {api, document, db} = await app(t);
 const id = addMainTask(api, document, 'Maintain a delivery');
 await settle();
 api.editRecord('tasks', id);
 const stale = document.getElementById('editForm');
 stale.elements.task.value = 'Unsaved changes';
 api.hub.moveTask(id, 'doing');
 await settle();
 assert.throws(() => api.saveEdit(stale), /task changed while the editor was open/i);
 assert.equal(api.state().tasks[0].task, 'Maintain a delivery');
 assert.equal(api.state().tasks[0].boardStatus, 'doing');
 assert.equal(db.calls.length, 2);
});

test('task quick feedback appends a save-time timestamp without changing remarks, children or other tasks',async t=>{
 const {api,document,window,db}=await app(t),id=addMainTask(api,document,'Stock <review>');await settle();
 addTaskSub(api,document,id,'Check receipt','Child remarks','Child feedback','Blocked');await settle();
 const other=addMainTask(api,document,'Unrelated task');await settle();
 api.mutate(d=>{const task=d.tasks.find(x=>x.id===id);task.remarks='Keep these remarks';task.feedback='Earlier feedback';});await settle();
 const before=copy(api.state().tasks.find(x=>x.id===id)),unrelated=copy(api.state().tasks.find(x=>x.id===other));
 const RealDate=window.Date;let time='2026-10-21T09:00:00';window.Date=class extends RealDate{constructor(...args){super(...(args.length?args:[time]));}static now(){return new RealDate(time).getTime();}};
 api.showTab('tasks');const calls=db.calls.length,button=document.querySelector('[data-hub="task-feedback"][data-id="'+id+'"]');assert.ok(button);assert.equal(document.querySelectorAll('[data-hub="task-feedback"][data-id="'+id+'"]').length,1);button.click();await settle();
 const form=document.getElementById('hubTaskFeedback');assert.ok(form);assert.equal(document.getElementById('editForm'),null);assert.equal(form.querySelector('h3').textContent,'Stock <review>');assert.equal(form.elements.namedItem('feedback').value,'');assert.match(form.querySelector('details').textContent,/Earlier feedback/);assert.equal(db.calls.length,calls);
 time='2026-10-21T10:37:00';form.elements.namedItem('feedback').value='  Confirmed <script>alert(1)</script>\nReady for testing  ';form.dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));await settle();
 const feedback='Earlier feedback\n\nConfirmed <script>alert(1)</script>\nReady for testing [21-10-2026 10:37]';
 assert.deepEqual(copy(api.state().tasks.find(x=>x.id===id)),{...before,feedback});assert.deepEqual(copy(api.state().tasks.find(x=>x.id===other)),unrelated);assert.equal(document.getElementById('modal').open,false);assert.equal(db.calls.length,calls+1);assert.equal(db.row.document.data.tasks.find(x=>x.id===id).feedback,feedback);assert.equal(document.querySelector('#view script'),null);assert.match(document.querySelector('.task-parent-notes').textContent,/21-10-2026 10:37/);
 api.hub.submit(form);await settle();assert.equal(db.calls.length,calls+1);
 assert.equal(api.parseBackup(api.payload(api.state())).tasks.find(x=>x.id===id).feedback,feedback);
 const report=window.WorkHubReports.files(api.state(),{asOf:'2026-10-21'});assert.ok(report.model.sheets.find(s=>s.name==='Task notes').rows.some(row=>row.values.includes(feedback)));
 const reopened=await app(t,{remote:copy(db.row),login:false});await reopened.api.loadCloud(sessionUser);await settle();assert.equal(reopened.api.state().tasks.find(x=>x.id===id).feedback,feedback);
});

test('task quick feedback is available from the board and Details; opening and cancelling never saves',async t=>{
 const {api,document,db}=await app(t),id=addMainTask(api,document,'Board feedback');await settle();api.hub.setBoard(true);api.showTab('tasks');const calls=db.calls.length;
 const card=document.querySelector('[data-task-card="'+id+'"]');card.querySelector('[data-hub="task-feedback"]').click();await settle();assert.ok(document.getElementById('hubTaskFeedback'));document.querySelector('#hubTaskFeedback [data-hub="close"]').click();await settle();assert.equal(document.getElementById('modal').open,false);assert.equal(db.calls.length,calls);
 card.querySelector('[data-hub="task-detail"]').click();await settle();document.querySelector('#modalBody [data-hub="task-feedback"]').click();await settle();const form=document.getElementById('hubTaskFeedback');form.elements.namedItem('feedback').value='Board update';api.hub.submit(form);await settle();assert.match(api.state().tasks[0].feedback,/^Board update \[\d{2}-\d{2}-\d{4} \d{2}:\d{2}\]$/);assert.equal(db.calls.length,calls+1);
});

test('task quick feedback keeps the draft on blank, full-history and conflicting saves',async t=>{
 const {api,document,db}=await app(t),id=addMainTask(api,document,'Feedback limits');await settle();await hubAction(api,'task-feedback',{id});let form=document.getElementById('hubTaskFeedback'),calls=db.calls.length;form.elements.namedItem('feedback').value=' \n ';assert.throws(()=>api.hub.submit(form),/Enter feedback/);assert.equal(document.getElementById('modal').open,true);assert.equal(db.calls.length,calls);
 form.elements.namedItem('feedback').value='Keep this draft';api.cloud.conflict=true;assert.throws(()=>api.hub.submit(form),/reload cloud records/);assert.equal(form.elements.namedItem('feedback').value,'Keep this draft');assert.equal(document.getElementById('modal').open,true);assert.equal(api.state().tasks[0].feedback,'');assert.equal(db.calls.length,calls);api.cloud.conflict=false;
 api.mutate(d=>{d.tasks[0].feedback='x'.repeat(32760);});await settle();calls=db.calls.length;assert.throws(()=>api.hub.submit(form),/Feedback history is full/);assert.equal(form.elements.namedItem('feedback').value,'Keep this draft');assert.equal(db.calls.length,calls);assert.equal(api.state().tasks[0].feedback.length,32760);
});

test('task quick feedback appends to current history and rejects cancelled, replaced, deleted or wrong-account forms',async t=>{
 const {api,document,db}=await app(t),id=addMainTask(api,document,'Fresh feedback');await settle();await hubAction(api,'task-feedback',{id});let form=document.getElementById('hubTaskFeedback');form.elements.namedItem('feedback').value='New feedback';api.mutate(d=>{d.tasks[0].feedback='Update added while the form was open';});await settle();api.hub.submit(form);await settle();assert.match(api.state().tasks[0].feedback,/^Update added while the form was open\n\nNew feedback \[/);
 await hubAction(api,'task-feedback',{id});form=document.getElementById('hubTaskFeedback');form.elements.namedItem('feedback').value='Cancelled';api.closeModal();let calls=db.calls.length;assert.throws(()=>api.hub.submit(form),/Reopen Add feedback/);assert.equal(db.calls.length,calls);
 await hubAction(api,'task-feedback',{id});const replaced=document.getElementById('hubTaskFeedback');replaced.elements.namedItem('feedback').value='Old form';await hubAction(api,'task-feedback',{id});assert.throws(()=>api.hub.submit(replaced),/Reopen Add feedback/);
 form=document.getElementById('hubTaskFeedback');form.elements.namedItem('feedback').value='Deleted task';api.mutate(d=>{d.tasks=[];});await settle();calls=db.calls.length;assert.throws(()=>api.hub.submit(form),/Task no longer exists/);assert.equal(db.calls.length,calls);api.closeModal();
 const next=addMainTask(api,document,'Account safety');await settle();await hubAction(api,'task-feedback',{id:next});form=document.getElementById('hubTaskFeedback');form.elements.namedItem('feedback').value='Previous account';calls=db.calls.length;api.cloud.user={id:'22222222-2222-4222-8222-222222222222'};api.showTab('tasks');assert.equal(document.getElementById('modal').open,false);assert.throws(()=>api.hub.submit(form),/signing in/);assert.equal(db.calls.length,calls);assert.equal(api.state().tasks[0].feedback,'');
});

function addBooking(api,document,start,end,{date='2026-10-16',endDate=date,text='Focused work'}={}){
 api.openRangeEditor(date,start,'',true);const form=document.getElementById('scheduleForm');
 form.elements.namedItem('endDate').value=endDate;form.elements.namedItem('endTime').value=end;form.elements.namedItem('text').value=text;api.saveRange(form);
}

test('project quick feedback is timestamped at save, shown on cards and Traceability, and retained in editors, reports and cloud records',async t=>{
 const ctx=await app(t),{api,document,window,db}=ctx,{itemId}=await addProjectDeliverable(ctx),get=()=>api.state().specs.find(r=>r.id===itemId);api.mutate(d=>{d.specs.find(r=>r.id===itemId).remarks='Keep the original scope';});await settle();
 const before=copy(get()),RealDate=window.Date;let time='2026-10-21T09:00:00';window.Date=class extends RealDate{constructor(...args){super(...(args.length?args:[time]));}static now(){return new RealDate(time).getTime();}};
 api.showProjectItems();assert.equal(document.querySelector('.item-feedback p').textContent,'No feedback yet.');let calls=db.calls.length;document.querySelector('.item-card [data-hub="item-feedback"]').click();await settle();let form=document.getElementById('hubItemFeedback');assert.ok(form);assert.equal(document.getElementById('editForm'),null);assert.match(form.querySelector('h3').textContent,/Prepare purchasing design/);assert.equal(db.calls.length,calls);
 time='2026-10-21T10:41:00';form.elements.namedItem('feedback').value='Confirmed <script>alert(1)</script>\nReady for testing';form.dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));await settle();let feedback='Confirmed <script>alert(1)</script>\nReady for testing [21-10-2026 10:41]';assert.deepEqual(copy(get()),{...before,feedback});assert.equal(document.querySelector('.item-feedback p').textContent,feedback);assert.equal(document.querySelector('.item-feedback script'),null);assert.equal(db.calls.length,calls+1);api.hub.submit(form);await settle();assert.equal(db.calls.length,calls+1);
 document.querySelector('.item-card [data-action="view-item-links"]').click();await settle();assert.equal(document.querySelector('#modalBody .item-feedback p').textContent,feedback);document.querySelector('#modalBody [data-hub="item-feedback"]').click();await settle();form=document.getElementById('hubItemFeedback');assert.equal(form.querySelector('details p').textContent,feedback);time='2026-10-22T11:05:00';form.elements.namedItem('feedback').value='Business signed off';api.hub.submit(form);await settle();feedback+='\n\nBusiness signed off [22-10-2026 11:05]';assert.equal(get().feedback,feedback);assert.equal(document.querySelector('.item-feedback p').textContent,feedback);
 api.editRecord('specs',itemId);form=document.getElementById('editForm');assert.equal(form.elements.namedItem('feedback').value,feedback);form.elements.namedItem('reference').value='Approved design';api.saveEdit(form);await settle();assert.equal(get().feedback,feedback);assert.ok(api.state().workhub.workLibrary.events.some(e=>e.kind==='specs'&&e.recordId===itemId&&e.changes.some(c=>c.field==='feedback')));assert.deepEqual(copy(get().subItems),before.subItems);assert.equal(get().remarks,before.remarks);assert.equal(get().statusDate,before.statusDate);assert.equal(db.row.document.data.specs.find(r=>r.id===itemId).feedback,feedback);assert.equal(api.parseBackup(api.payload(api.state())).specs.find(r=>r.id===itemId).feedback,feedback);
 const legacy=api.reportModel(api.state(),'2026-10-22').find(s=>s.name==='Project items');assert.equal(legacy.rows[0][legacy.headers.indexOf('Item feedback')],feedback);assert.ok(legacy.rows.every(row=>row.length===legacy.headers.length));const report=window.WorkHubReports.build(api.state(),{asOf:'2026-10-22'});assert.ok(report.sheets.find(s=>s.name==='Project notes').rows.some(row=>row.values.includes(feedback)));
 const reopened=await app(t,{remote:copy(db.row),login:false});await reopened.api.loadCloud(sessionUser);await settle();reopened.api.showProjectItems();assert.equal(reopened.api.state().specs.find(r=>r.id===itemId).feedback,feedback);assert.equal(reopened.document.querySelector('.item-feedback p').textContent,feedback);
 const old=copy(api.state());delete old.specs[0].feedback;const restored=api.parseBackup(JSON.stringify({app:'mm-ticket-tracker',version:9,data:old}));assert.equal(restored.specs[0].feedback,'');restored.specs[0].feedback='x'.repeat(32768);assert.throws(()=>api.validate(restored),/oversized text/);
});

test('project feedback targets keep main and sub-item histories separate, preserve typed drafts and display each history beside its item',async t=>{
 const ctx=await app(t),{api,document,window,db}=ctx,{itemId,subItemId}=await addProjectDeliverable(ctx);api.editSubItem(itemId);let form=document.getElementById('subItemForm');fill(form,{title:'Prepare the next step',remarks:'Other scope',feedback:'Sibling review'});api.saveSubItem(form);await settle();api.mutate(d=>{const item=d.specs.find(r=>r.id===itemId);item.feedback='Main review';item.subItems.find(r=>r.id===subItemId).feedback='Child review';});await settle();useDay(window,'2026-10-21');const before=copy(api.state().specs.find(r=>r.id===itemId)),child=before.subItems.find(r=>r.id===subItemId),sibling=before.subItems.find(r=>r.id!==subItemId);api.showProjectItems();let calls=db.calls.length;document.querySelector('.item-card [data-hub="item-feedback"]:not([data-sub])').click();await settle();form=document.getElementById('hubItemFeedback');const target=form.elements.namedItem('feedbackTarget');assert.equal(target.value,'');assert.equal(target.options.length,3);assert.match(target.options[0].textContent,/Main item/);assert.match(target.options[1].textContent,/Sub-item/);assert.equal(form.querySelector('details p').textContent,'Main review');form.elements.namedItem('feedback').value='Typed before choosing a target';
 target.value=subItemId;target.dispatchEvent(new window.Event('change',{bubbles:true}));await settle();assert.equal(form.querySelector('details p').textContent,'Child review');assert.equal(form.elements.namedItem('feedback').value,'Typed before choosing a target');target.value='';target.dispatchEvent(new window.Event('change',{bubbles:true}));assert.equal(form.querySelector('details p').textContent,'Main review');target.value=subItemId;target.dispatchEvent(new window.Event('change',{bubbles:true}));assert.equal(db.calls.length,calls);api.hub.submit(form);await settle();const feedback='Child review\n\nTyped before choosing a target [21-10-2026 12:00]',item=api.state().specs.find(r=>r.id===itemId),updated=item.subItems.find(r=>r.id===subItemId);assert.deepEqual(copy(updated),{...child,feedback,updatedAt:new window.Date().toISOString()});assert.equal(item.feedback,'Main review');assert.deepEqual(copy(item.subItems.find(r=>r.id===sibling.id)),sibling);assert.deepEqual(copy(item.statusHistory),before.statusHistory);assert.equal(db.calls.length,calls+1);document.querySelector('[data-pi="expand"][data-id="'+itemId+'"]').click();assert.equal(document.querySelector('.item-card [data-feedback-sub="'+subItemId+'"] p').textContent,feedback);assert.match(document.querySelector('.item-card [data-feedback-sub="'+subItemId+'"] h5').textContent,/Review release strategy/);assert.equal(document.querySelector('.item-card [data-feedback-sub=""] p').textContent,'Main review');
 document.querySelector('.item-card [data-sub="'+subItemId+'"][data-hub="item-feedback"]').click();await settle();assert.equal(document.getElementById('hubItemFeedback').elements.namedItem('feedbackTarget').value,subItemId);api.closeModal();api.openSubItems(itemId);assert.equal(document.querySelector('#modalBody [data-feedback-sub="'+subItemId+'"] p').textContent,feedback);document.querySelector('#modalBody [data-sub="'+sibling.id+'"][data-hub="item-feedback"]').click();await settle();assert.equal(document.getElementById('hubItemFeedback').elements.namedItem('feedbackTarget').value,sibling.id);assert.equal(document.querySelector('#hubItemFeedback details p').textContent,'Sibling review');api.closeModal();await api.action({dataset:{action:'view-item-links',id:itemId}});assert.equal(document.querySelector('#modalBody [data-feedback-sub="'+subItemId+'"] p').textContent,feedback);assert.equal(document.querySelector('#modalBody [data-feedback-sub=""] p').textContent,'Main review');assert.equal(db.calls.length,calls+1);
});

test('sub-item feedback survives child and parent edits, status changes, search, account reopening, backups and reports',async t=>{
 const ctx=await app(t),{api,document,window,db}=ctx,{itemId,subItemId}=await addProjectDeliverable(ctx);useDay(window,'2026-10-21');await hubAction(api,'item-feedback',{id:itemId,sub:subItemId});let form=document.getElementById('hubItemFeedback');assert.equal(form.elements.namedItem('feedbackTarget').value,subItemId);form.elements.namedItem('feedback').value='A child-only validation finding';api.hub.submit(form);await settle();const feedback='A child-only validation finding [21-10-2026 12:00]';api.editSubItem(itemId,subItemId);form=document.getElementById('subItemForm');assert.equal(form.elements.namedItem('feedback').value,feedback);fill(form,{title:'Confirm the approver matrix',owner:'Process owner'});api.saveSubItem(form);await settle();api.hub.workbench.changeStatus('specSub',subItemId,itemId,'Completed','2026-10-21');await settle();api.editRecord('specs',itemId);form=document.getElementById('editForm');form.elements.namedItem('remarks').value='Main scope still independent';api.saveEdit(form);await settle();let item=api.state().specs.find(r=>r.id===itemId),sub=item.subItems.find(r=>r.id===subItemId);assert.equal(sub.feedback,feedback);assert.equal(sub.status,'Completed');assert.equal(item.feedback,'');assert.equal(db.row.document.data.specs.find(r=>r.id===itemId).subItems.find(r=>r.id===subItemId).feedback,feedback);assert.equal(api.parseBackup(api.payload(api.state())).specs.find(r=>r.id===itemId).subItems.find(r=>r.id===subItemId).feedback,feedback);assert.ok(api.state().workhub.workLibrary.events.some(e=>e.recordId===itemId&&e.sourceId===subItemId&&e.changes.some(c=>c.field==='feedback')));
 const legacy=api.reportModel(api.state(),'2026-10-21').find(s=>s.name==='Project items'),row=legacy.rows.find(row=>row[legacy.headers.indexOf('Sub-item ID')]===subItemId);assert.equal(row[legacy.headers.indexOf('Item feedback')],feedback);const report=window.WorkHubReports.build(api.state(),{asOf:'2026-10-21'}),note=report.sheets.find(s=>s.name==='Project notes').rows.find(row=>row.values.includes(feedback));assert.equal(note.values[1],'Sub-item feedback');assert.match(note.values[2],/Prepare purchasing design.*Confirm the approver matrix/);api.closeModal();api.showProjectItems();const search=document.getElementById('specSearch');search.value='child-only validation finding';search.dispatchEvent(new window.Event('input',{bubbles:true}));assert.equal(document.querySelectorAll('.item-card').length,1);
 const reopened=await app(t,{remote:copy(db.row),login:false});await reopened.api.loadCloud(sessionUser);await settle();item=reopened.api.state().specs.find(r=>r.id===itemId);assert.equal(item.subItems.find(r=>r.id===subItemId).feedback,feedback);reopened.api.showProjectItems();reopened.document.querySelector('[data-pi="expand"][data-id="'+itemId+'"]').click();assert.equal(reopened.document.querySelector('[data-feedback-sub="'+subItemId+'"] p').textContent,feedback);
});

test('sub-item feedback refuses foreign or deleted children and full histories without falling back to the main item',async t=>{
 const ctx=await app(t),{api,document,window,db}=ctx,{itemId,subItemId}=await addProjectDeliverable(ctx),other=await addProjectDeliverable(ctx,'MM-43');api.mutate(d=>{d.specs.find(r=>r.id===itemId).feedback='Main feedback must stay unchanged';});await settle();await hubAction(api,'item-feedback',{id:itemId,sub:subItemId});const form=document.getElementById('hubItemFeedback'),target=form.elements.namedItem('feedbackTarget');form.elements.namedItem('feedback').value='Keep this draft';target.append(new window.Option('Foreign child',other.subItemId));target.value=other.subItemId;let calls=db.calls.length;assert.throws(()=>api.hub.submit(form),/Sub-item no longer exists/);assert.equal(db.calls.length,calls);assert.equal(form.elements.namedItem('feedback').value,'Keep this draft');target.value=subItemId;api.cloud.conflict=true;assert.throws(()=>api.hub.submit(form),/reload cloud records/);api.cloud.conflict=false;api.mutate(d=>{d.specs.find(r=>r.id===itemId).subItems.find(r=>r.id===subItemId).feedback='x'.repeat(32760);});await settle();const before=copy(api.state().specs);calls=db.calls.length;assert.throws(()=>api.hub.submit(form),/Feedback history is full/);assert.deepEqual(copy(api.state().specs),before);assert.equal(db.calls.length,calls);assert.equal(form.elements.namedItem('feedback').value,'Keep this draft');api.mutate(d=>{d.specs.find(r=>r.id===itemId).subItems=[];});await settle();calls=db.calls.length;assert.throws(()=>api.hub.submit(form),/Sub-item no longer exists/);assert.equal(db.calls.length,calls);assert.equal(api.state().specs.find(r=>r.id===itemId).feedback,'Main feedback must stay unchanged');assert.equal(api.state().specs.find(r=>r.id===other.itemId).subItems[0].feedback,'');await assert.rejects(hubAction(api,'item-feedback',{id:itemId,sub:subItemId}),/Sub-item no longer exists/);
});

test('legacy sub-items gain empty feedback and malformed restored histories are rejected without truncation',async t=>{
 const ctx=await app(t),{api}=ctx,{itemId,subItemId}=await addProjectDeliverable(ctx),old=copy(api.state()),item=old.specs.find(r=>r.id===itemId),sub=item.subItems.find(r=>r.id===subItemId);delete sub.feedback;const raw=()=>JSON.stringify({app:'mm-ticket-tracker',version:9,data:old}),restored=api.parseBackup(raw()).specs.find(r=>r.id===itemId).subItems.find(r=>r.id===subItemId);assert.equal(restored.feedback,'');assert.equal(restored.remarks,sub.remarks);assert.equal(restored.title,sub.title);for(const value of ['x'.repeat(32768),null,12]){sub.feedback=value;assert.throws(()=>api.parseBackup(raw()),/project sub-item details/);}assert.equal(api.state().specs.find(r=>r.id===itemId).subItems[0].feedback,'');
});

test('ticket quick Status update appends to its existing journal and immediately displays the update and save-time date and time',async t=>{
 const {api,document,window,db}=await app(t),id=addWishlistTicket(api,document);await settle();const other=addReportTicket(api,document,'OTHER-2049');await settle();const before=copy(api.state().tickets.find(r=>r.id===id)),unrelated=copy(api.state().tickets.find(r=>r.id===other)),trackers=copy(api.state().trackers),RealDate=window.Date;let time='2026-10-21T09:00:00';window.Date=class extends RealDate{constructor(...args){super(...(args.length?args:[time]));}static now(){return new RealDate(time).getTime();}};
 api.showTab('tickets');const calls=db.calls.length;document.querySelector('[data-hub="ticket-update"][data-id="'+id+'"]').click();await settle();const form=document.getElementById('hubTicketUpdate');assert.ok(form);assert.equal(form.elements.namedItem('feedback'),null);assert.equal(form.elements.namedItem('newHistory').value,'');assert.equal(form.querySelector('details p').textContent,before.history);assert.equal(db.calls.length,calls);time='2026-10-22T11:23:45';form.elements.namedItem('newHistory').value='  User confirmed <b>the result</b>\nTransport can proceed  ';form.dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));await settle();const entry='User confirmed <b>the result</b>\nTransport can proceed [22-10-2026 11:23:45]',history=before.history+'\n'+entry;
 assert.deepEqual(copy(api.state().tickets.find(r=>r.id===id)),{...before,history,historyDate:'2026-10-22',historyTime:'11:23:45'});assert.deepEqual(copy(api.state().tickets.find(r=>r.id===other)),unrelated);assert.deepEqual(copy(api.state().trackers),trackers);assert.equal(db.calls.length,calls+1);assert.equal(db.row.document.data.tickets.find(r=>r.id===id).history,history);const card=document.querySelector('[data-hub="ticket-update"][data-id="'+id+'"]').closest('article');assert.equal(card.querySelector('.ticket-history-preview p').textContent,entry);assert.equal(card.querySelector('.ticket-history-preview b'),null);assert.equal(card.querySelector('.ticket-history-preview time').textContent,'2026-10-22 11:23:45');api.hub.submit(form);await settle();assert.equal(db.calls.length,calls+1);
 await api.action({dataset:{action:'detail',id}});assert.equal(document.querySelector('.ticket-detail-update p').textContent,entry);assert.equal(document.querySelector('.ticket-detail-update time').textContent,'2026-10-22 11:23:45');assert.match(document.querySelector('#historyForm label').textContent,/Status update/);assert.equal(document.querySelector('.ticket-history-archive .history').textContent,history);assert.equal(api.parseBackup(api.payload(api.state())).tickets.find(r=>r.id===id).history,history);const report=window.WorkHubReports.build(api.state(),{asOf:'2026-10-22'});assert.ok(report.sheets.find(s=>s.name==='Ticket updates').rows.some(row=>row.values.includes(entry)));
 const reopened=await app(t,{remote:copy(db.row),login:false});await reopened.api.loadCloud(sessionUser);await settle();assert.equal(reopened.api.state().tickets.find(r=>r.id===id).history,history);
});

for(const kind of ['specs','tickets'])test(kind+' quick updates reject blank, stale, oversized and wrong-account drafts without changing records',async t=>{
 const ctx=await app(t),{api,document,db}=ctx,id=kind==='specs'?(await addProjectDeliverable(ctx)).itemId:addReportTicket(api,document),action=kind==='specs'?'item-feedback':'ticket-update',formId=kind==='specs'?'hubItemFeedback':'hubTicketUpdate',field=kind==='specs'?'feedback':'history',input=kind==='specs'?'feedback':'newHistory';await settle();await hubAction(api,action,{id});let form=document.getElementById(formId),calls=db.calls.length;form.elements.namedItem(input).value=' \n ';assert.throws(()=>api.hub.submit(form),/Enter/);assert.equal(db.calls.length,calls);form.elements.namedItem(input).value='Keep this draft';api.cloud.conflict=true;assert.throws(()=>api.hub.submit(form),/reload cloud records/);assert.equal(form.elements.namedItem(input).value,'Keep this draft');assert.equal(document.getElementById('modal').open,true);api.cloud.conflict=false;
 api.mutate(d=>{d[kind].find(r=>r.id===id)[field]='x'.repeat(32760);});await settle();const before=copy(api.state()[kind].find(r=>r.id===id));calls=db.calls.length;assert.throws(()=>api.hub.submit(form),/history is full/);assert.deepEqual(copy(api.state()[kind].find(r=>r.id===id)),before);assert.equal(form.elements.namedItem(input).value,'Keep this draft');assert.equal(db.calls.length,calls);api.closeModal();assert.throws(()=>api.hub.submit(form),/Reopen/);
 await hubAction(api,action,{id});const replaced=document.getElementById(formId);replaced.elements.namedItem(input).value='Old draft';await hubAction(api,action,{id});assert.throws(()=>api.hub.submit(replaced),/Reopen/);form=document.getElementById(formId);form.elements.namedItem(input).value='Removed record';api.mutate(d=>{d[kind]=d[kind].filter(r=>r.id!==id);});await settle();calls=db.calls.length;assert.throws(()=>api.hub.submit(form),/no longer exists/);assert.equal(db.calls.length,calls);api.closeModal();
 const next=kind==='specs'?(await addProjectDeliverable(ctx)).itemId:addReportTicket(api,document,'NEXT-2050');await settle();await hubAction(api,action,{id:next});form=document.getElementById(formId);form.elements.namedItem(input).value='Old account';calls=db.calls.length;api.cloud.user={id:'22222222-2222-4222-8222-222222222222'};api.showTab('home');assert.equal(document.getElementById('modal').open,false);assert.throws(()=>api.hub.submit(form),/signing in/);assert.equal(db.calls.length,calls);assert.equal(api.state()[kind].find(r=>r.id===next)[field],'');
});

test('ticket Details Status update keeps failed drafts and prevents cancelled, duplicate and wrong-account submissions',async t=>{
 const {api,document,window,db}=await app(t),id=addReportTicket(api,document);await settle();useDay(window,'2026-10-22');await api.action({dataset:{action:'detail',id}});let form=document.getElementById('historyForm');form.elements.namedItem('newHistory').value='Keep this update';let calls=db.calls.length;api.cloud.conflict=true;form.dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));await settle();assert.equal(document.getElementById('historyForm'),form);assert.equal(form.elements.namedItem('newHistory').value,'Keep this update');assert.equal(db.calls.length,calls);api.cloud.conflict=false;form.dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));await settle();assert.equal(api.state().tickets[0].history,'Keep this update [22-10-2026 12:00:00]');assert.equal(db.calls.length,calls+1);form.dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));await settle();assert.equal(db.calls.length,calls+1);assert.equal(document.getElementById('historyForm').elements.namedItem('newHistory').value,'');
 form=document.getElementById('historyForm');form.elements.namedItem('newHistory').value='Cancelled';api.closeModal();calls=db.calls.length;form.dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));await settle();assert.equal(db.calls.length,calls);await api.action({dataset:{action:'detail',id}});form=document.getElementById('historyForm');form.elements.namedItem('newHistory').value='Old account';api.cloud.user={id:'22222222-2222-4222-8222-222222222222'};api.showTab('home');assert.equal(document.getElementById('modal').open,false);form.dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));await settle();assert.equal(db.calls.length,calls);assert.equal(api.state().tickets[0].history,'Keep this update [22-10-2026 12:00:00]');
});

test('Batch A context survives base editors, cloud reopen and JSON backup restore',async t=>{
 const {api,document,window,db}=await app(t),ui=api.hub.batchA,E=window.WorkHubBatchEngine;
 ui.settings();let form=document.getElementById('batchLabel');form.elements.namedItem('name').value='Client discussion';ui.submit(form);
 const label=api.state().workhub.batchA.labels[0].id;
 api.editRecord('tasks');form=document.getElementById('editForm');form.elements.namedItem('task').value='Confirm design';form.elements.namedItem('batchEnvironment').value='qas';form.elements.namedItem('batchSystem').value='S4Q';form.elements.namedItem('batchClient').value='200';form.elements.namedItem('batchLabel').checked=true;api.saveEdit(form);await settle();
 const id=api.state().tasks[0].id;assert.deepEqual(copy(E.meta(api.state(),'tasks',id).labelIds),[label]);assert.equal(E.meta(api.state(),'tasks',id).client,'200');
 api.editRecord('tasks',id);form=document.getElementById('editForm');form.elements.namedItem('task').value='Confirm revised design';assert.equal(form.elements.namedItem('batchSystem').value,'S4Q');form.elements.boardStatus.value='done';form.elements.namedItem('batchOutcome').value='workaround';form.elements.namedItem('batchOutcomeNote').value='Approved interim approach';api.saveEdit(form);await settle();
 assert.equal(E.meta(api.state(),'tasks',id).outcome,'workaround');assert.equal(E.meta(api.state(),'tasks',id).environmentId,'qas');
 const restored=api.parseBackup(api.payload(api.state()));assert.equal(restored.workhub.batchA.records.find(x=>x.recordId===id).outcomeNote,'Approved interim approach');
 const reopened=await app(t,{remote:copy(db.row),login:false});await reopened.api.loadCloud(sessionUser);await settle();assert.equal(reopened.api.state().workhub.batchA.records.find(x=>x.recordId===id).environmentId,'qas');
});

test('Batch A linked Project Items use saved Task work context and sync changes from either editor', async t=>{
 const {api,document,window,db}=await app(t),E=window.WorkHubBatchEngine;
 const item=standupFixture(api,document),taskId=addMainTask(api,document,'Verify purchasing design');
 const label={id:'uat-review',name:'UAT review'};
 const original={environmentId:'qas',systemId:'S4Q',client:'210',labelIds:[label.id]};
 api.mutate(d=>{
  Object.assign(d.tasks.find(task=>task.id===taskId),{taskType:'Project',linkId:item.projectId,projectItemId:item.id});
  d.workhub.batchA.labels.push(label);
  E.patch(d,'tasks',taskId,{...original,outcome:'workaround',outcomeNote:'Task closure details'});
 });
 await settle();
 assert.equal(E.meta(api.state(),'specs',item.id).environmentId,'');
 api.showProjectItems();
 assert.match(document.querySelector('.item-card .batch-environment').textContent,/QAS S4Q \/ 210/);
 assert.equal(document.querySelector('.item-card .batch-label').textContent,label.name);
 const filter=document.querySelector('[name="batchFilterLabel"]');
 filter.value=label.id;
 filter.dispatchEvent(new window.Event('change',{bubbles:true}));
 assert.ok(document.querySelector('.item-card'));

 api.editRecord('specs',item.id);
 let form=document.getElementById('editForm');
 assert.equal(form.elements.batchEnvironment.value,'qas');
 assert.equal(form.elements.batchSystem.value,'S4Q');
 assert.equal(form.elements.batchClient.value,'210');
 assert.equal(form.elements.batchLabel.checked,true);
 fill(form,{batchClient:'310',batchLabel:false});
 api.saveEdit(form);
 await settle();
 assert.equal(E.meta(api.state(),'tasks',taskId).outcomeNote,'Task closure details');

 api.editRecord('tasks',taskId);
 form=document.getElementById('editForm');
 assert.equal(form.elements.batchEnvironment.value,'qas');
 assert.equal(form.elements.batchClient.value,'310');
 assert.equal(form.elements.batchLabel.checked,false);
 fill(form,{batchEnvironment:'',batchSystem:'',batchClient:'',batchLabel:true});
 api.saveEdit(form);
 await settle();
 const reopened=await app(t,{remote:copy(db.row),login:false});
 await reopened.api.loadCloud(sessionUser);
 reopened.api.editRecord('specs',item.id);
 form=reopened.document.getElementById('editForm');
 assert.equal(form.elements.batchEnvironment.value,'');
 assert.equal(form.elements.batchSystem.value,'');
 assert.equal(form.elements.batchClient.value,'');
 assert.equal(form.elements.batchLabel.checked,true);
});

test('Batch A creating a Task from a Project Item prefills and preserves the existing work context',async t=>{
 const {api,document}=await app(t);
 const item=standupFixture(api,document);
 api.editRecord('specs',item.id);
 let form=document.getElementById('editForm');
 fill(form,{batchEnvironment:'dev',batchSystem:'S4D',batchClient:'100'});
 api.saveEdit(form);
 api.showProjectItems();
 await api.action(document.querySelector('[data-action="project-source-task"]'));
 form=document.getElementById('editForm');
 assert.equal(form.elements.batchEnvironment.value,'dev');
 assert.equal(form.elements.batchSystem.value,'S4D');
 assert.equal(form.elements.batchClient.value,'100');
 form.elements.task.value='Independent task';
 api.saveEdit(form);
 await settle();
 api.editRecord('tasks',api.state().tasks[0].id);
 assert.equal(document.getElementById('editForm').elements.batchSystem.value,'S4D');
 api.closeModal();
 api.editRecord('specs',item.id);
 assert.equal(document.getElementById('editForm').elements.batchSystem.value,'S4D');
});

test('Batch A shared-label filters affect list, board and knowledge while preserving normal filters',async t=>{
 const {api,document,window}=await app(t),ui=api.hub.batchA,E=window.WorkHubBatchEngine;
 const a=addMainTask(api,document,'Labelled work'),b=addMainTask(api,document,'Other work');
 api.mutate(d=>{d.workhub.batchA.labels.push({id:'label',name:'Urgent clarification'});E.patch(d,'tasks',a,{labelIds:['label'],environmentId:'dev'});});
 api.showTab('tasks');let filter=document.querySelector('[name="batchFilterLabel"]');filter.value='label';filter.dispatchEvent(new window.Event('change',{bubbles:true}));
 assert.equal(document.querySelectorAll('.task-main-card').length,1);assert.match(document.querySelector('.task-main-card').textContent,/Labelled work/);
 api.hub.setBoard(true);api.showTab('tasks');assert.equal(document.querySelectorAll('[data-task-card]').length,1);assert.equal(document.querySelector('[data-task-card]').dataset.taskCard,a);
 api.hub.setBoard(false);await api.hub.handle({dataset:{hub:'note-edit'}});let form=document.getElementById('hubNote');form.elements.namedItem('title').value='One definition';form.elements.namedItem('body').value='A reusable note';form.elements.namedItem('batchLabel').checked=true;api.hub.submit(form);
 assert.deepEqual(copy(E.meta(api.state(),'notes',api.state().workhub.notes[0].id).labelIds),['label']);
 api.showTab('knowledge');filter=document.querySelector('[name="batchFilterLabel"]');filter.value='label';filter.dispatchEvent(new window.Event('change',{bubbles:true}));assert.match(document.getElementById('view').textContent,/One definition/);
 assert.equal(api.state().tasks.find(x=>x.id===b).task,'Other work');api.validate(api.state());
});

test('Batch A dependencies update from completion and a rejected cycle leaves saved state untouched',async t=>{
 const {api,document,window}=await app(t),ui=api.hub.batchA,E=window.WorkHubBatchEngine,a=addMainTask(api,document,'Build'),b=addMainTask(api,document,'Approve');
 ui.dependencies(a);let form=document.getElementById('batchDependency');form.elements.namedItem('targetId').value=b;ui.submit(form);assert.equal(E.blockers(api.state(),a).length,1);
 ui.dependencies(b);form=document.getElementById('batchDependency');form.elements.namedItem('targetId').value=a;assert.throws(()=>ui.submit(form),/loop/);assert.equal(E.meta(api.state(),'tasks',b).dependencies.length,0);
 api.hub.moveTask(b,'done');assert.equal(E.blockers(api.state(),a).length,0);
 ui.dependencies(a);form=document.getElementById('batchDependency');form.elements.namedItem('type').value='document';form.elements.namedItem('title').value='Signed design';ui.submit(form);assert.equal(E.blockers(api.state(),a).length,1);
 const dep=E.meta(api.state(),'tasks',a).dependencies.find(x=>x.type==='document');await ui.handle({dataset:{batch:'dependency-toggle',id:a,dependency:dep.id}});assert.equal(E.blockers(api.state(),a).length,0);
});

test('Batch A splitting copies task context and links and retains the original task and subtasks',async t=>{
 const {api,document,window}=await app(t),ui=api.hub.batchA,E=window.WorkHubBatchEngine,id=addMainTask(api,document,'Large deliverable');
 addTaskSub(api,document,id,'Existing step','Child notes','Child feedback');
 api.editRecord('tasks',id);let form=document.getElementById('editForm');form.elements.namedItem('remarks').value='Original notes';form.elements.namedItem('feedback').value='Owner feedback';form.elements.namedItem('customLink').value='https://example.com/design';form.elements.namedItem('batchEnvironment').value='dev';api.saveEdit(form);
 const original=copy(api.state().tasks[0]);await ui.handle({dataset:{batch:'split',id}});form=document.getElementById('batchSplit');form.elements.namedItem('titles').value='Prepare the change\nTest the change';ui.submit(form);
 assert.equal(api.state().tasks.length,3);assert.deepEqual(copy(api.state().tasks[0]),original);
 for(const task of api.state().tasks.slice(1)){assert.equal(task.remarks,'Original notes');assert.equal(task.feedback,'Owner feedback');assert.equal(task.customLink,'https://example.com/design');assert.equal(task.subTasks.length,0);assert.equal(E.meta(api.state(),'tasks',task.id).environmentId,'dev');}
});

test('Batch A glossary searches escaped text, rejects duplicates, and supports undo',async t=>{
 const {api,document,window}=await app(t),ui=api.hub.batchA;
 ui.glossaryForm();let form=document.getElementById('batchGlossary');form.elements.namedItem('term').value='BP <img src=x>';form.elements.namedItem('meaning').value='Business partner';form.elements.namedItem('aliases').value='Supplier';ui.submit(form);
 assert.equal(document.querySelector('.batch-term img'),null);const search=document.getElementById('batchGlossarySearch');search.value='supplier';search.dispatchEvent(new window.Event('input',{bubbles:true}));assert.equal(document.querySelectorAll('.batch-term').length,1);
 ui.glossaryForm();form=document.getElementById('batchGlossary');form.elements.namedItem('term').value='bp <img src=x>';form.elements.namedItem('meaning').value='A duplicate';assert.throws(()=>ui.submit(form),/unique glossary/);assert.equal(api.state().workhub.batchA.glossary.length,1);
 const id=api.state().workhub.batchA.glossary[0].id;await ui.handle({dataset:{batch:'glossary-remove',id}});assert.equal(api.state().workhub.batchA.glossary.length,0);await ui.handle({dataset:{batch:'undo-glossary'}});assert.equal(api.state().workhub.batchA.glossary[0].id,id);
});

test('Batch A stale review and reading mode are explicit and navigation creates no cloud writes',async t=>{
 const {api,document,window,db}=await app(t),ui=api.hub.batchA,E=window.WorkHubBatchEngine,id=addMainTask(api,document,'Review this older task');
 api.mutate(d=>{const m=E.touch(d,'tasks',id);m.updatedAt='2020-01-01T00:00:00Z';m.createdAt=m.updatedAt;});await settle();
 assert.equal(E.stale(api.state(),new Date().toISOString().slice(0,10)).items.length,1);
 const before=db.calls.length;api.showTab('home');ui.staleView();assert.match(document.getElementById('modalBody').textContent,/Review this older task/);ui.recordView('tasks',id,true);assert.equal(document.getElementById('modal').classList.contains('batch-reading'),true);api.closeModal();api.showTab('tasks');await settle();assert.equal(db.calls.length,before);
 await ui.handle({dataset:{batch:'reviewed',kind:'tasks',id}});assert.equal(E.stale(api.state(),new Date().toISOString().slice(0,10)).items.length,0);
});

test('Batch A stopwatch pause and wrap-up persist a useful resume thread with the saved session',async t=>{
 const {api,document,window,db}=await app(t),ui=api.hub.batchA,E=window.WorkHubBatchEngine,id=addMainTask(api,document,'Investigate mapping');
 api.hub.startTimer({kind:'task',linkId:id});const timer=api.hub.timer();timer.started=new Date(Date.now()-120000).toISOString();timer.runningSince=timer.started;
 await api.hub.handle({dataset:{hub:'timer-pause'}});let form=document.getElementById('batchTimerPause');form.elements.namedItem('reason').value='approval';form.elements.namedItem('notes').value='Owner needs to confirm';form.elements.namedItem('nextStep').value='Check the signed design';ui.submit(form);
 assert.equal(api.hub.timer().runningSince,null);assert.equal(E.meta(api.state(),'tasks',id).pause.active,true);api.showTab('home');assert.match(document.querySelector('.batch-resume').textContent,/Check the signed design/);
 await settle();const storage=Object.fromEntries(Array.from({length:window.localStorage.length},(_,i)=>{const key=window.localStorage.key(i);return[key,window.localStorage.getItem(key)];})),reopened=await app(t,{remote:copy(db.row),storage,login:false});await reopened.api.loadCloud(sessionUser);await settle();assert.equal(reopened.api.hub.timer().pauseReason,'approval');assert.equal(reopened.api.hub.timer().nextStep,'Check the signed design');
 await api.hub.handle({dataset:{hub:'timer-stop'}});form=document.getElementById('batchTimerWrap');form.elements.namedItem('completedWork').value='Compared both mappings';form.elements.namedItem('nextStep').value='Apply the approved change';ui.submit(form);await settle();
 assert.equal(api.hub.timer(),null);assert.equal(api.state().workhub.sessions.length,1);const session=api.state().workhub.sessions[0];assert.equal(session.completedWork,'Compared both mappings');assert.equal(session.pauseReason,'approval');assert.equal(session.nextStep,'Apply the approved change');assert.equal(E.meta(api.state(),'tasks',id).lastSessionId,session.id);assert.equal(E.meta(api.state(),'tasks',id).pause.active,false);
 api.showTab('home');assert.match(document.querySelector('.batch-resume').textContent,/Compared both mappings/);assert.match(document.querySelector('.batch-resume').textContent,/Last pause: Waiting for approval/);api.hub.setTool('sessions');api.showTab('studio');assert.match(document.querySelector('.batch-session-summary').textContent,/Apply the approved change/);
 api.hub.startTimer({kind:'task',linkId:id});assert.equal(E.meta(api.state(),'tasks',id).nextStep,'');assert.equal(api.hub.timer().previousNextStep,'Apply the approved change');
});

test('Batch A location overview derives exact periods and environment maintenance keeps assigned IDs',async t=>{
 const {api,document,window,db}=await app(t),ui=api.hub.batchA,E=window.WorkHubBatchEngine,id=addMainTask(api,document,'System check');
 api.mutate(d=>E.patch(d,'tasks',id,{environmentId:'qas',systemId:'S4Q',client:'200'}));ui.settings();let form=document.querySelector('[data-batch-environment="qas"]');form.elements.namedItem('name').value='QUALITY';ui.submit(form);assert.equal(E.meta(api.state(),'tasks',id).environmentId,'qas');
 addBooking(api,document,'09:15','10:45',{date:'2026-10-16'});await settle();const writes=db.calls.length;ui.locationView('2026-10-01','2026-10-31');assert.match(document.querySelector('.batch-location-totals').textContent,/1h 30m/);assert.match(document.querySelector('.batch-location-list').textContent,/Location not set/);await settle();assert.equal(db.calls.length,writes);
 api.editProject(api.state().activeProjectId);form=document.getElementById('projectForm');form.elements.namedItem('batchEnvironment').value='prd';api.saveProject(form);assert.equal(E.meta(api.state(),'projects',api.state().activeProjectId).environmentId,'prd');
 api.editRecord('specs');form=document.getElementById('editForm');form.elements.namedItem('description').value='A linked item';form.elements.namedItem('batchEnvironment').value='dev';api.saveEdit(form);assert.equal(E.meta(api.state(),'specs',api.state().specs[0].id).environmentId,'dev');
});

test('Batch A account changes clear filters and glossary undo context',async t=>{
 const {api,document,window}=await app(t),ui=api.hub.batchA;addMainTask(api,document,'Private work');api.showTab('tasks');
 const filter=document.querySelector('[name="batchFilterEnvironment"]');filter.value='dev';filter.dispatchEvent(new window.Event('change',{bubbles:true}));assert.equal(ui.filters().tasks.environment,'dev');
 api.cloud.user=null;api.cloud.ready=false;api.showTab('home');assert.deepEqual(copy(ui.filters()),{});assert.equal(document.getElementById('batchUndo'),null);assert.throws(()=>ui.settings(),/Sign in/);
});

test('project sub-item remarks persist through editing, cloud saving and backup restore',async t=>{
 const {api,document,db}=await app(t);api.editRecord('specs');let form=document.getElementById('editForm');form.elements.namedItem('description').value='Project deliverable';api.saveEdit(form);await settle();
 const parent=api.state().specs[0].id;api.editSubItem(parent);form=document.getElementById('subItemForm');
 form.elements.namedItem('title').value='Confirm requirements';form.elements.namedItem('remarks').value='Discuss with owner\nKeep the signed copy';api.saveSubItem(form);await settle();
 const child=api.state().specs[0].subItems[0];assert.equal(child.remarks,'Discuss with owner\nKeep the signed copy');
 assert.match(document.getElementById('modalBody').textContent,/Keep the signed copy/);
 api.editSubItem(parent,child.id);assert.equal(document.getElementById('subItemForm').elements.namedItem('remarks').value,child.remarks);
 assert.equal(api.parseBackup(JSON.stringify(db.row.document)).specs[0].subItems[0].remarks,child.remarks);
 api.showProjectItems();assert.equal(document.querySelector('#view .workspace-v10'),null);
});

test('each sub-task has its own status, remarks and feedback and keeps the main title',async t=>{
 const {api,document,window}=await app(t),parent=addMainTask(api,document,'Roll out the MM process');await settle();
 const first=addTaskSub(api,document,parent,'Review blueprint','First notes','First feedback','In Progress');await settle();
 addTaskSub(api,document,parent,'Run UAT','Second notes','Second feedback','Blocked');await settle();
 const other=addMainTask(api,document,'Another main task');await settle();
 assert.equal(api.state().tasks.find(task=>task.id===other).subTasks.length,0);
 api.editTaskSub(parent,first);assert.match(document.getElementById('modalBody').textContent,/Roll out the MM process/);
 let form=document.getElementById('taskSubForm');form.elements.namedItem('feedback').value='First feedback changed';form.elements.namedItem('status').value='Completed';api.saveTaskSub(form);await settle();
 api.editRecord('tasks',parent);form=document.getElementById('editForm');form.elements.namedItem('task').value='MM rollout main title';api.saveEdit(form);await settle();
 const children=api.state().tasks.find(task=>task.id===parent).subTasks;assert.equal(children[0].status,'Completed');assert.equal(children[1].status,'Blocked');assert.equal(children[1].feedback,'Second feedback');
 api.showTab('tasks');assert.match(document.getElementById('view').textContent,/MM rollout main title/);
 const search=document.getElementById('tasksSearch');search.value='Second feedback';search.dispatchEvent(new window.Event('input',{bubbles:true}));assert.equal(document.querySelectorAll('.task-main-card').length,1);
});

test('minute bookings have exact durations, open read-only, and edit only after Edit',async t=>{
 const {api,document}=await app(t);addBooking(api,document,'09:15','10:45');await settle();
 assert.deepEqual(copy(api.state().schedule).map(row=>[row.time,row.endTime]),[['09:15','10:00'],['10:00','10:45']]);
 assert.equal(api.scheduleEntries('2026-10-16')[0].hours,1.5);
 api.viewBooking('2026-10-16','10:00');assert.equal(document.getElementById('scheduleForm'),null);assert.equal(document.querySelectorAll('#modalBody textarea').length,0);assert.match(document.getElementById('modalBody').textContent,/09:15–10:45/);
 await api.action(document.querySelector('[data-action="edit-booking"]'));const form=document.getElementById('scheduleForm');assert.ok(form);assert.equal(form.elements.namedItem('time').value,'09:15');assert.equal(form.elements.namedItem('endTime').value,'10:45');
 form.elements.namedItem('endTime').value='11:05';api.saveRange(form);await settle();assert.equal(api.scheduleEntries('2026-10-16')[0].endTime,'11:05');assert.equal(api.state().schedule.length,3);
});

test('overlap checks use minutes and allow back-to-back bookings',async t=>{
 const {api,document}=await app(t);addBooking(api,document,'09:15','09:45');await settle();addBooking(api,document,'09:45','10:15');await settle();
 assert.equal(api.scheduleEntries('2026-10-16').length,2);const before=copy(api.state().schedule);
 assert.throws(()=>addBooking(api,document,'09:35','09:40'),/overlaps/);assert.deepEqual(copy(api.state().schedule),before);
});

test('midnight, arbitrary minutes and quick durations work without rounding',async t=>{
 const {api,document}=await app(t);addBooking(api,document,'00:05','00:22');await settle();addBooking(api,document,'23:45','24:00');await settle();
 assert.equal(api.scheduleEntries('2026-10-16')[0].hours,17/60);assert.equal(api.scheduleEntries('2026-10-16')[1].hours,0.25);
 api.openRangeEditor('2026-10-17','23:45','',true);api.workhubAction(document.querySelector('[data-action="booking-duration"][data-minutes="60"]'));
 assert.equal(document.getElementById('scheduleForm').elements.namedItem('endTime').value,'24:00');assert.equal(document.getElementById('bookingMidnight').checked,true);
 assert.throws(()=>api.rangeSegments('10:15','10:15'),/after/);assert.throws(()=>api.rangeSegments('09:80','10:00'),/valid time/);
 api.setMonth('2026-10');assert.equal(api.scheduleMonthMetrics().hours,0.53);
});

test('project plans and schedule preserve precise multi-day ranges and weekend TOIL',async t=>{
 const {api,document}=await app(t);api.editPlan();const form=document.getElementById('planForm');
 for(const [name,value]of Object.entries({title:'Project workshop',date:'2026-10-16',endDate:'2026-10-17',time:'09:20',endTime:'10:05'}))form.elements.namedItem(name).value=value;
 api.savePlan(form);await settle();assert.equal(api.state().schedule.length,4);assert.equal(api.state().projectPlans[0].endTime,'10:05');
 assert.equal(api.scheduleEntries('2026-10-17')[0].hours,0.75);api.setMonth('2026-10');assert.equal(api.scheduleMonthMetrics().toil,0.75);
 const restored=api.parseBackup(api.payload(api.state()));assert.deepEqual(copy(restored.schedule),copy(api.state().schedule));
});

test('legacy hourly bookings and main tasks upgrade without losing data',async t=>{
 const {api,document}=await app(t);addMainTask(api,document);await settle();const data=copy(api.state());delete data.tasks[0].subTasks;
 data.schedule=['09:00','10:00'].map(time=>({date:'2026-10-16',time,text:'Legacy booking',kind:'custom',linkId:'',activity:'',location:'',bookingId:'legacy',planId:''}));
 const restored=api.parseBackup(JSON.stringify({app:'mm-ticket-tracker',version:7,data}));assert.equal(restored.tasks[0].subTasks.length,0);assert.deepEqual(copy(restored.schedule).map(row=>row.endTime),['10:00','11:00']);assert.equal(restored.schedule[0].text,'Legacy booking');
});

test('reports include each sub-task under its main title and exact minute times',async t=>{
 const {api,document,window}=await app(t),parent=addMainTask(api,document,'Report parent');await settle();addTaskSub(api,document,parent,'Report child','Own remarks','Own feedback');await settle();addBooking(api,document,'09:15','09:45');await settle();
 const models=api.reportModel(api.state(),'2026-10-16'),tasks=models.find(model=>model.name==='Tasks'),schedule=models.find(model=>model.name==='Schedule');
 assert.equal(tasks.rows[1][17],'Report parent');assert.equal(tasks.rows[1][21],'Own remarks');assert.equal(tasks.rows[1][22],'Own feedback');assert.equal(schedule.rows[0][1],555/1440);assert.equal(schedule.rows[0][12],'09:45');assert.equal(schedule.rows[0][13],30);assert.equal(api.reportDashboard(api.state(),'2026-10-16').C30.value,0.5);
 for(const model of models)for(const row of model.rows)assert.equal(row.length,model.headers.length,model.name);
 const blob=api.exportReport(api.state(),'2026-10-16');assert.ok(blob.size>1000);const entries=await unzipReport(blob);assert.ok(entries['xl/workbook.xml']);
});

test('schedule milestones open in display mode and precise bookings remain visible in the weekly grid',async t=>{
 const {api,document}=await app(t);api.mutate(data=>data.projects[0].goLiveDate='2026-10-16');await settle();addBooking(api,document,'09:15','09:45');await settle();
 api.setMonth('2026-10');api.showTab('schedule');assert.match(document.getElementById('view').textContent,/30m/);
 await api.action(document.querySelector('[data-action="edit-project"]'));assert.equal(document.getElementById('projectForm'),null);assert.match(document.getElementById('modalTitle').textContent,/Go-Live milestone/);
 await api.action(document.querySelector('[data-action="edit-schedule-milestone"]'));assert.ok(document.getElementById('projectForm'));document.getElementById('modal').close();
 await api.action(document.querySelector('[data-action="schedule-day"][data-date="2026-10-16"]'));await api.action(document.querySelector('[data-action="schedule-layout"][data-layout="grid"]'));assert.ok(document.querySelector('.precision-grid'));assert.equal(document.querySelectorAll('.precision-grid tbody tr').length,24);
 assert.match(document.querySelector('.precision-grid').textContent,/09:15–09:45/);
 await api.action(document.querySelector('.precision-grid [data-action="open-booking"]'));assert.equal(document.getElementById('scheduleForm'),null);assert.ok(document.querySelector('[data-action="edit-booking"]'));
});

test('Tickets use cards only with working details, editing and empty search results',async t=>{
 const {api,document}=await app(t);api.editRecord('tickets');const form=document.getElementById('editForm');form.elements.namedItem('ticket').value='AMS-100';form.elements.namedItem('description').value='Test ticket layout';api.saveEdit(form);await settle();
 api.showTab('tickets');assert.ok(document.querySelector('.ticket-queue-card'));assert.match(document.querySelector('.ticket-queue-card').textContent,/AMS-100/);
 assert.equal(document.querySelector('#view table'),null);assert.equal(document.querySelector('[data-action="ticket-layout"]'),null);
 await api.action(document.querySelector('.ticket-queue-card [data-action="detail"]'));assert.ok(document.querySelector('[data-ticket-detail]'));assert.ok(document.querySelector('.ticket-history-section'));
 await api.action(document.querySelector('[data-ticket-detail] [data-action="edit"]'));const edit=document.getElementById('editForm');edit.elements.namedItem('description').value='Updated card description';api.saveEdit(edit);await settle();assert.match(document.querySelector('.ticket-queue-card').textContent,/Updated card description/);
 const search=document.getElementById('ticketSearch');search.value='No matching ticket';search.dispatchEvent(new document.defaultView.Event('input',{bubbles:true}));assert.equal(document.querySelectorAll('.ticket-queue-card').length,0);assert.ok(document.querySelector('.workspace-empty'));assert.equal(document.querySelector('#view table'),null);
 api.showTab('home');api.showTab('tickets');assert.equal(document.querySelector('[data-action="ticket-layout"]'),null);assert.equal(document.querySelector('#view table'),null);
});

test('older documents gain area defaults and the current format survives backup/restore',async t=>{
 const {api}=await app(t);const data=copy(api.state());delete data.projects[0].mmAreas;
 for(const version of [1,2,3,4,5,6,7,8]){
  const restored=api.parseBackup(JSON.stringify({app:'mm-ticket-tracker',version,data}));
  assert.deepEqual(copy(restored.projects[0].mmAreas).map(area=>area.name),['Organization Structure','Master Data','Inventory Management','Procurement']);
 }
 assert.equal(JSON.parse(api.payload(api.state())).version,9);
});

test('areas can be added, renamed, reordered, hidden and restored with their mappings',async t=>{
 const {api,document,db}=await app(t);addCompany(api,document);await settle();addProcess(api,document);await settle();
 api.openMMAreaManager();
 const procurement=areaRow(document,'Procurement');procurement.querySelector('[data-area-name]').value='Purchasing';procurement.querySelector('[data-area-visible]').checked=false;
 api.editMMAreaDraft(procurement.querySelector('[data-action="mm-area-up"]'));
 api.editMMAreaDraft(document.querySelector('[data-action="mm-area-add"]'));
 document.querySelector('#mmAreaRows').lastElementChild.querySelector('[data-area-name]').value='Invoice Verification';
 api.saveMMAreas(document.getElementById('mmAreasForm'));await settle();
 const areas=copy(api.state().projects[0].mmAreas);
 assert.deepEqual(areas.map(area=>area.name),['Organization Structure','Master Data','Purchasing','Inventory Management','Invoice Verification']);
 assert.equal(areas[2].visible,false);assert.equal(api.state().projectProcessMappings[0].area,'Purchasing');
 api.showCompanies();
 assert.equal(document.querySelector('[data-action="governance-area"][data-area="Purchasing"]'),null);
 assert.equal(api.canonicalArea('Procurement'),'Purchasing');assert.equal(api.canonicalArea('invoice verification'),'Invoice Verification');
 const uploaded=db.calls.at(-1).args.p_document;assert.equal(uploaded.data.projectProcessMappings[0].area,'Purchasing');
 assert.deepEqual(copy(api.parseBackup(JSON.stringify(uploaded)).projects[0].mmAreas),areas);
 api.openMMAreaManager();areaRow(document,'Purchasing').querySelector('[data-area-visible]').checked=true;
 api.saveMMAreas(document.getElementById('mmAreasForm'));await settle();api.showCompanies();
 assert.equal(document.querySelector('[data-action="governance-area"][data-area="Purchasing"] strong').textContent,'1');
 api.editProcess();const processForm=document.getElementById('processForm');
 assert.ok([...processForm.elements.namedItem('area').options].some(option=>option.value==='Invoice Verification'));
});

test('invalid area changes preserve the last valid records and all-hidden views can be recovered',async t=>{
 const {api,document}=await app(t);addCompany(api,document);await settle();addProcess(api,document);await settle();
 api.openMMAreaManager();areaRow(document,'Procurement').remove();
 assert.throws(()=>api.saveMMAreas(document.getElementById('mmAreasForm')),/mapped records/);
 assert.equal(api.state().projectProcessMappings.length,1);
 api.openMMAreaManager();areaRow(document,'Master Data').querySelector('[data-area-name]').value=' procurement ';
 assert.throws(()=>api.saveMMAreas(document.getElementById('mmAreasForm')),/unique/);
 api.openMMAreaManager();for(const input of document.querySelectorAll('[data-area-visible]'))input.checked=false;
 api.saveMMAreas(document.getElementById('mmAreasForm'));await settle();api.showCompanies();
 assert.match(document.getElementById('view').textContent,/All SAP MM areas are hidden/);
 assert.equal(api.state().projectProcessMappings.length,1);
 assert.throws(()=>api.editProcess(),/Show at least one/);
});

test('each project has independent areas and custom areas work in Excel import normalization',async t=>{
 const {api,document}=await app(t);api.openMMAreaManager();
 api.editMMAreaDraft(document.querySelector('[data-action="mm-area-add"]'));
 document.querySelector('#mmAreaRows').lastElementChild.querySelector('[data-area-name]').value='Invoice Verification';
 api.saveMMAreas(document.getElementById('mmAreasForm'));await settle();
 const result=api.summarizeGovernanceRows([{name:'Mappings',rows:[['Company','Area','Item / BPML Process','Department'],['Farms','Invoice Verification','Three-way match','Finance / Accounts Payable']]}],'mapping.xlsx');
 assert.equal(result.rows[0].area,'Invoice Verification');
 api.editProject();const form=document.getElementById('projectForm');form.elements.namedItem('name').value='Another project';api.saveProject(form);await settle();
 assert.equal(api.projectMMAreas().length,4);assert.equal(api.state().projects[0].mmAreas.length,5);
});

test('a rejected cloud save remains queued and shows an explicit warning',async t=>{
 const {api,document,db}=await app(t,{rpcError:{code:'23514',message:'constraint violation'}});
 api.mutate(data=>data.projects[0].name='Unsaved project');await settle();
 assert.equal(api.cloud.error,true);assert.ok(api.cloud.inFlight);assert.equal(document.getElementById('storageNotice').hidden,false);
 assert.match(document.getElementById('storageNotice').textContent,/Supabase rejected/);
 db.error=null;await api.flushCloud();
 assert.equal(api.cloud.inFlight,null);assert.equal(api.cloud.revision,1);assert.equal(api.cloud.error,false);
 assert.equal(document.getElementById('saveStatus').dataset.syncState,'saved');assert.equal(document.getElementById('saveStatus').getAttribute('aria-label'),'All changes saved');
 assert.equal(db.calls[0].args.p_mutation_id,db.calls[1].args.p_mutation_id);
});

test('a slow cloud refresh cannot replace edits made while it was loading',async t=>{
 const {api,db}=await app(t);let resolveRead;
 db.read=()=>new Promise(resolve=>resolveRead=resolve);
 const refresh=api.refreshCloud();
 api.mutate(data=>data.projects[0].name='New local edit');await settle();
 resolveRead({data:null,error:null});await refresh;
 assert.equal(api.state().projects[0].name,'New local edit');assert.equal(api.cloud.revision,1);
 assert.equal(db.row.document.data.projects[0].name,'New local edit');
});

test('a failed upload survives reopening the app and saves when the connection returns',async t=>{
 const first=await app(t,{rpcError:{message:'Failed to fetch'}});
 first.api.mutate(data=>data.projects[0].name='Offline recovery');await settle();
 assert.ok(first.api.cloud.inFlight);
 const storage=Object.fromEntries(Object.keys(first.window.localStorage).map(key=>[key,first.window.localStorage.getItem(key)]));
 const restored=await app(t,{storage,login:false});
 await restored.api.loadCloud({user:{id:first.api.cloud.user.id,email:first.api.cloud.user.email}});await settle();
 assert.equal(restored.api.state().projects[0].name,'Offline recovery');
 assert.equal(restored.db.row.document.data.projects[0].name,'Offline recovery');
 assert.equal(restored.api.cloud.inFlight,null);assert.equal(restored.api.cloud.status,'Saved to Supabase');
});

test('upgrading a custom mapping preserves its area instead of moving it to Procurement',async t=>{
 const {api,document}=await app(t);addCompany(api,document);await settle();addProcess(api,document);await settle();
 const data=copy(api.state());delete data.projects[0].mmAreas;data.projectProcessMappings[0].area='Custom finance';
 const restored=api.parseBackup(JSON.stringify({app:'mm-ticket-tracker',version:6,data}));
 assert.equal(restored.projectProcessMappings[0].area,'Custom finance');
 assert.ok(restored.projects[0].mmAreas.some(area=>area.name==='Custom finance'));
});

test('earlier browser records import into an empty account once and remain in browser recovery storage',async t=>{
 const first=await app(t),data=copy(first.api.state());data.projects[0].name='Existing browser work';delete data.projects[0].mmAreas;data.lists.milestones[0]='Custom analysis';
 const raw=JSON.stringify({app:'mm-ticket-tracker',version:6,data});
 const {api,window,document,db}=await app(t,{storage:{[first.api.KEY]:raw}});
 assert.equal(document.getElementById('browserMigrationNotice').hidden,false);
 await api.browserMigrationAction('cloud-import-browser');
 assert.match(document.getElementById('modalBody').textContent,/owner@example.com/);
 await api.browserMigrationAction('cloud-apply-browser-import');await settle();
 assert.equal(api.state().projects[0].name,'Existing browser work');assert.equal(db.row.document.version,9);
 assert.equal(api.steps()[0],'Custom analysis');
 assert.equal(window.localStorage.getItem(api.KEY),raw);assert.equal(document.getElementById('browserMigrationNotice').hidden,true);
 await assert.rejects(api.browserMigrationAction('cloud-apply-browser-import'),/Cloud records already exist/);
});

test('browser import detects a cloud document created after the import prompt',async t=>{
 const first=await app(t),data=copy(first.api.state());data.projects[0].name='Browser work';
 const raw=JSON.stringify({app:'mm-ticket-tracker',version:6,data});
 const {api,db}=await app(t,{storage:{[first.api.KEY]:raw}});
 await api.browserMigrationAction('cloud-import-browser');
 db.row={document:JSON.parse(api.payload(api.state())),revision:1};
 await assert.rejects(api.browserMigrationAction('cloud-apply-browser-import'),/Cloud records now exist/);
 assert.equal(db.calls.length,0);assert.equal(api.state().projects[0].name,'SAP Projects');
});

const sessionUser={user:{id:'11111111-1111-4111-8111-111111111111',email:'owner@example.com'}};
async function loggedCloud(t){const ctx=await app(t,{login:false});const data=ctx.api.emptyState();ctx.db.row={document:JSON.parse(ctx.api.payload(data)),revision:1,mutation_id:'initial'};await ctx.api.loadCloud(sessionUser);await settle();return ctx;}
async function hubAction(api,hub,extra={}){await api.hub.handle({dataset:{hub,...extra}});await settle();}
function fill(form,values){for(const[k,v]of Object.entries(values)){const el=form.elements.namedItem(k);if(el.type==='checkbox')el.checked=v;else el.value=v;}}

test('a clean device automatically follows newer cloud records and clears a stale conflict',async t=>{
 const {api,db}=await loggedCloud(t);const remote=copy(db.row);remote.revision=2;remote.document.data.projects[0].name='Latest laptop work';db.row=remote;api.cloud.conflict=true;
 await api.refreshCloud();assert.equal(api.state().projects[0].name,'Latest laptop work');assert.equal(api.cloud.revision,2);assert.equal(api.cloud.conflict,false);assert.equal(db.calls.length,0);
});

test('independent offline and cloud edits merge without discarding either device',async t=>{
 const {api,db}=await loggedCloud(t);db.error={message:'Failed to fetch'};api.mutate(d=>d.projects[0].name='Local project title');await settle();
 db.row.document.data.projects[0].code='Laptop-code';db.row.revision=2;db.row.mutation_id='laptop';db.error=null;await api.retryCloud();await settle();
 assert.equal(api.state().projects[0].name,'Local project title');assert.equal(api.state().projects[0].code,'Laptop-code');assert.equal(db.row.document.data.projects[0].name,'Local project title');assert.equal(api.cloud.conflict,false);assert.equal(api.cloud.pending,null);assert.equal(api.cloud.inFlight,null);
});

test('competing edits of the same field stay protected and recover on reopening',async t=>{
 const {api,db,window}=await loggedCloud(t);db.error={message:'Failed to fetch'};api.mutate(d=>d.projects[0].name='Phone edit');await settle();
 db.row.document.data.projects[0].name='Laptop edit';db.row.revision=2;db.row.mutation_id='laptop';db.error=null;await api.retryCloud();
 assert.equal(api.cloud.conflict,true);assert.equal(api.state().projects[0].name,'Phone edit');assert.equal(db.row.document.data.projects[0].name,'Laptop edit');
 const storage=Object.fromEntries(Object.keys(window.localStorage).map(k=>[k,window.localStorage.getItem(k)]));const reopened=await app(t,{storage,remote:db.row,login:false});await reopened.api.loadCloud(sessionUser);assert.equal(reopened.api.cloud.conflict,true);assert.equal(reopened.api.state().projects[0].name,'Phone edit');assert.equal(reopened.db.calls.length,0);
});

test('a persisted acknowledgement with no different edits clears a false review',async t=>{
 const {api,db,window}=await loggedCloud(t),key=api.cloud.key,cache=JSON.parse(window.localStorage.getItem(key));cache.pending=copy(cache.document);cache.document.savedAt='older';cache.revision=0;delete cache.baseDocument;
 const reopened=await app(t,{storage:{[key]:JSON.stringify(cache)},remote:db.row,login:false});await reopened.api.loadCloud(sessionUser);assert.equal(reopened.api.cloud.conflict,false);assert.equal(reopened.api.cloud.pending,null);assert.equal(reopened.db.calls.length,0);
});

test('cloud refresh protects form drafts and resumes after the editor closes',async t=>{
 const {api,db,document}=await loggedCloud(t);api.editRecord('tasks');document.getElementById('editForm').elements.namedItem('task').value='Unsaved draft';db.row.document.data.projects[0].name='New cloud';db.row.revision=2;
 await api.refreshCloud();assert.equal(document.getElementById('editForm').elements.namedItem('task').value,'Unsaved draft');assert.equal(api.cloud.refreshDeferred,true);
 api.closeModal();await settle();assert.equal(api.state().projects[0].name,'New cloud');assert.equal(api.cloud.refreshDeferred,false);
});

test('visibility and focus fetch new records without requiring settings',async t=>{
 const {api,db,window}=await loggedCloud(t);db.row.document.data.projects[0].code='Visible update';db.row.revision=2;
 window.dispatchEvent(new window.Event('focus'));await settle();assert.equal(api.state().projects[0].code,'Visible update');
 db.row.document.data.projects[0].code='Return update';db.row.revision=3;window.document.dispatchEvent(new window.Event('visibilitychange'));await settle();assert.equal(api.state().projects[0].code,'Return update');
});

test('navigating projects and months does not create conflicting record uploads',async t=>{
 const {api,db}=await loggedCloud(t);api.mutate(d=>d.calendarMonth='2026-11');await settle();assert.equal(db.calls.length,0);assert.equal(api.cloud.pending,null);assert.equal(api.state().calendarMonth,'2026-11');
});

test('the notebook saves linked details, escapes markup and survives backup restore',async t=>{
 const {api,document,db}=await app(t);await hubAction(api,'note-edit');const form=document.getElementById('hubNote');fill(form,{title:'<script>unsafe</script>',tags:'Goods receipt',tcodes:'MIGO',body:'Cause and solution',configuration:'Configuration path',errors:'Error details',testing:'Check quantity',projectId:api.state().activeProjectId});api.hub.submit(form);await settle();const n=api.state().workhub.notes[0];assert.equal(db.row.document.data.workhub.notes[0].body,'Cause and solution');await hubAction(api,'note-view',{id:n.id});const reader=document.querySelector('#readingRoom[open]');assert.equal(reader.querySelector('script'),null);assert.match(reader.textContent,/Configuration path/);assert.equal(api.parseBackup(api.payload(api.state())).workhub.notes[0].tcodes,'MIGO');
});

test('Waiting on preserves dates and notes through resolve, reopen, delete and undo',async t=>{
 const {api,document}=await app(t);await hubAction(api,'waiting-edit');let form=document.getElementById('hubWaiting');fill(form,{title:'Approval',person:'Finance',followUp:'2026-10-20',notes:'Ask for confirmation'});api.hub.submit(form);await settle();const id=api.state().workhub.waiting[0].id;await hubAction(api,'waiting-toggle',{id});assert.equal(api.state().workhub.waiting[0].resolved,true);await hubAction(api,'waiting-toggle',{id});assert.equal(api.state().workhub.waiting[0].resolved,false);await hubAction(api,'waiting-delete',{id});assert.equal(api.state().workhub.waiting.length,0);await hubAction(api,'undo');assert.equal(api.state().workhub.waiting[0].person,'Finance');
});

test('Process Hub maintains T-codes, branches, order and links without invalid connections',async t=>{
 const {api,document}=await app(t);await hubAction(api,'process-example');let process=api.state().workhub.processes[0];assert.equal(process.steps.length,4);const id=process.steps[0].id;await hubAction(api,'step-edit',{process:process.id,id});let form=document.getElementById('hubStep');fill(form,{tcodes:'CUSTOM1, CUSTOM2',notes:'Company-specific usage',title:'Prepare purchase request'});api.hub.submit(form);await settle();process=api.state().workhub.processes[0];assert.equal(process.steps[0].tcodes,'CUSTOM1, CUSTOM2');assert.equal(process.steps[0].next.length,1);await hubAction(api,'step-delete',{id:process.steps[1].id});process=api.state().workhub.processes[0];assert.equal(process.steps.length,3);assert.equal(process.steps[0].next.length,0);api.validate(api.state());
});

test('task board changes status without losing subtasks or notes',async t=>{
 const {api,document}=await app(t),id=addMainTask(api,document,'Main card');addTaskSub(api,document,id,'Child','Remark','Feedback');await settle();api.hub.moveTask(id,'blocked');await settle();assert.equal(api.state().tasks[0].boardStatus,'blocked');assert.equal(api.state().tasks[0].done,false);api.hub.moveTask(id,'done');await settle();assert.equal(api.state().tasks[0].done,true);assert.ok(api.state().tasks[0].doneDate);api.hub.moveTask(id,'doing');await settle();assert.equal(api.state().tasks[0].done,false);assert.equal(api.state().tasks[0].subTasks[0].feedback,'Feedback');api.hub.setBoard(true);api.showTab('tasks');assert.equal(document.querySelectorAll('.hub-column').length,4);assert.match(document.getElementById('view').textContent,/Main card/);
});

test('Task stacks browse by button, keyboard and swipe before advancing after a status move', async t => {
 const {api, document, window, db} = await app(t);
 const first = addMainTask(api, document, 'First in the stack');
 const second = addMainTask(api, document, 'Second in the stack');
 const third = addMainTask(api, document, 'Third in the stack');
 const other = addMainTask(api, document, 'Existing in progress');
 addTaskSub(api, document, second, 'Keep this sub-item', 'Keep these remarks', '');
 api.hub.moveTask(other, 'doing');
 await settle();
 api.hub.setBoard(true);
 api.showTab('tasks');
 const lane = key => document.querySelector(`[data-column="${key}"]`);
 const card = (key = 'todo') => lane(key).querySelector('[data-task-card]');
 const index = (key = 'todo') => lane(key).querySelector('.task-deck-counter').textContent;
 const next = () => lane('todo').querySelector('[data-step="1"]');
 const calls = db.calls.length;
 const board = document.querySelector('.hub-board');
 const banner = document.querySelector('.task-workspace-banner');
 const otherCard = card('doing');
 const nextButton = next();
 assert.equal(lane('todo').querySelectorAll('[data-task-card]').length, 1);
 assert.equal(card().dataset.taskCard, first);
 assert.equal(index(), '1 of 3');
 assert.equal(lane('todo').querySelector('.task-deck-stage').dataset.depth, '2');
 next().focus();
 next().click();
 assert.equal(card().dataset.taskCard, second);
 assert.equal(document.querySelector('.hub-board'), board);
 assert.equal(document.querySelector('.task-workspace-banner'), banner);
 assert.equal(card('doing'), otherCard);
 assert.equal(next(), nextButton);
 assert.equal(document.activeElement, next());
 assert.equal(card().querySelector('[data-bench="status"][data-kind="tasks"]').dataset.id, second);
 assert.equal(card().querySelector('[data-reminder="edit"]').dataset.id, second);
 assert.ok(card().querySelector('.batch-record-context'));
 assert.ok(card().querySelector('[data-wl="timeline"]'));
 next().dispatchEvent(new window.KeyboardEvent('keydown',{key:'ArrowRight', bubbles:true, cancelable:true}));
 assert.equal(card().dataset.taskCard, third);
 next().click();
 assert.equal(card().dataset.taskCard, first);
 const touch = (el, type, x, y) => {
  const event = new window.MouseEvent(type, {bubbles:true, cancelable:true, clientX:x, clientY:y});
  Object.defineProperties(event, {pointerId:{value:7}, pointerType:{value:'touch'}, isPrimary:{value:true}});
  el.dispatchEvent(event);
 };
 touch(card().querySelector('.task-board-context'), 'pointerdown', 140, 120);
 touch(document, 'pointerup', 105, 220);
 assert.equal(card().dataset.taskCard, first);
 touch(card().querySelector('.task-board-context'), 'pointerdown', 140, 120);
 touch(document, 'pointerup', 65, 124);
 assert.equal(card().dataset.taskCard, second);
 assert.equal(index(), '2 of 3');
 assert.equal(document.querySelector('.hub-board'), board);
 assert.equal(card('doing'), otherCard);
 assert.equal(db.calls.length, calls);
 assert.match(card().querySelector('.task-subitems').textContent, /Keep this sub-item/);
 const move = card().querySelector('[data-hub-move]');
 move.value = 'doing';
 move.dispatchEvent(new window.Event('change',{bubbles:true}));
 await settle();
 assert.equal(card().dataset.taskCard, third);
 assert.equal(index(), '2 of 2');
 assert.equal(card('doing').dataset.taskCard, second);
 assert.equal(index('doing'), '1 of 2');
 assert.equal(db.calls.length, calls + 1);
 assert.match(card('doing').querySelector('.task-subitems').textContent, /Keep these remarks/);
 assert.equal(api.state().tasks.find(task => task.id === second).subTasks[0].status, 'In Progress');
});

test('dashboard selection, sizing and reordering persist as compact settings',async t=>{
 const {api,document}=await app(t);await hubAction(api,'widget-size',{id:'tasks'});await hubAction(api,'widget-up',{id:'tasks'});assert.equal(api.state().workhub.widgets[0].id,'tasks');assert.equal(api.state().workhub.widgets[0].span,'wide');await hubAction(api,'layout');const form=document.getElementById('hubLayout');form.querySelector('[value="desk"]').checked=false;assert.equal(form.querySelector('[value="focus"]'),null);form.querySelector('[value="knowledge"]').checked=true;api.hub.submit(form);await settle();assert.ok(!api.state().workhub.widgets.some(w=>w.id==='desk'));assert.ok(api.state().workhub.widgets.some(w=>w.id==='knowledge'));
});

test('Pattern sets: both 20-set galleries preview coordinated colours and type without saves, and discard restores the account',async t=>{
 const {api,document,window,db}=await app(t);api.hub.setTool('theme');api.showTab('studio');
 const before=copy(api.state()),calls=db.calls.length,form=document.getElementById('hubTheme'),c=window.WorkHubPatternCollection;
 assert.equal(document.querySelectorAll('[data-pattern-group="anime"] [data-hub="pattern-set"]').length,20);
 assert.equal(document.querySelectorAll('[data-pattern-group="cartoon"] [data-hub="pattern-set"]').length,20);
 document.querySelector('[data-hub="pattern-set"][data-id="naruto-clouds"]').click();
 const set=c.SETS.find(x=>x.id==='naruto-clouds');
 assert.equal(document.body.dataset.hubPatternSet,set.id);assert.equal(document.body.dataset.hubTheme,'custom');assert.equal(document.documentElement.style.getPropertyValue('--hub-bg'),set.colors.page);assert.equal(form.elements.font.value,set.font);assert.ok(document.body.hasAttribute('data-hub-pattern-typography'));
 for(const [name,value]of [['patternStrength','95'],['patternScale','160']]){const field=form.elements.namedItem(name);field.value=value;field.dispatchEvent(new window.Event('input',{bubbles:true}));}
 assert.equal(document.getElementById('pcStrengthValue').textContent,'95%');assert.equal(document.getElementById('pcScaleValue').textContent,'160%');assert.equal(document.body.style.getPropertyValue('--pc-size'),'448px 352px');
 assert.match(decodeURIComponent(document.body.style.getPropertyValue('--pc-image')),/opacity="0.95"/);
 document.querySelector('[data-hub="pattern-group"][data-group="cartoon"]').click();assert.equal(document.querySelector('[data-pattern-group="anime"]').hidden,true);assert.equal(document.querySelector('[data-pattern-group="cartoon"]').hidden,false);
 document.querySelector('[data-hub="pattern-set"][data-id="spongebob-bottom"]').click();assert.equal(document.body.dataset.hubPatternSet,'spongebob-bottom');assert.equal(document.querySelectorAll('[data-hub="pattern-set"][aria-pressed="true"]').length,1);assert.equal(document.getElementById('hubTheme'),form);
 form.elements.patternTypography.checked=false;form.elements.patternTypography.dispatchEvent(new window.Event('change',{bubbles:true}));assert.equal(document.body.hasAttribute('data-hub-pattern-typography'),false);
 form.elements.patternCharacters.checked=false;form.elements.patternCharacters.dispatchEvent(new window.Event('change',{bubbles:true}));assert.doesNotMatch(decodeURIComponent(document.body.style.getPropertyValue('--pc-image')),/<image /);
 assert.equal(db.calls.length,calls);assert.deepEqual(copy(api.state()),before);
 document.querySelector('[data-hub="theme-reset-preview"]').click();await settle();assert.equal(document.body.hasAttribute('data-hub-pattern-set'),false);assert.equal(document.body.style.getPropertyValue('--pc-image'),'');assert.deepEqual(copy(api.state()),before);assert.equal(document.body.dataset.hubTheme,before.workhub.preferences.theme);assert.equal(db.calls.length,calls);
});

test('Pattern sets: a saved set persists once, survives cloud reopen and backup, and validates imported preferences',async t=>{
 const {api,document,window,db}=await app(t);api.hub.setTool('theme');api.showTab('studio');
 document.querySelector('[data-hub="pattern-group"][data-group="cartoon"]').click();document.querySelector('[data-hub="pattern-set"][data-id="avatar-elements"]').click();
 let form=document.getElementById('hubTheme');form.elements.patternCharacters.checked=false;form.elements.patternStrength.value='85';form.elements.patternScale.value='130';form.elements.patternStrength.dispatchEvent(new window.Event('input',{bubbles:true}));
 const before=db.calls.length;api.hub.submit(form);await settle();assert.equal(db.calls.length,before+1);
 const p=copy(api.state().workhub.preferences);assert.equal(p.patternSet,'avatar-elements');assert.equal(p.patternStrength,85);assert.equal(p.patternScale,130);assert.equal(p.patternTypography,true);assert.equal(p.patternCharacters,false);assert.equal(db.row.document.data.workhub.preferences.patternSet,p.patternSet);
 assert.equal(api.parseBackup(api.payload(api.state())).workhub.preferences.patternSet,p.patternSet);assert.ok(JSON.stringify(p).length<12000);assert.doesNotMatch(JSON.stringify(p),/data:image\/svg|<svg/);
 api.showTab('tasks');assert.equal(document.body.dataset.hubPatternSet,p.patternSet);api.showTab('studio');assert.equal(document.getElementById('hubTheme').elements.patternSet.value,p.patternSet);assert.equal(db.calls.length,before+1);
 const reopened=await app(t,{remote:copy(db.row),login:false});await reopened.api.loadCloud(sessionUser);await settle();assert.equal(reopened.document.body.dataset.hubPatternSet,p.patternSet);assert.equal(reopened.api.state().workhub.preferences.patternScale,130);assert.equal(reopened.db.calls.length,0);
 const imported={...p,patternSet:'sailor-moon-prism',patternStrength:60,patternScale:110,patternTypography:false};await api.hub.importTheme({size:2000,text:async()=>JSON.stringify({app:'mm-tracker-theme',version:1,preferences:imported})});await settle();assert.equal(document.body.dataset.hubPatternSet,'sailor-moon-prism');assert.equal(document.body.hasAttribute('data-hub-pattern-typography'),false);
 const writes=db.calls.length;for(const bad of [{patternSet:'external-svg'},{patternStrength:999},{patternScale:0},{patternTypography:'yes'}])await assert.rejects(api.hub.importTheme({size:2000,text:async()=>JSON.stringify({app:'mm-tracker-theme',version:1,preferences:{...p,...bad}})}),/pattern collection/);
 assert.equal(db.calls.length,writes);assert.equal(api.state().workhub.preferences.patternSet,'sailor-moon-prism');
 await api.loadCloud(null);assert.equal(document.body.hasAttribute('data-hub-pattern-set'),false);assert.equal(document.body.style.getPropertyValue('--pc-image'),'');
});

test('Pattern sets: original backgrounds and typography remain selectable after a collection preview',async t=>{
 const {api,document,window,db}=await app(t);api.hub.setTool('theme');api.showTab('studio');const form=document.getElementById('hubTheme'),calls=db.calls.length;
 const choose=()=>document.querySelector('[data-hub="pattern-set"][data-id="evangelion-grid"]').click();choose();
 form.elements.background.value='petals';form.elements.background.dispatchEvent(new window.Event('change',{bubbles:true}));assert.equal(form.elements.patternSet.value,'');assert.equal(document.body.hasAttribute('data-hub-pattern-set'),false);assert.equal(document.body.dataset.hubBackground,'petals');
 choose();form.elements.font.value='serif';form.elements.font.dispatchEvent(new window.Event('change',{bubbles:true}));assert.equal(form.elements.patternTypography.checked,false);assert.equal(document.body.hasAttribute('data-hub-pattern-typography'),false);assert.equal(document.documentElement.style.getPropertyValue('--hub-font'),'Georgia,serif');
 document.querySelector('[data-hub="pattern-clear"]').click();assert.equal(document.body.hasAttribute('data-hub-pattern-set'),false);assert.equal(document.body.style.getPropertyValue('--pc-image'),'');assert.equal(db.calls.length,calls);
});

test('Icon Creator: Studio opens the editor and applies only branding while preserving a pending theme preview',async t=>{
 const {api,document,window,db}=await app(t);
 const png='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j3ioAAAAASUVORK5CYII=';
 const context=new Proxy({}, {get:(o,key)=>key in o?o[key]:(()=>{})});window.HTMLCanvasElement.prototype.getContext=()=>context;window.HTMLCanvasElement.prototype.toDataURL=()=>png;
 api.hub.setTool('theme');api.showTab('studio');assert.ok(document.querySelector('.hub-toolbar [data-ic="open"]'));assert.ok(document.querySelector('#hubTheme [data-ic="open"]'));
 document.querySelector('[data-theme-choice="dark"]').click();assert.equal(document.body.dataset.hubTheme,'dark');const before=copy(api.state()),calls=db.calls.length;
 const ui=api.hub.iconCreator;await ui.open();const text=document.querySelector('[data-ic-field="text"]');text.value='AB';text.dispatchEvent(new window.Event('change',{bubbles:true}));assert.equal(db.calls.length,calls);
 assert.equal(ui.apply(),true);await settle();assert.equal(db.calls.length,calls+1);const expected=copy(before);expected.workhub.preferences.branding={mode:'logo',initials:'WH',image:png};assert.deepEqual(copy(api.state()),expected);assert.equal(db.row.document.data.workhub.preferences.theme,'ocean');assert.equal(document.body.dataset.hubTheme,'dark');assert.equal(document.querySelector('.hub-brand-mark [data-ea-icon] img').src,png);assert.equal(document.querySelector('link[rel~="icon"]').href,png);
 const form=document.getElementById('hubTheme');assert.equal(form.elements.brandImage.value,png);assert.equal(form.elements.brandMode.value,'logo');api.hub.submit(form);await settle();assert.equal(api.state().workhub.preferences.theme,'dark');assert.equal(api.state().workhub.preferences.branding.image,png);assert.equal(api.parseBackup(api.payload(api.state())).workhub.preferences.branding.image,png);
 await api.loadCloud(null);assert.equal(document.getElementById('iconCreatorRoom'),null);assert.equal(ui.snapshot(),null);
});

test('theme preview stays local until saved and imported settings are validated',async t=>{
 const {api,document,window,db}=await app(t);api.hub.setTool('theme');api.showTab('studio');const form=document.getElementById('hubTheme');fill(form,{theme:'dark',name:'Haidid',radius:'24',motion:'off'});form.elements.namedItem('theme').dispatchEvent(new window.Event('input',{bubbles:true}));assert.equal(document.body.dataset.hubTheme,'dark');assert.equal(api.state().workhub.preferences.theme,'ocean');assert.equal(db.calls.length,0);api.hub.submit(form);await settle();assert.equal(api.state().workhub.preferences.name,'Haidid');assert.equal(api.state().workhub.preferences.motion,'off');await assert.rejects(api.hub.importTheme({size:10,text:async()=>JSON.stringify({app:'mm-tracker-theme',version:1,preferences:{accent:'url(javascript:bad)'}})}),/theme settings/);
});

test('the document simulator computes quantity and price differences locally',async t=>{
 const {api,db}=await app(t);const result=api.hub.simulationValues({quantity:100,price:10,received:80,invoiced:90,invoicePrice:11,tolerance:2});assert.equal(result.order,1000);assert.equal(result.receipt,800);assert.equal(result.invoice,990);assert.equal(result.quantityDifference,10);assert.equal(result.priceVariance,10);assert.equal(result.withinTolerance,false);assert.equal(db.calls.length,0);
});

test('stopping a project stopwatch records actual project work once without consuming planned slots',async t=>{
 const {api,db,window}=await app(t);api.mutate(d=>d.projects[0].code='MM-TEST');await settle();api.hub.startTimer({kind:'project',linkId:api.state().activeProjectId,title:'Project testing',notes:'Verified quantity',chargeCode:'MM-TEST'});const draft=api.hub.timer();draft.started='2026-10-16T09:15:00+08:00';draft.runningSince=null;draft.segments=[{start:'2026-10-16T09:15:00+08:00',end:'2026-10-16T10:05:00+08:00'},{start:'2026-10-16T10:15:00+08:00',end:'2026-10-16T10:45:00+08:00'}];api.hub.finishTimer();await settle();assert.equal(api.hub.timer(),null);assert.equal(api.state().workhub.sessions.length,1);assert.equal(api.state().workhub.sessions[0].seconds,4800);assert.equal(api.state().projectPlans.length,0);assert.equal(api.state().schedule.length,0);const actual=window.WorkHubScheduleEngine.day(api.state(),'2026-10-16');assert.equal(actual.length,1);assert.equal(actual[0].minutes,80);assert.equal(actual[0].parts.length,2);api.showTab('specs');assert.match(window.document.getElementById('dayProjectWork').textContent,/Project testing/);api.validate(api.state());api.hub.finishTimer();assert.equal(api.state().workhub.sessions.length,1);assert.equal(db.row.document.data.workhub.sessions[0].scheduled,true);
});

test('a stopwatch overlapping a plan saves actual work independently and recalculates the original booking',async t=>{
 const {api,document}=await app(t);addBooking(api,document,'09:00','10:00',{date:'2026-10-16'});await settle();const original=copy(api.state().schedule);api.hub.startTimer({kind:'custom',title:'Investigation'});const draft=api.hub.timer();draft.started='2026-10-16T09:15:00+08:00';draft.runningSince=null;draft.segments=[{start:'2026-10-16T09:15:00+08:00',end:'2026-10-16T09:30:00+08:00'}];api.hub.finishTimer();await settle();assert.equal(api.hub.timer(),null);assert.equal(api.state().workhub.sessions.length,1);assert.equal(api.state().workhub.sessions[0].scheduled,true);assert.deepEqual(copy(api.state().schedule),original);assert.equal(api.scheduleTimeStatus(api.state().schedule[0],api.state(),'2026-10-16','12:00'),'Partial');api.validate(api.state());
});

test('a local timer survives refresh without uploading every tick and stays scoped to its account',async t=>{
 const first=await app(t);first.api.hub.startTimer({kind:'custom',title:'Reading'});assert.equal(first.db.calls.length,0);const storage=Object.fromEntries(Object.keys(first.window.localStorage).map(k=>[k,first.window.localStorage.getItem(k)]));const reopened=await app(t,{storage,login:false});await reopened.api.loadCloud(sessionUser);assert.equal(reopened.api.hub.timer().title,'Reading');await reopened.api.loadCloud({user:{id:'22222222-2222-4222-8222-222222222222',email:'other@example.com'}});assert.equal(reopened.api.hub.timer(),null);
});

test('project phase changes create editable scrapbook keepsakes',async t=>{
 const {api}=await app(t);api.mutate(d=>d.projects[0].phase=d.lists.projectPhases[1]);await settle();assert.equal(api.state().workhub.scrapbook.length,1);assert.match(api.state().workhub.scrapbook[0].title,/Blueprint/);api.validate(api.state());
});

test('automatic refresh never overwrites another tab’s durable pending upload',async t=>{
 const {api,window}=await loggedCloud(t),raw=JSON.parse(window.localStorage.getItem(api.cloud.key));raw.document.data.projects[0].name='Other tab draft';raw.pending=copy(raw.document);const other=JSON.stringify(raw);window.localStorage.setItem(api.cloud.key,other);await api.refreshCloud();assert.equal(window.localStorage.getItem(api.cloud.key),other);assert.match(api.cloud.status,/Another browser tab/);assert.notEqual(api.state().projects[0].name,'Other tab draft');
});

test('a stale RPC revision automatically merges disjoint changes and retries against the new revision',async t=>{
 const {api,db}=await loggedCloud(t);db.row.document.data.projects[0].code='Laptop latest';db.row.revision=2;db.row.mutation_id='remote';api.mutate(d=>d.projects[0].name='Phone new title');for(let i=0;i<5;i++)await settle();assert.equal(api.cloud.conflict,false);assert.equal(db.row.document.data.projects[0].code,'Laptop latest');assert.equal(db.row.document.data.projects[0].name,'Phone new title');assert.equal(api.cloud.revision,3);
});

test('midnight and paused stopwatch intervals retain local dates and minute boundaries',async t=>{
 const {api}=await app(t);const ranges=copy(api.hub.sessionRanges({intervals:[{start:'2026-10-15T23:45:10+08:00',end:'2026-10-16T00:15:01+08:00'}]}));assert.deepEqual(ranges,[{date:'2026-10-15',time:'23:45',endTime:'24:00'},{date:'2026-10-16',time:'00:00',endTime:'00:16'}]);
});

test('all new screens render with working navigation, commands, privacy and presentation exit',async t=>{
 const {api,document}=await app(t);for(const tab of ['home','tickets','tasks','schedule','specs','knowledge','processhub','waiting','studio']){api.showTab(tab);assert.ok(document.getElementById('view').innerHTML.length>50,tab);assert.ok(document.querySelector('[data-tab="'+tab+'"]'));}
 await hubAction(api,'commands');assert.ok(document.getElementById('hubCommandResults').children.length);await hubAction(api,'privacy');assert.ok(document.body.classList.contains('hub-private'));await hubAction(api,'presentation');assert.ok(document.getElementById('hubExitPresentation'));await hubAction(api,'presentation');assert.equal(document.getElementById('hubExitPresentation'),null);
 await api.loadCloud(null);assert.equal(document.getElementById('hubToolbar').hidden,true);assert.equal(document.getElementById('hubPet').hidden,true);
});

test('unchanged background checks fetch only lightweight revision metadata',async t=>{
 const {api,db}=await loggedCloud(t);db.selects.length=0;await api.refreshCloud();assert.deepEqual(db.selects,['revision,mutation_id,updated_at']);
 db.row.revision=2;db.row.document.data.projects[0].code='Changed';await api.refreshCloud();assert.equal(db.selects.at(-1),'document,revision,mutation_id,updated_at');assert.equal(api.state().projects[0].code,'Changed');
});

function pointer(window,target,type,x,y,id=1){const e=new window.MouseEvent(type,{bubbles:true,cancelable:true,clientX:x,clientY:y,button:0});Object.defineProperty(e,'pointerId',{value:id});target.dispatchEvent(e);return e;}

test('the companion floats in viewport space, moves by touch, and remembers its place',async t=>{
 const {api,document,window,db}=await app(t),pet=document.getElementById('hubPet'),button=pet.querySelector('button');
 assert.equal(pet.parentElement,document.body);assert.equal(pet.style.position,'fixed');assert.equal(pet.style.bottom,'auto');assert.ok(parseFloat(pet.style.top)<window.innerHeight-pet.getBoundingClientRect().height);
 const oldTop=pet.style.top;window.dispatchEvent(new window.Event('scroll'));assert.equal(pet.style.top,oldTop);
 pointer(window,button,'pointerdown',900,300);pointer(window,document,'pointermove',200,200);pointer(window,document,'pointerup',200,200);assert.ok(parseFloat(pet.style.left)<400);assert.ok(window.localStorage.getItem('mm-tracker.companion-position.v1'));assert.equal(db.calls.length,0);
 const place={left:pet.style.left,top:pet.style.top};api.showTab('tasks');assert.equal(pet.style.left,place.left);assert.equal(pet.style.top,place.top);
 Object.defineProperty(window,'innerWidth',{value:375,configurable:true});Object.defineProperty(window,'innerHeight',{value:667,configurable:true});window.dispatchEvent(new window.Event('resize'));assert.ok(parseFloat(pet.style.left)>=12);assert.ok(parseFloat(pet.style.left)+parseFloat(pet.style.width)<=363);assert.ok(parseFloat(pet.style.top)+parseFloat(pet.style.height)<=655);
});

test('the companion remains visible around the phone keyboard and supports keyboard movement',async t=>{
 const {document,window}=await app(t),pet=document.getElementById('hubPet'),button=pet.querySelector('button'),before=parseFloat(pet.style.left);
 button.dispatchEvent(new window.KeyboardEvent('keydown',{key:'ArrowLeft',bubbles:true,cancelable:true}));assert.ok(parseFloat(pet.style.left)<before);
 Object.defineProperty(window,'innerHeight',{value:240,configurable:true});window.dispatchEvent(new window.Event('resize'));assert.ok(parseFloat(pet.style.top)+parseFloat(pet.style.height)<=228);
});

test('editable website title and subtitle save to the same private account and survive restore',async t=>{
 const {api,document,db}=await app(t);await hubAction(api,'header-edit');const form=document.getElementById('hubHeaderForm');fill(form,{workspace:'Haidid’s SAP Space',headerSubtitle:'A place for ideas & progress'});api.hub.submit(form);await settle();
 assert.equal(document.getElementById('hubSiteTitle').textContent,'Haidid’s SAP Space');assert.equal(document.querySelector('#hubSiteTitle [data-brand-home]').getAttribute('aria-label'),'Haidid’s SAP Space · Go to My day');assert.equal([...document.querySelectorAll('#hubSiteTitle .brand-title-letters > span')].map(n=>n.textContent).join(''),'Haidid’s SAP Space');assert.equal(document.getElementById('hubSiteSubtitle').textContent,'A place for ideas & progress');assert.equal(document.title,'Haidid’s SAP Space');assert.equal(db.row.document.data.workhub.headerSubtitle,'A place for ideas & progress');assert.equal(api.parseBackup(api.payload(api.state())).workhub.preferences.workspace,'Haidid’s SAP Space');
 assert.equal(document.getElementById('tabs').parentElement.id,'hubSidebar');assert.equal(document.querySelector('main.page').parentElement.id,'hubShell');
});

test('dashboard handles support pointer dragging and keyboard reorder with a single saved drop',async t=>{
 const {api,document,window,db}=await app(t);api.showTab('home');const tasks=document.querySelector('[data-widget="tasks"]'),target=document.querySelector('[data-widget="today"]'),handle=tasks.querySelector('[data-hub-drag="widget"]');document.elementFromPoint=()=>target;
 const before=db.calls.length;pointer(window,handle,'pointerdown',300,300);pointer(window,document,'pointermove',200,200);assert.ok(document.querySelector('.hub-sort-ghost'));assert.ok(target.classList.contains('hub-drop-target'));assert.equal(db.calls.length,before);
 pointer(window,document,'pointerup',200,200);await settle();assert.equal(api.state().workhub.widgets[0].id,'tasks');assert.equal(db.calls.length,before+1);assert.equal(document.querySelector('.hub-sort-ghost'),null);
 document.querySelector('[data-widget="tasks"] [data-hub-drag]').dispatchEvent(new window.KeyboardEvent('keydown',{key:'ArrowDown',bubbles:true,cancelable:true}));await settle();assert.equal(api.state().workhub.widgets[0].id,'today');
});

test('task handles move a card to a status column with touch without losing its child records',async t=>{
 const {api,document,window}=await app(t),id=addMainTask(api,document,'Drag me');addTaskSub(api,document,id,'Child','Keep remarks','Keep feedback');await settle();api.hub.setBoard(true);api.showTab('tasks');const handle=document.querySelector('[data-task-card] [data-hub-drag="task"]'),target=document.querySelector('[data-column="blocked"]');document.elementFromPoint=()=>target;
 pointer(window,handle,'pointerdown',300,300);pointer(window,document,'pointermove',400,300);pointer(window,document,'pointerup',400,300);await settle();assert.equal(api.state().tasks[0].boardStatus,'blocked');assert.equal(api.state().tasks[0].subTasks[0].feedback,'Keep feedback');assert.ok(document.querySelector('[data-column="blocked"] [data-task-card]'));
});

test('cancelling a drag leaves both layout and records unchanged',async t=>{
 const {api,document,window,db}=await app(t);api.showTab('home');const initial=copy(api.state().workhub.widgets),handle=document.querySelector('[data-widget] [data-hub-drag]');pointer(window,handle,'pointerdown',200,200);pointer(window,document,'pointermove',300,300);pointer(window,document,'pointercancel',300,300);assert.deepEqual(copy(api.state().workhub.widgets),initial);assert.equal(db.calls.length,0);assert.equal(document.querySelector('.hub-sort-ghost'),null);
});

test('the page security policy permits its shipped styles and Momo artwork with matching browser checks',async t=>{
 const {document,window}=await app(t,{styles:true});
 const policy=Object.fromEntries(document.querySelector('meta[http-equiv="Content-Security-Policy"]').content.split(';').map(part=>part.trim().split(/\s+/)).map(([key,...values])=>[key,values]));
 const styleSources=policy['style-src-elem']||policy['style-src']||policy['default-src'];
 const imageSources=policy['img-src']||policy['default-src'];
 for(const image of document.querySelectorAll('.momo-part-image')){assert.equal(new URL(image.getAttribute('href'),window.location.href).origin,window.location.origin);assert.ok(imageSources.includes("'self'"),'The shipped Momo artwork must be allowed by CSP.');}
 const preview=new JSDOM(readFileSync(new URL('./momo-preview.html',import.meta.url),'utf8'));t.after(()=>preview.window.close());
 assert.equal(preview.window.document.querySelector('meta[http-equiv="Content-Security-Policy"]').content,document.querySelector('meta[http-equiv="Content-Security-Policy"]').content,'The browser check must use the production security policy.');
 for(const link of document.querySelectorAll('link[rel="stylesheet"]')){assert.equal(new URL(link.href).origin,window.location.origin);assert.ok(styleSources.includes("'self'"),'The shipped stylesheet must be allowed by CSP.');}
 assert.ok(policy['style-src'].includes("'unsafe-inline'"),'Existing generated per-record styles must remain supported.');
 assert.ok(policy['default-src'].includes("'none'"));
 assert.equal(window.getComputedStyle(document.querySelector('.hub-layout')).display,'grid');
 assert.equal(window.getComputedStyle(document.querySelector('.hub-widget-head')).display,'flex');
 assert.equal(window.getComputedStyle(document.querySelector('.hub-list')).display,'grid');
 assert.equal(window.getComputedStyle(document.body).fontSize,'15px');
});

test('privacy and presentation clicks visibly change the screen and restore on exit',async t=>{
 const {api,document,window,db}=await app(t,{styles:true});addMainTask(api,document,'Private rollout title');await settle();api.showTab('home');const writes=db.calls.length;
 document.querySelector('#hubToolbar [data-hub="privacy"]').click();await settle();assert.equal(document.querySelector('.my-day-page').dataset.mvMotion,'still');
 const title=document.querySelector('[data-widget="tasks"] .hub-sensitive');assert.match(window.getComputedStyle(title).filter,/blur\(/);assert.match(document.getElementById('hubViewStatus').textContent,/Privacy is on/);assert.equal(document.querySelector('#hubToolbar [data-hub="privacy"]').getAttribute('aria-pressed'),'true');
 document.querySelector('#hubToolbar [data-hub="presentation"]').click();await settle();
 assert.equal(window.getComputedStyle(document.getElementById('hubToolbar')).display,'none');assert.equal(window.getComputedStyle(document.getElementById('hubPet')).display,'none');assert.equal(window.getComputedStyle(document.getElementById('hubSidebar')).display,'none');assert.ok(document.getElementById('hubExitPresentation'));
 document.dispatchEvent(new window.KeyboardEvent('keydown',{key:'Escape',bubbles:true}));assert.equal(document.getElementById('hubExitPresentation'),null);assert.notEqual(window.getComputedStyle(document.getElementById('hubToolbar')).display,'none');assert.equal(document.querySelector('#hubToolbar [data-hub="presentation"]').getAttribute('aria-pressed'),'false');
 document.querySelector('#hubViewStatus [data-hub="privacy"]').click();await settle();assert.equal(document.getElementById('hubViewStatus'),null);assert.doesNotMatch(window.getComputedStyle(title).filter,/blur/);assert.equal(db.calls.length,writes);
});

test('Edit header is inside Settings and its action closes the settings menu',async t=>{
 const {document}=await app(t);const settings=document.getElementById('settingsMenu');assert.equal(document.querySelectorAll('[data-hub="header-edit"]').length,1);assert.ok(settings.querySelector('[data-hub="header-edit"]'));assert.equal(document.querySelector('.hub-header-brand [data-hub="header-edit"]'),null);
 settings.open=true;settings.querySelector('[data-hub="header-edit"]').click();await settle();assert.equal(settings.open,false);assert.ok(document.getElementById('hubHeaderForm'));
});

test('palette and custom colour changes preview, save through the form, and reload from the account',async t=>{
 const {api,document,window,db}=await app(t,{styles:true});api.hub.setTool('theme');api.showTab('studio');const originalTitle=api.state().workhub.preferences.workspace;
 document.querySelector('[data-theme-choice="forest"]').click();await settle();assert.equal(document.body.dataset.hubTheme,'forest');assert.equal(api.state().workhub.preferences.theme,'ocean');assert.equal(db.calls.length,0);const forestSurface=window.getComputedStyle(document.body).getPropertyValue('--hub-bg');
 document.querySelector('[data-theme-choice="sunset"]').click();await settle();assert.notEqual(window.getComputedStyle(document.body).getPropertyValue('--hub-bg'),forestSurface);assert.equal(document.querySelector('[data-theme-choice="sunset"]').getAttribute('aria-pressed'),'true');
 let form=document.getElementById('hubTheme');form.dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));await settle();assert.equal(api.state().workhub.preferences.theme,'sunset');assert.equal(db.row.document.data.workhub.preferences.theme,'sunset');assert.equal(api.state().workhub.preferences.workspace,originalTitle);assert.match(document.getElementById('hubThemeStatus').textContent,/Theme saved/);
 form=document.getElementById('hubTheme');form.elements.namedItem('accent').value='#7652b5';form.elements.namedItem('accent').dispatchEvent(new window.Event('input',{bubbles:true}));assert.equal(document.body.dataset.hubTheme,'custom');assert.equal(document.documentElement.style.getPropertyValue('--hub-accent'),'#7652b5');form.elements.namedItem('roaming').checked=false;form.dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));await settle();
 const second=await app(t,{remote:copy(db.row),login:false});await second.api.loadCloud(sessionUser);await settle();assert.equal(second.document.body.dataset.hubTheme,'custom');assert.equal(second.api.state().workhub.preferences.roaming,false);assert.equal(second.document.documentElement.style.getPropertyValue('--hub-accent'),'#7652b5');
});

test('the floating timer moves, minimises, recovers and stays within a phone viewport without cloud writes',async t=>{
 const {api,document,window,db}=await app(t);api.hub.startTimer({kind:'custom',title:'Floating session'});const id=api.hub.timer().id,bar=document.getElementById('hubTimerBar');assert.equal(bar.parentElement,document.body);assert.equal(bar.style.position,'fixed');assert.equal(bar.style.bottom,'auto');
 const handle=bar.querySelector('[data-hub="timer-drag"]');pointer(window,handle,'pointerdown',800,200);pointer(window,document,'pointermove',300,320);pointer(window,document,'pointerup',300,320);const position={left:bar.style.left,top:bar.style.top};window.dispatchEvent(new window.Event('scroll'));assert.equal(bar.style.top,position.top);api.showTab('knowledge');assert.equal(bar.style.left,position.left);
 Object.defineProperty(window,'innerWidth',{value:375,configurable:true});Object.defineProperty(window,'innerHeight',{value:667,configurable:true});window.dispatchEvent(new window.Event('resize'));assert.ok(parseFloat(bar.style.left)>=12);assert.ok(parseFloat(bar.style.left)+parseFloat(bar.style.width)<=363);assert.ok(parseFloat(bar.style.top)+250<=655);
 document.querySelector('[data-hub="timer-minimize"]').click();await settle();assert.equal(bar.dataset.minimized,'true');assert.ok(bar.querySelector('#hubTimerClock'));assert.equal(api.hub.timer().id,id);
 const storage=Object.fromEntries(Array.from({length:window.localStorage.length},(_,i)=>window.localStorage.key(i)).filter(k=>k.startsWith('mm-tracker.timer')).map(k=>[k,window.localStorage.getItem(k)]));const second=await app(t,{storage});assert.equal(second.document.getElementById('hubTimerBar').dataset.minimized,'true');assert.equal(second.api.hub.timer().id,id);
 document.querySelector('[data-hub="timer-minimize"]').click();await settle();document.querySelector('[data-hub="timer-pause"]').click();await settle();assert.equal(api.hub.timer().runningSince,null);document.querySelector('[data-hub="timer-resume"]').click();await settle();assert.ok(api.hub.timer().runningSince);assert.equal(db.calls.length,0);
 Object.defineProperty(window,'visualViewport',{value:{width:375,height:220,offsetTop:40,offsetLeft:0},configurable:true});window.dispatchEvent(new window.Event('resize'));assert.ok(parseFloat(bar.style.top)>=52);assert.ok(parseFloat(bar.style.top)+parseFloat(bar.style.maxHeight)<=248);
});

test('Momo walks locally and pauses for typing, reduced motion, presentation and disabled wandering',async t=>{
 const {api,document,window,db,intervals,frames}=await app(t,{storage:{'mm-tracker.momo-moments.v1':JSON.stringify({visitors:false})}}),tick=intervals.find(x=>x.ms===1000).callback,pet=document.getElementById('hubPet'),before=pet.style.top;
 // A route can queue one navigation layout frame after companion motion stops.
 // Drain it once without advancing time: an active walk would queue another frame.
 const flushPendingFrame=()=>{for(const [id,callback]of [...frames]){frames.delete(id);callback(window.performance.now());}};
 tick();assert.ok(frames.size);assert.equal(pet.dataset.roaming,'true');for(const [id,callback]of [...frames]){frames.delete(id);callback(window.performance.now()+6000);}assert.notEqual(pet.style.top,before);assert.equal(db.calls.length,0);
 const start=Date.now();window.Date.now=()=>start+30000;tick();assert.ok(frames.size);api.showTab('knowledge');document.getElementById('hubSearch').focus();flushPendingFrame();assert.equal(frames.size,0);assert.equal(pet.dataset.roaming,'false');document.getElementById('hubSearch').blur();
 window.matchMedia=()=>({matches:true});tick();flushPendingFrame();assert.equal(frames.size,0);window.matchMedia=()=>({matches:false});tick();assert.ok(frames.size);document.querySelector('#hubToolbar [data-hub="presentation"]').click();await settle();flushPendingFrame();assert.equal(frames.size,0);
 document.getElementById('hubExitPresentation').click();await settle();api.hub.setTool('theme');api.showTab('studio');const form=document.getElementById('hubTheme');form.elements.namedItem('roaming').checked=false;form.elements.namedItem('roaming').dispatchEvent(new window.Event('change',{bubbles:true}));tick();flushPendingFrame();assert.equal(frames.size,0);assert.equal(db.calls.length,0);
});

function addReportTicket(api,document,number='INC-101'){
 api.editRecord('tickets');const f=document.getElementById('editForm');fill(f,{ticket:number,description:'Investigate '+number,pic:'Haidid'});api.saveEdit(f);return api.state().tickets.at(-1).id;
}
function useDay(window,day){const RealDate=window.Date;window.Date=class extends RealDate{constructor(...args){super(...(args.length?args:[day+'T12:00:00']));}static now(){return new RealDate(day+'T12:00:00').getTime();}};}

test('reminder presets and custom dates persist without changing task details or subtasks',async t=>{
 const {api,document,window,db}=await app(t),id=addMainTask(api,document,'Revisit the rollout');addTaskSub(api,document,id,'Keep this child','Child remarks','Child feedback');await settle();const before=copy(api.state().tasks[0]);api.showTab('tasks');document.querySelector('.task-main-card [data-reminder="edit"]').click();await settle();
 document.querySelector('[data-reminder="days"][data-days="7"]').click();assert.equal(document.getElementById('reminderDays').value,'7');document.getElementById('reminderDays').value='5';document.getElementById('reminderDays').dispatchEvent(new window.Event('input',{bubbles:true}));let f=document.getElementById('reminderForm');const until=window.WorkHubReminders.shift(window.api.state().tasks[0].doneDate||new window.Date().toLocaleDateString('en-CA'),5);assert.equal(f.elements.namedItem('until').value,until);f.elements.namedItem('hideUntilDue').checked=true;f.elements.namedItem('note').value='Review transport after UAT';f.dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));await settle();
 assert.deepEqual(copy(api.state().tasks[0]),before);assert.equal(document.querySelectorAll('.task-main-card').length,0);assert.match(document.querySelector('.reminder-snoozed').textContent,/Review transport after UAT/);assert.equal(db.row.document.data.workhub.reminders[0].until,until);assert.equal(api.parseBackup(api.payload(api.state())).workhub.reminders[0].note,'Review transport after UAT');
 api.hub.setBoard(true);api.showTab('tasks');assert.equal(document.querySelectorAll('[data-task-card]').length,0);api.hub.reminders.dismiss('tasks',id);await settle();assert.ok(document.querySelector('[data-task-card]'));assert.equal(api.state().tasks[0].subTasks[0].feedback,'Child feedback');
});

test('due reminders return automatically on the chosen local day and can be dismissed or resnoozed',async t=>{
 const {api,document,window,db}=await app(t);useDay(window,'2026-10-16');api.hub.reminders.tick();const id=addMainTask(api,document,'Return tomorrow');await settle();api.hub.reminders.set('tasks',id,'2026-10-17','Do this next');await settle();const writes=db.calls.length;useDay(window,'2026-10-17');api.hub.reminders.tick();assert.ok(document.querySelector('.reminder-due-panel'));assert.match(document.querySelector('.reminder-due-panel').textContent,/Return tomorrow/);api.showTab('tasks');assert.ok(document.querySelector('.task-main-card'));assert.match(document.querySelector('.reminder-item-control').textContent,/Time to revisit/);assert.equal(db.calls.length,writes);
 api.hub.reminders.set('tasks',id,'2026-10-20','Another review');await settle();assert.equal(document.querySelectorAll('.task-main-card').length,0);api.hub.reminders.dismiss('tasks',id);await settle();assert.equal(api.state().workhub.reminders.length,0);assert.ok(document.querySelector('.task-main-card'));assert.throws(()=>api.hub.reminders.set('tasks',id,'2026-10-17'),/after today/);assert.throws(()=>api.hub.reminders.set('tasks',id,'2026-02-30'),/after today/);
});

test('tickets and projects have independent synced reminders and a snoozed project keeps its child work available',async t=>{
 const {api,document,window,db}=await app(t);useDay(window,'2026-10-16');const ticket=addReportTicket(api,document),task=addMainTask(api,document,'A linked action'),project=api.state().projects[0].id;await settle();api.hub.reminders.set('tickets',ticket,'2026-10-21','Wait for user');await settle();api.hub.reminders.set('projects',project,'2026-10-22','Phase review');await settle();api.showTab('tickets');assert.equal(document.querySelectorAll('.ticket-queue-card').length,0);assert.match(document.querySelector('.reminder-snoozed').textContent,/INC-101/);api.showTab('tasks');assert.ok(document.querySelector('.task-main-card'));assert.equal(window.WorkHubReminders.isSnoozed(api.state(),'tasks',task,'2026-10-16'),false);api.showTab('specs');assert.match(document.querySelector('.reminder-snoozed').textContent,/Phase review/);assert.ok(document.querySelector('.project-banner [data-reminder="edit"]'));
 const other=await app(t,{remote:copy(db.row),login:false});await other.api.loadCloud(sessionUser);await settle();assert.equal(other.api.state().workhub.reminders.length,2);assert.equal(other.window.WorkHubReminders.lookup(other.api.state(),'tickets',ticket).until,'2026-10-21');
});

test('Momo reveals the complete rig only after its artwork loads and hides failed artwork',async t=>{
 const {document,window,db}=await app(t,{styles:true}),pet=document.getElementById('hubPet'),art=pet.querySelector('.momo-anime-art'),images=[];
 window.Image=class{constructor(){images.push(this);}};
 window.WorkHubMomoArt.mount(pet);assert.equal(window.getComputedStyle(art).opacity,'0');assert.match(images[0].src,/assets\/momo\/anime-rig\.webp/);
 images[0].onload();assert.equal(art.dataset.artReady,'true');assert.notEqual(window.getComputedStyle(art).opacity,'0');
 window.WorkHubMomoArt.mount(pet);images[1].onerror();assert.equal(window.getComputedStyle(art).opacity,'0');assert.equal(db.calls.length,0);
});

test('Validation Studio is navigable and saves general-purpose definitions, references and frozen versions across devices',async t=>{
 const {api,document,window,db}=await app(t),ui=api.hub.validator;
 api.showTab('validator');assert.match(document.getElementById('view').textContent,/Validation Studio/);assert.ok(document.querySelector('[data-tab="validator"]'));
 await ui.handle({dataset:{val:'example'}});assert.equal(ui.snapshot().draft.name,'Project intake');
 assert.equal(ui.saveDraft(),true);await settle();const id=ui.snapshot().draft.id;
 ui.publish();await settle();assert.equal(api.state().workhub.validator.templates[0].releases[0].version,1);
 const snapshot=copy(api.state().workhub.validator.templates[0].releases[0]);
 document.querySelector('#valColumnForm [name="label"]').value='Intake reference';
 assert.equal(ui.saveDraft(),true);await settle();assert.equal(api.state().workhub.validator.templates[0].columns[0].label,'Intake reference');assert.deepEqual(copy(api.state().workhub.validator.templates[0].releases[0]),snapshot);
 const loaded=await app(t,{remote:copy(db.row),login:false});await loaded.api.loadCloud(sessionUser);await settle();
 assert.equal(loaded.api.state().workhub.validator.templates[0].id,id);assert.equal(loaded.api.state().workhub.validator.templates[0].releases[0].version,1);
 assert.match(api.payload(api.state()),/Intake reference/);api.validate(api.state());
});

test('Validation references and version cleanup persist exact units, frozen releases and increasing numbers across devices',async t=>{
 const {api,document,db}=await app(t),ui=api.hub.validator;api.showTab('validator');await ui.handle({dataset:{val:'example'}});ui.saveDraft();ui.publish();await settle();const frozen=copy(api.state().workhub.validator.templates[0].releases[0]);
 await ui.handle({dataset:{val:'mode',mode:'references'}});await ui.handle({dataset:{val:'reference-uom'}});assert.equal(document.querySelector('[data-val="reference-uom"]').disabled,true);ui.saveDraft();ui.publish();await settle();
 const units=api.state().workhub.validator.templates[0].lookups.find(l=>l.preset==='unit-of-measurement');assert.equal(units.rows.length,291);assert.equal(units.caseSensitive,true);assert.equal(new Map(units.rows).get('001'),'');assert.equal(new Map(units.rows).get('btl'),'Btu/lb');
 await ui.handle({dataset:{val:'mode',mode:'history'}});await ui.handle({dataset:{val:'delete-version',version:'2'}});await settle();assert.deepEqual(copy(api.state().workhub.validator.templates[0].releases),[frozen]);assert.equal(api.state().workhub.validator.templates[0].lastPublishedVersion,2);
 const loaded=await app(t,{remote:copy(db.row),login:false});await loaded.api.loadCloud(sessionUser);await settle();loaded.api.showTab('validator');loaded.api.hub.validator.publish();await settle();const template=loaded.api.state().workhub.validator.templates[0];assert.deepEqual(copy(template.releases.map(r=>r.version)),[1,3]);assert.equal(template.lastPublishedVersion,3);assert.equal(template.releases[1].schema.lookups.find(l=>l.preset==='unit-of-measurement').caseSensitive,true);assert.deepEqual(copy(template.releases[0]),frozen);loaded.api.validate(loaded.api.state());
});

test('validator mapping, correction and revalidation keep uploaded data out of cloud records',async t=>{
 const {api,document,window,db}=await app(t),ui=api.hub.validator;api.showTab('validator');await ui.handle({dataset:{val:'example'}});ui.saveDraft();await settle();
 ui.loadSample();window.setTimeout=callback=>{queueMicrotask(callback);return 0;};await ui.run();await settle();
 assert.equal(ui.snapshot().result.errors,3);assert.equal(ui.snapshot().result.warnings,1);assert.equal(api.state().workhub.validator.runs.length,1);
 assert.equal(api.payload(api.state()).includes('REQ-002'),false);assert.equal(JSON.stringify(db.row).includes('REQ-002'),false);
 const cell=document.querySelector('[data-cell="1"][data-field="OWNER"]');cell.value='Mira';cell.dispatchEvent(new window.Event('change',{bubbles:true}));await settle();
 assert.equal(ui.snapshot().result.errors,2);assert.equal(document.querySelector('[data-val="report"]').disabled,false);
 await ui.run();await settle();assert.equal(ui.snapshot().result.errors,2);assert.equal(ui.snapshot().rows[1].OWNER,'Mira');
 api.cloud.user=null;api.cloud.ready=false;api.showTab('home');assert.equal(ui.snapshot().draft,null);assert.deepEqual(copy(ui.snapshot().rows),[]);assert.equal(ui.snapshot().result,null);
});

test('validator discards an upload finishing after the account changes',async t=>{
 const {api}=await app(t),ui=api.hub.validator;api.showTab('validator');await ui.handle({dataset:{val:'example'}});
 let release;const text=new Promise(resolve=>release=resolve),pending=ui.loadFile({name:'private.csv',size:20,text:()=>text});
 api.cloud.user=null;api.cloud.ready=false;api.showTab('home');release('Request ID,Request type\nPRIVATE-ROW,Standard');await pending;
 assert.equal(ui.snapshot().draft,null);assert.equal(ui.snapshot().rows.length,0);assert.equal(ui.snapshot().result,null);
});

test('validator column renaming rewires conditions and prevents deleting referenced fields',async t=>{
 const {api,document,window}=await app(t),ui=api.hub.validator;api.showTab('validator');await ui.handle({dataset:{val:'example'}});
 const owner=ui.snapshot().draft.columns.find(c=>c.key==='OWNER');await ui.handle({dataset:{val:'select-column',id:owner.id}});
 const field=document.querySelector('#valColumnForm [name="key"]');field.value='ASSIGNEE';field.dispatchEvent(new window.Event('input',{bubbles:true}));ui.saveDraft();await settle();
 assert.equal(ui.snapshot().draft.rules[0].assertion.field,'ASSIGNEE');
 await assert.rejects(ui.handle({dataset:{val:'remove-column',id:owner.id}}),/used in a condition/);
 window.WorkHubValidatorEngine.checkSchema(ui.snapshot().draft);
});

test('Momo has live glossy anime eyes and pickup reactions stay local',async t=>{
 const {document,window,db,frames}=await app(t),pet=document.getElementById('hubPet');assert.ok(pet.querySelector('radialGradient'));assert.equal(pet.querySelector('svg').getAttribute('viewBox'),'0 0 140 155');assert.ok(pet.querySelector('.momo-pupils'));
 pointer(window,document.body,'pointermove',0,0);for(const [id,fn]of [...frames]){frames.delete(id);fn(window.performance.now()+20);}assert.ok(parseFloat(pet.style.getPropertyValue('--momo-look-x'))<0);
 const button=pet.querySelector('button');pointer(window,button,'pointerdown',900,300);pointer(window,document,'pointermove',700,250);assert.equal(pet.dataset.pose,'held');pointer(window,document,'pointerup',700,250);assert.equal(pet.dataset.pose,'annoyed');assert.equal(db.calls.length,0);
});

test('Momo can go home, wake, play ball, perch and move away when a card is used',async t=>{
 const {api,document,window,db,frames}=await app(t),pet=document.getElementById('hubPet');const finish=()=>{for(const [id,fn]of [...frames]){frames.delete(id);fn(window.performance.now()+10000);}};
 pet.querySelector('button').click();await settle();assert.ok(document.getElementById('hubMomoMenu'));document.querySelector('[data-momo="place-home"]').click();assert.ok(window.localStorage.getItem('mm-tracker.momo-home.v2'));document.getElementById('hubMomoHome').click();finish();assert.equal(pet.dataset.pose,'nap');document.getElementById('hubMomoHome').click();assert.equal(pet.dataset.pose,'nap');pet.querySelector(':scope > button').click();assert.equal(pet.dataset.pose,'stretch');
 api.hub.life.menu();document.querySelector('[data-momo="ball"]').click();assert.ok(document.getElementById('hubMomoBall'));finish();assert.equal(pet.dataset.pose,'play');
 const card=document.querySelector('[data-widget]');card.getBoundingClientRect=()=>({left:200,top:250,width:400,height:200,right:600,bottom:450});api.hub.life.menu();document.querySelector('[data-momo="perch"]').click();finish();assert.equal(pet.dataset.pose,'perch');pointer(window,card,'pointerdown',300,300);assert.equal(pet.dataset.pose,'walk');finish();document.dispatchEvent(new window.KeyboardEvent('keydown',{key:'Escape',bubbles:true}));assert.equal(document.getElementById('hubMomoBall'),null);assert.equal(db.calls.length,0);
});

test('ticket closure dates are recorded on closing, preserved on edits and reset on reopening',async t=>{
 const {api,document,window}=await app(t);useDay(window,'2026-10-16');const id=addReportTicket(api,document);await settle();api.mutate(d=>d.tickets.find(x=>x.id===id).status='Closed');await settle();assert.equal(api.state().workhub.ticketClosures[0].date,'2026-10-16');useDay(window,'2026-10-19');api.mutate(d=>d.tickets.find(x=>x.id===id).pic='New owner');await settle();assert.equal(api.state().workhub.ticketClosures[0].date,'2026-10-16');api.mutate(d=>d.tickets.find(x=>x.id===id).status='Pending');await settle();assert.equal(api.state().workhub.ticketClosures.length,0);
});

test('new Excel reports exclude older closures, retain subtasks and minutes, and contain valid linked XML',async t=>{
 const {api,document,window}=await app(t),task=addMainTask(api,document,'UAT main task');addTaskSub(api,document,task,'Check receipt','Own child remarks','Own child feedback','Completed');addBooking(api,document,'09:15','10:45',{text:'Workshop'});const ticket=addReportTicket(api,document);await settle();addCompany(api,document,'Farm operations');api.editRecord('specs');fill(document.getElementById('editForm'),{description:'Prepare receiving configuration',remarks:'Confirm movement type and account determination'});api.saveEdit(document.getElementById('editForm'));const spec=api.state().specs.at(-1);api.editSubItem(spec.id);fill(document.getElementById('subItemForm'),{title:'Confirm receipt controls',remarks:'Document the agreed settings'});api.saveSubItem(document.getElementById('subItemForm'));const d=copy(api.state()),template=copy(d.tickets[0]);d.tickets=[{...template,id:'open-ticket',ticket:'OPEN-1',status:'Pending',historyDate:'2026-10-16',history:'Open update'},{...template,id:'recent-ticket',ticket:'RECENT-1',status:'Closed',historyDate:'2026-10-15',history:'Recent closure'},{...template,id:'old-ticket',ticket:'OLD-1',status:'Closed',historyDate:'2026-08-01',history:'Historical closure'},{...template,id:'unknown-ticket',ticket:'UNKNOWN-1',status:'Closed',historyDate:'',history:''}];d.trackers=[{id:'report-progress',ticket:'OPEN-1',steps:d.lists.milestones.map((_,i)=>i<3),onHold:false,remarks:'Awaiting UAT confirmation'}];d.workhub.sessions=[{id:'session-report',title:'UAT preparation',start:'2026-10-16T01:15:00Z',end:'2026-10-16T02:45:00Z',intervals:[{start:'2026-10-16T01:15:00Z',end:'2026-10-16T02:45:00Z'}],seconds:5400,kind:'custom',linkId:'',subTaskId:'',projectId:d.projects[0].id,notes:'Prepared the acceptance checklist',chargeCode:'F-UAT',scheduled:true}];d.workhub.reminders=[{id:'tasks:'+task,kind:'tasks',recordId:task,until:'2026-10-17',note:'Check the acceptance results',updatedAt:'2026-10-16T01:00:00Z'}];d.workhub.ticketClosures=[];d.workhub.waiting.push({id:'waiting',title:'Confirm UAT',person:'Team',followUp:'2026-10-17',notes:'Waiting for sign-off',projectId:d.projects[0].id,resolved:false,createdAt:'2026-10-16',resolvedAt:''});
 const options={asOf:'2026-10-16',from:'2026-10-01',to:'2026-10-16',closedDays:30},result=window.WorkHubReports.files(d,options);assert.equal(result.model.metrics.openTickets,1);assert.equal(result.model.metrics.archivedTickets,1);assert.equal(result.model.metrics.closedInPeriod,1);assert.equal(result.model.sheets.some(s=>s.name==='Closed archive'),false);assert.deepEqual(Array.from(result.model.scope.tickets,t=>t.ticket),['OPEN-1','RECENT-1','UNKNOWN-1']);assert.equal(result.model.sheets.find(s=>s.name==='Schedule').rows.length,1);assert.equal(result.model.sheets.find(s=>s.name==='Schedule').rows[0].values[3],1.5/24);assert.equal(result.model.sheets.find(s=>s.name==='Task notes').rows.at(-1).values[3],'Own child feedback');assert.ok(result.model.sheets.find(s=>s.name==='Tasks').rows.some(r=>r.level===1));
 const archive=window.WorkHubReports.files(d,{...options,includeArchive:true});assert.equal(archive.model.sheets.find(s=>s.name==='Closed archive').rows[0].values[0],'OLD-1');assert.equal(archive.model.metrics.openTickets,result.model.metrics.openTickets);const singleDay=window.WorkHubReports.files(d,{...options,from:'2026-10-16'});assert.match(singleDay.files['xl/charts/chart2.xml'],/Dashboard!\$M\$33:\$M\$33/);assert.equal(archive.model.sheets.find(s=>s.name==='Archive updates').rows[0].values[3],'Historical closure');
 for(const [path,content]of Object.entries(archive.files)){const xml=new window.DOMParser().parseFromString(content,'application/xml');assert.equal(xml.querySelector('parsererror')?.textContent||'', '',path);}
 const blob=api.exportReport(d,'2026-10-16',{...options,includeArchive:true}),entries=await unzipReport(blob);assert.ok(entries['xl/charts/chart1.xml']);assert.ok(entries['xl/worksheets/sheet2.xml'].includes('showGridLines="0"'));assert.ok(entries['xl/worksheets/sheet4.xml'].includes('Milestone'));
 if(process.env.WORKHUB_QA_REPORT)writeFileSync(process.env.WORKHUB_QA_REPORT,Buffer.from(await blob.arrayBuffer()));
});

test('Excel export opens options and long remarks continue without duplicate time or lost text',async t=>{
 const {api,document,window}=await app(t);document.getElementById('exportButton').click();assert.ok(document.getElementById('reportExportForm'));assert.equal(document.querySelector('#reportExportForm [name="includeArchive"]').checked,false);assert.equal(document.querySelector('#reportExportForm [name="closedDays"]').value,'30');
 const d=copy(api.state()),long='A detailed finding with a newline\n'.repeat(200);d.workhub.waiting.push({id:'long-notes',title:'Long follow-up',person:'Team',projectId:'',followUp:'',resolved:false,notes:long});const result=window.WorkHubReports.files(d,{asOf:'2026-10-16'}),s=result.model.sheets.find(s=>s.name==='Follow-ups');assert.ok(s.expanded.length>1);assert.equal(s.expanded.map(r=>r.values[5]).join(''),long);assert.equal(s.expanded.reduce((n,r)=>n+r.record,0),1);assert.throws(()=>window.WorkHubReports.files(d,{asOf:'2026-10-16',from:'2026-11-01',to:'2026-10-16'}),/report dates/);
});

test('recorded sessions archive, restore, delete and undo while preserving calendar and project entries',async t=>{
 const {api,document,window,db}=await app(t);
 api.hub.startTimer({kind:'project',linkId:api.state().activeProjectId,title:'Session to manage'});
 const draft=api.hub.timer();draft.started='2026-10-16T09:15:00+08:00';draft.runningSince=null;draft.segments=[{start:draft.started,end:'2026-10-16T09:45:12+08:00'}];api.hub.finishTimer();await settle();
 const id=api.state().workhub.sessions[0].id,schedule=copy(api.state().schedule),plans=copy(api.state().projectPlans);
 api.hub.setTool('sessions');api.showTab('studio');assert.match(document.querySelector('[data-session-id]').textContent,/30m 12s/);
 document.querySelector('[data-hub="session-archive"]').click();await settle();assert.equal(document.querySelectorAll('[data-session-id]').length,0);assert.equal(db.row.document.data.workhub.sessions[0].archived,true);
 document.querySelector('[data-hub="session-view"][data-view="archived"]').click();await settle();assert.ok(document.querySelector('[data-hub="session-restore"]'));
 const second=await app(t,{remote:copy(db.row),login:false});await second.api.loadCloud(sessionUser);assert.equal(second.api.state().workhub.sessions[0].archived,true);
 const report=window.WorkHubReports.build(api.state(),{asOf:'2026-10-16'});assert.equal(report.sheets.find(s=>s.name==='Work sessions').rows[0].values[7],'Archived');assert.ok(report.metrics.recordedHours>0.5);
 document.querySelector('[data-hub="session-restore"]').click();await settle();assert.equal(api.state().workhub.sessions[0].archived,false);
 document.querySelector('[data-hub="session-view"][data-view="active"]').click();await settle();let prompt='';window.confirm=value=>{prompt=value;return false;};document.querySelector('[data-hub="session-delete"]').click();await settle();assert.equal(api.state().workhub.sessions.length,1);assert.match(prompt,/Schedule and Project entries will be kept/);
 window.confirm=()=>true;document.querySelector('[data-hub="session-delete"]').click();await settle();assert.equal(api.state().workhub.sessions.length,0);assert.equal(db.row.document.data.workhub.sessions.length,0);assert.deepEqual(copy(api.state().schedule),schedule);assert.deepEqual(copy(api.state().projectPlans),plans);
 document.getElementById('hubUndo').click();await settle();assert.equal(api.state().workhub.sessions[0].id,id);assert.deepEqual(copy(api.state().schedule),schedule);assert.deepEqual(copy(api.state().projectPlans),plans);
 const bad=copy(api.state());bad.workhub.sessions[0].archived='yes';assert.throws(()=>api.validate(bad),/work session/);
});

test('Tickets starts with Pending selected and shows object bookmarks only while Pending is selected', async t => {
  const { api, document, window, db } = await app(t);
  const pending = addReportTicket(api, document, 'PENDING-DEFAULT');
  const closed = addReportTicket(api, document, 'CLOSED-HISTORY');
  await settle();
  api.mutate(d => {
    d.tickets.find(ticket => ticket.id === pending).object = d.lists.ticketObjects[0];
    d.tickets.find(ticket => ticket.id === closed).status = 'Closed';
  });
  await settle();
  api.showTab('tickets');
  const writes = db.calls.length;
  const bookmarks = () => document.querySelector('.pending-objects');
  const cards = () => document.querySelectorAll('.ticket-queue-card');
  const status = value => {
    const filter = document.getElementById('statusFilter');
    filter.value = value;
    filter.dispatchEvent(new window.Event('change', { bubbles: true }));
  };
  assert.equal(document.getElementById('statusFilter').value, 'Pending');
  assert.equal(cards().length, 1);
  assert.match(cards()[0].textContent, /PENDING-DEFAULT/);
  assert.match(bookmarks().textContent, /Object bookmarks · Pending/);
  const first = bookmarks().querySelector('[data-action="pending-object"]');
  const object = first.dataset.object;
  first.click();
  await settle();
  assert.equal(document.getElementById('objectFilter').value, object);
  assert.equal(bookmarks().querySelector('.selected').dataset.object, object);

  status('Closed');
  assert.equal(bookmarks(), null);
  assert.equal(cards().length, 1);
  assert.match(cards()[0].textContent, /CLOSED-HISTORY/);
  status('');
  assert.equal(bookmarks(), null);
  assert.equal(cards().length, 2);
  api.showTab('home');
  api.showTab('tickets');
  assert.equal(document.getElementById('statusFilter').value, '');
  assert.equal(bookmarks(), null);

  status('Pending');
  assert.ok(bookmarks());
  assert.equal(document.getElementById('objectFilter').value, '');
  assert.equal(db.calls.length, writes);
});

test('Momo offers expressive local jokes, clumsy recovery poses and persistent quiet time',async t=>{
 const {api,document,window,db}=await app(t),pet=document.getElementById('hubPet');window.Math.random=()=>0;
 assert.ok(pet.querySelector('.momo-mouth-grin'));assert.ok(pet.querySelector('.momo-dizzy-eyes'));assert.equal(pet.querySelectorAll('.momo-eye-right').length,1);
 api.hub.life.menu();document.querySelector('[data-momo="quip"]').click();assert.equal(pet.dataset.pose,'stumble');assert.equal(pet.dataset.expression,'dizzy');assert.match(document.getElementById('hubPetBubble').textContent,/tripped over a pixel/);
 const end=new window.Event('animationend',{bubbles:true});Object.defineProperty(end,'animationName',{value:'momo-oops'});pet.querySelector('.pet-body').dispatchEvent(end);assert.equal(pet.dataset.expression,'shy');
 let clock=window.Date.now()+9000;window.Date.now=()=>clock;api.hub.life.tick();assert.equal(pet.dataset.pose,'idle');assert.equal(pet.dataset.expression,'curious');
 api.hub.life.menu();document.querySelector('[data-momo="quip"]').click();assert.equal(pet.dataset.pose,'sneeze');assert.equal(pet.dataset.expression,'surprised');
 api.hub.life.menu();document.querySelector('[data-momo="quiet"]').click();assert.equal(window.localStorage.getItem('mm-tracker.momo-chatter.v1'),'quiet');const message=document.getElementById('hubPetBubble').textContent;clock+=600000;document.getElementById('hubPetBubble').hidden=true;api.hub.life.tick();assert.equal(document.getElementById('hubPetBubble').textContent,message);
 const second=await app(t,{storage:{'mm-tracker.momo-chatter.v1':'quiet'}});second.api.hub.life.menu();assert.equal(second.document.querySelector('[data-momo="quiet"]').getAttribute('aria-pressed'),'true');assert.equal(db.calls.length,0);
 Object.defineProperty(window,'innerWidth',{value:375,configurable:true});Object.defineProperty(window,'innerHeight',{value:667,configurable:true});api.hub.life.menu();const menu=document.getElementById('hubMomoMenu');Object.defineProperty(menu,'scrollHeight',{value:500,configurable:true});api.hub.life.layout();assert.ok(parseFloat(menu.style.top)>=12);assert.ok(parseFloat(menu.style.top)+500<=655);assert.ok(parseFloat(menu.style.width)<=351);
});

test('random Momo chats pause for forms, Focus, presentation, hidden pages and reduced motion',async t=>{
 const {api,document,window,db}=await app(t),pet=document.getElementById('hubPet'),bubble=document.getElementById('hubPetBubble');window.Math.random=()=>0;let clock=window.Date.now()+200000;window.Date.now=()=>clock;
 const reset=()=>{bubble.hidden=true;};const noChat=()=>{reset();api.hub.life.tick();assert.equal(bubble.hidden,true);};
 api.showTab('knowledge');document.getElementById('hubSearch').focus();noChat();document.getElementById('hubSearch').blur();
 api.editRecord('tasks');noChat();api.closeModal();document.body.classList.add('hub-focus');noChat();document.body.classList.remove('hub-focus');document.body.classList.add('hub-present');noChat();document.body.classList.remove('hub-present');
 Object.defineProperty(document,'hidden',{configurable:true,value:true});noChat();Object.defineProperty(document,'hidden',{configurable:true,value:false});window.matchMedia=()=>({matches:true});noChat();window.matchMedia=()=>({matches:false});
 api.hub.life.tick();assert.equal(bubble.hidden,false);assert.equal(pet.dataset.pose,'stumble');const first=bubble.textContent;clock+=10000;reset();api.hub.life.tick();assert.equal(bubble.hidden,true);clock+=300000;api.hub.life.tick();assert.notEqual(bubble.textContent,first);assert.equal(db.calls.length,0);
});

test('downloaded Excel uses the real form path and preserves the OOXML element order and package links',async t=>{
 const {api,document,window}=await app(t);let downloaded=null,filename='';window.URL.createObjectURL=blob=>{downloaded=blob;return'blob:report';};window.HTMLAnchorElement.prototype.click=function(){filename=this.download;};
 document.getElementById('exportButton').click();document.getElementById('reportExportForm').dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));await settle();assert.ok(downloaded);assert.match(filename,/\.xlsx$/);assert.equal(downloaded.type,'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
 const entries=await unzipReport(downloaded),parse=s=>new window.DOMParser().parseFromString(s,'application/xml');assert.ok(entries['xl/workbook.xml']);
 // ECMA-376 Part 4, CT_SheetPr: tabColor, outlinePr, pageSetUpPr.
 // Excel repairs this file if outlinePr is emitted after pageSetUpPr.
 for(const [path,content]of Object.entries(entries)){
  const xml=parse(content);assert.equal(xml.querySelector('parsererror'),null,path);
  if(/^xl\/worksheets\/sheet\d+\.xml$/.test(path)){
   const props=xml.getElementsByTagName('sheetPr')[0],order=['tabColor','outlinePr','pageSetUpPr'];const positions=[...props.children].map(n=>order.indexOf(n.localName));assert.deepEqual(positions,[...positions].sort((a,b)=>a-b),path);
   const sheetOrder=['sheetPr','dimension','sheetViews','sheetFormatPr','cols','sheetData','autoFilter','mergeCells','conditionalFormatting','hyperlinks','printOptions','pageMargins','pageSetup','headerFooter','drawing'];let last=-1;for(const node of xml.documentElement.children){const n=sheetOrder.indexOf(node.localName);assert.ok(n>=last,path+': '+node.localName);last=n;}
   const refs=[...xml.getElementsByTagName('c')].map(n=>n.getAttribute('r'));assert.equal(new Set(refs).size,refs.length,path);
  }
  if(path.endsWith('.rels'))for(const rel of xml.documentElement.children){if(rel.getAttribute('TargetMode')==='External')continue;const source=path==='_rels/.rels'?'':path.replace(/_rels\/[^/]+\.rels$/,'');const target=new URL(rel.getAttribute('Target'),'https://package/'+source).pathname.slice(1);assert.ok(entries[target],path+' -> '+target);}
 }
});

test('retired external video integration leaves no controls, players or stored search key',async t=>{
 const {api,document,window,db}=await app(t,{storage:{'mm-tracker.youtube-key.v1':'old-device-key','mm-tracker.music.v1':JSON.stringify({favourites:[]})}});
 assert.equal(window.localStorage.getItem('mm-tracker.youtube-key.v1'),null);assert.equal(window.localStorage.getItem('mm-tracker.music.v1'),null);
 assert.equal(window.WorkHubMusic,undefined);assert.equal(api.hub.music,undefined);
 document.getElementById('focusModeButton').click();api.hub.life.menu();
 assert.equal(document.querySelector('[data-momo="music"],[data-music],#musicCorner,#musicSettingsLauncher,#fpMusicForm,iframe'),null);
 assert.ok(document.getElementById('fpSoundPane'));assert.equal(/youtube|music corner/i.test(document.body.textContent),false);
 const policy=document.querySelector('meta[http-equiv="Content-Security-Policy"]').content;assert.equal(policy.match(/(?:^|;)\s*frame-src\s+([^;]+)/)[1],"https://accounts.google.com/gsi/");assert.equal(/youtube|ytimg/.test(policy),false);assert.ok(policy.includes("https://www.googleapis.com/drive/v3/"));assert.ok(policy.includes("https://www.googleapis.com/upload/drive/v3/"));
 assert.equal(db.calls.length,0);
});

test('built-in list library groups editors, preserves hidden drafts and saves previews through cloud reopen',async t=>{
 const {api,document,window,db}=await app(t);api.editLists();const form=document.getElementById('listsForm');
 assert.equal(form.querySelectorAll('[data-list-pane]:not([hidden])').length,1);
 assert.equal(form.querySelector('[data-list-count="0"]').textContent,'12 / 12 steps');
 const phases=copy(api.state().lists.phaseGateCriteria),department=form.elements.namedItem('departments');
 department.value+='\nA new support team\nA new support team';department.dispatchEvent(new window.Event('input',{bubbles:true}));
 const preview=form.querySelector('[data-list-preview="'+department.dataset.listInput+'"]');assert.equal([...preview.children].filter(li=>li.textContent==='A new support team').length,1);
 const search=document.getElementById('blSearch');search.value='departments';search.dispatchEvent(new window.Event('input',{bubbles:true}));
 assert.equal(department.closest('[data-list-pane]').hidden,false);assert.equal(form.querySelectorAll('[data-list-tab]:not([hidden])').length,1);
 const milestones=form.elements.namedItem('milestones'),rows=milestones.value.split('\n');rows[0]='Confirm <script> is plain text';milestones.value=rows.join('\n');milestones.dispatchEvent(new window.Event('input',{bubbles:true}));assert.equal(form.querySelector('script'),null);
 search.value='';search.dispatchEvent(new window.Event('input',{bubbles:true}));const tab=form.querySelector('[data-list-tab]:not([hidden])');tab.dispatchEvent(new window.KeyboardEvent('keydown',{key:'End',bubbles:true,cancelable:true}));assert.equal(document.activeElement,form.querySelector('[data-list-tab]:last-child'));
 await settle();assert.equal(db.calls.length,0);api.saveLists(form);await settle();
 assert.ok(api.state().lists.departments.includes('A new support team'));assert.equal(api.steps()[0],'Confirm <script> is plain text');assert.deepEqual(copy(api.state().lists.phaseGateCriteria),phases);
 const reopened=await app(t,{remote:copy(db.row),login:false});await reopened.api.loadCloud(sessionUser);assert.ok(reopened.api.state().lists.departments.includes('A new support team'));assert.equal(reopened.api.steps()[0],'Confirm <script> is plain text');
});

test('built-in lists keep milestone counts, used departments and account boundaries protected',async t=>{
 const {api,document,db}=await app(t);addCompany(api,document);addProcess(api,document);await settle();api.editLists();const form=document.getElementById('listsForm'),before=JSON.stringify(api.state()),milestones=form.elements.namedItem('milestones'),original=milestones.value;
 milestones.value=original.split('\n').slice(1).join('\n');assert.throws(()=>api.saveLists(form),/exactly 12/);assert.equal(JSON.stringify(api.state()),before);
 milestones.value=original;const used=api.state().projectProcessMappings[0].department;form.elements.namedItem('departments').value=api.state().lists.departments.filter(d=>d!==used).join('\n');assert.throws(()=>api.saveLists(form),/Keep department|Keep all built-in lists/);assert.equal(JSON.stringify(api.state()),before);
 const writes=db.calls.length;await api.loadCloud({user:{id:'22222222-2222-4222-8222-222222222222',email:'another@example.com'}});assert.throws(()=>api.saveLists(form),/current account/);assert.equal(db.calls.length,writes);
});

test('expressive motion pauses on hidden pages and Animations Off disables decorative movement without saves',async t=>{
 const {api,document,window,db}=await app(t,{styles:true});api.editLists();document.body.dataset.motion='off';const mark=document.querySelector('.bl-library-mark');assert.equal(window.getComputedStyle(mark).animation,'none');assert.equal(window.getComputedStyle(mark).transition,'none');
 Object.defineProperty(document,'hidden',{configurable:true,value:true});document.dispatchEvent(new window.Event('visibilitychange'));assert.equal(document.body.classList.contains('hub-motion-paused'),true);
 Object.defineProperty(document,'hidden',{configurable:true,value:false});document.dispatchEvent(new window.Event('visibilitychange'));assert.equal(document.body.classList.contains('hub-motion-paused'),false);assert.equal(db.calls.length,0);
});

test('daylight follows the local clock across all four phases without changing records',async t=>{
 const ctx=await app(t),{api,window,document,db}=ctx,original=window.Date;let clock=Date.parse('2026-10-16T04:59:00+08:00');
 window.Date=class extends original{constructor(...args){super(...(args.length?args:[clock]));}static now(){return clock;}};
 const before=JSON.stringify(api.state());
 for(const [time,phase]of [['04:59','night'],['05:00','morning'],['10:59','morning'],['11:00','afternoon'],['16:59','afternoon'],['17:00','evening'],['19:59','evening'],['20:00','night']]){
  clock=Date.parse('2026-10-16T'+time+':00+08:00');api.hub.atmosphere.tick();assert.equal(document.body.dataset.atmosphere,phase);assert.equal(api.hub.atmosphere.snapshot().phase,phase);assert.equal(document.getElementById('hubAtmosphereCard').dataset.phase,phase);
 }
 for(const tab of ['tasks','tickets','schedule','specs','home'])api.showTab(tab);
 assert.equal(document.querySelectorAll('#hubAtmosphere').length,1);assert.equal(document.querySelectorAll('#hubVisitors').length,1);assert.equal(document.querySelectorAll('#atmosphereSettings').length,1);assert.ok(document.getElementById('settingsMenu').contains(document.getElementById('atmosphereSettings')));
 assert.equal(JSON.stringify(api.state()),before);assert.equal(db.calls.length,0);
});

test('atmosphere choices save on this device, preview safely and synchronize across local tabs',async t=>{
 const ctx=await app(t),{api,document,window,db}=ctx;const before=JSON.stringify(api.state());
 await atmosphereChoices(ctx,{mode:'night',rain:true,visitors:false});assert.equal(document.body.dataset.atmosphere,'night');assert.equal(document.getElementById('hubAtmosphere').dataset.rain,'true');assert.equal(api.hub.atmosphere.invite(),false);
 const storage={'mm-tracker.atmosphere.v1':window.localStorage.getItem('mm-tracker.atmosphere.v1')},second=await app(t,{storage});assert.equal(second.document.body.dataset.atmosphere,'night');assert.equal(second.api.hub.atmosphere.snapshot().preferences.visitors,false);
 api.hub.atmosphere.settings();const select=document.getElementById('atmosphereMode');select.value='morning';select.dispatchEvent(new window.Event('change',{bubbles:true}));assert.equal(document.getElementById('atmospherePreview').dataset.phase,'morning');assert.equal(document.body.dataset.atmosphere,'night');document.querySelector('[data-atmosphere-action="cancel"]').click();await settle();assert.equal(document.body.dataset.atmosphere,'night');
 window.localStorage.setItem('mm-tracker.atmosphere.v1',JSON.stringify({mode:'off',rain:false,visitors:false}));window.dispatchEvent(new window.StorageEvent('storage',{key:'mm-tracker.atmosphere.v1'}));assert.equal(document.body.dataset.atmosphere,'off');assert.equal(document.getElementById('hubAtmosphere').hidden,true);assert.equal(document.getElementById('hubAtmosphereCard').hidden,true);
 assert.equal(JSON.stringify(api.state()),before);assert.equal(db.calls.length,0);assert.equal(second.db.calls.length,0);
 const invalid=await app(t,{storage:{'mm-tracker.atmosphere.v1':'{"mode":"<script>","visitors":"yes","rain":1}'}});assert.ok(['morning','afternoon','evening','night'].includes(invalid.document.body.dataset.atmosphere));assert.equal(invalid.api.hub.atmosphere.snapshot().preferences.rain,false);
});

test('tiny visitors match the scenery, respond to a hello and leave without uploading anything',async t=>{
 const ctx=await app(t),{api,document,window,db}=ctx;const before=JSON.stringify(api.state());
 for(const [mode,kind]of [['morning','butterfly'],['afternoon','bird'],['evening','firefly'],['night','firefly']]){
  await atmosphereChoices(ctx,{mode,visitors:true},true);const visitor=document.querySelector('.hub-visitor');assert.ok(visitor,mode);assert.equal(visitor.dataset.visitor,kind);assert.ok(visitor.querySelector('svg'));assert.match(visitor.getAttribute('aria-label'),/Say hello/);assert.equal(api.hub.atmosphere.invite(),false);assert.equal(document.querySelectorAll('.hub-visitor').length,1);
  visitor.focus();assert.ok(visitor.classList.contains('is-held'));visitor.click();assert.ok(visitor.classList.contains('is-greeted'));assert.equal(api.hub.atmosphere.snapshot().visitor.greeted,true);assert.equal(document.getElementById('hubPetBubble').hidden,false);
  const now=window.Date.now();window.Date.now=()=>now+2000;api.hub.atmosphere.tick();assert.equal(document.querySelector('.hub-visitor'),null);assert.equal(api.hub.atmosphere.snapshot().visitor,null);
 }
 assert.equal(JSON.stringify(api.state()),before);assert.equal(db.calls.length,0);
});

test('visitors and moving weather respect writing, dialogs, view modes and device motion settings',async t=>{
 const ctx=await app(t),{api,document,window,db}=ctx;await atmosphereChoices(ctx,{mode:'morning',rain:true,visitors:true},true);assert.ok(document.querySelector('.hub-visitor'));
 for(const cls of ['hub-focus','hub-private','hub-present','hub-sorting']){
  document.body.classList.add(cls);api.hub.atmosphere.sync();assert.equal(document.querySelector('.hub-visitor'),null);assert.equal(api.hub.atmosphere.invite(),false);assert.equal(document.getElementById('hubAtmosphere').dataset.paused,'true');if(cls==='hub-present')assert.equal(document.getElementById('hubAtmosphere').hidden,true);document.body.classList.remove(cls);
 }
 api.editRecord('tasks');api.hub.atmosphere.sync();assert.equal(api.hub.atmosphere.invite(),false);api.closeModal();
 api.showTab('knowledge');document.getElementById('hubSearch').focus();assert.equal(api.hub.atmosphere.invite(),false);document.getElementById('hubSearch').blur();
 const base=window.Date.now();window.Date.now=()=>base+20000;
 window.matchMedia=()=>({matches:true});api.hub.atmosphere.sync();assert.equal(api.hub.atmosphere.invite(),false);window.matchMedia=()=>({matches:false});
 api.state().workhub.preferences.motion='off';api.hub.atmosphere.sync();assert.equal(api.hub.atmosphere.invite(),false);api.state().workhub.preferences.motion='calm';
 Object.defineProperty(document,'hidden',{configurable:true,value:true});document.dispatchEvent(new window.Event('visibilitychange'));assert.equal(api.hub.atmosphere.invite(),false);Object.defineProperty(document,'hidden',{configurable:true,value:false});document.dispatchEvent(new window.Event('visibilitychange'));window.Date.now=()=>base+30000;assert.equal(api.hub.atmosphere.invite(),true);
 api.cloud.ready=false;api.hub.atmosphere.sync();assert.equal(document.querySelector('.hub-visitor'),null);assert.equal(document.getElementById('hubAtmosphere').hidden,true);assert.equal(db.calls.length,0);
});

test('visitors fit a phone viewport, avoid floating controls and clean up on resize and Escape',async t=>{
 const ctx=await app(t),{api,document,window,db}=ctx;await atmosphereChoices(ctx,{mode:'morning',visitors:true});
 Object.defineProperty(window,'visualViewport',{configurable:true,value:{offsetLeft:15,offsetTop:20,width:375,height:600,addEventListener(){}}});
 document.getElementById('hubPet').getBoundingClientRect=()=>({left:25,top:548,right:73,bottom:596,width:48,height:48});
 window.dispatchEvent(new window.Event('resize'));const now=window.Date.now();window.Date.now=()=>now+4000;assert.equal(api.hub.atmosphere.invite(),true);
 let visitor=document.querySelector('.hub-visitor');const x=parseFloat(visitor.style.getPropertyValue('--visitor-x')),y=parseFloat(visitor.style.getPropertyValue('--visitor-y'));assert.ok(x>=23&&x+48<=382);assert.ok(y>=28&&y+48<=612);assert.ok(x>=79);visitor.focus();document.dispatchEvent(new window.KeyboardEvent('keydown',{key:'Escape',bubbles:true}));assert.equal(document.querySelector('.hub-visitor'),null);
 window.dispatchEvent(new window.Event('resize'));assert.equal(document.querySelector('.hub-visitor'),null);window.Date.now=()=>now+8000;assert.equal(api.hub.atmosphere.invite(),true);window.dispatchEvent(new window.Event('resize'));assert.equal(document.querySelector('.hub-visitor'),null);
 window.visualViewport.width=280;window.Date.now=()=>now+12000;assert.equal(api.hub.atmosphere.invite(),false);assert.equal(db.calls.length,0);
});

test('visitors arrive occasionally and clean up between visits without a cloud save',async t=>{
 const ctx=await app(t),{api,window,document,db}=ctx;await atmosphereChoices(ctx,{mode:'morning',visitors:true});const base=window.Date.now();let elapsed=25000;window.Date.now=()=>base+elapsed;
 api.hub.atmosphere.tick();assert.equal(document.querySelectorAll('.hub-visitor').length,1);api.hub.atmosphere.tick();assert.equal(document.querySelectorAll('.hub-visitor').length,1);
 elapsed=45000;api.hub.atmosphere.tick();assert.equal(document.querySelectorAll('.hub-visitor').length,0);elapsed=200000;api.hub.atmosphere.tick();assert.equal(document.querySelectorAll('.hub-visitor').length,1);assert.equal(db.calls.length,0);
});

test('a subtask Complete button updates only that child and saves its existing details',async t=>{
 const {api,document,db}=await app(t),id=addMainTask(api,document,'Direct completion');await settle();const first=addTaskSub(api,document,id,'Review blueprint','Keep the review notes','Feedback from owner','In Progress');await settle();const second=addTaskSub(api,document,id,'Run UAT','Other notes','Still waiting','Blocked');await settle();api.showTab('tasks');
 const before=copy(api.state().tasks[0]),calls=db.calls.length;document.querySelector('[data-hub="subtask-complete"][data-id="'+first+'"]').click();await settle();
 const task=api.state().tasks[0],child=task.subTasks.find(s=>s.id===first);assert.equal(child.status,'Completed');assert.equal(child.remarks,before.subTasks[0].remarks);assert.equal(child.feedback,before.subTasks[0].feedback);assert.equal(child.createdAt,before.subTasks[0].createdAt);assert.ok(!Number.isNaN(Date.parse(child.updatedAt)));assert.deepEqual(copy(task.subTasks.find(s=>s.id===second)),before.subTasks[1]);assert.equal(task.done,false);assert.equal(db.calls.length,calls+1);
 const completed=document.querySelector('[data-hub="subtask-complete"][data-id="'+first+'"]');assert.equal(completed.disabled,true);assert.match(document.querySelector('.task-subheading').textContent,/1\/2 complete/);completed.click();await settle();await api.hub.handle({dataset:{hub:'subtask-complete',parent:id,id:first}});await settle();assert.equal(db.calls.length,calls+1);assert.equal(db.row.document.data.tasks[0].subTasks[0].status,'Completed');assert.equal(api.parseBackup(JSON.stringify(db.row.document)).tasks[0].subTasks[0].feedback,'Feedback from owner');
});

test('marking a main task complete finishes every unfinished child in a single saved change',async t=>{
 const {api,document,window,db}=await app(t),id=addMainTask(api,document,'Complete the delivery');await settle();
 for(const status of ['Not started','In Progress','Blocked','Completed']){addTaskSub(api,document,id,status+' child',status+' notes',status+' feedback',status);await settle();}
 const other=addMainTask(api,document,'Another delivery');await settle();addTaskSub(api,document,other,'Leave this child','Separate notes','Separate feedback','Blocked');await settle();
 const before=copy(api.state().tasks.find(t=>t.id===id)),unrelated=copy(api.state().tasks.find(t=>t.id===other));api.showTab('tasks');assert.equal(document.querySelector('.task-complete-control'),null);const actions=document.querySelector('.task-main-card .task-action-cluster');assert.ok(actions.querySelector('[data-action="edit"]'));assert.ok(actions.querySelector('[data-reminder="edit"]'));assert.ok(actions.querySelector('[data-hub="timer-new"]'));assert.equal(actions.querySelectorAll('.task-action-button').length,5);actions.querySelector('[data-hub="timer-new"]').click();await settle();assert.ok(document.getElementById('hubTimerStart'));api.closeModal();const calls=db.calls.length,control=document.querySelector('[data-bench="status"][data-kind="tasks"][data-id="'+id+'"]');assert.ok(control);control.click();await settle();const choice=document.querySelector('[data-bench="status-pick"][data-value="done"]');assert.ok(choice);choice.click();await settle();
 api.showTab('tasks');document.getElementById('taskView').value='done';document.getElementById('taskView').dispatchEvent(new window.Event('change',{bubbles:true}));assert.ok(document.querySelector('.task-action-cluster [data-action="archive-task"]'));const task=api.state().tasks.find(t=>t.id===id);assert.equal(task.done,true);assert.equal(task.boardStatus,'done');assert.ok(task.doneDate);assert.ok(task.subTasks.every(s=>s.status==='Completed'));assert.equal(db.calls.length,calls+1);
 for(let i=0;i<task.subTasks.length;i++){const sub=task.subTasks[i],prior=before.subTasks[i];for(const k of ['id','title','remarks','feedback','createdAt'])assert.equal(sub[k],prior[k]);if(prior.status==='Completed')assert.equal(sub.updatedAt,prior.updatedAt);}
 assert.equal(new Set(task.subTasks.slice(0,3).map(s=>s.updatedAt)).size,1);assert.deepEqual(copy(api.state().tasks.find(t=>t.id===other)),unrelated);assert.ok(db.row.document.data.tasks.find(t=>t.id===id).subTasks.every(s=>s.status==='Completed'));
});

test('main-task editor cascades completion and reopening while preserving each child’s notes',async t=>{
 const {api,document,db}=await app(t),id=addMainTask(api,document,'Edit to finish');await settle();addTaskSub(api,document,id,'Configuration','Do not lose this','Approved','Blocked');await settle();
 api.editRecord('tasks',id);let form=document.getElementById('editForm');form.elements.boardStatus.value='done';const calls=db.calls.length;api.saveEdit(form);await settle();assert.equal(db.calls.length,calls+1);assert.equal(api.state().tasks[0].subTasks[0].status,'Completed');const completed=copy(api.state().tasks[0].subTasks);
 const other=await app(t,{remote:copy(db.row),login:false});await other.api.loadCloud(sessionUser);await settle();assert.equal(other.api.state().tasks[0].done,true);assert.deepEqual(copy(other.api.state().tasks[0].subTasks),completed);
 api.editRecord('tasks',id);form=document.getElementById('editForm');form.elements.boardStatus.value='todo';api.saveEdit(form);await settle();assert.equal(api.state().tasks[0].done,false);assert.equal(api.state().tasks[0].subTasks[0].status,'Not started');assert.equal(api.state().tasks[0].subTasks[0].remarks,completed[0].remarks);assert.equal(api.state().tasks[0].subTasks[0].feedback,completed[0].feedback);
});

test('board details support direct child completion and moving to Done completes the remaining children',async t=>{
 const {api,document,window,db}=await app(t),id=addMainTask(api,document,'Board delivery');await settle();const first=addTaskSub(api,document,id,'First child','First note','First feedback');await settle();addTaskSub(api,document,id,'Remaining child','Second note','Second feedback','Blocked');await settle();api.hub.setBoard(true);api.showTab('tasks');
 document.querySelector('[data-hub="task-detail"][data-id="'+id+'"]').click();await settle();document.querySelector('#modalBody [data-hub="subtask-complete"][data-id="'+first+'"]').click();await settle();assert.equal(document.getElementById('modal').open,true);assert.equal(document.querySelector('#modalBody [data-hub="subtask-complete"][data-id="'+first+'"]').disabled,true);assert.equal(api.state().tasks[0].done,false);assert.equal(api.state().tasks[0].subTasks[1].status,'Blocked');api.closeModal();
 let move=document.querySelector('[data-hub-move="'+id+'"]');move.value='done';const calls=db.calls.length;move.dispatchEvent(new window.Event('change',{bubbles:true}));await settle();assert.equal(db.calls.length,calls+1);assert.ok(api.state().tasks[0].subTasks.every(s=>s.status==='Completed'));assert.ok(document.querySelector('[data-column="done"] [data-task-card="'+id+'"]'));assert.match(document.querySelector('[data-task-card="'+id+'"] .task-sub-count').textContent,/2\/2 complete/);
 move=document.querySelector('[data-hub-move="'+id+'"]');move.value='doing';move.dispatchEvent(new window.Event('change',{bubbles:true}));await settle();assert.equal(api.state().tasks[0].done,false);assert.ok(api.state().tasks[0].subTasks.every(s=>s.status==='In Progress'));assert.equal(api.state().tasks[0].subTasks[1].feedback,'Second feedback');
});

test('Focus supports custom minutes and updating a running total keeps elapsed time',async t=>{
 const {api,document,window,intervals,db}=await app(t),task=addMainTask(api,document,'Concentrate on this');await settle();api.hub.setTool('focus');api.showTab('studio');let time=window.Date.now();window.Date.now=()=>time;const tick=intervals.find(i=>i.ms===1000).callback,calls=db.calls.length;
 let form=document.getElementById('hubFocusForm');form.elements.namedItem('focusTask').value=task;form.elements.namedItem('minutes').value='40';form.dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));await settle();assert.equal(document.getElementById('hubFocusClock').textContent,'40:00');assert.equal(document.body.classList.contains('hub-focus'),true);assert.equal(window.localStorage.getItem('mm-tracker.focus-minutes.v1'),'40');
 time+=10*60000;tick();assert.equal(document.getElementById('hubFocusClock').textContent,'30:00');form=document.getElementById('hubFocusForm');form.elements.namedItem('minutes').value='45';form.dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));await settle();assert.equal(document.getElementById('hubFocusClock').textContent,'35:00');assert.match(document.getElementById('hubFocusForm').textContent,/Concentrate on this/);assert.equal(window.localStorage.getItem('mm-tracker.focus-minutes.v1'),'45');
 time+=35*60000;tick();assert.equal(document.body.classList.contains('hub-focus'),false);assert.equal(document.getElementById('hubFocusClock').textContent,'45:00');assert.match(document.getElementById('toast').textContent,/Focus session complete/);assert.equal(db.calls.length,calls);
});

test('Focus validates custom lengths and a shortened total can complete an elapsed session',async t=>{
 const {api,document,window,db}=await app(t);api.hub.setTool('focus');api.showTab('studio');let time=window.Date.now();window.Date.now=()=>time;
 for(const value of ['','0','-1','1.5','1441']){const form=document.getElementById('hubFocusForm');form.elements.namedItem('minutes').value=value;assert.throws(()=>api.hub.submit(form),/whole number of minutes/);assert.equal(document.body.classList.contains('hub-focus'),false);}
 let form=document.getElementById('hubFocusForm');form.elements.namedItem('minutes').value='25';api.hub.submit(form);time+=10*60000;form=document.getElementById('hubFocusForm');form.elements.namedItem('minutes').value='0';assert.throws(()=>api.hub.submit(form),/whole number/);assert.equal(document.body.classList.contains('hub-focus'),true);assert.equal(window.localStorage.getItem('mm-tracker.focus-minutes.v1'),'25');
 form.elements.namedItem('minutes').value='5';api.hub.submit(form);assert.equal(document.body.classList.contains('hub-focus'),false);assert.equal(document.getElementById('hubFocusClock').textContent,'05:00');assert.match(document.getElementById('toast').textContent,/Focus session complete/);assert.equal(db.calls.length,0);
});

test('Focus remembers the last used duration on this device and accepts minute boundaries',async t=>{
 const {api,document,window,db}=await app(t);api.hub.setTool('focus');api.showTab('studio');assert.equal(document.getElementById('hubFocusMinutes').value,'25');let input=document.getElementById('hubFocusMinutes');input.value='55';input.dispatchEvent(new window.Event('input',{bubbles:true}));assert.equal(document.getElementById('hubFocusClock').textContent,'55:00');api.hub.submit(document.getElementById('hubFocusForm'));await api.hub.handle({dataset:{hub:'focus-stop'}});
 const second=await app(t,{storage:{'mm-tracker.focus-minutes.v1':window.localStorage.getItem('mm-tracker.focus-minutes.v1')}});second.api.hub.setTool('focus');second.api.showTab('studio');assert.equal(second.document.getElementById('hubFocusMinutes').value,'55');assert.equal(second.document.getElementById('hubFocusClock').textContent,'55:00');
 for(const value of ['1','1440']){input=document.getElementById('hubFocusMinutes');input.value=value;input.dispatchEvent(new window.Event('input',{bubbles:true}));api.hub.submit(document.getElementById('hubFocusForm'));assert.equal(document.getElementById('hubFocusClock').textContent,value==='1'?'01:00':'1440:00');assert.equal(document.getElementById('hubFocusClock').dataset.long,String(value==='1440'));await api.hub.handle({dataset:{hub:'focus-stop'}});}
 assert.equal(db.calls.length,0);assert.equal(second.db.calls.length,0);
});

function addLabCase(api,document,values={}){
 api.hub.workbench.caseForm();const form=document.getElementById('benchCaseForm');fill(form,{title:'MIGO account determination error',error:'Account determination failed',tcodes:'MIGO M7-021',system:'QA',...values});api.hub.workbench.saveCase(form);return api.state().workhub.lab.at(-1).id;
}
function mockAmbientAudio(window,{pending=false}={}){
 const instances=[];const param=()=>({value:0,setTargetAtTime(v){this.value=v;},cancelScheduledValues(){},setValueAtTime(v){this.value=v;},exponentialRampToValueAtTime(v){this.value=v;},linearRampToValueAtTime(v){this.value=v;}});
 const node=()=>({gain:param(),frequency:param(),Q:param(),playbackRate:param(),connect(){},disconnect(){this.disconnected=true;},start(){this.started=true;},stop(){this.stopped=true;}});
 window.AudioContext=class{constructor(){this.state='suspended';this.sampleRate=100;this.currentTime=0;this.destination={};this.nodes=[];instances.push(this);}createGain(){const n=node();this.nodes.push(n);return n;}createBufferSource(){const n=node();this.nodes.push(n);return n;}createBiquadFilter(){return node();}createDynamicsCompressor(){const n={...node(),threshold:param(),knee:param(),ratio:param(),attack:param(),release:param(),isCompressor:true};this.nodes.push(n);return n;}createOscillator(){const n=node();this.nodes.push(n);return n;}createBuffer(c,n){return{getChannelData:()=>new Float32Array(n)};}resume(){if(pending)return new Promise(resolve=>{this.finishResume=()=>{this.state='running';resolve();};});this.state='running';return Promise.resolve();}close(){this.state='closed';return Promise.resolve();}};return instances;
}

test('workspace Schedule uses activity titles and consistent location, task and ticket colours in both views',async t=>{
 const {api,document}=await app(t);api.setMonth('2026-10');
 for(const [title,time,endTime,location]of [['Fit-to-standard workshop','09:00','10:00','Office'],['Client blueprint review','10:00','11:00','Client site']]){api.editPlan();const f=document.getElementById('planForm');fill(f,{title,date:'2026-10-16',endDate:'2026-10-16',time,endTime,location});api.savePlan(f);await settle();}
 const taskId=addMainTask(api,document,'Prepare mapping');await settle();const ticketId=addReportTicket(api,document);await settle();const linkedId=addMainTask(api,document,'Investigate invoice');await settle();
 api.mutate(d=>{const task=d.tasks.find(x=>x.id===linkedId);task.taskType='Ticket';task.linkId=ticketId;});await settle();
 for(const [time,end]of [['11:00','12:00'],['12:00','13:00'],['13:00','14:00']]){addBooking(api,document,time,end);await settle();}
 api.mutate(d=>{for(const [time,id]of [['11:00',taskId],['12:00',linkedId]]){const s=d.schedule.find(s=>s.time===time);s.kind='task';s.linkId=id;}});await settle();api.showTab('schedule');document.querySelector('[data-action="schedule-day"][data-date="2026-10-16"]').click();await settle();
 const verify=()=>{const buttons=[...document.querySelectorAll('#view [data-action="open-booking"]')],at=time=>buttons.find(b=>b.dataset.time===time);assert.match(at('09:00').textContent,/Fit-to-standard workshop/);assert.match(at('10:00').textContent,/Client blueprint review/);assert.equal(at('09:00').dataset.entryKind,'projects');assert.equal(at('09:00').dataset.entryLocation,'Office');assert.notEqual(at('09:00').style.getPropertyValue('--entry-hue'),at('10:00').style.getPropertyValue('--entry-hue'));assert.equal(at('11:00').dataset.entryKind,'tasks');assert.equal(at('12:00').dataset.entryKind,'tickets');assert.equal(at('13:00').dataset.entryKind,'custom');assert.equal(new Set(['09:00','11:00','12:00','13:00'].map(time=>at(time).style.getPropertyValue('--entry-hue'))).size,4);assert.match(document.getElementById('benchScheduleLegend').textContent,/Project · Office/);};verify();
 document.querySelector('[data-action="schedule-layout"][data-layout="grid"]').click();verify();assert.match(api.hub.workbench.resolve('schedule','2026-10-16|09:00').title,/Fit-to-standard workshop/);
 api.mutate(d=>d.lists.workLocations.push('Home','Warehouse'));await settle();assert.equal(new Set(api.state().lists.workLocations.map(api.hub.workbench.locationHue)).size,4);
});

test('workspace status badges complete a main task and all subtasks in a single preserved save',async t=>{
 const {api,document,db}=await app(t),id=addMainTask(api,document,'Finish a release');await settle();addTaskSub(api,document,id,'Review','Keep remarks','Keep feedback','Blocked');await settle();api.showTab('tasks');const before=db.calls.length;
 document.querySelector('[data-bench="status"][data-kind="tasks"]').click();assert.ok(document.querySelector('.bench-status-options'));document.querySelector('[data-bench="status-pick"][data-value="done"]').click();await settle();assert.equal(db.calls.length,before+1);const task=api.state().tasks[0];assert.equal(task.done,true);assert.equal(task.subTasks[0].status,'Completed');assert.equal(task.subTasks[0].remarks,'Keep remarks');assert.equal(task.subTasks[0].feedback,'Keep feedback');assert.equal(db.row.document.data.tasks[0].done,true);
 api.hub.workbench.changeStatus('tasks',id,'','todo');await settle();assert.equal(api.state().tasks[0].subTasks[0].status,'Not started');assert.throws(()=>api.hub.workbench.changeStatus('tasks',id,'','invalid'),/valid status/);
});

test('workspace ticket stopwatch bookings retain their colour after their session is deleted',async t=>{
 const {api,document}=await app(t),id=addReportTicket(api,document);await settle();api.mutate(d=>{const s={id:'ticket-time',title:'Ticket investigation',kind:'ticket',linkId:id,projectId:'',subTaskId:'',chargeCode:'',notes:'Reviewed the error',start:'2026-10-16T01:00:00.000Z',end:'2026-10-16T02:00:00.000Z',intervals:[{start:'2026-10-16T01:00:00.000Z',end:'2026-10-16T02:00:00.000Z'}],seconds:3600,archived:false,scheduled:false};d.workhub.sessions.push(s);api.hub.scheduleSession(s,d);});await settle();assert.equal(api.hub.workbench.scheduleKind(api.state().schedule[0]),'tickets');api.mutate(d=>d.workhub.sessions=[]);await settle();assert.equal(api.hub.workbench.scheduleKind(api.state().schedule[0]),'tickets');assert.equal(api.state().schedule[0].ticketId,id);assert.equal(api.parseBackup(api.payload(api.state())).schedule[0].ticketId,id);
});

test('workspace ticket and project sub-item status badges preserve notes and return to their details',async t=>{
 const {api,document,db}=await app(t),id=addReportTicket(api,document);await settle();api.showTab('tickets');const badge=document.querySelector('[data-bench="status"][data-kind="tickets"]');assert.ok(badge);assert.equal(document.querySelector('select[data-ticket-status]').hidden,true);badge.click();document.querySelector('[data-bench="status-pick"][data-value="Closed"]').click();await settle();assert.equal(api.state().tickets[0].status,'Closed');assert.ok(api.state().workhub.ticketClosures.find(x=>x.id===id));
 api.editRecord('specs');let f=document.getElementById('editForm');fill(f,{description:'Blueprint sign-off'});api.saveEdit(f);await settle();const parent=api.state().specs[0].id;api.editSubItem(parent);f=document.getElementById('subItemForm');fill(f,{title:'Check assumptions',remarks:'A note to keep'});api.saveSubItem(f);await settle();document.querySelector('[data-bench="status"][data-kind="specSub"]').click();document.querySelector('[data-bench="status-pick"][data-value="Completed"]').click();await settle();assert.equal(api.state().specs[0].subItems[0].status,'Completed');assert.equal(api.state().specs[0].subItems[0].remarks,'A note to keep');assert.match(document.getElementById('modalBody').textContent,/Check assumptions/);assert.equal(db.row.document.data.specs[0].subItems[0].status,'Completed');
});

test('workspace phone hold previews stay in bounds, suppress release clicks and cancel while scrolling',async t=>{
 const {api,document,window,db}=await app(t),id=addReportTicket(api,document);await settle();api.showTab('tickets');Object.defineProperty(window,'innerWidth',{configurable:true,value:375});Object.defineProperty(window,'innerHeight',{configurable:true,value:667});const target=document.querySelector('[data-peek-kind="tickets"]');assert.ok(target);let now=window.Date.now();window.Date.now=()=>now;const timers=new Map();let i=0;window.setTimeout=(fn,ms)=>{timers.set(++i,{fn,ms});return i;};window.clearTimeout=id=>timers.delete(id);
 const touch=(type,x=40,y=60)=>{const e=new window.MouseEvent(type,{bubbles:true,cancelable:true,clientX:x,clientY:y});Object.defineProperty(e,'pointerType',{value:'touch'});target.dispatchEvent(e);return e;},fire=ms=>{for(const [id,timer]of [...timers])if(timer.ms===ms){timers.delete(id);timer.fn();}};const calls=db.calls.length;touch('pointerdown');fire(500);let peek=document.getElementById('benchPeek');assert.ok(peek);assert.ok(parseFloat(peek.style.width)<=351);assert.ok(parseFloat(peek.style.left)>=12);assert.ok(parseFloat(peek.style.top)>=12);now+=5000;assert.equal(touch('contextmenu').defaultPrevented,true);touch('pointerup');assert.equal(touch('click').defaultPrevented,true);assert.equal(document.getElementById('modal').open,false);assert.equal(db.calls.length,calls);
 window.dispatchEvent(new window.Event('scroll'));assert.equal(document.getElementById('benchPeek'),null);touch('pointerdown');touch('pointermove',40,100);fire(500);assert.equal(document.getElementById('benchPeek'),null);assert.equal(api.state().tickets[0].id,id);
});

test('workspace keyboard previews restore focus and privacy immediately closes them',async t=>{
 const {api,document,window,db}=await app(t);addMainTask(api,document,'A keyboard task');await settle();api.showTab('tasks');const title=document.querySelector('[data-peek-kind="tasks"]');title.focus();title.dispatchEvent(new window.KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}));assert.equal(document.activeElement.dataset.bench,'peek-close');document.activeElement.click();assert.equal(document.getElementById('benchPeek'),null);assert.equal(document.activeElement,title);api.hub.workbench.peek(title);document.querySelector('[data-hub="privacy"]').click();await settle();assert.equal(document.getElementById('benchPeek'),null);assert.equal(db.calls.length,1);
});

test('workspace lab records attempts, saves privately, restores backups and reuses its Knowledge solution',async t=>{
 const {api,document,db}=await app(t),ticketId=addReportTicket(api,document);await settle();const id=addLabCase(api,document,{ticketId,projectId:api.state().projects[0].id});await settle();assert.ok(document.querySelector('[data-tab="lab"]').classList.contains('active'));document.querySelector('[data-bench="attempt-new"]').click();let f=document.getElementById('benchAttemptForm');fill(f,{title:'Check valuation grouping',action:'Review the assigned valuation area',result:'Assignment missing in QA',outcome:'Passed'});f.dispatchEvent(new document.defaultView.Event('submit',{bubbles:true,cancelable:true}));await settle();
 document.querySelector('[data-bench="case-edit"]').click();f=document.getElementById('benchCaseForm');fill(f,{status:'Solved',solution:'Maintain and verify the approved assignment',cause:'QA configuration missing'});f.dispatchEvent(new document.defaultView.Event('submit',{bubbles:true,cancelable:true}));await settle();document.querySelector('[data-bench="case-knowledge"]').click();await settle();const noteId=api.state().workhub.lab[0].knowledgeId;assert.ok(noteId);assert.equal(api.state().workhub.notes.length,1);assert.match(api.state().workhub.notes[0].testing,/Assignment missing/);document.querySelector('[data-bench="case-knowledge"]').click();await settle();assert.equal(api.state().workhub.notes.length,1);assert.equal(api.state().workhub.notes[0].ticketId,ticketId);assert.equal(api.state().workhub.notes[0].projectId,api.state().projects[0].id);assert.equal(api.parseBackup(JSON.stringify(db.row.document)).workhub.lab[0].attempts[0].outcome,'Passed');
 const second=await app(t,{remote:copy(db.row),login:false});await second.api.loadCloud(sessionUser);second.api.showTab('lab');assert.equal(second.api.state().workhub.lab[0].id,id);assert.equal(second.api.state().workhub.lab[0].knowledgeId,noteId);assert.match(second.document.getElementById('view').textContent,/Maintain and verify/);
});

test('workspace lab requires a verified solution, supports archive/search and clears account-specific view state',async t=>{
 const {api,document,window}=await app(t);const id=addLabCase(api,document);await settle();api.hub.workbench.caseForm(id);let f=document.getElementById('benchCaseForm');fill(f,{status:'Solved'});assert.throws(()=>api.hub.workbench.saveCase(f),/verified solution/);assert.equal(api.state().workhub.lab[0].status,'Investigating');api.closeModal();api.showTab('lab');document.querySelector('[data-bench="case-archive"]').click();await settle();assert.equal(api.state().workhub.lab[0].archived,true);assert.equal(document.querySelector('.bench-case-detail'),null);const view=document.getElementById('benchLabView');view.value='archived';view.dispatchEvent(new window.Event('change',{bubbles:true}));document.querySelector('[data-bench="case-archive"]').click();await settle();assert.equal(api.state().workhub.lab[0].archived,false);let search=document.getElementById('benchLabSearch');search.value='private search';search.dispatchEvent(new window.Event('input',{bubbles:true}));api.cloud.user={id:'22222222-2222-4222-8222-222222222222',email:'second@example.com'};await api.access.load(api.cloud.user);api.showTab('lab');assert.equal(document.getElementById('benchLabSearch').value,'');assert.equal(document.getElementById('benchLabView').value,'active');
});

test('workspace lab validates imported cases and merges independent investigation edits across devices',async t=>{
 const {api,document,window}=await app(t);const id=addLabCase(api,document);await settle();const base=copy(api.payload(api.state()));const invalid=JSON.parse(base);invalid.data.workhub.lab.push(copy(invalid.data.workhub.lab[0]));assert.throws(()=>api.parseBackup(JSON.stringify(invalid)),/troubleshooting case/);invalid.data.workhub.lab.pop();invalid.data.workhub.lab[0].status='Solved';assert.throws(()=>api.parseBackup(JSON.stringify(invalid)),/troubleshooting case/);
 const local=JSON.parse(base),remote=JSON.parse(base);local.data.workhub.lab[0].cause='Checked the valuation area';remote.data.workhub.lab[0].notes='Confirmed with functional owner';const result=window.MMTrackerMerge.merge(JSON.parse(base),local,remote);assert.equal(result.conflicts.length,0);assert.equal(result.data.workhub.lab[0].id,id);assert.equal(result.data.workhub.lab[0].cause,'Checked the valuation area');assert.equal(result.data.workhub.lab[0].notes,'Confirmed with functional owner');api.parseBackup(JSON.stringify({...local,data:result.data}));
});

test('workspace soundscape starts explicitly, mixes locally, stays playing when hidden and stops on logout',async t=>{
 const {api,document,window,db}=await app(t),audio=mockAmbientAudio(window);assert.equal(audio.length,0);document.getElementById('soundscapeSettings').click();assert.equal(audio.length,0);document.querySelector('[data-sound="preset"][data-preset="forest"]').click();assert.equal(api.hub.soundscape.snapshot().mix.forest,65);document.querySelector('[data-sound="play"]').click();await settle();assert.equal(audio.length,1);assert.equal(api.hub.soundscape.snapshot().playing,true);const slider=document.querySelector('[data-sound-level="rain"]');slider.value='28';slider.dispatchEvent(new window.Event('input',{bubbles:true}));assert.equal(api.hub.soundscape.snapshot().mix.rain,28);document.querySelector('[data-sound="mute"]').click();assert.equal(api.hub.soundscape.snapshot().muted,true);assert.equal(audio[0].nodes[0].gain.value,0);api.closeModal();api.showTab('tickets');Object.defineProperty(document,'hidden',{configurable:true,value:true});document.dispatchEvent(new window.Event('visibilitychange'));api.hub.soundscape.tick();assert.equal(api.hub.soundscape.snapshot().playing,true);assert.ok(document.getElementById('soundscapeDock'));
 const second=await app(t,{storage:{'mm-tracker.soundscape.v1':window.localStorage.getItem('mm-tracker.soundscape.v1')}});assert.equal(second.api.hub.soundscape.snapshot().mix.rain,28);assert.equal(second.api.hub.soundscape.snapshot().playing,false);assert.equal(api.payload(api.state()).includes('soundscape'),false);api.cloud.ready=false;api.hub.soundscape.mount();assert.equal(audio[0].state,'closed');assert.equal(document.getElementById('soundscapeDock'),null);assert.equal(db.calls.length,0);
});

test('workspace soundscape can retry unsupported audio and safely cancel a pending audio start',async t=>{
 const {api,window,db}=await app(t);await api.hub.soundscape.start();assert.match(api.hub.soundscape.snapshot().error,/unavailable/);mockAmbientAudio(window);await api.hub.soundscape.start();assert.equal(api.hub.soundscape.snapshot().playing,true);api.hub.soundscape.stop();const audio=mockAmbientAudio(window,{pending:true}),start=api.hub.soundscape.start();api.hub.soundscape.stop();audio[0].finishResume();await start;assert.equal(api.hub.soundscape.snapshot().playing,false);assert.equal(api.hub.soundscape.snapshot().error,'');assert.equal(db.calls.length,0);
});

test('workspace Momo theatre runs three short shows from the menu without writes and fits a phone',async t=>{
 const {api,document,window,db}=await app(t);let now=window.Date.now();window.Date.now=()=>now;Object.defineProperty(window,'innerWidth',{configurable:true,value:375});Object.defineProperty(window,'innerHeight',{configurable:true,value:667});api.hub.life.menu();document.querySelector('[data-momo="theatre"]').click();assert.ok(document.getElementById('momoTheatre'));api.hub.moments.finish();
 for(let i=0;i<3;i++){assert.equal(api.hub.moments.playTheatre(i),true);const stage=document.getElementById('momoTheatre'),first=document.getElementById('momoTheatreCaption').textContent;assert.ok(parseFloat(stage.style.left)>=12);assert.ok(parseFloat(stage.style.left)+parseFloat(stage.style.width)<=363);now+=4500;api.hub.moments.tick();assert.notEqual(document.getElementById('momoTheatreCaption').textContent,first);now+=8000;api.hub.moments.tick();assert.equal(document.getElementById('momoTheatre'),null);}assert.equal(db.calls.length,0);
});

test('workspace Momo respects quiet, focus, reduced motion and local moment switches',async t=>{
 const {api,document,window,db}=await app(t);window.localStorage.setItem('mm-tracker.momo-chatter.v1','quiet');assert.equal(api.hub.moments.deliver(),false);api.hub.moments.settings();const f=document.getElementById('momentsSettingsForm');fill(f,{theatre:false,discoveries:false,visitors:false});f.dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));assert.equal(JSON.parse(window.localStorage.getItem('mm-tracker.momo-moments.v1')).theatre,false);await settle();window.matchMedia=()=>({matches:true});assert.equal(api.hub.moments.playTheatre(0),true);assert.ok(document.querySelector('.moments-static'));assert.equal(document.getElementById('momoTheatre'),null);api.closeModal();window.matchMedia=()=>({matches:false});document.body.classList.add('hub-focus');assert.equal(api.hub.moments.playTheatre(0),false);document.body.classList.remove('hub-focus');assert.equal(api.hub.moments.visitor('bird'),null);assert.equal(db.calls.length,0);
});

test('workspace Momo discoveries use real record links, open the reference and respect snoozed tasks',async t=>{
 const {api,document,window,db}=await app(t),id=addMainTask(api,document,'Review procurement design');await settle();api.mutate(d=>{d.tasks[0].taskType='Project';d.tasks[0].linkId=d.projects[0].id;d.workhub.notes.push({id:'note-discovery',title:'Verified procurement reference',body:'Our checked notes',tags:'',tcodes:'ME21N',configuration:'',errors:'',testing:'',projectId:d.projects[0].id,ticketId:'',itemId:'',updatedAt:new Date().toISOString()});});await settle();const calls=db.calls.length,discovery=api.hub.moments.discoveries()[0];assert.equal(discovery.links[0].id,id);assert.equal(discovery.links[1].id,'note-discovery');assert.equal(api.hub.moments.deliver(),true);document.getElementById('momoDiscovery').click();assert.match(document.getElementById('modalBody').textContent,/Verified procurement reference/);document.querySelector('[data-moment="open-record"][data-kind="notes"]').click();await settle();assert.match(document.getElementById('modalBody').textContent,/Our checked notes/);assert.equal(db.calls.length,calls);
 api.closeModal();api.hub.reminders.editor('tasks',id);const form=document.getElementById('reminderForm');assert.ok(form);form.elements.namedItem('days').value='7';form.elements.namedItem('days').dispatchEvent(new window.Event('input',{bubbles:true}));form.elements.namedItem('hideUntilDue').checked=true;form.dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));await settle();assert.equal(api.hub.moments.discoveries().some(x=>x.links.some(l=>l.kind==='tasks'&&l.id===id)),false);
});

test('workspace visitors meet Momo, change expressions and release the scene when they leave',async t=>{
 const {api,document,window,db}=await app(t);window.Math.random=()=>0;let now=window.Date.now();window.Date.now=()=>now;api.hub.life.scene(null);const pet=document.getElementById('hubPet');pet.style.left='150px';pet.style.top='200px';
 for(const kind of ['butterfly','bird','firefly']){now+=5000;const point=api.hub.moments.visitor(kind);assert.ok(point);assert.equal(api.hub.life.busy(),true);assert.equal(pet.dataset.pose,'visitor-watch');if(kind==='firefly')assert.ok(document.getElementById('momoVisitorProp'));now+=5000;api.hub.moments.tick();assert.equal(pet.dataset.expression,kind==='butterfly'?'surprised':'delighted');api.hub.moments.visitorEnd();assert.equal(api.hub.moments.snapshot().active,null);assert.equal(document.getElementById('momoVisitorProp'),null);}
 now+=5000;await atmosphereChoices({api,document,window},{mode:'morning',visitors:true});document.activeElement?.blur();await settle();assert.equal(api.hub.atmosphere.invite(),true);assert.equal(api.hub.moments.snapshot().active.kind,'visitor');document.dispatchEvent(new window.KeyboardEvent('keydown',{key:'Escape',bubbles:true}));assert.equal(api.hub.moments.snapshot().active,null);assert.equal(document.querySelectorAll('.hub-visitor').length,0);assert.equal(db.calls.length,0);
});

function addExperiment(ctx,caseId,title='Check the assignment',values={}){
 const {api,document}=ctx;api.hub.workbench.attemptForm(caseId);const f=document.getElementById('benchAttemptForm');fill(f,{title,action:'Compare the maintained values',expected:'The values match the approved design',...values});api.hub.workbench.saveAttempt(f);return api.state().workhub.lab.find(c=>c.id===caseId).attempts.at(-1).id;
}
function labCard(document,id){return[...document.querySelectorAll('[data-experiment]')].find(el=>el.dataset.experiment===id);}

test('magnetic lab upgrades historical investigations without inventing connections or losing observations',async t=>{
 const ctx=await app(t),{api,document}=ctx,id=addLabCase(api,document);await settle();addExperiment(ctx,id,'An old experiment',{outcome:'Passed',result:'The retest passed'});await settle();const backup=JSON.parse(api.payload(api.state())),c=backup.data.workhub.lab[0],attempt=c.attempts[0];for(const k of ['process','expected','actual','verification','resolvedAt','position'])delete c[k];for(const k of ['expected','parentId','position'])delete attempt[k];const restored=api.parseBackup(JSON.stringify(backup));assert.equal(restored.workhub.lab[0].attempts[0].result,'The retest passed');assert.equal(restored.workhub.lab[0].attempts[0].parentId,'');assert.equal(restored.workhub.lab[0].expected,'');assert.equal(restored.workhub.lab[0].attempts[0].createdAt,attempt.createdAt);assert.ok(Number.isFinite(restored.workhub.lab[0].position.x));assert.equal(api.hub.workbench.workshop.snapshot().mode,'board');
});

test('magnetic lab maintains process, expected and actual results with a usable notebook and circuit',async t=>{
 const {api,document,db}=await app(t),id=addLabCase(api,document,{process:'Purchase order → goods receipt',expected:'A material document is posted',actual:'Posting stopped with a message'});await settle();assert.ok(document.getElementById('labBoardWorld'));assert.match(document.getElementById('labInspector').textContent,/A material document is posted/);assert.match(document.getElementById('labInspector').textContent,/Posting stopped/);assert.equal(db.row.document.data.workhub.lab[0].process,'Purchase order → goods receipt');const calls=db.calls.length;document.querySelector('[data-workshop="view"][data-value="list"]').click();assert.ok(document.querySelector('.lab-notes-view'));assert.equal(document.getElementById('labBoardWorld'),null);document.querySelector('[data-workshop="view"][data-value="board"]').click();assert.ok(document.getElementById('labBoardWorld'));assert.equal(db.calls.length,calls);assert.equal(api.state().workhub.lab[0].id,id);
});

test('magnetic lab records failures on the ruled-out shelf with sparks and a short Momo reaction',async t=>{
 const ctx=await app(t),{api,document,window,db}=ctx,id=addLabCase(api,document);await settle();const p=addExperiment(ctx,id);await settle();const calls=db.calls.length;document.querySelector('[data-workshop="result"][data-id="'+p+'"]').click();let f=document.getElementById('labResultForm');fill(f,{outcome:'Failed',result:'Still reproduces in QA'});f.dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));await settle();const c=api.state().workhub.lab[0];assert.equal(c.attempts[0].outcome,'Failed');assert.equal(c.attempts[0].parentId,'');assert.ok(document.querySelector('#labBoardWorld [data-experiment="'+p+'"][data-outcome="Failed"]'));assert.ok(document.querySelector('.lab-failed-list [data-experiment="'+p+'"]'));assert.match(document.querySelector('.lab-failed-list').textContent,/Still reproduces in QA/);assert.equal(document.querySelectorAll('.lab-sparks i').length,9);assert.equal(document.getElementById('hubPet').dataset.pose,'lab-cower');assert.equal(document.getElementById('hubPet').dataset.expression,'afraid');assert.equal(db.calls.length,calls+1);
 let now=window.Date.now();window.Date.now=()=>now+2000;api.hub.workbench.tick();assert.equal(document.getElementById('hubPet').dataset.pose,'lab-peek');window.Date.now=()=>now+5000;api.hub.workbench.tick();assert.equal(api.hub.workbench.workshop.snapshot().reaction,null);assert.equal(document.querySelector('.lab-sparks'),null);assert.equal(db.calls.length,calls+1);
});

test('magnetic lab successes snap into free spaces and power a branching investigation without overlap',async t=>{
 const ctx=await app(t),{api,document}=ctx,id=addLabCase(api,document);await settle();const one=addExperiment(ctx,id,'First test');await settle();const two=addExperiment(ctx,id,'Second test');await settle();const ws=api.hub.workbench.workshop;ws.recordResult(id,one,'Passed','Verified first result');await settle();ws.recordResult(id,two,'Passed','Verified second result');await settle();let c=api.state().workhub.lab[0];assert.equal(c.attempts[0].parentId,'@issue');assert.equal(c.attempts[0].position.x,c.position.x+272+48);assert.notDeepEqual(copy(c.attempts[0].position),copy(c.attempts[1].position));assert.equal(document.querySelectorAll('[data-wire-state="powered"]').length,2);assert.equal(ws.connected(id,one),true);ws.connect(id,two,one);await settle();c=api.state().workhub.lab[0];assert.equal(c.attempts[1].parentId,one);assert.equal(ws.connected(id,two),true);assert.equal(document.querySelectorAll('[data-wire-state="powered"]').length,2);assert.throws(()=>ws.connect(id,one,two),/without creating a loop/);
});

test('magnetic lab disconnects downstream wires when a source fails and preserves every experiment',async t=>{
 const ctx=await app(t),{api,document}=ctx,id=addLabCase(api,document);await settle();const one=addExperiment(ctx,id,'First',{outcome:'Passed',result:'First passed'});await settle();const two=addExperiment(ctx,id,'Second',{outcome:'Passed',result:'Second passed'});await settle();const three=addExperiment(ctx,id,'Third',{outcome:'Passed',result:'Third passed'});await settle();const ws=api.hub.workbench.workshop;ws.connect(id,two,one,false);await settle();ws.connect(id,three,two,false);await settle();ws.recordResult(id,one,'Failed','Retest disproved the first assumption');await settle();const c=api.state().workhub.lab[0];assert.equal(c.attempts.length,3);assert.equal(c.attempts[1].parentId,'');assert.equal(c.attempts[2].parentId,two);assert.equal(ws.connected(id,three),false);assert.equal(document.querySelectorAll('[data-wire-state="powered"]').length,0);assert.ok(document.querySelector('[data-wire-state="waiting"]'));api.validate(api.state());
});

test('magnetic lab keeps inconclusive connections dotted and refuses failed sources and invalid imports',async t=>{
 const ctx=await app(t),{api,document}=ctx,id=addLabCase(api,document);await settle();const one=addExperiment(ctx,id,'An uncertain test');await settle();const two=addExperiment(ctx,id,'A second test');await settle();const ws=api.hub.workbench.workshop;ws.recordResult(id,one,'Inconclusive','Result differs between runs');await settle();assert.ok(document.querySelector('[data-wire-state="uncertain"]'));assert.equal(ws.connected(id,one),false);ws.recordResult(id,two,'Passed','Second retest passed');await settle();assert.throws(()=>ws.connect(id,two,one),/successful source/);const invalid=JSON.parse(api.payload(api.state()));invalid.data.workhub.lab[0].attempts[0].parentId=two;invalid.data.workhub.lab[0].attempts[1].parentId=one;assert.throws(()=>api.parseBackup(JSON.stringify(invalid)),/successful source|loop/);invalid.data.workhub.lab[0].attempts[0].position.x=-1;assert.throws(()=>api.parseBackup(JSON.stringify(invalid)),/card positions|connections/);
});

test('magnetic lab drag previews are local, snap once on release and cancel without writes',async t=>{
 const ctx=await app(t),{api,document,window,db}=ctx,id=addLabCase(api,document);await settle();const p=addExperiment(ctx,id,'A draggable test',{outcome:'Passed',result:'Verified result'});await settle();api.mutate(d=>{const r=d.workhub.lab[0].attempts[0];r.parentId='';r.position={x:700,y:450};});await settle();let h=document.querySelector('[data-lab-drag="'+p+'"]'),calls=db.calls.length;pointer(window,h,'pointerdown',100,100);pointer(window,document,'pointermove',-264,-190);assert.equal(api.hub.workbench.workshop.snapshot().dragging,true);assert.equal(db.calls.length,calls);assert.equal(labCard(document,p).dataset.magnetic,'true');pointer(window,document,'pointerup',-264,-190);await settle();assert.equal(db.calls.length,calls+1);assert.equal(api.state().workhub.lab[0].attempts[0].parentId,'@issue');assert.equal(api.state().workhub.lab[0].attempts[0].position.x,374);assert.equal(document.body.classList.contains('lab-drag-active'),false);
 h=document.querySelector('[data-lab-drag="'+p+'"]');const before=copy(api.state().workhub.lab[0].attempts[0].position);calls=db.calls.length;pointer(window,h,'pointerdown',100,100);pointer(window,document,'pointermove',220,260);pointer(window,document,'pointercancel',220,260);await settle();assert.deepEqual(copy(api.state().workhub.lab[0].attempts[0].position),before);assert.equal(db.calls.length,calls);assert.equal(api.hub.workbench.workshop.snapshot().dragging,false);
});

test('magnetic lab keyboard movement commits once and Escape restores the original card',async t=>{
 const ctx=await app(t),{api,document,window,db}=ctx,id=addLabCase(api,document);await settle();const p=addExperiment(ctx,id);await settle();let h=document.querySelector('[data-lab-drag="'+p+'"]'),before=copy(api.state().workhub.lab[0].attempts[0].position),calls=db.calls.length;const key=(el,k)=>el.dispatchEvent(new window.KeyboardEvent('keydown',{key:k,bubbles:true,cancelable:true}));h.focus();key(h,'Enter');key(h,'ArrowRight');key(h,'ArrowDown');assert.equal(db.calls.length,calls);key(h,'Escape');assert.deepEqual(copy(api.state().workhub.lab[0].attempts[0].position),before);key(h,'Enter');key(h,'ArrowRight');key(h,'Enter');await settle();assert.equal(db.calls.length,calls+1);assert.equal(api.state().workhub.lab[0].attempts[0].position.x,before.x+12);assert.equal(document.activeElement.dataset.labDrag,p);
});

test('magnetic lab phone controls switch views, zoom locally and connect without dragging',async t=>{
 const ctx=await app(t),{api,document,window,db}=ctx;Object.defineProperty(window,'innerWidth',{configurable:true,value:375});Object.defineProperty(window,'innerHeight',{configurable:true,value:667});const id=addLabCase(api,document);await settle();const p=addExperiment(ctx,id,'Phone experiment',{outcome:'Passed',result:'Verified'});await settle();assert.ok(document.getElementById('labBoardScroll').scrollLeft>0);assert.match(document.querySelector('#labInspector > h3').textContent,/Phone experiment/);const calls=db.calls.length;document.querySelector('[data-workshop="zoom-out"]').click();assert.equal(api.hub.workbench.workshop.snapshot().zoom,.9);assert.equal(document.getElementById('labZoomValue').textContent,'90%');document.querySelector('[data-workshop="view"][data-value="list"]').click();assert.ok(document.querySelector('.lab-stacked-card'));assert.equal(db.calls.length,calls);document.querySelector('[data-workshop="connect"][data-id="'+p+'"]').click();let f=document.getElementById('labConnectForm');f.elements.namedItem('parentId').value='';f.dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));await settle();assert.equal(api.state().workhub.lab[0].attempts[0].parentId,'');assert.equal(db.calls.length,calls+1);assert.equal(api.hub.workbench.workshop.snapshot().mode,'list');
 const prefs=window.localStorage.getItem('mm-tracker.lab-workshop.v1'),other=await app(t,{storage:{'mm-tracker.lab-workshop.v1':prefs}});assert.equal(other.api.hub.workbench.workshop.snapshot().zoom,.9);assert.equal(other.api.hub.workbench.workshop.snapshot().mode,'list');
});

test('magnetic lab resolution reviews evidence and atomically creates one linked Knowledge note',async t=>{
 const ctx=await app(t),{api,document,window,db}=ctx,id=addLabCase(api,document,{process:'Invoice verification',expected:'Invoice is accepted',actual:'Invoice is blocked'});await settle();const fail=addExperiment(ctx,id,'Initial idea',{outcome:'Failed',result:'The message remained'});await settle();addExperiment(ctx,id,'Verified approach',{outcome:'Passed',result:'Retest passed'});await settle();const calls=db.calls.length;document.querySelector('[data-workshop="resolve"]').click();let f=document.getElementById('labResolveForm');assert.match(f.textContent,/The message remained|1 failed attempts/);assert.throws(()=>api.hub.workbench.workshop.saveResolution(f),/confirm your review/);assert.equal(db.calls.length,calls);fill(f,{cause:'Incorrect maintained value',solution:'Corrected and retested the approved value',verification:'Original and exception scenarios passed',reviewed:true});f.dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));await settle();assert.equal(db.calls.length,calls+1);let c=api.state().workhub.lab[0],n=api.state().workhub.notes[0];assert.equal(c.status,'Solved');assert.equal(n.labCaseId,id);assert.equal(n.id,c.knowledgeId);assert.match(n.body,/Invoice verification/);assert.match(n.body,/Invoice is blocked/);assert.match(n.body,/Original and exception scenarios passed/);assert.match(n.testing,/The message remained/);assert.ok(c.resolvedAt);assert.equal(c.attempts.find(p=>p.id===fail).outcome,'Failed');assert.equal(db.row.document.data.workhub.notes[0].id,c.knowledgeId);assert.ok(document.querySelector('.lab-verified-banner'));
 document.querySelector('[data-bench="case-knowledge"]').click();await settle();assert.equal(api.state().workhub.notes.length,1);assert.equal(api.state().workhub.notes[0].id,n.id);document.querySelector('[data-bench="open"][data-kind="notes"]').click();await settle();assert.ok(document.querySelector('[data-bench="open"][data-kind="lab"]'));document.querySelector('[data-bench="open"][data-kind="lab"]').click();assert.ok(document.querySelector('.lab-workshop'));
 const other=await app(t,{remote:copy(db.row),login:false});await other.api.loadCloud(sessionUser);other.api.showTab('lab');assert.deepEqual(copy(other.api.state().workhub.lab[0].attempts),copy(c.attempts));assert.equal(other.api.state().workhub.notes[0].labCaseId,id);
});

test('magnetic lab reopens safely and preserves the Knowledge backlink through manual note edits',async t=>{
 const {api,document,window}=await app(t),id=addLabCase(api,document,{status:'Solved',solution:'A verified fix'});await settle();const note=copy(api.state().workhub.notes[0]);assert.ok(note.labCaseId);assert.throws(()=>api.hub.workbench.attemptForm(id),/Reopen/);document.querySelector('[data-workshop="reopen"]').click();await settle();assert.equal(api.state().workhub.lab[0].status,'Investigating');assert.deepEqual(copy(api.state().workhub.notes[0]),note);await api.hub.handle({dataset:{hub:'note-edit',id:note.id}});let f=document.getElementById('hubNote');f.elements.namedItem('tags').value='Reviewed by consultant';f.dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));await settle();assert.equal(api.state().workhub.notes[0].labCaseId,id);assert.equal(api.state().workhub.notes[0].tags,'Reviewed by consultant');
});

test('magnetic lab deletes cases with confirmation, preserves Knowledge and restores them through Undo',async t=>{
 const {api,document,window,db}=await app(t),id=addLabCase(api,document,{status:'Solved',solution:'A verified answer'});await settle();const before=copy(api.state().workhub.lab[0]),note=copy(api.state().workhub.notes[0]),calls=db.calls.length;window.confirm=()=>false;document.querySelector('[data-workshop="delete-case"]').click();await settle();assert.equal(api.state().workhub.lab.length,1);assert.equal(db.calls.length,calls);window.confirm=()=>true;document.querySelector('[data-workshop="delete-case"]').click();await settle();assert.equal(api.state().workhub.lab.length,0);assert.deepEqual(copy(api.state().workhub.notes[0]),note);assert.equal(db.calls.length,calls+1);assert.ok(document.getElementById('labUndo'));api.showTab('knowledge');document.getElementById('labUndo').click();await settle();assert.deepEqual(copy(api.state().workhub.lab[0]),before);assert.equal(api.state().workhub.lab[0].id,id);assert.equal(document.getElementById('labUndo'),null);assert.equal(db.calls.length,calls+2);assert.ok(document.querySelector('.lab-workshop'));assert.equal(api.hub.workbench.workshop.restore(),false);
});

test('magnetic lab deletes experiments and restores their connections and order with Undo',async t=>{
 const ctx=await app(t),{api,document,db}=ctx,id=addLabCase(api,document);await settle();const a=addExperiment(ctx,id,'First',{outcome:'Passed',result:'First verified'});await settle();const b=addExperiment(ctx,id,'Second',{outcome:'Passed',result:'Second verified'});await settle();const ws=api.hub.workbench.workshop;ws.connect(id,b,a,false);await settle();const before=copy(api.state().workhub.lab[0]),calls=db.calls.length;document.querySelector('[data-workshop="inspect"][data-id="'+a+'"]').click();document.querySelector('#labInspector [data-workshop="delete-attempt"]').click();await settle();assert.equal(api.state().workhub.lab[0].attempts.length,1);assert.equal(api.state().workhub.lab[0].attempts[0].parentId,'');assert.equal(db.calls.length,calls+1);document.getElementById('labUndo').click();await settle();assert.deepEqual(copy(api.state().workhub.lab[0]),before);assert.equal(ws.connected(id,b),true);assert.equal(db.calls.length,calls+2);
});

test('magnetic lab deletion reopens solved work and never replaces the published Knowledge snapshot',async t=>{
 const ctx=await app(t),{api,document}=ctx,id=addLabCase(api,document);await settle();const p=addExperiment(ctx,id,'Fix',{outcome:'Passed',result:'Confirmed'});await settle();api.hub.workbench.caseForm(id);let f=document.getElementById('benchCaseForm');fill(f,{status:'Solved',solution:'Verified solution'});api.hub.workbench.saveCase(f);await settle();const note=copy(api.state().workhub.notes[0]);api.hub.workbench.workshop.remove(id,p);await settle();assert.equal(api.state().workhub.lab[0].status,'Investigating');assert.deepEqual(copy(api.state().workhub.notes[0]),note);api.hub.workbench.workshop.restore();await settle();assert.equal(api.state().workhub.lab[0].status,'Solved');assert.deepEqual(copy(api.state().workhub.notes[0]),note);
});

test('magnetic lab Undo is account-scoped and a cancelled deletion preserves the previous Undo',async t=>{
 const ctx=await app(t),{api,document,window}=ctx,id=addLabCase(api,document);await settle();const a=addExperiment(ctx,id,'First');await settle();const b=addExperiment(ctx,id,'Second');await settle();const ws=api.hub.workbench.workshop;ws.remove(id,a);await settle();window.confirm=()=>false;assert.equal(await ws.remove(id,b),false);assert.equal(ws.snapshot().canUndo,true);ws.restore();await settle();assert.ok(api.state().workhub.lab[0].attempts.some(p=>p.id===a));window.confirm=()=>true;ws.remove(id,a);await settle();api.cloud.user={id:'22222222-2222-4222-8222-222222222222',email:'other@example.com'};api.showTab('lab');assert.equal(ws.snapshot().canUndo,false);assert.equal(document.getElementById('labUndo'),null);assert.equal(ws.restore(),false);
});

test('magnetic lab retries keep failed evidence and motion/privacy settings suppress visual reactions',async t=>{
 const ctx=await app(t,{styles:true}),{api,document,window,db}=ctx,id=addLabCase(api,document);await settle();const p=addExperiment(ctx,id,'A failed approach',{outcome:'Failed',result:'Observed the same error'});await settle();document.querySelector('.lab-failed-list [data-workshop="retry"]').click();const f=document.getElementById('benchAttemptForm');assert.match(f.elements.namedItem('title').value,/Another approach/);assert.equal(f.elements.namedItem('result').value,'');api.hub.workbench.saveAttempt(f);await settle();assert.equal(api.state().workhub.lab[0].attempts.length,2);assert.equal(api.state().workhub.lab[0].attempts[0].result,'Observed the same error');const next=api.state().workhub.lab[0].attempts[1].id;window.matchMedia=()=>({matches:true});api.hub.workbench.workshop.recordResult(id,next,'Failed','Second idea did not resolve it');await settle();assert.equal(document.querySelectorAll('.lab-sparks').length,0);assert.equal(document.getElementById('hubPet').dataset.pose,'idle');const calls=db.calls.length;document.querySelector('[data-hub="privacy"]').click();await settle();assert.equal(api.hub.workbench.workshop.snapshot().reaction,null);api.hub.workbench.workshop.feedback(id,'failed',p);assert.equal(api.hub.workbench.workshop.snapshot().reaction,null);assert.equal(db.calls.length,calls);
});

test('magnetic lab cancels a drag if another render replaces its records and preserves cloud data',async t=>{
 const ctx=await app(t),{api,document,window,db}=ctx,id=addLabCase(api,document);await settle();const p=addExperiment(ctx,id);await settle();const h=document.querySelector('[data-lab-drag="'+p+'"]'),before=copy(api.state().workhub.lab[0].attempts[0].position),calls=db.calls.length;pointer(window,h,'pointerdown',100,100);pointer(window,document,'pointermove',230,230);api.showTab('tickets');pointer(window,document,'pointerup',230,230);await settle();assert.equal(api.hub.workbench.workshop.snapshot().dragging,false);assert.deepEqual(copy(api.state().workhub.lab[0].attempts[0].position),before);assert.equal(db.calls.length,calls);
});

test('magnetic lab Undo keeps later edits and avoids restoring a connection that would create a loop',async t=>{
 const ctx=await app(t),{api,document}=ctx,id=addLabCase(api,document);await settle();const a=addExperiment(ctx,id,'First',{outcome:'Passed',result:'First verified'});await settle();const b=addExperiment(ctx,id,'Second',{outcome:'Passed',result:'Second verified'});await settle();const c=addExperiment(ctx,id,'Third',{outcome:'Passed',result:'Third verified'});await settle();const ws=api.hub.workbench.workshop;ws.connect(id,a,b,false);await settle();ws.connect(id,c,a,false);await settle();ws.remove(id,a);await settle();ws.connect(id,b,c,false);await settle();ws.restore();await settle();const record=api.state().workhub.lab[0];assert.equal(record.attempts.find(p=>p.id===a).parentId,b);assert.equal(record.attempts.find(p=>p.id===b).parentId,c);assert.equal(record.attempts.find(p=>p.id===c).parentId,'');api.validate(api.state());
});

async function addProjectDeliverable(ctx,itemRef='MM-42'){const {api,document}=ctx;api.editRecord('specs');let f=document.getElementById('editForm');fill(f,{description:'Prepare purchasing design',itemId:itemRef});api.saveEdit(f);await settle();const item=api.state().specs.at(-1);api.editSubItem(item.id);f=document.getElementById('subItemForm');fill(f,{title:'Review release strategy',remarks:'Check the approver matrix'});api.saveSubItem(f);await settle();return{itemId:item.id,subItemId:api.state().specs.at(-1).subItems[0].id,projectId:item.projectId};}

test('card drops keep the same canvas and card nodes, including a newly powered connection',async t=>{
 const ctx=await app(t,{styles:true}),{api,document,window,db}=ctx,id=addLabCase(api,document);await settle();const p=addExperiment(ctx,id,'Stable canvas',{outcome:'Passed',result:'Confirmed'});await settle();api.mutate(d=>{Object.assign(d.workhub.lab[0].attempts[0],{parentId:'',position:{x:700,y:450}});});await settle();const world=document.getElementById('labBoardWorld'),card=labCard(document,p),sc=document.getElementById('labBoardScroll'),before=db.calls.length;pointer(window,card.querySelector('[data-lab-drag]'),'pointerdown',100,100);pointer(window,document,'pointermove',-264,-190);pointer(window,document,'pointerup',-264,-190);await settle();assert.equal(document.getElementById('labBoardWorld'),world);assert.equal(document.getElementById('labBoardScroll'),sc);assert.equal(labCard(document,p),card);assert.match(card.querySelector('[data-workshop="connect"]').textContent,/Connected/);assert.match(document.querySelector('.lab-workspace-count').textContent,/1 powered/);assert.equal(window.getComputedStyle(document.querySelector('.lab-workshop')).animation,'none');assert.equal(db.calls.length,before+1);
});

test('failed magnets repel and all released cards settle without overlapping their neighbours',async t=>{
 const ctx=await app(t),{api,document,window}=ctx,id=addLabCase(api,document);await settle();const one=addExperiment(ctx,id,'Failed magnet',{outcome:'Failed',result:'Observed failure'});await settle();const two=addExperiment(ctx,id,'Other magnet');await settle();api.mutate(d=>{d.workhub.lab[0].attempts[0].position={x:700,y:450};d.workhub.lab[0].attempts[1].position={x:410,y:100};});await settle();const h=labCard(document,one).querySelector('[data-lab-drag]');pointer(window,h,'pointerdown',100,100);pointer(window,document,'pointermove',-110,-170);assert.equal(labCard(document,one).dataset.repelling,'true');assert.equal(labCard(document,one).dataset.magnetic,'false');pointer(window,document,'pointerup',-110,-170);await settle();const [a,b]=api.state().workhub.lab[0].attempts;assert.equal(a.parentId,'');assert.ok(a.position.x+264<=b.position.x||b.position.x+264<=a.position.x||a.position.y+264<=b.position.y||b.position.y+264<=a.position.y);
});

test('failure effects sit above the viewport instead of inside clipped cards and clean up',async t=>{
 const ctx=await app(t),{api,document,window}=ctx,id=addLabCase(api,document);await settle();const p=addExperiment(ctx,id);await settle();const ws=api.hub.workbench.workshop;ws.recordResult(id,p,'Failed','Negative test');await settle();const fx=document.querySelector('.lab-screen-effects');assert.equal(fx.parentElement,document.body);assert.equal(fx.querySelectorAll('i').length,9);assert.equal(fx.querySelectorAll('.lab-smoke').length,3);assert.ok(Number.parseFloat(fx.style.top)>0);let now=window.Date.now();window.Date.now=()=>now+5000;ws.tick();assert.equal(document.querySelector('.lab-screen-effects'),null);
});

test('named colour combinations and patterns persist privately and survive theme import and backup',async t=>{
 const ctx=await app(t),{api,document,window,db}=ctx;api.showTab('studio');let f=document.getElementById('hubTheme');document.querySelector('[data-theme-choice="custom"]').click();fill(f,{accent:'#9671cd','color-page':'#eee4fb','color-surface':'#fffaf4','color-text':'#392345','color-secondary':'#a4c6a1',background:'honeycomb'});f.elements.namedItem('color-page').dispatchEvent(new window.Event('input',{bubbles:true}));assert.equal(db.calls.length,0);assert.equal(document.body.style.getPropertyValue('--hub-bg'),'#eee4fb');document.getElementById('workspacePaletteName').value='My soft desk';document.querySelector('[data-hub="palette-save"]').click();await settle();const p=api.state().workhub.preferences;assert.equal(p.palettes.length,1);assert.equal(p.palettes[0].name,'My soft desk');assert.equal(p.background,'honeycomb');assert.equal(Object.keys(p).some(k=>k.startsWith('color-')),false);assert.equal(db.row.document.data.workhub.preferences.colors.surface,'#fffaf4');document.querySelector('[data-theme-choice="forest"]').click();f=document.getElementById('hubTheme');api.hub.submit(f);await settle();assert.equal(document.body.style.getPropertyValue('--hub-bg'),'');document.getElementById('workspacePalette').value=p.palettes[0].id;document.querySelector('[data-hub="palette-load"]').click();await settle();assert.equal(api.state().workhub.preferences.theme,'custom');assert.equal(document.body.style.getPropertyValue('--hub-bg'),'#eee4fb');assert.equal(api.parseBackup(api.payload(api.state())).workhub.preferences.palettes[0].colors.text,'#392345');const saved=copy(api.state().workhub.preferences);await api.hub.importTheme({size:2000,text:async()=>JSON.stringify({app:'mm-tracker-theme',version:1,preferences:saved})});await settle();assert.deepEqual(copy(api.state().workhub.preferences.palettes),saved.palettes);const reloaded=await app(t,{remote:copy(db.row),login:false});await reloaded.api.loadCloud(sessionUser);await settle();assert.equal(reloaded.document.body.style.getPropertyValue('--hub-bg'),'#eee4fb');
});

test('project and sub-item status changes capture dates, manual history and editable corrections',async t=>{
 const ctx=await app(t),{api,document,window,db}=ctx,{itemId,subItemId}=await addProjectDeliverable(ctx),get=()=>api.state().specs.find(p=>p.id===itemId);assert.match(get().statusDate,/^\d{4}-\d{2}-\d{2}$/);assert.equal(get().statusHistory.length,1);assert.equal(get().subItems[0].statusHistory.length,1);api.closeModal();api.hub.workbench.changeStatus('specs',itemId,'','Completed','2026-10-11');await settle();assert.equal(get().statusDate,'2026-10-11');assert.equal(get().statusHistory.at(-1).status,'Completed');assert.equal(get().statusHistory.length,2);api.hub.workbench.changeStatus('specSub',subItemId,itemId,'Completed','2026-10-12');await settle();assert.equal(get().subItems[0].statusDate,'2026-10-12');api.editRecord('specs',itemId);await settle();let f=document.getElementById('editForm');assert.equal(f.elements.namedItem('statusDate').value,'2026-10-11');f.elements.namedItem('description').value='Updated description';api.saveEdit(f);await settle();assert.equal(get().statusHistory.length,2);api.showProjectItems();document.querySelector('[data-project-status-date="'+itemId+'"]').click();f=document.getElementById('projectStatusDateForm');f.elements.namedItem('statusDate').value='2026-10-10';f.dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));await settle();assert.equal(get().statusHistory.length,2);assert.equal(get().statusHistory.at(-1).date,'2026-10-10');api.editSubItem(itemId,subItemId);await settle();f=document.getElementById('subItemForm');fill(f,{status:'Blocked',statusDate:'2026-10-09'});f.elements.namedItem('statusDate').dispatchEvent(new window.Event('change',{bubbles:true}));api.saveSubItem(f);await settle();assert.equal(get().subItems[0].statusDate,'2026-10-09');assert.equal(get().subItems[0].statusHistory.length,3);assert.equal(db.row.document.data.specs[0].subItems[0].statusDate,'2026-10-09');assert.equal(api.parseBackup(api.payload(api.state())).specs[0].statusHistory.length,2);
});

test('legacy items keep unknown dates blank, every new transition captures today and restores add no history',async t=>{
 const ctx=await app(t),{api,document,window}=ctx,{itemId}=await addProjectDeliverable(ctx),legacy=copy(api.state());for(const r of [legacy.specs[0],...legacy.specs[0].subItems]){delete r.statusDate;delete r.statusHistory;}const imported=api.parseBackup(JSON.stringify({app:'mm-ticket-tracker',version:9,data:legacy}));assert.equal(imported.specs[0].statusDate,'');assert.equal(imported.specs[0].statusHistory.length,0);const before=copy(api.state());window.WorkHubProjectDates.prepare(imported,before,'2026-10-17',true);assert.equal(imported.specs[0].statusHistory.length,0);api.hub.workbench.changeStatus('specs',itemId,'','Completed','2026-10-01');await settle();api.editRecord('specs',itemId);await settle();const f=document.getElementById('editForm');f.elements.namedItem('status').value='Not yet Started';f.elements.namedItem('status').dispatchEvent(new window.Event('change',{bubbles:true}));assert.notEqual(f.elements.namedItem('statusDate').value,'2026-10-01');api.saveEdit(f);await settle();assert.notEqual(api.state().specs[0].statusDate,'2026-10-01');assert.equal(api.state().specs[0].statusHistory.length,3);const bad=copy(api.state());bad.specs[0].statusDate='2026-02-30';assert.throws(()=>api.validate(bad),/status dates/);
});

test('sub-item Track time preserves context through recovery, pause and saving to Schedule and Projects',async t=>{
 const ctx=await app(t),{api,document,window,db}=ctx,{itemId,subItemId,projectId}=await addProjectDeliverable(ctx);api.openSubItems(itemId);await settle();const track=document.querySelector('[data-hub="timer-new"][data-subitem="'+subItemId+'"]');assert.ok(track);track.click();await settle();let f=document.getElementById('hubTimerStart');assert.equal(f.elements.namedItem('linkId').value,projectId);assert.equal(f.elements.namedItem('itemId').value,itemId);assert.equal(f.elements.namedItem('subItemId').value,subItemId);api.hub.submit(f);let clock=window.Date.now();window.Date.now=()=>clock+90000;const timer=api.hub.timer();assert.equal(timer.title,'Review release strategy');assert.equal(timer.itemId,itemId);assert.match(document.getElementById('hubTimerBar').textContent,/Prepare purchasing design/);const storage=Object.fromEntries(Object.keys(window.localStorage).map(k=>[k,window.localStorage.getItem(k)])),recovered=await app(t,{storage,remote:copy(db.row),login:false});await recovered.api.loadCloud(sessionUser);await settle();assert.equal(recovered.api.hub.timer().subItemId,subItemId);timer.started='2026-10-16T01:00:00.000Z';timer.runningSince=null;timer.segments=[{start:'2026-10-16T01:00:00.000Z',end:'2026-10-16T01:02:00.000Z'}];window.localStorage.setItem('mm-tracker.timer.v1:'+api.cloud.user.id,JSON.stringify(timer));api.hub.finishTimer();await settle();assert.equal(api.hub.timer(),null);const session=api.state().workhub.sessions[0];assert.equal(session.seconds,120);assert.equal(session.itemId,itemId);assert.equal(session.subItemId,subItemId);assert.equal(session.scheduled,true);assert.equal(api.state().projectPlans.length,0);assert.equal(api.state().schedule.length,0);const actual=window.WorkHubScheduleEngine.day(api.state(),'2026-10-16')[0];assert.equal(actual.subItemId,subItemId);assert.equal(actual.title,'Review release strategy');assert.equal(actual.itemTitle,'Prepare purchasing design');api.openSubItems(itemId);assert.match(document.querySelector('.subitem-time-summary').textContent,/0h 2m/);assert.equal(db.row.document.data.workhub.sessions[0].subItemId,subItemId);
});

test('project timer selectors reset dependent sub-items and reject mismatched links',async t=>{
 const ctx=await app(t),{api,document,window}=ctx,{itemId,subItemId,projectId}=await addProjectDeliverable(ctx);api.closeModal();await hubAction(api,'timer-new',{kind:'project',id:projectId,item:itemId,subitem:subItemId});const f=document.getElementById('hubTimerStart');f.elements.namedItem('itemId').value='';f.elements.namedItem('itemId').dispatchEvent(new window.Event('change',{bubbles:true}));assert.equal(f.elements.namedItem('subItemId').value,'');assert.throws(()=>api.hub.startTimer({kind:'project',linkId:projectId,itemId:'wrong',subItemId}),/belonging to this project/);assert.equal(api.hub.timer(),null);assert.throws(()=>api.hub.startTimer({kind:'project',linkId:projectId,itemId,subItemId:'wrong'}),/belonging to this project/);
});

test('Momo performs local articulated gestures randomly and stops them while editing or motion is disabled',async t=>{
 const {api,document,window,db}=await app(t,{storage:{'mm-tracker.momo-chatter.v1':'quiet'}}),life=api.hub.life,pet=document.getElementById('hubPet');assert.ok(pet.querySelector('.momo-face .momo-mouth-yawn'));assert.equal(life.gesture('sit'),true);assert.equal(pet.dataset.pose,'idle-sit');assert.equal(pet.dataset.chairPhase,'unfold');assert.ok(pet.querySelector('.momo-folding-chair'));assert.equal(life.busy(),true);let now=window.Date.now();window.Date.now=()=>now+16000;life.tick();assert.equal(life.gestureState(),null);assert.equal(pet.hasAttribute('data-chair-phase'),false);assert.equal(life.gesture('yawn'),true);api.showTab('knowledge');document.getElementById('hubSearch').focus();life.tick();assert.equal(life.gestureState(),null);document.getElementById('hubSearch').blur();window.Date.now=()=>now+120000;life.tick();assert.ok(life.gestureState());window.matchMedia=()=>({matches:true});life.tick();assert.equal(life.gestureState(),null);assert.equal(life.gesture('wave'),false);assert.equal(db.calls.length,0);
});

test('the scenery has separate cloud layers, moving celestial orbits and a compact phone window without uploads',async t=>{
 const {api,document,window,db}=await app(t,{styles:true});Object.defineProperty(window,'innerWidth',{value:375,configurable:true});api.hub.atmosphere.sync();const pocket=document.getElementById('hubAtmospherePocket');assert.ok(pocket);assert.ok(pocket.querySelector('.ambient-cloud-front'));assert.ok(pocket.querySelector('.ambient-cloud-back'));assert.ok(pocket.querySelector('.ambient-solar-orbit'));assert.ok(pocket.querySelector('.ambient-lunar-orbit'));assert.match(document.body.style.getPropertyValue('--ambient-sun-x'),/px$/);assert.ok(pocket.getAttribute('aria-label'));assert.equal(db.calls.length,0);document.querySelector('[data-hub="presentation"]').click();await settle();api.hub.atmosphere.sync();assert.equal(pocket.hidden,true);assert.equal(db.calls.length,0);
});

async function leaveEditor(ctx,kind='annual-leave',{date='2026-10-20',time='09:00',createNew=true}={}){const {api,document,window}=ctx;api.openRangeEditor(date,time,'',createNew);let f=document.getElementById('scheduleForm');f.elements.namedItem('kind').value=kind;f.elements.namedItem('kind').dispatchEvent(new window.Event('change',{bubbles:true}));await settle();return document.getElementById('scheduleForm');}

test('sun and moon are mutually exclusive and their movement respects scenery motion settings',async t=>{
 const ctx=await app(t,{styles:true}),{api,document,window,db}=ctx;await atmosphereChoices(ctx,{mode:'night',visitors:false});let scene=document.getElementById('hubAtmospherePocket');assert.equal(window.getComputedStyle(scene.querySelector('.ambient-solar-orbit')).display,'none');assert.equal(window.getComputedStyle(scene.querySelector('.ambient-lunar-orbit')).display,'block');assert.match(window.getComputedStyle(scene.querySelector('.ambient-moon')).animation,/ambient-moon-bob/);await atmosphereChoices(ctx,{mode:'morning'});scene=document.getElementById('hubAtmospherePocket');assert.notEqual(window.getComputedStyle(scene.querySelector('.ambient-solar-orbit')).display,'none');assert.equal(window.getComputedStyle(scene.querySelector('.ambient-lunar-orbit')).display,'none');assert.match(window.getComputedStyle(scene.querySelector('.ambient-sun')).animation,/ambient-orb-bob/);assert.equal(window.getComputedStyle(scene.querySelector('.ambient-sun-rays')).animationDuration,'26s');assert.equal(db.calls.length,0);
});

test('Annual Leave saves a precise multi-day booking, handover, approval and readable report without project time',async t=>{
 const ctx=await app(t),{api,document,window,db}=ctx;let f=await leaveEditor(ctx);fill(f,{endDate:'2026-10-21',leaveStatus:'Approved',leaveContact:'Cover colleague',leaveReference:'AL-42',text:'Handover notes'});f.elements.namedItem('leavePortion').value='morning';f.elements.namedItem('leavePortion').dispatchEvent(new window.Event('change',{bubbles:true}));assert.equal(f.elements.namedItem('time').value,'09:00');assert.equal(f.elements.namedItem('endTime').value,'13:00');f.querySelector('[data-action="booking-duration"][data-minutes="45"]').click();await settle();assert.equal(f.elements.namedItem('leavePortion').value,'custom');assert.equal(f.elements.namedItem('endTime').value,'09:45');f.elements.namedItem('leavePortion').value='morning';f.elements.namedItem('leavePortion').dispatchEvent(new window.Event('change',{bubbles:true}));api.saveRange(f);await settle();assert.equal(api.state().schedule.length,8);assert.equal(api.state().projectPlans.length,0);assert.ok(api.state().schedule.every(s=>s.kind==='annual-leave'&&s.leave.status==='Approved'&&!s.planId&&!s.linkId));const slot=api.state().schedule[0];assert.equal(slot.leave.contact,'Cover colleague');assert.equal(api.hub.workbench.scheduleKind(slot),'annual-leave');api.viewBooking('2026-10-20','09:00');assert.match(document.getElementById('modalBody').textContent,/Annual Leave/);assert.match(document.getElementById('modalBody').textContent,/Cover colleague/);assert.equal(document.getElementById('scheduleForm'),null);api.openRangeEditor('2026-10-20','09:00');f=document.getElementById('scheduleForm');assert.equal(f.elements.namedItem('leaveReference').value,'AL-42');assert.equal(f.elements.namedItem('leavePortion').value,'morning');assert.deepEqual(copy(api.parseBackup(api.payload(api.state())).schedule),copy(api.state().schedule));const report=window.WorkHubReports.build(api.state(),{asOf:'2026-10-21',from:'2026-10-20',to:'2026-10-21'}),rows=report.sheets.find(s=>s.name==='Schedule').rows;assert.equal(rows.length,2);assert.equal(rows[0].values[5],'Annual Leave');assert.equal(rows[0].values[7],'Approved');assert.match(rows[0].values[4],/Handover notes/);assert.equal(db.row.document.data.schedule[0].leave.reference,'AL-42');const second=await app(t,{remote:copy(db.row),login:false});await second.api.loadCloud(sessionUser);await settle();assert.equal(second.api.state().schedule[0].kind,'annual-leave');
});

test('Medical Leave requires the MC submission date and preserves submitted/not-yet states through edits',async t=>{
 const ctx=await app(t),{api,document,window,db}=ctx;let f=await leaveEditor(ctx,'medical-leave');assert.equal(document.getElementById('mcDateField').hidden,true);f.elements.namedItem('mcSubmitted').value='yes';f.elements.namedItem('mcSubmitted').dispatchEvent(new window.Event('change',{bubbles:true}));assert.equal(document.getElementById('mcDateField').hidden,false);assert.equal(f.elements.namedItem('mcSubmittedDate').required,true);f.elements.namedItem('mcSubmittedDate').value='';assert.throws(()=>api.saveRange(f),/date you submitted/);assert.equal(api.state().schedule.length,0);fill(f,{mcSubmittedDate:'2026-10-17',leaveStatus:'Approved',text:'Rest day'});api.saveRange(f);await settle();assert.ok(api.state().schedule.every(s=>s.leave.mcSubmitted&&s.leave.mcSubmittedDate==='2026-10-17'));api.viewBooking('2026-10-20','09:00');assert.match(document.getElementById('modalBody').textContent,/Submitted · 2026-10-17/);api.openRangeEditor('2026-10-20','09:00');f=document.getElementById('scheduleForm');assert.equal(f.elements.namedItem('mcSubmitted').value,'yes');f.elements.namedItem('mcSubmitted').value='no';f.elements.namedItem('mcSubmitted').dispatchEvent(new window.Event('change',{bubbles:true}));assert.equal(f.elements.namedItem('mcSubmittedDate').value,'');api.saveRange(f);await settle();assert.equal(db.row.document.data.schedule[0].leave.mcSubmitted,false);assert.equal(db.row.document.data.schedule[0].leave.mcSubmittedDate,'');api.viewBooking('2026-10-20','09:00');assert.match(document.getElementById('modalBody').textContent,/Not yet submitted/);const invalid=copy(api.state());invalid.schedule[0].leave.mcSubmitted=true;assert.throws(()=>api.validate(invalid),/leave details/);
});

test('Medical Leave hourly booking preserves 09:00–15:00 work and charges only 15:00–18:00 through save, edits, exports and reload', async t => {
 const ctx=await app(t),{api,document,window,db}=ctx;
 await maintainLeave(ctx,'2026',12,10,1,0);
 addBooking(api,document,'09:00','15:00',{date:'2026-11-19',text:'Work before MC'});
 await settle();
 const work=copy(api.state().schedule);
 let f=await leaveEditor(ctx,'medical-leave',{date:'2026-11-19',time:'15:00'});
 fill(f,{time:'15:00',endTime:'18:00'});
 f.elements.time.dispatchEvent(new window.Event('change',{bubbles:true}));
 assert.equal(f.elements.leavePortion.value,'custom');
 assert.equal(f.elements.leaveChargeMode.value,'hours');
 assert.equal(f.querySelector('[data-leave-custom-days]').hidden,true);
 assert.equal(f.elements.leaveHoursPerDay.value,'8');
 assert.match(f.querySelector('[data-leave-range-preview]').textContent,/0.375 day\(s\) in this range.*0.625 day\(s\) remaining/s);
 fill(f,{mcSubmitted:'yes',mcSubmittedDate:'2026-11-19',leaveStatus:'Approved'});
 api.saveRange(f); await settle();
 assert.deepEqual(copy(api.state().schedule.filter(s=>s.kind==='custom')),work);
 const balance=()=>window.WorkHubLeaveBalancesEngine.balance(api.state(),'2026','medical-leave');
 assert.equal(balance().scheduled,.375);
 assert.equal(api.state().schedule.filter(s=>s.kind==='medical-leave').length,3);
 api.viewBooking('2026-11-19','15:00');
 assert.match(document.getElementById('modalBody').textContent,/Based on selected hours · 8 working hours = 1 day/);
 api.openRangeEditor('2026-11-19','15:00');
 f=document.getElementById('scheduleForm');
 assert.equal(f.elements.leaveChargeMode.value,'hours');
 assert.equal(f.elements.time.value,'15:00');
 assert.equal(f.elements.endTime.value,'18:00');
 fill(f,{leaveHoursPerDay:'7.5'});
 f.elements.leaveHoursPerDay.dispatchEvent(new window.Event('input',{bubbles:true}));
 assert.match(f.querySelector('[data-leave-range-preview]').textContent,/0.4 day\(s\) in this range/);
 api.saveRange(f); await settle();
 assert.equal(balance().remaining,.6);
 const report=window.WorkHubReports.build(api.state(),{asOf:'2026-11-20',from:'2026-11-19',to:'2026-11-19'});
 const rows=report.sheets.find(s=>s.name==='Schedule').rows;
 assert.equal(rows.length,2);
 assert.match(rows.find(r=>r.values[5]==='Medical Leave').values[4],/Hourly leave · 7.5 working hours/);
 assert.equal(api.parseBackup(api.payload(api.state())).schedule.at(-1).leave.hoursPerDay,7.5);
 const next=await app(t,{remote:copy(db.row),login:false});
 await next.api.loadCloud(sessionUser); await settle();
 assert.equal(next.window.WorkHubLeaveBalancesEngine.balance(next.api.state(),'2026','medical-leave').remaining,.6);
 next.api.openRangeEditor('2026-11-19','15:00');
 assert.equal(next.document.getElementById('scheduleForm').elements.leaveHoursPerDay.value,'7.5');
 assert.equal(next.api.state().schedule.at(-1).leave.mcSubmitted,true);
});

test('Hourly leave is available for Annual, Medical and custom leave types and retains explicit day charging on older bookings', async t => {
 const ctx=await app(t),{api,document,window}=ctx;
 api.mutate(d=>d.workhub.leaveTypes.push({id:'leave-personal',name:'Personal leave',code:'PER',archived:false}));
 const kinds=['annual-leave','medical-leave','leave-personal'];
 for(const [i,kind] of kinds.entries()) {
  const date='2026-11-'+(23+i);
  let f=await leaveEditor(ctx,kind,{date});
  f.elements.leavePortion.value='custom';
  f.elements.leavePortion.dispatchEvent(new window.Event('change',{bubbles:true}));
  fill(f,{time:'15:00',endTime:'18:00'});
  f.elements.time.dispatchEvent(new window.Event('input',{bubbles:true}));
  assert.equal(f.elements.leaveChargeMode.value,'hours');
  assert.equal(f.elements.leaveHoursPerDay.disabled,false);
  assert.match(f.querySelector('[data-leave-range-preview]').textContent,/0.375 day\(s\) in this range/);
  api.saveRange(f); await settle();
  assert.equal(window.WorkHubLeaveBalancesEngine.balance(api.state(),'2026',kind).scheduled,.375);
  api.openRangeEditor(date,'15:00'); f=document.getElementById('scheduleForm');
  fill(f,{leaveChargeMode:'days',leaveDaysPerDate:'0.5'});
  f.elements.leaveChargeMode.dispatchEvent(new window.Event('change',{bubbles:true}));
  assert.equal(f.elements.leaveDaysPerDate.disabled,false);
  assert.equal(f.elements.leaveHoursPerDay.disabled,true);
  api.saveRange(f); await settle();
  api.openRangeEditor(date,'15:00'); f=document.getElementById('scheduleForm');
  assert.equal(f.elements.leaveChargeMode.value,'days');
  assert.equal(f.elements.leaveDaysPerDate.value,'0.5');
  api.saveRange(f); await settle();
  assert.equal(window.WorkHubLeaveBalancesEngine.balance(api.state(),'2026',kind).scheduled,.5);
 }
});

test('leave custom minutes and overlap protection preserve existing work and require no migration of old bookings',async t=>{
 const ctx=await app(t),{api,document,window}=ctx;addBooking(api,document,'11:00','12:00',{date:'2026-10-20'});await settle();const existing=copy(api.state().schedule);let f=await leaveEditor(ctx);fill(f,{time:'10:15',endTime:'12:30',leavePortion:'custom'});assert.throws(()=>api.saveRange(f),/overlaps/);assert.deepEqual(copy(api.state().schedule),existing);fill(f,{time:'13:15',endTime:'14:45'});api.saveRange(f);await settle();const leave=api.state().schedule.filter(s=>s.kind==='annual-leave');assert.equal(leave[0].time,'13:15');assert.equal(leave.at(-1).endTime,'14:45');const report=window.WorkHubReports.build(api.state(),{asOf:'2026-10-20'});assert.equal(report.sheets.find(s=>s.name==='Schedule').rows.length,2);const old=api.parseBackup(JSON.stringify({app:'mm-ticket-tracker',version:9,data:{...copy(api.state()),schedule:existing}}));assert.equal(old.schedule[0].kind,'custom');assert.equal(old.schedule[0].leave,undefined);
});

test('legacy Process Hub presentation retains maintained steps and keyboard navigation without writes',async t=>{
 const {api,document,window,db}=await app(t);await hubAction(api,'process-example');api.showTab('processhub');const calls=db.calls.length;assert.ok(document.getElementById('rehearsalRoot'));api.hub.processDeck.open(api.state().workhub.processes[0].id);await settle();assert.ok(document.getElementById('processDeck'));assert.ok(document.getElementById('modal').classList.contains('process-presentation-modal'));assert.match(document.getElementById('processSlideTitle').textContent,/Purchase requisition/);assert.match(document.getElementById('processDeck').textContent,/ME51N/);document.dispatchEvent(new window.KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true,cancelable:true}));assert.match(document.getElementById('processSlideTitle').textContent,/Purchase order/);assert.equal(api.hub.processDeck.snapshot().index,1);document.querySelector('[data-deck="prev"]').click();assert.equal(api.hub.processDeck.snapshot().index,0);document.querySelector('[data-deck="jump"][data-index="3"]').click();assert.match(document.getElementById('processSlideTitle').textContent,/Invoice verification/);document.dispatchEvent(new window.KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}));assert.equal(document.getElementById('modal').open,false);assert.equal(document.getElementById('modal').classList.contains('process-presentation-modal'),false);assert.equal(db.calls.length,calls);
});

test('Process presentations pause at branches and on hidden pages, and cannot autoplay forever around loops',async t=>{
 const {api,document,window,db}=await app(t);await hubAction(api,'process-example');api.mutate(d=>{const p=d.workhub.processes[0];p.steps[0].next=[p.steps[1].id,p.steps[2].id];p.steps[2].next=[p.steps[0].id];});await settle();const calls=db.calls.length,id=api.state().workhub.processes[0].id;api.hub.processDeck.open(id);document.querySelector('[data-deck="play"]').click();let now=window.Date.now();window.Date.now=()=>now+9000;api.hub.processDeck.tick();assert.equal(api.hub.processDeck.snapshot().playing,false);assert.equal(api.hub.processDeck.snapshot().index,0);assert.equal(document.querySelectorAll('[data-deck="branch"]').length,2);document.querySelectorAll('[data-deck="branch"]')[1].click();assert.equal(api.hub.processDeck.snapshot().index,2);document.querySelector('[data-deck="play"]').click();window.Date.now=()=>now+18000;api.hub.processDeck.tick();assert.equal(api.hub.processDeck.snapshot().playing,false);assert.equal(api.hub.processDeck.snapshot().index,2);document.querySelector('[data-deck="play"]').click();Object.defineProperty(document,'hidden',{configurable:true,value:true});document.dispatchEvent(new window.Event('visibilitychange'));assert.equal(api.hub.processDeck.snapshot().playing,false);Object.defineProperty(document,'hidden',{configurable:true,value:false});api.hub.processDeck.close();assert.equal(db.calls.length,calls);
});

test('Settings opens on hover, animates its close, stays open on re-entry and supports touch and Escape',async t=>{
 const {api,document,window,db}=await app(t),menu=document.getElementById('settingsMenu'),summary=menu.querySelector('summary'),panel=menu.querySelector('.settings-panel'),timers=new Map();let id=0;window.setTimeout=(fn,ms)=>{timers.set(++id,{fn,ms});return id;};window.clearTimeout=id=>timers.delete(id);const run=ms=>{for(const[key,timer]of[...timers])if(timer.ms===ms){timers.delete(key);timer.fn();}};menu.dispatchEvent(new window.MouseEvent('pointerenter',{bubbles:false}));assert.equal(menu.open,true);assert.equal(summary.getAttribute('aria-expanded'),'true');menu.dispatchEvent(new window.MouseEvent('pointerleave',{bubbles:false}));run(100);assert.equal(menu.dataset.menuState,'closing');assert.equal(menu.open,true);menu.dispatchEvent(new window.MouseEvent('pointerenter',{bubbles:false}));run(190);assert.equal(menu.open,true);menu.dispatchEvent(new window.MouseEvent('pointerleave',{bubbles:false}));run(100);const end=new window.Event('animationend',{bubbles:true});Object.defineProperty(end,'animationName',{value:'workspace-settings-close'});panel.dispatchEvent(end);assert.equal(menu.open,false);const touch=new window.MouseEvent('pointerdown',{bubbles:true});Object.defineProperty(touch,'pointerType',{value:'touch'});summary.dispatchEvent(touch);summary.click();assert.equal(menu.open,true);document.querySelector('#workspaceSettingsPanel button:not([hidden])').focus();document.dispatchEvent(new window.KeyboardEvent('keydown',{key:'Escape',bubbles:true}));assert.equal(menu.open,false);assert.equal(document.activeElement,summary);assert.equal(db.calls.length,0);
});

test('the cloud icon exposes saved, pending, offline and conflict states without hiding recovery warnings',async t=>{
 const {api,document,db}=await app(t),icon=document.getElementById('saveStatus');assert.ok(icon.querySelector('svg'));assert.equal(icon.dataset.syncState,'saved');assert.equal(icon.title,'All changes saved');assert.equal(icon.textContent.includes('Supabase'),false);api.cloud.pending={id:'queued'};api.cloud.status='Saving changes…';api.notice();assert.equal(icon.dataset.syncState,'saving');assert.match(icon.getAttribute('aria-label'),/Saving changes/);api.cloud.status='Offline · changes are waiting';api.cloud.error='offline';api.notice();assert.equal(icon.dataset.syncState,'offline');assert.equal(document.getElementById('storageNotice').hidden,false);api.cloud.conflict=true;api.cloud.status='Newer records need review';api.notice();assert.equal(icon.dataset.syncState,'review');assert.match(icon.title,/review/);assert.equal(document.getElementById('cloudReload').hidden,false);assert.equal(db.calls.length,0);
});

test('Momo’s house drags by touch, cancels safely, moves with keys and remembers its position locally',async t=>{
 const {api,document,window,db}=await app(t);Object.defineProperty(window,'innerWidth',{value:375,configurable:true});Object.defineProperty(window,'innerHeight',{value:667,configurable:true});window.dispatchEvent(new window.Event('resize'));const house=document.getElementById('hubMomoHome');pointer(window,house,'pointerdown',310,600);pointer(window,document,'pointermove',30,110);assert.equal(house.dataset.dragging,'true');pointer(window,document,'pointerup',30,110);const saved=window.localStorage.getItem('mm-tracker.momo-home.v2');assert.ok(saved);const point=copy(api.hub.life.homePosition());house.click();assert.notEqual(document.getElementById('hubPet').dataset.pose,'nap');pointer(window,house,'pointerdown',30,110);pointer(window,document,'pointermove',180,400);pointer(window,document,'pointercancel',180,400);assert.deepEqual(copy(api.hub.life.homePosition()),point);assert.equal(window.localStorage.getItem('mm-tracker.momo-home.v2'),saved);house.dispatchEvent(new window.KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true,cancelable:true}));assert.ok(api.hub.life.homePosition().x>point.x);const storage={'mm-tracker.momo-home.v2':window.localStorage.getItem('mm-tracker.momo-home.v2')},second=await app(t,{storage});assert.deepEqual(copy(second.api.hub.life.homePosition()),JSON.parse(storage['mm-tracker.momo-home.v2']));assert.ok(parseFloat(house.style.left)>=8);assert.ok(parseFloat(house.style.left)+64<=375);assert.equal(db.calls.length,0);
});

test('lo-fi soundscape is opt-in, changes original loops, persists locally and releases audio on stop',async t=>{
 const {api,document,window,db}=await app(t),audio=mockAmbientAudio(window);api.hub.soundscape.open();document.querySelector('[data-sound="preset"][data-preset="lofi"]').click();assert.equal(audio.length,0);assert.equal(api.hub.soundscape.snapshot().mix.lofi,85);await api.hub.soundscape.start();assert.equal(api.hub.soundscape.snapshot().musicRunning,true);const original=audio[0].nodes.findLast(n=>n.buffer);assert.equal(original.loop,true);document.getElementById('soundscapeTrack').value='bluehour';document.getElementById('soundscapeTrack').dispatchEvent(new window.Event('change',{bubbles:true}));assert.equal(original.stopped,true);assert.equal(original.disconnected,true);assert.equal(api.hub.soundscape.snapshot().track,'bluehour');Object.defineProperty(document,'hidden',{configurable:true,value:true});document.dispatchEvent(new window.Event('visibilitychange'));api.hub.soundscape.tick();assert.equal(api.hub.soundscape.snapshot().playing,true);const storage={'mm-tracker.soundscape.v1':window.localStorage.getItem('mm-tracker.soundscape.v1')},second=await app(t,{storage});assert.equal(second.api.hub.soundscape.snapshot().track,'bluehour');assert.equal(second.api.hub.soundscape.snapshot().playing,false);api.hub.soundscape.stop();assert.equal(api.hub.soundscape.snapshot().musicRunning,false);assert.equal(audio[0].state,'closed');assert.equal(db.calls.length,0);assert.equal(api.payload(api.state()).includes('bluehour'),false);
});

test('original lo-fi buffers contain louder bounded stereo music with practical loop lengths and no invalid samples',async t=>{
 const {window}=await app(t);const context={sampleRate:48000,createBuffer(n,length,sampleRate){const channels=Array.from({length:n},()=>new Float32Array(length));return{length,sampleRate,duration:length/sampleRate,getChannelData:i=>channels[i]};}};for(const id of Object.keys(window.WorkHubLofi.TRACKS)){const b=window.WorkHubLofi.createBuffer(context,id);assert.ok(b.duration>20&&b.duration<35);assert.ok(b.sampleRate<=24000);let sq=0,peak=0,stereoDifference=0;const left=b.getChannelData(0),right=b.getChannelData(1);for(let i=0;i<b.length;i++){assert.ok(Number.isFinite(left[i])&&Number.isFinite(right[i]));sq+=left[i]**2;peak=Math.max(peak,Math.abs(left[i]),Math.abs(right[i]));stereoDifference+=Math.abs(left[i]-right[i]);}assert.ok(Math.sqrt(sq/b.length)>.12);assert.ok(peak<.85);assert.ok(stereoDifference>1);assert.ok(Math.abs(left[0]-left.at(-1))<.05);}
});

test('anime Momo startles only on a nearby cursor entry, recovers, and has a cooldown',async t=>{
 const {api,document,window,frames,db}=await app(t),pet=document.getElementById('hubPet');
 let now=window.Date.now();window.Date.now=()=>now;
 pet.getBoundingClientRect=()=>({left:400,top:200,width:144,height:144,right:544,bottom:344});
 const move=(x,y,type='mouse')=>{const e=new window.MouseEvent('pointermove',{bubbles:true,clientX:x,clientY:y});Object.defineProperties(e,{pointerId:{value:1},pointerType:{value:type}});document.body.dispatchEvent(e);for(const [id,fn]of [...frames]){frames.delete(id);fn(window.performance.now()+20);}};
 move(0,0);assert.notEqual(pet.dataset.pose,'startled');move(470,250);assert.equal(pet.dataset.pose,'startled');assert.equal(pet.dataset.expression,'surprised');assert.match(document.getElementById('hubPetBubble').textContent,/startled/);
 now+=2100;api.hub.life.tick();assert.equal(pet.dataset.pose,'idle');document.getElementById('hubPetBubble').hidden=true;
 move(0,0);move(470,250);assert.equal(pet.dataset.pose,'idle');now+=21000;move(0,0);move(470,250,'touch');assert.equal(pet.dataset.pose,'idle');move(0,0);move(470,250);assert.equal(pet.dataset.pose,'startled');
 assert.ok(pet.style.getPropertyValue('--momo-look-x'));assert.equal(db.calls.length,0);
});

test('anime Momo protests once when dragged, looks annoyed on release, and recovers without saving records',async t=>{
 const {api,document,window,db}=await app(t),pet=document.getElementById('hubPet'),button=pet.querySelector('button');let now=window.Date.now();window.Date.now=()=>now;
 pointer(window,button,'pointerdown',700,250);pointer(window,document,'pointermove',702,252);assert.notEqual(pet.dataset.pose,'held');pointer(window,document,'pointerup',702,252);assert.notEqual(pet.dataset.pose,'annoyed');
 pointer(window,button,'pointerdown',700,250);pointer(window,document,'pointermove',650,240);assert.equal(pet.dataset.pose,'held');assert.match(document.getElementById('hubPetBubble').textContent,/Hey! Let me go!/);
 pointer(window,document,'pointermove',600,220);assert.equal(pet.dataset.pose,'held');pointer(window,document,'pointerup',600,220);assert.equal(pet.dataset.pose,'annoyed');assert.equal(pet.dataset.expression,'annoyed');assert.match(document.getElementById('hubPetBubble').textContent,/Hmph/);
 now+=6500;api.hub.life.tick();assert.equal(pet.dataset.pose,'idle');assert.ok(window.localStorage.getItem('mm-tracker.companion-position.v1'));assert.equal(db.calls.length,0);
});

test('Momo unfolds a chair, settles, whistles, folds it away and keeps live pupils',async t=>{
 const {api,document,window,db}=await app(t,{styles:true}),pet=document.getElementById('hubPet'),life=api.hub.life;let now=window.Date.now();const start=now;window.Date.now=()=>now;
 const chair=pet.querySelector('.momo-folding-chair'),notes=pet.querySelector('.momo-whistle-notes');assert.equal(window.getComputedStyle(chair).display,'none');
 assert.equal(life.gesture('sit'),true);assert.equal(pet.dataset.chairPhase,'unfold');assert.equal(window.getComputedStyle(chair).display,'inline');assert.ok(pet.querySelector('.momo-pupils'));assert.match(window.getComputedStyle(pet.querySelector('.pet-body')).animation,/none/);
 now=start+2100;life.tick();assert.equal(pet.dataset.chairPhase,'settle');now=start+3500;life.tick();assert.equal(pet.dataset.chairPhase,'whistle');assert.equal(window.getComputedStyle(notes).display,'inline');
 now=start+13000;life.tick();assert.equal(pet.dataset.chairPhase,'fold');assert.equal(window.getComputedStyle(notes).display,'none');now=start+16000;life.tick();assert.equal(life.gestureState(),null);assert.equal(pet.hasAttribute('data-chair-phase'),false);assert.equal(window.getComputedStyle(chair).display,'none');assert.equal(db.calls.length,0);
});

test('Momo randomly nods off and wakes himself, while a requested home nap lasts until woken',async t=>{
 const {api,document,window,frames,db}=await app(t,{styles:true,storage:{'mm-tracker.momo-chatter.v1':'quiet'}}),pet=document.getElementById('hubPet'),life=api.hub.life;let now=window.Date.now();window.Date.now=()=>now;window.Math.random=()=>.36;
 now+=120000;life.tick();assert.equal(life.gestureState(),'sleep');assert.equal(pet.dataset.pose,'idle-sleep');assert.equal(window.getComputedStyle(pet.querySelector('.momo-eye-lids')).opacity,'1');now+=16000;life.tick();assert.equal(pet.dataset.pose,'stretch');now+=2100;life.tick();assert.equal(life.gestureState(),null);assert.equal(pet.dataset.pose,'idle');
 life.goHome();for(const [id,fn]of [...frames]){frames.delete(id);fn(window.performance.now()+10000);}assert.equal(pet.dataset.pose,'nap');now+=3600000;life.tick();assert.equal(pet.dataset.pose,'nap');life.wake();assert.equal(pet.dataset.pose,'stretch');now+=3500;life.tick();assert.notEqual(pet.dataset.pose,'nap');assert.equal(db.calls.length,0);
});

test('new Momo gestures stop for editing, scenes, hidden tabs and reduced motion; quiet time silences drag speech',async t=>{
 const {api,document,window,db}=await app(t,{storage:{'mm-tracker.momo-chatter.v1':'quiet'}}),life=api.hub.life,pet=document.getElementById('hubPet');
 assert.equal(life.gesture('sit'),true);document.dispatchEvent(new window.KeyboardEvent('keydown',{key:'Escape',bubbles:true}));assert.equal(life.gestureState(),null);assert.equal(pet.hasAttribute('data-chair-phase'),false);assert.equal(life.gesture('hair-tidy'),true);api.showTab('knowledge');document.getElementById('hubSearch').focus();assert.equal(life.gestureState(),null);assert.equal(life.gesture('sleep'),false);document.getElementById('hubSearch').blur();
 assert.equal(life.gesture('sleep'),true);life.scene({pose:'lab-cower',expression:'surprised'});assert.equal(life.gestureState(),null);assert.equal(pet.dataset.pose,'lab-cower');life.scene(null);
 assert.equal(life.gesture('daydream'),true);Object.defineProperty(document,'hidden',{configurable:true,value:true});document.dispatchEvent(new window.Event('visibilitychange'));assert.equal(life.gestureState(),null);assert.equal(pet.dataset.pose,'idle');Object.defineProperty(document,'hidden',{configurable:true,value:false});
 assert.equal(life.gesture('balance'),true);window.matchMedia=()=>({matches:true});life.tick();assert.equal(life.gestureState(),null);assert.equal(life.gesture('sit'),false);window.matchMedia=()=>({matches:false});
 document.getElementById('hubPetBubble').hidden=true;pointer(window,pet.querySelector('button'),'pointerdown',700,250);pointer(window,document,'pointermove',600,200);assert.equal(pet.dataset.pose,'held');assert.equal(document.getElementById('hubPetBubble').hidden,true);pointer(window,document,'pointercancel',600,200);assert.equal(pet.dataset.pose,'annoyed');assert.equal(document.getElementById('hubPetBubble').hidden,true);assert.equal(db.calls.length,0);
});

test('existing lo-fi volume choices remain local with a stronger music channel and a mix compressor',async t=>{
 const storage={'mm-tracker.soundscape.v1':JSON.stringify({mix:{rain:18,lofi:64},master:45,muted:false,track:'bluehour'})};
 const {api,window,db}=await app(t,{storage}),audio=mockAmbientAudio(window);assert.equal(api.hub.soundscape.snapshot().playing,false);assert.equal(audio.length,0);await api.hub.soundscape.start();const ctx=audio[0],compressor=ctx.nodes.find(n=>n.isCompressor);
 assert.equal(api.hub.soundscape.snapshot().master,45);assert.equal(api.hub.soundscape.snapshot().mix.lofi,64);assert.ok(ctx.nodes.some(n=>Math.abs(n.gain.value-1.792)<.00001));assert.equal(ctx.nodes[0].gain.value,.27);assert.equal(compressor.threshold.value,-6);assert.equal(compressor.ratio.value,8);
 api.hub.soundscape.stop();assert.equal(compressor.disconnected,true);assert.equal(ctx.nodes[0].disconnected,true);assert.equal(db.calls.length,0);
});

function addWishlistTicket(api,document){api.editRecord('tickets');const f=document.getElementById('editForm');for(const [k,v]of Object.entries({ticket:'AMS-2048',description:'Keep plant assignments consistent',history:'- Blueprint confirmed [16-10-2026]',pic:'Haidid',transport:'FMD'}))f.elements.namedItem(k).value=v;f.elements.namedItem('batchSystem').value='S4Q';f.elements.namedItem('batchClient').value='010';api.saveEdit(f);return api.state().tickets.at(-1).id;}
test('wishlist snippets and bundles persist through cloud reopen and backup with safe record composition',async t=>{const {api,document,window,db}=await app(t),ui=api.hub.library,id=addWishlistTicket(api,document);ui.bundleManager();let f=document.getElementById('wlBundleNew');f.elements.namedItem('name').value='Testing coordination';ui.submit(f);const bundle=api.state().workhub.workLibrary.bundles[0].id;ui.snippetEditor();f=document.getElementById('wlSnippet');f.elements.namedItem('title').value='Ready for testing';f.elements.namedItem('bundleId').value=bundle;f.elements.namedItem('body').value='Hi {name},\n\nPlease test {ticket} in {system}/{client}.';ui.submit(f);const snippet=api.state().workhub.workLibrary.snippets[0].id;ui.composer(snippet,'tickets',id);f=document.getElementById('wlCompose');assert.equal(f.elements.namedItem('p_ticket').value,'AMS-2048');assert.equal(f.elements.namedItem('p_system').value,'S4Q');assert.equal(f.elements.namedItem('p_client').value,'010');assert.equal(f.elements.namedItem('p_name').value,'');assert.equal(f.querySelector('[data-wl="copy"]').disabled,true);f.elements.namedItem('p_name').value='<Aisha>';f.elements.namedItem('p_name').dispatchEvent(new window.Event('input',{bubbles:true}));let copied='';Object.defineProperty(window.navigator,'clipboard',{configurable:true,value:{writeText:async x=>copied=x}});await ui.copyMessage();assert.ok(copied.includes('AMS-2048'));assert.ok(copied.includes('<Aisha>'));await settle();await api.flushCloud();const saved=api.parseBackup(api.payload(api.state()));assert.equal(saved.workhub.workLibrary.snippets[0].body,api.state().workhub.workLibrary.snippets[0].body);const reopened=await app(t,{login:false,remote:copy(db.row)});await reopened.api.loadCloud(sessionUser);await settle();reopened.api.showTab('snippets');assert.match(reopened.document.getElementById('view').textContent,/Ready for testing/);assert.equal(reopened.api.state().workhub.workLibrary.bundles[0].name,'Testing coordination');});
test('snippet bundle removal and undo preserve messages and later assignments',async t=>{const {api,document,window}=await app(t),ui=api.hub.library;window.confirm=()=>true;api.mutate(d=>{d.workhub.workLibrary.bundles=[{id:'a',name:'Testing'},{id:'b',name:'Delivery'}];d.workhub.workLibrary.snippets=[{id:'s',title:'Ready',category:'',body:'Hello',bundleId:'a',createdAt:new Date().toISOString(),updatedAt:new Date().toISOString()}];});await ui.handle({dataset:{wl:'bundle-remove',id:'a'}});assert.equal(api.state().workhub.workLibrary.snippets[0].bundleId,'');api.mutate(d=>d.workhub.workLibrary.snippets[0].bundleId='b');await ui.handle({dataset:{wl:'undo'}});assert.equal(api.state().workhub.workLibrary.snippets[0].bundleId,'b');assert.equal(api.state().workhub.workLibrary.bundles.length,2);});
test('ticket cards, details and grouped editor preserve fields, Work Context, milestones and dated history',async t=>{const {api,document,window}=await app(t),id=addWishlistTicket(api,document);api.showTab('tickets');assert.ok(document.querySelector('.ticket-folio'));assert.match(document.querySelector('.ticket-history-preview').textContent,/Blueprint confirmed/);await api.action({dataset:{action:'detail',id}});assert.ok(document.querySelector('[data-ticket-detail] .ticket-facts'));assert.ok(document.querySelector('[data-ticket-detail] [data-wl="timeline"]'));let f=document.getElementById('historyForm');f.elements.namedItem('newHistory').value='UAT data prepared';f.dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));await settle();assert.match(api.state().tickets[0].history,/UAT data prepared/);await api.action({dataset:{action:'progress-detail',id:api.state().trackers[0].id}});f=document.getElementById('progressForm');f.elements.namedItem('step0').checked=true;f.dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));await settle();await api.action({dataset:{action:'detail',id}});assert.equal(document.querySelectorAll('.ticket-milestones [data-step]').length,api.steps().length+2);api.editRecord('tickets',id);f=document.getElementById('editForm');assert.equal(f.querySelectorAll('.ticket-editor-section').length,4);assert.match(f.querySelector('.ticket-context-panel').textContent,/Work Context/);assert.equal(f.elements.namedItem('batchClient').value,'010');assert.equal(f.elements.namedItem('transport').value,'FMD');f.elements.namedItem('pic').value='Aisha';api.saveEdit(f);assert.equal(api.state().tickets[0].pic,'Aisha');assert.equal(api.state().trackers[0].steps[0],true);assert.equal(window.WorkHubBatchEngine.meta(api.state(),'tickets',id).systemId,'S4Q');assert.ok(api.state().workhub.workLibrary.events.some(e=>e.title==='Milestone tracker added'));});
test('work timeline opens without saves and filters recorded status and history changes',async t=>{const {api,document,window,db}=await app(t),id=addMainTask(api,document,'Prepare a test scenario'),ui=api.hub.library;api.mutate(d=>{d.tasks[0].done=true;d.tasks[0].remarks='Result confirmed';});await settle();const calls=db.calls.length;ui.openTimeline('tasks',id);assert.match(document.getElementById('modalBody').textContent,/Status changed/);const filter=document.querySelector('[name="timelineFilter"]');filter.value='status';filter.dispatchEvent(new window.Event('change',{bubbles:true}));assert.equal(document.querySelectorAll('.wl-event').length,1);await settle();assert.equal(db.calls.length,calls);assert.match(document.getElementById('modalBody').textContent,/Result confirmed/);});
test('field library inserts independent complete columns, handles naming collisions and preserves published versions',async t=>{const {api,document,window}=await app(t),ui=api.hub.library,val=api.hub.validator;api.showTab('validator');await val.handle({dataset:{val:'example'}});await val.saveDraft();await val.publish();const frozen=copy(api.state().workhub.validator.templates[0].releases[0]);ui.openFields({...window.WorkHubValidatorEngine.column(),key:'TYPE',label:'Request type',required:true,values:'A,B'},definition=>val.addLibraryField(definition));ui.fieldEditor();let f=document.getElementById('wlField');f.elements.namedItem('name').value='Reusable request type';ui.submit(f);const field=api.state().workhub.workLibrary.fields[0];await ui.handle({dataset:{wl:'field-insert',id:field.id}});const c=val.snapshot().draft.columns.at(-1);assert.equal(c.key,'TYPE_2');assert.equal(c.required,true);assert.equal(c.values,'A,B');assert.notEqual(c.id,field.definition.id);await val.saveDraft();assert.deepEqual(copy(api.state().workhub.validator.templates[0].releases[0]),frozen);ui.fieldEditor(field.id);f=document.getElementById('wlField');f.elements.namedItem('values').value='C,D';ui.submit(f);assert.equal(api.state().workhub.validator.templates[0].columns.at(-1).values,'A,B');});
test('combination builder, reference explanations and field renaming work through actual forms',async t=>{const {api,document,window}=await app(t),ui=api.hub.validator,E=window.WorkHubValidatorEngine;api.showTab('validator');await ui.handle({dataset:{val:'example'}});await ui.handle({dataset:{val:'mode',mode:'references'}});let f=document.getElementById('valReferenceForm');f.elements.namedItem('name').value='Owners by type';f.elements.namedItem('data').value='Type,Owner,Name,Description\nStandard,Aisha,Aisha team,Finance coordination\nUrgent,Daniel,Daniel team,Emergency support';f.dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));f=document.getElementById('valReferenceForm');f.elements.namedItem('codeColumn').value='Owner';f.elements.namedItem('nameColumn').value='Name';f.querySelector('[name="refDescription"][value="Description"]').checked=true;f.dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));await ui.handle({dataset:{val:'mode',mode:'rules'}});await ui.handle({dataset:{val:'add-rule'}});f=document.getElementById('valRuleForm');let clause=f.querySelector('[data-assertion]');clause.querySelector('[data-clause="field"]').value='OWNER';const op=clause.querySelector('[data-clause="operator"]');op.value='lookupTuple';op.dispatchEvent(new window.Event('change',{bubbles:true}));await settle();clause=document.querySelector('[data-assertion]');let pairs=clause.querySelectorAll('[data-tuple-pair]');pairs[0].querySelector('[data-pair-field]').value='OWNER';pairs[0].querySelector('[data-pair-reference]').value='Owner';pairs[1].querySelector('[data-pair-field]').value='TYPE';pairs[1].querySelector('[data-pair-reference]').value='Type';f=document.getElementById('valRuleForm');f.dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));await ui.saveDraft();const saved=ui.snapshot().draft;assert.equal(saved.rules.at(-1).assertion.pairs.length,2);assert.equal(E.validateRows(saved,[{REQUEST_ID:'1',TYPE:'Standard',OWNER:'Daniel',AMOUNT:'1',START_DATE:'2026-10-20',END_DATE:'2026-10-21'}]).issues.some(i=>i.rule==='New condition'),true);await ui.handle({dataset:{val:'mode',mode:'columns'}});const column=saved.columns.find(c=>c.key==='OWNER');await ui.handle({dataset:{val:'select-column',id:column.id}});f=document.getElementById('valColumnForm');f.elements.namedItem('key').value='ASSIGNEE';f.dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));assert.equal(ui.snapshot().draft.rules.at(-1).assertion.pairs[0].field,'ASSIGNEE');});

test('floating Focus sits beside Reminders and preserves the current form while sharing the timer',async t=>{
 const {api,document,window,db}=await app(t),task=addMainTask(api,document,'Review the design');await settle();api.showTab('validator');await api.hub.validator.handle({dataset:{val:'example'}});const template=document.getElementById('valMetaForm');template.elements.namedItem('name').value='Unsaved working name';const writes=db.calls.length;
 assert.equal(document.getElementById('reminderInboxButton').nextElementSibling.id,'focusShortcuts');assert.equal(document.getElementById('focusShortcuts').firstElementChild.id,'focusModeButton');document.getElementById('focusModeButton').click();assert.equal(document.getElementById('focusPanel').hidden,false);assert.equal(document.querySelector('dialog[open]'),null);const form=document.getElementById('fpFocusForm');form.elements.namedItem('minutes').value='35';form.elements.namedItem('task').value=task;form.dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));assert.equal(document.getElementById('fpClock').textContent,'35:00');assert.equal(document.getElementById('valMetaForm'),template);assert.equal(template.elements.namedItem('name').value,'Unsaved working name');assert.equal(api.hub.focusSnapshot().title,'Review the design');assert.equal(db.calls.length,writes);
 api.showTab('studio');api.hub.setTool('focus');api.showTab('studio');assert.equal(document.getElementById('hubFocusClock').textContent,'35:00');assert.ok(document.getElementById('focusPanel'));await api.hub.handle({dataset:{hub:'focus-stop'}});assert.equal(document.getElementById('fpState').textContent,'Ready when you are');assert.equal(document.getElementById('fpClock').textContent,'35:00');const restart=document.getElementById('hubFocusForm');restart.dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));await api.loadCloud({user:{id:'22222222-2222-4222-8222-222222222222',email:'other@example.com'}});await settle();assert.equal(api.hub.focusSnapshot().active,false);assert.ok(!document.getElementById('hubFocusForm').querySelector('.hub-meta').textContent.includes('Review the design'));
});
test('floating Focus pauses, resumes and finishes without resetting elapsed time or closing other work',async t=>{
 const {api,document,window,intervals,db}=await app(t);let clock=window.Date.now();window.Date.now=()=>clock;document.getElementById('focusModeButton').click();let f=document.getElementById('fpFocusForm');f.elements.namedItem('minutes').value='2';f.dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));const tick=intervals.find(i=>i.ms===1000).callback;clock+=30000;tick();assert.equal(document.getElementById('fpClock').textContent,'01:30');document.getElementById('fpPause').click();clock+=120000;tick();assert.equal(document.getElementById('fpClock').textContent,'01:30');assert.equal(api.hub.focusSnapshot().paused,true);document.getElementById('fpPause').click();clock+=30000;tick();assert.equal(document.getElementById('fpClock').textContent,'01:00');document.querySelector('[data-focus="minimize"]').click();assert.equal(document.getElementById('focusPanel').dataset.minimized,'true');clock+=60000;tick();assert.equal(api.hub.focusSnapshot().active,false);assert.match(document.getElementById('toast').textContent,/Focus session complete/);assert.equal(db.calls.length,0);
});
test('floating Focus controls local Soundscape playback and volume without an external player',async t=>{
 const {api,document,window,db}=await app(t);mockAmbientAudio(window);document.getElementById('focusModeButton').click();
 const preset=document.getElementById('fpPreset');preset.value='rain';preset.dispatchEvent(new window.Event('change',{bubbles:true}));assert.equal(api.hub.soundscape.snapshot().mix.rain,55);
 document.getElementById('fpSoundPlay').click();await settle();assert.equal(api.hub.soundscape.snapshot().playing,true);
 document.getElementById('fpVolume').value='25';document.getElementById('fpVolume').dispatchEvent(new window.Event('input',{bubbles:true}));assert.equal(api.hub.soundscape.snapshot().master,25);
 document.querySelector('[data-focus="quiet"]').click();await settle();assert.equal(api.hub.soundscape.snapshot().playing,false);
 assert.equal(document.getElementById('fpMusicPane'),null);assert.equal(document.querySelector('[data-focus="source"]'),null);assert.equal(document.querySelector('iframe'),null);assert.equal(db.calls.length,0);
});
test('floating Focus clamps dragging, supports keyboard movement and clears private session state on sign-out',async t=>{
 const {api,document,window,db}=await app(t);document.getElementById('focusModeButton').click();const panel=document.getElementById('focusPanel'),handle=panel.querySelector('[data-focus="drag"]'),before=parseFloat(panel.style.left);handle.dispatchEvent(new window.KeyboardEvent('keydown',{key:'ArrowLeft',bubbles:true,cancelable:true}));assert.ok(parseFloat(panel.style.left)<before);const prior=copy(api.hub.focusPanel.snapshot().position);pointer(window,handle,'pointerdown',100,100);pointer(window,document,'pointermove',-10000,10000);assert.equal(parseFloat(panel.style.left),12);pointer(window,document,'pointercancel',-10000,10000);assert.deepEqual(copy(api.hub.focusPanel.snapshot().position),prior);pointer(window,handle,'pointerdown',100,100);pointer(window,document,'pointermove',-10000,10000);pointer(window,document,'pointerup',-10000,10000);assert.equal(JSON.parse(window.localStorage.getItem('mm-tracker.focus-panel.v1')).x,0);
 const f=document.getElementById('fpFocusForm');f.dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));document.querySelector('[data-focus="close"]').click();assert.equal(panel.hidden,true);assert.equal(api.hub.focusSnapshot().active,true);document.getElementById('focusModeButton').click();assert.equal(panel.hidden,false);Object.defineProperty(window,'innerWidth',{configurable:true,value:300});Object.defineProperty(window,'innerHeight',{configurable:true,value:240});window.dispatchEvent(new window.Event('resize'));assert.equal(parseFloat(panel.style.width),276);assert.equal(parseFloat(panel.style.maxHeight),216);assert.ok(parseFloat(panel.style.top)>=12);await api.loadCloud(null);assert.equal(document.getElementById('focusPanel'),null);assert.equal(api.hub.focusSnapshot().active,false);assert.equal(document.getElementById('focusModeButton').hidden,true);assert.equal(db.calls.length,0);
});
test('floating Focus hides behind dialogs and cancels pending sound when Stop audio is pressed',async t=>{
 const {api,document,window}=await app(t),audio=mockAmbientAudio(window,{pending:true});document.getElementById('focusModeButton').click();document.getElementById('fpSoundPlay').click();await settle();assert.equal(audio.length,1);document.querySelector('[data-focus="quiet"]').click();audio[0].finishResume();await settle();assert.equal(api.hub.soundscape.snapshot().playing,false);assert.equal(document.getElementById('soundscapeDock'),null);api.editRecord('tasks');await settle();assert.equal(document.getElementById('focusPanel').hidden,true);api.closeModal();await settle();assert.equal(document.getElementById('focusPanel').hidden,false);await api.hub.handle({dataset:{hub:'privacy'}});await settle();assert.equal(document.getElementById('focusPanel').hidden,true);await api.hub.handle({dataset:{hub:'privacy'}});await settle();assert.equal(document.getElementById('focusPanel').hidden,false);
});

const adventureChoices={greetings:false,antics:false,reminders:false,chases:true};
const adventureStorage=values=>({'mm-tracker.momo-adventures.v1':JSON.stringify({...adventureChoices,...values})});
function submitLocal(window,form){form.dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));}

test('English Coach live feedback applies both fixes to a formatted question', async t => {
  const { api, document, window, db } = await app(t);
  api.showTab('knowledge');
  document.querySelector('[data-mmk="tab"][data-mode="english"]').click();
  const editor = document.getElementById('ecEditor');
  editor.innerHTML = '<p>Sorry to keep you waiting. May we <b>has</b> a discussion on <i>something</i> ?  </p>';
  editor.dispatchEvent(new window.Event('input', { bubbles:true }));
  document.getElementById('ecMode').dispatchEvent(new window.Event('change', { bubbles:true }));
  assert.equal(document.getElementById('ecCount').textContent, '2 suggestions');
  const writes = db.calls.length;
  document.querySelector('[data-ec="apply"]').click();
  assert.equal(document.getElementById('ecCount').textContent, '1 suggestion');
  document.querySelector('[data-ec="apply"]').click();
  assert.equal(editor.textContent.trim(), 'Sorry to keep you waiting. May we have a discussion on something?');
  assert.equal(editor.querySelector('b').textContent,'have');
  assert.equal(editor.querySelector('i').textContent,'something');
  assert.equal(document.querySelector('[data-ec="apply"]'), null);
  assert.equal(db.calls.length, writes);
});

test('English Coach live feedback corrects both reported everyday sentences as they are typed', async t => {
  const timers = new Map();
  const { api, document, window, db } = await app(t, { startupTimers: timers });
  api.showTab('knowledge');
  document.querySelector('[data-mmk="tab"][data-mode="english"]').click();
  const editor = document.getElementById('ecEditor');
  const writes = db.calls.length;
  const examples = [
    ['<p><strong>Todays</strong> is a very good <em>days</em>.</p>', 'Today is a very good day.'],
    ['<p>how are <strong>your</strong> doing?</p>', 'How are you doing?'],
  ];
  for (const [draft, corrected] of examples) {
    editor.innerHTML = draft;
    editor.dispatchEvent(new window.Event('input', { bubbles: true }));
    const pending = [...timers.values()].find(timer => timer.delay === 320);
    assert.ok(pending);
    pending.callback();
    assert.equal(document.getElementById('ecCount').textContent, '2 suggestions');
    assert.equal(document.querySelectorAll('#ecIssues [data-ec="read-rule"]').length, 2);
    document.querySelector('#ecIssues [data-ec="apply"]').click();
    assert.equal(document.getElementById('ecCount').textContent, '1 suggestion');
    document.querySelector('#ecIssues [data-ec="apply"]').click();
    assert.equal(editor.textContent, corrected);
    assert.match(document.getElementById('ecIssues').textContent, /No suggestions/);
    assert.equal(editor.querySelector('strong').textContent, corrected.startsWith('Today') ? 'Today' : 'you');
    assert.equal(editor.querySelector('em')?.textContent, corrected.startsWith('Today') ? 'day' : undefined);
  }
  assert.equal(db.calls.length, writes);
});

test('English Coach live feedback corrects the reported time subject and refreshes stale suggestions', async t => {
  const timers = new Map();
  const { api, document, window } = await app(t, { startupTimers: timers });
  api.showTab('knowledge');
  document.querySelector('[data-mmk="tab"][data-mode="english"]').click();
  const editor = document.getElementById('ecEditor');
  const type = html => {
    editor.innerHTML = html;
    editor.dispatchEvent(new window.Event('input', { bubbles: true }));
  };
  const review = () => {
    const pending = [...timers.values()].find(timer => timer.delay === 320);
    assert.ok(pending, 'typing scheduled Live Feedback');
    pending.callback();
  };
  const apply = () => document.querySelector('#ecIssues [data-ec="apply"]');
  const count = document.getElementById('ecCount');
  type('<p><strong>today</strong> &nbsp; <em>are</em> a fun day.</p>');
  review();
  assert.equal(count.textContent, '2 suggestions');
  apply().click();
  apply().click();
  assert.equal(editor.textContent, 'Today \u00a0 is a fun day.');
  assert.equal(editor.querySelector('strong').textContent, 'Today');
  assert.equal(editor.querySelector('em').textContent, 'is');
  assert.equal(count.textContent, '');

  type('<p>Today are a fun day.</p>');
  review();
  assert.equal(count.textContent, '1 suggestion');
  const outdated = apply();
  type('<p>Today are you free?</p>');
  outdated.click();
  assert.equal(editor.textContent, 'Today are you free?');
  assert.equal(apply(), null);
});

test('English Coach live feedback corrects the question opener and missing helping verb', async t => {
  const { api, document, window } = await app(t);
  api.showTab('knowledge');
  document.querySelector('[data-mmk="tab"][data-mode="english"]').click();
  const editor = document.getElementById('ecEditor');
  const mode = document.getElementById('ecMode');
  const count = document.getElementById('ecCount');
  const issues = document.getElementById('ecIssues');
  for (const style of ['email', 'teams']) {
    editor.innerHTML = '<p>what much <strong>this</strong> <em>cost</em>?</p>';
    editor.dispatchEvent(new window.Event('input', { bubbles: true }));
    mode.value = style;
    mode.dispatchEvent(new window.Event('change', { bubbles: true }));
    assert.equal(count.textContent, '2 suggestions');
    assert.equal(issues.querySelectorAll('[data-ec="read-rule"]').length, 2);
    for (const left of ['1 suggestion', '']) {
      issues.querySelector('[data-ec="apply"]').click();
      assert.equal(count.textContent, left);
    }
    assert.equal(editor.textContent, 'How much does this cost?');
    assert.equal(editor.querySelector('strong').textContent, 'this');
    assert.equal(editor.querySelector('em').textContent, 'cost');
    assert.match(issues.textContent, /No suggestions/);
  }
});

test('English Coach reviews phone keyboard input even while composition is pending', async t => {
  const timers = new Map();
  const { api, document, window } = await app(t, { startupTimers: timers });
  api.showTab('knowledge');
  document.querySelector('[data-mmk="tab"][data-mode="english"]').click();
  const editor = document.getElementById('ecEditor');
  editor.focus();
  editor.dispatchEvent(new window.CompositionEvent('compositionstart', { bubbles: true }));
  editor.textContent = 'Me and my friend go to mall.';
  editor.dispatchEvent(new window.InputEvent('input', {
    bubbles: true, inputType: 'insertCompositionText', isComposing: true,
  }));
  const review = [...timers.values()].findLast(timer => timer.delay === 320);
  assert.ok(review, 'composition must not indefinitely delay feedback');
  review.callback();
  assert.equal(document.getElementById('ecCount').textContent, '2 suggestions');
  assert.equal(editor.textContent, 'Me and my friend go to mall.');
  assert.equal(document.activeElement, editor);

  const feedback = document.querySelector('[data-ec="show-feedback"]');
  assert.match(feedback.textContent, /2 suggestions/);
  feedback.click();
  assert.equal(document.activeElement.id, 'ecReviewTitle');
  const apply = () => document.querySelector('#ecIssues [data-ec="apply"]');
  apply().click();
  apply().click();
  assert.equal(editor.textContent, 'My friend and I go to the mall.');
  assert.match(feedback.textContent, /No suggestions/);
});

test('English Coach reviews a text replacement when the keyboard sends no input event', async t => {
  const timers = new Map();
  const { api, document, window } = await app(t, { startupTimers: timers });
  api.showTab('knowledge');
  document.querySelector('[data-mmk="tab"][data-mode="english"]').click();
  const editor = document.getElementById('ecEditor');
  editor.focus();
  editor.append(document.createTextNode('Please help test'));
  await settle();
  [...timers.values()].findLast(timer => timer.delay === 320)?.callback();

  editor.firstChild.data = 'Kindly your help to test';
  await settle();
  const review = [...timers.values()].findLast(timer => timer.delay === 320);
  assert.ok(review, 'an editor mutation should schedule feedback');
  review.callback();
  assert.equal(document.getElementById('ecCount').textContent, '1 suggestion');
  assert.match(document.getElementById('ecIssues').textContent, /Please help/);
  const stored = Object.keys(window.localStorage).find(key => key.startsWith('workhub.english-coach.'));
  assert.equal(JSON.parse(window.localStorage.getItem(stored)).draft, 'Kindly your help to test');
});

test('English Coach restores feedback when returning to the page even without inline highlights', async t => {
  const timers = new Map();
  const { api, document, window } = await app(t, { startupTimers: timers });
  api.showTab('knowledge');
  document.querySelector('[data-mmk="tab"][data-mode="english"]').click();
  const editor = document.getElementById('ecEditor');
  const issues = document.getElementById('ecIssues');
  window.CSS ??= {};
  window.CSS.highlights = new Map();
  window.Highlight = class {
    constructor() { throw new Error('Custom highlights unavailable'); }
  };
  editor.textContent = 'What are her name?';
  editor.dispatchEvent(new window.InputEvent('input', { bubbles: true, inputType: 'insertText' }));
  window.dispatchEvent(new window.PageTransitionEvent('pagehide', { persisted: true }));
  assert.doesNotMatch(issues.textContent, /What is her name/);
  window.dispatchEvent(new window.PageTransitionEvent('pageshow', { persisted: true }));
  assert.equal(document.getElementById('ecCount').textContent, '1 suggestion');
  assert.match(issues.textContent, /What is her name/);
});

test('English Coach adds local worker corrections to live feedback and preserves formatting', async t => {
  const { api, document, window } = await app(t);
  const drafts = [], network = [];
  window.fetch = async url => { network.push(url); return {ok:false}; };
  window.Worker = class {
    constructor(url, options) {
      assert.equal(url.origin, window.location.origin);
      assert.equal(options.type, 'module');
    }
    postMessage(text) {
      drafts.push(text);
      const matches = [
        ['Me and my friend', 'My friend and I', 'PRONOUN', 'Grammar'],
        ['eror', 'error', 'SPELLING', 'Spelling'],
        ['speling', 'spelling', 'SPELLING', 'Spelling'],
      ].flatMap(([original, replacement, rule, category]) => {
        const start = text.indexOf(original);
        return start < 0 ? [] : [{
          start, end: start + original.length, rule, category,
          message: 'Check this wording.', replacements: [replacement],
        }];
      });
      queueMicrotask(() => this.onmessage({data:{matches}}));
    }
    terminate() {}
  };
  api.showTab('knowledge');
  document.querySelector('[data-mmk="tab"][data-mode="english"]').click();
  await settle();
  const networkBeforeDraft = network.length;
  const editor = document.getElementById('ecEditor');
  const mode = document.getElementById('ecMode');
  const status = document.getElementById('ecProofreaderStatus');
  const issues = document.getElementById('ecIssues');
  editor.innerHTML = '<p>Me and my friend go to the mall.</p><p>😀 This is an <strong>eror</strong> in the <em>speling</em>.</p>';
  editor.dispatchEvent(new window.InputEvent('input', { bubbles: true, inputType: 'insertText' }));
  mode.value = 'teams';
  mode.dispatchEvent(new window.Event('change', { bubbles: true }));
  assert.match(status.textContent, /Loading/);
  await settle();
  assert.deepEqual(drafts, ['Me and my friend go to the mall.\n😀 This is an eror in the speling.\n']);
  assert.equal(status.textContent, '');
  assert.equal(issues.querySelectorAll('[data-ec="apply"]').length, 3);
  assert.equal(issues.querySelectorAll('[data-ec="practice-rule"]').length, 1);

  for (let remaining = 2; remaining >= 0; remaining--) {
    issues.querySelector('[data-ec="apply"]').click();
    await settle();
    assert.equal(issues.querySelectorAll('[data-ec="apply"]').length, remaining);
  }
  assert.equal(editor.textContent, 'My friend and I go to the mall.😀 This is an error in the spelling.');
  assert.equal(editor.querySelector('strong').textContent, 'error');
  assert.equal(editor.querySelector('em').textContent, 'spelling');
  assert.equal(network.length, networkBeforeDraft);
});

test('English Coach discards a delayed proofread and keeps live rules available after worker failure', async t => {
  const { api, document, window } = await app(t);
  const drafts = [];
  let worker;
  window.Worker = class {
    constructor() { worker = this; }
    postMessage(text) { drafts.push(text); }
    terminate() {}
  };
  api.showTab('knowledge');
  document.querySelector('[data-mmk="tab"][data-mode="english"]').click();
  const editor = document.getElementById('ecEditor');
  const mode = document.getElementById('ecMode');
  const button = document.getElementById('ecProofreaderRetry');
  const setDraft = text => {
    editor.textContent = text;
    editor.dispatchEvent(new window.InputEvent('input', { bubbles: true, inputType: 'insertText' }));
    mode.dispatchEvent(new window.Event('change', { bubbles: true }));
  };
  setDraft('This is an eror.');
  setDraft('Me and my friend go to mall.');
  assert.deepEqual(drafts, ['This is an eror.']);
  worker.onmessage({data:{matches:[
    {start:11, end:15, rule:'SPELLING', message:'Check this spelling.', replacements:['error']},
  ]}});
  await settle();
  assert.deepEqual(drafts, ['This is an eror.', 'Me and my friend go to mall.']);
  assert.doesNotMatch(document.getElementById('ecIssues').textContent, /error/);
  assert.equal(editor.textContent, 'Me and my friend go to mall.');

  worker.onmessage({data:{error:true}});
  await settle();
  assert.match(document.getElementById('ecProofreaderStatus').textContent, /could not load/);
  assert.equal(button.hidden, false);
  assert.equal(document.querySelectorAll('#ecIssues [data-ec="apply"]').length, 2);
  assert.equal(drafts.length, 2);
  button.click();
  worker.onmessage({data:{matches:[]}});
  await settle();
  assert.equal(button.hidden, true);
  assert.equal(drafts.length, 3);
});

test('English Coach corrects agreement and joined subjects in a formatted draft in both writing modes', async t => {
  const { api, document, window } = await app(t);
  api.showTab('knowledge');
  document.querySelector('[data-mmk="tab"][data-mode="english"]').click();
  const editor = document.getElementById('ecEditor');
  const mode = document.getElementById('ecMode');
  const issues = document.getElementById('ecIssues');
  const apply = () => issues.querySelector('[data-ec="apply"]');
  for (const style of ['email', 'teams']) {
    editor.innerHTML = '<p>She asked, “<strong>what</strong> <em>are</em> her name?”</p>' +
      '<p>It is Friday. &nbsp;Me and my friend go to <strong>mall</strong>.</p>' +
      '<p>On Saturdays, me and my cousin visit the market. They invited me and my friend.</p>' +
      '<p>One of the invoices was misplaced. We updated there address yesterday.</p>' +
      '<p>Kindly your help to <em>test</em></p>';
    editor.dispatchEvent(new window.Event('input', { bubbles: true }));
    mode.value = style;
    mode.dispatchEvent(new window.Event('change', { bubbles: true }));

    assert.equal(issues.querySelectorAll('[data-ec="apply"]').length, 7, style);
    for (let left = 6; left >= 0; left--) {
      apply().click();
      assert.equal(issues.querySelectorAll('[data-ec="apply"]').length, left, style);
    }
    assert.equal(editor.querySelector('strong').textContent, 'What');
    assert.equal(editor.querySelector('em').textContent, 'is');
    assert.deepEqual([...editor.querySelectorAll('p')].map(p => p.textContent), [
      'She asked, “What is her name?”',
      'It is Friday. \u00a0My friend and I go to the mall.',
      'On Saturdays, my cousin and I visit the market. They invited me and my friend.',
      'One of the invoices was misplaced. We updated their address yesterday.',
      'Please help test',
    ]);
    assert.match(issues.textContent, /No suggestions/);
  }
});

test('English Coach shows a grammar correction, a modifier review and an Email-only style suggestion', async t => {
  const { api, document, window } = await app(t);
  api.showTab('knowledge');
  document.querySelector('[data-mmk="tab"][data-mode="english"]').click();
  const editor = document.getElementById('ecEditor');
  const mode = document.getElementById('ecMode');
  const issues = document.getElementById('ecIssues');
  const changeMode = style => {
    mode.value = style;
    mode.dispatchEvent(new window.Event('change', { bubbles: true }));
  };
  const categories = () => [...issues.querySelectorAll('.ec-category')].map(node => node.textContent);

  editor.innerHTML = '<p>Everyone in the class <strong>have</strong> finished their test.</p>' +
    '<p>Who did you give the book to?</p><p>Walking down the street, the trees were beautiful.</p>';
  editor.dispatchEvent(new window.Event('input', { bubbles: true }));
  changeMode('email');
  assert.deepEqual(categories(), ['Grammar', 'Formal style', 'Review']);
  issues.querySelector('[data-ec="apply"]').click();
  assert.equal(editor.querySelector('strong').textContent, 'has');
  assert.deepEqual(categories(), ['Formal style', 'Review']);

  changeMode('teams');
  assert.deepEqual(categories(), ['Review']);
  assert.equal(issues.querySelector('[data-ec="apply"]'), null);
  assert.match(issues.textContent, /I saw that the trees were beautiful/);
  issues.querySelector('[data-ec="read-rule"]').click();
  assert.equal(document.getElementById('egHeading').textContent, 'Participle clauses');
});

test('English Coach live feedback reviews multiple grammar topics, links their lessons and preserves draft formatting', async t => {
  const timers = new Map();
  const { api, document, window, db } = await app(t, { startupTimers: timers });
  const click = selector => {
    const element = document.querySelector(selector);
    assert.ok(element, selector);
    element.click();
  };
  api.showTab('knowledge');
  click('[data-mmk="tab"][data-mode="english"]');
  const sample = '<p>Yesterday I <strong>go</strong> to the office. I sent <em>a email</em>.</p>' +
    '<p>The report was <strong>send</strong> yesterday. The file arrived, the attachment was empty.</p>';
  let editor = document.getElementById('ecEditor');
  const writes = db.calls.length;
  editor.innerHTML = sample;
  editor.dispatchEvent(new window.Event('input', { bubbles: true }));
  const pending = [...timers].find(([, timer]) => timer.delay === 320);
  assert.ok(pending, 'checking is scheduled from the input event');
  pending[1].callback();
  assert.equal(document.getElementById('ecCount').textContent, '4 suggestions');
  assert.deepEqual(
    [...document.querySelectorAll('#ecIssues ins')].map(node => node.textContent),
    ['Yesterday I went', 'an email', 'The report was sent']
  );
  assert.equal(document.querySelector('.ec-review-quote').closest('li').querySelector('[data-ec="apply"]'), null);

  click('#ecIssues [data-ec="read-rule"]');
  assert.equal(document.getElementById('egHeading').textContent, window.WorkHubEnglishGrammarData.byId.get('past-simple').title);
  assert.match(document.querySelector('.eg-feedback-note').textContent, /Live Feedback.*as you type/);
  click('.eg-article-nav [data-ec="screen"][data-screen="draft"]');
  editor = document.getElementById('ecEditor');
  assert.equal(editor.innerHTML, sample);

  const mode = document.getElementById('ecMode');
  mode.value = 'teams';
  mode.dispatchEvent(new window.Event('change', { bubbles: true }));
  for (let left = 3; left >= 1; left--) {
    click('[data-ec="apply"]');
    assert.equal(document.getElementById('ecCount').textContent, left === 1 ? '1 suggestion' : left + ' suggestions');
  }
  assert.equal(editor.querySelector('strong').textContent, 'went');
  assert.equal(editor.querySelector('em').textContent, 'an email');
  assert.equal(editor.querySelector('p + p strong').textContent, 'sent');
  assert.match(editor.textContent, /The file arrived, the attachment was empty\./);
  click('[data-ec="dismiss"]');
  assert.match(document.getElementById('ecIssues').textContent, /No suggestions/);

  click('[data-ec="screen"][data-screen="grammar"]');
  click('[data-eg="all"]');
  assert.match(document.querySelector('.eg-intro').textContent, /89 lessons/);
  click('[data-eg="open"][data-value="unless"]');
  assert.match(document.querySelector('.eg-feedback-note').textContent, /Review in context.*exception/);
  assert.equal(db.calls.length, writes);
});


test('Grammar Library opens from live feedback, preserves a draft and saves lesson progress', async t => {
  const { api, document, window, db } = await app(t);
  const click = selector => {
    const element = document.querySelector(selector);
    assert.ok(element, selector);
    element.click();
  };
  api.showTab('knowledge');
  click('[data-mmk="tab"][data-mode="english"]');
  const editor = document.getElementById('ecEditor');
  const sample = '<p>I have <strong>wrote</strong> the email.</p>';
  editor.innerHTML = sample;
  editor.dispatchEvent(new window.Event('input', { bubbles: true }));
  const mode = document.getElementById('ecMode');
  mode.dispatchEvent(new window.Event('change', { bubbles:true }));
  const writes = db.calls.length;

  click('[data-ec="read-rule"]');
  assert.equal(document.getElementById('egHeading').textContent, 'Past participles');
  assert.match(document.querySelector('.eg-explanation').textContent,/verb form/);
  click('[data-eg="answer"][data-value="incorrect"]');
  assert.match(document.getElementById('egFeedback').textContent,/Try again/);
  assert.equal(document.getElementById('egCompleted').hidden,true);
  click('[data-eg="answer"][data-value="correct"]');
  click('[data-eg="answer"][data-value="correct"]');
  assert.match(document.getElementById('egFeedback').textContent,/Correct.*Written/s);
  assert.equal(document.getElementById('egCompleted').hidden,false);
  click('.eg-article-nav [data-ec="screen"][data-screen="draft"]');
  assert.equal(document.getElementById('ecEditor').innerHTML,sample);
  click('[data-ec="screen"][data-screen="grammar"]');
  click('[data-eg="all"]');
  assert.match(document.querySelector('.eg-progress').textContent,/1 of 100/);
  const search = document.getElementById('egSearch');
  search.value = 'past participles';
  search.dispatchEvent(new window.Event('input', { bubbles:true }));
  assert.ok(document.querySelector('#egResults [data-value="past-participles"]'));
  const level = document.getElementById('egLevel');
  level.value = 'Foundations';
  level.dispatchEvent(new window.Event('change', { bubbles:true }));
  assert.equal(document.querySelector('#egResults [data-value="past-participles"]'),null);
  assert.equal(db.calls.length,writes);

  const storedKey = [...Object.keys(window.localStorage)].find(key => key.startsWith('workhub.english-coach.v1:'));
  const stored = window.localStorage.getItem(storedKey);
  const reopened = await app(t,{ storage:{[storedKey]:stored} });
  reopened.api.showTab('knowledge');
  reopened.document.querySelector('[data-mmk="tab"][data-mode="english"]').click();
  reopened.document.querySelector('[data-ec="screen"][data-screen="grammar"]').click();
  assert.match(reopened.document.querySelector('.eg-progress').textContent,/1 of 100/);
  reopened.document.querySelector('.eg-intro [data-eg="open"]').click();
  assert.equal(reopened.document.getElementById('egHeading').textContent,'Past participles');
});


test('Wordcraft opens from Knowledge and keeps draft, practice and vocabulary private to the browser account', async t => {
  const ctx = await app(t);
  const { api, document, window, db } = ctx;
  const click = selector => {
    const button = document.querySelector(selector);
    assert.ok(button, selector);
    button.click();
  };
  api.showTab('knowledge');
  assert.equal(document.querySelector('[data-mmk="tab"][data-mode="english"]').textContent,'Wordcraft');
  click('[data-mmk="tab"][data-mode="english"]');
  assert.equal(document.querySelector('#ecWorkspace h2').textContent,'Wordcraft');
  assert.equal(document.querySelector('#ecWorkspace .ec-tabs').getAttribute('aria-label'),'Wordcraft sections');
  const draft = document.getElementById('ecEditor');
  assert.ok(draft);
  const writes = db.calls.length;
  draft.innerHTML = '<p><strong>The changes is ready.</strong></p><ul><li>Confirm the PO</li></ul>';
  draft.dispatchEvent(new window.Event('input',{bubbles:true}));
  const mode = document.getElementById('ecMode');
  mode.value = 'teams';
  mode.dispatchEvent(new window.Event('change',{bubbles:true}));
  assert.match(document.getElementById('ecIssues').textContent,/The changes are/);
  let formats;
  window.ClipboardItem = class { constructor(value) { this.value = value; } };
  Object.defineProperty(window.navigator,'clipboard',{configurable:true,value:{write:async items=>{formats=items[0].value;}}});
  click('[data-ec="copy-rich"]');
  await settle();
  assert.match(await formats['text/html'].text(), /<strong>The changes is ready.<\/strong>/);
  assert.equal(await formats['text/plain'].text(),'The changes is ready.\n• Confirm the PO');
  click('[data-ec="practice-rule"]');
  assert.match(document.getElementById('ecPane').textContent,/The files ___ ready/);
  click('[data-ec="exercise"][data-choice="0"]');
  assert.match(document.querySelector('.ec-practice-result').textContent,/Correct/);
  click('[data-ec="screen"][data-screen="vocabulary"]');
  click('[data-ec="save-example"][data-index="0"]');
  click('[data-ec="reveal"]');
  assert.match(document.querySelector('.ec-recall-answer').textContent,/Could you confirm/);
  click('[data-ec="screen"][data-screen="draft"]');
  assert.equal(document.getElementById('ecEditor').innerHTML,'<p><strong>The changes is ready.</strong></p><ul><li>Confirm the PO</li></ul>');
  api.showTab('tasks');
  api.showTab('knowledge');
  assert.match(document.getElementById('ecEditor').textContent,/Confirm the PO/);
  assert.equal(db.calls.length,writes);
  api.cloud.generation++;
  api.cloud.user = { id:'different-account' };
  api.showTab('knowledge');
  assert.equal(document.getElementById('ecEditor'),null);
  assert.ok(!document.getElementById('view').textContent.includes('The changes is ready'));
});


test('Implementation workshops: complete once, publish scoped records, and keep them across cloud reload', async t => {
  const { api, document, window, db } = await app(t);
  const projectId = api.state().activeProjectId;
  addCompany(api, document, 'North company');
  await settle();
  const companyId = api.state().projectCompanies.find(row => row.name === 'North company').id;
  const click = selector => {
    const button = document.querySelector(selector);
    assert.ok(button, selector);
    button.click();
  };
  const submit = values => {
    const form = document.getElementById('iwForm');
    fill(form, values);
    submitLocal(window, form);
    return form;
  };
  api.showTab('specs');
  click('[data-action="project-view"][data-view="implementation"]');
  await settle();
  click('[data-iw="workshop"]');
  submit({ name:'Inventory ownership workshop', scope:'North plant' });
  const topic = document.getElementById('iwTopic');
  topic.value = 'responsibilities';
  topic.dispatchEvent(new window.Event('change', { bubbles:true }));
  assert.match(document.querySelector('#iwQuestions h3').textContent, /Departments & responsibilities/);
  click('[data-iw="answer"][data-question="responsibilities-1"]');
  submit({ status:'Agreed', decision:'Warehouse posts receipts. Quality approves release.', requirement:'Post on the same day', owner:'Warehouse', confirmedBy:'Site lead', confirmedOn:'2026-11-27', due:'2026-12-04', itemTitle:'Configure receipt approval' });
  click('[data-iw="answer"][data-question="responsibilities-2"]');
  submit({ status:'Open', owner:'Finance' });
  click('[data-iw="complete"]');
  assert.match(document.getElementById('toast').textContent, /resolve the open follow-ups/i);
  assert.equal(api.state().projectDecisions.length, 0);
  click('[data-iw="answer"][data-question="responsibilities-2"]');
  submit({ status:'Agreed', decision:'Finance owns invoice verification.' });
  click('[data-iw="complete"]');
  assert.match(document.getElementById('iwForm').textContent, /2 agreed decisions.*1 Project Item/s);
  const stale = document.getElementById('iwForm');
  api.mutate(d => {
    d.projects.find(row => row.id === projectId).implementationWorkshops[0].answers['responsibilities-2'].decision += ' AP backs up.';
  });
  submit({ companyId, itemType:'Blueprint' });
  assert.match(document.getElementById('toast').textContent, /workshop changed/i);
  assert.equal(api.state().specs.length, 0);
  api.closeModal();
  click('[data-iw="complete"]');
  const completed = submit({ companyId, itemType:'Blueprint' });
  assert.equal(document.getElementById('modal').open, false, document.getElementById('toast').textContent);
  submitLocal(window, completed);
  submitLocal(window, stale);
  await settle();
  const workshop = api.state().projects.find(row => row.id === projectId).implementationWorkshops[0];
  assert.equal(workshop.completion.outputs.length, 2);
  const decision = api.state().projectDecisions.find(row => row.id === workshop.completion.outputs[0].decisionId);
  assert.equal(decision.companyId, companyId);
  assert.equal(decision.owner, 'Warehouse');
  assert.equal(decision.date, '2026-11-27');
  assert.equal(decision.category, 'Departments & responsibilities');
  assert.equal(api.state().projectDecisions.length, 2);
  const item = api.state().specs[0];
  assert.equal(api.state().specs.length, 1);
  assert.equal(item.id, workshop.completion.outputs[0].itemId);
  assert.equal(item.description, 'Configure receipt approval');
  assert.equal(item.dueDate, '2026-12-04');
  assert.equal(item.companyId, companyId);
  assert.equal(item.status, 'Not yet Started');
  assert.match(item.remarks, /Responsible department or person\nWarehouse/);
  assert.equal(document.querySelector('[data-iw="complete"]'), null);
  click('[data-action="project-view"][data-view="overview"]');
  await settle();
  assert.match(document.querySelector('.iw-summary').textContent, /Inventory ownership workshop.*2 published decisions.*1 Project Item/s);
  api.showCompanies();
  assert.match(document.querySelector('.iw-summary').textContent, /Departments & responsibilities.*Warehouse posts receipts/s);
  click('[data-action="project-view"][data-view="items"]');
  await settle();
  assert.match(document.getElementById('view').textContent, /Configure receipt approval/);
  await api.flushCloud();
  const snapshot = api.parseBackup(JSON.stringify(db.row.document));
  assert.equal(snapshot.projectDecisions.length, 2);
  assert.equal(snapshot.projects.find(row => row.id === projectId).implementationWorkshops[0].completion.outputs[0].itemId, item.id);
  const reopened = await app(t, { login:false, remote:copy(db.row) });
  await reopened.api.loadCloud(sessionUser);
  reopened.api.showCompanies();
  assert.match(reopened.document.querySelector('.iw-summary').textContent, /Finance owns invoice verification\. AP backs up\./);
});

function showSubjectShelf(ctx) {
  ctx.api.showTab('snippets');
  ctx.document.querySelector('[data-wl="shelf"][data-shelf="subjects"]').click();
}
async function addSubjectTemplate(ctx, title, body) {
  const { api, document, window } = ctx;
  showSubjectShelf(ctx);
  document.querySelector('[data-wl="subject-new"]').click();
  const form = document.getElementById('wlSubject');
  fill(form, {title, body});
  submitLocal(window, form);
  await settle();
  assert.equal(document.getElementById('modal').open, false, document.getElementById('toast').textContent);
  return api.state().workhub.workLibrary.snippets.find(s => s.kind === 'email-subject' && s.title === title);
}

test('Email subject templates: dynamic fields, record prefills, live preview and clipboard stay independent of saved data', async t => {
  const ctx = await app(t);
  const { api, document, window, db } = ctx;
  const ticket = addWishlistTicket(api, document);
  const task = addMainTask(api, document, 'Release purchase order');
  api.mutate(d => { d.tasks.find(r => r.id === task).trNumber = 'DEVK900012'; });
  const body = '[{system}] {ticket} – {topic} – {ticket} ({today})';
  const template = await addSubjectTemplate(ctx, 'UAT request', body);
  const writes = db.calls.length;
  document.querySelector('[data-wl="compose"]').click();
  const form = document.getElementById('wlCompose');
  assert.equal(form.querySelectorAll('[data-placeholder="ticket"]').length, 1);
  assert.equal(form.elements.sourceRecord.disabled, true);
  assert.equal(form.querySelector('[data-wl="copy"]').disabled, true);
  assert.equal(form.elements.namedItem('copyFormat'), null);
  const date = form.elements.p_today.value;
  assert.match(date, /^\d{4}-\d{2}-\d{2}$/);
  changeBookingField(window, form, 'sourceKind', 'tickets');
  changeBookingField(window, form, 'sourceRecord', ticket);
  assert.equal(form.elements.p_system.value, 'S4Q');
  assert.equal(form.elements.p_ticket.value, 'AMS-2048');
  const topic = 'UAT <urgent> & review';
  form.elements.p_topic.value = topic;
  form.elements.p_topic.dispatchEvent(new window.Event('input', {bubbles:true}));
  const expected = `[S4Q] AMS-2048 – ${topic} – AMS-2048 (${date})`;
  assert.equal(document.getElementById('wlMessagePreview').value, expected);
  assert.equal(document.getElementById('wlRichPreview'), null);
  let copied = '';
  Object.defineProperty(window.navigator, 'clipboard', {configurable:true,value:{writeText:async text => { copied = text; }}});
  form.querySelector('[data-wl="copy"]').click();
  await settle();
  assert.equal(copied, expected);
  assert.equal(db.calls.length, writes);
  assert.equal(api.state().workhub.workLibrary.snippets.find(s => s.id === template.id).body, body);
  changeBookingField(window, form, 'sourceKind', '');
  assert.equal(form.elements.p_system.value, '');
  assert.equal(form.elements.p_ticket.value, '');
  assert.equal(form.elements.p_topic.value, topic);
  assert.equal(form.querySelector('[data-wl="copy"]').disabled, true);
  api.closeModal();
  await addSubjectTemplate(ctx, 'Transport handover', '{task} – {tr_number}');
  const card = [...document.querySelectorAll('#wlSubjectCards article')].find(row => row.textContent.includes('Transport handover'));
  card.querySelector('[data-wl="compose"]').click();
  const next = document.getElementById('wlCompose');
  changeBookingField(window, next, 'sourceKind', 'tasks');
  changeBookingField(window, next, 'sourceRecord', task);
  assert.equal(document.getElementById('wlMessagePreview').value, 'Release purchase order – DEVK900012');
  Object.defineProperty(window.navigator, 'clipboard', {configurable:true,value:{writeText:async () => {throw Error('Unavailable');}}});
  next.querySelector('[data-wl="copy"]').click();
  await settle();
  const preview = document.getElementById('wlMessagePreview');
  assert.equal(document.activeElement, preview);
  assert.equal(preview.selectionEnd - preview.selectionStart, preview.value.length);
});

test('Email subject templates: add, search, edit, remove and undo survive cloud reload and keep message bundles separate', async t => {
  const ctx = await app(t);
  const { api, document, window, db } = ctx;
  api.showTab('snippets');
  await api.hub.library.handle({dataset:{wl:'snippet-example'}});
  const message = copy(api.state().workhub.workLibrary.snippets[0]);
  const s = await addSubjectTemplate(ctx, 'Supplier follow-up', 'Follow up on {po_number}');
  const search = document.getElementById('wlSubjectSearch');
  search.value = 'po_number'; search.dispatchEvent(new window.Event('input',{bubbles:true}));
  assert.equal(document.querySelectorAll('#wlSubjectCards article').length, 1);
  search.value = 'absent'; search.dispatchEvent(new window.Event('input',{bubbles:true}));
  assert.match(document.getElementById('wlSubjectCards').textContent, /No matching/);
  search.value = ''; search.dispatchEvent(new window.Event('input',{bubbles:true}));
  document.querySelector('[data-wl="subject-edit"]').click();
  const f = document.getElementById('wlSubject');
  f.elements.body.value = 'Status – draft';
  f.elements.body.setSelectionRange(9,14);
  f.querySelector('[data-wl="insert-placeholder"][data-field="project"]').click();
  assert.equal(f.elements.body.value, 'Status – {project}');
  f.elements.title.value = 'Project status';
  submitLocal(window, f);
  await settle();
  const saved = api.state().workhub.workLibrary.snippets.find(row => row.id === s.id);
  assert.equal(saved.body, 'Status – {project}');
  assert.equal(saved.createdAt, s.createdAt);
  document.querySelector('[data-wl="shelf"][data-shelf="messages"]').click();
  assert.equal(document.querySelectorAll('#wlSnippetCards article').length, 1);
  assert.ok(!document.getElementById('wlSnippetCards').textContent.includes('Project status'));
  const ticket = addWishlistTicket(api, document);
  api.hub.library.chooseSnippet('tickets',ticket);
  assert.equal(document.querySelector(`#modal [data-wl="compose"][data-id="${s.id}"]`), null);
  api.closeModal();
  showSubjectShelf(ctx);
  document.querySelector('[data-wl="snippet-remove"]').click();
  await settle();
  assert.ok(!api.state().workhub.workLibrary.snippets.some(row => row.id === s.id));
  document.getElementById('wlUndo').click();
  await settle();
  await api.flushCloud();
  const restored = api.parseBackup(api.payload(api.state()));
  assert.deepEqual(copy(restored.workhub.workLibrary.snippets.find(row => row.id === message.id)), message);
  assert.deepEqual(copy(restored.workhub.workLibrary.snippets.find(row => row.id === s.id)), copy(saved));
  const reopened = await app(t,{login:false,remote:copy(db.row)});
  await reopened.api.loadCloud(sessionUser);
  await settle();
  showSubjectShelf(reopened);
  assert.match(reopened.document.querySelector('#wlSubjectCards article').textContent, /Project status.*Status – \{project\}/s);
});

test('Email subject templates: static subjects, stale drafts and account permissions', async t => {
  const ctx = await app(t);
  const { api, document, window, db } = ctx;
  const s = await addSubjectTemplate(ctx, 'Weekly update', 'Weekly purchasing update');
  document.querySelector('[data-wl="compose"]').click();
  const form = document.getElementById('wlCompose');
  assert.equal(form.querySelectorAll('[data-placeholder]').length, 0);
  assert.equal(form.querySelector('[data-wl="copy"]').disabled, false);
  api.mutate(d => { d.workhub.workLibrary.snippets.find(row => row.id === s.id).body = 'Updated wording'; });
  await assert.rejects(api.hub.library.copyMessage(), /current wording/);
  api.closeModal();
  document.querySelector('[data-wl="subject-edit"]').click();
  let editor = document.getElementById('wlSubject');
  api.mutate(d => { d.workhub.workLibrary.snippets.find(row => row.id === s.id).title = 'Remote name'; });
  await settle();
  const writes = db.calls.length;
  assert.throws(() => api.hub.library.submit(editor), /template changed/);
  assert.equal(db.calls.length, writes);
  api.closeModal();
  document.querySelector('[data-wl="subject-new"]').click();
  editor = document.getElementById('wlSubject');
  fill(editor,{title:'Unfinished draft',body:'Private {topic}'});
  api.cloud.generation++;
  assert.throws(() => api.hub.library.submit(editor), /Reopen/);
  assert.equal(db.calls.length, writes);
  api.closeModal();
  db.access = {...api.access.snapshot(),role:'member',version:2,permissions:window.WorkHubAccessCatalog.preset('view')};
  await api.access.load(api.cloud.user);
  showSubjectShelf(ctx);
  assert.ok(document.querySelector('#wlSubjectCards [data-wl="compose"]'));
  assert.equal(document.querySelector('[data-wl="subject-new"],[data-wl="subject-edit"],#wlSubjectCards [data-wl="snippet-remove"]'), null);
});
function rect(left,top,width,height){return{left,top,width,height,right:left+width,bottom:top+height,x:left,y:top};}

test('Momo world: rename follows account, backup and controls without treating names as markup',async t=>{
 const {api,document,window,db}=await app(t),ui=api.hub.adventures;
 ui.renameForm();let f=document.getElementById('momoNameForm');f.elements.namedItem('mascotName').value='<b>Mini</b>';submitLocal(window,f);await settle();
 assert.equal(api.state().workhub.preferences.mascotName,'<b>Mini</b>');assert.equal(db.calls.length,1);assert.equal(db.row.document.data.workhub.preferences.mascotName,'<b>Mini</b>');
 assert.equal(api.parseBackup(api.payload(api.state())).workhub.preferences.mascotName,'<b>Mini</b>');
 api.hub.life.menu();const menu=document.getElementById('hubMomoMenu');assert.equal(menu.querySelector('#momoMenuTitle').textContent,'<b>Mini</b>');assert.equal(menu.querySelector('b'),null);assert.match(document.querySelector('#hubPet>button').getAttribute('aria-label'),/^<b>Mini<\/b>,/);
 menu.querySelector('[data-adventure="rename"]').click();f=document.getElementById('momoNameForm');assert.equal(f.elements.namedItem('mascotName').value,'<b>Mini</b>');assert.equal(f.querySelector('b'),null);f.elements.namedItem('mascotName').value='x'.repeat(33);submitLocal(window,f);assert.equal(api.state().workhub.preferences.mascotName,'<b>Mini</b>');assert.match(document.getElementById('toast').textContent,/1–32/);api.closeModal();
 api.hub.moments.settings();assert.match(document.getElementById('momentsSettingsForm').textContent,/<b>Mini<\/b>/);assert.equal(document.querySelector('#momentsSettingsForm b'),null);api.closeModal();
 api.hub.setTool('theme');api.showTab('studio');assert.match(document.getElementById('hubTheme').textContent,/Show <b>Mini<\/b>/);assert.equal(document.querySelector('#hubTheme label b'),null);
 const reopened=await app(t,{remote:copy(db.row),login:false});await reopened.api.loadCloud(sessionUser);await settle();assert.equal(reopened.api.hub.adventures.snapshot().name,'<b>Mini</b>');
 const bad=copy(api.state());bad.workhub.preferences.mascotName='bad\nname';assert.throws(()=>api.validate(bad),/companion name/);
});

test('Companion action panel groups every control and supports keyboard switching and dismissal', async t => {
  const { api, document, window } = await app(t);
  api.hub.life.menu();
  const menu = document.getElementById('hubMomoMenu');
  const tabs = [...menu.querySelectorAll('[role="tab"]')];
  const panels = [...menu.querySelectorAll('[role="tabpanel"]')];
  assert.deepEqual(tabs.map(tab => tab.textContent), ['Play', 'Explore', 'Rest', 'Settings']);
  assert.equal(menu.querySelectorAll('.momo-menu-actions button').length, 25);
  assert.equal(new Set([...menu.querySelectorAll('.momo-menu-actions button')].map(button =>
    button.dataset.momo || button.dataset.adventure
  )).size, 25);
  assert.deepEqual(panels.map(panel => panel.hidden), [false, true, true, true]);
  assert.equal(document.activeElement, tabs[0]);

  const press = key => document.activeElement.dispatchEvent(
    new window.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })
  );
  press('ArrowLeft');
  assert.equal(document.activeElement, tabs[3]);
  assert.equal(tabs[3].getAttribute('aria-selected'), 'true');
  assert.equal(panels[3].hidden, false);
  assert.ok(panels[3].querySelector('[data-momo="wardrobe"]'));
  assert.ok(panels[3].querySelector('[data-adventure="settings"]'));
  press('Home');
  assert.equal(document.activeElement, tabs[0]);
  tabs[2].click();
  assert.equal(document.activeElement, tabs[2]);
  assert.ok(panels[2].querySelector('[data-momo="home"]'));
  assert.deepEqual(tabs.map(tab => tab.tabIndex), [-1, -1, 0, -1]);
  press('Escape');
  assert.equal(menu.isConnected, false);
  assert.equal(document.activeElement, document.querySelector('#hubPet > button'));

  api.hub.life.menu();
  document.getElementById('tabs').click();
  assert.equal(document.getElementById('hubMomoMenu'), null);
});

test('Momo world: opening greeting waits for forms, waves once, and resets for the next account',async t=>{
 const {api,document,window,db}=await app(t,{adventures:true,styles:true}),ui=api.hub.adventures;let clock=window.Date.now();window.Date.now=()=>clock;
 api.editRecord('tasks');clock+=6000;ui.tick();assert.equal(ui.snapshot().pendingGreeting,true);assert.equal(document.getElementById('hubPet').dataset.adventure,undefined);
 api.closeModal();document.activeElement?.blur();ui.tick();assert.equal(ui.snapshot().active.kind,'greeting');assert.equal(document.getElementById('hubPet').dataset.pose,'idle-wave');assert.match(window.getComputedStyle(document.querySelector('#hubPet .momo-arm-right')).animation,/world-wave/);assert.match(document.getElementById('hubPetBubble').textContent,/Haidid/);assert.equal(ui.snapshot().pendingGreeting,false);
 clock+=7000;ui.tick();assert.equal(ui.snapshot().active,null);api.showTab('tickets');ui.tick();assert.equal(ui.snapshot().pendingGreeting,false);assert.notEqual(ui.snapshot().active?.kind,'greeting');
 api.cloud.user={id:'22222222-2222-4222-8222-222222222222'};ui.mount();assert.equal(ui.snapshot().pendingGreeting,true);assert.equal(document.getElementById('hubPetBubble').hidden,true);assert.equal(db.calls.length,0);
});

test('Momo world: quiet time defers greetings and reduced motion delivers a still greeting',async t=>{
 const {api,window,document}=await app(t,{adventures:true,storage:{'mm-tracker.momo-chatter.v1':'quiet'}}),ui=api.hub.adventures;const clock=window.Date.now()+6000;window.Date.now=()=>clock;ui.tick();assert.equal(ui.snapshot().pendingGreeting,true);
 window.localStorage.removeItem('mm-tracker.momo-chatter.v1');window.matchMedia=()=>({matches:true});ui.tick();assert.equal(ui.snapshot().pendingGreeting,false);assert.equal(ui.snapshot().active,null);assert.match(document.getElementById('hubPetBubble').textContent,/Haidid/);assert.notEqual(document.getElementById('hubPet').dataset.pose,'idle-wave');
});

test('Momo world: all fourteen additional visitors have artwork and survive scrolling',async t=>{
 const {api,document,window,db}=await app(t),world=api.hub.atmosphere;const old=['butterfly','bird','firefly'],added=world.visitorKinds.filter(k=>!old.includes(k));assert.equal(added.length,14);assert.equal(new Set(added).size,14);
 for(const kind of added){assert.equal(world.invite(kind),true,kind);const visitor=document.querySelector('.hub-visitor');assert.equal(visitor.dataset.visitor,kind);assert.ok(visitor.querySelector('svg path'));window.dispatchEvent(new window.Event('scroll'));world.sync();assert.equal(document.querySelector('.hub-visitor'),visitor);world.clearVisitor();}
 assert.equal(world.invite('rabbit'),true);const visitor=document.querySelector('.hub-visitor');world.positionVisitor(80,160);visitor.click();assert.equal(visitor.style.left,'80px');assert.equal(visitor.style.top,'160px');assert.equal(visitor.classList.contains('is-greeted'),true);assert.equal(db.calls.length,0);
});

test('Momo world: eight landscapes and seven weathers preview locally, retire old aurora choices and rotate without changing records',async t=>{
 const ctx=await app(t,{styles:true,storage:{'mm-tracker.atmosphere.v1':JSON.stringify({weather:'aurora'})}}),{api,window,document,db}=ctx,world=api.hub.atmosphere,before=JSON.stringify(api.state());assert.equal(Object.keys(world.scenes).length,8);assert.equal(Object.keys(world.weathers).length,7);assert.equal(world.snapshot().preferences.weather,'random');assert.notEqual(world.snapshot().weather,'aurora');assert.equal(document.querySelector('.world-aurora'),null);
 await atmosphereChoices(ctx,{scenery:'coast',weather:'snow'});assert.equal(world.snapshot().scenery,'coast');assert.equal(document.body.dataset.weather,'snow');assert.equal(window.getComputedStyle(document.querySelector('#hubAtmosphereCard .world-snow')).display,'inline');assert.equal(window.getComputedStyle(document.querySelector('#hubAtmosphereCard .world-rain')).display,'none');assert.equal(window.getComputedStyle(document.querySelector('#hubAtmosphereCard .world-scene-coast')).display,'inline');assert.equal(window.getComputedStyle(document.querySelector('#hubAtmosphereCard .world-scene-forest')).display,'none');
 world.settings();let f=document.getElementById('atmosphereForm');assert.equal(f.querySelector('[value="aurora"]'),null);f.elements.namedItem('scenery').value='forest';f.elements.namedItem('scenery').dispatchEvent(new window.Event('change',{bubbles:true}));assert.equal(document.getElementById('atmospherePreview').dataset.scenery,'forest');assert.equal(window.getComputedStyle(document.querySelector('#atmospherePreview .world-scene-coast')).display,'none');assert.equal(world.snapshot().scenery,'coast');api.closeModal();
 await atmosphereChoices(ctx,{scenery:'random',weather:'random'});const current=world.snapshot(),clock=window.Date.now();window.Date.now=()=>clock+600000;world.tick();assert.notEqual(world.snapshot().scenery,current.scenery);assert.notEqual(world.snapshot().weather,current.weather);assert.equal(JSON.stringify(api.state()),before);assert.equal(db.calls.length,0);
});

test('Momo world: umbrella reserves headroom, holds steady and cleans up across scenes and small screens',async t=>{
 const {api,document,window,frames,db}=await app(t,{styles:true}),life=api.hub.life,pet=document.getElementById('hubPet');
 Object.defineProperty(window,'innerWidth',{configurable:true,value:375});Object.defineProperty(window,'innerHeight',{configurable:true,value:220});pet.style.left='900px';pet.style.top='0px';assert.equal(life.umbrella(),true);assert.ok(document.querySelector('#hubMomoUmbrella .momo-umbrella-hand'));assert.equal(window.getComputedStyle(pet.querySelector('.momo-arm-right')).visibility,'hidden');
 let size=parseFloat(pet.style.width);assert.ok(parseFloat(pet.style.top)-size*.48>=11.99);assert.ok(parseFloat(pet.style.left)+size*1.08<=363.01);assert.ok(parseFloat(pet.style.top)+size<=208.01);assert.equal(pet.dataset.pose,'umbrella-walk');assert.equal(window.getComputedStyle(document.getElementById('hubMomoUmbrella')).left,pet.dataset.facing==='left'?'-6%':'10%');
 for(const [id,fn]of [...frames]){frames.delete(id);fn(window.performance.now()+4000);}assert.equal(pet.dataset.pose,'umbrella-rest');size=parseFloat(pet.style.width);assert.ok(parseFloat(pet.style.top)-size*.48>=11.99);
 life.scene({pose:'theatre'});assert.equal(document.getElementById('hubMomoUmbrella'),null);assert.equal(window.getComputedStyle(pet.querySelector('.momo-arm-right')).visibility,'visible');assert.equal(pet.hasAttribute('data-umbrella'),false);life.scene(null);api.editRecord('tasks');assert.equal(life.umbrella(),false);assert.equal(db.calls.length,0);
});

test('Momo world: visitor chase crosses the viewport, survives scrolling, and yields to a form',async t=>{
 const {api,document,window,db}=await app(t,{adventures:true,storage:adventureStorage({})}),ui=api.hub.adventures,world=api.hub.atmosphere;let clock=window.Date.now();window.Date.now=()=>clock;window.Math.random=()=>0;
 assert.equal(world.invite('fox'),true);clock+=4500;ui.tick();assert.equal(ui.snapshot().active.kind,'chase');assert.equal(api.hub.moments.snapshot().active,null);assert.equal(document.getElementById('hubPet').dataset.pose,'run');const visitor=document.querySelector('.hub-visitor');
 clock+=2500;ui.tick();const first=world.visitorPoint();clock+=3000;ui.tick();const second=world.visitorPoint();assert.ok(Math.abs(first.x-second.x)>150);window.dispatchEvent(new window.Event('scroll'));assert.equal(document.querySelector('.hub-visitor'),visitor);assert.equal(ui.snapshot().active.kind,'chase');
 api.editRecord('tasks');await settle();assert.equal(ui.snapshot().active,null);assert.equal(document.querySelector('.hub-visitor'),null);assert.equal(db.calls.length,0);
});

test('Momo world: fast sprint is finite, bounded, read only and unavailable during Focus or reduced motion',async t=>{
 const {api,document,window,frames,db}=await app(t),ui=api.hub.adventures,pet=document.getElementById('hubPet');const before=JSON.stringify(api.state()),left=pet.style.left;
 assert.equal(ui.sprint(),true);assert.ok(ui.snapshot().active.duration<=1550);assert.equal(pet.dataset.pose,'run');for(const [id,fn]of [...frames]){frames.delete(id);fn(window.performance.now()+1800);}assert.equal(ui.snapshot().active,null);assert.notEqual(pet.style.left,left);assert.ok(parseFloat(pet.style.left)>=12);assert.ok(parseFloat(pet.style.left)+parseFloat(pet.style.width)<=window.innerWidth-12);
 document.body.classList.add('hub-focus');assert.equal(ui.sprint(),false);document.body.classList.remove('hub-focus');window.matchMedia=()=>({matches:true});assert.equal(ui.sprint(),false);assert.equal(JSON.stringify(api.state()),before);assert.equal(db.calls.length,0);
});

test('Momo world: a section stretches visually while the real section, controls and records stay intact',async t=>{
 const {api,document,window,db}=await app(t,{styles:true}),ui=api.hub.adventures,card=document.querySelector('#view .hub-card');assert.ok(card);card.getBoundingClientRect=()=>rect(220,180,300,150);const markup=card.outerHTML,before=JSON.stringify(api.state());
 assert.equal(ui.pullSection(),true);const copyCard=document.getElementById('momoElasticCard');assert.ok(copyCard);assert.equal(copyCard.getAttribute('aria-hidden'),'true');assert.equal(copyCard.hasAttribute('inert'),true);assert.equal(copyCard.querySelector('[data-hub],[data-action],[id]'),null);for(const b of copyCard.querySelectorAll('button'))assert.equal(b.disabled,true);assert.equal(card.outerHTML,markup);assert.equal(JSON.stringify(api.state()),before);
 window.dispatchEvent(new window.Event('scroll'));assert.equal(document.getElementById('momoElasticCard'),null);assert.equal(ui.snapshot().active,null);assert.equal(card.outerHTML,markup);assert.equal(db.calls.length,0);
});

test('Momo world: window watching uses the visible window and cancels when the page moves',async t=>{
 const {api,document,window,db}=await app(t),ui=api.hub.adventures,card=document.getElementById('hubAtmosphereCard');card.getBoundingClientRect=()=>rect(20,260,180,125);
 assert.equal(ui.watchWindow(),true);assert.equal(document.getElementById('hubPet').dataset.pose,'window-watch');assert.equal(ui.snapshot().active.kind,'window');window.dispatchEvent(new window.Event('scroll'));assert.equal(ui.snapshot().active,null);card.hidden=true;assert.equal(ui.watchWindow(),false);assert.equal(db.calls.length,0);
});

test('Momo world: work nudges use real open items, skip snoozed and completed work, and open the correct task',async t=>{
 const {api,document,window,db}=await app(t),ui=api.hub.adventures,id=addMainTask(api,document,'Review Momo <img src=x> design'),done=addMainTask(api,document,'Already complete'),snoozed=addMainTask(api,document,'Later please');
 api.mutate(d=>{d.tasks.find(x=>x.id===done).done=true;d.workhub.reminders.push({id:'tasks:'+snoozed,kind:'tasks',recordId:snoozed,until:'2099-01-01',note:'later',updatedAt:new Date().toISOString()});});await settle();const before=JSON.stringify(api.state()),calls=db.calls.length;window.Math.random=()=>0;
 const list=ui.reminderCandidates();assert.ok(list.some(x=>x.id===id));assert.ok(!list.some(x=>x.id===done||x.id===snoozed));assert.equal(ui.nudge(),true);const bubble=document.getElementById('hubPetBubble');assert.match(bubble.textContent,/Haidid/);assert.match(bubble.textContent,/Review Momo <img src=x> design/);assert.equal(bubble.querySelector('img'),null);bubble.querySelector('[data-adventure="open-record"]').click();assert.match(document.getElementById('modal').textContent,/Review Momo <img src=x> design/);api.closeModal();document.body.classList.add('hub-private');assert.equal(ui.nudge(),false);await settle();assert.equal(JSON.stringify(api.state()),before);assert.equal(db.calls.length,calls);
});

test('Momo world: soccer counts requested kicks and cycles through eight surprises without repeats',async t=>{
 const {api,document,window,db}=await app(t),ui=api.hub.adventures;let clock=window.Date.now();window.Date.now=()=>clock;const before=JSON.stringify(api.state()),seen=[];
 ui.trickForm();let form=document.getElementById('momoJuggleForm');form.elements.namedItem('count').value='3';submitLocal(window,form);assert.equal(ui.snapshot().active.kind,'juggle');clock+=1300;ui.tick();assert.equal(document.getElementById('momoJuggleCount').textContent,'2 / 3');clock+=650;ui.tick();assert.equal(document.getElementById('momoJuggleCount').textContent,'3 / 3');assert.equal(ui.snapshot().active.finalised,true);seen.push(ui.snapshot().finale);assert.equal(document.querySelectorAll('#momoFinale span').length,12);ui.finish();
 for(let i=1;i<8;i++){assert.equal(ui.juggle(i+1),true);clock+=(i+1)*650;ui.tick();seen.push(ui.snapshot().finale);assert.equal(ui.snapshot().active.kicks,i+1);ui.finish();}
 assert.equal(new Set(seen).size,8);assert.equal(ui.snapshot().finalesRemaining,0);assert.equal(ui.juggle(1),true);clock+=650;ui.tick();assert.notEqual(ui.snapshot().finale,seen.at(-1));clock+=5000;ui.tick();assert.equal(ui.snapshot().active,null);assert.equal(document.getElementById('momoSoccerStage'),null);assert.equal(JSON.stringify(api.state()),before);assert.equal(db.calls.length,0);
 for(const invalid of [0,51,2.5,NaN])assert.throws(()=>ui.juggle(invalid),/whole number/);
});

test('Momo world: adventures yield immediately to pickup, Escape, hidden pages and account changes',async t=>{
 const {api,document,window,db}=await app(t),ui=api.hub.adventures;assert.equal(ui.juggle(50),true);document.dispatchEvent(new window.KeyboardEvent('keydown',{key:'Escape',bubbles:true}));assert.equal(ui.snapshot().active,null);
 assert.equal(ui.juggle(2),true);pointer(window,document.querySelector('#hubPet>button'),'pointerdown',600,300,21);assert.equal(ui.snapshot().active,null);pointer(window,document.querySelector('#hubPet>button'),'pointerup',600,300,21);
 assert.equal(ui.juggle(2),true);Object.defineProperty(document,'hidden',{configurable:true,value:true});document.dispatchEvent(new window.Event('visibilitychange'));assert.equal(ui.snapshot().active,null);assert.equal(document.getElementById('momoSoccerStage'),null);Object.defineProperty(document,'hidden',{configurable:true,value:false});
 assert.equal(ui.juggle(2),true);api.cloud.ready=false;ui.mount();assert.equal(ui.snapshot().active,null);assert.equal(document.getElementById('hubPetBubble').hidden,true);assert.equal(db.calls.length,0);
});

test('Momo Batch B: paused soccer resumes its count, then Escape clears the pause permanently',async t=>{
 const {api,document,window,db}=await app(t,{adventures:true,storage:adventureStorage({chases:false})}),ui=api.hub.adventures;let clock=window.Date.now();window.Date.now=()=>clock;
 assert.equal(ui.juggle(5),true);clock+=1300;ui.tick();assert.equal(ui.snapshot().active.kicks,2);api.editRecord('tasks');await settle();assert.equal(ui.snapshot().active,null);assert.equal(ui.snapshot().bookmark.kind,'juggle');clock+=60000;ui.tick();assert.equal(ui.snapshot().bookmark.elapsed,1300);api.closeModal();document.activeElement?.blur();clock+=5000;api.hub.life.tick();ui.tick();assert.equal(ui.snapshot().active.kind,'juggle');ui.tick();assert.equal(ui.snapshot().active.kicks,2);clock+=650;ui.tick();assert.equal(ui.snapshot().active.kicks,3);document.dispatchEvent(new window.KeyboardEvent('keydown',{key:'Escape',bubbles:true}));assert.equal(ui.snapshot().bookmark,null);assert.equal(document.getElementById('momoSoccerStage'),null);clock+=5000;ui.tick();assert.equal(ui.snapshot().active,null);assert.equal(db.calls.length,0);
});

test('Momo Batch B: return greetings distinguish a short absence and a longer break without moving him',async t=>{
 const {api,document,window,db}=await app(t,{adventures:true,storage:adventureStorage({greetings:true,chases:false})}),ui=api.hub.adventures,pet=document.getElementById('hubPet');let clock=window.Date.now();window.Date.now=()=>clock;clock+=6000;ui.tick();assert.equal(ui.snapshot().greetingKind,'fresh');ui.finish();pet.style.left='300px';pet.style.top='200px';clock+=70000;Object.defineProperty(document,'hidden',{configurable:true,value:true});document.dispatchEvent(new window.Event('visibilitychange'));clock+=30000;Object.defineProperty(document,'hidden',{configurable:true,value:false});document.dispatchEvent(new window.Event('visibilitychange'));clock+=5000;api.hub.life.tick();ui.tick();assert.equal(ui.snapshot().greetingKind,'brief-return');assert.equal(ui.snapshot().active.kind,'greeting');assert.equal(pet.style.left,'300px');assert.equal(pet.style.top,'200px');ui.finish();clock+=70000;Object.defineProperty(document,'hidden',{configurable:true,value:true});document.dispatchEvent(new window.Event('visibilitychange'));clock+=180000;Object.defineProperty(document,'hidden',{configurable:true,value:false});document.dispatchEvent(new window.Event('visibilitychange'));clock+=5000;api.hub.life.tick();ui.tick();assert.equal(ui.snapshot().greetingKind,'long-return');assert.match(document.getElementById('hubPetBubble').textContent,/Haidid/);assert.equal(db.calls.length,0);
});

test('Momo Batch B: gift friendships remember repeat visitors locally and isolate accounts',async t=>{
 const {api,document,window,db}=await app(t,{adventures:true,storage:adventureStorage({})}),ui=api.hub.adventures,world=api.hub.atmosphere;let clock=window.Date.now();window.Date.now=()=>clock;
 assert.equal(world.invite('squirrel'),true);clock+=4500;ui.tick();assert.equal(ui.snapshot().active.kind,'friend');assert.equal(ui.snapshot().active.role,'gift');clock+=3000;ui.tick();assert.ok(document.getElementById('momoFriendProp').querySelector('svg'));clock+=3000;ui.tick();assert.match(document.getElementById('hubPetBubble').textContent,/Nutmeg/);clock+=5000;ui.tick();assert.match(ui.contextLine(),/Nutmeg.*present/);world.clearVisitor();clock+=5000;api.hub.life.tick();assert.equal(world.invite('squirrel'),true);assert.equal(ui.snapshot().bonds.squirrel,2);const key='mm-tracker.momo-adventures.v1.friends:'+api.cloud.user.id;assert.equal(JSON.parse(window.localStorage.getItem(key)).squirrel,2);api.cloud.user={id:'22222222-2222-4222-8222-222222222222'};ui.mount();assert.deepEqual(copy(ui.snapshot().bonds),{});assert.equal(ui.snapshot().context.length,0);assert.equal(document.querySelector('.hub-visitor'),null);assert.equal(document.getElementById('momoFriendProp'),null);assert.equal(db.calls.length,0);
});

test('Momo Batch B: cheeky visitors borrow a chair, and greeting one ends the scene without a queued chase',async t=>{
 const {api,document,window,db}=await app(t,{adventures:true,storage:adventureStorage({})}),ui=api.hub.adventures,world=api.hub.atmosphere;let clock=window.Date.now();window.Date.now=()=>clock;assert.equal(world.invite('cat'),true);assert.equal(ui.meetVisitor(),true);assert.equal(ui.snapshot().active.role,'seat');clock+=3500;ui.tick();const seat=document.getElementById('momoFriendSeat');assert.ok(seat.querySelector('svg'));assert.equal(seat.getAttribute('aria-hidden'),'true');assert.equal(ui.snapshot().active.phase,'exchange');document.querySelector('.hub-visitor').click();assert.equal(ui.snapshot().active,null);assert.equal(ui.snapshot().bookmark,null);assert.equal(document.getElementById('momoFriendSeat'),null);assert.match(document.getElementById('hubPetBubble').textContent,/Miso/);assert.equal(db.calls.length,0);
});

test('Momo Batch B: weather leaves bounded footprints, theatre leaves and a wipeable foggy window',async t=>{
 const ctx=await app(t,{styles:true,adventures:true,storage:adventureStorage({chases:false})}),{api,document,window,db,frames}=ctx,ui=api.hub.adventures,life=api.hub.life;let clock=window.Date.now();window.Date.now=()=>clock;
 await atmosphereChoices(ctx,{weather:'rain'});assert.equal(life.umbrella(),true);for(const elapsed of [1000,1900,2600,4000])for(const[id,fn]of [...frames]){frames.delete(id);fn(window.performance.now()+elapsed);}assert.equal(ui.snapshot().wet,true);assert.ok(document.querySelectorAll('.momo-wet-footprint').length>0);assert.ok(document.querySelectorAll('.momo-wet-footprint').length<=10);clock+=7000;ui.tick();assert.equal(document.querySelectorAll('.momo-wet-footprint').length,0);life.endUmbrella();await atmosphereChoices(ctx,{weather:'breeze'});life.clearForWork();assert.equal(api.hub.moments.playTheatre(0),true);ui.tick();assert.equal(document.querySelectorAll('#momoTheatre .momo-weather-leaf').length,3);api.hub.moments.finish(false);await atmosphereChoices(ctx,{weather:'fog'});const card=document.getElementById('hubAtmosphereCard');card.getBoundingClientRect=()=>rect(20,260,180,125);assert.equal(ui.watchWindow(),true);clock+=2500;ui.tick();assert.ok(document.getElementById('momoWindowFog'));assert.equal(window.getComputedStyle(document.getElementById('momoWindowFog')).pointerEvents,'none');document.body.classList.add('hub-private');await settle();assert.equal(document.getElementById('momoWindowFog'),null);assert.equal(document.getElementById('momoWeatherEffects'),null);assert.equal(ui.snapshot().bookmark,null);assert.equal(db.calls.length,0);
});

test('Momo Batch B: a visitor chase resumes after a short editing pause without counting another visit',async t=>{
 const {api,document,window,db}=await app(t,{adventures:true,storage:adventureStorage({})}),ui=api.hub.adventures,world=api.hub.atmosphere;let clock=window.Date.now();window.Date.now=()=>clock;assert.equal(world.invite('fox'),true);clock+=4500;ui.tick();assert.equal(ui.snapshot().active.kind,'chase');clock+=2500;ui.tick();api.editRecord('tasks');await settle();assert.equal(ui.snapshot().active,null);assert.equal(ui.snapshot().bookmark.kind,'chase');assert.equal(world.snapshot().visitor,null);api.closeModal();document.activeElement?.blur();clock+=9000;api.hub.life.tick();ui.tick();assert.equal(ui.snapshot().active.kind,'chase');assert.equal(world.snapshot().visitor.kind,'fox');assert.equal(ui.snapshot().bonds.fox,1);assert.equal(ui.snapshot().bookmark,null);assert.equal(db.calls.length,0);
});

test('Momo Batch B: work-area awareness clears a focused control while retaining its value and paused story',async t=>{
 const {api,document,window,db}=await app(t,{adventures:true,storage:adventureStorage({chases:false})}),ui=api.hub.adventures,pet=document.getElementById('hubPet'),field=document.createElement('input');document.getElementById('view').append(field);assert.equal(ui.juggle(5),true);pet.style.left='210px';pet.style.top='210px';field.getBoundingClientRect=()=>rect(220,220,240,40);field.value='Keep this search';field.focus();assert.equal(ui.snapshot().active,null);assert.equal(ui.snapshot().bookmark.kind,'juggle');const p={x:parseFloat(pet.style.left),y:parseFloat(pet.style.top)};assert.equal(window.WorkHubMomoBehaviourEngine.overlaps(p,parseFloat(pet.style.width),field.getBoundingClientRect()),false);assert.equal(field.value,'Keep this search');assert.equal(document.activeElement,field);assert.equal(db.calls.length,0);
});

test('Momo Batch B: nearby click reactions preserve the clicked action, have a cooldown and respect the local switch',async t=>{
 const {api,document,window,db}=await app(t,{adventures:true,storage:adventureStorage({chases:false})}),ui=api.hub.adventures,pet=document.getElementById('hubPet'),button=document.createElement('button');let clock=window.Date.now(),clicks=0;window.Date.now=()=>clock;button.textContent='Open details';button.addEventListener('click',()=>clicks++);document.getElementById('view').append(button);const x=parseFloat(pet.style.left),y=parseFloat(pet.style.top);button.getBoundingClientRect=()=>rect(x-80,y+30,50,35);button.click();assert.equal(clicks,1);assert.equal(ui.snapshot().active.kind,'click');assert.equal(pet.dataset.pose,'click-lean');clock+=1500;ui.tick();assert.equal(ui.snapshot().active,null);assert.equal(ui.clickReaction(button),false);ui.settings();let f=document.getElementById('momoAdventuresForm');f.elements.namedItem('clickReactions').checked=false;submitLocal(window,f);clock+=25000;api.hub.life.tick();assert.equal(ui.clickReaction(button),false);assert.equal(JSON.parse(window.localStorage.getItem('mm-tracker.momo-adventures.v1')).clickReactions,false);assert.equal(db.calls.length,0);
});

test('Momo Batch B: automatic dialogue follows the last real activity while explicit jokes remain available',async t=>{
 const {api,document,window,db}=await app(t),ui=api.hub.adventures;let clock=window.Date.now();window.Date.now=()=>clock;clock+=120000;ui.remember('pull');api.hub.life.tick();assert.match(document.getElementById('hubPetBubble').textContent,/corner.*back/);assert.match(ui.contextLine(),/stretch test/);for(let i=0;i<30;i++)ui.remember('sprint');assert.equal(ui.snapshot().context.length,12);clock+=121000;assert.equal(ui.contextLine(),'');assert.equal(db.calls.length,0);
});

test('Momo world: a soccer invitation waits for a click before asking for a kick count',async t=>{
 const {api,document,window,db}=await app(t),ui=api.hub.adventures;assert.equal(ui.offerTrick(),true);assert.equal(document.getElementById('momoJuggleForm'),null);assert.equal(document.querySelector('dialog[open]'),null);document.querySelector('#hubPetBubble [data-adventure="trick"]').click();assert.ok(document.getElementById('momoJuggleForm'));assert.equal(ui.snapshot().active,null);assert.equal(db.calls.length,0);
 const f=document.getElementById('momoJuggleForm');f.elements.namedItem('count').value='2.5';submitLocal(window,f);assert.equal(ui.snapshot().active,null);assert.ok(document.querySelector('dialog[open]'));assert.match(document.getElementById('toast').textContent,/whole number/);
});

test('Momo world: new idle moves finish on time and linked project snoozes suppress work nudges',async t=>{
 const {api,document,window,db}=await app(t),life=api.hub.life;let clock=window.Date.now();window.Date.now=()=>clock;
 for(const kind of ['hop','tiptoe','hand-heart','peek','shadow-box','toe-spin','leaf-catch','pocket-search']){assert.equal(life.gesture(kind),true);assert.equal(document.getElementById('hubPet').dataset.pose,'idle-'+kind);clock+=4100;life.tick();assert.equal(life.gestureState(),null);}
 const id=addMainTask(api,document,'Project work'),project=api.state().projects[0].id;api.mutate(d=>{d.tasks.find(x=>x.id===id).taskType='Project';d.tasks.find(x=>x.id===id).linkId=project;d.workhub.reminders.push({id:'projects:'+project,kind:'projects',recordId:project,until:'2099-01-01',note:'later',updatedAt:new Date().toISOString()});});await settle();const calls=db.calls.length;assert.equal(api.hub.adventures.reminderCandidates().some(x=>x.id===id||x.id===project),false);assert.equal(db.calls.length,calls);
});

async function claimLocation(ctx,values={}){
 const {api,document}=ctx;api.hub.claims.locationForm();const f=document.getElementById('claimLocationForm');fill(f,{name:'Client HQ',address:'Home → Client HQ',oneWayKm:'25',ratePerKm:'.65',journey:'return',...values});api.hub.claims.saveLocation(f);await settle();api.closeModal();return api.state().workhub.claims.locations.at(-1).id;
}
async function claimBooking(ctx,site,{date='2026-10-31',endDate=date,time='09:15',endTime='11:45',values={}}={}){
 const {api,document,window}=ctx;api.openRangeEditor(date,time,'',true);const f=document.getElementById('scheduleForm');fill(f,{date,endDate,time,endTime,text:'Client workshop'});f.elements.namedItem('travelLocationId').value=site;f.elements.namedItem('travelLocationId').dispatchEvent(new window.Event('change',{bubbles:true}));fill(f,values);api.saveRange(f);await settle();return api.state().schedule.find(s=>s.date===date&&s.time===time)?.bookingId;
}
async function claimExpense(ctx,values={},context={}){
 const {api,document}=ctx;api.hub.claims.expenseForm('',context);const f=document.getElementById('claimExpenseForm');fill(f,{date:'2026-10-31',amount:'12.34',description:'PLUS toll',category:'toll',...values});api.hub.claims.saveExpense(f);await settle();return api.state().workhub.claims.expenses.at(-1).id;
}

test('claims: maintain locations through Settings and retain them in cloud and backup without changing prior records',async t=>{
 const ctx=await app(t),{api,document,db}=ctx;assert.ok(document.getElementById('claimSettingsButton'));document.getElementById('claimSettingsButton').click();assert.match(document.getElementById('modalTitle').textContent,/On-site/);api.closeModal();const id=await claimLocation(ctx,{name:'HQ <img src=x>'});assert.equal(api.state().workhub.claims.locations[0].id,id);assert.equal(db.row.document.data.workhub.claims.locations[0].oneWayKm,25);assert.equal(api.parseBackup(api.payload(api.state())).workhub.claims.locations[0].ratePerKm,.65);
 api.hub.claims.settings();assert.match(document.querySelector('.claim-location-row').textContent,/HQ <img src=x>/);assert.equal(document.querySelector('.claim-location-row img'),null);api.hub.claims.locationForm();let f=document.getElementById('claimLocationForm');fill(f,{name:'hq <img src=x>',oneWayKm:'10',ratePerKm:'.7'});const calls=db.calls.length;assert.throws(()=>api.hub.claims.saveLocation(f),/unique name/);await settle();assert.equal(api.state().workhub.claims.locations.length,1);assert.equal(db.calls.length,calls);api.closeModal();
 const reopened=await app(t,{remote:copy(db.row),login:false});await reopened.api.loadCloud(sessionUser);await settle();assert.equal(reopened.api.state().workhub.claims.locations[0].name,'HQ <img src=x>');assert.equal(api.state().schedule.length,0);
});

test('claims: mileage preview and monthly header count each booking date once across months and both Schedule views',async t=>{
 const ctx=await app(t,{styles:true}),{api,document,window,db}=ctx,site=await claimLocation(ctx);api.openRangeEditor('2026-10-31','09:15','',true);let f=document.getElementById('scheduleForm');fill(f,{endDate:'2026-11-02',endTime:'11:45',text:'Client workshop'});f.elements.namedItem('travelLocationId').value=site;f.elements.namedItem('travelLocationId').dispatchEvent(new window.Event('change',{bubbles:true}));assert.equal(f.elements.namedItem('location').value,'Client site');assert.match(document.querySelector('[data-claim-preview]').textContent,/RM 97\.50 for 3 booked dates/);api.saveRange(f);await settle();assert.equal(api.state().schedule.length,9);assert.equal(api.hub.claims.summary().totalCents,3250);api.showTab('schedule');assert.match(document.getElementById('claimMonthSummary').textContent,/RM 32\.50/);assert.equal(document.querySelectorAll('#claimMonthSummary').length,1);assert.ok(document.querySelector('.claim-booking-badge'));const calls=db.calls.length;
 await api.action(document.querySelector('[data-action="schedule-day"][data-date="2026-10-31"]'));await api.action(document.querySelector('[data-action="schedule-layout"][data-layout="grid"]'));assert.match(document.getElementById('claimMonthSummary').textContent,/RM 32\.50/);assert.equal(document.querySelectorAll('#claimExpenseLedger').length,1);api.setMonth('2026-11');api.showTab('schedule');assert.equal(api.hub.claims.summary().totalCents,6500);assert.match(document.getElementById('claimMonthSummary').textContent,/November 2026/);await settle();assert.equal(db.calls.length,calls);
});

test('claims: historical rate snapshots survive mapping edits, latest mapping is explicit, and archives retain history',async t=>{
 const ctx=await app(t),{api,document,window}=ctx,site=await claimLocation(ctx);await claimBooking(ctx,site);api.hub.claims.locationForm(site);let f=document.getElementById('claimLocationForm');fill(f,{ratePerKm:'.9',name:'HQ renamed'});api.hub.claims.saveLocation(f);await settle();api.closeModal();assert.equal(api.hub.claims.summary().mileageCents,3250);
 api.openRangeEditor('2026-10-31','09:15');f=document.getElementById('scheduleForm');assert.equal(f.elements.namedItem('travelRate').value,'0.65');assert.equal(f.elements.namedItem('travelLocationName').value,'Client HQ');f.elements.namedItem('text').value='Updated notes';api.saveRange(f);await settle();assert.equal(api.hub.claims.summary().mileageCents,3250);
 api.openRangeEditor('2026-10-31','09:15');f=document.getElementById('scheduleForm');document.querySelector('[data-claim="latest-route"]').click();assert.equal(f.elements.namedItem('travelRate').value,'0.9');api.saveRange(f);await settle();assert.equal(api.hub.claims.summary().mileageCents,4500);assert.equal(api.state().schedule[0].travel.locationName,'HQ renamed');
 api.hub.claims.settings();document.querySelector('[data-claim="archive-location"]').click();await settle();api.closeModal();assert.equal(api.state().workhub.claims.locations[0].archived,true);api.openRangeEditor('2026-10-30','09:00','',true);assert.equal([...document.getElementById('travelLocationId').options].some(o=>o.value===site),false);api.closeModal();api.openRangeEditor('2026-10-31','09:15');assert.equal(document.getElementById('travelLocationId').value,site);api.closeModal();assert.equal(api.hub.claims.summary().mileageCents,4500);
});

test('claims: a project visit retains mileage through project-calendar date edits and changing to Office removes it',async t=>{
 const ctx=await app(t),{api,document,window}=ctx,site=await claimLocation(ctx);api.openRangeEditor('2026-10-31','09:00','',true);let f=document.getElementById('scheduleForm');f.elements.namedItem('travelLocationId').value=site;f.elements.namedItem('travelLocationId').dispatchEvent(new window.Event('change',{bubbles:true}));f.elements.namedItem('text').value='Project workshop';f.elements.namedItem('kind').value='project';f.elements.namedItem('kind').dispatchEvent(new window.Event('change',{bubbles:true}));f=document.getElementById('scheduleForm');assert.equal(f.elements.namedItem('travelLocationId').value,site);assert.equal(f.elements.namedItem('travelRate').value,'0.65');api.saveRange(f);await settle();const plan=api.state().projectPlans.at(-1);assert.ok(plan);assert.equal(api.hub.claims.summary().totalCents,3250);
 api.editPlan(plan.id);f=document.getElementById('planForm');fill(f,{date:'2026-11-02',endDate:'2026-11-02'});api.savePlan(f);await settle();api.setMonth('2026-11');assert.equal(api.hub.claims.summary().totalCents,3250);assert.equal(api.state().schedule[0].travel.ratePerKm,.65);
 api.editPlan(plan.id);f=document.getElementById('planForm');f.elements.namedItem('location').value='Office';api.savePlan(f);await settle();assert.equal(api.hub.claims.summary().totalCents,0);assert.equal(api.state().schedule[0].travel,undefined);api.validate(api.state());
});

test('claims: tolls, parking and excluded expenses total correctly, and deleted expenses can be restored',async t=>{
 const ctx=await app(t),{api,document,db}=ctx,site=await claimLocation(ctx);await claimBooking(ctx,site);const toll=await claimExpense(ctx),park=await claimExpense(ctx,{category:'parking',amount:'5.50',description:'Parking'});await claimExpense(ctx,{category:'meals',amount:'10',description:'Personal coffee',claimable:false});api.showTab('schedule');let m=api.hub.claims.summary();assert.equal(m.mileageCents,3250);assert.equal(m.tollCents,1234);assert.equal(m.otherCents,550);assert.equal(m.totalCents,5034);assert.equal(m.excludedCents,1000);assert.match(document.getElementById('claimMonthSummary').textContent,/RM 50\.34/);assert.equal(document.querySelectorAll('.claim-expense-row').length,3);
 document.querySelector('[data-claim="delete-expense"][data-id="'+park+'"]').click();await settle();assert.equal(api.hub.claims.summary().totalCents,4484);document.querySelector('[data-claim="undo-delete"]').click();await settle();assert.equal(api.hub.claims.summary().totalCents,5034);assert.ok(api.state().workhub.claims.expenses.some(e=>e.id===toll));const reopened=await app(t,{remote:copy(db.row),login:false});await reopened.api.loadCloud(sessionUser);reopened.api.setMonth('2026-10');assert.equal(reopened.api.hub.claims.summary().totalCents,5034);
});

test('claims: booking details link tolls to the visit and deleting the booking preserves receipts',async t=>{
 const ctx=await app(t),{api,document}=ctx,site=await claimLocation(ctx),booking=await claimBooking(ctx,site);api.viewBooking('2026-10-31','09:15');assert.match(document.querySelector('.claim-booking-details').textContent,/RM 32\.50/);document.querySelector('[data-claim="add-expense"]').click();let f=document.getElementById('claimExpenseForm');assert.equal(f.dataset.booking,booking);assert.equal(f.elements.namedItem('locationId').value,site);fill(f,{amount:'8.40',description:'TnG toll',reference:'TX123'});api.hub.claims.saveExpense(f);await settle();api.openRangeEditor('2026-10-31','09:15');api.mutate(d=>{d.schedule=d.schedule.filter(s=>s.bookingId!==booking);});api.closeModal();await settle();assert.equal(api.state().schedule.length,0);assert.equal(api.state().workhub.claims.expenses.length,1);assert.equal(api.state().workhub.claims.expenses[0].reference,'TX123');assert.equal(api.hub.claims.summary().totalCents,840);api.validate(api.state());
});

test('claims: duplicate visit guidance allows excluding a second booking and leave cannot carry mileage',async t=>{
 const ctx=await app(t),{api,document,window}=ctx,site=await claimLocation(ctx);await claimBooking(ctx,site,{endTime:'10:00'});api.openRangeEditor('2026-10-31','13:00','',true);let f=document.getElementById('scheduleForm');f.elements.namedItem('text').value='Afternoon follow-up';f.elements.namedItem('travelLocationId').value=site;f.elements.namedItem('travelLocationId').dispatchEvent(new window.Event('change',{bubbles:true}));assert.equal(document.querySelector('[data-claim-duplicate]').hidden,false);assert.match(document.querySelector('[data-claim-duplicate]').textContent,/same visit/);f.elements.namedItem('travelClaimable').checked=false;f.elements.namedItem('travelVisits').value='2';document.querySelector('[data-claim="latest-route"]').click();assert.equal(f.elements.namedItem('travelClaimable').checked,false);assert.equal(f.elements.namedItem('travelVisits').value,'2');api.saveRange(f);await settle();assert.equal(api.hub.claims.summary().totalCents,3250);
 api.openRangeEditor('2026-10-30','09:00','',true);f=document.getElementById('scheduleForm');f.elements.namedItem('travelLocationId').value=site;f.elements.namedItem('travelLocationId').dispatchEvent(new window.Event('change',{bubbles:true}));f.elements.namedItem('kind').value='annual-leave';f.elements.namedItem('kind').dispatchEvent(new window.Event('change',{bubbles:true}));f=document.getElementById('scheduleForm');assert.equal(f.elements.namedItem('travelLocationId'),null);api.saveRange(f);await settle();assert.ok(api.state().schedule.filter(s=>s.kind==='annual-leave').every(s=>!s.travel));assert.equal(api.hub.claims.summary().totalCents,3250);
});

test('claims: invalid inputs and backups fail without losing saved records or opening navigation writes',async t=>{
 const ctx=await app(t),{api,document,db}=ctx,site=await claimLocation(ctx);api.openRangeEditor('2026-10-31','09:00','',true);let f=document.getElementById('scheduleForm');f.elements.namedItem('travelLocationId').value=site;f.elements.namedItem('travelLocationId').dispatchEvent(new ctx.window.Event('change',{bubbles:true}));f.elements.namedItem('travelRate').value='';assert.throws(()=>api.saveRange(f),/distance, rate/);assert.equal(api.state().schedule.length,0);api.closeModal();api.hub.claims.expenseForm();f=document.getElementById('claimExpenseForm');fill(f,{date:'2026-10-31',amount:'-1',description:'Bad expense'});assert.throws(()=>api.hub.claims.saveExpense(f),/positive expense amount/);assert.equal(api.state().workhub.claims.expenses.length,0);api.closeModal();
 const invalid=copy(api.state());invalid.workhub.claims.expenses=[{id:'bad'}];assert.throws(()=>api.parseBackup(api.payload(invalid)),/expense/);await settle();const calls=db.calls.length;api.showTab('schedule');api.hub.claims.review();api.closeModal();api.hub.claims.settings();api.closeModal();api.setMonth('2026-11');api.showTab('schedule');await settle();assert.equal(db.calls.length,calls);assert.equal(api.hub.claims.summary().totalCents,0);
});

test('claims: the monthly CSV download and expense pages use the selected month',async t=>{
 const {api,document,window}=await app(t);api.setMonth('2026-10');api.mutate(d=>{for(let i=0;i<14;i++)d.workhub.claims.expenses.push({id:'e'+i,date:'2026-10-31',category:'toll',amountCents:100,description:'Toll '+i,payment:'Touch ’n Go',claimable:true,locationId:'',locationName:'',bookingId:'',reference:'',notes:'',createdAt:new Date().toISOString(),updatedAt:new Date().toISOString()});});await settle();api.showTab('schedule');assert.equal(document.querySelectorAll('.claim-expense-row').length,12);document.querySelector('[data-claim="page"][data-step="1"]').click();assert.equal(document.querySelectorAll('.claim-expense-row').length,2);let blob,filename;window.URL.createObjectURL=b=>{blob=b;return'blob:claims';};window.URL.revokeObjectURL=()=>{};window.HTMLAnchorElement.prototype.click=function(){filename=this.download;};document.querySelector('[data-claim="export"]').click();assert.equal(filename,'claims-2026-10.csv');assert.match(await blob.text(),/Claimable total.*14\.00/);api.setMonth('2026-11');api.showTab('schedule');assert.equal(document.querySelectorAll('.claim-expense-row').length,0);assert.equal(api.hub.claims.summary().totalCents,0);
});

function addRecipientCompany(ctx,name='Client A',notes=''){
 const {api,document}=ctx;api.hub.recipients.companyForm();const form=document.getElementById('recipientCompanyForm');fill(form,{companyName:name,companyNotes:notes});api.hub.recipients.saveCompany(form);return api.state().workhub.recipients.companies.at(-1).id;
}
function addRecipient(ctx,email,name='',role='to',enabled=true){
 const {api,document}=ctx;api.hub.recipients.contactForm();const form=document.getElementById('recipientContactForm');fill(form,{email,contactName:name,role,enabled});api.hub.recipients.saveContact(form);return api.state().workhub.recipients.companies.find(c=>c.contacts.some(r=>r.email===email)).contacts.find(r=>r.email===email).id;
}

test('recipients: settings and company shortcuts maintain an escaped directory independently of project records',async t=>{
 const ctx=await app(t,{styles:true}),{api,document,window,db}=ctx,ui=api.hub.recipients;
 document.getElementById('recipientSettingsButton').click();assert.match(document.getElementById('recipientDirectory').textContent,/Create a company list/);assert.equal(document.getElementById('modal').classList.contains('hub-drawer'),false);
 addCompany(api,document,'Farms <img src=x>');api.showCompanies();const before=copy(api.state().projectCompanies);document.querySelector('.company-focus [data-recipient="company-shortcut"]').click();let f=document.getElementById('recipientCompanyForm');assert.equal(f.elements.namedItem('companyName').value,'Farms <img src=x>');submitLocal(window,f);await settle();assert.equal(api.state().workhub.recipients.companies.length,1);assert.equal(document.querySelector('#recipientDirectory img'),null);assert.equal(document.querySelector('.recipient-company-heading h3').textContent,'Farms <img src=x>');assert.deepEqual(copy(api.state().projectCompanies),before);
 const id=api.state().workhub.recipients.companies[0].id;ui.companyForm(id);f=document.getElementById('recipientCompanyForm');fill(f,{companyNotes:'Team <script>bad()</script>'});ui.saveCompany(f);assert.equal(document.querySelector('#recipientDirectory script'),null);assert.match(document.querySelector('.recipient-company-heading p').textContent,/<script>/);
 ui.companyForm();f=document.getElementById('recipientCompanyForm');fill(f,{companyName:'  farms <img src=x>  '});submitLocal(window,f);assert.equal(document.getElementById('recipientCompanyForm'),f);assert.match(f.querySelector('[data-recipient-error]').textContent,/already exists/);assert.equal(api.state().workhub.recipients.companies.length,1);api.closeModal();api.showCompanies();document.querySelector('.company-focus [data-recipient="company-shortcut"]').click();assert.equal(document.getElementById('recipientCompanyForm'),null);assert.equal(document.querySelector('.recipient-company-heading h3').textContent,'Farms <img src=x>');
 await settle();const calls=db.calls.length;api.closeModal();api.showTab('snippets');document.querySelector('.wl-hero [data-recipient="open"]').click();await settle();assert.equal(db.calls.length,calls);
});

test('recipients: edits, groups and exclusion switches validate before saving',async t=>{
 const ctx=await app(t),{api,document,window}=ctx,ui=api.hub.recipients;const companyId=addRecipientCompany(ctx),id=addRecipient(ctx,'owner@example.com','Owner');addRecipient(ctx,'cc@example.com','CC person','cc');addRecipient(ctx,'private@example.com','Private','bcc',false);
 assert.equal(document.querySelectorAll('.recipient-contact').length,3);assert.equal(document.getElementById('recipientCopyPreview').value,'owner@example.com; cc@example.com');
 ui.contactForm(id);let f=document.getElementById('recipientContactForm');fill(f,{email:'new.owner@example.com',contactName:'Owner <img src=x>',role:'bcc'});submitLocal(window,f);assert.equal(document.querySelector('.recipient-contact img'),null);assert.equal(api.state().workhub.recipients.companies[0].contacts[0].email,'new.owner@example.com');
 const toggle=[...document.querySelectorAll('[data-recipient-toggle]')].find(el=>el.dataset.recipientToggle===id);toggle.checked=false;toggle.dispatchEvent(new window.Event('change',{bubbles:true}));assert.equal(api.state().workhub.recipients.companies[0].contacts[0].enabled,false);assert.equal(document.getElementById('recipientCopyPreview').value,'cc@example.com');assert.equal(document.activeElement.dataset.recipientToggle,id);
 ui.contactForm();f=document.getElementById('recipientContactForm');fill(f,{email:'CC@EXAMPLE.COM',role:'to'});assert.throws(()=>ui.saveContact(f),/already exists/);assert.equal(api.state().workhub.recipients.companies[0].contacts.length,3);fill(f,{email:'bad@@example.com'});assert.throws(()=>ui.saveContact(f),/valid email/);assert.equal(document.getElementById('recipientContactForm'),f);
 api.validate(api.state());assert.equal(api.state().workhub.recipients.companies[0].id,companyId);
});

test('recipients: bulk additions preview duplicates, retain saved groups and reject a mixed invalid list atomically',async t=>{
 const ctx=await app(t),{api,document,window}=ctx,ui=api.hub.recipients;addRecipientCompany(ctx);addRecipient(ctx,'kept@example.com','Kept','bcc',false);ui.bulkForm();let f=document.getElementById('recipientBulkForm');fill(f,{role:'cc',emails:'KEPT@EXAMPLE.COM; "Doe, Jo" <jo@example.com>\nteam@example.com; JO@example.com'});f.elements.namedItem('emails').dispatchEvent(new window.Event('input',{bubbles:true}));assert.match(document.getElementById('recipientBulkPreview').textContent,/2 new · 2 duplicates/);submitLocal(window,f);const contacts=api.state().workhub.recipients.companies[0].contacts;assert.equal(contacts.length,3);assert.equal(contacts[0].enabled,false);assert.equal(contacts[0].role,'bcc');assert.equal(contacts[1].name,'Doe, Jo');assert.equal(contacts[1].role,'cc');
 ui.bulkForm();f=document.getElementById('recipientBulkForm');fill(f,{emails:'another@example.com; not-an-email'});submitLocal(window,f);assert.equal(document.getElementById('recipientBulkForm'),f);assert.match(f.querySelector('[data-recipient-error]').textContent,/entry 2/);assert.equal(api.state().workhub.recipients.companies[0].contacts.length,3);
 fill(f,{emails:'jo@example.com'});assert.throws(()=>ui.saveBulk(f),/already in/);assert.equal(api.state().workhub.recipients.companies[0].contacts.length,3);
});

test('recipients: copying uses the chosen company, enabled group and separator even when rows are filtered',async t=>{
 const ctx=await app(t),{api,document,window,db}=ctx,ui=api.hub.recipients,copies=[];Object.defineProperty(window.navigator,'clipboard',{configurable:true,value:{writeText:async text=>copies.push(text)}});
 const a=addRecipientCompany(ctx);addRecipient(ctx,'to@example.com','Owner');addRecipient(ctx,'cc@example.com','Copy','cc');addRecipient(ctx,'bcc@example.com','Private','bcc');addRecipient(ctx,'excluded@example.com','','to',false);const b=addRecipientCompany(ctx,'Client B');addRecipient(ctx,'b@example.com');ui.open(a);await settle();const calls=db.calls.length;
 const search=document.getElementById('recipientContactSearch');search.value='Owner';search.dispatchEvent(new window.Event('input',{bubbles:true}));assert.equal(document.querySelectorAll('.recipient-contact').length,1);document.getElementById('recipientCopyButton').click();await settle();assert.equal(copies.at(-1),'to@example.com; cc@example.com; bcc@example.com');
 document.querySelector('[data-recipient="choose-role"][data-role="cc"]').click();document.getElementById('recipientCopyButton').click();await settle();assert.equal(copies.at(-1),'cc@example.com');document.querySelector('[data-recipient="choose-role"][data-role="all"]').click();const separator=document.getElementById('recipientSeparator');separator.value='comma';separator.dispatchEvent(new window.Event('change',{bubbles:true}));document.getElementById('recipientCopyButton').click();await settle();assert.equal(copies.at(-1),'to@example.com, cc@example.com, bcc@example.com');separator.value='lines';separator.dispatchEvent(new window.Event('change',{bubbles:true}));document.getElementById('recipientCopyButton').click();await settle();assert.equal(copies.at(-1),'to@example.com\ncc@example.com\nbcc@example.com');
 document.querySelector('[data-recipient="quick-copy"][data-id="'+b+'"]').click();await settle();assert.equal(copies.at(-1),'b@example.com');assert.equal(document.querySelector('.recipient-company-heading h3').textContent,'Client B');document.querySelector('[data-recipient="choose-role"][data-role="bcc"]').click();assert.equal(document.getElementById('recipientCopyButton').disabled,true);assert.equal(document.getElementById('recipientCopyPreview').value,'');assert.equal(db.calls.length,calls);
});

test('recipients: blocked clipboard offers selected plain addresses and an old async copy cannot update a new screen',async t=>{
 const ctx=await app(t),{api,document,window}=ctx,ui=api.hub.recipients;const a=addRecipientCompany(ctx);addRecipient(ctx,'a@example.com');await ui.copyAddresses();let preview=document.getElementById('recipientCopyPreview');assert.equal(document.activeElement,preview);assert.equal(preview.selectionStart,0);assert.equal(preview.selectionEnd,preview.value.length);assert.match(document.getElementById('recipientCopyStatus').textContent,/Automatic copying is unavailable/);
 Object.defineProperty(window.navigator,'clipboard',{configurable:true,value:{writeText:async()=>{throw Error('Denied');}}});await ui.copyAddresses();assert.match(document.getElementById('recipientCopyStatus').textContent,/Ctrl\+C/);
 let finish;window.navigator.clipboard.writeText=()=>new Promise(resolve=>{finish=resolve;});const pending=ui.copyAddresses();const b=addRecipientCompany(ctx,'Client B');addRecipient(ctx,'b@example.com');finish();await pending;assert.equal(document.querySelector('.recipient-company-heading h3').textContent,'Client B');assert.equal(document.getElementById('recipientCopyStatus').textContent,'');assert.equal(api.state().workhub.recipients.companies.length,2);assert.notEqual(a,b);
});

test('recipients: removal and undo restore contacts and company lists without changing project companies',async t=>{
 const ctx=await app(t),{api,document,window}=ctx,ui=api.hub.recipients;addCompany(api,document,'Client A');const a=addRecipientCompany(ctx),r=addRecipient(ctx,'owner@example.com');await ui.handle({dataset:{recipient:'delete-contact',id:r}});assert.equal(api.state().workhub.recipients.companies[0].contacts.length,0);document.querySelector('[data-recipient="undo"]').click();await settle();assert.equal(api.state().workhub.recipients.companies[0].contacts[0].id,r);
 window.confirm=()=>false;await ui.handle({dataset:{recipient:'delete-company',id:a}});assert.equal(api.state().workhub.recipients.companies.length,1);window.confirm=()=>true;await ui.handle({dataset:{recipient:'delete-company',id:a}});assert.equal(api.state().workhub.recipients.companies.length,0);assert.equal(api.state().projectCompanies.length,1);await ui.handle({dataset:{recipient:'undo'}});assert.equal(api.state().workhub.recipients.companies[0].contacts[0].email,'owner@example.com');
 await ui.handle({dataset:{recipient:'delete-contact',id:r}});addRecipient(ctx,'owner@example.com');await assert.rejects(ui.handle({dataset:{recipient:'undo'}}),/already exists/);assert.equal(api.state().workhub.recipients.companies[0].contacts.length,1);
});

test('recipients: account saves, reopened records and JSON backups retain company lists and reject malformed restores',async t=>{
 const ctx=await app(t),{api,document,window,db}=ctx,ui=api.hub.recipients;const a=addRecipientCompany(ctx,'Client A','Team notes');addRecipient(ctx,'owner@example.com','Owner');addRecipient(ctx,'hidden@example.com','','bcc',false);await settle();assert.deepEqual(db.row.document.data.workhub.recipients,copy(api.state().workhub.recipients));
 const restored=api.parseBackup(api.payload(api.state()));assert.deepEqual(copy(restored.workhub.recipients),copy(api.state().workhub.recipients));const bad=copy(restored);bad.workhub.recipients.companies[0].contacts[0].email='bad@@example.com';assert.throws(()=>api.parseBackup(api.payload(bad)),/recipient/);
 const second=await app(t,{remote:copy(db.row),login:false});await second.api.loadCloud(sessionUser);await settle();second.api.hub.recipients.open(a);assert.equal(second.document.getElementById('recipientCopyPreview').value,'owner@example.com');assert.equal(second.api.state().workhub.recipients.companies[0].contacts[1].enabled,false);
 ui.contactForm();const stale=document.getElementById('recipientContactForm');fill(stale,{email:'stale@example.com'});api.cloud.ready=false;api.cloud.user=null;api.showTab('home');assert.equal(document.getElementById('modal').open,false);assert.equal(document.getElementById('recipientSettingsButton').hidden,true);assert.throws(()=>ui.saveContact(stale),/Sign in/);await api.login();assert.throws(()=>ui.saveContact(stale),/Reopen/);assert.equal(api.state().workhub.recipients.companies[0].contacts.length,2);
});

test('grouped Settings: five sections keep all existing actions and section changes stay open',async t=>{
 const {api,document,window,db}=await app(t),ui=api.hub.settingsPanel,menu=document.getElementById('settingsMenu');api.hub.chromeUX.open();await settle();
 assert.equal(document.querySelectorAll('#settingsCategories [role="tab"]').length,5);assert.deepEqual(copy(ui.snapshot().groups.map(g=>[g.id,g.count])),[['workspace',5],['work',10],['companion',4],['data',8],['account',3]]);assert.equal(document.querySelectorAll('.settings-group:not([hidden])').length,1);assert.equal(document.querySelector('.settings-group:not([hidden])').id,'settingsGroup-workspace');assert.equal(document.querySelectorAll('.settings-option').length,30);assert.equal(document.querySelector('#hubSettingsAppearance button'),null);
 for(const [id,group]of [['hubSettingsHeader','workspace'],['websiteDesignButton','workspace'],['claimSettingsButton','work'],['recipientSettingsButton','work'],['momoAdventureSettings','companion'],['soundscapeSettings','companion'],['backupButton','data'],['exportButton','data'],['storageManagerButton','data'],['driveSettingsButton','data'],['workspaceResetButton','data'],['cloudSignOut','account']])assert.equal(document.getElementById(id).closest('.settings-group').id,'settingsGroup-'+group);
 document.querySelector('[data-settings-group="work"]').click();assert.equal(menu.open,true);assert.equal(ui.snapshot().active,'work');document.getElementById('recipientSettingsButton').click();await settle();assert.equal(menu.open,false);assert.ok(document.getElementById('recipientDirectory'));api.closeModal();api.hub.chromeUX.open();document.querySelector('[data-settings-group="companion"]').click();document.getElementById('soundscapeSettings').click();await settle();assert.equal(menu.open,false);assert.ok(document.querySelector('#modalBody .soundscape-room'));api.closeModal();api.hub.chromeUX.open();document.querySelector('[data-settings-group="data"]').click();document.getElementById('exportButton').click();await settle();assert.equal(menu.open,false);assert.ok(document.getElementById('reportExportForm'));assert.equal(document.querySelectorAll('#exportButton').length,1);assert.equal(db.calls.length,0);
});

test('grouped Settings: search finds options across sections, escapes input and clears without closing',async t=>{
 const {api,document,window,db}=await app(t),ui=api.hub.settingsPanel,menu=document.getElementById('settingsMenu'),search=document.getElementById('settingsSearch');api.hub.chromeUX.open();await settle();const find=value=>{search.value=value;search.dispatchEvent(new window.Event('input',{bubbles:true}));};
 find('email');assert.equal(document.getElementById('settingsCategories').hidden,true);assert.equal(document.getElementById('recipientSettingsButton').closest('.settings-entry').hidden,false);assert.equal(document.getElementById('claimSettingsButton').closest('.settings-entry').hidden,true);assert.equal(document.querySelectorAll('.settings-group:not([hidden])').length,2);assert.equal(document.getElementById('settingsGroup-work').getAttribute('role'),'region');
 find('  cost KM  ');assert.equal(document.getElementById('claimSettingsButton').closest('.settings-entry').hidden,false);assert.equal(document.querySelectorAll('.settings-entry:not([hidden])').length,1);find('<img src=x onerror=alert(1)>');assert.equal(document.getElementById('settingsNoResults').hidden,false);assert.equal(document.querySelector('#settingsSections img'),null);
 document.getElementById('settingsSearchClear').click();assert.equal(menu.open,true);assert.equal(search.value,'');assert.equal(document.activeElement,search);assert.equal(ui.snapshot().active,'workspace');assert.equal(document.getElementById('settingsGroup-workspace').getAttribute('role'),'tabpanel');assert.equal(document.getElementById('settingsCategories').hidden,false);await settle();assert.equal(db.calls.length,0);
});

test('grouped Settings: keyboard section navigation, narrow-screen orientation and Escape preserve focus',async t=>{
 const {api,document,window,db}=await app(t),menu=document.getElementById('settingsMenu'),first=document.getElementById('settingsTab-workspace');api.hub.chromeUX.open();await settle();first.focus();first.dispatchEvent(new window.KeyboardEvent('keydown',{key:'ArrowDown',bubbles:true,cancelable:true}));assert.equal(document.activeElement.id,'settingsTab-work');assert.equal(document.getElementById('settingsTab-work').getAttribute('aria-selected'),'true');assert.equal(menu.open,true);
 document.activeElement.dispatchEvent(new window.KeyboardEvent('keydown',{key:'End',bubbles:true,cancelable:true}));assert.equal(document.activeElement.id,'settingsTab-account');document.activeElement.dispatchEvent(new window.KeyboardEvent('keydown',{key:'Home',bubbles:true,cancelable:true}));assert.equal(document.activeElement,first);assert.equal(document.querySelectorAll('#settingsCategories [tabindex="0"]').length,1);
 Object.defineProperty(window,'innerWidth',{configurable:true,value:375});window.dispatchEvent(new window.Event('resize'));assert.equal(document.getElementById('settingsCategories').getAttribute('aria-orientation'),'horizontal');first.dispatchEvent(new window.KeyboardEvent('keydown',{key:'ArrowLeft',bubbles:true,cancelable:true}));assert.equal(document.activeElement.id,'settingsTab-account');document.activeElement.dispatchEvent(new window.KeyboardEvent('keydown',{key:'Escape',bubbles:true}));assert.equal(menu.open,false);assert.equal(document.activeElement,menu.querySelector('summary'));assert.equal(db.calls.length,0);
});

test('grouped Settings: later launchers and sync visibility update without cloning controls or writing records',async t=>{
 const {api,document,window,db}=await app(t),ui=api.hub.settingsPanel,button=document.createElement('button');button.id='customWorkspaceSetting';button.textContent='Custom workspace option';let clicked=0;button.addEventListener('click',()=>clicked++);document.getElementById('hubSettingsAppearance').append(button);await settle();assert.equal(document.querySelector('#settingsItems-workspace #customWorkspaceSetting'),button);assert.equal(ui.snapshot().groups.find(g=>g.id==='workspace').count,6);for(let i=0;i<3;i++)ui.mount();assert.equal(document.querySelectorAll('#customWorkspaceSetting').length,1);
 api.hub.chromeUX.open();button.click();assert.equal(clicked,1);assert.equal(document.getElementById('settingsMenu').open,false);button.hidden=true;await settle();assert.equal(button.closest('.settings-entry').hidden,true);assert.equal(ui.snapshot().groups.find(g=>g.id==='workspace').count,5);
 api.cloud.conflict=true;api.cloud.status='Newer records need review';api.notice();await settle();assert.equal(document.getElementById('cloudRetry').closest('.settings-entry').hidden,true);assert.equal(document.getElementById('cloudReload').closest('.settings-entry').hidden,false);assert.equal(document.getElementById('restoreButton').disabled,true);assert.equal(ui.snapshot().groups.find(g=>g.id==='data').count,7);assert.match(document.getElementById('settingsSaveStatus').textContent,/review/);assert.equal(db.calls.length,0);
});

test('grouped Settings: sign-out clears the search and hides account-owned options while sign-in remains available',async t=>{
 const {api,document,window,db}=await app(t),search=document.getElementById('settingsSearch');search.value='company';search.dispatchEvent(new window.Event('input',{bubbles:true}));api.cloud.ready=false;api.cloud.user=null;api.notice();api.showTab('home');await settle();assert.equal(search.value,'');assert.equal(document.getElementById('settingsTab-work').hidden,true);assert.equal(document.getElementById('settingsTab-companion').hidden,true);assert.equal(document.getElementById('hubSettingsHeader').closest('.settings-entry').hidden,true);assert.equal(document.getElementById('recipientSettingsButton').closest('.settings-entry').hidden,true);assert.equal(document.getElementById('cloudAccountButton').hidden,false);assert.equal(document.getElementById('cloudAccountButton').textContent,'Sign in');assert.equal(api.hub.settingsPanel.snapshot().active,'account');
 await api.login();await settle();assert.equal(document.getElementById('settingsTab-work').hidden,false);assert.equal(document.getElementById('hubSettingsHeader').closest('.settings-entry').hidden,false);assert.equal(api.hub.settingsPanel.snapshot().active,'workspace');assert.equal(db.calls.length,0);
});

function tngFixtureRow(patch={}){return {id:'t1',transactionNo:'0001',section:'offline',page:1,width:595,height:842,date:'2026-10-09',postedDate:'2026-10-10',time:'09:00:00',type:'Fare Usage - Toll/Bus',sector:'TOLL',entry:'Demo entry',exit:'Demo exit',amountCents:166,kind:'toll',category:'toll',rect:{x:20,y:60,w:555,h:30},originalRect:{x:20,y:60,w:555,h:30},headerRect:{x:20,y:20,w:555,h:30},errors:[],manual:false,selected:false,bookingKey:'',description:'Demo toll',...patch};}
function mockTngReader(window,rows){window.HTMLCanvasElement.prototype.getContext=()=>({drawImage(){}});let closed=0;const result={rows:copy(rows),warnings:[],source:{fileHash:'a'.repeat(64),cardKey:'b'.repeat(64),fileName:'fixture.pdf',pages:1},close(){closed++;},renderPage:async()=>{const canvas=window.document.createElement('canvas');canvas.width=1190;canvas.height=1684;return canvas;}};window.WorkHubTngFiles.read=async()=>result;return{result,closed:()=>closed};}

test('TNG desk: date filtering, on-site suggestions and confirmed saves update claims exactly once',async t=>{
 const {api,document,window,db}=await app(t);api.setMonth('2026-10');addBooking(api,document,'09:00','10:00',{date:'2026-10-09'});api.mutate(d=>d.schedule.forEach(s=>s.location='Client site'));await settle();api.showTab('schedule');assert.ok(document.querySelector('[data-tng="open"]'));const ui=api.hub.tng;ui.open();mockTngReader(window,[tngFixtureRow(),tngFixtureRow({id:'reload',transactionNo:'0002',kind:'reload',amountCents:2000}),tngFixtureRow({id:'other',transactionNo:'0003',date:'2026-10-08',postedDate:'2026-10-08',amountCents:250})]);const calls=db.calls.length;await ui.loadFile({name:'fixture.pdf'});ui.matchVisits();assert.equal(ui.snapshot().selected,1);assert.equal(ui.snapshot().rows[0].bookingKey,api.state().schedule[0].bookingId);assert.equal(db.calls.length,calls);ui.save();await settle();assert.equal(db.calls.length,calls+1);assert.equal(api.hub.claims.summary().tollCents,166);assert.equal(api.state().workhub.claims.expenses.length,1);assert.equal(ui.snapshot().selected,0);assert.equal(ui.snapshot().rows[0].selected,true,'Keep saved PDF rows available for evidence.');assert.throws(()=>ui.save(),/at least one/);assert.equal(api.state().workhub.claims.expenses.length,1);const restored=api.parseBackup(api.payload(api.state()));assert.equal(restored.workhub.claims.expenses[0].tngSource.transactionNo,'0001');assert.ok(document.querySelector('[data-tng="open-source"]'));
 const basis=document.getElementById('tngBasis');basis.value='posted';basis.dispatchEvent(new window.Event('change',{bubbles:true}));assert.equal(ui.snapshot().basis,'posted');ui.matchVisits();assert.equal(ui.snapshot().selected,0);
});
test('TNG wallet desk: new source sections survive save and backup while non-expense wallet rows remain excluded',async t=>{
 const {api,document,window}=await app(t),ui=api.hub.tng;api.showTab('schedule');ui.open();
 const wallet=tngFixtureRow({section:'ewallet',page:2,headerPage:1,width:842,height:595,date:'2026-10-08',postedDate:'2026-10-09',type:'RFID Payment'});
 mockTngReader(window,[wallet,...['reload','credit','transfer','unsuccessful','unsupported'].map((kind,n)=>tngFixtureRow({id:'blocked'+n,transactionNo:'EXCLUDED'+n,section:'ewallet',kind,errors:[]}))]);
 await ui.loadFile({name:'fictional-wallet.pdf'});assert.equal(document.querySelectorAll('[data-tng-select]:disabled').length,5);assert.match(document.getElementById('tngStudio').textContent,/Statement.*posted date/);assert.match(document.getElementById('tngStudio').textContent,/Transfer · excluded/);
 document.querySelector('[data-tng="select-visible"]').click();assert.equal(ui.snapshot().selected,1);ui.save();await settle();
 const expense=api.state().workhub.claims.expenses[0];assert.equal(expense.date,'2026-10-08');assert.equal(expense.tngSource.section,'ewallet');assert.equal(expense.tngSource.headerPage,1);assert.equal(api.state().workhub.claims.expenses.length,1);
 const restored=api.parseBackup(api.payload(api.state()));assert.equal(restored.workhub.claims.expenses[0].tngSource.headerPage,1);assert.equal(restored.workhub.claims.expenses[0].tngSource.postedDate,'2026-10-09');
});

test('TNG desk: manual expenses are explicit drafts and existing source metadata survives ledger edits',async t=>{
 const {api,document,window,db}=await app(t),ui=api.hub.tng;api.setMonth('2026-10');api.showTab('schedule');ui.open();document.querySelector('[data-tng="manual"]').click();let f=document.getElementById('tngRowForm');fill(f,{date:'2026-10-09',postedDate:'2026-10-09',amount:'4.50',description:'Parking after workshop',category:'parking',notes:'Manual receipt'});ui.rowForm(f);await settle();assert.equal(api.state().workhub.claims.expenses.length,0);ui.save();await settle();assert.equal(api.hub.claims.summary().otherCents,450);assert.equal(api.state().workhub.claims.expenses[0].tngSource,undefined);assert.equal(ui.snapshot().selected,0);
 mockTngReader(window,[tngFixtureRow()]);await ui.loadFile({name:'fixture.pdf'});document.querySelector('[data-tng="select-visible"]').click();ui.save();await settle();const e=api.state().workhub.claims.expenses.find(e=>e.tngSource),source=copy(e.tngSource);api.hub.claims.expenseForm(e.id);f=document.getElementById('claimExpenseForm');fill(f,{description:'Reviewed toll'});api.hub.claims.saveExpense(f);await settle();assert.deepEqual(copy(api.state().workhub.claims.expenses.find(x=>x.id===e.id).tngSource),source);ui.openSource(e.id);assert.match(document.getElementById('modalTitle').textContent,/TNG/);assert.equal(ui.snapshot().rows[0].selected,true);
});
test('TNG desk: late PDF reads are discarded after account changes',async t=>{
 const {api,document,window,db}=await app(t),ui=api.hub.tng;ui.open();let finish;window.WorkHubTngFiles.read=()=>new Promise(resolve=>finish=resolve);const pending=ui.loadFile({name:'fixture.pdf'});await settle();api.cloud.ready=false;api.cloud.user=null;api.showTab('home');let closed=false;finish({rows:[tngFixtureRow()],warnings:[],source:{fileHash:'a'.repeat(64),cardKey:'b'.repeat(64),fileName:'fixture.pdf',pages:1},close(){closed=true;}});await pending;assert.equal(ui.snapshot().rows.length,0);assert.equal(closed,true);assert.equal(db.calls.length,0);
});
test('TNG desk: late exports and stale manual forms cannot cross accounts',async t=>{
 const {api,document,window,db}=await app(t),ui=api.hub.tng;
 let downloads=0,finish;
 window.URL.createObjectURL=()=>{downloads++;return 'blob:fixture';};
 window.URL.revokeObjectURL=()=>{};
 window.HTMLAnchorElement.prototype.click=()=>{};
 ui.open();
 const reader=mockTngReader(window,[tngFixtureRow()]);
 await ui.loadFile({name:'fixture.pdf'});
 document.querySelector('[data-tng="select-visible"]').click();
 window.WorkHubTngFiles.pdfPack=()=>new Promise(resolve=>finish=resolve);
 const pending=ui.download('pdf');
 await settle();
 api.cloud.user={id:'22222222-2222-4222-8222-222222222222',email:'other@example.com'};
 ui.sync();
 finish(new Blob(['pdf'],{type:'application/pdf'}));
 await pending;
 assert.equal(downloads,0);
 assert.equal(reader.closed(),1);
 assert.equal(ui.snapshot().rows.length,0);
 assert.equal(document.getElementById('modal').open,false);
 await api.access.load(api.cloud.user);
 ui.open();
 document.querySelector('[data-tng="manual"]').click();
 const stale=document.getElementById('tngRowForm');
 fill(stale,{date:'2026-10-09',postedDate:'2026-10-09',amount:'4.50',description:'Private draft',category:'parking',notes:''});
 api.cloud.user={id:'33333333-3333-4333-8333-333333333333',email:'third@example.com'};
 assert.throws(()=>ui.rowForm(stale),/Reopen the review/);
 assert.equal(ui.snapshot().rows.length,0);
 assert.equal(api.state().workhub.claims.expenses.length,0);
 assert.equal(db.calls.length,0);
});
test('TNG desk: keyboard crop edits are bounded and evidence export uses the edited crop without saving records',async t=>{
 const {api,document,window,db}=await app(t),ui=api.hub.tng;window.HTMLCanvasElement.prototype.getContext=()=>({drawImage(){}});let downloads=0;window.URL.createObjectURL=()=>{downloads++;return'blob:fixture';};window.URL.revokeObjectURL=()=>{};window.HTMLAnchorElement.prototype.click=()=>{};ui.open();mockTngReader(window,[tngFixtureRow()]);await ui.loadFile({name:'fixture.pdf'});document.querySelector('[data-tng="preview"]').click();await settle();const before=ui.snapshot().rows[0].rect.x;document.getElementById('tngCropFrame').dispatchEvent(new window.KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true,cancelable:true}));assert.equal(ui.snapshot().rows[0].rect.x,before+1);let used;window.WorkHubTngFiles.crop=async(_s,r,header)=>{used={r:copy(r),header};return{};};window.WorkHubTngFiles.png=async()=>new Blob(['png'],{type:'image/png'});await ui.download('png');assert.equal(used.r.rect.x,before+1);assert.equal(used.header,true);assert.equal(downloads,1);assert.equal(db.calls.length,0);
});
test('claim types: special destinations survive Schedule edits, inherit on receipts and reopen from cloud',async t=>{
 const ctx=await app(t),{api,document,window,db}=ctx;api.setMonth('2026-10');api.openRangeEditor('2026-10-09','14:00','',true);let f=document.getElementById('scheduleForm');fill(f,{claimType:'special',travelLocationId:'__one-off__',text:'Training visit'});f.elements.namedItem('travelLocationId').dispatchEvent(new window.Event('change',{bubbles:true}));assert.equal(f.elements.namedItem('claimLocationName').disabled,false);assert.equal(f.querySelector('[data-claim-route-fields]').disabled,true);assert.throws(()=>api.saveRange(f),/one-off destination/);f.elements.namedItem('claimLocationName').value='Training <venue>';api.saveRange(f);await settle();let slot=api.state().schedule[0];assert.equal(slot.claimType,'special');assert.equal(slot.claimLocationName,'Training <venue>');assert.equal(slot.travel,null);api.openRangeEditor('2026-10-09','14:00');f=document.getElementById('scheduleForm');assert.equal(f.elements.namedItem('travelLocationId').value,'__one-off__');assert.equal(f.elements.namedItem('claimType').value,'special');api.saveRange(f);await settle();api.viewBooking('2026-10-09','14:00');assert.match(document.querySelector('.claim-booking-details').textContent,/Special claims/);assert.equal(document.querySelector('.claim-booking-details venue'),null);document.querySelector('[data-claim="add-expense"]').click();f=document.getElementById('claimExpenseForm');assert.equal(f.elements.namedItem('claimType').value,'special');assert.equal(f.elements.namedItem('locationId').value,'__one-off__');fill(f,{amount:'4.50',description:'Training toll'});api.hub.claims.saveExpense(f);await settle();assert.equal(api.hub.claims.summary().byClaimType.special.totalCents,450);api.showTab('schedule');assert.match(document.querySelector('.claim-type-totals').textContent,/Special claimsRM 4\.50/);const restored=api.parseBackup(api.payload(api.state()));assert.equal(restored.schedule[0].claimLocationName,'Training <venue>');const reopened=await app(t,{remote:copy(db.row),login:false});await reopened.api.loadCloud(sessionUser);reopened.api.setMonth('2026-10');assert.equal(reopened.api.state().schedule[0].claimType,'special');assert.equal(reopened.api.hub.claims.summary().byClaimType.special.totalCents,450);
});

test('TNG claim packs: editable captions and client/special export choices remain local and save the chosen type',async t=>{
 const {api,document,window,db}=await app(t),ui=api.hub.tng;api.setMonth('2026-10');ui.open();mockTngReader(window,[tngFixtureRow(),tngFixtureRow({id:'t2',transactionNo:'0002',time:'10:00:00'}),tngFixtureRow({id:'t3',transactionNo:'0003',time:'17:00:00'})]);await ui.loadFile({name:'fixture.pdf'});document.querySelector('[data-tng="select-visible"]').click();assert.equal(document.querySelectorAll('[data-tng-caption]').length,2);let caption=document.querySelector('[data-tng-caption]');assert.equal(caption.value,'tol 2 of 2 (09/10/2026 to)');caption.value='tol 4 of 4 (09/10/2026 to)';caption.dispatchEvent(new window.Event('input',{bubbles:true}));document.getElementById('tngKind').dispatchEvent(new window.Event('change',{bubbles:true}));assert.equal(document.querySelector('[data-tng-caption]').value,'tol 4 of 4 (09/10/2026 to)');let pack,downloads=0;window.WorkHubTngFiles.pdfPack=async(_s,rows,header,alive,options)=>{pack={rows:copy(rows),header,options:copy(options)};assert.equal(alive(),true);return new Blob(['fixture'],{type:'application/pdf'});};window.URL.createObjectURL=()=>{downloads++;return'blob:claim';};window.URL.revokeObjectURL=()=>{};window.HTMLAnchorElement.prototype.click=()=>{};await ui.download('pdf');assert.equal(pack.options.claimType,'client-site');assert.equal(pack.options.captions['2026-10-09|to'],'tol 4 of 4 (09/10/2026 to)');assert.equal(downloads,1);assert.equal(db.calls.length,0);const type=document.getElementById('tngClaimType');type.value='special';type.dispatchEvent(new window.Event('change',{bubbles:true}));assert.equal(document.querySelectorAll('[data-tng-caption]').length,0);assert.match(document.querySelector('.tng-evidence-plan').textContent,/existing evidence format/);await ui.download('pdf');assert.equal(pack.options.claimType,'special');ui.save();await settle();assert.ok(api.state().workhub.claims.expenses.every(e=>e.claimType==='special'));assert.equal(api.hub.claims.summary().byClaimType.special.totalCents,498);let select=document.getElementById('tngClaimType');select.value='client-site';select.dispatchEvent(new window.Event('change',{bubbles:true}));assert.ok([...document.querySelectorAll('[data-tng-select]')].every(e=>e.disabled));await assert.rejects(()=>ui.download('pdf'),/at least one/);ui.openSource(api.state().workhub.claims.expenses[0].id);assert.equal(ui.snapshot().claimType,'special');assert.equal(document.getElementById('tngClaimType').value,'special');
});

test('saved Lab results autoplay indefinitely, pause/stop locally, and restart automatically on returning',async t=>{
 const ctx=await app(t,{styles:true}),{api,document,window,db}=ctx,id=addLabCase(api,document);addExperiment(ctx,id,'Passed check',{outcome:'Passed',result:'Confirmed'});addExperiment(ctx,id,'Failed check',{outcome:'Failed',result:'Not resolved'});await settle();api.showTab('home');api.showTab('lab');const ws=api.hub.workbench.workshop,host=()=>document.querySelector('.lab-case'),calls=db.calls.length,before=copy(api.state().workhub.lab);assert.equal(host().dataset.playback,'running');assert.ok(document.querySelector('[data-outcome="Passed"] .lab-result-motion'));assert.ok(document.querySelector('[data-outcome="Failed"] .lab-result-motion'));const original=window.Date.now;window.Date.now=()=>original()+600000;ws.tick();assert.equal(host().dataset.playback,'running');assert.match(window.getComputedStyle(document.querySelector('.lab-result-motion b')).animation,/infinite/);document.querySelector('[data-workshop="playback-toggle"]').click();assert.equal(host().dataset.playback,'paused');document.querySelector('[data-workshop="playback-toggle"]').click();assert.equal(host().dataset.playback,'running');const speed=document.getElementById('labPlaybackSpeed');speed.value='2';speed.dispatchEvent(new window.Event('change',{bubbles:true}));assert.equal(host().style.getPropertyValue('--lab-loop-duration'),'2s');document.querySelector('[data-workshop="playback-stop"]').click();assert.equal(host().dataset.playback,'stopped');api.showTab('home');api.showTab('lab');assert.equal(host().dataset.playback,'running');await settle();assert.equal(db.calls.length,calls);assert.deepEqual(copy(api.state().workhub.lab),before);
});
test('saved solved Lab cases animate on reopen and motion/privacy preferences suspend playback without writes',async t=>{
 const {api,document,window,db}=await app(t),id=addLabCase(api,document,{status:'Solved',solution:'Verified answer'});await settle();api.showTab('lab');assert.equal(document.querySelector('.lab-case').dataset.playback,'running');assert.ok(document.querySelector('.lab-issue .lab-result-motion'));const calls=db.calls.length;window.matchMedia=()=>({matches:true});api.hub.workbench.tick();assert.equal(document.querySelector('.lab-case').dataset.playback,'paused');window.matchMedia=()=>({matches:false});api.hub.workbench.tick();assert.equal(document.querySelector('.lab-case').dataset.playback,'running');document.body.classList.add('hub-private');await settle();assert.equal(document.querySelector('.lab-case').dataset.playback,'paused');document.body.classList.remove('hub-private');api.hub.workbench.tick();assert.equal(document.querySelector('.lab-case').dataset.playback,'running');api.openMMAreaManager();api.hub.workbench.tick();assert.equal(document.querySelector('.lab-case').dataset.playback,'paused');api.closeModal();api.hub.workbench.tick();assert.equal(document.querySelector('.lab-case').dataset.playback,'running');assert.equal(db.calls.length,calls);
 const reopened=await app(t,{remote:copy(db.row),login:false});await reopened.api.loadCloud(sessionUser);reopened.api.showTab('lab');assert.equal(reopened.document.querySelector('.lab-case').dataset.playback,'running');
});

async function saveProgressRemark(ctx, ticketId, remarks) {
 const {api,document,window}=ctx;
 const ticket=api.state().tickets.find(t=>t.id===ticketId);
 const tracker=api.state().trackers.find(p=>p.ticket===ticket.ticket);
 await api.action({dataset:{action:'progress-detail',id:tracker.id}});
 const form=document.getElementById('progressForm');
 form.elements.namedItem('remarks').value=remarks;
 form.dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));
 await settle();
}

test('ticket history appends only changed remarks with date and time, without prefixes',async t=>{
 const ctx=await app(t),{api,document,window,db}=ctx;
 useDay(window,'2026-10-20');
 const id=addReportTicket(api,document);
 await settle();
 assert.equal(api.state().tickets[0].history,'');
 assert.equal(api.state().tickets[0].historyDate,'');
 await saveProgressRemark(ctx,id,'  Awaiting user confirmation  ');
 let ticket=api.state().tickets[0];
 assert.equal(ticket.history,'Awaiting user confirmation [20-10-2026 12:00:00]');
 assert.equal(ticket.historyDate,'2026-10-20');
 assert.equal(ticket.historyTime,'12:00:00');
 const saved=copy(ticket);
 useDay(window,'2026-10-21');
 await saveProgressRemark(ctx,id,'Awaiting user confirmation');
 assert.equal(api.state().tickets[0].history,saved.history);
 assert.equal(api.state().tickets[0].historyDate,saved.historyDate);
 await saveProgressRemark(ctx,id,'Test complete\nUser confirmed the result');
 ticket=api.state().tickets[0];
 assert.equal(ticket.history,saved.history+'\nTest complete\nUser confirmed the result [21-10-2026 12:00:00]');
 api.showTab('tickets');
 document.getElementById('statusFilter').value='';
 document.getElementById('statusFilter').dispatchEvent(new window.Event('change',{bubbles:true}));
 assert.equal(document.querySelector('.ticket-history-preview p').textContent,'Test complete\nUser confirmed the result [21-10-2026 12:00:00]');
 const second=copy(ticket);
 await saveProgressRemark(ctx,id,'   ');
 assert.equal(api.state().tickets[0].history,second.history);
 assert.equal(api.state().tickets[0].historyTime,second.historyTime);
 assert.equal(api.parseBackup(api.payload(api.state())).tickets[0].history,second.history);
 const reopened=await app(t,{remote:copy(db.row),login:false});
 await reopened.api.loadCloud(sessionUser);
 assert.equal(reopened.api.state().tickets[0].history,second.history);
});

test('ticket status and milestone changes preserve the remarks journal and its timestamp',async t=>{
 const ctx=await app(t),{api,document,window}=ctx;
 useDay(window,'2026-10-20');
 const id=addReportTicket(api,document);
 await saveProgressRemark(ctx,id,'Keep this useful update');
 const prior=copy(api.state().tickets[0]);
 useDay(window,'2026-10-21');
 api.showTab('tickets');
 document.getElementById('statusFilter').value='';
 document.getElementById('statusFilter').dispatchEvent(new window.Event('change',{bubbles:true}));
 let status=document.querySelector('select[data-ticket-status]');
 status.value='Closed';
 status.dispatchEvent(new window.Event('change',{bubbles:true}));
 await settle();
 assert.equal(api.state().tickets[0].status,'Closed');
 assert.ok(api.state().trackers[0].steps.every(Boolean));
 assert.equal(api.state().workhub.ticketClosures[0].date,'2026-10-21');
 assert.equal(api.state().tickets[0].history,prior.history);
 assert.equal(api.state().tickets[0].historyDate,prior.historyDate);
 api.editRecord('tickets',id);
 const editor=document.getElementById('editForm');
 editor.elements.namedItem('status').value='Pending';
 api.saveEdit(editor);
 await settle();
 assert.equal(api.state().tickets[0].history,prior.history);
 await api.action({dataset:{action:'detail',id}});
 const checkbox=document.querySelector('.ticket-milestones [data-step="all"]');
 checkbox.checked=true;
 checkbox.dispatchEvent(new window.Event('change',{bubbles:true}));
 await settle();
 assert.equal(api.state().tickets[0].status,'Closed');
 assert.equal(api.state().tickets[0].history,prior.history);
 assert.equal(api.state().tickets[0].historyTime,prior.historyTime);
 assert.ok(api.state().workhub.workLibrary.events.some(e=>e.title==='Status changed'));
});

test('ticket history preserves older entries and manual updates use plain timestamped remarks',async t=>{
 const ctx=await app(t),{api,document,window}=ctx;
 useDay(window,'2026-10-20');
 const id=addWishlistTicket(api,document),legacy=api.state().tickets[0].history;
 await saveProgressRemark(ctx,id,'New progress note');
 assert.equal(api.state().tickets[0].history,legacy+'\nNew progress note [20-10-2026 12:00:00]');
 await api.action({dataset:{action:'detail',id}});
 let form=document.getElementById('historyForm');
 form.elements.namedItem('newHistory').value='Manual follow-up';
 form.dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));
 await settle();
 assert.ok(api.state().tickets[0].history.startsWith(legacy+'\n'));
 assert.ok(api.state().tickets[0].history.endsWith('Manual follow-up [20-10-2026 12:00:00]'));
 assert.equal(document.querySelector('.ticket-detail-update p').textContent,'Manual follow-up [20-10-2026 12:00:00]');
 const sheet=window.WorkHubReports.build(api.state(),{asOf:'2026-10-20'}).sheets.find(s=>s.name==='Ticket updates');
 assert.equal(sheet.rows.length,3);
 assert.equal(sheet.rows[0].values[3],legacy);
 assert.equal(sheet.rows[1].values[3],'New progress note [20-10-2026 12:00:00]');
 assert.equal(sheet.rows[2].values[3],'Manual follow-up [20-10-2026 12:00:00]');
});

function reminderClock(window, stamp) {
 const NativeDate=window.Date;
 window.Date=class extends NativeDate {
  constructor(...args){super(...(args.length?args:[stamp]));}
  static now(){return new NativeDate(stamp).getTime();}
 };
}

test('timed reminders: end-of-day alerts arrive at the chosen minute without hiding the task or saving clock ticks',async t=>{
 const {api,document,window,db}=await app(t),ui=api.hub.reminders;
 reminderClock(window,'2026-10-20T12:00:00');
 const id=addMainTask(api,document,'Prepare the end-of-day update');
 await settle();const before=copy(api.state().tasks[0]);api.showTab('tasks');
 ui.editor('tasks',id);document.querySelector('[data-quick="eod"]').click();
 const f=document.getElementById('reminderForm');
 assert.equal(f.elements.namedItem('until').value,'2026-10-20');
 assert.equal(f.elements.namedItem('time').value,'18:00');
 assert.equal(f.elements.namedItem('hideUntilDue').checked,false);
 f.elements.namedItem('note').value='Update the ticket <img src=x> before signing off';
 f.dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));await settle();
 const r=api.state().workhub.reminders[0],writes=db.calls.length;
 assert.equal(r.at,'2026-10-20T10:00:00.000Z');assert.equal(r.hideUntilDue,false);
 assert.ok(document.querySelector('.task-main-card'));assert.equal(document.getElementById('reminderAlert'),null);
 reminderClock(window,'2026-10-20T17:59:59');ui.tick();assert.equal(document.getElementById('reminderAlert'),null);
 reminderClock(window,'2026-10-20T18:00:00');ui.tick();
 const alert=document.getElementById('reminderAlert');assert.ok(alert);
 assert.match(alert.textContent,/before signing off/);assert.equal(alert.querySelector('img'),null);
 ui.tick();assert.equal(document.getElementById('reminderAlert'),alert);
 assert.equal(db.calls.length,writes);assert.deepEqual(copy(api.state().tasks[0]),before);
 assert.equal(api.parseBackup(api.payload(api.state())).workhub.reminders[0].at,r.at);
});

test('timed reminders: due alerts wait for editing and respect hidden pages and Privacy',async t=>{
 const {api,document,window,db}=await app(t),ui=api.hub.reminders;
 reminderClock(window,'2026-10-20T12:00:00');const id=addMainTask(api,document,'Review a draft');
 ui.schedule('tasks',id,'2026-10-20T04:15:00.000Z','Review this draft');await settle();
 api.editRecord('tasks',id);const f=document.getElementById('editForm');f.elements.namedItem('task').value='Unsaved draft remains';
 const writes=db.calls.length;reminderClock(window,'2026-10-20T12:15:00');ui.tick();
 assert.equal(document.getElementById('editForm'),f);assert.equal(f.elements.namedItem('task').value,'Unsaved draft remains');
 assert.equal(document.getElementById('reminderAlert'),null);
 api.closeModal();
 const inline=document.createElement('input');document.getElementById('view').append(inline);inline.value='Unsaved inline text';inline.focus();
 ui.tick();assert.equal(inline.isConnected,true);assert.equal(document.activeElement,inline);assert.equal(inline.value,'Unsaved inline text');assert.equal(document.getElementById('reminderAlert'),null);
 inline.blur();inline.remove();ui.tick();assert.ok(document.getElementById('reminderAlert'));
 document.body.classList.add('hub-private');ui.tick();assert.equal(document.getElementById('reminderAlert'),null);
 document.body.classList.remove('hub-private');ui.tick();assert.ok(document.getElementById('reminderAlert'));
 Object.defineProperty(document,'hidden',{configurable:true,get:()=>true});ui.tick();assert.equal(document.getElementById('reminderAlert'),null);
 Object.defineProperty(document,'hidden',{configurable:true,get:()=>false});document.dispatchEvent(new window.Event('visibilitychange'));
 assert.ok(document.getElementById('reminderAlert'));assert.equal(db.calls.length,writes);
});

test('timed reminders: snooze reschedules once and hiding an alert keeps it in the inbox without cloud writes',async t=>{
 const {api,document,window,db}=await app(t),ui=api.hub.reminders;
 reminderClock(window,'2026-10-20T12:00:00');const id=addMainTask(api,document,'Call back after lunch');
 ui.schedule('tasks',id,'2026-10-20T04:15:00.000Z','Call the user back');await settle();
 reminderClock(window,'2026-10-20T12:15:00');ui.tick();const writes=db.calls.length;
 document.querySelector('#reminderAlert [data-reminder="later15"]').click();await settle();
 assert.equal(api.state().workhub.reminders[0].at,'2026-10-20T04:30:00.000Z');
 assert.equal(api.state().workhub.reminders[0].note,'Call the user back');assert.equal(db.calls.length,writes+1);
 assert.equal(document.getElementById('reminderAlert'),null);
 reminderClock(window,'2026-10-20T12:30:00');ui.tick();assert.ok(document.getElementById('reminderAlert'));
 document.querySelector('[data-reminder="hide-alert"]').click();ui.tick();
 assert.equal(document.getElementById('reminderAlert'),null);assert.equal(db.calls.length,writes+1);
 assert.equal(api.state().workhub.reminders.length,1);ui.inbox();assert.match(document.getElementById('modalBody').textContent,/Call the user back/);
 document.querySelector('.reminder-inbox [data-reminder="dismiss"]').click();await settle();
 assert.equal(api.state().workhub.reminders.length,0);assert.equal(api.state().tasks[0].done,false);
});

test('timed reminders: relative choices cross midnight, end-of-day time is editable and past times are rejected',async t=>{
 const {api,document,window,db}=await app(t),ui=api.hub.reminders;
 reminderClock(window,'2026-10-20T23:55:00');const id=addMainTask(api,document,'Tomorrow review');ui.editor('tasks',id);
 document.querySelector('[data-quick="15"]').click();let f=document.getElementById('reminderForm');
 assert.equal(f.elements.namedItem('until').value,'2026-10-21');assert.equal(f.elements.namedItem('time').value,'00:10');
 const end=document.getElementById('reminderEndTime');end.value='17:30';end.dispatchEvent(new window.Event('change',{bubbles:true}));
 document.querySelector('[data-quick="eod"]').click();assert.equal(f.elements.namedItem('until').value,'2026-10-21');assert.equal(f.elements.namedItem('time').value,'17:30');
 const writes=db.calls.length;f.elements.namedItem('until').value='2026-10-20';f.elements.namedItem('time').value='12:00';
 f.dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));await settle();
 assert.equal(api.state().workhub.reminders.length,0);assert.equal(db.calls.length,writes);assert.equal(document.getElementById('modal').open,true);
 assert.equal(window.localStorage.getItem('mm-tracker.reminder-end-time'),'17:30');
});

test('timed reminders: exact times survive cloud reopen and calendar/report exports without extra saves',async t=>{
 const {api,document,window,db}=await app(t),ui=api.hub.reminders;
 reminderClock(window,'2026-10-20T12:00:00');const id=addMainTask(api,document,'Review before signing off');
 ui.schedule('tasks',id,'2026-10-20T10:00:00.000Z','Send the final update');await settle();const writes=db.calls.length;
 let downloaded;window.URL.createObjectURL=blob=>{downloaded=blob;return 'blob:calendar';};window.URL.revokeObjectURL=()=>{};window.HTMLAnchorElement.prototype.click=()=>{};
 ui.exportCalendar('tasks',id);assert.match(await downloaded.text(),/DTSTART:20261020T100000Z/);assert.equal(db.calls.length,writes);
 const sheet=window.WorkHubReports.build(api.state(),{asOf:'2026-10-20'}).sheets.find(s=>s.name==='Reminders');
 assert.equal(sheet.rows[0].values[3],'Scheduled');assert.equal(sheet.rows[0].values[5],'2026-10-20T10:00:00.000Z');assert.equal(sheet.rows[0].values[6],'No');
 const reopened=await app(t,{remote:copy(db.row),login:false});reminderClock(reopened.window,'2026-10-20T18:30:00');await reopened.api.loadCloud(sessionUser);await settle();
 assert.equal(reopened.api.state().workhub.reminders[0].at,'2026-10-20T10:00:00.000Z');assert.ok(reopened.document.getElementById('reminderAlert'));
});

test('timed reminders: switching accounts closes the old reminder editor and rejects its stale form',async t=>{
 const {api,document,window,db}=await app(t),ui=api.hub.reminders;
 reminderClock(window,'2026-10-20T12:00:00');const id=addMainTask(api,document,'Private reminder');await settle();ui.editor('tasks',id);
 const stale=document.getElementById('reminderForm'),writes=db.calls.length;
 api.cloud.ready=false;api.cloud.user=null;ui.tick();assert.equal(document.getElementById('modal').open,false);
 stale.dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));await settle();
 assert.equal(db.calls.length,writes);assert.equal(api.state().workhub.reminders.length,0);assert.equal(document.getElementById('reminderAlert'),null);
});

test('grouped Settings: option spacing overrides header button styles and hidden sections stay hidden',async t=>{
 const {api,document,window}=await app(t,{styles:true});api.hub.chromeUX.open();api.hub.settingsPanel.select('work');const button=document.getElementById('claimSettingsButton'),style=window.getComputedStyle(button);assert.ok(parseFloat(style.paddingLeft)>=40,'Reserve space for the icon.');assert.ok(parseFloat(style.paddingBottom)>=35,'Reserve space for the description.');assert.equal(window.getComputedStyle(document.getElementById('hubSettingsAppearance')).display,'none');assert.equal(window.getComputedStyle(document.getElementById('settingsGroup-workspace')).display,'none');assert.equal(window.getComputedStyle(document.getElementById('settingsTab-work')).display,'flex');assert.equal(window.getComputedStyle(button.closest('.settings-entry').querySelector('.settings-entry-note')).position,'absolute');
});

// Schedule companies use the same maintained company records as Projects.
test('Schedule companies: multi-day minute bookings save, reopen and display companies in Calendar and the time grid',async t=>{
 const {api,document,window,db}=await app(t);addCompany(api,document,'Farms <img src=x> & Co');await settle();const company=api.state().projectCompanies[0];
 api.openRangeEditor('2026-10-20','09:15','',true);let f=document.getElementById('scheduleForm');assert.match(f.elements.namedItem('companyId').textContent,/Farms <img src=x> & Co/);assert.equal(f.querySelector('.schedule-company-field img'),null);assert.ok(f.querySelector('optgroup'));
 fill(f,{companyId:company.id,endDate:'2026-10-22',endTime:'10:45',text:'Company workshop'});api.saveRange(f);await settle();
 assert.equal(api.state().schedule.length,6);assert.ok(api.state().schedule.every(s=>s.companyId===company.id&&s.companyName===company.name));assert.equal(db.row.document.data.schedule[0].companyId,company.id);assert.equal(api.parseBackup(api.payload(api.state())).schedule[0].companyName,company.name);
 api.openRangeEditor('2026-10-20','09:15');f=document.getElementById('scheduleForm');assert.equal(f.elements.namedItem('companyId').value,company.id);assert.equal(f.elements.namedItem('endTime').value,'10:45');api.closeModal();const writes=db.calls.length;api.setMonth('2026-10');api.showTab('schedule');
 const badges=[...document.querySelectorAll('.day-bookings .booking-company')];assert.equal(badges.length,3);assert.ok(badges.every(el=>el.textContent.includes(company.name)));assert.equal(document.querySelector('.day-bookings .booking-company img'),null);
 await api.action(document.querySelector('[data-action="schedule-day"][data-date="2026-10-20"]'));assert.match(document.querySelector('.agenda-bookings .booking-company').textContent,/Farms <img src=x> & Co/);
 api.viewBooking('2026-10-20','09:15');assert.equal(document.querySelector('#modalBody form'),null);assert.match(document.querySelector('.booking-facts').textContent,/CompanyFarms <img src=x> & Co/);api.closeModal();
 await api.action(document.querySelector('[data-action="schedule-layout"][data-layout="grid"]'));assert.match(document.querySelector('.precision-grid .booking-company').textContent,/Farms <img src=x> & Co/);await settle();assert.equal(db.calls.length,writes);
 const reopened=await app(t,{remote:copy(db.row),login:false});await reopened.api.loadCloud(sessionUser);await settle();assert.equal(reopened.api.state().schedule[0].companyId,company.id);reopened.api.openRangeEditor('2026-10-20','09:15');assert.equal(reopened.document.getElementById('bookingCompany').value,company.id);
});

test('Schedule companies: project changes filter companies without replacing typed fields, and project Calendar edits keep the selection',async t=>{
 const {api,document,window,db}=await app(t);addCompany(api,document,'Company A');await settle();const companyA=api.state().projectCompanies[0],projectA=api.state().projects[0];
 api.mutate(d=>{d.projects.push({...copy(projectA),id:'company-project-b',name:'Rollout B',code:'B'});d.activeProjectId='company-project-b';});addCompany(api,document,'Company B');await settle();const companyB=api.state().projectCompanies.at(-1);api.mutate(d=>d.activeProjectId=projectA.id);await settle();
 api.openRangeEditor('2026-10-20','09:15','',true);let f=document.getElementById('scheduleForm');f.elements.namedItem('kind').value='project';f.elements.namedItem('kind').dispatchEvent(new window.Event('change',{bubbles:true}));f=document.getElementById('scheduleForm');
 assert.ok(f.querySelector('option[value="'+companyA.id+'"]'));assert.equal(f.querySelector('option[value="'+companyB.id+'"]'),null);fill(f,{companyId:companyA.id,title:'UAT workshop',text:'Keep my typed notes',location:api.state().lists.workLocations[0],endTime:'10:45'});
 const original=f;f.elements.namedItem('linkId').value='company-project-b';f.elements.namedItem('linkId').dispatchEvent(new window.Event('change',{bubbles:true}));assert.equal(document.getElementById('scheduleForm'),original);assert.equal(f.elements.namedItem('text').value,'Keep my typed notes');assert.equal(f.elements.namedItem('endTime').value,'10:45');assert.equal(f.elements.namedItem('companyId').value,'');assert.equal(f.querySelector('option[value="'+companyA.id+'"]'),null);assert.ok(f.querySelector('option[value="'+companyB.id+'"]'));
 const bad=document.createElement('option');bad.value=companyA.id;bad.textContent=companyA.name;f.elements.namedItem('companyId').append(bad);f.elements.namedItem('companyId').value=companyA.id;const writes=db.calls.length;assert.throws(()=>api.saveRange(f),/company.*selected project/);assert.equal(db.calls.length,writes);assert.equal(api.state().schedule.length,0);bad.remove();f.elements.namedItem('companyId').value=companyB.id;api.saveRange(f);await settle();
 const plan=api.state().projectPlans[0];assert.equal(plan.companyId,companyB.id);assert.ok(api.state().schedule.every(s=>s.companyId===plan.companyId&&s.companyName===plan.companyName));
 api.editPlan(plan.id);f=document.getElementById('planForm');assert.equal(f.elements.namedItem('companyId').value,companyB.id);fill(f,{date:'2026-10-23',endDate:'2026-10-23',text:'Edited through project Calendar'});api.savePlan(f);await settle();assert.ok(api.state().schedule.every(s=>s.date==='2026-10-23'&&s.companyId===companyB.id));
 api.mutate(d=>d.activeProjectId='company-project-b');api.showTab('specs');const button=document.querySelector('[data-action="project-view"][data-view="calendar"]');assert.ok(button);await api.action(button);assert.match(document.querySelector('.calendar-event .booking-company').textContent,/Company B/);assert.match(document.querySelector('.plan-row .booking-company').textContent,/Company B/);api.validate(api.state());
});

test('Schedule companies: renaming updates displayed labels and deleted companies keep historical bookings editable',async t=>{
 const {api,document,window}=await app(t);addCompany(api,document,'Original company');await settle();const company=api.state().projectCompanies[0];api.openRangeEditor('2026-10-20','09:00','',true);let f=document.getElementById('scheduleForm');fill(f,{companyId:company.id,text:'Saved company work'});api.saveRange(f);await settle();
 api.editCompany(company.id);f=document.getElementById('companyForm');f.elements.namedItem('name').value='Renamed company';api.saveCompany(f);await settle();api.setMonth('2026-10');api.showTab('schedule');assert.match(document.querySelector('.day-bookings .booking-company').textContent,/Renamed company/);
 api.openRangeEditor('2026-10-20','09:00');f=document.getElementById('scheduleForm');assert.equal(f.elements.namedItem('companyId').value,company.id);api.saveRange(f);await settle();api.mutate(d=>d.projectCompanies=d.projectCompanies.filter(c=>c.id!==company.id));await settle();api.showTab('schedule');assert.match(document.querySelector('.day-bookings .booking-company').textContent,/Renamed company/);
 api.openRangeEditor('2026-10-20','09:00');f=document.getElementById('scheduleForm');assert.equal(f.elements.namedItem('companyId').value,company.id);assert.match(f.elements.namedItem('companyId').selectedOptions[0].textContent,/saved company/);f.elements.namedItem('text').value='Historical booking notes updated';api.saveRange(f);await settle();assert.equal(api.state().schedule[0].companyName,'Renamed company');
 const legacy=copy(api.state());for(const s of legacy.schedule){delete s.companyId;delete s.companyName;delete s.companies;}assert.equal(api.parseBackup(api.payload(legacy)).schedule[0].text,'Historical booking notes updated');const invalid=copy(api.state());invalid.schedule[0].companyName={bad:true};assert.throws(()=>api.parseBackup(api.payload(invalid)),/company/);
 api.openRangeEditor('2026-10-20','09:00');f=document.getElementById('scheduleForm');f.elements.namedItem('companyId').value='';api.saveRange(f);await settle();assert.equal(api.state().schedule[0].companyId,'');assert.equal(api.state().schedule[0].companyName,'');api.showTab('schedule');assert.equal(document.querySelector('.booking-company'),null);api.validate(api.state());
});

test('Schedule companies: changing booking types preserves company choices for tasks and leave',async t=>{
 const {api,document,window,db}=await app(t);addCompany(api,document,'Shared company');const company=api.state().projectCompanies[0],task=addMainTask(api,document,'Company follow-up');await settle();
 api.openRangeEditor('2026-10-20','13:15','',true);let f=document.getElementById('scheduleForm');fill(f,{companyId:company.id,text:'Notes before switching'});f.elements.namedItem('kind').value='task';f.elements.namedItem('kind').dispatchEvent(new window.Event('change',{bubbles:true}));f=document.getElementById('scheduleForm');assert.equal(f.elements.namedItem('companyId').value,company.id);assert.equal(f.elements.namedItem('text').value,'Notes before switching');f.elements.namedItem('linkId').value=task;api.saveRange(f);await settle();assert.equal(api.state().schedule[0].companyId,company.id);
 api.openRangeEditor('2026-10-21','09:00','',true);f=document.getElementById('scheduleForm');f.elements.namedItem('companyId').value=company.id;f.elements.namedItem('kind').value='annual-leave';f.elements.namedItem('kind').dispatchEvent(new window.Event('change',{bubbles:true}));f=document.getElementById('scheduleForm');assert.equal(f.elements.namedItem('companyId').value,company.id);api.saveRange(f);await settle();assert.ok(api.state().schedule.filter(s=>s.kind==='annual-leave').every(s=>s.companyId===company.id));assert.equal(db.row.document.data.schedule.at(-1).companyId,company.id);api.validate(api.state());
});

test('rehearsal UI: opening the replacement starts a local looping preview with sound enabled by default',async t=>{
 const {api,document,db}=await app(t);api.showTab('processhub');const r=api.hub.rehearsal;
 assert.ok(document.getElementById('rehearsalRoot'));assert.equal(document.getElementById('hubSimulator'),null);assert.equal(api.state().workhub.rehearsal.preferences.sound,true);assert.equal(r.snapshot().paused,false);assert.equal(db.calls.length,0);
 assert.ok(document.querySelectorAll('.rehearsal-node').length>=8);assert.equal(r.plan().entries.length,6);
 for(let n=1;n<=420;n++)r.tick(n*150);
 assert.ok(r.snapshot().loops>=1);assert.equal(api.state().workhub.rehearsal.processes.length,0);assert.equal(db.calls.length,0);
});

test('rehearsal UI: save example, edit a step and retain snapshots through cloud saving and backup',async t=>{
 const {api,document,window,db}=await app(t);api.showTab('processhub');document.querySelector('[data-rehearsal="keep"]').click();await settle();
 const r=api.hub.rehearsal,p=api.state().workhub.rehearsal.processes[0];assert.ok(p);assert.notEqual(p.id,'__demo__');r.stepEditor('po');let f=document.getElementById('rehearsalStepForm');
 assert.equal(r.snapshot().paused,false);assert.equal(r.snapshot().editing,true);f.elements.namedItem('instruction').value='Review the order with my checklist';f.elements.namedItem('changes').value='Ordered quantity = 120\nOrder value = 1200';r.saveForm(f);await settle();
 assert.equal(api.state().workhub.rehearsal.processes[0].steps[0].instruction,'Review the order with my checklist');assert.equal(r.snapshot().editing,false);assert.equal(r.snapshot().paused,false);
 const restored=api.parseBackup(JSON.stringify(db.row.document));assert.equal(restored.workhub.rehearsal.processes[0].steps[0].changes[0].value,120);
 r.stepEditor('po');f=document.getElementById('rehearsalStepForm');f.elements.namedItem('instruction').value='Unsaved draft';const speed=document.getElementById('rehearsalSpeed');speed.value='2';speed.dispatchEvent(new window.Event('change',{bubbles:true}));assert.equal(document.getElementById('rehearsalStepForm').elements.namedItem('instruction').value,'Unsaved draft');
});

test('rehearsal UI: scenario changes, rewind, failure routes and off-route inspection remain deterministic',async t=>{
 const {api,document,window}=await app(t);api.showTab('processhub');const r=api.hub.rehearsal;
 const select=document.getElementById('rehearsalScenario');select.value='partial';select.dispatchEvent(new window.Event('change',{bubbles:true}));assert.equal(r.plan().values['Received quantity'],60);assert.ok(r.plan().entries.some(e=>e.id==='followup'));
 document.querySelector('[data-rehearsal="inspect"][data-id="rework"]').click();await settle();assert.match(document.getElementById('rehearsalInspector').textContent,/Revise rejected order/);
 document.querySelector('[data-rehearsal="failure"][data-id="rework"]').click();await settle();assert.ok(r.plan().entries.length>0);assert.match(document.getElementById('toast').textContent,/outside the current route/);
 document.querySelector('[data-rehearsal="back"]').click();await settle();assert.equal(r.snapshot().paused,true);
});

test('rehearsal UI: account switches reject stale step editors and motion off stops automatic advance',async t=>{
 const {api,document}=await app(t);api.showTab('processhub');document.querySelector('[data-rehearsal="keep"]').click();await settle();const r=api.hub.rehearsal;r.stepEditor('po');const stale=document.getElementById('rehearsalStepForm');stale.elements.namedItem('title').value='Private old draft';
 api.cloud.user={id:'22222222-2222-4222-8222-222222222222'};api.showTab('home');assert.throws(()=>r.saveForm(stale),/Sign in/);
 await api.access.load(api.cloud.user);
 api.mutate(d=>{d.workhub.preferences.motion='off';});api.showTab('processhub');const before=r.snapshot().index;for(let n=1;n<=80;n++)r.tick(n*150);assert.equal(r.snapshot().index,before);
});

test('T-code UI: version filters, custom maintenance, favourites and archival use private autosave',async t=>{
 const {api,document,window,db}=await app(t);api.hub.setTool('tcodes');api.showTab('studio');assert.equal(document.querySelectorAll('.tcode-card').length,79);
 const system=document.getElementById('tcodesSystem');system.value='S4';system.dispatchEvent(new window.Event('change',{bubbles:true}));assert.ok(![...document.querySelectorAll('.tcode-code')].some(el=>el.textContent==='XK01'));assert.ok([...document.querySelectorAll('.tcode-code')].some(el=>el.textContent==='BP'));
 api.hub.tcodes.editor();let f=document.getElementById('tcodeForm');for(const [k,v]of Object.entries({code:'ZMM_REPORT',title:'My MM report',category:'Reporting',area:'Purchasing',notes:'Use my saved variant'}))f.elements.namedItem(k).value=v;api.hub.tcodes.save(f);await settle();
 const record=api.state().workhub.tcodes.records.find(r=>r.code==='ZMM_REPORT');assert.ok(record);assert.equal(db.row.document.data.workhub.tcodes.records.at(-1).id,record.id);document.querySelector('[data-tcodes="favorite"][data-id="'+record.id+'"]').click();await settle();assert.equal(api.state().workhub.tcodes.records.find(r=>r.id===record.id).favorite,true);
 document.querySelector('[data-tcodes="archive"][data-id="'+record.id+'"]').click();await settle();assert.equal(api.state().workhub.tcodes.records.find(r=>r.id===record.id).archived,true);
});

test('T-code UI: stale account forms and invalid duplicate codes cannot overwrite library entries',async t=>{
 const {api,document}=await app(t);api.hub.setTool('tcodes');api.showTab('studio');const ui=api.hub.tcodes;ui.editor();const f=document.getElementById('tcodeForm');f.elements.namedItem('code').value='ME21N';f.elements.namedItem('title').value='Duplicate';assert.throws(()=>ui.save(f),/unique/);assert.equal(api.state().workhub.tcodes.records.length,79);
 api.cloud.user={id:'22222222-2222-4222-8222-222222222222'};api.showTab('home');assert.equal(document.getElementById('modal').open,false);assert.throws(()=>ui.save(f),/Sign in/);
});

test('rehearsal UI: audio waits for a gesture, respects mute and keyboard positioning preserves focus',async t=>{
 const {api,document,window}=await app(t);let starts=0,suspends=0;
 class AudioMock{constructor(){this.state='suspended';this.currentTime=0;this.destination={};}async resume(){this.state='running';}async suspend(){suspends++;this.state='suspended';}async close(){this.state='closed';}createOscillator(){return{frequency:{setValueAtTime(){}},connect(){},disconnect(){},start(){starts++;},stop(){}};}createGain(){return{gain:{setValueAtTime(){},linearRampToValueAtTime(){},exponentialRampToValueAtTime(){}},connect(){},disconnect(){}};}}
 window.AudioContext=AudioMock;api.showTab('processhub');assert.equal(starts,0);
 document.querySelector('[data-rehearsal="play"]').click();await settle();document.querySelector('[data-rehearsal="play"]').click();await settle();assert.ok(starts>0);
 document.querySelector('[data-rehearsal="sound"]').click();await settle();assert.equal(api.state().workhub.rehearsal.preferences.sound,false);assert.ok(suspends>0);
 document.querySelector('[data-rehearsal="keep"]').click();await settle();const old=api.state().workhub.rehearsal.processes[0].steps[0].x,handle=document.querySelector('[data-rehearsal-drag="po"]');handle.focus();handle.dispatchEvent(new window.KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true}));await settle();assert.equal(api.state().workhub.rehearsal.processes[0].steps[0].x,old+10);assert.equal(document.activeElement.dataset.rehearsalDrag,'po');
});

test('rehearsal UI: rewind visibly retraces the previous connector before restoring its step',async t=>{
 const {api,document}=await app(t);api.showTab('processhub');const r=api.hub.rehearsal;
 document.querySelector('[data-rehearsal="next"]').click();await settle();assert.equal(r.snapshot().index,1);
 document.querySelector('[data-rehearsal="back"]').click();await settle();assert.equal(r.snapshot().rewinding,true);const token=document.getElementById('rehearsalToken'),start=token.style.left;assert.equal(token.hidden,false);
 r.tick(150);r.tick(300);r.tick(450);assert.notEqual(token.style.left,start);
 for(let n=4;n<=12;n++)r.tick(n*150);assert.equal(r.snapshot().rewinding,false);assert.equal(r.snapshot().index,0);assert.equal(r.snapshot().paused,true);assert.equal(document.getElementById('rehearsalRoot').dataset.direction,'forward');
});

// Project item links share the same stable identifiers as Track time.
async function projectItemBooking(ctx,link,date='2026-10-20'){
 const {api,document,window}=ctx;api.openRangeEditor(date,'09:15','',true);let f=document.getElementById('scheduleForm');f.elements.namedItem('kind').value='project';f.elements.namedItem('kind').dispatchEvent(new window.Event('change',{bubbles:true}));f=document.getElementById('scheduleForm');f.elements.namedItem('linkId').value=link.projectId;f.elements.namedItem('linkId').dispatchEvent(new window.Event('change',{bubbles:true}));fill(f,{title:'Configuration review',itemId:link.itemId,location:api.state().lists.workLocations[0],endTime:'10:45',text:'Check the saved design'});f.elements.namedItem('itemId').dispatchEvent(new window.Event('change',{bubbles:true}));f.elements.namedItem('subItemId').value=link.subItemId;return f;
}
test('Schedule project items: main and sub-item selections persist across cloud, backup, Calendar, details and project Calendar edits',async t=>{
 const ctx=await app(t),{api,document,window,db}=ctx,link=await addProjectDeliverable(ctx);let f=await projectItemBooking(ctx,link);f.elements.namedItem('endDate').value='2026-10-22';api.saveRange(f);await settle();const plan=api.state().projectPlans[0];assert.equal(plan.itemId,link.itemId);assert.equal(plan.subItemId,link.subItemId);assert.ok(api.state().schedule.every(s=>s.itemId===link.itemId&&s.subItemId===link.subItemId&&s.itemTitle==='Prepare purchasing design'));assert.equal(db.row.document.data.schedule[0].subItemTitle,'Review release strategy');assert.equal(api.parseBackup(api.payload(api.state())).projectPlans[0].subItemId,link.subItemId);
 api.openRangeEditor('2026-10-20','09:15');f=document.getElementById('scheduleForm');assert.equal(f.elements.namedItem('itemId').value,link.itemId);assert.equal(f.elements.namedItem('subItemId').value,link.subItemId);assert.equal(f.elements.namedItem('endTime').value,'10:45');api.closeModal();const writes=db.calls.length;api.setMonth('2026-10');api.showTab('schedule');assert.match(document.querySelector('.day-bookings .booking-item').textContent,/Prepare purchasing design.*Review release strategy/);await api.action(document.querySelector('[data-action="schedule-day"][data-date="2026-10-20"]'));assert.match(document.querySelector('.agenda-bookings .booking-item').textContent,/Review release strategy/);api.viewBooking('2026-10-20','09:15');assert.match(document.querySelector('.booking-facts').textContent,/Project itemPrepare purchasing design.*Sub-itemReview release strategy/);api.closeModal();await api.action(document.querySelector('[data-action="schedule-layout"][data-layout="grid"]'));assert.match(document.querySelector('.precision-grid .booking-item').textContent,/Prepare purchasing design/);assert.equal(db.calls.length,writes);
 const modern=window.WorkHubReports.build(api.state(),{asOf:'2026-10-22'}).sheets.find(s=>s.name==='Schedule');assert.ok(modern.rows.every(row=>row.values.length===modern.columns.length));assert.ok(modern.rows.some(row=>row.values[8]==='Prepare purchasing design'&&row.values[9]==='Review release strategy'));const legacy=api.reportModel(api.state(),'2026-10-22').find(s=>s.name==='Schedule');assert.ok(JSON.stringify(legacy).includes('Review release strategy'));
 api.editPlan(plan.id);f=document.getElementById('planForm');assert.equal(f.elements.namedItem('itemId').value,link.itemId);assert.equal(f.elements.namedItem('subItemId').value,link.subItemId);fill(f,{date:'2026-10-23',endDate:'2026-10-23'});api.savePlan(f);await settle();assert.ok(api.state().schedule.every(s=>s.date==='2026-10-23'&&s.subItemId===link.subItemId));api.mutate(d=>d.activeProjectId=link.projectId);api.showTab('specs');await api.action(document.querySelector('[data-action="project-view"][data-view="calendar"]'));assert.match(document.querySelector('.calendar-event .booking-item').textContent,/Review release strategy/);assert.match(document.querySelector('.plan-row .booking-item').textContent,/Prepare purchasing design/);
 const reopened=await app(t,{remote:copy(db.row),login:false});await reopened.api.loadCloud(sessionUser);reopened.api.openRangeEditor('2026-10-23','09:15');assert.equal(reopened.document.getElementById('bookingItem').value,link.itemId);assert.equal(reopened.document.getElementById('bookingSubItem').value,link.subItemId);api.validate(api.state());
});
test('Schedule project items: scope changes reset linked choices without losing notes and reject mismatched project or sub-item links',async t=>{
 const ctx=await app(t),{api,document,window,db}=ctx,a=await addProjectDeliverable(ctx),second=await addProjectDeliverable(ctx,'MM-43');api.mutate(d=>{d.projects.push({...copy(d.projects[0]),id:'item-project-b',name:'Rollout B',code:'B'});d.activeProjectId='item-project-b';});await settle();const b=await addProjectDeliverable(ctx,'MM-44');let f=await projectItemBooking(ctx,a);const same=f;f.elements.namedItem('itemId').value=second.itemId;f.elements.namedItem('itemId').dispatchEvent(new window.Event('change',{bubbles:true}));assert.equal(f.elements.namedItem('subItemId').value,'');assert.ok(f.querySelector('#bookingSubItem option[value="'+second.subItemId+'"]'));assert.equal(f.querySelector('#bookingSubItem option[value="'+a.subItemId+'"]'),null);f.elements.namedItem('linkId').value=b.projectId;f.elements.namedItem('linkId').dispatchEvent(new window.Event('change',{bubbles:true}));assert.equal(document.getElementById('scheduleForm'),same);assert.equal(f.elements.namedItem('text').value,'Check the saved design');assert.equal(f.elements.namedItem('endTime').value,'10:45');assert.equal(f.elements.namedItem('itemId').value,'');assert.equal(f.elements.namedItem('subItemId').disabled,true);assert.equal(f.querySelector('#bookingItem option[value="'+a.itemId+'"]'),null);
 const bad=document.createElement('option');bad.value=a.itemId;f.elements.namedItem('itemId').append(bad);f.elements.namedItem('itemId').value=a.itemId;const writes=db.calls.length;assert.throws(()=>api.saveRange(f),/project item.*selected project/);assert.equal(db.calls.length,writes);bad.remove();f.elements.namedItem('itemId').value=b.itemId;f.elements.namedItem('itemId').dispatchEvent(new window.Event('change',{bubbles:true}));const wrong=document.createElement('option');wrong.value=a.subItemId;f.elements.namedItem('subItemId').append(wrong);f.elements.namedItem('subItemId').value=a.subItemId;assert.throws(()=>api.saveRange(f),/sub-item.*selected project item/);wrong.remove();f.elements.namedItem('subItemId').value='';api.saveRange(f);await settle();assert.equal(api.state().schedule[0].itemId,b.itemId);assert.equal(api.state().schedule[0].subItemId,'');
 api.openRangeEditor('2026-10-20','09:15');f=document.getElementById('scheduleForm');f.elements.namedItem('kind').value='annual-leave';f.elements.namedItem('kind').dispatchEvent(new window.Event('change',{bubbles:true}));f=document.getElementById('scheduleForm');assert.equal(f.elements.namedItem('itemId'),null);api.saveRange(f);await settle();assert.ok(api.state().schedule.every(s=>s.kind==='annual-leave'&&!s.itemId&&!s.subItemId));assert.equal(api.state().projectPlans.length,0);
});
test('Schedule project items: renames display current labels and deleted items retain editable historical snapshots',async t=>{
 const ctx=await app(t),{api,document}=ctx,link=await addProjectDeliverable(ctx);let f=await projectItemBooking(ctx,link);api.saveRange(f);await settle();api.mutate(d=>{d.specs[0].description='Updated design <img src=x>';d.specs[0].subItems[0].title='Updated approver check';});await settle();api.openRangeEditor('2026-10-20','09:15');f=document.getElementById('scheduleForm');assert.match(f.elements.namedItem('itemId').selectedOptions[0].textContent,/Updated design <img src=x>/);assert.equal(f.querySelector('.schedule-item-field img'),null);api.saveRange(f);await settle();api.mutate(d=>d.specs=[]);await settle();api.setMonth('2026-10');api.showTab('schedule');assert.match(document.querySelector('.booking-item').textContent,/Updated design <img src=x>.*Updated approver check/);assert.equal(document.querySelector('.booking-item img'),null);api.openRangeEditor('2026-10-20','09:15');f=document.getElementById('scheduleForm');assert.match(f.elements.namedItem('itemId').selectedOptions[0].textContent,/saved item/);assert.match(f.elements.namedItem('subItemId').selectedOptions[0].textContent,/saved sub-item/);f.elements.namedItem('text').value='Historical booking updated';api.saveRange(f);await settle();assert.equal(api.state().schedule[0].itemTitle,'Updated design <img src=x>');
 const legacy=copy(api.state());for(const row of [...legacy.schedule,...legacy.projectPlans])for(const key of ['itemId','subItemId','itemTitle','subItemTitle'])delete row[key];assert.equal(api.parseBackup(api.payload(legacy)).schedule[0].text,'Historical booking updated');const invalid=copy(api.state());invalid.schedule[0].itemTitle={bad:true};assert.throws(()=>api.parseBackup(api.payload(invalid)),/schedule project item/);const mismatch=copy(api.state());mismatch.schedule[0].subItemId='wrong-sub';assert.throws(()=>api.parseBackup(api.payload(mismatch)),/do not match/);
 api.openRangeEditor('2026-10-20','09:15');f=document.getElementById('scheduleForm');f.elements.namedItem('itemId').value='';f.elements.namedItem('itemId').dispatchEvent(new ctx.window.Event('change',{bubbles:true}));api.saveRange(f);await settle();assert.equal(api.state().schedule[0].subItemId,'');assert.equal(api.state().projectPlans[0].itemId,'');api.validate(api.state());
});
async function companyScheduleFixture(ctx){
 const {api,document}=ctx;
 addCompany(api,document,'Company A');addCompany(api,document,'Company B');addCompany(api,document,'Company without items');
 const [companyA,companyB,emptyCompany]=api.state().projectCompanies;
 const a=await addProjectDeliverable(ctx,'MM-A'),b=await addProjectDeliverable(ctx,'MM-B'),unassigned=await addProjectDeliverable(ctx,'MM-GENERAL');
 api.mutate(d=>{d.specs.find(item=>item.id===a.itemId).companyId=companyA.id;d.specs.find(item=>item.id===b.itemId).companyId=companyB.id;});
 await settle();return{a,b,unassigned,companyA,companyB,emptyCompany};
}
async function openCopyDay(ctx, date, grid = false) {
  const { api, document } = ctx;
  api.setMonth(date.slice(0, 7));
  api.showTab('schedule');
  const calendar = document.querySelector('[data-action="schedule-layout"][data-layout="calendar"]');
  if (calendar) await api.action(calendar);
  await api.action(document.querySelector(`[data-action="schedule-day"][data-date="${date}"]`));
  if (grid) await api.action(document.querySelector('[data-action="schedule-layout"][data-layout="grid"]'));
  await api.action(document.querySelector('[data-action="schedule-copy-day"]'));
  const form = document.getElementById('scheduleCopyForm');
  assert.equal(form.elements.sourceDate.value, date);
  return form;
}

test('Schedule copy day: a multi-day project becomes a separate one-day plan at its precise times', async t => {
  const ctx = await app(t);
  const { api, document, window, db } = ctx;
  const { a, companyA } = await companyScheduleFixture(ctx);
  const original = await projectItemBooking(ctx, a, '2026-10-29');
  changeBookingField(window, original, 'companyId', companyA.id);
  fill(original, { endDate: '2026-10-31', title: 'Design & review' });
  api.saveRange(original);
  api.mutate(d => {
    Object.assign(d.projectPlans[0], { source: 'Stopwatch', status: 'Completed', actualTask: 'Original outcome', actualSame: true, actualReviewedAt: '2026-10-31', sessionId: 'prior-session' });
    for (const row of d.schedule) row.sessionId = 'prior-session';
  });
  addBooking(api, document, '23:35', '24:00', { date: '2026-10-30', text: 'Handover <night>' });
  await settle();
  const before = copy(api.state().schedule);
  const originalPlan = copy(api.state().projectPlans[0]);
  const form = await openCopyDay(ctx, '2026-10-30', true);
  assert.equal(form.elements.targetDate.value, '2026-10-31');
  changeBookingField(window, form, 'targetDate', '2026-11-02');
  assert.equal(form.querySelectorAll('[name="booking"]').length, 2);
  assert.equal(form.querySelector('[type="submit"]').textContent, 'Copy 2 bookings');
  assert.match(form.textContent, /Handover <night>/);
  assert.equal(form.querySelector('night'), null);
  submitLocal(window, form);
  await settle();
  assert.equal(document.getElementById('modal').open, false, document.getElementById('toast').textContent);
  const after = api.state();
  const copied = after.schedule.filter(s => s.date === '2026-11-02');
  assert.deepEqual(copy(after.schedule.filter(s => s.date !== '2026-11-02')), before);
  assert.deepEqual(copy(after.projectPlans[0]), originalPlan);
  assert.equal(after.projectPlans.length, 2);
  const plan = after.projectPlans[1];
  assert.notEqual(plan.id, originalPlan.id);
  assert.deepEqual([plan.date, plan.endDate, plan.time, plan.endTime, plan.status, plan.source, plan.actualSame, plan.actualTask, plan.actualReviewedAt], ['2026-11-02', '2026-11-02', '09:15', '10:45', 'Planned', 'Schedule', null, '', '']);
  assert.equal(plan.sessionId, undefined);
  assert.deepEqual([plan.title, plan.companyId, plan.itemId, plan.subItemId], ['Design & review', companyA.id, a.itemId, a.subItemId]);
  assert.deepEqual(copy(copied.map(s => [s.time, s.endTime])), [['09:15','10:00'], ['10:00','10:45'], ['23:35','24:00']]);
  assert.ok(copied.filter(s => s.kind === 'project').every(s => s.planId === plan.id && s.bookingId === plan.id && !s.sessionId));
  assert.notEqual(copied[2].bookingId, copied[0].bookingId);
  assert.ok(document.querySelector('.precision-grid [data-date="2026-11-02"]'));
  assert.deepEqual(copy(db.row.document.data.schedule), copy(after.schedule));
  const restored = api.parseBackup(api.payload(after));
  assert.deepEqual(copy(restored.projectPlans), copy(after.projectPlans));
  api.editPlan(plan.id);
  const edit = document.getElementById('planForm');
  fill(edit, { title: 'Separate review' });
  api.savePlan(edit);
  await settle();
  assert.equal(api.state().projectPlans.find(p => p.id === originalPlan.id).title, 'Design & review');
});

test('Schedule copy day: backdated bookings save with stale Go-Live sub-item status metadata', async t => {
  const ctx = await app(t);
  const { api, document, db } = ctx;
  const issueId = await addGoLiveForLinkedWork(ctx, 'Legacy Go-Live issue', 'Confirm the label');
  const linked = await linkGoLiveItem(ctx, issueId);
  addBooking(api, document, '09:00', '10:00', {date:'2026-11-25', text:'Earlier booking'});
  await settle();

  const persisted = copy(db.row);
  const item = persisted.document.data.specs.find(row => row.id === linked.projectItemId);
  const issue = persisted.document.data.projects.find(p => p.id === item.projectId)
    .goLiveIssues.find(row => row.id === issueId);
  Object.assign(issue.subItems[0], {statusDate:'', statusHistory:[]});
  const reloaded = await app(t, {remote:persisted,login:false});
  await reloaded.api.loadCloud(sessionUser);
  await settle();

  executionClock(reloaded.window, '2026-11-30T12:00:00+08:00');
  const form = await openCopyDay(reloaded, '2026-11-25');
  assert.equal(form.elements.targetDate.value, '2026-11-26');
  submitLocal(reloaded.window, form);
  await settle();
  assert.equal(reloaded.document.getElementById('modal').open, false,
    reloaded.document.getElementById('toast').textContent);
  assert.ok(reloaded.api.state().schedule.some(slot =>
    slot.date === '2026-11-26' && slot.text === 'Earlier booking'));
  assert.deepEqual(copy(reloaded.api.state().specs.find(row => row.id === item.id).subItems[0].statusHistory),
    item.subItems[0].statusHistory);
  assert.equal(reloaded.api.state().specs.find(row => row.id === item.id).subItems[0].statusDate,
    item.subItems[0].statusDate);
  addBooking(reloaded.api, reloaded.document, '10:00', '11:00', {date:'2026-11-26', text:'Backdated addition'});
  await settle();
  assert.ok(reloaded.api.state().schedule.some(slot =>
    slot.date === '2026-11-26' && slot.text === 'Backdated addition'));
});

test('Schedule copy day: selection, adjacent times, empty dates and late conflicts are handled before writing', async t => {
  const ctx = await app(t);
  const { api, document, window, db } = ctx;
  const source = '2026-10-21';
  const target = '2026-10-22';
  for (const [start, end, text] of [['08:00','08:45','Prep'], ['09:10','10:50','Workshop'], ['11:00','11:30','Review'], ['12:00','13:00','Lunch']])
    addBooking(api, document, start, end, { date: source, text });
  addBooking(api, document, '10:30', '11:00', { date: target, text: 'Existing meeting' });
  await settle();
  const form = await openCopyDay(ctx, source);
  const box = time => form.querySelector(`[name="booking"][value="${time}"]`);
  const save = form.querySelector('[type="submit"]');
  changeBookingField(window, form, 'sourceDate', '2026-10-20');
  assert.match(form.textContent, /no bookings/i);
  assert.equal(save.disabled, true);
  changeBookingField(window, form, 'sourceDate', target);
  assert.match(form.textContent, /different destination/i);
  changeBookingField(window, form, 'sourceDate', source);
  assert.equal(box('09:10').disabled, true);
  assert.match(box('09:10').parentElement.textContent, /Overlaps Existing meeting/);
  assert.equal(box('11:00').checked, true);
  box('12:00').click();
  assert.equal(save.textContent, 'Copy 2 bookings');
  changeBookingField(window, form, 'targetDate', '2026-10-23');
  assert.equal(box('09:10').checked, true);
  assert.equal(box('12:00').checked, false);
  changeBookingField(window, form, 'targetDate', target);
  assert.equal(box('12:00').checked, false);
  api.mutate(d => {
    const existing = d.schedule.find(s => s.date === target);
    d.schedule.push({ ...existing, time: '08:30', endTime: '08:45', bookingId: 'late-conflict' });
  });
  await settle();
  const writes = db.calls.length;
  submitLocal(window, form);
  assert.match(document.getElementById('toast').textContent, /schedule changed/);
  assert.equal(db.calls.length, writes);
  assert.equal(box('08:00').disabled, true);
  assert.equal(box('12:00').checked, false);
  assert.equal(save.textContent, 'Copy 1 booking');
  submitLocal(window, form);
  await settle();
  assert.deepEqual(copy(api.state().schedule.filter(s => s.date === target).map(s => s.time).sort()), ['08:30','10:30','11:00']);
  assert.ok(document.querySelector(`.workhub-day.selected [data-date="${target}"]`));
  api.validate(api.state());
});

test('Schedule copy day: hourly medical leave uses the destination balance and starts a fresh request', async t => {
  const ctx = await app(t);
  const { api, document, window, db } = ctx;
  const source = '2026-10-20';
  const target = '2026-10-21';
  await maintainLeave(ctx, '2026', 12, 0, 0.5, 0);
  const leave = await leaveEditor(ctx, 'medical-leave', { date: source });
  fill(leave, { time:'15:00', endTime:'18:00', leavePortion:'custom', leaveChargeMode:'hours', leaveHoursPerDay:'8', leaveTitle:'Afternoon MC', leaveContact:'Sam', text:'Handover on file', leaveStatus:'Approved', leaveReference:'HR-42', mcSubmitted:'yes', mcSubmittedDate:source });
  leave.elements.leavePortion.dispatchEvent(new window.Event('change', { bubbles: true }));
  api.saveRange(leave);
  addBooking(api, document, '09:00', '10:00', { date: source, text:'Morning work' });
  await settle();
  let form = await openCopyDay(ctx, source);
  assert.match(form.textContent, /Copied leave starts as Planned/);
  const writes = db.calls.length;
  submitLocal(window, form);
  assert.equal(document.getElementById('modal').open, true);
  assert.match(document.getElementById('toast').textContent, /only .* day/i);
  assert.equal(db.calls.length, writes);
  assert.equal(api.state().schedule.some(s => s.date === target), false);
  form.querySelector('[name="booking"][value="15:00"]').click();
  submitLocal(window, form);
  await settle();
  assert.equal(api.state().schedule.filter(s => s.date === target).length, 1);
  await maintainLeave(ctx, '2026', 12, 0, 1, 0);
  form = await openCopyDay(ctx, source);
  assert.equal(form.querySelector('[name="booking"][value="09:00"]').disabled, true);
  submitLocal(window, form);
  await settle();
  const rows = api.state().schedule.filter(s => s.date === target && s.kind === 'medical-leave');
  assert.equal(rows.length, 3, document.getElementById('toast').textContent);
  assert.ok(rows.every(s => s.title === 'Afternoon MC' && s.text === 'Handover on file'));
  const request = rows[0].leave;
  assert.deepEqual([request.status, request.portion, request.chargeMode, request.hoursPerDay, request.contact, request.reference, request.mcSubmitted, request.mcSubmittedDate], ['Planned','custom','hours',8,'Sam','',false,'']);
  assert.equal(api.state().schedule.find(s => s.date === source && s.kind === 'medical-leave').leave.mcSubmitted, true);
  assert.equal(window.WorkHubLeaveBalancesEngine.balance(api.state(), '2026', 'medical-leave').remaining, 0.25);
});

test('Schedule copy day: mileage is replanned, logged work and receipts stay with their day, and closed tasks are excluded', async t => {
  const ctx = await app(t);
  const { api, document, window } = ctx;
  executionClock(window, '2026-10-30T17:00:00+08:00');
  const date = '2026-10-27';
  const target = '2026-10-28';
  const site = await claimLocation(ctx);
  await claimBooking(ctx, site, { date });
  await claimExpense(ctx, { date });
  api.hub.workSchedule.recordEarlier({ kind:'custom', title:'Recorded only', start:date+'T13:00', end:date+'T13:30' });
  const task = addMainTask(api, document, 'Closed task');
  api.openRangeEditor(date, '14:00', '', true);
  changeBookingField(window, document.getElementById('scheduleForm'), 'kind', 'task');
  const taskForm = document.getElementById('scheduleForm');
  fill(taskForm, { linkId:task, endTime:'15:00' });
  api.saveRange(taskForm);
  api.mutate(d => { d.tasks.find(x => x.id === task).done = true; });
  await settle();
  const receipts = copy(api.state().workhub.claims.expenses);
  const logged = copy(api.state().workhub.sessions);
  const form = await openCopyDay(ctx, date);
  assert.equal(form.querySelectorAll('[name="booking"]').length, 2);
  assert.match(form.textContent, /Scheduled mileage counts on the new date/);
  assert.equal(form.querySelector('[name="booking"][value="14:00"]').disabled, true);
  submitLocal(window, form);
  await settle();
  const rows = api.state().schedule.filter(s => s.date === target);
  assert.equal(rows.length, 3, document.getElementById('toast').textContent);
  assert.deepEqual(copy(rows[0].travel), copy(api.state().schedule.find(s => s.date === date && s.travel).travel));
  assert.deepEqual(copy(api.state().workhub.claims.expenses), receipts);
  assert.deepEqual(copy(api.state().workhub.sessions), logged);
  api.validate(api.state());
});

test('Schedule copy day: older individual slots can be copied and a stale source or account cannot be saved', async t => {
  const ctx = await app(t);
  const { api, document, window, db } = ctx;
  const source = '2026-10-16';
  const target = '2026-10-17';
  const backup = copy(api.state());
  backup.schedule = ['09:00', '10:00'].map(time => ({
    date:source, time, text:'Legacy booking', kind:'custom', linkId:'', activity:'', location:'', bookingId:'', planId:'',
  }));
  const upgraded = api.parseBackup(JSON.stringify({ app:'mm-ticket-tracker', version:7, data:backup }));
  api.mutate(d => { d.schedule = upgraded.schedule; });
  await settle();
  const form = await openCopyDay(ctx, source);
  assert.equal(form.querySelectorAll('[name="booking"]:checked').length, 2);
  api.mutate(d => { d.schedule[0].text = 'Revised activity'; });
  await settle();
  let writes = db.calls.length;
  submitLocal(window, form);
  assert.match(document.getElementById('toast').textContent, /schedule changed/);
  assert.match(form.textContent, /Revised activity/);
  assert.equal(db.calls.length, writes);
  submitLocal(window, form);
  await settle();
  const copies = api.state().schedule.filter(s => s.date === target);
  assert.deepEqual(copy(copies.map(s => s.endTime)), ['10:00','11:00']);
  assert.equal(new Set(copies.map(s => s.bookingId)).size, 2);
  assert.equal(copies[0].text, 'Revised activity');
  const stale = await openCopyDay(ctx, source);
  changeBookingField(window, stale, 'targetDate', '2026-10-19');
  writes = db.calls.length;
  api.cloud.generation++;
  submitLocal(window, stale);
  assert.match(document.getElementById('toast').textContent, /current account/);
  assert.equal(db.calls.length, writes);
  api.closeModal();
  db.access = { ...api.access.snapshot(), role:'member', version:2, permissions:window.WorkHubAccessCatalog.preset('view') };
  await api.access.load(api.cloud.user);
  api.showTab('schedule');
  assert.equal(document.querySelector('[data-action="schedule-copy-day"]'), null);
});

function changeBookingField(window,form,name,value){
 const field=form.elements.namedItem(name);field.value=value;field.dispatchEvent(new window.Event('change',{bubbles:true}));
}
test('Schedule company items: company changes filter items and clear incompatible sub-items without replacing typed fields',async t=>{
 const ctx=await app(t),{api,document,window,db}=ctx,{a,b,unassigned,companyA,companyB,emptyCompany}=await companyScheduleFixture(ctx);
 const f=await projectItemBooking(ctx,a),writes=db.calls.length;
 const items=()=>[...f.elements.namedItem('itemId').options].map(option=>option.value);
 assert.deepEqual(items(),['',a.itemId,b.itemId,unassigned.itemId]);
 changeBookingField(window,f,'companyId',companyA.id);
 assert.deepEqual(items(),['',a.itemId]);assert.equal(f.elements.namedItem('itemId').value,a.itemId);assert.equal(f.elements.namedItem('subItemId').value,a.subItemId);
 assert.match(document.getElementById('bookingItemHint').textContent,/selected company/);
 changeBookingField(window,f,'companyId',companyB.id);
 assert.equal(document.getElementById('scheduleForm'),f);assert.deepEqual(items(),['',b.itemId]);assert.equal(f.elements.namedItem('itemId').value,'');assert.equal(f.elements.namedItem('subItemId').value,'');assert.equal(f.elements.namedItem('subItemId').disabled,true);assert.equal(f.elements.namedItem('subItemId').options.length,1);
 assert.equal(f.elements.namedItem('text').value,'Check the saved design');assert.equal(f.elements.namedItem('title').value,'Configuration review');assert.equal(f.elements.namedItem('endTime').value,'10:45');
 changeBookingField(window,f,'itemId',b.itemId);f.elements.namedItem('subItemId').value=b.subItemId;
 changeBookingField(window,f,'companyId',emptyCompany.id);assert.deepEqual(items(),['']);assert.equal(f.elements.namedItem('subItemId').disabled,true);
 changeBookingField(window,f,'companyId','');assert.deepEqual(items(),['',a.itemId,b.itemId,unassigned.itemId]);await settle();assert.equal(db.calls.length,writes);
});
test('Schedule company items: save guards, reopening and project Calendar edits respect the selected company',async t=>{
 const ctx=await app(t),{api,document,window,db}=ctx,{a,b,companyA,companyB}=await companyScheduleFixture(ctx);
 let f=await projectItemBooking(ctx,a);changeBookingField(window,f,'companyId',companyB.id);
 const bad=document.createElement('option');bad.value=a.itemId;f.elements.namedItem('itemId').append(bad);f.elements.namedItem('itemId').value=a.itemId;
 const writes=db.calls.length;assert.throws(()=>api.saveRange(f),/project item.*selected company/);assert.equal(db.calls.length,writes);assert.equal(api.state().schedule.length,0);bad.remove();
 changeBookingField(window,f,'companyId',companyA.id);changeBookingField(window,f,'itemId',a.itemId);f.elements.namedItem('subItemId').value=a.subItemId;api.saveRange(f);await settle();
 assert.equal(db.row.document.data.projectPlans[0].companyId,companyA.id);assert.ok(db.row.document.data.schedule.every(row=>row.itemId===a.itemId&&row.subItemId===a.subItemId));
 api.openRangeEditor('2026-10-20','09:15');f=document.getElementById('scheduleForm');assert.equal(f.elements.namedItem('itemId').value,a.itemId);assert.equal(f.elements.namedItem('subItemId').value,a.subItemId);assert.equal(f.querySelector('#bookingItem option[value="'+b.itemId+'"]'),null);
 const planId=api.state().projectPlans[0].id;api.editPlan(planId);f=document.getElementById('planForm');assert.equal(f.elements.namedItem('itemId').value,a.itemId);changeBookingField(window,f,'companyId',companyB.id);assert.equal(f.elements.namedItem('itemId').value,'');assert.equal(f.elements.namedItem('subItemId').disabled,true);
 f.elements.namedItem('itemId').append(bad);f.elements.namedItem('itemId').value=a.itemId;const planWrites=db.calls.length;assert.throws(()=>api.savePlan(f),/project item.*selected company/);assert.equal(db.calls.length,planWrites);bad.remove();
 changeBookingField(window,f,'itemId',b.itemId);f.elements.namedItem('subItemId').value=b.subItemId;api.savePlan(f);await settle();assert.ok(api.state().schedule.every(row=>row.companyId===companyB.id&&row.itemId===b.itemId&&row.subItemId===b.subItemId));
 const reopened=await app(t,{remote:copy(db.row),login:false});await reopened.api.loadCloud(sessionUser);reopened.api.openRangeEditor('2026-10-20','09:15');const saved=reopened.document.getElementById('scheduleForm');assert.equal(saved.elements.namedItem('companyId').value,companyB.id);assert.equal(saved.elements.namedItem('itemId').value,b.itemId);assert.equal(saved.elements.namedItem('subItemId').value,b.subItemId);assert.equal(saved.querySelector('#bookingItem option[value="'+a.itemId+'"]'),null);api.validate(api.state());
});
test('Schedule company items: older cross-company bookings load safely and editors remove the incompatible selection',async t=>{
 const ctx=await app(t),{api,document,window,db}=ctx,{a,b,companyA,companyB}=await companyScheduleFixture(ctx);
 let f=await projectItemBooking(ctx,a);changeBookingField(window,f,'companyId',companyA.id);api.saveRange(f);await settle();
 // Reproduce a booking the previous project-only dropdown allowed to be saved.
 api.mutate(d=>{for(const row of [...d.projectPlans,...d.schedule]){delete row.companies;Object.assign(row,{companyId:companyB.id,companyName:companyB.name});}});await settle();
 const reopened=await app(t,{remote:copy(db.row),login:false});await reopened.api.loadCloud(sessionUser);const other=reopened.api;assert.equal(other.state().schedule[0].itemId,a.itemId);
 other.editPlan(other.state().projectPlans[0].id);f=reopened.document.getElementById('planForm');assert.equal(f.elements.namedItem('itemId').value,'');assert.equal(f.elements.namedItem('subItemId').disabled,true);assert.equal(f.querySelector('#bookingItem option[value="'+a.itemId+'"]'),null);assert.ok(f.querySelector('#bookingItem option[value="'+b.itemId+'"]'));
 other.openRangeEditor('2026-10-20','09:15');f=reopened.document.getElementById('scheduleForm');assert.equal(f.elements.namedItem('itemId').value,'');assert.equal(f.elements.namedItem('subItemId').options.length,1);assert.equal(other.state().schedule[0].itemId,a.itemId);other.saveRange(f);await settle();assert.ok(other.state().schedule.every(row=>row.companyId===companyB.id&&!row.itemId&&!row.subItemId));other.validate(other.state());
});
test('Schedule company items: deleted historical links stay in their original company and cannot follow a company change',async t=>{
 const ctx=await app(t),{api,document,window,db}=ctx,{a,companyA,companyB}=await companyScheduleFixture(ctx);
 let f=await projectItemBooking(ctx,a);changeBookingField(window,f,'companyId',companyA.id);api.saveRange(f);await settle();api.mutate(d=>d.specs=d.specs.filter(item=>item.id!==a.itemId));await settle();
 api.openRangeEditor('2026-10-20','09:15');f=document.getElementById('scheduleForm');assert.equal(f.elements.namedItem('itemId').value,a.itemId);assert.match(f.elements.namedItem('itemId').selectedOptions[0].textContent,/saved item/);assert.equal(f.elements.namedItem('subItemId').value,a.subItemId);api.saveRange(f);await settle();
 api.openRangeEditor('2026-10-20','09:15');f=document.getElementById('scheduleForm');changeBookingField(window,f,'companyId',companyB.id);assert.equal(f.querySelector('#bookingItem option[value="'+a.itemId+'"]'),null);assert.equal(f.elements.namedItem('subItemId').disabled,true);
 const bad=document.createElement('option');bad.value=a.itemId;f.elements.namedItem('itemId').append(bad);f.elements.namedItem('itemId').value=a.itemId;const writes=db.calls.length;assert.throws(()=>api.saveRange(f),/project item.*selected project/);assert.equal(db.calls.length,writes);bad.remove();api.saveRange(f);await settle();assert.ok(api.state().schedule.every(row=>row.companyId===companyB.id&&!row.itemId&&!row.subItemId));
});
test('workspace Momo discovery letter stays attached during travel and dragging on phone and laptop without cloud writes',async t=>{
 for(const width of [375,1280]){
  const ctx=await app(t,{styles:true}),{api,document,window,db,frames}=ctx;Object.defineProperty(window,'innerWidth',{configurable:true,value:width});Object.defineProperty(window,'innerHeight',{configurable:true,value:800});window.dispatchEvent(new window.Event('resize'));const task=addMainTask(api,document,'Follow up discovery');api.mutate(d=>{d.tasks[0].boardStatus='blocked';});await settle();assert.equal(api.hub.moments.deliver(),true);const letter=document.getElementById('momoDiscovery'),pet=document.getElementById('hubPet'),writes=db.calls.length,before=pet.style.left;assert.equal(letter.closest('#hubPet'),pet);assert.equal(window.getComputedStyle(letter).position,'absolute');assert.ok(parseFloat(window.getComputedStyle(letter).minWidth)>=44);api.hub.life.travel(20,100,()=>{},1600);assert.equal(api.hub.life.busy(),true);let frame=[...frames.values()].at(-1);frames.clear();frame(window.performance.now()+800);assert.notEqual(pet.style.left,before);assert.equal(letter.closest('#hubPet'),pet);api.hub.moments.tick();assert.equal(document.getElementById('momoDiscovery'),letter);assert.equal(letter.style.left,'');assert.equal(letter.style.top,'');
  pointer(window,pet.querySelector(':scope > button'),'pointerdown',100,300);pointer(window,document,'pointermove',160,370);assert.equal(letter.closest('#hubPet'),pet);pointer(window,document,'pointerup',160,370);await settle();assert.equal(db.calls.length,writes);const letterPosition=pet.style.left;pointer(window,letter,'pointerdown',120,370);pointer(window,document,'pointermove',125,370);pointer(window,document,'pointerup',125,370);assert.equal(pet.style.left,letterPosition);letter.click();assert.match(document.getElementById('modalBody').textContent,/Follow up discovery/);assert.equal(document.getElementById('momoDiscovery'),null);api.closeModal();assert.ok(api.state().tasks.some(t=>t.id===task));assert.equal(db.calls.length,writes);
 }
});

test('sub-task quick feedback saves only the chosen child with a save-time stamp and persists through views, cloud, backups, edits and reports',async t=>{
 const {api,document,window,db}=await app(t),id=addMainTask(api,document,'Review procurement design'),subId=addTaskSub(api,document,id,'Check <receipt>','Keep child remarks','Earlier child feedback','Blocked'),sibling=addTaskSub(api,document,id,'Check invoice','Sibling remarks','Sibling feedback');api.mutate(d=>d.tasks.find(t=>t.id===id).feedback='Main task feedback');await settle();const before=copy(api.state().tasks.find(t=>t.id===id)),RealDate=window.Date;let time='2026-10-21T14:00:00';window.Date=class extends RealDate{constructor(...args){super(...(args.length?args:[time]));}static now(){return new RealDate(time).getTime();}};
 api.showTab('tasks');let card=document.querySelector('.task-child[data-subtask-id="'+subId+'"]');assert.ok(card.querySelector('[data-hub="subtask-feedback"]'));assert.equal(document.querySelectorAll('.task-action-buttons [data-hub="task-feedback"]').length,1);const writes=db.calls.length;card.querySelector('[data-hub="subtask-feedback"]').click();await settle();let f=document.getElementById('hubTaskFeedback');assert.equal(f.querySelector('h3').textContent,'Review procurement design');assert.equal(f.elements.namedItem('feedbackTarget').value,subId);assert.match(document.getElementById('hubTaskFeedbackHistory').textContent,/Earlier child feedback/);assert.doesNotMatch(document.getElementById('hubTaskFeedbackHistory').textContent,/Main task feedback|Sibling feedback/);assert.equal(db.calls.length,writes);
 time='2026-10-21T14:23:00';f.elements.namedItem('feedback').value='  Receipt confirmed <img src=x>\nReady for review  ';submitLocal(window,f);await settle();const feedback='Earlier child feedback\n\nReceipt confirmed <img src=x>\nReady for review [21-10-2026 14:23]',task=api.state().tasks.find(t=>t.id===id),child=task.subTasks.find(s=>s.id===subId);assert.equal(child.feedback,feedback);assert.equal(child.updatedAt,new RealDate(time).toISOString());assert.deepEqual(copy(task),{...before,subTasks:before.subTasks.map(s=>s.id===subId?{...s,feedback,updatedAt:child.updatedAt}:s)});assert.equal(task.subTasks.find(s=>s.id===sibling).feedback,'Sibling feedback');assert.equal(db.calls.length,writes+1);assert.equal(db.row.document.data.tasks[0].subTasks[0].feedback,feedback);assert.equal(document.querySelector('.task-child[data-subtask-id="'+subId+'"] .task-child-notes img'),null);assert.match(document.querySelector('.task-child[data-subtask-id="'+subId+'"] .task-child-notes').textContent,/21-10-2026 14:23/);api.hub.submit(f);await settle();assert.equal(db.calls.length,writes+1);
 api.hub.setBoard(true);api.showTab('tasks');await hubAction(api,'task-detail',{id});let detail=document.querySelector('.task-detail-subtask[data-subtask-id="'+subId+'"]');assert.match(detail.textContent,/Receipt confirmed <img src=x>/);detail.querySelector('[data-hub="subtask-feedback"]').click();await settle();assert.equal(document.getElementById('hubTaskFeedbackTarget').value,subId);api.closeModal();api.editTaskSub(id,subId);f=document.getElementById('taskSubForm');assert.equal(f.elements.namedItem('feedback').value,feedback);f.elements.namedItem('remarks').value='Updated child remarks';api.saveTaskSub(f);api.editRecord('tasks',id);f=document.getElementById('editForm');f.elements.namedItem('task').value='Updated main title';api.saveEdit(f);await settle();assert.equal(api.state().tasks[0].subTasks[0].feedback,feedback);assert.equal(api.parseBackup(api.payload(api.state())).tasks[0].subTasks[0].feedback,feedback);const report=window.WorkHubReports.build(api.state(),{asOf:'2026-10-21'}).sheets.find(s=>s.name==='Task notes');assert.ok(report.rows.some(row=>row.values[0]==='Updated main title'&&row.values.includes(feedback)));const reopened=await app(t,{remote:copy(db.row),login:false});await reopened.api.loadCloud(sessionUser);assert.equal(reopened.api.state().tasks[0].subTasks[0].feedback,feedback);
});
test('sub-task quick feedback chooser shows the selected history, keeps typed drafts and never copies feedback between targets',async t=>{
 const {api,document,window,db}=await app(t),id=addMainTask(api,document,'Main task'),a=addTaskSub(api,document,id,'First step','A remarks','A feedback'),b=addTaskSub(api,document,id,'Second step','B remarks','B feedback');api.mutate(d=>d.tasks[0].feedback='Main feedback');await settle();await hubAction(api,'task-feedback',{id});const f=document.getElementById('hubTaskFeedback'),target=f.elements.namedItem('feedbackTarget'),writes=db.calls.length;assert.equal(target.value,'');f.elements.namedItem('feedback').value='My typed update';for(const [value,history]of [[a,'A feedback'],[b,'B feedback'],['','Main feedback']]){target.value=value;target.dispatchEvent(new window.Event('change',{bubbles:true}));assert.equal(f.elements.namedItem('feedback').value,'My typed update');assert.equal(document.querySelector('#hubTaskFeedbackHistory details p').textContent,history);}assert.equal(db.calls.length,writes);target.value=b;target.dispatchEvent(new window.Event('change',{bubbles:true}));api.hub.submit(f);await settle();assert.equal(api.state().tasks[0].feedback,'Main feedback');assert.equal(api.state().tasks[0].subTasks[0].feedback,'A feedback');assert.match(api.state().tasks[0].subTasks[1].feedback,/^B feedback\n\nMy typed update \[/);
 await hubAction(api,'subtask-feedback',{parent:id,id:a});const current=document.getElementById('hubTaskFeedback');current.elements.namedItem('feedback').value='Cancelled child draft';api.closeModal();const calls=db.calls.length;assert.throws(()=>api.hub.submit(current),/Reopen Add feedback/);assert.equal(db.calls.length,calls);
});
test('sub-task quick feedback rejects foreign or deleted children, blank, oversized, conflicting and wrong-account saves while keeping the draft',async t=>{
 const {api,document,window,db}=await app(t),id=addMainTask(api,document,'Protected main task'),sub=addTaskSub(api,document,id,'Chosen subtask','Remarks','Original feedback'),other=addMainTask(api,document,'Other main task'),foreign=addTaskSub(api,document,other,'Foreign subtask','','Foreign feedback');await settle();await hubAction(api,'subtask-feedback',{parent:id,id:sub});const f=document.getElementById('hubTaskFeedback'),target=f.elements.namedItem('feedbackTarget');let calls=db.calls.length;f.elements.namedItem('feedback').value='  ';assert.throws(()=>api.hub.submit(f),/Enter feedback/);f.elements.namedItem('feedback').value='Keep this draft';target.append(new window.Option('Foreign child',foreign));target.value=foreign;assert.throws(()=>api.hub.submit(f),/Sub-task no longer exists/);assert.equal(db.calls.length,calls);target.value=sub;api.cloud.conflict=true;assert.throws(()=>api.hub.submit(f),/reload cloud records/);api.cloud.conflict=false;api.mutate(d=>d.tasks.find(t=>t.id===id).subTasks[0].feedback='x'.repeat(32760));await settle();calls=db.calls.length;assert.throws(()=>api.hub.submit(f),/Feedback history is full/);assert.equal(db.calls.length,calls);assert.equal(f.elements.namedItem('feedback').value,'Keep this draft');api.mutate(d=>d.tasks.find(t=>t.id===id).subTasks=[]);await settle();calls=db.calls.length;assert.throws(()=>api.hub.submit(f),/Sub-task no longer exists/);assert.equal(db.calls.length,calls);assert.equal(api.state().tasks.find(t=>t.id===id).feedback,'');assert.equal(api.state().tasks.find(t=>t.id===other).subTasks[0].feedback,'Foreign feedback');await assert.rejects(hubAction(api,'subtask-feedback',{parent:id,id:sub}),/Sub-task no longer exists/);
 api.closeModal();await hubAction(api,'subtask-feedback',{parent:other,id:foreign});const stale=document.getElementById('hubTaskFeedback');stale.elements.namedItem('feedback').value='Previous account';calls=db.calls.length;api.cloud.user={id:'22222222-2222-4222-8222-222222222222'};api.showTab('tasks');assert.equal(document.getElementById('modal').open,false);assert.throws(()=>api.hub.submit(stale),/signing in/);assert.equal(db.calls.length,calls);assert.equal(stale.elements.namedItem('feedback').value,'Previous account');
});


async function maintainLeave(ctx, year='2026', annual=12, used=10, medical=14, mcUsed=11) {
 const {api,document}=ctx; api.hub.leaveBalances.settings(year);
 const f=document.getElementById('leaveBalanceForm');
 fill(f,{'annual-leave-allowance':String(annual),'annual-leave-used':String(used),'medical-leave-allowance':String(medical),'medical-leave-used':String(mcUsed)});
 api.hub.leaveBalances.saveSettings(f); await settle(); return f;
}
async function addToil(ctx,{kind,amount='2',unit='days',date='2026-10-17',entryKind='earned',note='Weekend support'}={}){
 ctx.api.hub.toil.open('2026',kind);const form=ctx.document.getElementById('toilEntryForm');fill(form,{date,kind:entryKind,amount,unit,hoursPerDay:'8',note});ctx.api.hub.toil.save(form);await settle();return ctx.api.state().workhub.leaveTypes.find(row=>row.toil).id;
}
test('TOIL ledger: searchable Settings creates a TOIL type, converts hours and saves through cloud, backup and reload',async t=>{
 const ctx=await app(t),{api,document,window,db}=ctx,button=document.getElementById('toilSettingsButton');assert.ok(button.closest('#settingsGroup-work'));
 document.getElementById('settingsSearch').value='toil earned';document.getElementById('settingsSearch').dispatchEvent(new window.Event('input',{bubbles:true}));assert.equal(button.closest('.settings-entry').hidden,false);
 api.hub.toil.open('2026');const form=document.getElementById('toilEntryForm'),calls=db.calls.length;assert.equal(form.elements.hoursPerDay.disabled,true);fill(form,{date:'2026-10-17',amount:'16',unit:'hours',hoursPerDay:'0',note:'Support <img src=x>'});form.elements.unit.dispatchEvent(new window.Event('change',{bubbles:true}));assert.equal(form.elements.hoursPerDay.disabled,false);assert.equal(form.checkValidity(),false);form.elements.unit.value='days';form.elements.unit.dispatchEvent(new window.Event('change',{bubbles:true}));assert.equal(form.elements.hoursPerDay.disabled,true);assert.equal(form.checkValidity(),true);fill(form,{unit:'hours',hoursPerDay:'8'});form.elements.unit.dispatchEvent(new window.Event('change',{bubbles:true}));assert.match(document.getElementById('toilEntryPreview').textContent,/2 day/);assert.equal(db.calls.length,calls);api.hub.toil.save(form);await settle();
 const type=api.state().workhub.leaveTypes.find(row=>row.toil),year=api.state().workhub.leaveBalances.find(row=>row.id==='2026');assert.ok(type);assert.equal(year[type.id].toilEntries[0].days,2);assert.equal(document.querySelector('#toilLedger img'),null);assert.match(document.getElementById('toilLedger').textContent,/Support <img src=x>/);assert.throws(()=>api.hub.toil.save(form),/Reopen the TOIL ledger/);assert.equal(db.calls.length,calls+1);
 const backup=api.parseBackup(api.payload(api.state()));assert.deepEqual(copy(backup.workhub.leaveBalances),copy(api.state().workhub.leaveBalances));api.closeModal();api.setMonth('2026-10');api.showTab('schedule');assert.equal(document.querySelector('[data-leave-kind="'+type.id+'"] [data-toil-value="earned"]').textContent,'2');assert.equal(document.querySelector('[data-leave-kind="'+type.id+'"] [data-toil-value="utilized"]').textContent,'0');
 const restored=await app(t,{remote:copy(db.row),login:false});await restored.api.loadCloud(sessionUser);assert.equal(restored.window.WorkHubLeaveBalancesEngine.balance(restored.api.state(),'2026',type.id,'2026-11-20').remaining,2);assert.equal(restored.api.state().workhub.leaveTypes.find(row=>row.id===type.id).toil,true);
});
test('TOIL ledger: approved hourly leave is utilized once, planned leave is reserved and deletion releases usage',async t=>{
 const ctx=await app(t),{api,document,window,db}=ctx,id=await addToil(ctx);api.closeModal();
 let form=await leaveEditor(ctx,id,{date:'2026-10-20'});fill(form,{time:'15:00',endTime:'18:00',leavePortion:'custom',leaveChargeMode:'hours',leaveHoursPerDay:'8',leaveStatus:'Approved'});form.elements.leavePortion.dispatchEvent(new window.Event('change',{bubbles:true}));api.saveRange(form);await settle();
 const E=window.WorkHubLeaveBalancesEngine;let b=E.balance(api.state(),'2026',id,'2026-11-20');assert.equal(b.utilized,.375);assert.equal(b.reserved,0);assert.equal(b.remaining,1.625);const booking=api.state().schedule[0].bookingId;
 form=await leaveEditor(ctx,id,{date:'2026-10-21'});fill(form,{leavePortion:'morning',leaveStatus:'Planned'});form.elements.leavePortion.dispatchEvent(new window.Event('change',{bubbles:true}));api.saveRange(form);await settle();b=E.balance(api.state(),'2026',id,'2026-11-20');assert.equal(b.reserved,.5);assert.equal(b.remaining,1.125);
 api.openRangeEditor('2026-10-20','15:00');form=document.getElementById('scheduleForm');fill(form,{leaveContact:'Handover'});api.saveRange(form);await settle();assert.equal(E.balance(api.state(),'2026',id,'2026-11-20').utilized,.375);
 api.mutate(d=>d.schedule=d.schedule.filter(row=>row.bookingId!==booking));await settle();b=E.balance(api.state(),'2026',id,'2026-11-20');assert.equal(b.utilized,0);assert.equal(b.remaining,1.5);const calls=db.calls.length;
 form=await leaveEditor(ctx,id,{date:'2026-10-26'});fill(form,{endDate:'2026-10-27'});assert.throws(()=>api.saveRange(form),/only 1.5 day/);assert.equal(db.calls.length,calls);
});
test('TOIL ledger: dated utilized entries, edits and deletes update balances without rewriting Schedule',async t=>{
 const ctx=await app(t),{api,document,window}=ctx,id=await addToil(ctx);await addToil(ctx,{kind:id,amount:'2',unit:'hours',entryKind:'utilized',date:'2026-10-18',note:'Before tracking'});const E=window.WorkHubLeaveBalancesEngine;assert.equal(E.balance(api.state(),'2026',id,'2026-11-20').remaining,1.75);
 const entries=api.state().workhub.leaveBalances[0][id].toilEntries,credit=entries.find(row=>row.kind==='earned'),used=entries.find(row=>row.kind==='utilized'),schedule=copy(api.state().schedule);
 document.querySelector('[data-toil="edit"][data-id="'+credit.id+'"]').click();let form=document.getElementById('toilEntryForm');fill(form,{amount:'1.5'});api.hub.toil.save(form);await settle();assert.equal(E.balance(api.state(),'2026',id,'2026-11-20').remaining,1.25);
 api.hub.toil.remove(used.id);await settle();assert.equal(E.balance(api.state(),'2026',id,'2026-11-20').remaining,1.5);assert.deepEqual(copy(api.state().schedule),schedule);
 form=document.getElementById('toilEntryForm');fill(form,{date:'2026-10-19',amount:'0'});assert.throws(()=>api.hub.toil.save(form),/positive TOIL/);fill(form,{amount:'1',date:'2027-01-01'});assert.throws(()=>api.hub.toil.save(form),/selected year/);
});
test('TOIL ledger: linking an existing type preserves opening totals, and allowance or type edits keep dated entries',async t=>{
 const ctx=await app(t),{api,document,window}=ctx,id=await addLeaveType(ctx,'Replacement Leave','RL');api.hub.leaveBalances.settings('2026');let form=document.getElementById('leaveBalanceForm');fill(form,{[id+'-allowance']:'3',[id+'-used']:'1'});api.hub.leaveBalances.saveSettings(form);await settle();
 await addToil(ctx,{kind:id,amount:'.25'});const E=window.WorkHubLeaveBalancesEngine;assert.equal(E.balance(api.state(),'2026',id,'2026-11-20').earned,3.25);assert.equal(E.balance(api.state(),'2026',id,'2026-11-20').utilized,1);const entries=copy(api.state().workhub.leaveBalances[0][id].toilEntries);
 api.hub.leaveBalances.settings('2026',id);form=document.getElementById('leaveBalanceForm');assert.match(form.textContent,/Opening earned TOIL/);api.hub.leaveBalances.saveSettings(form);await settle();assert.deepEqual(copy(api.state().workhub.leaveBalances[0][id].toilEntries),entries);
 api.hub.leaveBalances.editType(id);form=document.getElementById('leaveTypeForm');fill(form,{name:'Replacement time off'});api.hub.leaveBalances.saveType(form);await settle();assert.equal(api.state().workhub.leaveTypes.find(row=>row.id===id).toil,true);assert.equal(E.balance(api.state(),'2026',id,'2026-11-20').remaining,2.25);
});
test('TOIL ledger: stale and wrong-account forms cannot save, and opening views does not write',async t=>{
 const ctx=await app(t),{api,document,db}=ctx,id=await addToil(ctx);let form=document.getElementById('toilEntryForm'),calls=db.calls.length;api.hub.toil.open('2026',id);assert.equal(db.calls.length,calls);form=document.getElementById('toilEntryForm');
 api.mutate(d=>d.workhub.leaveBalances[0][id].toilEntries.push({id:'remote-credit',date:'2026-10-19',kind:'earned',days:.5,note:'Another change'}));await settle();calls=db.calls.length;assert.throws(()=>api.hub.toil.save(form),/changed while this form/);assert.equal(db.calls.length,calls);
 api.hub.toil.open('2026',id);form=document.getElementById('toilEntryForm');api.cloud.user={id:'22222222-2222-4222-8222-222222222222'};api.showTab('schedule');assert.equal(document.getElementById('modal').open,false);assert.throws(()=>api.hub.toil.save(form),/current account/);assert.equal(db.calls.length,calls);
});
test('TOIL ledger: read-only access can inspect balances but cannot create, edit or delete entries',async t=>{
 const ctx=await app(t),{api,document,window,db}=ctx,id=await addToil(ctx),entry=api.state().workhub.leaveBalances[0][id].toilEntries[0],stale=document.getElementById('toilEntryForm'),before=copy(api.state()),calls=db.calls.length;
 db.access={...api.access.snapshot(),role:'member',version:2,permissions:window.WorkHubAccessCatalog.preset('view')};await api.access.load(api.cloud.user);assert.throws(()=>api.hub.toil.save(stale),/cannot create TOIL/);assert.throws(()=>api.hub.toil.remove(entry.id),/cannot delete TOIL/);api.hub.toil.open('2026',id);assert.equal(document.getElementById('toilEntryForm').querySelector('[type="submit"]').disabled,true);assert.equal(document.querySelector('[data-toil="edit"]').disabled,true);assert.equal(document.querySelector('[data-toil="delete"]').disabled,true);assert.equal(db.calls.length,calls);assert.deepEqual(copy(api.state()),before);
});
test('leave allowances: searchable Settings saves yearly AL and MC balances through cloud, backup and reload',async t=>{
 const ctx=await app(t),{api,document,db,window}=ctx;
 const button=document.getElementById('leaveBalanceSettingsButton'); assert.ok(button); assert.ok(button.closest('#settingsGroup-work'));
 document.getElementById('settingsSearch').value='annual leave';document.getElementById('settingsSearch').dispatchEvent(new window.Event('input',{bubbles:true}));await settle();assert.equal(button.closest('.settings-entry').hidden,false);
 api.hub.leaveBalances.settings('2026'); const f=document.getElementById('leaveBalanceForm'), writes=db.calls.length;
 fill(f,{'annual-leave-allowance':'12','annual-leave-used':'10','medical-leave-allowance':'14','medical-leave-used':'11'});f.elements.namedItem('annual-leave-used').dispatchEvent(new window.Event('input',{bubbles:true}));
 assert.match(document.getElementById('leaveSettingsPreview').textContent,/2 days remaining/); assert.equal(db.calls.length,writes);
 f.dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));await settle();
 assert.equal(api.state().workhub.leaveBalances[0]['annual-leave'].openingUsed,10);
 assert.equal(db.row.document.data.workhub.leaveBalances[0]['medical-leave'].allowance,14);
 const backup=api.parseBackup(api.payload(api.state()));assert.deepEqual(copy(backup.workhub.leaveBalances),copy(api.state().workhub.leaveBalances));
 api.setMonth('2026-10');api.showTab('schedule');assert.match(document.getElementById('leaveScheduleBalances').textContent,/2 days remaining.*3 days remaining/s);
 const restored=await app(t,{remote:copy(db.row),login:false});await restored.api.loadCloud(sessionUser);await settle();assert.equal(restored.window.WorkHubLeaveBalancesEngine.balance(restored.api.state(),'2026','annual-leave').remaining,2);
});
test('leave allowances: two remaining AL days may be booked; an extra day is blocked, editing does not double count, deletion releases days',async t=>{
 const ctx=await app(t),{api,document,window,db}=ctx;await maintainLeave(ctx);
 let f=await leaveEditor(ctx,'annual-leave',{date:'2026-10-26'});fill(f,{endDate:'2026-10-28'});f.elements.namedItem('endDate').dispatchEvent(new window.Event('input',{bubbles:true}));
 assert.match(f.querySelector('[data-leave-range-preview]').textContent,/-1 day\(s\) remaining after saving/);assert.match(f.querySelector('.leave-limit-warning').textContent,/only 2 day/);
 const writes=db.calls.length;assert.throws(()=>api.saveRange(f),/only 2 day/);assert.equal(api.state().schedule.length,0);assert.equal(db.calls.length,writes);
 fill(f,{endDate:'2026-10-27'});api.saveRange(f);await settle();assert.equal(window.WorkHubLeaveBalancesEngine.balance(api.state(),'2026','annual-leave').remaining,0);
 api.openRangeEditor('2026-10-26','09:00');f=document.getElementById('scheduleForm');assert.match(f.querySelector('[data-leave-range-preview]').textContent,/0 day\(s\) remaining after saving/);fill(f,{leaveContact:'Updated cover'});api.saveRange(f);await settle();
 f=await leaveEditor(ctx,'annual-leave',{date:'2026-10-28'});assert.throws(()=>api.saveRange(f),/only 0 day/);api.closeModal();
 api.closeModal();api.mutate(d=>d.schedule=[]);await settle();assert.equal(window.WorkHubLeaveBalancesEngine.balance(api.state(),'2026','annual-leave').remaining,2);
});
test('leave allowances: half-days, custom hours and MC use separate balances and preserve HR submission details',async t=>{
 const ctx=await app(t),{api,document,window}=ctx;await maintainLeave(ctx);
 let f=await leaveEditor(ctx,'annual-leave',{date:'2026-10-26'});f.elements.namedItem('leavePortion').value='morning';f.elements.namedItem('leavePortion').dispatchEvent(new window.Event('change',{bubbles:true}));
 assert.match(f.querySelector('[data-leave-range-preview]').textContent,/0.5 day\(s\) in this range.*1.5 day\(s\) remaining/s);api.saveRange(f);await settle();
 f=await leaveEditor(ctx,'annual-leave',{date:'2026-10-27'});f.querySelector('[data-action="booking-duration"][data-minutes="45"]').click();await settle();f.elements.leaveChargeMode.value='days';f.elements.leaveChargeMode.dispatchEvent(new window.Event('change',{bubbles:true}));assert.equal(f.querySelector('[data-leave-custom-days]').hidden,false);
 f.elements.namedItem('leaveDaysPerDate').value='0.5';f.elements.namedItem('leaveDaysPerDate').dispatchEvent(new window.Event('input',{bubbles:true}));assert.match(f.querySelector('[data-leave-range-preview]').textContent,/1 day\(s\) remaining after saving/);api.saveRange(f);await settle();assert.equal(api.state().schedule.at(-1).leave.daysPerDate,.5);
 f=await leaveEditor(ctx,'medical-leave',{date:'2026-10-28'});fill(f,{mcSubmitted:'yes',mcSubmittedDate:'2026-10-28'});api.saveRange(f);await settle();assert.equal(window.WorkHubLeaveBalancesEngine.balance(api.state(),'2026','medical-leave').remaining,2);assert.equal(window.WorkHubLeaveBalancesEngine.balance(api.state(),'2026','annual-leave').remaining,1);assert.equal(api.state().schedule.at(-1).leave.mcSubmitted,true);api.validate(api.state());
});
test('leave allowances: years and weekday policy stay explicit and invalid Settings never write',async t=>{
 const ctx=await app(t),{api,document,window,db}=ctx;await maintainLeave(ctx);api.hub.leaveBalances.settings('2026');let f=document.getElementById('leaveBalanceForm'), writes=db.calls.length;
 fill(f,{'annual-leave-allowance':'-1'});assert.throws(()=>api.hub.leaveBalances.saveSettings(f),/leave days/);assert.equal(db.calls.length,writes);
 fill(f,{'annual-leave-allowance':'12',year:'2027'});assert.throws(()=>api.hub.leaveBalances.saveSettings(f),/Open year/);document.querySelector('[data-leave-balance="load-year"]').click();f=document.getElementById('leaveBalanceForm');assert.equal(f.elements.namedItem('annual-leave-allowance').value,'');assert.equal(f.elements.namedItem('annual-leave-used').value,'0');assert.equal(db.calls.length,writes);api.closeModal();
 f=await leaveEditor(ctx,'annual-leave',{date:'2026-10-24'});assert.match(f.querySelector('[data-leave-range-preview]').textContent,/0 day\(s\) in this range/);api.closeModal();api.hub.leaveBalances.settings('2026');f=document.getElementById('leaveBalanceForm');f.querySelector('[name="annual-leave-weekday"][value="6"]').checked=true;api.hub.leaveBalances.saveSettings(f);await settle();
 f=await leaveEditor(ctx,'annual-leave',{date:'2026-10-24'});assert.match(f.querySelector('[data-leave-range-preview]').textContent,/1 day\(s\) in this range/);api.closeModal();
 f=await leaveEditor(ctx,'annual-leave',{date:'2026-12-31'});fill(f,{endDate:'2027-01-01'});f.elements.namedItem('endDate').dispatchEvent(new window.Event('change',{bubbles:true}));assert.match(f.querySelector('[data-leave-range-preview]').textContent,/2027.*set this year’s allowance/s);assert.match(f.querySelector('[data-leave-balance-years]').textContent,/2026 \/ 2027/);
});
test('leave allowances: the settings draft closes on account change and cannot be saved for the next owner',async t=>{
 const ctx=await app(t),{api,document,db}=ctx;api.hub.leaveBalances.settings('2026');const f=document.getElementById('leaveBalanceForm'), writes=db.calls.length;
 api.cloud.user={id:'22222222-2222-4222-8222-222222222222',email:'other@example.com'};api.showTab('schedule');assert.equal(document.getElementById('modal').open,false);assert.throws(()=>api.hub.leaveBalances.saveSettings(f),/current account/);assert.equal(db.calls.length,writes);
});

test('leave allowances: project Plan activity shows balances and stale Settings must be reopened',async t=>{
 const ctx=await app(t),{api,document,window,db}=ctx;await maintainLeave(ctx);await addProjectDeliverable(ctx);api.editPlan('','2026-10-29');let f=document.getElementById('planForm');assert.match(f.querySelector('[data-leave-range-current]').textContent,/2 days remaining/);f.elements.namedItem('date').value='2027-01-04';f.elements.namedItem('date').dispatchEvent(new window.Event('input',{bubbles:true}));assert.equal(f.querySelector('[data-leave-balance-years]').textContent,'2027');assert.match(f.querySelector('[data-leave-range-current]').textContent,/Allowance not set/);api.closeModal();
 api.hub.leaveBalances.settings('2026');f=document.getElementById('leaveBalanceForm');api.mutate(d=>d.workhub.leaveBalances[0]['annual-leave'].openingUsed=9);await settle();const writes=db.calls.length;assert.throws(()=>api.hub.leaveBalances.saveSettings(f),/changed while this form/);assert.equal(db.calls.length,writes);assert.equal(api.state().workhub.leaveBalances[0]['annual-leave'].openingUsed,9);
});

test('leave allowances: concurrent bookings that jointly exceed an allowance require conflict review',async t=>{
 const {api}=await app(t);api.mutate(d=>{const y={id:'2026','annual-leave':{allowance:1,openingUsed:0,weekdays:[1,2,3,4,5]},'medical-leave':{allowance:null,openingUsed:0,weekdays:[0,1,2,3,4,5,6]}};d.workhub.leaveBalances=[y];});await settle();
 const base=JSON.parse(api.payload(api.state())),local=copy(base),remote=copy(base);
 const leave=(date,id)=>({date,time:'09:00',endTime:'10:00',kind:'annual-leave',bookingId:id,planId:'',linkId:'',activity:'',location:'',text:'',title:'Annual Leave',leave:{portion:'full',status:'Planned',contact:'',reference:'',mcSubmitted:false,mcSubmittedDate:''}});
 local.data.schedule.push(leave('2026-10-26','device-a'));remote.data.schedule.push(leave('2026-10-27','device-b'));
 const result=api.queueCloudReview({document:remote,revision:2,mutation_id:'other-device'},{document:local,baseDocument:base,pending:local,revision:1});assert.equal(result.conflict,true);assert.equal(result.document.data.schedule.length,1);
});


async function addLeaveType(ctx,name='Compassionate Leave',code='CL'){
 const {api,document}=ctx;api.hub.leaveBalances.editType();const f=document.getElementById('leaveTypeForm');fill(f,{name,code});api.hub.leaveBalances.saveType(f);await settle();return api.state().workhub.leaveTypes.at(-1).id;
}
test('maintained leave types: adding a type populates Schedule and its yearly allowances, saves and reopens',async t=>{
 const ctx=await app(t),{api,document,window,db}=ctx,id=await addLeaveType(ctx);api.setMonth('2026-10');api.showTab('schedule');assert.ok(document.querySelector('.leave-balance-card[data-leave-kind="'+id+'"]'));assert.match(document.getElementById('leaveScheduleBalances').textContent,/Compassionate Leave/);
 api.hub.leaveBalances.settings('2026');let f=document.getElementById('leaveBalanceForm');assert.ok(f.elements.namedItem(id+'-allowance'));fill(f,{[id+'-allowance']:'2',[id+'-used']:'0.5'});api.hub.leaveBalances.saveSettings(f);await settle();f=await leaveEditor(ctx,id,{date:'2026-10-26'});assert.equal(f.elements.namedItem('kind').value,id);fill(f,{endDate:'2026-10-27',leavePortion:'morning'});f.elements.namedItem('leavePortion').dispatchEvent(new window.Event('change',{bubbles:true}));assert.match(f.querySelector('[data-leave-range-preview]').textContent,/0.5 day\(s\) remaining/);api.saveRange(f);await settle();assert.ok(api.state().schedule.every(s=>s.kind===id&&!s.travel&&!s.planId));assert.equal(window.WorkHubLeaveBalancesEngine.balance(api.state(),'2026',id).remaining,.5);
 const backup=api.parseBackup(api.payload(api.state()));assert.equal(backup.workhub.leaveTypes.at(-1).name,'Compassionate Leave');const report=window.WorkHubReports.build(api.state(),{asOf:'2026-10-28'});assert.equal(report.sheets.find(s=>s.name==='Schedule').rows[0].values[5],'Compassionate Leave');
 const next=await app(t,{remote:copy(db.row),login:false});await next.api.loadCloud(sessionUser);assert.equal(next.window.WorkHubLeaveBalancesEngine.balance(next.api.state(),'2026',id).remaining,.5);next.api.openRangeEditor('2026-10-26','09:00');assert.equal(next.document.getElementById('scheduleForm').elements.namedItem('kind').value,id);api.validate(api.state());
});
test('maintained leave types: earned dates persist and appear only in maintenance', async t => {
 const ctx=await app(t),{api,document,window,db}=ctx;
 const earnedDate='2026-08-24';
 api.setMonth('2026-11');
 api.showTab('schedule');
 document.querySelector('[data-leave-balance="types"]').click();
 document.querySelector('[data-leave-balance="new-type"]').click();
 let form=document.getElementById('leaveTypeForm');
 assert.equal(form.elements.earnedDate.type,'date');
 assert.equal(form.elements.earnedDate.required,false);
 fill(form,{name:'Replacement Leave',code:'RL',earnedDate});
 submitLocal(window,form);
 await settle();
 const row=api.state().workhub.leaveTypes.at(-1);
 const {id}=row;
 assert.equal(row.earnedDate,earnedDate);
 assert.equal(document.querySelector('#leaveTypesManager time').dateTime,earnedDate);
 assert.equal(db.row.document.data.workhub.leaveTypes.at(-1).earnedDate,earnedDate);
 assert.equal(api.parseBackup(api.payload(api.state())).workhub.leaveTypes.at(-1).earnedDate,earnedDate);

 api.closeModal();
 assert.doesNotMatch(document.getElementById('view').textContent,/Date earned|24 Aug 2026|2026-08-24/);
 api.hub.leaveBalances.settings('2026',id);
 assert.doesNotMatch(document.getElementById('leaveBalanceForm').textContent,/Date earned|24 Aug 2026|2026-08-24/);
 api.closeModal();
 form=await leaveEditor(ctx,id,{date:'2026-11-16'});
 assert.equal(form.elements.namedItem('earnedDate'),null);
 api.saveRange(form);
 await settle();
 const schedule=copy(api.state().schedule);
 const balances=copy(api.state().workhub.leaveBalances);
 assert.doesNotMatch(JSON.stringify(schedule),/earnedDate|2026-08-24/);
 const report=window.WorkHubReports.build(api.state(),{asOf:'2026-11-17'});
 assert.doesNotMatch(JSON.stringify(report),/earnedDate|2026-08-24/);

 api.hub.leaveBalances.editType('annual-leave');
 assert.equal(document.getElementById('leaveTypeForm').elements.namedItem('earnedDate'),null);
 api.hub.leaveBalances.editType(id);
 form=document.getElementById('leaveTypeForm');
 assert.equal(form.elements.earnedDate.value,earnedDate);
 form.elements.earnedDate.value='2026-09-04';
 submitLocal(window,form);
 await settle();
 assert.equal(document.querySelector('#leaveTypesManager time').dateTime,'2026-09-04');

 api.hub.leaveBalances.editType(id);
 form=document.getElementById('leaveTypeForm');
 form.elements.earnedDate.value='';
 submitLocal(window,form);
 await settle();
 assert.equal(document.querySelector('#leaveTypesManager time'),null);
 assert.equal(db.row.document.data.workhub.leaveTypes.at(-1).earnedDate,undefined);
 assert.deepEqual(copy(api.state().schedule),schedule);
 assert.deepEqual(copy(api.state().workhub.leaveBalances),balances);
});
test('maintained leave types: rename, archive and restore preserve bookings and escape maintained names',async t=>{
 const ctx=await app(t),{api,document,window}=ctx,id=await addLeaveType(ctx);let f=await leaveEditor(ctx,id,{date:'2026-10-26'});api.saveRange(f);await settle();const before=copy(api.state().schedule);api.hub.leaveBalances.editType(id);f=document.getElementById('leaveTypeForm');fill(f,{name:'Care <img src=x> Leave',code:'CARE'});f.elements.namedItem('archived').checked=true;api.hub.leaveBalances.saveType(f);await settle();assert.deepEqual(copy(api.state().schedule),before);assert.equal(document.querySelector('#leaveTypesManager img'),null);assert.match(document.getElementById('leaveTypesManager').textContent,/Care <img src=x> Leave/);api.closeModal();
 api.openRangeEditor('2026-10-27','09:00','',true);f=document.getElementById('scheduleForm');assert.equal(f.querySelector('option[value="'+id+'"]'),null);api.closeModal();api.openRangeEditor('2026-10-26','09:00');f=document.getElementById('scheduleForm');assert.match(f.elements.namedItem('kind').selectedOptions[0].textContent,/archived/);assert.equal(f.querySelector('[data-leave-editor] img'),null);fill(f,{leaveContact:'Keep this historical note'});api.saveRange(f);await settle();
 api.hub.leaveBalances.editType(id);f=document.getElementById('leaveTypeForm');f.elements.namedItem('archived').checked=false;api.hub.leaveBalances.saveType(f);await settle();api.closeModal();api.openRangeEditor('2026-10-27','09:00','',true);assert.match(document.getElementById('scheduleForm').querySelector('option[value="'+id+'"]').textContent,/Care <img src=x> Leave/);api.validate(api.state());
});
test('maintained leave types: invalid duplicates and changed accounts cannot save a type draft',async t=>{
 const ctx=await app(t),{api,document,db}=ctx;api.hub.leaveBalances.editType();let f=document.getElementById('leaveTypeForm');fill(f,{name:'Other Leave',code:'AL'});let writes=db.calls.length;assert.throws(()=>api.hub.leaveBalances.saveType(f),/valid and unique/);assert.equal(db.calls.length,writes);api.cloud.user={id:'22222222-2222-4222-8222-222222222222',email:'next@example.com'};api.showTab('schedule');assert.equal(document.getElementById('modal').open,false);assert.throws(()=>api.hub.leaveBalances.saveType(f),/current account/);assert.equal(db.calls.length,writes);
});
test('maintained leave types: card setup focuses the matching allowance and changed type lists protect open drafts',async t=>{
 const ctx=await app(t),{api,document,db}=ctx,id=await addLeaveType(ctx);api.closeModal();api.setMonth('2026-10');api.showTab('schedule');document.querySelector('.leave-balance-card[data-leave-kind="'+id+'"] [data-leave-balance="settings"]').click();let f=document.getElementById('leaveBalanceForm');assert.equal(document.activeElement,f.elements.namedItem(id+'-allowance'));const writes=db.calls.length;api.mutate(d=>d.workhub.leaveTypes.push({id:'leave-study',name:'Study Leave',code:'SL',archived:false}));await settle();assert.throws(()=>api.hub.leaveBalances.saveSettings(f),/Leave types changed/);assert.equal(db.calls.length,writes+1);api.closeModal();api.hub.leaveBalances.settings('2026');assert.ok(document.getElementById('leaveBalanceForm').elements.namedItem('leave-study-allowance'));
});

test('SAP setup UI: simple workbook previews, saves and freezes mode and DDIC fields across cloud and backup', async t => {
  const {api,document,db}=await app(t),ui=api.hub.validator;
  api.showTab('validator');
  assert.ok(document.querySelector('a[href="./validation-setup-simple.xlsx"]'));
  assert.ok(document.querySelector('a[href="./validation-setup-sap.xlsx"]'));
  await ui.handle({dataset:{val:'setup-help'}});
  assert.match(document.querySelector('dialog[open]').textContent,/Fill your setup in 3 steps/);
  assert.match(document.querySelector('dialog[open]').textContent,/X or blank/);api.closeModal();
  const bytes=readFileSync(new URL('../validation-setup-sap.xlsx',import.meta.url)),writes=db.calls.length;
  await ui.loadSetupFile({name:'simple-sap.xlsx',size:bytes.length,arrayBuffer:async()=>bytes});
  assert.match(document.getElementById('valSetupReview').textContent,/SAPTemplate type/);
  assert.equal(db.calls.length,writes);
  await ui.handle(document.querySelector('[data-val="apply-setup"]'));
  assert.equal(document.querySelector('#valMetaForm [name="mode"]').value,'sap');
  assert.ok(document.querySelector('#valColumnForm [name="sapType"]'));
  assert.equal(document.querySelector('#valColumnForm [name="type"]'),null);
  assert.equal(ui.saveDraft(),true);await settle();ui.publish();await settle();
  const saved=copy(api.state().workhub.validator.templates[0]);assert.equal(saved.releases[0].schema.mode,'sap');
  assert.equal(saved.releases[0].schema.columns.find(c=>c.key==='AMOUNT').sapReference,'CURRENCY');
  const backup=api.parseBackup(api.payload(api.state()));assert.equal(backup.workhub.validator.templates[0].mode,'sap');
  const reopened=await app(t,{remote:copy(db.row),login:false});await reopened.api.loadCloud(sessionUser);await settle();
  assert.deepEqual(copy(reopened.api.state().workhub.validator.templates[0]),saved);
});
test('SAP setup UI: mode switches preserve General checks, suggest SAP defaults and rewire currency fields', async t => {
  const {api,document,window}=await app(t),ui=api.hub.validator;
  api.showTab('validator');await ui.handle({dataset:{val:'new'}});await ui.handle({dataset:{val:'add-column'}});
  let f=document.getElementById('valColumnForm');fill(f,{type:'text',maxLength:18,format:'identifier'});
  let mode=document.querySelector('#valMetaForm [name="mode"]');mode.value='sap';mode.dispatchEvent(new window.Event('change',{bubbles:true}));await settle();
  f=document.getElementById('valColumnForm');let type=f.elements.namedItem('sapType');type.value='NUMC';type.dispatchEvent(new window.Event('change',{bubbles:true}));await settle();
  f=document.getElementById('valColumnForm');assert.equal(f.elements.namedItem('sapLength').value,'10');assert.equal(f.elements.namedItem('sapDecimals').readOnly,true);
  f.elements.namedItem('sapLength').value='8';assert.equal(ui.saveDraft(),true);await settle();
  mode=document.querySelector('#valMetaForm [name="mode"]');mode.value='general';mode.dispatchEvent(new window.Event('change',{bubbles:true}));await settle();
  f=document.getElementById('valColumnForm');assert.equal(f.elements.namedItem('maxLength').value,'18');assert.equal(f.elements.namedItem('format').value,'identifier');
  mode=document.querySelector('#valMetaForm [name="mode"]');mode.value='sap';mode.dispatchEvent(new window.Event('change',{bubbles:true}));await settle();
  assert.equal(document.querySelector('#valColumnForm [name="sapLength"]').value,'8');
  const bytes=readFileSync(new URL('../validation-setup-sap.xlsx',import.meta.url));await ui.loadSetupFile({name:'sap.xlsx',size:bytes.length,arrayBuffer:async()=>bytes});await ui.handle(document.querySelector('[data-val="apply-setup"]'));
  let currency=ui.snapshot().draft.columns.find(c=>c.key==='CURRENCY');await ui.handle({dataset:{val:'select-column',id:currency.id}});
  document.querySelector('#valColumnForm [name="key"]').value='WAERS';assert.equal(ui.saveDraft(),true);await settle();
  assert.equal(ui.snapshot().draft.columns.find(c=>c.key==='AMOUNT').sapReference,'WAERS');
  await assert.rejects(ui.handle({dataset:{val:'remove-column',id:currency.id}}),/SAP currency\/unit reference/);
});
test('SAP setup UI: 200 fields display their count and reject additions without changing the draft', async t => {
  const {api,document,window}=await app(t),ui=api.hub.validator,E=window.WorkHubValidatorEngine;
  const definition=E.create('Wide setup');definition.columns=Array.from({length:200},(_,i)=>({...E.column(i),key:'FIELD_'+i,label:'Field '+i}));
  api.mutate(d=>d.workhub.validator.templates.push(definition));await settle();api.showTab('validator');await ui.handle({dataset:{val:'open',id:definition.id}});
  assert.match(document.querySelector('.val-outline-title').textContent,/200\/200/);
  await assert.rejects(ui.handle({dataset:{val:'add-column'}}),/200 columns/);
  assert.equal(ui.snapshot().draft.columns.length,200);
});

test('Excel setup UI: preview creates a new draft, retains existing releases, and saves through cloud and backup', async t => {
  const { api, document, db } = await app(t), ui = api.hub.validator;
  api.showTab('validator');
  await ui.handle({ dataset: { val: 'example' } });
  ui.publish(); await settle();
  const saved = copy(api.state().workhub.validator.templates[0]), writes = db.calls.length;
  const bytes = readFileSync(new URL('../validation-setup-template.xlsx', import.meta.url));
  await ui.loadSetupFile({ name: 'setup.xlsx', size: bytes.length, arrayBuffer: async () => bytes });
  assert.ok(document.querySelector('#valSetupReview'));
  assert.match(document.getElementById('valSetupReview').textContent, /6Columns/);
  assert.equal(db.calls.length, writes);
  assert.equal(ui.snapshot().draft.id, saved.id);
  await ui.handle(document.querySelector('[data-val="apply-setup"]'));
  assert.equal(document.querySelector('dialog[open]'), null);
  const draft = ui.snapshot().draft;
  assert.notEqual(draft.id, saved.id);
  assert.equal(draft.columns.length, 6);
  assert.equal(draft.rules.length, 3);
  assert.equal(draft.lookups[1].rows[0][1], '0001');
  assert.equal(ui.snapshot().dirty, true);
  assert.equal(db.calls.length, writes);
  assert.equal(ui.saveDraft(), true); await settle();
  assert.equal(api.state().workhub.validator.templates.length, 2);
  assert.deepEqual(copy(api.state().workhub.validator.templates[0]), saved);
  const backup = api.parseBackup(api.payload(api.state()));
  assert.equal(backup.workhub.validator.templates[1].rules.length, 3);
  const reopened = await app(t, { remote: copy(db.row), login: false });
  await reopened.api.loadCloud(sessionUser); await settle();
  assert.equal(reopened.api.state().workhub.validator.templates[1].lookups[1].rows[0][1], '0001');
});

test('Excel setup UI: invalid files, cancelled previews and changed drafts preserve the current work without saves', async t => {
  const { api, document, db, window } = await app(t), ui = api.hub.validator;
  api.showTab('validator');
  await ui.handle({ dataset: { val: 'example' } });
  const bytes = readFileSync(new URL('../validation-setup-template.xlsx', import.meta.url));
  const original = copy(ui.snapshot().draft), writes = db.calls.length;
  await assert.rejects(ui.loadSetupFile({ name: 'data.csv', size: 10 }), /xlsx setup/);
  assert.deepEqual(copy(ui.snapshot().draft), original);
  await ui.loadSetupFile({ name: 'setup.xlsx', size: bytes.length, arrayBuffer: async () => bytes });
  await ui.handle(document.querySelector('[data-val="cancel-setup"]'));
  assert.deepEqual(copy(ui.snapshot().draft), original);
  let release;
  const pending = ui.loadSetupFile({ name: 'late.xlsx', size: bytes.length, arrayBuffer: () => new Promise(resolve => { release = resolve; }) });
  const field = document.querySelector('#valMetaForm [name="name"]');
  field.value = 'Keep my updated draft'; field.dispatchEvent(new window.Event('input', { bubbles: true }));
  release(bytes); await pending;
  assert.equal(document.querySelector('dialog[open]'), null);
  ui.saveDraft(); await settle();
  assert.equal(api.state().workhub.validator.templates[0].name, 'Keep my updated draft');
  assert.equal(db.calls.length, writes + 1);
});

test('Excel setup UI: late reads and stale preview buttons cannot cross accounts', async t => {
  const { api, document } = await app(t), ui = api.hub.validator;
  api.showTab('validator');
  const bytes = readFileSync(new URL('../validation-setup-template.xlsx', import.meta.url));
  await ui.loadSetupFile({ name: 'setup.xlsx', size: bytes.length, arrayBuffer: async () => bytes });
  const oldApply = document.querySelector('[data-val="apply-setup"]');
  api.cloud.user = { id: '22222222-2222-4222-8222-222222222222', email: 'other@example.com' };
  ui.sync();
  assert.equal(document.querySelector('dialog[open]'), null);
  await assert.rejects(ui.handle(oldApply), /preview has changed/);
  let release;
  const pending = ui.loadSetupFile({ name: 'late.xlsx', size: bytes.length, arrayBuffer: () => new Promise(resolve => { release = resolve; }) });
  api.cloud.user = sessionUser; ui.sync(); release(bytes); await pending;
  assert.equal(document.querySelector('dialog[open]'), null);
  assert.equal(ui.snapshot().draft, null);
  assert.equal(api.state().workhub.validator.templates.length, 0);
});

test('requested companion naps survive scenes, work avoidance, weather, home clicks and navigation until the companion is activated', async t => {
  const { api, document, window, frames, db } = await app(t, { adventures: true });
  const life = api.hub.life, pet = document.getElementById('hubPet');
  let now = window.Date.now(); window.Date.now = () => now;
  life.goHome();
  for (const [id, fn] of [...frames]) { frames.delete(id); fn(window.performance.now() + 10000); }
  life.tick();
  assert.equal(life.sleeping(), true);
  assert.equal(pet.dataset.pose, 'nap');
  assert.equal(life.clearForWork(), false);
  assert.equal(life.sceneAvailable(), false);
  assert.equal(life.scene({ pose: 'lab-cower' }), false);
  assert.equal(life.umbrella(), false);
  assert.equal(life.gesture('wave'), false);
  document.getElementById('hubMomoHome').click();
  await api.hub.handle({ dataset: { hub: 'celebrate' } });
  api.showTab('schedule');
  document.getElementById('month').focus();
  now += 3600000;
  life.tick(); api.hub.adventures.tick(); life.tick();
  assert.equal(pet.dataset.pose, 'nap');
  assert.equal(life.sleeping(), true);
  document.activeElement.blur();
  pet.querySelector(':scope > button').click();
  assert.equal(life.sleeping(), false);
  assert.equal(pet.dataset.pose, 'stretch');
  assert.equal(db.calls.length, 0);
});

test('an interrupted trip home still settles into the requested nap', async t => {
  const { api, document, window, frames } = await app(t), life = api.hub.life;
  life.goHome();
  api.editRecord('tasks');
  for (const [id, fn] of [...frames]) { frames.delete(id); fn(window.performance.now() + 1000); }
  life.tick();
  assert.equal(life.sleeping(), true);
  assert.equal(document.getElementById('hubPet').dataset.pose, 'nap');
  api.closeModal(); life.tick();
  assert.equal(document.getElementById('hubPet').dataset.pose, 'nap');
});

test('claims actions retain the PDF extractor after an expense refresh and deletion undo', async t => {
  const ctx = await app(t), { api, document } = ctx;
  api.showTab('schedule');
  const expense = await claimExpense(ctx);
  assert.equal(document.querySelectorAll('#claimMonthSummary [data-tng="open"]').length, 1);
  document.querySelector('[data-claim="delete-expense"][data-id="' + expense + '"]').click();
  await settle();
  document.querySelector('[data-claim="undo-delete"]').click(); await settle();
  assert.equal(document.querySelectorAll('#claimMonthSummary [data-tng="open"]').length, 1);
  document.querySelector('#claimMonthSummary [data-tng="open"]').click();
  assert.match(document.getElementById('modalTitle').textContent, /TNG/);
});

test('requested companion naps persist locally for the same account and clear only on companion activation', async t => {
  const { api, window } = await app(t);
  api.hub.life.goHome();
  const key = 'mm-tracker.momo-nap.v1:11111111-1111-4111-8111-111111111111';
  assert.equal(window.localStorage.getItem(key), 'sleeping');
  const reopened = await app(t, { storage: { [key]: 'sleeping' } });
  assert.equal(reopened.api.hub.life.sleeping(), true);
  assert.equal(reopened.document.getElementById('hubPet').dataset.pose, 'nap');
  reopened.document.querySelector('#hubPet > button').click();
  assert.equal(reopened.api.hub.life.sleeping(), false);
  assert.equal(reopened.window.localStorage.getItem(key), null);
  const other = await app(t, { storage: { 'mm-tracker.momo-nap.v1:another-owner': 'sleeping' } });
  assert.equal(other.api.hub.life.sleeping(), false);
});

test('suggested corrections update only the chosen uploaded value, survive remapping and stay out of cloud', async t => {
 const {api,document,window,db}=await app(t),ui=api.hub.validator;api.showTab('validator');await ui.handle({dataset:{val:'example'}});
 const text='Request ID,Request type,Owner,Amount,Start date,End date\nPRIVATE-001,Wrong,Aisha,25,2026-10-20,2026-10-21\nPRIVATE-002,Standard,Mira,30,2026-10-20,2026-10-21';
 await ui.loadFile({name:'data.csv',size:text.length,text:async()=>text});window.setTimeout=callback=>{queueMicrotask(callback);return 0;};await ui.run();await settle();
 const before=copy(ui.snapshot().rows),writes=db.calls.length;assert.equal(ui.snapshot().result.errors,1);assert.ok(document.querySelector('[data-val="suggest"][data-field="TYPE"]'));
 ui.openCorrections(0,'TYPE');const choice=[...document.querySelectorAll('[data-val="apply-correction"]')].find(b=>b.querySelector('strong').textContent==='Standard');assert.ok(choice);ui.applyCorrection(Number(choice.dataset.choice));
 assert.equal(ui.snapshot().rows[0].TYPE,'Standard');assert.deepEqual(copy(ui.snapshot().rows[1]),before[1]);assert.equal(ui.snapshot().result.errors,0);assert.equal(db.calls.length,writes);
 await ui.run();await settle();assert.equal(ui.snapshot().result.errors,0);assert.equal(ui.snapshot().rows[0].TYPE,'Standard');assert.equal(api.payload(api.state()).includes('PRIVATE-001'),false);assert.equal(JSON.stringify(db.row).includes('PRIVATE-001'),false);
 ui.openCorrections(0,'TYPE');window.setTimeout=()=>0;api.cloud.user=null;api.cloud.ready=false;api.showTab('home');assert.equal(document.querySelector('dialog[open]'),null);assert.throws(()=>ui.applyCorrection(0),/preview changed/);
});

test('holiday calendar saves, marks Schedule, recalculates leave and persists through backup and cloud reload', async t => {
 const ctx=await app(t),{api,document,window,db}=ctx;await maintainLeave(ctx);let f=await leaveEditor(ctx,'annual-leave',{date:'2026-10-26'});api.saveRange(f);await settle();const bookings=copy(api.state().schedule);
 api.hub.leaveBalances.holidays('2026');document.querySelector('[data-leave-balance="holiday-add"]').click();f=document.getElementById('leaveHolidayForm');f.querySelector('[data-holiday-date]').value='2026-10-26';f.querySelector('[data-holiday-name]').value='Office <img src=x> holiday';api.hub.leaveBalances.saveHolidays(f);await settle();
 assert.deepEqual(copy(api.state().schedule),bookings);assert.equal(window.WorkHubLeaveBalancesEngine.balance(api.state(),'2026','annual-leave').remaining,2);api.setMonth('2026-10');api.showTab('schedule');assert.match(document.querySelector('.leave-holiday-badge').textContent,/Office <img src=x> holiday/);assert.equal(document.querySelector('.leave-holiday-badge img'),null);
 assert.equal(api.parseBackup(api.payload(api.state())).workhub.publicHolidays[0].id,'2026-10-26');const next=await app(t,{remote:copy(db.row),login:false});await next.api.loadCloud(sessionUser);assert.equal(next.window.WorkHubLeaveBalancesEngine.balance(next.api.state(),'2026','annual-leave').remaining,2);
 api.hub.leaveBalances.holidays('2026');f=document.getElementById('leaveHolidayForm');document.querySelector('[data-leave-balance="holiday-remove"]').click();api.hub.leaveBalances.saveHolidays(f);await settle();assert.equal(window.WorkHubLeaveBalancesEngine.balance(api.state(),'2026','annual-leave').remaining,1);
});

test('Malaysia public holidays appear in the Schedule month, agenda and week and preserve workplace dates', async t => {
  const { api, document, window, db } = await app(t);
  const state = api.state();
  api.mutate(data => data.workhub.publicHolidays.push({ id: '2026-12-25', name: 'Christmas Day' }));
  await settle();
  const writes = db.calls.length;
  const calendar = window.WorkHubMalaysiaHolidays;
  assert.equal(calendar.forDate('2027-10-28', 'SWK').length, 0);
  assert.match(calendar.forDate('2027-03-10')[0].note, /confirmation/);
  assert.match(calendar.forDate('2026-06-04', 'SWK')[0].name, /replacement/);
  assert.equal(calendar.forDate('2026-06-04', 'SGR').length, 0);
  api.setMonth('2026-12');
  api.showTab('schedule');
  const select = () => document.getElementById('scheduleHolidayRegion');
  const holiday = date => '.schedule-holiday[data-holiday-date="' + date + '"]';
  assert.equal(select().value, 'MY');
  assert.equal(document.querySelector('.workhub-month-grid ' + holiday('2026-12-11')), null);
  assert.equal(document.querySelectorAll('.workhub-month-grid ' + holiday('2026-12-25')).length, 1);
  function region(value) {
    select().value = value;
    select().dispatchEvent(new window.Event('change', { bubbles: true }));
  }
  region('SGR');
  assert.match(document.querySelector('.workhub-month-grid ' + holiday('2026-12-11')).textContent, /Selangor/);
  await api.workhubAction(document.querySelector('[data-action="schedule-day"][data-date="2026-12-11"]'));
  assert.match(document.querySelector('.workhub-agenda ' + holiday('2026-12-11')).textContent, /Selangor/);
  await api.workhubAction(document.querySelector('[data-action="schedule-layout"][data-layout="grid"]'));
  assert.match(document.querySelector('.precision-grid thead ' + holiday('2026-12-11')).textContent, /Selangor/);
  assert.equal(select().value, 'SGR');
  region('off');
  assert.equal(document.querySelector('.precision-grid ' + holiday('2026-12-11')), null);
  await api.workhubAction(document.querySelector('[data-action="schedule-layout"][data-layout="calendar"]'));
  assert.ok(document.querySelector('.workhub-month-grid .leave-holiday-badge' + holiday('2026-12-25')));
  assert.equal(window.localStorage.getItem('workhub.malaysia-holidays.v1:' + api.cloud.user.id), 'off');
  assert.deepEqual(copy(api.state().schedule), copy(state.schedule));
  assert.equal(api.state().workhub.publicHolidays.length, 1);
  assert.equal(db.calls.length, writes);
});

test('holiday calendar rejects changed years, concurrent edits and stale account forms without writes',async t=>{
 const {api,document,db}=await app(t);api.hub.leaveBalances.holidays('2026');const f=document.getElementById('leaveHolidayForm');document.getElementById('leaveHolidayYear').value='2027';let writes=db.calls.length;assert.throws(()=>api.hub.leaveBalances.saveHolidays(f),/Open year/);assert.equal(db.calls.length,writes);document.getElementById('leaveHolidayYear').value='2026';api.mutate(d=>d.workhub.publicHolidays.push({id:'2026-10-26',name:'Changed elsewhere'}));await settle();writes=db.calls.length;assert.throws(()=>api.hub.leaveBalances.saveHolidays(f),/changed while/);assert.equal(db.calls.length,writes);
 api.cloud.user={id:'22222222-2222-4222-8222-222222222222'};api.showTab('schedule');assert.throws(()=>api.hub.leaveBalances.saveHolidays(f),/Reopen/);assert.equal(db.calls.length,writes);
});

test('claims status tracks partial and full payment, keeps estimates separate, and reopens from cloud and backup',async t=>{
 const ctx=await app(t),{api,document,window,db}=ctx;await claimExpense(ctx);api.hub.claims.submissionForm('2026-10');let f=document.getElementById('claimSubmissionForm');fill(f,{status:'submitted',submittedDate:'2026-10-20',submittedAmount:'100.00',paidAmount:'25.00',paidDate:'2026-10-21',submissionReference:'OCT <img src=x>'});api.hub.claims.saveSubmission(f);await settle();
 assert.equal(window.WorkHubClaimsEngine.submission(api.state(),'2026-10').outstandingCents,7500);await claimExpense(ctx,{amount:'50.00'});assert.equal(window.WorkHubClaimsEngine.submission(api.state(),'2026-10').submittedCents,10000);api.hub.claims.tracking();assert.match(document.getElementById('modal').textContent,/RM 75.00 outstanding/);assert.equal(document.querySelector('.claim-tracking img'),null);
 assert.equal(api.parseBackup(api.payload(api.state())).workhub.claims.submissions[0].paidCents,2500);const next=await app(t,{remote:copy(db.row),login:false});await next.api.loadCloud(sessionUser);assert.equal(next.window.WorkHubClaimsEngine.submission(next.api.state(),'2026-10').outstandingCents,7500);
 api.hub.claims.submissionForm('2026-10');f=document.getElementById('claimSubmissionForm');f.elements.namedItem('status').value='paid';f.elements.namedItem('status').dispatchEvent(new window.Event('change',{bubbles:true}));api.hub.claims.saveSubmission(f);await settle();assert.equal(window.WorkHubClaimsEngine.submission(api.state(),'2026-10').outstandingCents,0);
 const expenses=copy(api.state().workhub.claims.expenses);api.hub.claims.submissionForm('2026-10');f=document.getElementById('claimSubmissionForm');f.elements.namedItem('status').value='draft';api.hub.claims.saveSubmission(f);await settle();assert.equal(window.WorkHubClaimsEngine.submission(api.state(),'2026-10').submittedCents,0);assert.deepEqual(copy(api.state().workhub.claims.expenses),expenses);
});

test('claims status rejects excess payment, concurrent edits and stale owner forms without writes',async t=>{
 const {api,document,db}=await app(t);api.hub.claims.submissionForm('2026-10');let f=document.getElementById('claimSubmissionForm');fill(f,{status:'submitted',submittedDate:'2026-10-20',submittedAmount:'100',paidAmount:'101',paidDate:'2026-10-21'});let writes=db.calls.length;assert.throws(()=>api.hub.claims.saveSubmission(f),/claims status/);assert.equal(db.calls.length,writes);fill(f,{paidAmount:'0',paidDate:''});api.hub.claims.saveSubmission(f);await settle();
 api.hub.claims.submissionForm('2026-10');f=document.getElementById('claimSubmissionForm');api.mutate(d=>d.workhub.claims.submissions[0].reference='Changed elsewhere');await settle();writes=db.calls.length;assert.throws(()=>api.hub.claims.saveSubmission(f),/changed while/);assert.equal(db.calls.length,writes);api.cloud.user={id:'22222222-2222-4222-8222-222222222222'};api.showTab('schedule');assert.throws(()=>api.hub.claims.saveSubmission(f),/current account/);assert.equal(db.calls.length,writes);
});

const mdAction=(ui,action,extra={})=>ui.handle({dataset:{md:action,...extra}});
test('My Day intention: completed priorities leave active lists and choices while progress and task history survive',async t=>{
 const {api,document,window,db}=await app(t);reminderClock(window,'2026-10-24T09:00:00');
 const ids=['Finished priority','Focus remaining','Another finished task'].map(x=>addMainTask(api,document,x));
 api.mutate(d=>{window.WorkHubMyDayEngine.day(d,'2026-10-24',true).missions=ids.slice(0,2);for(const i of [0,2]){d.tasks[i].done=true;d.tasks[i].doneDate='2026-10-24';}d.workhub.widgets.push({id:'garden',span:'normal'});});api.showTab('home');await settle();const calls=db.calls.length,ui=api.hub.myDay;
 const active=document.querySelector('[data-widget="missions"]');assert.equal(active.querySelectorAll('.md-mission').length,1);assert.match(active.textContent,/Focus remaining/);assert.doesNotMatch(active.textContent,/Finished priority/);assert.equal(active.querySelector('.md-progress-orbit b').textContent,'1/2');assert.match(document.querySelector('.mv-hero-metric strong').textContent,/1 left/);assert.ok(document.querySelector('.md-garden-plant.has-bloom'));assert.equal(db.calls.length,calls);
 ui.missionsForm();let f=document.getElementById('mdMissions');assert.doesNotMatch(f.textContent,/Finished priority|Another finished task/);assert.equal(f.querySelectorAll('[name="mission"][type="checkbox"]').length,1);assert.equal(f.querySelector('[name="mission"][type="hidden"]').value,ids[0]);ui.submit(f);await settle();assert.deepEqual(copy(api.state().workhub.myDay.days[0].missions),ids.slice(0,2));assert.equal(api.state().tasks.length,3);assert.equal(api.state().tasks[0].done,true);
 await mdAction(ui,'complete',{id:ids[1]});await settle();assert.equal(document.querySelectorAll('[data-widget="missions"] .md-mission').length,0);assert.match(document.querySelector('[data-widget="missions"]').textContent,/Your intentions, fulfilled/);assert.match(document.querySelector('.mv-hero-metric strong').textContent,/0 left/);assert.equal(document.querySelectorAll('.md-garden-plant.has-bloom').length,2);assert.equal(api.state().tasks.length,3);assert.equal(api.state().workhub.myDay.days[0].missions.length,2);
});
test('My Day effects: feedback is bounded, decorative and removed immediately when motion becomes unavailable',async t=>{
 const {api,document,window,db}=await app(t);api.mutate(d=>d.workhub.myDay.settings.effects='playful');api.showTab('home');await settle();const ui=api.hub.myDay,calls=db.calls.length;
 for(let i=0;i<30;i++)document.querySelector('[data-mv="view"][data-view="all"]').click();assert.equal(document.querySelector('.mv-touch-effects').childElementCount,18);assert.equal(document.querySelector('.mv-touch-effects').getAttribute('aria-hidden'),'true');
 ui.visual.celebrate();assert.equal(document.querySelectorAll('.mv-milestone .mv-ripple').length,3);assert.equal(document.querySelectorAll('.mv-milestone b').length,32);assert.ok(document.querySelector('.mv-sun-rays'));assert.equal(document.querySelector('.mv-aurora'),null);assert.equal(document.querySelectorAll('.mv-life-layer .mv-moment').length,1);assert.equal(db.calls.length,calls);
 document.querySelector('#hubToolbar [data-hub="privacy"]').click();await settle();assert.equal(document.querySelector('.mv-milestone,.mv-touch-effects'),null);assert.equal(document.querySelector('.my-day-page').dataset.mvMotion,'still');ui.visual.celebrate();assert.equal(document.querySelector('.mv-milestone'),null);
 document.querySelector('#hubToolbar [data-hub="privacy"]').click();await settle();window.matchMedia=()=>({matches:true});ui.visual.sync();document.querySelector('[data-mv="view"][data-view="plan"]').click();assert.equal(document.querySelector('.mv-touch-effects'),null);assert.equal(db.calls.length,calls);
 window.matchMedia=()=>({matches:false});ui.visual.sync();ui.visual.celebrate();assert.ok(document.querySelector('.mv-milestone'));api.showTab('tasks');assert.equal(document.querySelector('.mv-milestone,.mv-touch-effects'),null);assert.equal(db.calls.length,calls);
});
test('My Day design: chapters preserve saved order and sizes, survive widget refresh and offer an empty view',async t=>{
 const {api,document,window,db}=await app(t);api.showTab('home');await settle();
 const layout=copy(api.state().workhub.widgets),before=copy(api.state()),calls=db.calls.length;
 const ids=()=>[...document.querySelectorAll('.hub-layout>[data-widget]')].map(x=>x.dataset.widget);
 const initial=ids();document.querySelector('[data-mv="view"][data-view="work"]').click();
 assert.equal(document.querySelector('.my-day-page').dataset.mvView,'work');
 assert.ok([...document.querySelectorAll('.hub-layout>[data-widget]:not([hidden])')].every(x=>window.WorkHubMyDayVisuals.phase(x.dataset.widget)==='work'));
 assert.deepEqual(ids(),initial);assert.equal(document.querySelector('[data-widget="today"]').hidden,true);
 await mdAction(api.hub.myDay,'expand',{id:'tasks'});
 assert.equal(document.querySelector('.my-day-page').dataset.mvView,'work');assert.equal(document.querySelector('[data-widget="tasks"] [data-md="expand"]').getAttribute('aria-expanded'),'true');
 document.querySelector('[data-mv="view"][data-view="all"]').click();assert.deepEqual(ids(),initial);assert.ok([...document.querySelectorAll('.hub-layout>[data-widget]')].every(x=>!x.hidden));
 assert.deepEqual(copy(api.state().workhub.widgets),layout);assert.deepEqual(copy(api.state()),before);assert.equal(db.calls.length,calls);
 api.mutate(d=>d.workhub.widgets=d.workhub.widgets.filter(x=>window.WorkHubMyDayVisuals.phase(x.id)!=='reflect'));api.showTab('home');await settle();const saved=db.calls.length;
 document.querySelector('[data-mv="view"][data-view="reflect"]').click();assert.equal(document.querySelector('.mv-no-widgets').hidden,false);assert.equal(document.querySelectorAll('.hub-layout>[data-widget]:not([hidden])').length,0);assert.equal(db.calls.length,saved);
});
test('My Day design: live widget previews cancel cleanly and a released drop saves exactly once',async t=>{
 const {api,document,window,db}=await app(t);api.showTab('home');await settle();
 const ids=()=>[...document.querySelectorAll('.hub-layout>[data-widget]')].map(x=>x.dataset.widget),initial=ids(),layout=copy(api.state().workhub.widgets),calls=db.calls.length;
 const start=()=>{const source=document.querySelector('[data-widget="today"]'),target=document.querySelector('[data-widget="tasks"]');document.elementFromPoint=()=>target;pointer(window,source.querySelector('[data-hub-drag]'),'pointerdown',100,100);pointer(window,document,'pointermove',200,200);return source;};
 let source=start();assert.notDeepEqual(ids(),initial);assert.equal(source.classList.contains('mv-sort-space'),true);assert.deepEqual(copy(api.state().workhub.widgets),layout);assert.equal(db.calls.length,calls);
 pointer(window,document,'pointercancel',200,200);assert.deepEqual(ids(),initial);assert.equal(document.querySelector('.mv-sort-space,.hub-sort-ghost'),null);assert.deepEqual(copy(api.state().workhub.widgets),layout);
 source=start();document.elementFromPoint=()=>source;pointer(window,document,'pointermove',201,201);document.elementFromPoint=()=>source.parentElement;pointer(window,document,'pointermove',202,202);pointer(window,document,'pointerup',202,202);await settle();assert.equal(db.calls.length,calls+1);assert.equal(api.state().workhub.widgets[0].id,'tasks');assert.equal(api.state().workhub.widgets[1].id,'today');assert.equal(document.querySelector('.mv-sort-space,.hub-sort-ghost'),null);
});
test('My Day design: chart categories drill down without writes and motion guards stop decorative work',async t=>{
 const {api,document,window,db}=await app(t);reminderClock(window,'2026-10-24T09:00:00');
 api.openRangeEditor('2026-10-24','09:00','',true);let f=document.getElementById('scheduleForm');fill(f,{text:'Planning session'});api.saveRange(f);
 api.mutate(d=>{d.workhub.widgets.push({id:'radar',span:'normal'});d.workhub.myDay.settings.effects='ambient';d.workhub.preferences.motion='playful';});api.showTab('home');await settle();const calls=db.calls.length,ui=api.hub.myDay;
 document.querySelector('[data-md="radar"][data-kind="custom"]').click();await settle();assert.match(document.querySelector('.md-drilldown').textContent,/Planning session/);assert.equal(document.querySelector('[data-md="radar"][data-kind="custom"]').getAttribute('aria-pressed'),'true');
 document.querySelector('[data-md="radar"][data-kind="free"]').click();await settle();assert.match(document.querySelector('.md-drilldown').textContent,/Free time/);document.querySelector('[data-md="radar"][data-kind="free"]').click();await settle();assert.equal(document.querySelector('.md-drilldown'),null);assert.equal(db.calls.length,calls);
 let reduced=false;window.matchMedia=()=>({matches:reduced});ui.visual.sync();assert.equal(document.querySelector('.my-day-page').dataset.mvMotion,'flow');
 let cancelled=0,started=0;window.Element.prototype.animate=()=>{started++;return{cancel(){cancelled++;},finished:new Promise(()=>{})};};api.showTab('tasks');api.showTab('home');assert.ok(started>0);reduced=true;ui.visual.sync();assert.equal(document.querySelector('.my-day-page').dataset.mvMotion,'still');assert.ok(cancelled>0);
 reduced=false;document.body.classList.add('hub-private');ui.visual.sync();assert.equal(document.querySelector('.my-day-page').dataset.mvMotion,'still');document.body.classList.remove('hub-private');
 Object.defineProperty(document,'hidden',{configurable:true,value:true});document.dispatchEvent(new window.Event('visibilitychange'));assert.equal(document.querySelector('.my-day-page').dataset.mvMotion,'still');Object.defineProperty(document,'hidden',{configurable:true,value:false});ui.visual.sync();assert.equal(document.querySelector('.my-day-page').dataset.mvMotion,'flow');
 document.querySelector('[data-mv="view"][data-view="work"]').click();api.cloud.user={id:'22222222-2222-4222-8222-222222222222'};await api.access.load(api.cloud.user);api.showTab('home');assert.equal(document.querySelector('.my-day-page').dataset.mvView,'all');assert.equal(db.calls.length,calls);
});
test('My Day: canvas ideas, groups and connections persist through cloud reload and backup, with idempotent task conversion',async t=>{
 const {api,document,window,db}=await app(t),ui=api.hub.myDay;api.showTab('home');
 await mdAction(ui,'groups');let f=document.getElementById('mdGroups');fill(f,{newName:'Fresh ideas'});ui.submit(f);const group=api.state().workhub.myDay.groups[0].id;
 for(const title of ['Prepare <new> plan','Confirm next steps']){ui.ideaEditor();f=document.getElementById('mdIdea');fill(f,{title,notes:'Keep the original thought',groupId:group});ui.submit(f);}
 let ideas=api.state().workhub.myDay.ideas;assert.equal(document.querySelector('.md-idea img'),null);assert.match(document.querySelector('.md-idea h4').textContent,/<new>/);
 await mdAction(ui,'connection');f=document.getElementById('mdConnection');fill(f,{from:ideas[0].id,to:ideas[1].id});ui.submit(f);assert.equal(api.state().workhub.myDay.links.length,1);
 for(const id of ideas.map(x=>x.id)){const input=document.querySelector('[data-md-select="'+id+'"]');input.checked=true;input.dispatchEvent(new window.Event('change',{bubbles:true}));}
 await mdAction(ui,'convert');f=document.getElementById('mdConvert');ui.submit(f);assert.equal(api.state().tasks.length,2);assert.equal(api.state().tasks[0].remarks,'Keep the original thought');assert.equal(api.state().workhub.myDay.ideas.length,2);
 await mdAction(ui,'convert');ui.submit(document.getElementById('mdConvert'));assert.equal(api.state().tasks.length,2);
 await settle();await api.flushCloud();const restored=api.parseBackup(api.payload(api.state()));assert.equal(restored.workhub.myDay.groups[0].name,'Fresh ideas');const reopened=await app(t,{remote:copy(db.row),login:false});await reopened.api.loadCloud(sessionUser);reopened.api.showTab('home');assert.equal(reopened.document.querySelectorAll('.md-idea').length,2);assert.equal(reopened.api.state().workhub.myDay.links.length,1);reopened.api.validate(reopened.api.state());
});
test('My Day: idea dragging saves only the drop, cancels safely and retains dashboard sorting',async t=>{
 const {api,document,window,db}=await app(t),ui=api.hub.myDay;ui.ideaEditor();let f=document.getElementById('mdIdea');fill(f,{title:'Move this thought'});ui.submit(f);api.showTab('home');await settle();const id=api.state().workhub.myDay.ideas[0].id,before=copy(api.state().workhub.widgets),writes=db.calls.length;
 let h=document.querySelector('[data-md-drag="idea"]');pointer(window,h,'pointerdown',100,100);pointer(window,document,'pointermove',140,160);assert.equal(db.calls.length,writes);pointer(window,document,'pointerup',140,160);await settle();assert.equal(api.state().workhub.myDay.ideas[0].x,80);assert.equal(api.state().workhub.myDay.ideas[0].y,100);assert.equal(db.calls.length,writes+1);assert.deepEqual(copy(api.state().workhub.widgets),before);
 h=document.querySelector('[data-md-drag="idea"]');pointer(window,h,'pointerdown',100,100);pointer(window,document,'pointermove',160,180);pointer(window,document,'pointercancel',160,180);assert.equal(api.state().workhub.myDay.ideas[0].x,80);
 h.dispatchEvent(new window.KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true,cancelable:true}));assert.equal(api.state().workhub.myDay.ideas[0].x,90);assert.equal(api.state().workhub.myDay.ideas[0].id,id);
 const source=document.querySelector('[data-widget="canvas"] [data-hub-drag]'),target=document.querySelector('[data-widget="today"]');document.elementFromPoint=()=>target;pointer(window,source,'pointerdown',100,100);pointer(window,document,'pointermove',200,200);pointer(window,document,'pointerup',200,200);assert.equal(api.state().workhub.widgets[0].id,'canvas');
});
test('My Day: stale idea forms and cross-account submissions are rejected, and undo never overwrites later grouping',async t=>{
 const {api,document}=await app(t),ui=api.hub.myDay;ui.ideaEditor();let f=document.getElementById('mdIdea');fill(f,{title:'First thought'});ui.submit(f);const id=api.state().workhub.myDay.ideas[0].id;ui.ideaEditor(id);f=document.getElementById('mdIdea');api.mutate(d=>d.workhub.myDay.ideas[0].title='Updated elsewhere');assert.throws(()=>ui.submit(f),/changed while/);api.closeModal();
 await mdAction(ui,'idea-delete',{id});assert.equal(api.state().workhub.myDay.ideas.length,0);await mdAction(ui,'undo');assert.equal(api.state().workhub.myDay.ideas[0].title,'Updated elsewhere');
 ui.ideaEditor(id);f=document.getElementById('mdIdea');api.cloud.user={id:'22222222-2222-4222-8222-222222222222'};assert.throws(()=>ui.submit(f),/earlier account/);assert.equal(api.state().workhub.myDay.ideas[0].title,'Updated elsewhere');
});
test('My Day: priorities, morning baseline and evening carry-forward preserve existing schedule records',async t=>{
 const {api,document,window}=await app(t);reminderClock(window,'2026-10-23T09:00:00');const ui=api.hub.myDay,ids=['One','Two','Three','Four'].map(x=>addMainTask(api,document,x));api.showTab('home');ui.morning();let f=document.getElementById('mdMorning');for(const input of f.querySelectorAll('[name="mission"]'))input.checked=true;assert.throws(()=>ui.submit(f),/up to three/);f.querySelector('[name="mission"][value="'+ids[3]+'"]').checked=false;ui.submit(f);assert.equal(api.state().workhub.myDay.days[0].missions.length,3);await mdAction(ui,'complete',{id:ids[0]});assert.equal(api.state().tasks[0].done,true);assert.equal(api.state().tasks[0].doneDate,'2026-10-23');
 const before=copy(api.state().schedule);ui.evening();f=document.getElementById('mdEvening');fill(f,{reflection:'Moved the important work forward',carryDate:'2026-10-26'});f.querySelector('[name="carry"][value="'+ids[1]+'"]').checked=true;ui.submit(f);assert.equal(api.state().tasks[1].dueDate,'2026-10-26');assert.deepEqual(copy(api.state().schedule),before);assert.equal(api.state().workhub.myDay.days[0].closed,true);assert.equal(api.state().workhub.myDay.days[0].reflection,'Moved the important work forward');
});
test('My Day: gap scheduling and moving activities open the existing review editor before any record changes',async t=>{
 const {api,document,window,db}=await app(t);reminderClock(window,'2026-10-23T09:00:00');const ui=api.hub.myDay,id=addMainTask(api,document,'A short task');ui.estimate(id);let f=document.getElementById('mdEstimate');fill(f,{minutes:'15',effort:'low'});ui.submit(f);api.showTab('home');await settle();const writes=db.calls.length;
 await mdAction(ui,'fit',{id,start:'540'});f=document.getElementById('scheduleForm');assert.equal(f.elements.namedItem('time').value,'09:00');assert.equal(f.elements.namedItem('endTime').value,'09:15');assert.equal(db.calls.length,writes);assert.equal(api.state().schedule.length,0);api.saveRange(f);assert.equal(api.state().schedule[0].linkId,id);assert.equal(api.state().schedule[0].endTime,'09:15');const entry=window.WorkHubMyDayEngine.agenda(api.state(),'2026-10-23')[0];await mdAction(ui,'reschedule',{id:entry.id});f=document.getElementById('scheduleForm');assert.equal(f.elements.namedItem('time').value,'09:00');assert.equal(api.state().schedule[0].time,'09:00');api.closeModal();
});
test('My Day: break clocks pause active work and focus without cloud writes, and all optional widgets render',async t=>{
 const {api,document,window,db,intervals}=await app(t);reminderClock(window,'2026-10-23T09:00:00');const ui=api.hub.myDay;api.hub.startTimer({kind:'custom',title:'Focused work',chargeCode:'',notes:''});await mdAction(ui,'focus-open');let f=document.getElementById('mdFocus');fill(f,{minutes:'25'});ui.submit(f);assert.equal(api.hub.focusSnapshot().active,true);await settle();const calls=db.calls.length;await mdAction(ui,'break-start',{label:'Step away'});assert.equal(api.hub.timer().runningSince,null);assert.equal(api.hub.focusSnapshot().paused,true);assert.equal(ui.breakSnapshot().label,'Step away');ui.tick();await settle();assert.equal(db.calls.length,calls);
 await mdAction(ui,'break-pause');assert.ok(ui.breakSnapshot().pausedAt);await mdAction(ui,'break-pause');assert.equal(ui.breakSnapshot().pausedAt,undefined);await mdAction(ui,'break-end');assert.equal(ui.breakSnapshot().complete,true);assert.equal(api.hub.focusSnapshot().paused,true);await mdAction(ui,'break-resume');assert.equal(ui.breakSnapshot(),null);assert.equal(api.hub.focusSnapshot().paused,false);
 api.mutate(d=>{for(const id of Object.keys(window.WorkHubMyDayEngine.WIDGETS))if(!d.workhub.widgets.some(w=>w.id===id))d.workhub.widgets.push({id,span:'normal'});});api.showTab('home');for(const id of Object.keys(window.WorkHubMyDayEngine.WIDGETS))assert.ok(document.querySelector('[data-widget="'+id+'"] .md-widget-body'));assert.doesNotMatch(document.querySelector('.my-day-page').innerHTML,/NaN/);
 await mdAction(ui,'settings');f=document.getElementById('mdSettings');fill(f,{effects:'calm',breakMinutes:'3'});f.elements.namedItem('particles').checked=false;ui.submit(f);assert.equal(api.state().workhub.myDay.settings.effects,'calm');assert.equal(document.querySelector('.my-day-page').dataset.effects,'calm');
});
test('Presentation break: the shared clock updates custom audience content without operating personal timers or saving records',async t=>{
 const {api,window,document,intervals,db}=await app(t);let now=window.Date.now();window.Date.now=()=>now;api.showTab('tasks');await settle();api.hub.startTimer({kind:'custom',title:'Presentation preparation',chargeCode:'',notes:'',actualStart:new window.Date(now).toISOString()});const work=api.hub.timer().runningSince,writes=db.calls.length;
 document.getElementById('presentationBreakButton').click();const form=document.querySelector('#presentationBreakSettings form');fill(form,{message:'Please wait while we prepare the next section',minutes:'1',scene:'stars',complete:'Ready to continue together'});form.dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));await settle();assert.equal(document.querySelector('#pbMessage').textContent,'Please wait while we prepare the next section');assert.equal(document.querySelector('[data-pb-clock]').textContent,'01:00');now+=61000;intervals.find(i=>i.ms===1000).callback();assert.equal(document.querySelector('[data-pb-clock]').textContent,'00:00');assert.equal(document.querySelector('[data-pb-status]').textContent,'Ready to continue together');assert.equal(api.hub.timer().runningSince,work);assert.equal(api.hub.myDay.breakSnapshot(),null);assert.equal(db.calls.length,writes);document.querySelector('[data-pb="end"]').click();assert.equal(document.getElementById('presentationBreak'),null);
});
test('Terrarium: the toolbar shortcut stays beside Focus, uses the saved length from every section and preserves the current page',async t=>{
 const {api,document,window,db}=await app(t);mockAmbientAudio(window);const ui=api.hub.myDay;
 api.mutate(d=>{d.workhub.myDay.settings.breakMinutes=7;});await settle();
 for(const tab of ['home','tickets','tasks','schedule','specs','knowledge','processhub','waiting','studio','lab','validator','snippets']){api.showTab(tab);await settle();const shortcut=document.getElementById('breakTerrariumButton');assert.equal(document.getElementById('focusModeButton').nextElementSibling,shortcut);assert.equal(shortcut.hidden,false);assert.equal(shortcut.textContent,'Break Terrarium');assert.equal(document.querySelectorAll('#breakTerrariumButton').length,1);}
 api.showTab('tasks');await settle();const shortcut=document.getElementById('breakTerrariumButton'),page=document.getElementById('view').firstElementChild,writes=db.calls.length;shortcut.focus();shortcut.click();await settle();assert.equal(document.getElementById('restRoom').open,true);assert.equal(ui.breakSnapshot().duration,420);assert.equal(ui.breakSnapshot().label,'Rest your eyes');assert.equal(document.getElementById('view').firstElementChild,page);
 const session=ui.breakSnapshot();shortcut.click();await settle();assert.equal(ui.breakSnapshot().start,session.start);assert.equal(ui.breakSnapshot().end,session.end);assert.equal(document.querySelectorAll('#restRoom').length,1);
 document.querySelector('#restRoom [data-rest="end"]').click();document.querySelector('#restRoom [data-rest="resume"]').click();await settle();assert.equal(ui.breakSnapshot(),null);assert.equal(document.getElementById('view').firstElementChild,page);assert.equal(document.activeElement,shortcut);assert.equal(db.calls.length,writes);
 await api.loadCloud(null);assert.equal(document.getElementById('breakTerrariumButton').hidden,true);assert.equal(document.getElementById('restRoom'),null);
});
test('Terrarium: full-screen rest uses different music, expires once in the background and resumes only the prior running work on request',async t=>{
 const {api,document,window,db}=await app(t),contexts=mockAmbientAudio(window),ui=api.hub.myDay;reminderClock(window,'2026-10-24T09:00:00');
 api.hub.startTimer({kind:'custom',title:'Work before a break',chargeCode:'',notes:''});await mdAction(ui,'focus-open');let f=document.getElementById('mdFocus');fill(f,{minutes:'25'});ui.submit(f);api.hub.soundscape.preset('lofi');await api.hub.soundscape.start();const focusMix=copy(api.hub.soundscape.snapshot().mix);await settle();const writes=db.calls.length;
 reminderClock(window,'2026-10-24T09:01:00');await mdAction(ui,'break-start',{label:'Rest your eyes'});await settle();assert.ok(document.getElementById('restRoom').open);assert.equal(document.querySelector('.rest-aurora'),null);assert.equal(document.getElementById('restRoom').parentElement,document.body);assert.equal(api.hub.timer().runningSince,null);assert.equal(api.hub.focusSnapshot().paused,true);assert.equal(api.hub.focusSnapshot().remaining,1440);assert.equal(api.hub.soundscape.snapshot().playing,false);assert.equal(ui.rest.audio().playing,true);assert.equal(ui.rest.audio().track,'garden');assert.equal(contexts[0].state,'closed');assert.equal(contexts.length,2);assert.ok(!document.querySelector('[data-widget="focus"]'));
 const select=document.querySelector('[data-rest-track]');select.value='tide';select.dispatchEvent(new window.Event('change',{bubbles:true}));assert.equal(ui.rest.audio().track,'tide');assert.deepEqual(copy(api.hub.soundscape.snapshot().mix),focusMix);
 Object.defineProperty(document,'hidden',{configurable:true,value:true});reminderClock(window,'2026-10-24T09:06:01');ui.tick();assert.equal(ui.breakSnapshot().complete,true);assert.equal(ui.rest.audio().playing,false);assert.equal(ui.rest.audio().alerting,true);assert.equal(api.hub.timer().runningSince,null);assert.equal(api.hub.focusSnapshot().paused,true);assert.equal(document.querySelector('[data-rest-clock]').textContent,'00:00');assert.equal(document.querySelector('[data-rest="resume"]').hidden,false);const alarms=()=>contexts[1].nodes.filter(n=>n.loop&&n.buffer&&!n.stopped);assert.equal(alarms().length,1);const ringing=alarms()[0];ui.tick();assert.equal(alarms().length,1);assert.equal(db.calls.length,writes);
 assert.equal(document.querySelector('[data-rest="silence"], [data-rest-alarm]'),null);const volume=document.querySelector('[data-rest-volume]');volume.value='0';volume.dispatchEvent(new window.Event('input',{bubbles:true}));document.getElementById('restRoom').dispatchEvent(new window.Event('cancel',{cancelable:true}));reminderClock(window,'2026-10-24T09:40:00');ui.tick();assert.equal(ui.rest.audio().alerting,true);assert.equal(ringing.stopped,undefined);assert.equal(alarms().length,1);Object.defineProperty(document,'hidden',{configurable:true,value:false});reminderClock(window,'2026-10-24T09:06:01');document.querySelector('[data-rest="resume"]').click();await settle();assert.equal(ui.breakSnapshot(),null);assert.equal(document.getElementById('restRoom'),null);assert.equal(contexts[1].state,'closed');assert.equal(ringing.stopped,true);assert.equal(api.hub.focusSnapshot().paused,false);assert.equal(api.hub.focusSnapshot().remaining,1440);assert.equal(api.hub.timer().runningSince,'2026-10-24T01:06:01.000Z');assert.equal(api.hub.timer().segments[0].end,'2026-10-24T01:01:00.000Z');assert.equal(api.hub.soundscape.snapshot().playing,true);assert.deepEqual(copy(api.hub.soundscape.snapshot().mix),focusMix);
});
test('Terrarium: already-paused timers stay paused, break pauses exclude elapsed time and Escape waits for explicit work resumption',async t=>{
 const {api,document,window,db}=await app(t),ui=api.hub.myDay;mockAmbientAudio(window);reminderClock(window,'2026-10-24T09:00:00');api.hub.startTimer({kind:'custom',title:'Paused work',chargeCode:'',notes:''});await hubAction(api,'timer-pause');await mdAction(ui,'focus-open');let f=document.getElementById('mdFocus');fill(f,{minutes:'25'});ui.submit(f);await mdAction(ui,'focus-pause');await mdAction(ui,'break-start',{label:'Stretch'});await settle();const writes=db.calls.length;
 reminderClock(window,'2026-10-24T09:01:00');await mdAction(ui,'break-pause');reminderClock(window,'2026-10-24T09:10:00');ui.tick();assert.equal(ui.breakSnapshot().seconds,240);assert.equal(ui.breakSnapshot().complete,false);assert.equal(ui.rest.audio().paused,true);await mdAction(ui,'break-pause');assert.equal(ui.breakSnapshot().seconds,240);
 const dialog=document.getElementById('restRoom'),event=new window.Event('cancel',{cancelable:true});dialog.dispatchEvent(event);assert.equal(event.defaultPrevented,true);assert.equal(ui.breakSnapshot().complete,true);assert.equal(dialog.open,true);assert.equal(ui.rest.audio().alerting,false);await mdAction(ui,'break-resume');assert.equal(api.hub.timer().runningSince,null);assert.equal(api.hub.focusSnapshot().paused,true);assert.equal(api.hub.soundscape.snapshot().playing,false);assert.equal(db.calls.length,writes);
});
test('Terrarium: pending audio, old resume buttons and account changes cannot revive another account’s break or timers',async t=>{
 const {api,document,window,db}=await app(t),ui=api.hub.myDay,contexts=mockAmbientAudio(window,{pending:true});await mdAction(ui,'break-start',{label:'Step away'});await mdAction(ui,'break-end');const button=document.querySelector('[data-rest="resume"]');api.cloud.user={id:'22222222-2222-4222-8222-222222222222'};ui.sync();assert.equal(ui.breakSnapshot(),null);assert.equal(document.getElementById('restRoom'),null);assert.equal(contexts[0].state,'closed');contexts[0].finishResume();await settle();button.click();await settle();assert.equal(ui.breakSnapshot(),null);assert.equal(ui.rest.audio().playing,false);assert.equal(document.body.classList.contains('rest-room-open'),false);assert.equal(db.calls.length,0);
});
test('Terrarium: delayed audio respects an early end and starts a persistent alarm after natural expiry',async t=>{
 for(const natural of [false,true]){
  const {api,document,window}=await app(t),ui=api.hub.myDay,contexts=mockAmbientAudio(window,{pending:true});reminderClock(window,'2026-10-24T09:00:00');await mdAction(ui,'break-start',{label:'Rest your eyes'});
  if(natural){reminderClock(window,'2026-10-24T09:05:01');ui.tick();}else await mdAction(ui,'break-end');
  contexts[0].finishResume();await settle();assert.equal(ui.breakSnapshot().complete,true);assert.equal(ui.rest.audio().playing,false);assert.equal(ui.rest.audio().alerting,natural);assert.equal(ui.rest.audio().alarm,true);assert.equal(contexts[0].nodes.filter(n=>n.loop&&n.buffer&&!n.stopped).length,natural?1:0);await mdAction(ui,'break-resume');assert.equal(ui.rest.audio().alerting,false);assert.equal(document.getElementById('restRoom'),null);
 }
});
test('My Day: activity dragging previews a new time without sorting its parent widget or writing schedule records',async t=>{
 const {api,document,window,db}=await app(t);reminderClock(window,'2026-10-23T09:00:00');api.openRangeEditor('2026-10-23','09:00','',true);let f=document.getElementById('scheduleForm');fill(f,{text:'A planned activity'});api.saveRange(f);api.showTab('home');await settle();const before=copy(api.state().schedule),layout=copy(api.state().workhub.widgets),calls=db.calls.length,handle=document.querySelector('[data-md-drag="activity"]'),track=document.querySelector('[data-md-track]');track.getBoundingClientRect=()=>({left:0,right:900,top:0,bottom:66,width:900,height:66});
 const transfer=new Map();const start=new window.Event('dragstart',{bubbles:true,cancelable:true});Object.defineProperty(start,'dataTransfer',{value:{setData:(k,v)=>transfer.set(k,v)}});handle.dispatchEvent(start);const drop=new window.MouseEvent('drop',{bubbles:true,cancelable:true,clientX:300});Object.defineProperty(drop,'dataTransfer',{value:{getData:k=>transfer.get(k)}});track.dispatchEvent(drop);f=document.getElementById('scheduleForm');assert.equal(f.elements.namedItem('time').value,'12:00');assert.equal(f.elements.namedItem('endTime').value,'13:00');assert.equal(f.elements.namedItem('endClock').value,'13:00');assert.deepEqual(copy(api.state().schedule),before);assert.deepEqual(copy(api.state().workhub.widgets),layout);assert.equal(db.calls.length,calls);api.closeModal();
 pointer(window,handle,'pointerdown',20,100);pointer(window,document,'pointermove',300,20);assert.ok(document.querySelector('.md-time-ghost'));pointer(window,document,'pointerup',300,20);f=document.getElementById('scheduleForm');assert.equal(f.elements.namedItem('time').value,'12:00');assert.equal(document.querySelector('.md-time-ghost'),null);assert.deepEqual(copy(api.state().schedule),before);assert.equal(db.calls.length,calls);api.closeModal();
 pointer(window,handle,'pointerdown',20,100);pointer(window,document,'pointermove',300,20);pointer(window,document,'pointercancel',300,20);assert.equal(document.getElementById('modal').open,false);assert.equal(document.querySelector('.md-time-ghost'),null);
});
test('My Day: replay keeps the active slider stable and draws recorded intervals with their pause gap',async t=>{
 const {api,document,window}=await app(t);reminderClock(window,'2026-10-23T09:00:00');api.mutate(d=>{d.workhub.widgets.push({id:'replay',span:'wide'});d.workhub.sessions=[{id:'paused-session',title:'Work in chapters',kind:'custom',linkId:'',start:'2026-10-23T01:00:00Z',end:'2026-10-23T03:00:00Z',seconds:5400,intervals:[{start:'2026-10-23T01:00:00Z',end:'2026-10-23T02:00:00Z'},{start:'2026-10-23T02:30:00Z',end:'2026-10-23T03:00:00Z'}]}];});api.showTab('home');const widget=document.querySelector('[data-widget="replay"]'),slider=widget.querySelector('[data-md-replay]');assert.equal(widget.querySelectorAll('[data-md="session-detail"]').length,2);slider.focus();slider.value='600';slider.dispatchEvent(new window.Event('input',{bubbles:true}));assert.equal(widget.querySelector('[data-md-replay]'),slider);assert.equal(document.activeElement,slider);assert.match(widget.querySelector('[data-md-replay-label]').textContent,/10:00/);assert.equal(widget.querySelectorAll('[data-md="session-detail"]').length,1);
});
test('My Day: growing scene follows each actual priority and maintained group colours appear on idea labels',async t=>{
 const {api,document,window}=await app(t);reminderClock(window,'2026-10-23T09:00:00');const ids=['First','Second'].map(x=>addMainTask(api,document,x));api.mutate(d=>{window.WorkHubMyDayEngine.day(d,'2026-10-23',true).missions=ids;d.tasks[1].done=true;d.tasks[1].doneDate='2026-10-23';d.workhub.widgets.push({id:'garden',span:'normal'});});api.showTab('home');
 const ui=api.hub.myDay;ui.missionsForm();let f=document.getElementById('mdMissions');for(const box of f.querySelectorAll('[name="mission"]'))box.checked=true;ui.submit(f);
 const plants=[...document.querySelectorAll('.md-garden-plant')];assert.equal(plants[0].classList.contains('has-bloom'),false);assert.equal(plants[1].classList.contains('has-bloom'),true);
 await mdAction(ui,'groups');f=document.getElementById('mdGroups');fill(f,{newName:'A group',newColor:'peach'});ui.submit(f);const group=api.state().workhub.myDay.groups[0];ui.ideaEditor();f=document.getElementById('mdIdea');fill(f,{title:'Colourful thought',groupId:group.id});ui.submit(f);assert.ok(document.querySelector('.md-group-tag.md-color-peach'));await mdAction(ui,'groups');f=document.getElementById('mdGroups');f.elements.namedItem('color-'+group.id).value='sky';ui.submit(f);assert.ok(document.querySelector('.md-group-tag.md-color-sky'));
});


test('Terrarium: old muted-chime preferences and muted rest music cannot disable the alarm; pending audio cannot restart after Resume work',async t=>{
 const {api,window,document,db}=await app(t,{storage:{'mm-tracker.rest-sound.v1':JSON.stringify({alarm:false,music:false,volume:0,track:'tide'})}}),contexts=mockAmbientAudio(window,{pending:true}),ui=api.hub.myDay;reminderClock(window,'2026-10-24T09:00:00');await mdAction(ui,'break-start');assert.equal(ui.rest.audio().alarm,true);reminderClock(window,'2026-10-24T09:05:01');ui.tick();assert.equal(ui.rest.audio().alerting,true);assert.equal(document.querySelector('[data-rest="silence"], [data-rest-alarm]'),null);document.querySelector('[data-rest="resume"]').click();contexts[0].finishResume();await settle();assert.equal(ui.rest.audio().alerting,false);assert.equal(ui.rest.audio().playing,false);assert.equal(contexts[0].nodes.filter(n=>n.loop&&n.buffer).length,0);assert.equal(db.calls.length,0);
});
test('Spectacle: every section keeps the shared living effects, navigation bursts stay bounded and records are untouched',async t=>{
 const {api,window,document,db}=await app(t);await settle();const before=copy(api.state()),calls=db.calls.length;
 for(const tab of ['tickets','tasks','schedule','specs','knowledge','processhub','waiting','studio','lab','validator','snippets','home']){api.showTab(tab);await settle();assert.equal(document.querySelectorAll('#hubSpectacle').length,1);assert.equal(document.querySelector('.fx-ribbon,.mv-aurora,.world-aurora'),null);assert.equal(document.getElementById('hubSpectacle').hidden,false);assert.equal(document.body.dataset.spectacle,'spectacle');assert.ok(document.querySelector('#view > .fx-stage'));}
 const control=document.querySelector('#tabs [data-tab="home"]');for(let i=0;i<20;i++)control.dispatchEvent(new window.MouseEvent('click',{bubbles:true,clientX:90,clientY:130}));await settle();assert.ok(document.querySelectorAll('.fx-shockwave').length>0);assert.ok(document.querySelector('.fx-reactions').childElementCount<=140);assert.equal(document.getElementById('hubSpectacle').getAttribute('aria-hidden'),'true');assert.ok(document.querySelectorAll('.mv-tree').length>20);assert.ok(document.querySelectorAll('.mv-river-caustics path').length>10);assert.deepEqual(copy(api.state()),before);assert.equal(db.calls.length,calls);
});
test('Spectacle: motion off, privacy, reduced motion and hidden pages clear feedback; drag and input gestures stay untouched',async t=>{
 const {window,document,db}=await app(t);await settle();const ui=window.WorkHubSpectacle,control=document.querySelector('#tabs button');control.dispatchEvent(new window.MouseEvent('click',{bubbles:true,clientX:80,clientY:150}));assert.ok(document.querySelector('.fx-reactions').childElementCount);document.body.dataset.motion='off';ui.sync();assert.equal(document.getElementById('hubSpectacle').hidden,true);assert.equal(document.querySelector('.fx-reactions').childElementCount,0);document.body.dataset.motion='playful';document.body.classList.add('hub-private');ui.sync();assert.equal(document.getElementById('hubSpectacle').hidden,true);document.body.classList.remove('hub-private');window.matchMedia=()=>({matches:true});ui.sync();assert.equal(document.body.dataset.spectacle,'off');window.matchMedia=()=>({matches:false});ui.sync();document.body.classList.add('hub-sorting');control.dispatchEvent(new window.MouseEvent('click',{bubbles:true,clientX:80,clientY:150}));assert.equal(document.querySelector('.fx-reactions').childElementCount,0);document.body.classList.remove('hub-sorting');Object.defineProperty(document,'hidden',{configurable:true,value:true});document.dispatchEvent(new window.Event('visibilitychange'));assert.equal(document.getElementById('hubSpectacle').hidden,true);assert.equal(db.calls.length,0);
});


test('Process Hub: rehearsal leaves Studio and a new full-screen canvas saves its graph with one document write',async t=>{
 const {api,document,window,db}=await app(t);api.showTab('studio');assert.equal(document.querySelector('[data-tool="simulator"]'),null);api.showTab('processhub');assert.equal(document.querySelectorAll('#rehearsalRoot').length,1);
 const before=db.calls.length;document.querySelector('[data-rehearsal="new"]').click();await settle();assert.ok(document.getElementById('processHubOverlay').open);assert.equal(db.calls.length,before);
 let f=document.getElementById('processHubDetails');fill(f,{name:'Request handling',objective:'Explain the flow',processOwner:'Service lead',revision:'v2',presenterNotes:'Private prompts'});
 document.querySelector('[data-step-type="approval"]').click();await settle();f=document.getElementById('rehearsalStepForm');fill(f,{title:'Review request',instruction:'Check the details',inputs:'Request form',outputs:'Decision',configuration:'Internal setup',testing:'Verify both routes',audienceText:'We review your request'});
 document.querySelector('[data-rehearsal="save-draft"]').click();await settle();assert.equal(db.calls.length,before+1);const p=api.state().workhub.rehearsal.processes[0];assert.equal(p.name,'Request handling');assert.equal(p.steps[2].inputs,'Request form');assert.equal(p.presenterNotes,'Private prompts');assert.equal(api.parseBackup(JSON.stringify(db.row.document)).workhub.rehearsal.processes[0].steps[2].configuration,'Internal setup');
 const view=document.getElementById('processHubView');view.value='present';view.dispatchEvent(new window.Event('change',{bubbles:true}));assert.doesNotMatch(document.getElementById('processHubOverlay').textContent,/Private prompts|Internal setup/);api.hub.rehearsal.setMode('normal',false);assert.equal(document.getElementById('processHubOverlay'),null);assert.equal(document.getElementById('rehearsalProcess').value,p.id);
 const reloaded=await app(t,{remote:copy(db.row),login:false});await reloaded.api.loadCloud(sessionUser);reloaded.api.showTab('processhub');assert.equal(reloaded.api.hub.rehearsal.model().steps[2].testing,'Verify both routes');
});

test('Process Hub: old hub records play and edit without copying or losing their maintained information',async t=>{
 const {api,document,window,db}=await app(t);await hubAction(api,'process-example');api.mutate(d=>{const p=d.workhub.processes[0];p.steps[0].next=[p.steps[1].id,p.steps[2].id];p.steps[0].configuration='Existing configuration';p.steps[0].testing='Existing tests';p.steps[0].errors='Existing solution';});await settle();
 api.showTab('processhub');const old=api.state().workhub.processes[0];api.hub.rehearsal.open(old.id);api.showTab('processhub');const calls=db.calls.length;for(let n=1;n<100;n++)api.hub.rehearsal.tick(n*150);assert.equal(db.calls.length,calls);assert.equal(api.state().workhub.rehearsal.processes.length,0);
 document.querySelector('[data-rehearsal="edit-process"]').click();await settle();api.hub.rehearsal.stepEditor(old.steps[0].id);const f=document.getElementById('rehearsalStepForm');assert.equal(f.elements.namedItem('configuration').value,'Existing configuration');fill(f,{expected:'A maintained result'});document.querySelector('[data-rehearsal="save-draft"]').click();await settle();const updated=api.state().workhub.processes[0];assert.equal(updated.steps[0].testing,'Existing tests');assert.equal(updated.steps[0].expected,'A maintained result');assert.deepEqual(copy(updated.steps[0].next),old.steps[0].next);assert.equal(api.state().workhub.rehearsal.processes.length,0);api.validate(api.state());api.parseBackup(JSON.stringify(db.row.document));
});

test('Batch D: named decision answers save through the account document and reload without presentation-state writes',async t=>{
 const {api,document,window,db}=await app(t);api.showTab('processhub');document.querySelector('[data-rehearsal="keep"]').click();await settle();
 const rehearsal=api.hub.rehearsal;rehearsal.stepEditor('match');const form=document.getElementById('rehearsalStepForm');
 fill(form,{decisionQuestion:'Is the request complete?','decisionLabel-0':'Continue to review','decisionNext-0':'invoice','decisionLabel-1':'Ask for details','decisionNext-1':'followup'});form.elements.namedItem('decisionEnabled').checked=true;
 rehearsal.saveForm(form);await settle();assert.equal(rehearsal.model().steps.find(s=>s.id==='match').decision.question,'Is the request complete?');
 const saved=api.parseBackup(JSON.stringify(db.row.document));assert.equal(saved.workhub.rehearsal.processes[0].steps.find(s=>s.id==='match').decision.answers[1].label,'Ask for details');
 const before=db.calls.length;const mode=document.getElementById('rehearsalDecisionMode');mode.value='interactive';mode.dispatchEvent(new window.Event('change',{bubbles:true}));window.open=()=>null;rehearsal.presenter.open();await settle();assert.equal(db.calls.length,before);rehearsal.presenter.close();
 const reloaded=await app(t,{remote:copy(db.row),login:false});await reloaded.api.loadCloud(sessionUser);reloaded.api.showTab('processhub');assert.equal(reloaded.api.hub.rehearsal.model().steps.find(s=>s.id==='match').decision.answers[0].next,'invoice');
});

test('Experience: reminder rules and lighting save through account backup and reload',async t=>{
 const {api,window,document,db}=await app(t);const x=api.hub.experience;x.openRules();document.querySelector('[data-experience="rule-edit"]').click();const f=document.getElementById('experienceRuleForm');fill(f,{name:'Follow up old tickets',kind:'stale-ticket',threshold:'3'});f.dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));await settle();assert.equal(api.state().workhub.experience.rules.length,1);assert.equal(api.parseBackup(JSON.stringify(db.row.document)).workhub.experience.rules[0].name,'Follow up old tickets');
 x.openSettings();const settings=document.getElementById('experienceSettingsForm');fill(settings,{lighting:'night',habitat:'reading'});settings.dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));await settle();assert.equal(document.body.dataset.experiencePhase,'night');assert.equal(api.hub.atmosphere.snapshot().phase,'night');assert.equal(api.state().workhub.experience.appearance.habitat,'reading');
 const reloaded=await app(t,{remote:copy(db.row),login:false});await reloaded.api.loadCloud(sessionUser);assert.equal(reloaded.api.state().workhub.experience.appearance.lighting,'night');assert.equal(reloaded.api.state().workhub.experience.rules.length,1);
});
test('Experience: sync centre distinguishes a ready account from a confirmed cloud save',async t=>{
 const {api,document,window,db}=await app(t);api.hub.experience.openHealth();const before=db.calls.length;assert.doesNotMatch(document.querySelector('[data-health-title]').textContent,/Cloud save confirmed/);assert.equal(db.calls.length,before);api.mutate(d=>{d.workhub.headerSubtitle='Verify saving';});await settle();api.hub.experience.openHealth();assert.equal(document.querySelector('[data-health-title]').textContent,'Cloud save confirmed');assert.equal(document.querySelector('[data-health-pending]').textContent,'No');
});
test('Feedback: manual companion placement cancels old journeys, survives idle and navigation, and stays pinned after reload',async t=>{
 const h=await app(t,{adventures:true}),{api,document,window,frames,intervals,db}=h,pet=document.getElementById('hubPet'),button=pet.querySelector(':scope > button');let now=window.Date.now();window.Date.now=()=>now;
 api.hub.life.travel(50,50,()=>{},3000);pointer(window,button,'pointerdown',900,300,81);pointer(window,document,'pointermove',380,240,81);pointer(window,document,'pointerup',380,240,81);const placed={left:pet.style.left,top:pet.style.top};assert.equal(pet.dataset.positionPinned,'true');
 now+=240000;document.getElementById('hubPetBubble').hidden=true;document.activeElement?.blur();for(const interval of intervals.filter(x=>x.ms===1000))interval.callback();for(const [id,fn] of [...frames]){frames.delete(id);fn(window.performance.now()+300000);}api.showTab('knowledge');assert.equal(pet.style.left,placed.left);assert.equal(pet.style.top,placed.top);assert.equal(api.hub.adventures.snapshot().active,null);
 const saved=window.localStorage.getItem('mm-tracker.companion-position.v1'),reopened=await app(t,{adventures:true,storage:{'mm-tracker.companion-position.v1':saved}});assert.equal(reopened.document.getElementById('hubPet').dataset.positionPinned,'true');assert.equal(db.calls.length,0);
 api.hub.life.menu();document.querySelector('[data-momo="pin"]').click();assert.equal(pet.dataset.positionPinned,'false');assert.equal(JSON.parse(window.localStorage.getItem('mm-tracker.companion-position.v1')).pinned,false);
});
test('Feedback: lost companion pointer capture ends a manual drag instead of moving him with later unrelated pointers',async t=>{
 const {document,window}=await app(t),pet=document.getElementById('hubPet'),button=pet.querySelector(':scope > button');pointer(window,button,'pointerdown',900,300,82);pointer(window,document,'pointermove',500,350,82);pointer(window,button,'lostpointercapture',500,350,82);const left=pet.style.left;pointer(window,document,'pointermove',100,100,82);assert.equal(pet.style.left,left);assert.equal(pet.dataset.positionPinned,'true');
});
test('Feedback: atmosphere rain keeps flowing while typing and falling weather disappears during an actual motion pause',async t=>{
 const {api,document,window}=await app(t);const style=document.createElement('style');style.textContent=['momo-world.css','atmosphere.css'].map(f=>readFileSync(new URL('../'+f,import.meta.url),'utf8')).join('\n');document.head.append(style);await atmosphereChoices({api,document,window},{weather:'rain',visitors:false});
 const card=document.getElementById('hubAtmosphereCard'),rain=card.querySelector('.world-rain'),input=document.createElement('input');document.body.append(input);input.focus();api.hub.atmosphere.sync();assert.equal(card.dataset.paused,'false');assert.notEqual(window.getComputedStyle(rain).display,'none');
 document.body.classList.add('hub-focus');api.hub.atmosphere.sync();assert.equal(card.dataset.paused,'true');assert.equal(window.getComputedStyle(rain).display,'none');document.body.classList.remove('hub-focus');input.blur();api.hub.atmosphere.sync();assert.equal(card.dataset.paused,'false');assert.notEqual(window.getComputedStyle(rain).display,'none');
});
test('Companion background matching: previews switch the cast immediately, cancel old routines and discard without cloud writes',async t=>{
 const {api,document,window,db}=await app(t),pet=document.getElementById('hubPet'),ui=api.hub.wardrobe.cosplay;
 assert.equal(pet.dataset.cosplay,undefined);const before=copy(api.state()),calls=db.calls.length;
 await api.hub.handle({dataset:{hub:'tool',tool:'theme'}});const form=document.getElementById('hubTheme');
 const choose=id=>document.querySelector('[data-hub="pattern-set"][data-id="'+id+'"]').click();
 choose('one-piece-voyage');assert.equal(pet.dataset.cosplaySeries,'one-piece');assert.equal(ui.snapshot().look.series.id,'one-piece');
 let now=window.Date.now();window.Date.now=()=>now;document.activeElement?.blur();api.hub.life.clearForWork();now+=13000;assert.equal(ui.play(),true);
 choose('dragon-ball-orbs');assert.equal(ui.snapshot().active,null);assert.equal(api.hub.life.sceneOwner(),'');assert.equal(pet.dataset.cosplayMove,undefined);assert.equal(pet.dataset.cosplaySeries,'dragon-ball');assert.equal(ui.snapshot().look.series.id,'dragon-ball');
 choose('spongebob-bottom');assert.equal(pet.dataset.cosplaySeries,'spongebob-squarepants');const cartoon=ui.snapshot().look.key;form.elements.patternCharacters.checked=false;form.elements.patternCharacters.dispatchEvent(new window.Event('change',{bubbles:true}));assert.equal(ui.snapshot().look.key,cartoon);assert.equal(pet.dataset.cosplaySeries,'spongebob-squarepants');
 document.querySelector('[data-hub="theme-reset-preview"]').click();await settle();assert.equal(pet.dataset.cosplay,undefined);assert.equal(ui.snapshot().look,null);assert.equal(pet.querySelector('.momo-cosplay-layer'),null);assert.equal(db.calls.length,calls);assert.deepEqual(copy(api.state()),before);
});
test('Companion cosplay: automatic costumes and routines use the real rig without cloud writes; switches survive backup and reload',async t=>{
 const {api,document,window,db}=await app(t),pet=document.getElementById('hubPet'),ui=api.hub.wardrobe.cosplay;
 assert.ok(ui);assert.equal(pet.dataset.cosplay,undefined);assert.equal(pet.querySelectorAll('.momo-part-image').length,6);assert.equal(api.state().workhub.preferences.cosplayEnabled,true);
 await api.hub.handle({dataset:{hub:'tool',tool:'theme'}});document.querySelector('[data-hub="pattern-set"][data-id="one-piece-voyage"]').click();api.hub.submit(document.getElementById('hubTheme'));await settle();assert.equal(pet.dataset.cosplaySeries,'one-piece');
 let now=window.Date.now();window.Date.now=()=>now;document.activeElement?.blur();api.closeModal();api.hub.life.clearForWork();now+=13000;
 const before=api.payload(api.state()),calls=db.calls.length,images=[...pet.querySelectorAll('.momo-part-image')];let previous=ui.snapshot().look.character.id;
 for(let i=0;i<10;i++){assert.equal(ui.rotate(),true);assert.notEqual(ui.snapshot().look.character.id,previous);assert.equal(ui.snapshot().look.series.id,'one-piece');previous=ui.snapshot().look.character.id;}
 assert.equal(ui.play(),true);assert.equal(api.hub.life.sceneOwner(),'cosplay');now+=9000;ui.tick();assert.equal(ui.snapshot().active,null);assert.equal(api.hub.life.sceneOwner(),'');assert.deepEqual([...pet.querySelectorAll('.momo-part-image')],images);assert.equal(db.calls.length,calls);assert.deepEqual(JSON.parse(api.payload(api.state())).data,JSON.parse(before).data);
 await api.hub.handle({dataset:{hub:'tool',tool:'theme'}});const form=document.getElementById('hubTheme');assert.equal(form.elements.cosplayEnabled.checked,true);assert.equal(form.elements.cosplayMoves.checked,true);form.elements.cosplayEnabled.checked=false;form.elements.cosplayMoves.checked=false;form.elements.outfit.value='artist';form.elements.accessory.value='party';api.hub.submit(form);await settle();assert.equal(pet.dataset.cosplay,undefined);assert.equal(pet.dataset.outfit,'artist');
 const backup=api.parseBackup(api.payload(api.state()));assert.equal(backup.workhub.preferences.cosplayEnabled,false);assert.equal(backup.workhub.preferences.cosplayMoves,false);
 const restored=await app(t,{remote:copy(db.row),login:false});await restored.api.loadCloud(sessionUser);assert.equal(restored.api.state().workhub.preferences.cosplayEnabled,false);assert.equal(restored.document.getElementById('hubPet').dataset.accessory,'party');assert.equal(restored.document.getElementById('hubPet').dataset.cosplay,undefined);
});
test('Companion wardrobe: Party Hat, optional headphones, daily outfits and hobbies save through account backup and reload',async t=>{
 const {api,document,window,db}=await app(t);await api.hub.handle({dataset:{hub:'tool',tool:'theme'}});let form=document.getElementById('hubTheme');form.elements.cosplayEnabled.checked=false;form.elements.accessory.value='party';form.elements.outfit.value='artist';form.elements.outfitPalette.value='rose';form.elements.displayMode.value='smooth';form.elements.hobbies.checked=false;api.hub.submit(form);await settle();assert.equal(document.getElementById('hubPet').dataset.accessory,'party');assert.equal(document.querySelector('#hubPetAccessory .momo-headphones'),null);assert.match(document.querySelector('#hubPetAccessory').innerHTML,/66-4/);assert.equal(document.getElementById('hubPet').dataset.outfit,'artist');assert.equal(window.WorkHubRenderProfile.largeDisplay,true);assert.equal(api.parseBackup(api.payload(api.state())).workhub.preferences.hobbies,false);
 const restored=await app(t,{remote:copy(db.row),login:false});await restored.api.loadCloud(sessionUser);assert.equal(restored.api.state().workhub.preferences.outfit,'artist');assert.equal(restored.document.getElementById('hubPet').dataset.accessory,'party');form=document.getElementById('hubTheme');form.elements.accessory.value='headphones';api.hub.submit(form);await settle();assert.ok(document.querySelector('#hubPetAccessory .momo-headphones'));assert.equal(document.querySelectorAll('#hubPet .momo-headphones').length,1);
});
test('Companion collections save separately from the website theme and restrict the wardrobe after reload', async t => {
  const ctx = await app(t);
  const { api, document, window, db } = ctx;
  const before = copy(api.state().workhub.preferences);
  const pet = document.getElementById('hubPet');
  assert.equal(pet.dataset.cosplaySeries, undefined);
  api.hub.life.menu();
  document.querySelector('[data-momo="wardrobe"]').click();
  document.querySelector('[data-momo-style="collections"]').click();
  const form = document.getElementById('momoCollectionsForm');
  assert.ok(form);
  changeBookingField(window, form, 'cosplaySource', 'collections');
  assert.equal(form.querySelector('[data-momo-cosplay-library]').hidden, false);
  const search = form.querySelector('[data-momo-cosplay-search]');
  const first = form.querySelector('input[value="naruto"]');
  const second = form.querySelector('input[value="spongebob-squarepants"]');
  search.value = 'spongebob';
  search.dispatchEvent(new window.Event('input', { bubbles: true }));
  assert.equal(first.parentElement.hidden, true);
  assert.equal(second.parentElement.hidden, false);
  second.click();
  search.value = 'naruto';
  search.dispatchEvent(new window.Event('input', { bubbles: true }));
  first.click();
  assert.equal(form.querySelector('[data-momo-cosplay-count]').textContent, '2 collections selected');
  submitLocal(window, form);
  await settle();
  assert.equal(document.getElementById('modal').open, false);
  assert.deepEqual(copy(api.state().workhub.preferences), {
    ...before, cosplaySource: 'collections', cosplaySeries: ['naruto', 'spongebob-squarepants'],
  });
  assert.ok(['naruto', 'spongebob-squarepants'].includes(pet.dataset.cosplaySeries));
  const restored = await app(t, {remote:copy(db.row), login:false});
  await restored.api.loadCloud(sessionUser);
  assert.deepEqual(copy(restored.api.state().workhub.preferences.cosplaySeries), ['naruto', 'spongebob-squarepants']);
  assert.ok(['naruto', 'spongebob-squarepants'].includes(restored.document.getElementById('hubPet').dataset.cosplaySeries));
  await restored.api.hub.handle({dataset:{hub:'tool', tool:'theme'}});
  const theme = restored.document.getElementById('hubTheme');
  assert.equal(theme.elements.cosplaySource.value, 'collections');
  theme.elements.cosplayMoves.checked = false;
  restored.api.hub.submit(theme);
  await settle();
  assert.equal(restored.api.state().workhub.preferences.cosplayMoves, false);
  assert.deepEqual(copy(restored.api.state().workhub.preferences.cosplaySeries), ['naruto', 'spongebob-squarepants']);
});
test('Companion hobbies: manual previews work after opening his menu, stay at the placed position and never wake a nap',async t=>{
 const {api,document,window,frames}=await app(t);const pet=document.getElementById('hubPet'),before=pet.style.left;api.hub.life.menu();document.querySelector('[data-momo="wardrobe"]').click();await settle();assert.ok(document.querySelector('.momo-hobby-grid'));document.querySelector('[data-momo-style="hobby"][data-kind="reading"]').click();assert.equal(api.hub.wardrobe.snapshot().active,'reading');assert.equal(pet.style.left,before);pointer(window,pet.querySelector(':scope > button'),'pointerdown',900,300,91);pointer(window,document,'pointerup',900,300,91);assert.equal(api.hub.wardrobe.snapshot().active,null);api.hub.life.goHome();for(const[id,fn]of[...frames]){frames.delete(id);fn(window.performance.now()+10000);}api.hub.life.tick();assert.equal(api.hub.wardrobe.play('gardening'),false);assert.equal(api.hub.life.sleeping(),true);
});
test('Companion umbrella: gripping hand shares the body mirror and only one original arm is hidden in both directions',async t=>{
 const {api,document,window}=await app(t,{styles:true}),pet=document.getElementById('hubPet');document.activeElement?.blur();assert.equal(api.hub.life.umbrella(),true);const prop=document.getElementById('hubMomoUmbrella');assert.equal(prop.namespaceURI,'http://www.w3.org/2000/svg');assert.equal(prop.parentElement.classList.contains('pet-body'),true);assert.equal(prop.querySelectorAll('.momo-umbrella-hand').length,1);for(const side of ['left','right']){pet.dataset.facing=side;assert.equal(window.getComputedStyle(pet.querySelector('.momo-arm-right')).visibility,'hidden');assert.equal(window.getComputedStyle(pet.querySelector('.momo-arm-left')).visibility,'visible');assert.equal(prop.querySelectorAll('svg').length,0);}api.hub.life.endUmbrella();assert.equal(document.getElementById('hubMomoUmbrella'),null);assert.equal(window.getComputedStyle(pet.querySelector('.momo-arm-right')).visibility,'visible');
});

test('Ticket objects: Pending-only editor and filters preserve saved classifications while status changes',async t=>{
 const {api,document,window,db}=await app(t);
 api.editLists();let settings=document.getElementById('listsForm');settings.elements.ticketObjects.value+='\nSecurity Team';api.saveLists(settings);await settle();
 assert.ok(api.state().lists.ticketObjects.includes('Security Team'));
 const id=addWishlistTicket(api,document);await settle();
 api.editRecord('tickets',id);let f=document.getElementById('editForm');
 const object=f.elements.namedItem('object'),wrapper=object.closest('.ticket-editor-fields > div');
 f.elements.status.value='Pending';f.elements.status.dispatchEvent(new window.Event('change',{bubbles:true}));
 assert.equal(wrapper.hidden,false);object.value='Security Team';api.saveEdit(f);await settle();
 api.showTab('tickets');assert.equal(document.getElementById('objectFilter').hidden,false);
 assert.ok([...document.getElementById('objectFilter').options].some(o=>o.value==='Security Team'));
 document.getElementById('objectFilter').value='Security Team';document.getElementById('objectFilter').dispatchEvent(new window.Event('change',{bubbles:true}));
 assert.equal(document.querySelectorAll('.ticket-queue-card').length,1);
 document.getElementById('statusFilter').value='Closed';document.getElementById('statusFilter').dispatchEvent(new window.Event('change',{bubbles:true}));
 assert.equal(document.getElementById('objectFilter').hidden,true);assert.equal(document.getElementById('objectFilter').value,'');
 api.editRecord('tickets',id);f=document.getElementById('editForm');f.elements.status.value='Closed';f.elements.status.dispatchEvent(new window.Event('change',{bubbles:true}));
 assert.equal(f.elements.object.closest('.ticket-editor-fields > div').hidden,true);
 api.saveEdit(f);await settle();assert.equal(api.state().tickets[0].object,'Security Team');assert.equal(db.row.document.data.tickets[0].object,'Security Team');
 api.editRecord('tickets',id);f=document.getElementById('editForm');f.elements.status.value='Pending';f.elements.status.dispatchEvent(new window.Event('change',{bubbles:true}));
 assert.equal(f.elements.object.closest('.ticket-editor-fields > div').hidden,false);assert.equal(f.elements.object.value,'Security Team');
});

test('Ticket objects: maintained bookmark choices save one field and reject stale status or account actions',async t=>{
 const {api,document,db}=await app(t),id=addWishlistTicket(api,document);await settle();
 api.mutate(d=>{d.lists.ticketObjects.push('Security Team');d.tickets[0].status='Pending';});await settle();api.showTab('tickets');
 const before=copy(api.state().tickets[0]);document.querySelector('[data-bench="object"]').click();
 let choice=document.querySelector('[data-bench="object-pick"][data-value="Security Team"]');assert.ok(choice);
 const writes=db.calls.length;choice.click();await settle();assert.equal(db.calls.length,writes+1);
 const expected={...before,object:'Security Team'};assert.deepEqual(copy(api.state().tickets[0]),expected);
 assert.match(document.querySelector('[data-bench="object"]').textContent,/Security Team/);
 document.querySelector('[data-bench="object"]').click();choice=document.querySelector('[data-bench="object-pick"]');const stale=choice.cloneNode(true);document.body.append(stale);
 api.closeModal();api.mutate(d=>d.tickets[0].status='Closed');await settle();const afterStatus=JSON.stringify(api.state().tickets[0]),statusWrites=db.calls.length;
 stale.click();await settle();assert.equal(db.calls.length,statusWrites);assert.equal(JSON.stringify(api.state().tickets[0]),afterStatus);stale.remove();
 api.mutate(d=>d.tickets[0].status='Pending');api.showTab('tickets');document.querySelector('[data-bench="object"]').click();choice=document.querySelector('[data-bench="object-pick"]');const previous=choice.cloneNode(true);document.body.append(previous);
 api.closeModal();api.cloud.user={id:'22222222-2222-4222-8222-222222222222',email:'second@example.com'};api.showTab('tickets');const previousWrites=db.calls.length;
 previous.click();await settle();assert.equal(db.calls.length,previousWrites);
});

test('Work sessions hide completed tasks, subtasks and tickets and use maintained project charge codes only',async t=>{
 const {api,document,window}=await app(t);
 const active=addMainTask(api,document,'Active timer work'),done=addMainTask(api,document,'Finished timer work');
 addTaskSub(api,document,active,'Unfinished subtask','','','In Progress');
 const closedSub=addTaskSub(api,document,active,'Finished subtask','','','Completed');
 const ticket=addWishlistTicket(api,document);await settle();
 api.mutate(d=>{const task=d.tasks.find(x=>x.id===done);task.done=true;task.doneDate='2026-10-26';d.projects[0].code='PROJ-100';const old=copy(d.tickets.find(x=>x.id===ticket));old.id='closed-timer-ticket';old.ticket='CLOSED-100';old.status='Closed';d.tickets.push(old);});await settle();api.closeModal();
 await hubAction(api,'timer-new',{kind:'task'});let f=document.getElementById('hubTimerStart');
 assert.ok([...f.elements.linkId.options].some(o=>o.value===active));assert.ok(![...f.elements.linkId.options].some(o=>o.value===done));assert.equal(f.elements.namedItem('chargeCode'),null);
 f.elements.linkId.value=active;f.elements.linkId.dispatchEvent(new window.Event('change',{bubbles:true}));f=document.getElementById('hubTimerStart');assert.ok(![...f.elements.subTaskId.options].some(o=>o.value===closedSub));
 f.elements.kind.value='ticket';f.elements.kind.dispatchEvent(new window.Event('change',{bubbles:true}));assert.ok([...f.elements.linkId.options].some(o=>o.value===ticket));assert.ok(![...f.elements.linkId.options].some(o=>o.value==='closed-timer-ticket'));assert.equal(f.elements.namedItem('chargeCode'),null);
 f.elements.kind.value='project';f.elements.kind.dispatchEvent(new window.Event('change',{bubbles:true}));f.elements.linkId.value=api.state().activeProjectId;f.elements.linkId.dispatchEvent(new window.Event('change',{bubbles:true}));assert.equal(f.elements.chargeCode.tagName,'SELECT');assert.equal(f.elements.chargeCode.value,'PROJ-100');
 f.elements.kind.value='custom';f.elements.kind.dispatchEvent(new window.Event('change',{bubbles:true}));assert.equal(f.elements.namedItem('chargeCode'),null);
 assert.throws(()=>api.hub.startTimer({kind:'task',linkId:done}),/unfinished/);assert.throws(()=>api.hub.startTimer({kind:'ticket',linkId:'closed-timer-ticket'}),/unfinished/);assert.throws(()=>api.hub.startTimer({kind:'project',linkId:api.state().activeProjectId,chargeCode:'FOREIGN'}),/maintained projects/);
});
test('Work sessions show Actual in Schedule for custom, task and ticket recordings even after the session is deleted',async t=>{
 const {api,document}=await app(t),taskId=addMainTask(api,document,'Unfinished parent'),ticketId=addWishlistTicket(api,document);await settle();
 for(const [i,kind]of ['custom','task','ticket'].entries()){
  api.mutate(d=>{const hour=String(9+i*2).padStart(2,'0'),end=String(10+i*2).padStart(2,'0');const session={id:'recorded-'+kind,title:'Recorded '+kind,kind,linkId:kind==='task'?taskId:kind==='ticket'?ticketId:'',projectId:'',subTaskId:'',chargeCode:'',notes:'',start:'2026-10-16T'+hour+':00:00+08:00',end:'2026-10-16T'+end+':00:00+08:00',intervals:[{start:'2026-10-16T'+hour+':00:00+08:00',end:'2026-10-16T'+end+':00:00+08:00'}],seconds:3600,scheduled:false};d.workhub.sessions.push(session);api.hub.scheduleSession(session,d);});await settle();
 }
 for(const slot of api.state().schedule)assert.equal(api.scheduleTimeStatus(slot,api.state(),'2026-10-26','12:00'),'Actual');
 api.mutate(d=>d.workhub.sessions=[]);await settle();for(const slot of api.state().schedule)assert.equal(api.scheduleTimeStatus(slot),'Actual');
 const plain={date:'2026-10-16',time:'18:00',endTime:'19:00',kind:'custom'};assert.equal(api.scheduleTimeStatus(plain,api.state(),'2026-10-26','12:00'),'Actual');
});
test('Workspace reset clears every cloud collection using the actual account adapter and keeps a restorable backup',async t=>{
 const {api,document,window,db}=await app(t);addMainTask(api,document,'Saved before clear');addWishlistTicket(api,document);await settle();api.closeModal();
 const downloaded=[];window.URL.createObjectURL=blob=>{downloaded.push(blob);return'blob:backup-test';};window.URL.revokeObjectURL=()=>{};window.HTMLAnchorElement.prototype.click=()=>{};
 api.cloud.client.auth.signInWithPassword=async()=>({data:{user:copy(api.cloud.user)},error:null});api.cloud.client.auth.signOut=async()=>({error:null});
 api.workspaceReset.open();api.workspaceReset.backup();const f=document.getElementById('workspaceResetForm');f.elements.backupSaved.checked=true;f.elements.unfinishedConfirmed.checked=true;f.elements.confirmation.value='CLEAR';f.elements.password.value='test-password';
 await api.workspaceReset.submit(f);await settle();assert.equal(api.state().tickets.length,0);assert.equal(api.state().tasks.length,0);assert.equal(api.state().workhub.sessions.length,0);assert.equal(api.state().workhub.notes.length,0);assert.equal(api.state().projects.length,1);api.validate(api.state());assert.equal(api.cloud.conflict,false);
 const backup=api.parseBackup(await downloaded[0].text());assert.equal(backup.tickets.length,1);assert.equal(backup.tasks.length,1);assert.equal(db.row.document.data.tickets.length,0);assert.equal(db.row.document.data.tasks.length,0);assert.equal(document.getElementById('modal').open,false);
 const reopened=await app(t,{remote:copy(db.row),login:false});await reopened.api.loadCloud(sessionUser);assert.equal(reopened.api.state().tasks.length,0);assert.equal(reopened.api.state().tickets.length,0);
});

function taskCompanyFixture(api) {
 const projectId=api.state().activeProjectId;
 api.mutate(d=>{
  d.projects.push({...copy(d.projects[0]),id:'task-other-project',name:'Other project'});
  d.projectCompanies.push(
   {id:'task-company-a',projectId,name:'Company Alpha',role:'',active:true},
   {id:'task-company-b',projectId,name:'Company Beta',role:'',active:true},
   {id:'task-company-inactive',projectId,name:'Retired company',role:'',active:false},
   {id:'task-company-other',projectId:'task-other-project',name:'Other project company',role:'',active:true}
  );
 });
 return projectId;
}
function chooseTaskProject(ctx,projectId,companyId='') {
 const {api,document,window}=ctx;
 api.editRecord('tasks');const form=document.getElementById('editForm');
 fill(form,{task:'Company-specific task',taskType:'Project'});
 form.elements.namedItem('taskType').dispatchEvent(new window.Event('change',{bubbles:true}));
 form.elements.namedItem('projectLink').value=projectId;
 form.elements.namedItem('projectLink').dispatchEvent(new window.Event('change',{bubbles:true}));
 if(companyId)form.elements.namedItem('companyId').value=companyId;
 return form;
}
test('Task companies: selected project scopes active choices and changing project/type clears company without saving',async t=>{
 const ctx=await app(t),{api,document,window,db}=ctx,pid=taskCompanyFixture(api);await settle();const calls=db.calls.length;
 api.editRecord('tasks');let f=document.getElementById('editForm');assert.equal(document.getElementById('taskCompany').closest('[data-task-link]').hidden,true);
 f=chooseTaskProject(ctx,pid,'task-company-a');let select=f.elements.namedItem('companyId');assert.deepEqual([...select.options].map(o=>o.value),['','task-company-a','task-company-b']);assert.equal(select.disabled,false);
 f.elements.namedItem('projectLink').value='task-other-project';f.elements.namedItem('projectLink').dispatchEvent(new window.Event('change',{bubbles:true}));assert.equal(select.value,'');assert.deepEqual([...select.options].map(o=>o.value),['','task-company-other']);
 select.value='task-company-other';f.elements.namedItem('taskType').value='Ticket';f.elements.namedItem('taskType').dispatchEvent(new window.Event('change',{bubbles:true}));assert.equal(select.value,'');assert.equal(select.closest('[data-task-link]').hidden,true);
 f.elements.namedItem('taskType').value='Project';f.elements.namedItem('taskType').dispatchEvent(new window.Event('change',{bubbles:true}));assert.equal(select.value,'');await settle();assert.equal(db.calls.length,calls);
});
test('Task companies: saved assignment survives inactivity, cannot be assigned to another task, and active company is rechecked on save',async t=>{
 const ctx=await app(t),{api,document,window}=ctx,pid=taskCompanyFixture(api);let f=chooseTaskProject(ctx,pid,'task-company-a');api.saveEdit(f);const id=api.state().tasks.at(-1).id;
 api.editCompany('task-company-a');f=document.getElementById('companyForm');assert.equal(f.elements.namedItem('active').checked,true);f.elements.namedItem('active').checked=false;api.saveCompany(f);assert.equal(api.state().tasks.at(-1).companyId,'task-company-a');
 api.editRecord('tasks',id);f=document.getElementById('editForm');assert.equal(f.elements.namedItem('companyId').value,'task-company-a');assert.equal(f.elements.namedItem('companyId').selectedOptions[0].disabled,true);api.saveEdit(f);assert.equal(api.state().tasks.at(-1).companyId,'task-company-a');
 f=chooseTaskProject(ctx,pid);assert.equal([...f.elements.namedItem('companyId').options].some(o=>o.value==='task-company-a'),false);
 const option=document.createElement('option');option.value='task-company-inactive';f.elements.namedItem('companyId').append(option);f.elements.namedItem('companyId').value=option.value;assert.throws(()=>api.saveEdit(f),/active company/);
 option.value='task-company-other';f.elements.namedItem('companyId').value=option.value;assert.throws(()=>api.saveEdit(f),/active company/);
 f=chooseTaskProject(ctx,pid,'task-company-b');api.mutate(d=>{d.projectCompanies.find(c=>c.id==='task-company-b').active=false;});assert.throws(()=>api.saveEdit(f),/active company/);
});
test('Task references: add/remove rows preserve unsaved form, escape labels, search, open safely, export and reopen from cloud',async t=>{
 const ctx=await app(t),{api,document,window,db}=ctx,pid=taskCompanyFixture(api);let f=chooseTaskProject(ctx,pid,'task-company-a');
 fill(f,{referenceLabel:'Notes <img src=x>',referenceUrl:'https://example.com/notes?a=1&b=2'});
 await api.action(f.querySelector('[data-action="task-reference-add"]'));const rows=f.querySelectorAll('[data-task-reference]');rows[1].querySelector('[name="referenceUrl"]').value='https://example.org/checklist';assert.equal(f.elements.namedItem('task').value,'Company-specific task');
 api.saveEdit(f);await settle();const saved=copy(api.state().tasks.at(-1));assert.equal(saved.references.length,2);api.hub.setBoard(false);api.showTab('tasks');let card=document.querySelector('.task-main-card');assert.match(card.textContent,/Company Alpha/);assert.equal(card.querySelector('.task-website-references img'),null);const link=card.querySelector('.task-website-references a');assert.equal(link.target,'_blank');assert.equal(link.rel,'noopener noreferrer');assert.equal(link.getAttribute('href'),saved.references[0].url);
 let search=document.getElementById('tasksSearch');assert.ok(search);search.value='example.org';search.dispatchEvent(new window.Event('input',{bubbles:true}));assert.equal(document.querySelectorAll('.task-main-card').length,1);search=document.getElementById('tasksSearch');search.value='Company Alpha';search.dispatchEvent(new window.Event('input',{bubbles:true}));assert.equal(document.querySelectorAll('.task-main-card').length,1);
 api.hub.setBoard(true);api.showTab('tasks');assert.equal(document.querySelectorAll('.hub-task .task-website-references a').length,2);await hubAction(api,'task-detail',{id:saved.id});assert.equal(document.querySelectorAll('.hub-detail .task-website-references a').length,2);
 api.editRecord('tasks',saved.id);f=document.getElementById('editForm');assert.equal(f.querySelector('[name="referenceLabel"]').value,saved.references[0].label);await api.action(f.querySelectorAll('[data-action="task-reference-remove"]')[1]);api.saveEdit(f);assert.equal(api.state().tasks.at(-1).references.length,1);assert.equal(api.state().tasks.at(-1).references[0].id,saved.references[0].id);await settle();
 const backup=api.parseBackup(api.payload(api.state()));assert.equal(backup.tasks.at(-1).references[0].url,saved.references[0].url);const report=window.WorkHubReports.build(api.state(),{asOf:'2026-10-26'}).sheets.find(s=>s.name==='Tasks');assert.ok(report.rows.some(row=>row.values.includes('Company Alpha')&&row.values.some(v=>String(v).includes('https://example.com/notes'))));
 const reopened=await app(t,{remote:copy(db.row),login:false});await reopened.api.loadCloud(sessionUser);assert.equal(reopened.api.state().tasks.at(-1).companyId,'task-company-a');assert.equal(reopened.api.state().tasks.at(-1).references[0].url,saved.references[0].url);
});
test('Task references: web-only validation rejects unsafe or incomplete links and oversized collections without writes',async t=>{
 const {api,document,db}=await app(t);api.editRecord('tasks');const f=document.getElementById('editForm');fill(f,{task:'Safe links',referenceLabel:'Label only'});assert.throws(()=>api.saveEdit(f),/http or https/);assert.equal(api.state().tasks.length,0);
 for(const url of ['javascript:alert(1)','data:text/html,test','file:///secret','https://','https://example.com/ bad','https://example.com/\nunsafe']){f.elements.namedItem('referenceUrl').value=url;if(url.includes('\n'))continue;assert.throws(()=>api.saveEdit(f),/http or https/);}
 fill(f,{referenceLabel:'',referenceUrl:''});api.saveEdit(f);await settle();assert.equal(api.state().tasks[0].references.length,0);const before=api.payload(api.state()),calls=db.calls.length;
 const bad=copy(api.state());bad.tasks[0].references=[{id:'r',label:'',url:'javascript:alert(1)'}];assert.throws(()=>api.validate(bad),/http or https/);bad.tasks[0].references=Array.from({length:21},(_,i)=>({id:'r'+i,label:'',url:'https://example.com'}));assert.throws(()=>api.validate(bad),/20 website/);assert.equal(api.payload(api.state()).split('"data":')[1],before.split('"data":')[1]);assert.equal(db.calls.length,calls);
});
test('Task companies: deleting company or project unlinks only company assignment and preserves task references',async t=>{
 const ctx=await app(t),{api,document}=ctx,pid=taskCompanyFixture(api);let f=chooseTaskProject(ctx,pid,'task-company-a');fill(f,{referenceUrl:'https://example.com/evidence'});api.saveEdit(f);const id=api.state().tasks.at(-1).id;
 await api.action({dataset:{action:'delete-company',id:'task-company-a'}});let task=api.state().tasks.find(t=>t.id===id);assert.equal(task.companyId,'');assert.equal(task.taskType,'Project');assert.equal(task.references.length,1);api.validate(api.state());
 api.editRecord('tasks',id);f=document.getElementById('editForm');f.elements.namedItem('companyId').value='task-company-b';api.saveEdit(f);await api.action({dataset:{action:'delete-project',id:pid}});task=api.state().tasks.find(t=>t.id===id);assert.equal(task.taskType,'Custom');assert.equal(task.companyId,'');assert.equal(task.references[0].url,'https://example.com/evidence');api.validate(api.state());
});
test('Task parent companies: only matching maintained project items can be selected or saved',async t=>{
 const ctx=await app(t),{api,document,window,db}=ctx,project=taskCompanyFixture(api);
 const make=(title,projectId,companyId)=>{
  api.editRecord('specs');const f=document.getElementById('editForm');
  f.elements.projectId.value=projectId;f.elements.projectId.dispatchEvent(new window.Event('change',{bubbles:true}));
  fill(f,{description:title,companyId});api.saveEdit(f);return api.state().specs.at(-1).id;
 };
 const alpha=make('Stock interface',project,'task-company-a');
 const beta=make('Stock interface',project,'task-company-b');
 const general=make('Project-wide review',project,'');
 const other=make('Other company item','task-other-project','task-company-other');
 let f=chooseTaskProject(ctx,project,'task-company-a');
 const change=(name,value)=>{f.elements[name].value=value;f.elements[name].dispatchEvent(new window.Event('change',{bubbles:true}));};
 const options=()=>[...f.elements.projectItemChoice.options].map(o=>o.value);
 change('companyId','task-company-a');
 assert.deepEqual(options(),['','item:'+alpha]);
 change('projectItemChoice','item:'+alpha);fill(f,{trNumber:'00123',remarks:'Keep this draft'});
 change('companyId','task-company-b');
 assert.deepEqual(options(),['','item:'+beta]);assert.equal(f.elements.projectItemChoice.value,'');
 assert.equal(f.elements.remarks.value,'Keep this draft');assert.equal(f.elements.trNumber.value,'00123');
 await settle();const writes=db.calls.length;
 f.elements.projectItemChoice.add(new window.Option('Stale choice','item:'+alpha));f.elements.projectItemChoice.value='item:'+alpha;
 assert.throws(()=>api.saveEdit(f),/selected company/);assert.equal(db.calls.length,writes);
 change('companyId','');assert.deepEqual(options(),['','item:'+alpha,'item:'+beta,'item:'+general]);
 change('projectLink','task-other-project');assert.deepEqual(options(),['','item:'+other]);
 change('projectLink',project);change('companyId','task-company-b');change('projectItemChoice','item:'+beta);api.saveEdit(f);
 api.editRecord('tasks',api.state().tasks.at(-1).id);f=document.getElementById('editForm');
 assert.equal(f.elements.projectItemChoice.value,'item:'+beta);
 assert.ok(!options().includes('item:'+alpha));assert.ok(!options().includes('item:'+general));
});

test('Task tracking: settings, transport references and independent task values survive rename, hiding and reload',async t=>{
 const {api,document,window,db}=await app(t);
 const openSettings=async()=>{await api.action(document.querySelector('#settingsMenu [data-action="task-custom-fields"]'));return document.getElementById('taskFieldSettingsForm');};
 const submit=async f=>{submitLocal(window,f);await settle();};
 let settings=await openSettings();
 assert.equal(settings.querySelector('[name="fieldLabel"]').value,'ZTICKET');
 await api.action(settings.querySelector('[data-action="task-field-add"]'));
 let extra=settings.querySelector('[data-task-field-id]:last-child');
 const key=extra.dataset.taskFieldId;
 extra.querySelector('[name="fieldLabel"]').value='Change reference';
 await submit(settings);
 api.editRecord('tasks');let form=document.getElementById('editForm');
 fill(form,{task:'Transport check',trNumber:'D01K900007',trDescription:'Release PO checks\nValidate output','custom-zticket':'000042',['custom-'+key]:'CHG-008'});
 api.saveEdit(form);await settle();
 const task=api.state().tasks.at(-1);
 assert.equal(task.trNumber,'D01K900007');assert.equal(task.customFieldValues.zticket,'000042');
 settings=await openSettings();
 const row=settings.querySelector('[data-task-field-id="'+key+'"]');row.querySelector('[name="fieldLabel"]').value='Change request';
 settings.querySelector('[data-task-field-id="zticket"] [name="fieldVisible"]').checked=false;
 await submit(settings);
 api.editRecord('tasks',task.id);form=document.getElementById('editForm');
 assert.equal(form.elements.namedItem('custom-zticket'),null);
 assert.equal(form.elements.namedItem('custom-'+key).value,'CHG-008');
 assert.equal(form.elements.namedItem('trDescription').value,'Release PO checks\nValidate output');
 form.elements.trDescription.value='';api.saveEdit(form);await settle();
 const reopened=await app(t,{remote:copy(db.row),login:false});await reopened.api.loadCloud(sessionUser);
 await reopened.api.hub.handle({dataset:{hub:'task-detail',id:task.id}});
 const detail=reopened.document.querySelector('.hub-detail').textContent;
 assert.match(detail,/ZTICKET000042/);assert.match(detail,/Change requestCHG-008/);assert.match(detail,/D01K900007/);
 assert.equal(reopened.api.state().tasks[0].trDescription,undefined);
 reopened.api.editRecord('tasks');form=reopened.document.getElementById('editForm');
 assert.equal(form.elements.trNumber.value,'');assert.equal(form.elements.namedItem('custom-'+key).value,'');
 settings=await openSettings();
 settings.querySelector('[data-task-field-id="zticket"] [name="fieldVisible"]').checked=true;
 await submit(settings);
 api.editRecord('tasks',task.id);assert.equal(document.getElementById('editForm').elements.namedItem('custom-zticket').value,'000042');
});

test('Task companies: older backups gain active companies and empty optional task fields, malformed scopes remain rejected',async t=>{
 const ctx=await app(t),{api}=ctx,pid=taskCompanyFixture(api);api.saveEdit(chooseTaskProject(ctx,pid,'task-company-a'));const legacy=copy(api.state());delete legacy.tasks[0].companyId;delete legacy.tasks[0].references;delete legacy.projectCompanies[0].active;const restored=api.parseBackup(api.payload(legacy));assert.equal(restored.projectCompanies[0].active,true);assert.equal(restored.tasks[0].companyId,'');assert.deepEqual(copy(restored.tasks[0].references),[]);
 restored.tasks[0].companyId='task-company-other';assert.throws(()=>api.validate(restored),/linked project/);restored.tasks[0].companyId='';restored.projectCompanies[0].active='No';assert.throws(()=>api.validate(restored),/company details/);
});

async function companyValidationWorkspace(ctx) {

 const {api,document,window}=ctx,pid=taskCompanyFixture(api),ui=api.hub.validator;
 api.showTab('validator');await ui.handle({dataset:{val:'example'}});
 let f=document.getElementById('valMetaForm');f.elements.namedItem('projectId').value=pid;f.elements.namedItem('projectId').dispatchEvent(new window.Event('change',{bubbles:true}));await settle();
 await ui.handle({dataset:{val:'mode',mode:'rules'}});
 f=document.getElementById('valRuleForm');f.elements.namedItem('companyScope').value='selected';f.elements.namedItem('companyScope').dispatchEvent(new window.Event('change',{bubbles:true}));await settle();
 f=document.getElementById('valRuleForm');f.querySelector('[name="ruleCompany"][value="task-company-a"]').checked=true;
 assert.equal(ui.saveDraft(),true);await settle();return {ui,pid};
}
function validationCompany(ctx,id) {
 const el=ctx.document.querySelector('[name="validationCompany"]');el.value=id;el.dispatchEvent(new ctx.window.Event('change',{bubbles:true}));
}
test('Validation company: conditions, corrections and run summaries use the selected company without saving upload rows',async t=>{
 const ctx=await app(t),{api,document,window,db}=ctx,{ui,pid}=await companyValidationWorkspace(ctx);
 const choices=[...document.querySelectorAll('[name="ruleCompany"]')].map(el=>el.value);assert.deepEqual(choices,['task-company-a','task-company-b']);
 ui.loadSample();await assert.rejects(ui.run(),/Choose an active company/);
 assert.deepEqual([...document.querySelector('[name="validationCompany"]').options].map(o=>o.value),['','task-company-a','task-company-b']);
 validationCompany(ctx,'task-company-a');window.setTimeout=(callback,delay)=>{if(delay===50)queueMicrotask(callback);return 0;};await ui.run();await settle();
 assert.equal(ui.snapshot().result.errors,3);assert.equal(ui.snapshot().result.context.companyName,'Company Alpha');assert.match(document.querySelector('.val-run-scope').textContent,/Results for Company Alpha/);
 validationCompany(ctx,'task-company-b');await settle();assert.equal(ui.snapshot().result,null);assert.equal(document.querySelector('[data-val="report"]').disabled,true);
 await ui.run();await settle();assert.equal(ui.snapshot().result.errors,2);assert.equal(ui.snapshot().result.context.projectId,pid);assert.equal(api.state().workhub.validator.runs[0].context.companyName,'Company Beta');
 assert.equal(JSON.stringify(db.row).includes('REQ-002'),false);assert.equal(api.parseBackup(api.payload(api.state())).workhub.validator.templates[0].rules[0].companies[0].id,'task-company-a');
});
test('Validation company: saved project links and frozen condition scopes reopen on another device',async t=>{
 const ctx=await app(t),{api,db}=ctx,{ui,pid}=await companyValidationWorkspace(ctx);ui.publish();await settle();
 const frozen=copy(api.state().workhub.validator.templates[0].releases[0]);assert.equal(frozen.schema.projectId,pid);assert.equal(frozen.schema.rules[0].companies[0].name,'Company Alpha');
 const next=await app(t,{remote:copy(db.row),login:false});await next.api.loadCloud(sessionUser);next.api.showTab('validator');await next.api.hub.validator.handle({dataset:{val:'mode',mode:'check'}});
 assert.equal(next.document.querySelectorAll('[name="validationCompany"] option').length,3);assert.equal(next.api.hub.validator.snapshot().draft.projectId,pid);
 api.validate(api.state());assert.deepEqual(copy(api.state().workhub.validator.templates[0].releases[0]),frozen);
});
test('Validation company: changing projects pauses company conditions, preserves shared rules and respects cancellation',async t=>{
 const ctx=await app(t),{document,window}=ctx,{ui,pid}=await companyValidationWorkspace(ctx);
 await ui.handle({dataset:{val:'mode',mode:'columns'}});window.confirm=()=>false;
 let el=document.querySelector('#valMetaForm [name="projectId"]');el.value='task-other-project';el.dispatchEvent(new window.Event('change',{bubbles:true}));await settle();assert.equal(el.value,pid);assert.equal(ui.snapshot().draft.rules[0].enabled,true);
 window.confirm=()=>true;el.value='task-other-project';el.dispatchEvent(new window.Event('change',{bubbles:true}));await settle();
 const draft=ui.snapshot().draft;assert.equal(draft.projectId,'task-other-project');assert.equal(draft.rules[0].enabled,false);assert.deepEqual(copy(draft.rules[0].companies),[]);assert.equal(draft.rules[1].enabled,true);assert.equal(ui.saveDraft(),true);
});
test('Validation company: changing company cancels a pending run and account changes clear company context',async t=>{
 const ctx=await app(t),{api,document,window}=ctx,{ui}=await companyValidationWorkspace(ctx);ui.loadSample();validationCompany(ctx,'task-company-a');await settle();
 let finish;window.setTimeout=(callback,delay)=>{if(delay===50)finish=callback;return 0;};const pending=ui.run();validationCompany(ctx,'task-company-b');await settle();finish();await pending;
 assert.equal(ui.snapshot().result,null);assert.equal(api.state().workhub.validator.runs.length,0);
 api.cloud.user=null;api.cloud.ready=false;api.showTab('home');assert.equal(ui.snapshot().runCompanyId,'');assert.equal(ui.snapshot().draft,null);
});
test('Validation company: inactive companies cannot be used for a new run while saved condition assignments remain intact',async t=>{
 const ctx=await app(t),{api}=ctx,{ui}=await companyValidationWorkspace(ctx);ui.loadSample();validationCompany(ctx,'task-company-a');
 api.mutate(d=>{d.projectCompanies.find(c=>c.id==='task-company-a').active=false;});await settle();
 await assert.rejects(ui.run(),/active company/);assert.equal(api.state().workhub.validator.templates[0].rules[0].companies[0].id,'task-company-a');api.validate(api.state());
});

test('Validation copying: whole templates copy across projects with new company assignments and independent saved definitions',async t=>{
 const ctx=await app(t),{api,document,window}=ctx,{ui}=await companyValidationWorkspace(ctx);ui.publish();await settle();
 const source=copy(api.state().workhub.validator.templates[0]);await ui.handle({dataset:{val:'copy-template'}});
 let f=document.getElementById('valCopyForm');f.elements.namedItem('copyName').value='Other project checks';f.elements.namedItem('copyProject').value='task-other-project';f.elements.namedItem('copyProject').dispatchEvent(new window.Event('change',{bubbles:true}));await settle();
 f=document.getElementById('valCopyForm');assert.equal(f.elements.namedItem('copyName').value,'Other project checks');assert.deepEqual([...f.querySelectorAll('[name="copyCompany"]')].map(el=>el.value),['task-company-other']);f.querySelector('[name="copyCompany"]').checked=true;f.dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));await settle();
 const next=ui.snapshot().draft;assert.equal(next.projectId,'task-other-project');assert.notEqual(next.id,source.id);assert.equal(next.releases.length,0);assert.ok(next.rules.every(r=>r.companies[0].id==='task-company-other'));assert.equal(ui.saveDraft(),true);await settle();
 assert.equal(api.state().workhub.validator.templates.length,2);assert.deepEqual(copy(api.state().workhub.validator.templates[0]),source);
});
test('Validation copying: source company filter and selected conditions copy independently to a destination company',async t=>{
 const ctx=await app(t),{api,document,window}=ctx,{ui}=await companyValidationWorkspace(ctx),source=copy(api.state().workhub.validator.templates[0]);
 await ui.handle({dataset:{val:'copy-conditions'}});let f=document.getElementById('valCopyForm');f.elements.namedItem('copySourceCompany').value='task-company-a';f.elements.namedItem('copySourceCompany').dispatchEvent(new window.Event('change',{bubbles:true}));await settle();
 f=document.getElementById('valCopyForm');const rules=[...f.querySelectorAll('[name="copyRule"]')];for(const el of rules)el.checked=el.value===source.rules[0].id;
 f.querySelector('[name="copyCompany"][value="task-company-b"]').checked=true;f.dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));await settle();
 const next=ui.snapshot().draft;assert.equal(next.rules.length,4);assert.notEqual(next.rules[3].id,source.rules[0].id);assert.equal(next.rules[3].companies[0].id,'task-company-b');assert.equal(next.rules[0].companies[0].id,'task-company-a');assert.equal(ui.saveDraft(),true);
});
test('Validation issues: attention links jump across pages, show the exact value and focus the editable error cell',async t=>{
 const {api,document,window}=await app(t),ui=api.hub.validator;api.showTab('validator');await ui.handle({dataset:{val:'example'}});ui.saveDraft();
 const data=['Request ID,Request type,Owner,Amount,Start date,End date',...Array.from({length:31},(_,i)=>['REQ-'+i,'Standard','Aisha',i===30?'wrong <img src=x>':'25','2026-10-20','2026-10-21'].join(','))].join('\n');
 await ui.loadFile({name:'issues.csv',size:data.length,text:async()=>data});window.setTimeout=(callback,delay)=>{if(delay===50)queueMicrotask(callback);return 0;};await ui.run();await settle();
 assert.equal(ui.snapshot().result.errors,1);await ui.handle({dataset:{val:'filter',filter:'passed'}});const issue=document.querySelector('[data-val="issue"][data-index="30"]');assert.match(issue.textContent,/wrong <img src=x>/);await ui.handle(issue);
 const cell=document.querySelector('[data-cell="30"][data-field="AMOUNT"]');assert.equal(document.activeElement,cell);assert.equal(cell.selectionEnd,cell.value.length);assert.match(document.getElementById('valSelectedIssue').textContent,/Row 32 · Amount/);assert.equal(document.querySelector('#valSelectedIssue pre').textContent,'wrong <img src=x>');assert.equal(document.querySelector('#valSelectedIssue img'),null);assert.ok(cell.closest('td').classList.contains('val-target-cell'));
 cell.value='25';cell.dispatchEvent(new window.Event('change',{bubbles:true}));await settle();assert.equal(document.getElementById('valSelectedIssue'),null);await ui.run();assert.equal(ui.snapshot().result.errors,0);
});

test('startup theme: reload uses the saved Studio palette rather than an unsaved preview and updates from verified remote preferences',async t=>{
 const h=await app(t),{api,document,window,db}=h;api.hub.setTool('theme');api.showTab('studio');
 let form=document.getElementById('hubTheme');fill(form,{theme:'forest',font:'serif',radius:'24',background:'petals'});api.hub.submit(form);await settle();
 document.querySelector('[data-theme-choice="rose"]').click();await settle();assert.equal(document.body.dataset.hubTheme,'rose');assert.equal(api.state().workhub.preferences.theme,'forest');
 const storage=Object.fromEntries(Array.from({length:window.localStorage.length},(_,i)=>{const key=window.localStorage.key(i);return[key,window.localStorage.getItem(key)];}));
 storage['mm-tracker.auth.v1:aaotojqkiewbhtnrlcur']=JSON.stringify({user:{id:api.cloud.user.id}});
 let resolveSession,resolveRow;const pendingSession=new Promise(resolve=>resolveSession=resolve),pendingRow=new Promise(resolve=>resolveRow=resolve);
 const reloaded=await app(t,{login:false,storage,sessionLookup:()=>pendingSession,read:()=>pendingRow}),root=reloaded.document.documentElement;
 assert.equal(root.dataset.startupTheme,'forest');assert.equal(root.style.getPropertyValue('--startup-page'),'#f2f6ef');assert.equal(root.style.getPropertyValue('--startup-font'),'Georgia,serif');
 resolveSession({data:{session:{user:{id:api.cloud.user.id}}},error:null});await settle();assert.equal(root.dataset.startupTheme,'forest');
 const row=copy(db.row);row.document.data.workhub.preferences.theme='lagoon';resolveRow({data:row,error:null});await settle();
 assert.equal(reloaded.document.body.dataset.hubTheme,'lagoon');assert.equal(root.dataset.startupTheme,'lagoon');assert.equal(root.style.getPropertyValue('--startup-page'),'#eef8f7');assert.equal(root.hasAttribute('data-workhub-startup'),false);assert.equal(reloaded.db.calls.length,0);
});

test('Workspace redesign: every shell keeps the compact header, original scenery, widget controls and secondary commands without writes',async t=>{
 const ctx=await app(t,{styles:true}),{api,document,window,db}=ctx;api.showTab('home');await settle();
 const view=document.querySelector('.my-day-page'),landscape=view.querySelector('.mv-landscape'),art=landscape.outerHTML,
  widgets=[...view.querySelectorAll('[data-widget]')],world=document.getElementById('hubAtmosphereCard'),worldArt=world.querySelector('svg'),
  header=document.getElementById('hubHeader'),before=copy(api.state()),writes=db.calls.length,ui=api.hub.websiteDesigns;
 assert.equal(world.parentElement.id,'hubSidebar');assert.equal(world.nextElementSibling.className,'hub-side-note');
 assert.ok(document.querySelector('#whWorkspaceTools [data-hub="privacy"]'));
 assert.equal(document.getElementById('focusModeButton').nextElementSibling.id,'breakTerrariumButton');
 ui.open();
 for(const design of Object.keys(window.WorkHubWebsiteDesigns.DESIGNS)){
  const radio=document.querySelector('[name="websiteDesign"][value="'+design+'"]');radio.checked=true;
  radio.dispatchEvent(new window.Event('change',{bubbles:true}));
  assert.equal(window.getComputedStyle(header).minHeight,'62px',design);assert.equal(window.getComputedStyle(header).position,'sticky',design);assert.equal(window.getComputedStyle(header).top,'0px',design);
  assert.equal(document.querySelector('.mv-landscape'),landscape);assert.equal(landscape.outerHTML,art);
  assert.ok(widgets.every(node=>node.isConnected&&node.draggable&&node.querySelector('[data-hub="widget-size"],[data-md="expand"]')));
  assert.equal(document.getElementById('hubAtmosphereCard'),world);assert.equal(world.querySelector('svg'),worldArt);
 }
 ui.close();assert.deepEqual(copy(api.state()),before);assert.equal(db.calls.length,writes);
 world.click();assert.ok(document.getElementById('atmosphereForm'));api.closeModal();
 await atmosphereChoices(ctx,{mode:'off'});assert.equal(window.getComputedStyle(world).display,'none');
 await atmosphereChoices(ctx,{mode:'auto'});assert.notEqual(window.getComputedStyle(world).display,'none');
 assert.equal(world.querySelector('svg'),worldArt);assert.equal(db.calls.length,writes);
});
test('Workspace redesign: Process Hub follows light and dark theme tokens without replacing the canvas, maintained form or playback',async t=>{
 const {api,document,window,db}=await app(t,{styles:true});api.showTab('processhub');
 document.querySelector('[data-rehearsal="new"]').click();await settle();
 const root=document.getElementById('rehearsalRoot'),canvas=document.getElementById('rehearsalBoard'),
  form=document.getElementById('processHubDetails'),field=form.elements.namedItem('name'),
  prefs=api.state().workhub.preferences,original=prefs.theme,model=copy(api.hub.rehearsal.model()),writes=db.calls.length;
 field.value='Unfinished process 001';
 const surfaces=new Set();
 for(const theme of ['forest','dark','ocean','lavender','rose']){
  prefs.theme=theme;api.hub.refreshTheme();
  surfaces.add(document.documentElement.style.getPropertyValue('--hub-surface'));
  assert.equal(window.getComputedStyle(root).getPropertyValue('--ph-signal').trim(),'var(--hub-link)');
  assert.equal(window.getComputedStyle(root).getPropertyValue('--r-ink').trim(),'var(--ph-ink)');
  assert.equal(window.getComputedStyle(root.querySelector('.rehearsal-stage')).colorScheme,document.documentElement.style.colorScheme);
  assert.equal(document.getElementById('rehearsalBoard'),canvas);assert.equal(document.getElementById('processHubDetails'),form);
  assert.equal(field.value,'Unfinished process 001');assert.deepEqual(copy(api.hub.rehearsal.model()),model);
 }
 prefs.theme=original;api.hub.refreshTheme();assert.ok(surfaces.size>=4);assert.equal(db.calls.length,writes);
});
test('live theme: preset preview, save, discard and saved combinations update the whole page without a reload',async t=>{
 const {api,document,window,db}=await app(t,{styles:true});api.hub.setTool('theme');api.showTab('studio');
 const body=document.body,header=document.getElementById('hubHeader'),page=document.documentElement;
 document.querySelector('[data-theme-choice="dark"]').click();
 assert.equal(document.body.dataset.hubTheme,'dark');assert.equal(page.style.getPropertyValue('--hub-bg'),'#18232d');assert.equal(page.style.getPropertyValue('--hub-surface'),'#23313d');assert.equal(page.style.colorScheme,'dark');assert.equal(db.calls.length,0);
 document.querySelector('[data-hub="theme-reset-preview"]').click();await settle();assert.equal(document.body.dataset.hubTheme,'ocean');assert.equal(page.style.getPropertyValue('--hub-bg'),'#f8f7f2');assert.equal(page.style.colorScheme,'light');
 document.querySelector('[data-theme-choice="forest"]').click();let form=document.getElementById('hubTheme');api.hub.submit(form);await settle();assert.equal(page.style.getPropertyValue('--hub-bg'),'#f2f6ef');assert.match(document.getElementById('hubThemeStatus').textContent,/Theme saved/);
 document.getElementById('workspacePaletteName').value='Live forest';document.querySelector('[data-hub="palette-save"]').click();await settle();const id=api.state().workhub.preferences.palettes[0].id;
 document.querySelector('[data-theme-choice="rose"]').click();api.hub.submit(document.getElementById('hubTheme'));await settle();assert.equal(page.style.getPropertyValue('--hub-bg'),'#fcf1f5');
 document.getElementById('workspacePalette').value=id;document.querySelector('[data-hub="palette-load"]').click();await settle();assert.equal(document.body.dataset.hubTheme,'custom');assert.equal(page.style.getPropertyValue('--hub-bg'),'#f2f6ef');assert.equal(document.body.style.getPropertyValue('--hub-bg'),'#f2f6ef');assert.equal(db.row.document.data.workhub.preferences.colors.page,'#f2f6ef');
 assert.equal(document.body,body);assert.equal(document.getElementById('hubHeader'),header);api.showTab('tasks');assert.equal(page.style.getPropertyValue('--hub-bg'),'#f2f6ef');
});

test('Schedule task status: each daily allocation follows the clock and never inherits overall task completion',async t=>{
 const {api,document,db}=await app(t),taskId=addMainTask(api,document,'Continue the review tomorrow');await settle();api.openRangeEditor('2026-10-27','09:15',taskId,true);const form=document.getElementById('scheduleForm');fill(form,{endDate:'2026-10-28',endTime:'10:45'});api.saveRange(form);await settle();
 const before=copy(api.state()),writes=db.calls.length,slots=api.state().schedule;assert.equal(slots.length,4);
 for(const slot of slots.filter(s=>s.date==='2026-10-27')){assert.equal(api.scheduleTimeStatus(slot,api.state(),'2026-10-27','09:14'),'Planned');assert.equal(api.scheduleTimeStatus(slot,api.state(),'2026-10-27','09:15'),'Active');assert.equal(api.scheduleTimeStatus(slot,api.state(),'2026-10-27','10:45'),'Actual');assert.equal(api.scheduleTimeStatus(slot,api.state(),'2026-10-28','08:00'),'Actual');}
 for(const slot of slots.filter(s=>s.date==='2026-10-28'))assert.equal(api.scheduleTimeStatus(slot,api.state(),'2026-10-27','23:59'),'Planned');assert.deepEqual(copy(api.state()),before);assert.equal(db.calls.length,writes);
 for(const status of ['done','doing']){api.hub.moveTask(taskId,status);await settle();for(const slot of api.state().schedule)assert.equal(api.scheduleTimeStatus(slot,api.state(),'2026-10-28','17:00'),'Actual');}assert.deepEqual(copy(api.state().schedule),copy(slots));
 const d=copy(api.state()),past={date:'2026-10-27',time:'15:00',endTime:'16:00',bookingId:'',planId:'',kind:'custom',linkId:''};assert.equal(api.scheduleTimeStatus(past,d,'2026-10-28','17:00'),'Actual');assert.equal(api.scheduleTimeStatus({...past,kind:'task',linkId:'missing-task'},d,'2026-10-28','17:00'),'Actual');assert.equal(api.scheduleTimeStatus({...past,sessionId:'recorded-work'},d,'2026-10-28','17:00'),'Actual');assert.equal(api.scheduleTimeStatus({...past,kind:'annual-leave',leave:{status:'Approved'}},d,'2026-10-28','17:00'),'Approved');
});

test('Schedule task status: calendar, agenda, details and time grid share automatic daily execution',async t=>{
 const {api,document,window,db}=await app(t),clock=executionClock(window,'2026-10-27T09:14:00+08:00');const taskId=addMainTask(api,document,'Review draft over two days');await settle();api.openRangeEditor('2026-10-27','09:15',taskId,true);let form=document.getElementById('scheduleForm');fill(form,{endTime:'10:45'});api.saveRange(form);await settle();api.setMonth('2026-10');api.showTab('schedule');const cards=()=>[...document.querySelectorAll('.workhub-booking[data-date="2026-10-27"]')];assert.ok(cards().every(c=>c.querySelector('.slot-state').textContent==='Planned'));const existing=cards()[0],before=copy(api.state()),writes=db.calls.length;
 for(const [instant,status]of [['2026-10-27T09:15:00+08:00','Active'],['2026-10-27T10:45:00+08:00','Actual'],['2026-10-28T17:00:00+08:00','Actual']]){clock(instant);api.reviewPastPlans();assert.equal(cards()[0],existing);assert.ok(cards().every(c=>c.querySelector('.slot-state').textContent===status));}
 assert.deepEqual(copy(api.state()),before);assert.equal(db.calls.length,writes);api.viewBooking('2026-10-27','09:15');assert.match(document.querySelector('.booking-view-hero').textContent,/Actual/);api.closeModal();await api.action(document.querySelector('[data-action="schedule-layout"][data-layout="grid"]'));assert.ok(cards().every(c=>c.querySelector('.slot-state').textContent==='Actual'));api.hub.moveTask(taskId,'done');await settle();assert.ok(cards().every(c=>c.querySelector('.slot-state').textContent==='Actual'));
});

test('Schedule activity progress: custom bookings upgrade without manual statuses and retain historical saved fields through edits and reload',async t=>{
 const {api,document,db}=await app(t);api.openRangeEditor('2026-10-27','09:15','',true);let form=document.getElementById('scheduleForm');assert.equal(form.elements.status,undefined);fill(form,{text:'Continue personal planning tomorrow',endDate:'2026-10-28',endTime:'10:45'});api.saveRange(form);await settle();const bookingId=api.state().schedule[0].bookingId;assert.equal(api.state().schedule.length,4);
 api.mutate(d=>{for(const slot of d.schedule)slot.status='On Hold';});await settle();api.openRangeEditor('2026-10-27','09:15');form=document.getElementById('scheduleForm');assert.equal(form.elements.status,undefined);form.elements.text.value='Retained historical state';api.saveRange(form);await settle();assert.ok(api.state().schedule.every(s=>s.bookingId===bookingId&&s.status==='On Hold'));for(const slot of api.state().schedule)assert.equal(api.scheduleTimeStatus(slot,api.state(),'2026-10-30','17:00'),'Actual');
 const before=copy(api.state());api.validate(api.state());assert.deepEqual(copy(api.parseBackup(api.payload(api.state()))),before);const reload=await app(t,{remote:db.row});await reload.api.loadCloud(sessionUser);assert.ok(reload.api.state().schedule.every(s=>s.status==='On Hold'));assert.equal(api.scheduleTimeStatus({...api.state().schedule[0],sessionId:'saved-work'},api.state(),'2026-10-30','17:00'),'Actual');
});

test('Schedule activity progress: project and custom activity outcomes follow time without completion prompts or project-progress changes',async t=>{
 const {api,document,window}=await app(t),clock=executionClock(window,'2026-10-27T09:00:00+08:00');api.editPlan('','2026-10-27');let form=document.getElementById('planForm');fill(form,{title:'Continue project work',activity:api.state().lists.projectActivities[0],location:api.state().lists.workLocations[0],time:'10:00',endTime:'11:00'});assert.equal(form.elements.status.type,'hidden');api.savePlan(form);await settle();const planId=api.state().projectPlans[0].id;
 api.openRangeEditor('2026-10-27','12:00','',true);form=document.getElementById('scheduleForm');fill(form,{text:'Continue custom work',endTime:'13:00'});api.saveRange(form);await settle();api.setMonth('2026-10');api.showTab('schedule');const cards=()=>[...document.querySelectorAll('.workhub-booking[data-date="2026-10-27"]')];assert.ok(cards().every(c=>c.querySelector('.slot-state').textContent==='Planned'));
 clock('2026-10-28T17:00:00+08:00');api.reviewPastPlans();assert.equal(document.getElementById('modal').open,false);assert.ok(cards().every(c=>c.querySelector('.slot-state').textContent==='Actual'));assert.equal(api.state().projectPlans[0].status,'Planned');
 for(const time of ['10:00','12:00']){api.viewBooking('2026-10-27',time);assert.match(document.querySelector('.booking-view-hero').textContent,/Actual/);api.closeModal();}
 await api.action(document.querySelector('[data-action="schedule-layout"][data-layout="grid"]'));assert.ok(cards().every(c=>c.querySelector('.slot-state').textContent==='Actual'));api.showTab('specs');await api.action({dataset:{action:'project-view',view:'calendar'}});assert.match(document.querySelector('[data-action="view-plan"][data-id="'+planId+'"]').textContent,/Actual/);api.validate(api.state());
});

function executionClock(window,instant='2026-10-28T08:59:00+08:00'){
 const Real=window.Date;let at=Real.parse(instant);window.Date=class extends Real{constructor(...args){super(...(args.length?args:[at]));}static now(){return at;}};return instant=>{at=Real.parse(instant);};
}

test('Automatic day schedule: clock-based execution stays independent of tasks, tickets and projects across all calendar views without saves',async t=>{
 const {api,document,window,db}=await app(t),clock=executionClock(window);const id=addMainTask(api,document,'Continue tomorrow');await settle();api.openRangeEditor('2026-10-28','09:00',id,true);let f=document.getElementById('scheduleForm');fill(f,{endTime:'12:00'});api.saveRange(f);await settle();api.setMonth('2026-10');api.showTab('schedule');
 const slot=api.state().schedule[0],cards=()=>[...document.querySelectorAll('.workhub-booking[data-date="2026-10-28"]')];assert.equal(api.scheduleTimeStatus(slot),'Planned');const before=copy(api.state()),calls=db.calls.length;
 clock('2026-10-28T09:00:00+08:00');api.reviewPastPlans();assert.equal(api.scheduleTimeStatus(slot),'Active');assert.ok(cards().every(c=>c.querySelector('.slot-state').textContent==='Active'));
 clock('2026-10-28T12:00:00+08:00');api.reviewPastPlans();assert.equal(api.scheduleTimeStatus(slot),'Actual');assert.ok(cards().every(c=>c.querySelector('.slot-state').textContent==='Actual'));assert.equal(api.state().tasks[0].done,false);assert.equal(db.calls.length,calls);assert.deepEqual(copy(api.state()),before);assert.equal(document.getElementById('modal').open,false);
 api.hub.moveTask(id,'done');await settle();assert.equal(api.scheduleTimeStatus(api.state().schedule[0]),'Actual');api.hub.moveTask(id,'doing');await settle();assert.equal(api.scheduleTimeStatus(api.state().schedule[0]),'Actual');
 api.viewBooking('2026-10-28','09:00');assert.match(document.querySelector('.day-booking-execution').textContent,/Actual.*From plan/);api.closeModal();await api.action(document.querySelector('[data-action="schedule-layout"][data-layout="grid"]'));assert.ok(cards().every(c=>c.querySelector('.slot-state').textContent==='Actual'));assert.ok(document.querySelector('[data-day-execution]'));api.openRangeEditor('2026-10-28','09:00');assert.equal(document.querySelector('#scheduleForm select[name="status"]'),null);
});
test('Automatic day schedule: an unlisted interruption pauses and resumes the plan, saves actual work alongside it and preserves history on deletion and cloud reload',async t=>{
 const {api,document,window,db}=await app(t),clock=executionClock(window),id=addMainTask(api,document,'Planned A');await settle();api.openRangeEditor('2026-10-28','09:00',id,true);let f=document.getElementById('scheduleForm');fill(f,{endTime:'12:00'});api.saveRange(f);await settle();api.showTab('schedule');const original=copy(api.state().schedule);
 clock('2026-10-28T10:00:00+08:00');api.hub.startTimer({kind:'ticket',captureMode:'unlisted',title:'Urgent unmaintained ticket',unlistedName:'INV-NEW',companyHint:'Company B',reference:'INC-42'});assert.equal(api.scheduleTimeStatus(api.state().schedule[0]),'Paused');assert.equal(document.querySelector('[data-actual-id]').querySelector('.day-status').textContent,'Active');
 clock('2026-10-28T10:30:00+08:00');api.hub.finishTimer();await settle();assert.equal(api.hub.timer(),null);assert.equal(api.state().workhub.sessions.length,1);assert.equal(api.state().workhub.sessions[0].seconds,1800);assert.equal(api.state().workhub.sessions[0].scheduled,true);assert.deepEqual(copy(api.state().schedule),original);assert.equal(api.scheduleTimeStatus(api.state().schedule[0]),'Active');
 clock('2026-10-28T12:00:00+08:00');api.reviewPastPlans();assert.equal(api.scheduleTimeStatus(api.state().schedule[0]),'Partial');assert.match(document.querySelector('[data-day-execution]').textContent,/30m tracked/);assert.equal(api.state().tasks[0].done,false);const session=copy(api.state().workhub.sessions[0]);
 await api.hub.handle({dataset:{hub:'session-delete',id:session.id}});await settle();assert.equal(api.state().workhub.sessions.length,0);assert.equal(api.state().workhub.daySchedule.retained.length,1);assert.equal(api.scheduleTimeStatus(api.state().schedule[0]),'Partial');
 const reopened=await app(t,{remote:copy(db.row),login:false});await reopened.api.loadCloud(sessionUser);assert.equal(reopened.window.WorkHubScheduleEngine.describe(reopened.api.state(),reopened.api.state().schedule[0],Date.parse('2026-10-28T12:00:00+08:00')).status,'Partial');assert.equal(reopened.window.WorkHubScheduleEngine.day(reopened.api.state(),'2026-10-28').length,1);api.validate(api.state());assert.deepEqual(copy(api.parseBackup(api.payload(api.state()))),copy(api.state()));
});
test('Automatic day schedule: Switch work validates the next record before saving and never runs two timers or double-counts actual time',async t=>{
 const {api,window,document}=await app(t),clock=executionClock(window,'2026-10-28T09:00:00+08:00');api.hub.startTimer({kind:'project',linkId:api.state().activeProjectId,title:'Project A'});const first=api.hub.timer().id;
 clock('2026-10-28T10:00:00+08:00');assert.throws(()=>api.hub.startTimer({kind:'ticket',linkId:'missing'},true),/valid activity/);assert.equal(api.hub.timer().id,first);assert.ok(api.hub.timer().runningSince);assert.equal(api.state().workhub.sessions.length,0);
 await api.hub.handle({dataset:{hub:'timer-switch'}});let f=document.getElementById('hubTimerStart');assert.equal(f.dataset.switch,'true');f.elements.kind.value='project';f.elements.kind.dispatchEvent(new window.Event('change',{bubbles:true}));f.elements.captureMode.value='unlisted';f.elements.captureMode.dispatchEvent(new window.Event('change',{bubbles:true}));fill(f,{title:'Urgent new rollout',unlistedName:'Project B',companyHint:'Beta',actualStart:'2026-10-28T10:00'});api.hub.submit(f);await settle();assert.notEqual(api.hub.timer().id,first);assert.equal(api.hub.timer().unlisted,true);assert.equal(api.hub.timer().projectId,'');assert.equal(api.state().workhub.sessions[0].endReason,'switch');assert.equal(api.state().workhub.sessions[0].seconds,3600);
 clock('2026-10-28T11:00:00+08:00');api.hub.finishTimer();await settle();assert.equal(api.state().workhub.sessions.length,2);assert.equal(api.state().workhub.sessions.reduce((n,s)=>n+s.seconds,0),7200);assert.equal(api.hub.timer(),null);assert.equal(api.state().projects.length,1);api.validate(api.state());
});
test('Automatic day schedule: earlier work corrects outcomes, rejects overlapping actuals and preserves escaped unlisted context',async t=>{
 const {api,document,window}=await app(t),clock=executionClock(window,'2026-10-28T17:00:00+08:00');api.openRangeEditor('2026-10-28','09:00','',true);let f=document.getElementById('scheduleForm');fill(f,{text:'Original plan',endTime:'12:00'});api.saveRange(f);await settle();api.showTab('schedule');
 api.hub.workSchedule.recordEarlier({kind:'project',title:'<script>urgent</script>',unlistedName:'<b>Later project</b>',companyHint:'Beta',start:'2026-10-28T09:00',end:'2026-10-28T12:00'});await settle();assert.equal(api.scheduleTimeStatus(api.state().schedule[0]),'Changed');assert.equal(document.querySelector('.day-actual-row script'),null);assert.match(document.querySelector('.day-actual-row').textContent,/<script>urgent<\/script>/);assert.equal(api.state().projects.length,1);
 assert.throws(()=>api.hub.workSchedule.recordEarlier({kind:'custom',title:'Overlap',start:'2026-10-28T10:00',end:'2026-10-28T11:00'}),/overlaps/);assert.equal(api.state().workhub.sessions.length,1);assert.throws(()=>api.hub.workSchedule.recordEarlier({kind:'custom',title:'Future',start:'2026-10-28T17:00',end:'2026-10-28T18:00'}),/past start/);
});
test('Automatic day schedule: unlisted project work links to maintained companies without changing historical outcomes or the current project',async t=>{
 const {api,document,window}=await app(t),clock=executionClock(window,'2026-10-28T17:00:00+08:00');api.hub.workSchedule.recordEarlier({kind:'project',title:'Urgent launch review',unlistedName:'New rollout',companyHint:'Beta',start:'2026-10-28T10:00',end:'2026-10-28T11:00'});await settle();const sessionId=api.state().workhub.sessions[0].id,current=api.state().activeProjectId;api.showTab('schedule');
 document.querySelector('[data-work-schedule="link"]').click();await settle();document.querySelector('[data-work-schedule="create"]').click();await settle();let f=document.getElementById('projectForm');assert.equal(f.elements.name.value,'New rollout');assert.equal(f.elements.makeActive.checked,false);fill(f,{code:'NEW-01'});api.saveProject(f);await settle();const linked=api.state().workhub.sessions[0],projectId=api.state().projects.find(p=>p.name==='New rollout').id;
 assert.equal(linked.id,sessionId);assert.equal(linked.projectId,projectId);assert.equal(linked.chargeCode,'NEW-01');assert.equal(linked.start,'2026-10-28T02:00:00.000Z');assert.equal(api.state().activeProjectId,current);assert.equal(api.state().workhub.sessions.length,1);assert.equal(linked.captureIdentity.projectId,'');assert.equal(api.state().projects.find(p=>p.id===projectId).phase,api.state().lists.projectPhases[0]);
 await api.action({dataset:{action:'activate-project',id:projectId,return:'manager'}});await settle();api.closeModal();api.showTab('specs');assert.match(document.getElementById('dayProjectWork').textContent,/Urgent launch review/);assert.equal(document.getElementById('dashboardProject').getAttribute('aria-label'),'Current project');api.validate(api.state());
});
test('Automatic day schedule: moving and cancelling retain original daily plans while new allocations stay planned',async t=>{
 const {api,document,window}=await app(t),clock=executionClock(window,'2026-10-28T08:00:00+08:00');api.openRangeEditor('2026-10-28','09:00','',true);let f=document.getElementById('scheduleForm');fill(f,{text:'Planned work',endTime:'10:00'});api.saveRange(f);await settle();api.openRangeEditor('2026-10-28','09:00');f=document.getElementById('scheduleForm');fill(f,{date:'2026-10-29',endDate:'2026-10-29',time:'10:00',endTime:'11:00'});api.saveRange(f);await settle();assert.equal(api.state().workhub.daySchedule.changes[0].status,'Moved');assert.equal(api.state().workhub.daySchedule.changes[0].entries[0].date,'2026-10-28');assert.equal(api.scheduleTimeStatus(api.state().schedule[0]),'Planned');api.validate(api.state());
});

test('Automatic day schedule: linking uses only the chosen project companies and stale forms cannot save into another account',async t=>{
 const {api,document,window}=await app(t);executionClock(window,'2026-10-28T17:00:00+08:00');api.hub.workSchedule.recordEarlier({kind:'project',title:'Captured company work',companyHint:'Beta',start:'2026-10-28T10:00',end:'2026-10-28T11:00'});await settle();const id=api.state().workhub.sessions[0].id,pid=api.state().activeProjectId;
 api.mutate(d=>{d.projectCompanies.push({id:'work-company',projectId:pid,name:'Beta',role:'',active:true});});await settle();api.showTab('schedule');document.querySelector('[data-work-schedule="link"]').click();await settle();let f=document.getElementById('dayLinkForm');f.elements.linkId.value=pid;f.elements.linkId.dispatchEvent(new window.Event('change',{bubbles:true}));assert.equal(f.elements.companyId.options.length,2);
 const before=copy(api.state().workhub.sessions[0]);assert.throws(()=>api.hub.workSchedule.linkSession(id,pid,'not-this-company'),/active company/);assert.deepEqual(copy(api.state().workhub.sessions[0]),before);
 f.elements.companyId.value='work-company';f.dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));await settle();assert.equal(api.state().workhub.sessions[0].companyId,'work-company');assert.equal(api.state().workhub.sessions.length,1);assert.equal(api.state().workhub.sessions[0].captureIdentity.projectId,'');
 api.hub.timerEditor('project',pid);const stale=document.getElementById('hubTimerStart');api.cloud.user={id:'another-owner'};api.showTab('home');assert.throws(()=>api.hub.submit(stale),/correct account/);assert.equal(api.hub.timer(),null);
});
test('Automatic day schedule: an immediate switch discards only an empty timer and second-precision switch times preserve one running session',async t=>{
 const {api,window}=await app(t),clock=executionClock(window,'2026-10-28T09:00:45.123+08:00');api.hub.startTimer({kind:'custom',title:'Wrong initial type'});api.hub.startTimer({kind:'project',unlisted:true,title:'Correct project',actualStart:'2026-10-28T09:00:45'},true);assert.equal(api.hub.timer().title,'Correct project');assert.equal(api.state().workhub.sessions.length,0);assert.equal(api.hub.timer().started,'2026-10-28T01:00:45.123Z');
 clock('2026-10-28T09:02:45.123+08:00');api.hub.finishTimer();await settle();assert.equal(api.state().workhub.sessions[0].seconds,120);assert.equal(api.hub.timer(),null);api.validate(api.state());
});
test('Automatic day schedule: calendar and project actual cards open recorded intervals without altering the original plan',async t=>{
 const {api,document,window}=await app(t);executionClock(window,'2026-10-28T17:00:00+08:00');api.hub.workSchedule.recordEarlier({kind:'ticket',title:'Unplanned support',reference:'INC-55',start:'2026-10-28T10:00',end:'2026-10-28T11:00'});await settle();api.showTab('schedule');assert.ok(document.querySelector('.day-actual-card'));document.querySelector('.day-actual-card').click();await settle();assert.match(document.getElementById('modalBody').textContent,/Unplanned support/);assert.match(document.getElementById('modalBody').textContent,/Tracked time/);api.closeModal();await api.action(document.querySelector('[data-action="schedule-layout"][data-layout="grid"]'));assert.ok(document.querySelector('.precision-grid .day-actual-card'));assert.equal(api.state().schedule.length,0);
});

test('Automatic day schedule: unlisted ticket creation reuses captured details without completing it or changing earlier work',async t=>{
 const {api,window,document}=await app(t);executionClock(window,'2026-10-28T17:00:00+08:00');api.hub.workSchedule.recordEarlier({kind:'ticket',title:'Review unexpected upload issue',reference:'INC-NEW-88',notes:'Investigated the request',start:'2026-10-28T14:00',end:'2026-10-28T15:00'});await settle();api.showTab('schedule');document.querySelector('[data-work-schedule="link"]').click();await settle();document.querySelector('[data-work-schedule="create"]').click();await settle();const form=document.getElementById('editForm');assert.equal(form.elements.ticket.value,'INC-NEW-88');assert.equal(form.elements.description.value,'Review unexpected upload issue');form.elements.status.value='Pending';api.saveEdit(form);await settle();const s=api.state().workhub.sessions[0];assert.equal(s.linkId,api.state().tickets[0].id);assert.equal(s.captureIdentity.linkId,'');assert.equal(api.state().tickets[0].status,'Pending');assert.equal(s.seconds,3600);assert.equal(api.state().workhub.sessions.length,1);api.validate(api.state());
});

test('Schedule feedback: Done tasks are absent from new selections while saved history remains editable',async t=>{
 const {api,document,window}=await app(t),done=addMainTask(api,document,'Finished task'),open=addMainTask(api,document,'Open task');await settle();api.openRangeEditor('2026-10-27','09:00',done,true);let f=document.getElementById('scheduleForm');fill(f,{endTime:'10:00'});api.saveRange(f);await settle();
 api.mutate(d=>{d.tasks.find(t=>t.id===done).done=true;});await settle();api.openRangeEditor('2026-10-28','09:00',open,true);f=document.getElementById('scheduleForm');assert.equal(f.querySelector('#scheduleLink option[value="'+done+'"]'),null);assert.ok(f.querySelector('#scheduleLink option[value="'+open+'"]'));api.closeModal();
 api.openRangeEditor('2026-10-27','09:00');f=document.getElementById('scheduleForm');assert.equal(f.querySelector('#scheduleLink'),null);assert.match(f.querySelector('.schedule-saved-task').textContent,/Finished task/);assert.equal(f.elements.linkId.value,done);f.elements.text.value='Keep historical notes';api.saveRange(f);await settle();assert.equal(api.state().schedule[0].linkId,done);assert.equal(api.state().tasks.find(t=>t.id===done).done,true);
 api.openRangeEditor('2026-10-29','09:00',open,true);f=document.getElementById('scheduleForm');api.mutate(d=>{d.tasks.find(t=>t.id===open).done=true;});const writes=api.state().schedule.length;assert.throws(()=>api.saveRange(f),/unfinished task/);assert.equal(api.state().schedule.length,writes);
});
test('Schedule feedback: Office instantly hides and disables claims and saving removes hidden mileage without changing previous records',async t=>{
 const ctx=await app(t),{api,document,window}=ctx,site=await claimLocation(ctx);const id=await claimBooking(ctx,site,{date:'2026-10-27'}),before=copy(api.state().schedule);
 api.openRangeEditor('2026-10-27','09:15');let f=document.getElementById('scheduleForm');assert.equal(f.querySelector('[data-claim-visit-fields]').hidden,false);changeBookingField(window,f,'location','Office');assert.equal(f.querySelector('[data-claim-visit-fields]').hidden,true);assert.equal(f.querySelector('[data-claim-visit-fields]').disabled,true);assert.equal(window.WorkHubClaims.read(f,'custom'),null);assert.deepEqual(copy(api.state().schedule),before);
 changeBookingField(window,f,'location','Client site');assert.equal(f.querySelector('[data-claim-visit-fields]').hidden,false);assert.equal(f.elements.travelLocationId.value,site);changeBookingField(window,f,'location','Office');api.saveRange(f);await settle();assert.ok(api.state().schedule.every(s=>s.bookingId===id&&s.travel===null&&s.claimLocationName===''));assert.equal(api.hub.claims.summary().mileageCents,0);
 api.openRangeEditor('2026-10-28','09:00','',true);f=document.getElementById('scheduleForm');changeBookingField(window,f,'kind','project');f=document.getElementById('scheduleForm');changeBookingField(window,f,'location','Office');assert.ok(f.querySelector('[data-claim-visit-fields]').hidden);changeBookingField(window,f,'location','Client site');assert.equal(f.querySelector('[data-claim-visit-fields]').hidden,false);
});
test('Schedule feedback: multiple companies and Select all keep one booking, one duration and one mileage visit',async t=>{
 const ctx=await app(t),{api,document,window,db}=ctx;addCompany(api,document,'Alpha');addCompany(api,document,'Beta');addCompany(api,document,'Retired');await settle();const [alpha,beta,retired]=api.state().projectCompanies,project=api.state().projects[0];api.mutate(d=>{d.projectCompanies.find(c=>c.id===retired.id).active=false;d.projects.push({...copy(project),id:'foreign-project',name:'Foreign project'});d.projectCompanies.push({...copy(alpha),id:'foreign-company',name:'Foreign company',projectId:'foreign-project'});});const site=await claimLocation(ctx);
 api.openRangeEditor('2026-10-27','09:15','',true);let f=document.getElementById('scheduleForm');changeBookingField(window,f,'kind','project');f=document.getElementById('scheduleForm');const original=f;f.querySelector('[data-action="schedule-companies-all"]').click();await settle();assert.equal(document.getElementById('scheduleForm'),original);assert.deepEqual([...f.querySelectorAll('[name="companyChoice"]:checked')].map(c=>c.value),[alpha.id,beta.id]);assert.equal(f.querySelector('[value="'+retired.id+'"]'),null);assert.equal(f.querySelector('[value="foreign-company"]'),null);
 fill(f,{location:'Client site',endTime:'10:45',title:'Joint workshop',text:'Two companies, one session'});changeBookingField(window,f,'travelLocationId',site);api.saveRange(f);await settle();assert.equal(api.state().schedule.length,2);assert.equal(api.state().projectPlans.length,1);assert.equal(new Set(api.state().schedule.map(s=>s.bookingId)).size,1);assert.deepEqual(copy(api.state().schedule[0].companies.map(c=>c.id)),[alpha.id,beta.id]);assert.equal(api.hub.claims.summary().mileage.length,1);assert.equal(api.hub.claims.summary().mileageCents,3250);assert.equal(api.scheduleEntries('2026-10-27')[0].hours,1.5);const report=api.reportModel(api.state(),'2026-10-27'),scheduleReport=report.find(s=>s.name==='Schedule'),planReport=report.find(s=>s.name==='Project plans');assert.equal(scheduleReport.rows[0][scheduleReport.headers.indexOf('Companies')],'Alpha, Beta');assert.equal(planReport.rows[0][planReport.headers.indexOf('Companies')],'Alpha, Beta');
 api.openRangeEditor('2026-10-27','09:15');f=document.getElementById('scheduleForm');assert.equal(f.querySelectorAll('[name="companyChoice"]:checked').length,2);api.closeModal();api.setMonth('2026-10');api.showTab('schedule');assert.match(document.querySelector('.booking-company').textContent,/Alpha, Beta/);assert.deepEqual(copy(api.parseBackup(api.payload(api.state())).schedule[0].companies),copy(api.state().schedule[0].companies));
 api.editPlan(api.state().projectPlans[0].id);f=document.getElementById('planForm');assert.equal(f.querySelectorAll('[name="companyChoice"]:checked').length,2);fill(f,{date:'2026-10-28',endDate:'2026-10-28'});api.savePlan(f);await settle();assert.ok(api.state().schedule.every(s=>s.companies.length===2));assert.equal(api.hub.claims.summary().mileageCents,3250);
 const reopened=await app(t,{remote:copy(db.row),login:false});await reopened.api.loadCloud(sessionUser);assert.equal(reopened.api.state().schedule[0].companies.length,2);api.validate(api.state());
});
test('Schedule feedback: multi-company scope filters project items as a union and clearing keeps typed details',async t=>{
 const ctx=await app(t),{api,document,window}=ctx,{a,b,companyA,companyB}=await companyScheduleFixture(ctx);const f=await projectItemBooking(ctx,a);
 changeBookingField(window,f,'companyId',companyA.id);const beta=f.querySelector('[name="companyChoice"][value="'+companyB.id+'"]');beta.click();assert.deepEqual([...f.elements.itemId.options].map(o=>o.value),['',a.itemId,b.itemId]);assert.equal(f.elements.itemId.value,a.itemId);changeBookingField(window,f,'itemId',b.itemId);api.saveRange(f);await settle();assert.equal(api.state().projectPlans[0].itemId,b.itemId);
 const slot=api.state().schedule[0],engine=window.WorkHubScheduleEngine;assert.equal(engine.matches(slot,{kind:'project',linkId:a.projectId,projectId:a.projectId,companyId:companyB.id},api.state()),true);
 api.openRangeEditor('2026-10-20','09:15');const edit=document.getElementById('scheduleForm');edit.elements.text.value='Typed notes';edit.querySelector('[data-action="schedule-companies-clear"]').click();await settle();assert.equal(edit.elements.text.value,'Typed notes');assert.equal(edit.querySelectorAll('[name="companyChoice"]:checked').length,0);
 const invalid=copy(api.state());invalid.schedule[0].companies.push(copy(invalid.schedule[0].companies[0]));assert.throws(()=>api.validate(invalid),/companies/);
});

test('Validation stable editing: SAP fields, Apply and Save retain the mounted editor and pending values through main application renders',async t=>{
 const {api,window,document,db}=await app(t),E=window.WorkHubValidatorEngine,template=E.example();template.mode='sap';for(const c of template.columns){c.sapType='CHAR';c.sapLength='80';}api.mutate(d=>{d.workhub.validator.templates=[template];});await settle();api.showTab('validator');const ui=api.hub.validator,root=document.querySelector('.validation-studio'),form=document.getElementById('valColumnForm'),type=form.elements.sapType,label=form.elements.label,notes=form.elements.description,advanced=document.querySelector('.val-setup-advanced');advanced.open=true;label.value='My identifier';notes.value='Keep these draft notes';notes.dispatchEvent(new window.Event('input',{bubbles:true}));const calls=db.calls.length;type.focus();changeBookingField(window,form,'sapType','NUMC');await settle();assert.equal(document.querySelector('.validation-studio'),root);assert.equal(document.getElementById('valColumnForm'),form);assert.equal(form.elements.sapType,type);assert.equal(document.activeElement,type);assert.equal(form.elements.label,label);assert.equal(label.value,'My identifier');assert.equal(notes.value,'Keep these draft notes');assert.equal(advanced.open,true);assert.equal(db.calls.length,calls);
 notes.focus();notes.setSelectionRange(5,10);form.dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));await settle();assert.equal(document.getElementById('valColumnForm'),form);assert.equal(document.activeElement,notes);assert.equal(notes.selectionStart,5);assert.equal(advanced.open,true);assert.equal(db.calls.length,calls);
 notes.value='New text while a save completes';notes.dispatchEvent(new window.Event('input',{bubbles:true}));api.mutate(d=>{d.calendarMonth='2026-11';});await settle();assert.equal(document.querySelector('.validation-studio'),root);assert.equal(document.getElementById('valColumnForm'),form);assert.equal(notes.value,'New text while a save completes');assert.equal(advanced.open,true);await ui.handle({dataset:{val:'save'}});await settle();assert.equal(document.querySelector('.validation-studio'),root);assert.equal(document.getElementById('valColumnForm'),form);assert.equal(form.elements.description,notes);assert.equal(api.state().workhub.validator.templates[0].columns[0].description,'New text while a save completes');assert.equal(db.row.document.data.workhub.validator.templates[0].columns[0].label,'My identifier');api.validate(api.state());
});

test('Validation stable editing: draft and published views, company scope and account reset preserve ownership while using incremental updates',async t=>{
 const {api,window,document}=await app(t),E=window.WorkHubValidatorEngine,template=E.example();api.mutate(d=>{d.workhub.validator.templates=[template];});await settle();api.showTab('validator');const ui=api.hub.validator,root=document.querySelector('.validation-studio');await ui.handle({dataset:{val:'publish'}});await settle();assert.equal(document.querySelector('.validation-studio'),root);await ui.handle({dataset:{val:'mode',mode:'check'}});assert.equal(document.querySelector('.validation-studio'),root);const version=document.querySelector('[name="version"]');version.focus();version.value='draft';version.dispatchEvent(new window.Event('change',{bubbles:true}));await settle();assert.equal(document.querySelector('[name="version"]'),version);assert.equal(document.activeElement,version);assert.equal(document.querySelector('.validation-studio'),root);
 const oldOwner=root.dataset.valOwner;api.cloud.user={id:'22222222-2222-4222-8222-222222222222',email:'other@example.com'};api.showTab('validator');assert.equal(document.querySelector('.validation-studio'),null);assert.equal(root.isConnected,false);await api.access.load(api.cloud.user);api.showTab('validator');assert.notEqual(document.querySelector('.validation-studio').dataset.valOwner,oldOwner);
});

test('Notes workspace: private cloud save and backup reopen retain content while Knowledge and editor focus stay intact',async t=>{
 const {api,document,window,db}=await app(t);api.showTab('notes');assert.ok(document.querySelector('.nt-workspace'));assert.ok(document.querySelector('#tabs [data-tab="notes"]'));const notes=api.hub.notes;
 api.mutate(d=>{d.workhub.notes.push({id:'knowledge-kept',title:'Existing reference',body:'Keep this reference',tags:'',tcodes:'',configuration:'',errors:'',testing:'',projectId:'',ticketId:'',itemId:''});});
 notes.open();const title=document.getElementById('ntTitle'),body=document.getElementById('ntBody');title.value='My daily notes';title.dispatchEvent(new window.Event('input',{bubbles:true}));body.value='# A useful thought\n- [ ] Review tomorrow';body.dispatchEvent(new window.Event('input',{bubbles:true}));body.focus();body.setSelectionRange(7,12);assert.equal(notes.flush(),true);await settle();await api.flushCloud();
 assert.equal(document.getElementById('ntBody'),body);assert.equal(document.activeElement,body);assert.equal(body.selectionStart,7);assert.equal(body.selectionEnd,12);const saved=api.state().workhub.notebook.notes[0];assert.equal(saved.title,'My daily notes');assert.equal(db.row.document.data.workhub.notebook.notes[0].body,body.value);assert.equal(api.state().workhub.notes[0].body,'Keep this reference');
 const backup=api.payload(api.state()),restored=api.parseBackup(backup);assert.equal(restored.workhub.notebook.notes[0].body,body.value);api.validate(restored);notes.close();api.showTab('home');assert.ok(document.querySelector('.md-hero-actions [data-nt="new"]'));const before=api.payload(api.state());api.showTab('notes');assert.equal(api.payload(api.state()).split('"data":')[1],before.split('"data":')[1]);
 const second=await app(t,{login:false,remote:{document:JSON.parse(backup),revision:1,mutation_id:'55555555-5555-4555-8555-555555555555'}});await second.api.loadCloud({user:{id:'11111111-1111-4111-8111-111111111111',email:'owner@example.com'}});second.api.showTab('notes');assert.match(second.document.querySelector('.nt-results').textContent,/My daily notes/);
});
test('Notes workspace: notebook creation, company links, pin, trash and restore use the shared account save pipeline',async t=>{
 const {api,document,window}=await app(t);api.showTab('notes');const notes=api.hub.notes;await notes.handle({dataset:{nt:'book-new'}});const form=document.getElementById('ntBookForm');form.elements.name.value='Personal';form.dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));const book=api.state().workhub.notebook.notebooks[0];assert.equal(book.name,'Personal');assert.equal(document.getElementById('ntNotebook').value,book.id);
 api.mutate(d=>{d.projectCompanies.push({id:'note-company',projectId:d.activeProjectId,name:'Company Alpha',role:'',active:true});});notes.open();const title=document.getElementById('ntTitle');title.value='Project meeting';title.dispatchEvent(new window.Event('input',{bubbles:true}));const select=document.getElementById('ntProject');select.value=api.state().activeProjectId;select.dispatchEvent(new window.Event('change',{bubbles:true}));const company=document.querySelector('#ntCompanies input');company.checked=true;company.dispatchEvent(new window.Event('change',{bubbles:true}));assert.equal(notes.flush(),true);const note=api.state().workhub.notebook.notes[0];assert.equal(note.notebookId,book.id);assert.deepEqual([...note.companyIds],['note-company']);notes.close();await notes.handle({dataset:{nt:'pin',id:note.id}});assert.equal(api.state().workhub.notebook.notes[0].pinned,true);notes.open(note.id);await notes.handle({dataset:{nt:'trash'}});assert.equal(api.state().workhub.notebook.notes[0].trashed,true);await notes.handle({dataset:{nt:'filter',filter:'trash'}});assert.match(document.querySelector('.nt-results').textContent,/Project meeting/);await notes.handle({dataset:{nt:'restore',id:note.id}});assert.equal(api.state().workhub.notebook.notes[0].trashed,false);api.validate(api.state());
});
test('Notes workspace: ordinary application renders and account resets preserve or clear editors at the correct boundary',async t=>{
 const {api,document,window}=await app(t);api.showTab('notes');const notes=api.hub.notes;notes.open();const body=document.getElementById('ntBody');body.value='Pending private thought';body.dispatchEvent(new window.Event('input',{bubbles:true}));api.mutate(d=>{d.calendarMonth='2026-11';});assert.equal(document.getElementById('ntBody'),body);assert.equal(body.value,'Pending private thought');assert.equal(notes.flush(),true);const id=api.state().workhub.notebook.notes[0].id;notes.close();notes.open(id);body.value='Old DOM reference';const live=document.getElementById('ntBody');live.value='Do not send to another account';live.dispatchEvent(new window.Event('input',{bubbles:true}));api.cloud.user={id:'different-owner',email:'other@example.com'};api.showTab('home');assert.equal(document.getElementById('notesRoom'),null);assert.equal(api.state().workhub.notebook.notes[0].body,'Pending private thought');
});

test('Notes reader: view access can bookmark and resume privately, and account changes clear the reader', async t => {
 const { api, window, document, db } = await app(t);
 const note = window.WorkHubNotesEngine.create('');
 Object.assign(note, { title: 'Private reading title', body: '## Private section\n\n- [ ] Review later' });
 api.mutate(d => { window.WorkHubNotesEngine.store(d).notes.push(note); });
 await settle();
 const permissions = window.WorkHubAccessCatalog.preset('view');
 db.access = { userId: api.cloud.user.id, role: 'member', status: 'active', version: 2, permissions };
 await api.access.load(api.cloud.user);
 api.showTab('notes');
 const button = action => document.querySelector('.rv-controls [data-rv="' + action + '"]');
 const shelf = document.querySelector('.rv-shelf');
 const openShelf = () => {
  shelf.open = true;
  shelf.dispatchEvent(new window.Event('toggle'));
 };
 const writes = db.calls.length;
 document.querySelector('.nt-card-open').click();
 assert.ok(document.querySelector('[data-rv-slot="notes"] .rv-pane'));
 assert.equal(document.querySelector('.rv-note-content input').disabled, true);
 assert.equal(document.querySelector('.rv-controls [data-nt="edit"]'), null);
 assert.equal(document.getElementById('notesRoom'), null);
 button('mode').click();
 assert.equal(document.getElementById('readingRoom').open, true);
 button('save').click();
 const key = 'workhub.reading.bookmarks.v1:' + api.cloud.user.id;
 const stored = window.localStorage.getItem(key);
 assert.equal(JSON.parse(stored)[0].id, note.id);
 assert.doesNotMatch(stored, /Private reading title|Private section/);
 button('close').click();
 openShelf();
 shelf.querySelector('[data-rv="resume"]').click();
 assert.equal(document.querySelector('#rvTitle').textContent, note.title);
 assert.equal(document.querySelector('.rv-bookmark-menu').hidden, false);
 assert.equal(db.calls.length, writes);
 api.cloud.user = { id: '22222222-2222-4222-8222-222222222222', email: 'other@example.com' };
 db.access.userId = api.cloud.user.id;
 await api.access.load(api.cloud.user);
 api.showTab('notes');
 assert.equal(document.querySelector('.rv-pane'), null);
 const next = document.querySelector('.rv-shelf');
 next.open = true;
 next.dispatchEvent(new window.Event('toggle'));
 assert.match(next.textContent, /No bookmarks yet/);
 assert.equal(window.localStorage.getItem(key), stored);
});

test('Performance: ordinary saves retain navigation and the editor while real palette changes still apply immediately',async t=>{
 const {api,document,window}=await app(t,{styles:true}),appearance=window.WorkHubAppearance,apply=appearance.apply;
 let palettes=0;appearance.apply=p=>{palettes++;return apply(p);};
 const nav=[...document.querySelectorAll('#tabs .hub-nav-label,#tabs .hub-nav-icon')];
 api.showTab('notes');api.hub.notes.open();const body=document.getElementById('ntBody');body.focus();
 for(let i=0;i<3;i++){body.value='Saved note '+i;body.dispatchEvent(new window.Event('input',{bubbles:true}));api.hub.notes.flush();await settle();}
 assert.equal(palettes,0);assert.equal(document.getElementById('ntBody'),body);assert.equal(document.activeElement,body);
 assert.deepEqual([...document.querySelectorAll('#tabs .hub-nav-label,#tabs .hub-nav-icon')],nav);
 api.hub.notes.close();api.mutate(d=>{d.workhub.preferences.theme='forest';});await settle();
 assert.equal(palettes,1);assert.equal(document.documentElement.style.getPropertyValue('--hub-bg'),'#f2f6ef');
 api.mutate(d=>{d.workhub.preferences.font='serif';d.workhub.preferences.radius=24;});await settle();
 assert.equal(palettes,1);assert.equal(document.documentElement.style.getPropertyValue('--hub-font'),'Georgia,serif');assert.equal(document.documentElement.style.getPropertyValue('--hub-radius'),'24px');
 api.showTab('specs');api.showTab('home');assert.equal(palettes,1);
 assert.deepEqual([...document.querySelectorAll('#tabs .hub-nav-label,#tabs .hub-nav-icon')],nav);
});

test('Performance: unchanged atmosphere ticks avoid DOM writes while time, scenery and weather remain live',async t=>{
 const ctx=await app(t),{api,document,window}=ctx,ui=api.hub.atmosphere,RealDate=window.Date;
 let now=new RealDate(2026,9,28,18,0,0).getTime();window.Date=class extends RealDate{constructor(...args){super(...(args.length?args:[now]));}static now(){return now;}};
 await atmosphereChoices(ctx,{mode:'evening',scenery:'valley',weather:'rain',visitors:false});ui.sync();
 const observer=new window.MutationObserver(()=>{});observer.observe(document.body,{attributes:true,childList:true,characterData:true,subtree:true});
 for(let i=0;i<10;i++)ui.tick();assert.equal(observer.takeRecords().length,0);observer.disconnect();
 now+=60000;ui.tick();assert.match(document.getElementById('hubAtmosphereClock').textContent,/01/);
 const weather=Object.keys(ui.weathers).find(k=>k!=='rain');await atmosphereChoices(ctx,{mode:'morning',scenery:'valley',weather,visitors:false});
 assert.equal(document.getElementById('hubAtmosphereCard').dataset.phase,'morning');assert.equal(document.body.style.getPropertyValue('--ambient-sun-x'),'-65px');assert.equal(document.body.dataset.weather,weather);
 document.body.classList.add('hub-private');ui.sync();assert.equal(document.getElementById('hubVisitors').hidden,true);
});

async function largeWorkerValidation(ctx){
 const {window,api}=ctx,workers=[];
 window.Worker=class{constructor(){workers.push(this);}postMessage(packet){this.packet=packet;}terminate(){this.stopped=true;}};
 const {ui}=await companyValidationWorkspace(ctx);
 const csv='REQUEST_ID,TYPE,OWNER,AMOUNT,START_DATE,END_DATE\n'+Array.from({length:3500},(_,i)=>'R'+i+',Standard,Aisha,25,2026-10-20,2026-10-21').join('\n');
 const file=new window.File([csv],'performance.csv',{type:'text/csv'});file.text=async()=>csv;await ui.loadFile(file);validationCompany(ctx,'task-company-a');
 window.setTimeout=(callback,ms)=>{if(ms===50)queueMicrotask(callback);return 0;};
 const job=ui.run();await settle();assert.equal(workers.length,1);return{ui,worker:workers[0],job};
}
test('Performance: company changes and new uploads terminate background validation without publishing stale results',async t=>{
 const ctx=await app(t),{api}=ctx,{ui,worker,job}=await largeWorkerValidation(ctx);
 validationCompany(ctx,'task-company-b');await job;assert.equal(worker.stopped,true);assert.equal(ui.snapshot().result,null);assert.equal(api.state().workhub.validator.runs.length,0);
 worker.onmessage({data:{id:worker.packet.id,result:{rows:3500}}});assert.equal(ui.snapshot().result,null);
 validationCompany(ctx,'task-company-a');const next=ui.run();await settle();ui.loadSample();await next;assert.equal(ui.snapshot().result,null);assert.equal(api.state().workhub.validator.runs.length,0);
});
test('Performance: worker results recheck company availability and cannot leak across accounts',async t=>{
 const ctx=await app(t),{api}=ctx,{ui,worker,job}=await largeWorkerValidation(ctx),rejected=assert.rejects(job,/active company/);
 api.mutate(d=>{d.projectCompanies.find(c=>c.id==='task-company-a').active=false;});await settle();
 worker.onmessage({data:{id:worker.packet.id,result:{rows:3500}}});await rejected;assert.equal(api.state().workhub.validator.runs.length,0);
 api.mutate(d=>{d.projectCompanies.find(c=>c.id==='task-company-a').active=true;});const pending=ui.run();await settle();api.cloud.user={id:'another-owner'};api.showTab('home');await pending;
 assert.equal(ui.snapshot().result,null);assert.equal(ui.snapshot().draft,null);assert.equal(api.state().workhub.validator.runs.length,0);
});

test('Data reader integration: Studio navigation, in-memory reports and pending source survive unrelated saves without writing uploads',async t=>{
 const {api,document,window,db}=await app(t);window.setTimeout=(fn,ms)=>{if(ms===30)queueMicrotask(fn);return 0;};api.hub.setTool('reader');api.showTab('studio');
 const ui=api.hub.reader,root=document.getElementById('dataReader');assert.ok(root);assert.match(document.querySelector('[data-tool="reader"]').textContent,/JSON & IDoc/);const before=copy(api.state()),calls=db.calls.length;
 await ui.openText('{"private_marker":"reader-only-example","code":"0001","rows":[{"x":1},{"y":2}]}');assert.equal(db.calls.length,calls);assert.deepEqual(copy(api.state()),before);assert.doesNotMatch(api.payload(api.state()),/reader-only-example/);
 const source=document.getElementById('drSource'),title=document.getElementById('drTitle');source.value='Pending source';source.dispatchEvent(new window.Event('input',{bubbles:true}));title.value='My report';title.dispatchEvent(new window.Event('input',{bubbles:true}));title.focus();title.setSelectionRange(2,5);api.mutate(d=>{d.calendarMonth='2026-11';});await settle();
 assert.equal(document.getElementById('dataReader'),root);assert.equal(document.getElementById('drSource'),source);assert.equal(source.value,'Pending source');assert.equal(document.activeElement,title);assert.equal(title.selectionStart,2);assert.equal(ui.snapshot().source.includes('reader-only-example'),true);
 api.hub.setTool('theme');api.showTab('studio');assert.equal(document.getElementById('dataReader'),null);assert.ok(document.getElementById('hubTheme'));api.hub.setTool('reader');api.showTab('studio');assert.equal(document.getElementById('drSource').value,'Pending source');assert.equal(document.getElementById('drTitle').value,'My report');
 api.showTab('notes');assert.ok(document.querySelector('.nt-workspace'));api.showTab('validator');assert.ok(document.querySelector('.validation-studio'));api.validate(api.state());
});
test('Data reader integration: logout and switching accounts erase uploaded content, draft text and report options',async t=>{
 const {api,document,window}=await app(t);window.setTimeout=(fn,ms)=>{if(ms===30)queueMicrotask(fn);return 0;};api.hub.setTool('reader');api.showTab('studio');const ui=api.hub.reader;await ui.openText(window.WorkHubDataReaderEngine.sample('idoc'));const oldSource=document.getElementById('drSource');
 api.cloud.ready=false;api.cloud.user=null;api.showTab('home');assert.equal(ui.snapshot().source,'');assert.equal(ui.snapshot().kind,'');assert.equal(oldSource.isConnected,false);
 await api.login();api.hub.setTool('reader');api.showTab('studio');assert.equal(document.getElementById('drSource').value,'');assert.equal(ui.snapshot().source,'');
 await ui.openText('{"private":"first-account-only"}');api.cloud.user={id:'different-owner',email:'other@example.com'};await api.access.load(api.cloud.user);api.showTab('studio');assert.equal(ui.snapshot().source,'');assert.equal(document.getElementById('drSource').value,'');assert.doesNotMatch(document.getElementById('view').textContent,/first-account-only/);
});

test('User access: Screen visibility includes every screen and Studio tool and hiding the current tool switches immediately',async t=>{
 const {api,document,window}=await app(t),C=window.WorkHubAccessCatalog;window.setTimeout=(fn,ms)=>{if(ms===30)queueMicrotask(fn);return 0;};api.editVisibility();const f=document.getElementById('visibilityForm');
 assert.equal(f.querySelectorAll('[name="visibleTabs"]').length,C.features.length-1);
 for(const id of ['home','notes','processhub','knowledge','waiting','lab','validator','snippets','projects.solution','projects.people','projects.standup','focus','break','presentation-break'])assert.ok(f.querySelector('[value="'+id+'"]'));
 f.querySelector('[value="notes"]').checked=false;api.saveVisibility(f);await settle();assert.equal(document.querySelector('#tabs [data-tab="notes"]').hidden,true);api.showTab('notes');assert.equal(document.querySelector('#tabs [aria-current="page"]').dataset.tab,'home');
 api.editVisibility();const shortcuts=document.getElementById('visibilityForm');for(const id of ['focus','break','presentation-break','projects.solution'])shortcuts.querySelector('[value="'+id+'"]').checked=false;api.saveVisibility(shortcuts);await settle();for(const id of ['focusModeButton','breakTerrariumButton','presentationBreakButton'])assert.equal(document.getElementById(id).hidden,true);api.showTab('specs');assert.equal(document.querySelector('[data-action="project-view"][data-view="solution"]').hidden,true);api.validate(api.state());
 api.hub.setTool('reader');api.showTab('studio');await api.hub.reader.openText('{"a":"0001"}');api.editVisibility();const f2=document.getElementById('visibilityForm');f2.querySelector('[value="studio.reader"]').checked=false;api.saveVisibility(f2);await settle();assert.equal(document.getElementById('dataReader'),null);assert.ok(document.getElementById('hubTheme'));api.validate(api.state());
 const disabled=document.createElement('button');disabled.dataset.ss='delete';disabled.disabled=true;document.body.append(disabled);api.access.apply();assert.equal(disabled.disabled,true,'permissions must preserve business-rule disabled controls');disabled.remove();
});
test('User access: hidden and disabled routes cannot be opened, view-only writes fail and Owner management stays private',async t=>{
 const {api,document,window,db}=await app(t),perms=window.WorkHubAccessCatalog.preset('view');perms.notes={mode:'hidden'};perms.validator={mode:'disabled'};perms.workspace=window.WorkHubAccessCatalog.preset().workspace;
 db.access={userId:api.cloud.user.id,role:'member',status:'active',version:2,permissions:perms};await api.access.load(api.cloud.user);api.showTab('home');assert.equal(document.querySelector('#tabs [data-tab="notes"]').hidden,true);assert.equal(document.querySelector('#tabs [data-tab="validator"]').disabled,true);assert.equal(document.getElementById('workhubUserManagement').hidden,true);
 api.showTab('notes');assert.equal(document.querySelector('.nt-workspace'),null);assert.throws(()=>api.mutate(d=>d.tasks.push({id:'bad',task:'Unauthorized'})),/permissions/);assert.equal(api.state().tasks.length,0);await assert.rejects(api.userManagement.open(),/Owner access/);
 api.showTab('home');assert.throws(()=>api.exportReport(api.state()),/every visible feature/);document.getElementById('backupButton').click();assert.match(document.getElementById('toast').textContent,/every visible feature/);document.querySelector('[data-md="break-start"]').click();assert.equal(api.hub.myDay.breakSnapshot(),null);document.querySelector('[data-md="focus-open"]').click();assert.equal(document.getElementById('mdFocus'),null);
});
test('User access: public registration submits a request without collecting a password or creating an Auth account',async t=>{
 const {api,document,window,db}=await app(t,{login:false});const mode=document.getElementById('cloudAuthMode');mode.value='signup';mode.dispatchEvent(new window.Event('change',{bubbles:true}));assert.equal(document.getElementById('cloudPassword').hidden,true);assert.equal(document.getElementById('cloudPassword').required,false);document.getElementById('cloudEmail').value='applicant@example.test';document.getElementById('cloudRequestName').value='Applicant';document.getElementById('cloudRequestReason').value='Try the tools';
 document.getElementById('cloudAuthForm').dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));await settle();assert.equal(db.request.p_email,'applicant@example.test');assert.equal(db.request.p_name,'Applicant');assert.match(document.getElementById('cloudAuthMessage').textContent,/received/);assert.equal(db.calls.length,0);assert.equal(api.cloud.user,null);
});
test('User access: validation can run and save a summary while template edits remain forbidden',async t=>{
 const ctx=await app(t),{api,document,window,db}=ctx;api.showTab('validator');const ui=api.hub.validator;await ui.handle({dataset:{val:'example'}});ui.saveDraft();await settle();ui.loadSample();
 const templates=copy(api.state().workhub.validator.templates),perms=window.WorkHubAccessCatalog.preset('view');perms.workspace=window.WorkHubAccessCatalog.preset().workspace;perms.validator={mode:'use',run:true,export:true,create:false,edit:false,delete:false};
 db.access={userId:api.cloud.user.id,role:'member',status:'active',version:2,permissions:perms};await api.access.load(api.cloud.user);api.showTab('validator');window.setTimeout=(fn,ms)=>{if(ms===50)queueMicrotask(fn);return 0;};await ui.run();await settle();assert.ok(ui.snapshot().result);assert.ok(api.state().workhub.validator.runs.length);assert.deepEqual(copy(api.state().workhub.validator.templates),templates);
 assert.throws(()=>api.mutate(d=>d.workhub.validator.templates[0].name='Changed'),/permissions/);
});

test('User access: Owner request review preserves its controls, freezes approval targets and sends only the chosen permissions',async t=>{
 const {api,document,window}=await app(t),C=window.WorkHubAccessCatalog,owner=api.cloud.user.id,request='33333333-3333-4333-8333-333333333333';
 const records={users:[{id:owner,name:'Owner',email:'owner@example.test',role:'owner',status:'active',permissions:C.preset(),version:1}],requests:[{id:request,name:'Fictional applicant',email:'applicant@example.test',status:'pending',permissions:{},created_at:'2026-10-28T00:00:00Z'}],history:[]};
 api.cloud.client.auth.getSession=async()=>({data:{session:{access_token:'fictional-owner-session'}},error:null});let finish;const calls=[];
 window.fetch=async(url,options)=>{const body=JSON.parse(options.body);calls.push({url,body});if(body.action==='approve')return new Promise(resolve=>finish=()=>resolve({ok:true,json:async()=>({ok:true})}));return{ok:true,json:async()=>({data:copy(records)})};};
 await api.userManagement.open();assert.equal(document.getElementById('modal').classList.contains('hub-drawer'),false);document.querySelector('[data-um="select"][data-id="'+request+'"]').click();
 const select=document.querySelector('[data-permission-mode="tickets"]'),inspector=document.getElementById('umInspector');select.value='view';select.dispatchEvent(new window.Event('change',{bubbles:true}));assert.equal(document.querySelector('[data-permission-mode="tickets"]'),select);assert.ok([...select.closest('.um-permission').querySelectorAll('input')].every(x=>x.disabled&&!x.checked));assert.equal(document.getElementById('umInspector'),inspector);
 document.querySelector('[data-um="approve"]').click();await settle();assert.equal(calls.at(-1).body.target,request);assert.equal(calls.at(-1).body.payload.permissions.tickets.mode,'view');assert.ok([...document.querySelectorAll('.um-room button')].every(x=>x.disabled));assert.doesNotMatch(JSON.stringify(calls),/service.role|server.only.secret/i);
 records.requests[0].status='approved';finish();await new Promise(resolve=>setImmediate(resolve));assert.match(document.getElementById('umNotice').textContent,/Invitation sent/);assert.equal(document.querySelector('[data-um="tab"]').disabled,false);
 document.querySelector('[data-um-tab="users"]').click();document.querySelector('[data-um="select"][data-id="'+owner+'"]').click();assert.match(document.getElementById('umInspector').textContent,/cannot be suspended or deleted/);assert.equal(document.querySelector('[data-um="preview-delete"]'),null);
});
test('User access: late administration responses cannot restore private account details after an account change',async t=>{
 const {api,document,window}=await app(t);api.cloud.client.auth.getSession=async()=>({data:{session:{access_token:'fictional-owner-session'}},error:null});let finish;
 window.fetch=()=>new Promise(resolve=>finish=()=>resolve({ok:true,json:async()=>({data:{users:[{id:'old-person',email:'private-old-account@example.test'}],requests:[],history:[]}})}));
 const job=api.userManagement.open();await settle();assert.ok(finish);api.cloud.user={id:'22222222-2222-4222-8222-222222222222'};api.showTab('home');assert.equal(document.getElementById('modal').open,false);finish();await job;assert.doesNotMatch(document.getElementById('modalBody').textContent,/private-old-account/);assert.equal(document.querySelector('.um-room')?.textContent||'','');
});
test('User access: server projections remain valid across every restricted section and retain cross-screen links safely',async t=>{
 const {PGlite}=await import('@electric-sql/pglite'),ctx=await app(t),{api,document,window}=ctx,C=window.WorkHubAccessCatalog,db=new PGlite();t.after(()=>db.close());
 const ticket=addWishlistTicket(api,document);api.editRecord('tasks');let form=document.getElementById('editForm');fill(form,{task:'PRIVATE_TASK',taskType:'Custom'});api.saveEdit(form);await settle();
 const source=copy(api.state());source.projects[0].name='PRIVATE_PROJECT';source.tasks[0].taskType='Ticket';source.tasks[0].linkId=ticket;
 source.schedule.push({date:'2026-10-29',time:'09:00',endTime:'09:30',kind:'task',linkId:source.tasks[0].id,activity:'',text:'Scheduled task',location:'',bookingId:'plan-one',planId:''});
 const full=JSON.parse(api.payload(api.parseBackup(api.payload(source))));
 await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create table auth.users(id uuid primary key,email text,encrypted_password text,created_at timestamptz default now(),last_sign_in_at timestamptz);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated;grant execute on function auth.uid() to authenticated;insert into auth.users(id,email,encrypted_password) values('11111111-1111-4111-8111-111111111111','owner@example.test','hashed');`);
 for(const file of ['cloud-schema.sql','supabase/user-management.sql','supabase/access-catalog.sql'])await db.exec(readFileSync(new URL('../'+file,import.meta.url),'utf8'));
 await db.query("insert into public.workhub_members(user_id,email,role,permissions) values($1,'owner@example.test','member',$2::jsonb)",[api.cloud.user.id,JSON.stringify(C.preset())]);await db.query('insert into public.mm_tracker_documents(user_id,document,mutation_id) values($1,$2::jsonb,$3)',[api.cloud.user.id,JSON.stringify(full),'33333333-3333-4333-8333-333333333333']);
 for(const feature of C.features){
  const perms=C.preset();perms[feature.id]={mode:'hidden'};await db.exec('reset role');await db.query('update public.workhub_members set permissions=workhub_private.clean_permissions($1::jsonb)',[JSON.stringify(perms)]);await db.exec('set role authenticated');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[api.cloud.user.id]);
  const projected=(await db.query('select * from public.load_mm_tracker()')).rows[0].document;
  assert.doesNotThrow(()=>api.parseBackup(JSON.stringify(projected)),feature.id);
  if(feature.id==='specs')assert.doesNotMatch(JSON.stringify(projected),/PRIVATE_PROJECT/);
  if(feature.id==='tasks')assert.doesNotMatch(JSON.stringify(projected),/PRIVATE_TASK/);
 }
});

 test('Storage settings: overview opens from Backups & sync, reads metrics only and closes on account change',async t=>{
 const {api,document,db}=await app(t),before=api.payload(api.state());api.hub.chromeUX.open();document.querySelector('[data-settings-group="data"]').click();document.getElementById('storageManagerButton').click();await settle();const room=document.getElementById('workhubStorage');assert.equal(room.open,true);assert.match(room.textContent,/1.2 KiB/);assert.equal(db.calls.length,0);assert.deepEqual(JSON.parse(api.payload(api.state())).data,JSON.parse(before).data);api.cloud.user={id:'another-owner'};api.notice();assert.equal(room.open,false);
 });

test('Project completion rules: child editor and quick controls complete the parent in the same cloud save and survive reopening',async t=>{
 const ctx=await app(t),{api,document,db}=ctx,{itemId,subItemId}=await addProjectDeliverable(ctx),get=()=>api.state().specs.find(x=>x.id===itemId);
 api.editSubItem(itemId);let f=document.getElementById('subItemForm');fill(f,{title:'Confirm handover',status:'Blocked',remarks:'Keep other notes',feedback:'001 / 6.00007'});api.saveSubItem(f);await settle();const sibling=get().subItems.find(s=>s.id!==subItemId).id;
 api.editSubItem(itemId,subItemId);f=document.getElementById('subItemForm');f.elements.status.value='Completed';api.saveSubItem(f);await settle();assert.notEqual(get().status,'Completed');const before=copy(get()),calls=db.calls.length;
 api.workhubChange({dataset:{subitemStatus:itemId,subitemId:sibling},value:'Completed'});await settle();assert.equal(get().status,'Completed');assert.equal(get().statusHistory.at(-1).status,'Completed');assert.equal(get().subItems.find(s=>s.id===sibling).feedback,'001 / 6.00007');assert.equal(get().description,before.description);assert.equal(db.calls.length,calls+1);assert.equal(db.row.document.data.specs.find(x=>x.id===itemId).status,'Completed');
 const restored=api.parseBackup(api.payload(api.state()));assert.equal(restored.specs.find(x=>x.id===itemId).status,'Completed');const reopened=await app(t,{remote:copy(db.row),login:false});await reopened.api.loadCloud(sessionUser);await settle();assert.ok(reopened.api.state().specs.find(x=>x.id===itemId).subItems.every(s=>s.status==='Completed'));
});

test('Project completion rules: parent editor and status badge cascade atomically without changing another item or child details',async t=>{
 const ctx=await app(t),{api,document,db}=ctx,{itemId}=await addProjectDeliverable(ctx),other=await addProjectDeliverable(ctx,'MM-99');const get=()=>api.state().specs.find(x=>x.id===itemId),untouched=copy(api.state().specs.find(x=>x.id===other.itemId));
 api.editSubItem(itemId);let f=document.getElementById('subItemForm');fill(f,{title:'Keep own feedback',status:'Blocked',feedback:'Approval text',owner:'User',dueDate:'2026-12-01'});api.saveSubItem(f);await settle();const prior=copy(get());api.editRecord('specs',itemId);f=document.getElementById('editForm');f.elements.status.value='Completed';const calls=db.calls.length;api.saveEdit(f);await settle();assert.equal(db.calls.length,calls+1);assert.ok(get().subItems.every(s=>s.status==='Completed'));for(let i=0;i<get().subItems.length;i++)for(const k of ['id','title','remarks','feedback','owner','dueDate','createdAt'])assert.equal(get().subItems[i][k],prior.subItems[i][k]);assert.deepEqual(copy(api.state().specs.find(x=>x.id===other.itemId)),untouched);
 api.hub.workbench.changeStatus('specs',itemId,'','In Progress');await settle();assert.equal(get().status,'In Progress');api.hub.workbench.changeStatus('specSub',get().subItems[0].id,itemId,'Blocked');await settle();api.hub.workbench.changeStatus('specs',itemId,'','Completed');await settle();assert.ok(get().subItems.every(s=>s.status==='Completed'));
});

test('Project completion rules: stale or denied saves do not mutate current children through shared editor references',async t=>{
 const ctx=await app(t),{api,document,db}=ctx,{itemId}=await addProjectDeliverable(ctx),before=copy(api.state().specs);api.editRecord('specs',itemId);const f=document.getElementById('editForm');f.elements.status.value='Completed';api.cloud.conflict=true;const calls=db.calls.length;assert.throws(()=>api.saveEdit(f),/reload cloud records/);assert.deepEqual(copy(api.state().specs),before);assert.equal(db.calls.length,calls);api.cloud.conflict=false;
 const p=api.access.snapshot();p.role='member';p.permissions=ctx.window.WorkHubAccessCatalog.preset();p.permissions.specs.edit=false;db.access=p;await api.access.load(api.cloud.user);assert.throws(()=>api.saveEdit(f),/permissions/);assert.deepEqual(copy(api.state().specs),before);assert.equal(db.calls.length,calls);
});

test('Project workspace: table, sort, pagination, selection and accessible column resizing never write records',async t=>{
 const ctx=await app(t),{api,document,window,db}=ctx,{itemId}=await addProjectDeliverable(ctx);api.closeModal();
 api.mutate(d=>{const base=d.specs.find(r=>r.id===itemId);base.itemId='001';base.ricefw='001';for(let i=1;i<56;i++)d.specs.push({...copy(base),id:'table-'+i,itemId:'00'+(i+1),ricefw:'00'+(i+1),description:'Deliverable '+i,subItems:[]});});await settle();api.showProjectItems();const before=copy(api.state().specs),calls=db.calls.length;
 assert.equal(document.querySelectorAll('.item-card').length,50);document.querySelector('[data-pi="layout"][data-value="table"]').click();assert.equal(document.querySelectorAll('[data-pi-row]').length,50);assert.equal(document.querySelectorAll('.pi-table [data-bench="status"]').length,0);assert.equal(document.querySelectorAll('[data-pi-row] td:first-child button').length,0);assert.equal(document.querySelectorAll('.pi-extra-tools .wl-record-tools').length,50);
 const check=document.querySelector('[data-pi-select-page]');check.checked=true;check.dispatchEvent(new window.Event('change',{bubbles:true}));assert.equal(document.querySelector('[data-pi-selected]').textContent,'50 selected');document.querySelector('[data-pi="page"][data-delta="1"]').click();assert.equal(document.querySelectorAll('[data-pi-row]').length,6);assert.equal(document.querySelector('[data-pi-select-page]').checked,false);document.querySelector('[data-pi="select-matching"]').click();assert.equal(document.querySelector('[data-pi-selected]').textContent,'56 selected');
 const handle=document.querySelector('[data-pi-resize="description"]');handle.dispatchEvent(new window.KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true,cancelable:true}));assert.equal(document.querySelector('[data-pi-col="description"]').style.width,'356px');assert.equal(handle.getAttribute('aria-valuenow'),'356');
 document.querySelector('[data-pi="sort"][data-field="itemId"]').click();assert.equal(document.querySelector('[data-pi-row]').dataset.piRow,itemId);assert.equal(document.querySelector('[data-pi="sort"][data-field="itemId"]').closest('th').getAttribute('aria-sort'),'ascending');
 const search=document.getElementById('specSearch');search.value='Deliverable 55';search.dispatchEvent(new window.Event('input',{bubbles:true}));assert.equal(document.querySelectorAll('[data-pi-row]').length,1);assert.equal(document.querySelector('[data-pi-selected]').textContent,'1 selected');await settle();assert.equal(db.calls.length,calls);assert.deepEqual(copy(api.state().specs),before);
 const key='mm-tracker.project-items.layout.v1:'+api.cloud.user.id,saved=JSON.parse(window.localStorage.getItem(key));assert.equal(saved.layout,'table');assert.equal(saved.widths.description,356);const reopened=await app(t,{remote:copy(db.row),login:false,storage:{[key]:JSON.stringify(saved)}});await reopened.api.loadCloud(sessionUser);await settle();reopened.api.showProjectItems();assert.ok(reopened.document.querySelector('.pi-table'));assert.equal(reopened.document.querySelector('[data-pi-col="description"]').style.width,'356px');
});

test('Project workspace: reviewed bulk edit includes completion cascades, applies once and preserves every other field',async t=>{
 const ctx=await app(t),{api,document,window,db}=ctx,first=await addProjectDeliverable(ctx,'BULK-001'),second=await addProjectDeliverable(ctx,'BULK-002'),other=await addProjectDeliverable(ctx,'KEEP-003');api.closeModal();api.mutate(d=>{for(const id of [first.itemId,second.itemId]){const p=d.specs.find(r=>r.id===id);p.dueDate='2026-12-31';p.feedback='001 / 6.00007';p.subItems[0].feedback='Own child '+id;p.subItems[0].owner='Reviewer';}});await settle();api.showProjectItems();
 for(const id of [first.itemId,second.itemId]){const el=document.querySelector('[data-pi-select="'+id+'"]');el.checked=true;el.dispatchEvent(new window.Event('change',{bubbles:true}));}const before=copy(api.state().specs),calls=db.calls.length;document.querySelector('[data-pi="bulk"]').click();let f=document.getElementById('piBulkForm');for(const field of ['status','priority','dueDate'])f.elements.namedItem('change_'+field).checked=true;fill(f,{status:'Completed',priority:'B',dueDate:'',statusDate:'2026-11-01'});api.projectItemsWorkspace.preview(f);
 assert.equal(db.calls.length,calls);assert.deepEqual(copy(api.state().specs),before);assert.equal(document.querySelectorAll('.pi-review-scroll tbody tr').length,10);assert.match(document.querySelector('.pi-bulk-review').textContent,/2sub-items completed/);assert.equal(document.getElementById('modal').classList.contains('pi-dialog'),true);
 document.querySelector('[data-pi="back-bulk"]').click();f=document.getElementById('piBulkForm');assert.equal(f.elements.status.value,'Completed');assert.equal(f.elements.change_dueDate.checked,true);api.projectItemsWorkspace.preview(f);api.projectItemsWorkspace.applyBulk();await settle();assert.equal(db.calls.length,calls+1);assert.equal(document.getElementById('modal').open,false);assert.equal(document.querySelector('[data-pi-selected]').textContent,'0 selected');
 for(const id of [first.itemId,second.itemId]){const p=api.state().specs.find(r=>r.id===id),prior=before.find(r=>r.id===id);assert.equal(p.status,'Completed');assert.equal(p.priority,'B');assert.equal(p.dueDate,'');assert.equal(p.statusDate,'2026-11-01');assert.ok(p.subItems.every(s=>s.status==='Completed'));for(const k of ['id','description','remarks','feedback','reference','url','companyId','projectId','itemId','expectedDate'])assert.equal(p[k],prior[k]);for(const k of ['id','title','owner','remarks','feedback','dueDate','createdAt'])assert.equal(p.subItems[0][k],prior.subItems[0][k]);}
 assert.deepEqual(copy(api.state().specs.find(r=>r.id===other.itemId)),before.find(r=>r.id===other.itemId));const restored=api.parseBackup(api.payload(api.state()));assert.equal(restored.specs.find(r=>r.id===first.itemId).subItems[0].feedback,'Own child '+first.itemId);const reopened=await app(t,{remote:copy(db.row),login:false});await reopened.api.loadCloud(sessionUser);await settle();assert.equal(reopened.api.state().specs.find(r=>r.id===second.itemId).status,'Completed');
});

test('Project workspace: stale reviews, denied edits, account changes and conflicts retain current records',async t=>{
 const ctx=await app(t),{api,document,window,db}=ctx,{itemId}=await addProjectDeliverable(ctx);api.closeModal();api.showProjectItems();const choose=()=>{const el=document.querySelector('[data-pi-select="'+itemId+'"]');el.checked=true;el.dispatchEvent(new window.Event('change',{bubbles:true}));api.projectItemsWorkspace.openBulk();const f=document.getElementById('piBulkForm');f.elements.change_priority.checked=true;f.elements.priority.value='C';api.projectItemsWorkspace.preview(f);};choose();api.mutate(d=>{d.specs.find(r=>r.id===itemId).feedback='Newer review';});await settle();let calls=db.calls.length;assert.throws(()=>api.projectItemsWorkspace.applyBulk(),/changed/);assert.equal(api.state().specs.find(r=>r.id===itemId).feedback,'Newer review');assert.equal(db.calls.length,calls);api.closeModal();choose();api.cloud.conflict=true;assert.throws(()=>api.projectItemsWorkspace.applyBulk(),/reload cloud records/);assert.notEqual(api.state().specs.find(r=>r.id===itemId).priority,'C');assert.equal(db.calls.length,calls);api.cloud.conflict=false;
 const p=api.access.snapshot();p.role='member';p.permissions=window.WorkHubAccessCatalog.preset();p.permissions.specs.edit=false;db.access=p;await api.access.load(api.cloud.user);assert.throws(()=>api.projectItemsWorkspace.applyBulk(),/permissions/);assert.equal(db.calls.length,calls);api.cloud.user={id:'another-owner'};api.showTab('home');assert.equal(document.getElementById('modal').open,false);assert.throws(()=>api.projectItemsWorkspace.applyBulk(),/current account|project first/);assert.equal(db.calls.length,calls);
});

test('Project workspace: table inline edits preserve exact text, cancel safely and reject stale field drafts',async t=>{
 const ctx=await app(t),{api,document,window,db}=ctx,{itemId}=await addProjectDeliverable(ctx);api.closeModal();api.showProjectItems();document.querySelector('[data-pi="layout"][data-value="table"]').click();let calls=db.calls.length;api.projectItemsWorkspace.startEdit(itemId,'description');let f=document.getElementById('piInlineEdit');f.elements.value.value='001 / 6.00007\nµL, QA00';f.elements.value.dispatchEvent(new window.Event('input',{bubbles:true}));document.querySelector('[data-pi="cancel-cell"]').click();assert.equal(db.calls.length,calls);assert.equal(api.state().specs.find(r=>r.id===itemId).description,'Prepare purchasing design');
 api.projectItemsWorkspace.startEdit(itemId,'description');f=document.getElementById('piInlineEdit');f.elements.value.value='001 / 6.00007\nµL, QA00';api.projectItemsWorkspace.saveCell(f);await settle();assert.equal(api.state().specs.find(r=>r.id===itemId).description,'001 / 6.00007\nµL, QA00');assert.equal(db.calls.length,calls+1);
 api.projectItemsWorkspace.startEdit(itemId,'dueDate');f=document.getElementById('piInlineEdit');f.elements.value.value='2026-12-01';api.mutate(d=>{d.specs.find(r=>r.id===itemId).remarks='Concurrent notes';});await settle();calls=db.calls.length;assert.throws(()=>api.projectItemsWorkspace.saveCell(f),/changed/);assert.equal(api.state().specs.find(r=>r.id===itemId).remarks,'Concurrent notes');assert.notEqual(api.state().specs.find(r=>r.id===itemId).dueDate,'2026-12-01');assert.equal(db.calls.length,calls);document.querySelector('[data-pi="cancel-cell"]').click();
 api.projectItemsWorkspace.startEdit(itemId,'status');f=document.getElementById('piInlineEdit');f.elements.value.value='Completed';api.projectItemsWorkspace.saveCell(f);await settle();assert.equal(db.calls.length,calls+1);assert.equal(api.state().specs.find(r=>r.id===itemId).status,'Completed');assert.ok(api.state().specs.find(r=>r.id===itemId).subItems.every(s=>s.status==='Completed'));api.projectItemsWorkspace.startEdit(itemId,'priority');f=document.getElementById('piInlineEdit');f.elements.value.value='';api.projectItemsWorkspace.saveCell(f);await settle();assert.equal(api.state().specs.find(r=>r.id===itemId).priority,'');assert.equal(db.calls.length,calls+2);
});

test('Project workspace: card children expand locally, keep their details and complete the main item without opening a dialog',async t=>{
 const ctx=await app(t),{api,document,window,db}=ctx,{itemId,subItemId}=await addProjectDeliverable(ctx);api.closeModal();api.showProjectItems();const calls=db.calls.length;assert.equal(document.querySelectorAll('.pi-inline-child').length,0);document.querySelector('[data-pi="expand"][data-id="'+itemId+'"]').click();assert.equal(document.querySelectorAll('.pi-inline-child').length,1);assert.equal(db.calls.length,calls);assert.equal(document.getElementById('modal').open,false);const sub=copy(api.state().specs.find(r=>r.id===itemId).subItems[0]);assert.match(document.querySelector('.pi-inline-child').textContent,/Check the approver matrix/);assert.equal(document.querySelector('.pi-inline-child [data-bench="status"]'),null);assert.ok(document.querySelector('.item-card [data-project-status-date]:not([data-sub])')||document.querySelector('.item-card [data-project-status-date][data-sub=""]'));
 const select=document.querySelector('[data-pi-child-status="'+subItemId+'"]');select.value='Completed';select.dispatchEvent(new window.Event('change',{bubbles:true}));await settle();assert.equal(db.calls.length,calls+1);assert.equal(document.getElementById('modal').open,false);assert.equal(document.querySelector('[data-pi="expand"]').getAttribute('aria-expanded'),'true');const p=api.state().specs.find(r=>r.id===itemId);assert.equal(p.status,'Completed');for(const k of ['id','title','remarks','feedback','owner','dueDate','createdAt'])assert.equal(p.subItems[0][k],sub[k]);assert.equal(document.querySelector('[data-pi-child-status]').value,'Completed');
});

test('Project workspace: large child lists and bulk previews render bounded pages and cancellation never saves',async t=>{
 const ctx=await app(t),{api,document,window,db}=ctx,{itemId}=await addProjectDeliverable(ctx);api.closeModal();api.mutate(d=>{const p=d.specs.find(r=>r.id===itemId),sub=copy(p.subItems[0]);p.subItems=Array.from({length:35},(_,i)=>({...copy(sub),id:'long-child-'+i,title:'Child '+i,feedback:'Child feedback '+i}));for(let i=1;i<70;i++)d.specs.push({...copy(p),id:'many-'+i,itemId:'MANY-'+i,ricefw:'MANY-'+i,description:'Other deliverable '+i,subItems:[]});});await settle();api.showProjectItems();const calls=db.calls.length,before=copy(api.state().specs);assert.equal(document.querySelectorAll('.item-card').length,50);assert.equal(document.querySelectorAll('.project-items-workspace .item-feedback-sub').length,0);document.querySelector('[data-pi="expand"][data-id="'+itemId+'"]').click();assert.equal(document.querySelectorAll('.pi-inline-child').length,10);assert.equal(document.querySelector('[data-pi-child="long-child-0"] .item-feedback p').textContent,'Child feedback 0');document.querySelector('[data-pi="more-children"]').click();assert.equal(document.querySelectorAll('.pi-inline-child').length,30);document.querySelector('[data-pi="more-children"]').click();assert.equal(document.querySelectorAll('.pi-inline-child').length,35);
 document.querySelector('[data-pi="select-matching"]').click();api.projectItemsWorkspace.openBulk();const f=document.getElementById('piBulkForm');f.elements.change_priority.checked=true;f.elements.priority.value='C';api.projectItemsWorkspace.preview(f);assert.equal(document.querySelectorAll('.pi-review-scroll tbody tr').length,50);document.querySelector('[data-pi="review-page"][data-delta="1"]').click();assert.equal(document.querySelectorAll('.pi-review-scroll tbody tr').length,20);document.querySelector('[data-pi="cancel-bulk"]').click();await settle();assert.equal(db.calls.length,calls);assert.deepEqual(copy(api.state().specs),before);assert.equal(document.getElementById('modal').open,false);
});

function driveSample(window,values={}){return window.WorkHubDriveFilesEngine.metadata({id:'drive_file_001',name:'001_6.00007-original.xls',mimeType:'application/vnd.ms-excel',size:'8',createdTime:'2026-11-05T08:00:00Z',ownedByMe:true,webViewLink:'https://drive.google.com/file/d/drive_file_001/view?resourcekey=0-exact',webContentLink:'https://drive.google.com/uc?export=download&id=drive_file_001&resourcekey=0-exact',appProperties:{sourceType:'upload'},...values},'google_1');}
test('Drive files: Files and Handover navigation plus the setup guide work before configuration without loading Google',async t=>{
 const {api,document,db}=await app(t);const before=api.payload(api.state());api.showTab('files');assert.match(document.getElementById('view').textContent,/A home for every handoff/);assert.equal(document.querySelectorAll('script[src^="https://accounts.google.com"]').length,0);assert.ok(document.querySelector('[data-tab="files"]'));assert.ok(document.querySelector('[data-tab="handover"]'));
 document.querySelector('[data-df="settings"]').click();await settle();assert.equal(document.getElementById('dfSetup').tagName,'FORM');assert.match(document.getElementById('dfSetup').textContent,/https:\/\/losthaidid.github.io/);assert.match(document.getElementById('dfSetup').textContent,/test user/);assert.equal(db.calls.length,0);assert.deepEqual(JSON.parse(api.payload(api.state())).data,JSON.parse(before).data);
 const f=document.getElementById('dfSetup');f.elements.clientId.value='123456789-test_web.apps.googleusercontent.com';await api.filesLibrary.submit(f);await settle();assert.equal(api.state().workhub.driveFiles.clientId,'123456789-test_web.apps.googleusercontent.com');assert.equal(db.calls.length,1);api.validate(api.state());const restored=api.parseBackup(api.payload(api.state()));assert.equal(restored.workhub.driveFiles.clientId,api.state().workhub.driveFiles.clientId);assert.equal(document.querySelectorAll('script[src^="https://accounts.google.com"]').length,0);
});
test('Drive files: generated exports save metadata only after Drive verification, with exact names and source linkage',async t=>{
 const ctx=await app(t),{api,document,window}=ctx;const task=addMainTask(api,document,'Material 001 / 6.00007');await settle();const before=copy(api.state().tasks),ui=api.filesLibrary;ui.api.connected=()=>true;ui.api.identity=()=>({id:'google_1',email:'owner@example.test'});let uploaded;
 ui.api.upload=async(blob,name,context)=>{uploaded={bytes:await blob.text(),name,context};return{id:'drive_file_001',name,mimeType:blob.type,size:String(blob.size),createdTime:'2026-11-05T08:00:00Z',ownedByMe:true,webViewLink:'https://drive.google.com/file/d/drive_file_001/view',webContentLink:'https://drive.google.com/uc?id=drive_file_001&export=download',appProperties:{...context,sourceKind:context.source.kind,sourceId:context.source.id}};};
 api.showTab('files');await ui.saveGenerated({blob:new Blob(['001|6.00007|Description'],{type:'text/plain'}),name:'001_6.00007.txt',sourceType:'upload',source:{kind:'tasks',id:task}});await settle();const f=api.state().workhub.driveFiles.files[0];assert.equal(f.source.id,task);assert.equal(f.name,'001_6.00007.txt');assert.equal(uploaded.bytes,'001|6.00007|Description');assert.deepEqual(copy(api.state().tasks),before);assert.doesNotMatch(JSON.stringify(f),/001\|6.00007\|Description|access_token/);assert.equal(document.getElementById('dfFile').dataset.id,f.id);api.validate(api.state());
});
test('Drive files: upload failure and account switch leave no false file registration',async t=>{
 const {api,window}=await app(t),ui=api.filesLibrary;ui.api.connected=()=>true;ui.api.identity=()=>({id:'google_1'});ui.api.upload=async()=>{throw Error('Google quota denied');};const before=api.payload(api.state());await assert.rejects(ui.saveGenerated({blob:new Blob(['001']),name:'001.txt',sourceType:'upload'}),/quota denied/);assert.deepEqual(JSON.parse(api.payload(api.state())).data,JSON.parse(before).data);
 let release;ui.api.upload=()=>new Promise(r=>release=r);const pending=ui.saveGenerated({blob:new Blob(['001']),name:'001.txt',sourceType:'upload'});await settle();api.cloud.user={id:'another-account'};release({id:'not_registered'});await assert.rejects(pending,/account, dialog or permissions changed/i);assert.equal(api.state().workhub.driveFiles.files.length,0);
});
test('Drive files: sharing requires a reviewed checkbox and explicit disable confirmation for only that file',async t=>{
 const {api,document,window}=await app(t),ui=api.filesLibrary;api.mutate(d=>d.workhub.driveFiles.files.push(driveSample(window)));await settle();ui.api.connected=()=>true;ui.api.identity=()=>({id:'google_1'});let shares=0,removals=0;ui.api.share=async id=>{shares++;assert.equal(id,'drive_file_001');return{file:{id,name:'001_6.00007-original.xls',mimeType:'application/vnd.ms-excel',size:'8',createdTime:'2026-11-05T08:00:00Z',ownedByMe:true,webViewLink:'https://drive.google.com/file/d/'+id+'/view',webContentLink:'https://drive.google.com/uc?id='+id+'&export=download',appProperties:{}},managedShareId:'managed_1'};};ui.api.unshare=async(id,permission)=>{removals++;assert.equal(permission,'managed_1');return{id,name:'001_6.00007-original.xls',mimeType:'application/vnd.ms-excel',size:'8',createdTime:'2026-11-05T08:00:00Z',ownedByMe:true,webViewLink:'https://drive.google.com/file/d/'+id+'/view',webContentLink:'https://drive.google.com/uc?id='+id,appProperties:{}};};
 ui.fileDialog('drive_file_001');await ui.handle(document.querySelector('[data-df="share"]'));assert.equal(shares,0);document.getElementById('dfFile').elements.shareReview.checked=true;await ui.handle(document.querySelector('[data-df="share"]'));assert.equal(shares,1);assert.equal(api.state().workhub.driveFiles.files[0].managedShareId,'managed_1');await ui.handle(document.querySelector('[data-df="unshare-review"]'));assert.equal(removals,0);await ui.submit(document.getElementById('dfUnshare'));assert.equal(removals,1);assert.equal(api.state().workhub.driveFiles.files[0].managedShareId,'');
});
test('Handover packs: selections and frozen previews preserve work, parent descriptions and exact values',async t=>{
 const ctx=await app(t),{api,document,window,db}=ctx;const task=addMainTask(api,document,'Material 001 / 6.00007');addTaskSub(api,document,task,'Own description','Own notes','Own feedback','In Progress');await settle();const before=copy(api.state()),calls=db.calls.length;api.showTab('handover');assert.match(document.getElementById('view').textContent,/Leave the work in good hands/);document.querySelector('[data-ho="select-filtered"]').click();await settle();document.querySelector('[data-ho="preview"]').click();await settle();const pack=api.handoverWorkspace.snapshot();assert.ok(pack.records.length>=2);const child=pack.records.find(r=>r.childId);assert.equal(child.parent.title,'Material 001 / 6.00007');assert.equal(child.feedback,'Own feedback');assert.match(document.getElementById('hoPreview').textContent,/Own description/);assert.equal(db.calls.length,calls);assert.deepEqual(copy(api.state()),before);
 api.mutate(d=>d.tasks.find(r=>r.id===task).task='Changed after snapshot');await settle();assert.equal(api.handoverWorkspace.snapshot().records.find(r=>r.id===task&&!r.childId).title,'Material 001 / 6.00007');const parsed=api.parseBackup(api.payload(api.state()));assert.equal(parsed.tasks.find(r=>r.id===task).task,'Changed after snapshot');
});
test('Handover packs: optional content, completed filter and stale previews behave without source writes',async t=>{
 const ctx=await app(t),{api,document,window,db}=ctx;const task=addMainTask(api,document,'Next batch');addTaskSub(api,document,task,'Done child','Notes','Feedback','Completed');await settle();api.showTab('handover');assert.ok(!document.getElementById('view').textContent.includes('Done child'));const complete=document.querySelector('[data-ho-filter="completed"]');complete.checked=true;complete.dispatchEvent(new window.Event('change',{bubbles:true}));assert.match(document.getElementById('view').textContent,/Done child/);document.querySelector('[data-ho="select-filtered"]').click();await settle();const feedback=document.querySelector('[data-ho-field="feedback"]');feedback.checked=false;feedback.dispatchEvent(new window.Event('change',{bubbles:true}));const calls=db.calls.length;document.querySelector('[data-ho="preview"]').click();await settle();assert.ok(api.handoverWorkspace.snapshot().records.every(r=>!r.feedback));assert.equal(db.calls.length,calls);const title=document.querySelector('[data-ho-field="title"]');title.value='Revised pack';title.dispatchEvent(new window.Event('input',{bubbles:true}));assert.equal(api.handoverWorkspace.snapshot(),null);assert.equal(document.getElementById('hoPreview'),null);assert.ok(!document.querySelector('[data-ho-file]'));title.dispatchEvent(new window.Event('change',{bubbles:true}));assert.equal(db.calls.length,calls);
});
test('Handover packs: PDF and Drive actions use the same frozen snapshot and cancel after source permission changes',async t=>{
 const ctx=await app(t),{api,document,window}=ctx;addMainTask(api,document,'Material 001 / 6.00007');await settle();api.showTab('handover');document.querySelector('[data-ho="select-filtered"]').click();await settle();document.querySelector('[data-ho="preview"]').click();await settle();let rendered=0;window.WorkHubHandoverFiles.pdf=async(pack,{alive})=>{rendered++;assert.equal(alive(),true);return new Blob(['FAKE_PDF_001'],{type:'application/pdf'});};window.URL.createObjectURL=()=> 'blob:handover-test';window.URL.revokeObjectURL=()=>{};window.HTMLAnchorElement.prototype.click=function(){};await api.handoverWorkspace.handle(document.querySelector('[data-ho="download"]'));assert.ok(document.querySelector('[data-ho-file]').hasAttribute('download'));assert.equal(rendered,1);
 const perms=window.WorkHubAccessCatalog.preset();perms.tasks={mode:'view'};api.access.can=(feature,action='view')=>feature!=='tasks'||action==='view';api.showTab('handover');assert.equal(api.handoverWorkspace.snapshot(),null);assert.ok(!document.querySelector('[data-ho="download"]'));
});
test('Drive files: denied Members cannot see file metadata or Handover sources and ordinary work controls stay usable',async t=>{
 const {api,document,window,db}=await app(t);api.mutate(d=>d.workhub.driveFiles.files.push(driveSample(window)));await settle();const permissions=window.WorkHubAccessCatalog.preset();permissions.files={mode:'hidden'};permissions.handover={mode:'hidden'};db.access={userId:api.cloud.user.id,role:'member',status:'active',version:2,permissions,needsPassword:false};await api.access.load(api.cloud.user);api.showTab('files');assert.ok(document.querySelector('[data-tab="files"]').hidden);assert.ok(document.getElementById('driveSettingsButton').hidden);assert.throws(()=>api.filesLibrary.setup(),/does not allow/);api.showTab('tasks');const task=addMainTask(api,document,'Normal task stays usable');assert.ok(api.state().tasks.some(r=>r.id===task));
});

test('Handover packs: an export finishing after an account switch cannot populate the new account PDF cache',async t=>{
 const {api,document,window}=await app(t);addMainTask(api,document,'Old account private handover');await settle();api.showTab('handover');document.querySelector('[data-ho="select-filtered"]').click();await settle();document.querySelector('[data-ho="preview"]').click();await settle();let finish;window.WorkHubHandoverFiles.pdf=()=>new Promise(r=>finish=r);const pending=api.handoverWorkspace.handle(document.querySelector('[data-ho="download"]'));await settle();api.cloud.generation++;api.handoverWorkspace.sync();finish(new Blob(['OLD_PRIVATE_BYTES'],{type:'application/pdf'}));await pending;assert.equal(api.handoverWorkspace.snapshot(),null);api.showTab('handover');assert.ok(!document.querySelector('[data-ho-file]'));document.querySelector('[data-ho="select-filtered"]').click();await settle();document.querySelector('[data-ho="preview"]').click();await settle();let regenerated=0;window.WorkHubHandoverFiles.pdf=async()=>{regenerated++;return new Blob(['NEW_PDF'],{type:'application/pdf'});};window.URL.createObjectURL=()=> 'blob:new-account-file';await api.handoverWorkspace.handle(document.querySelector('[data-ho="download"]'));assert.equal(regenerated,1);
});
test('Drive files: a closed upload or setup form cannot submit under a later dialog or account',async t=>{
 const {api,document}=await app(t);api.filesLibrary.setup();const form=document.getElementById('dfSetup');api.closeModal();await assert.rejects(api.filesLibrary.submit(form),/no longer current/);api.filesLibrary.setup();await assert.rejects(api.filesLibrary.submit(form),/no longer current/);assert.equal(api.state().workhub.driveFiles.clientId,'');
});

test('Files gallery: layout, pagination and filters are local, bounded and never fetch file contents automatically',async t=>{const {api,document,window,db}=await app(t);api.mutate(d=>d.workhub.driveFiles.files=Array.from({length:25},(_,i)=>({...driveSample(window),id:'file_'+i,name:'Document '+String(i).padStart(2,'0')+'.pdf',mimeType:'application/pdf'})));await settle();let reads=0;api.filesLibrary.api.readMedia=async()=>{reads++;throw Error('Unexpected read');};const before=copy(api.state()),calls=db.calls.length;api.showTab('files');await api.filesLibrary.handle({dataset:{df:'gallery'}});assert.equal(document.querySelectorAll('.df-card').length,12);assert.equal(document.querySelector('[data-df="gallery"]').getAttribute('aria-pressed'),'true');assert.equal(reads,0);assert.equal(document.querySelector('[data-df="thumbnails"]').disabled,true);await api.filesLibrary.handle({dataset:{df:'next'}});assert.equal(document.querySelectorAll('.df-card').length,12);await api.filesLibrary.handle({dataset:{df:'next'}});assert.equal(document.querySelectorAll('.df-card').length,1);const search=document.querySelector('[data-df-filter="query"]');search.value='Document 00';search.dispatchEvent(new window.Event('change',{bubbles:true}));assert.equal(document.querySelectorAll('.df-card').length,1);await api.filesLibrary.handle({dataset:{df:'table'}});assert.equal(document.querySelectorAll('.df-table tbody tr').length,1);assert.equal(db.calls.length,calls);assert.deepEqual(copy(api.state()),before);assert.equal(reads,0);});
test('Files preview: supported files route to the viewer, require the owning Drive account and never mutate records',async t=>{const {api,document,window,db}=await app(t),ui=api.filesLibrary;api.mutate(d=>d.workhub.driveFiles.files.push({...driveSample(window),mimeType:'application/pdf'}));await settle();api.showTab('files');const calls=db.calls.length,before=copy(api.state());let opens=0;ui.api.connected=()=>true;ui.api.identity=()=>({id:'google_1'});ui.previews.open=async(file,read)=>{opens++;assert.equal(file.id,'drive_file_001');};await ui.handle({dataset:{df:'preview',id:'drive_file_001'}});assert.equal(opens,1);ui.api.identity=()=>({id:'wrong_google'});await assert.rejects(ui.handle({dataset:{df:'preview',id:'drive_file_001'}}),/owns this file/);assert.equal(opens,1);assert.equal(db.calls.length,calls);assert.deepEqual(copy(api.state()),before);});
test('Website confirmation integration: deleting a task waits for approval and cancelling leaves every record unchanged',async t=>{const {api,document,window,db}=await app(t);const id=addMainTask(api,document,'Review before deleting');await settle();window.eval(readFileSync(new URL('../website-dialogs.js',import.meta.url),'utf8'));window.WorkHubDialogs.configure({context:()=>[api.cloud.ready,api.cloud.user.id,api.cloud.generation,api.state()]});window.confirm=()=>{throw Error('Native confirmation must not run');};const calls=db.calls.length,before=copy(api.state());let p=api.action({dataset:{action:'delete',group:'tasks',id}});await settle();assert.ok(document.getElementById('workhubConfirm'));assert.equal(api.state().tasks.length,1);document.querySelector('[data-wh-choice="cancel"]').click();await p;assert.deepEqual(copy(api.state()),before);assert.equal(db.calls.length,calls);p=api.action({dataset:{action:'delete',group:'tasks',id}});await settle();document.querySelector('[data-wh-choice="confirm"]').click();await p;await settle();assert.equal(api.state().tasks.length,0);assert.equal(db.calls.length,calls+1);});

test('Notes Trash confirms the selected title and permanently removes it using Delete permission', async t => {
 const {api, document, window, db} = await app(t);
 const E = window.WorkHubNotesEngine;
 const title = 'Old <draft> to remove';
 const target = {...E.create(), title, trashed:true};
 const remaining = {...E.create(), title:'Keep in Trash', trashed:true};
 const active = {...E.create(), title:'Active note'};
 api.mutate(d => {
  for (const note of [target, remaining, active]) E.put(d, note);
  E.store(d).notes.find(note => note.id === target.id).history.push({id:'old-version', at:target.createdAt, title:'Old version', body:'Earlier text'});
 });
 await settle();
 api.showTab('notes');
 assert.equal(document.querySelector('[data-nt="delete-permanently"]'), null);
 document.querySelector('[data-filter="trash"]').click();
 const del = id => document.querySelector(`[data-nt="delete-permanently"][data-id="${id}"]`);
 const owner = api.access.snapshot();
 const permissions = window.WorkHubAccessCatalog.preset('view');
 db.access = {...owner, role:'member', permissions, version:2};
 await api.access.load(api.cloud.user);
 api.showTab('notes');
 assert.equal(del(target.id), null);
 permissions.notes = {mode:'use', delete:true};
 db.access = {...db.access, permissions, version:3};
 await api.access.load(api.cloud.user);
 api.showTab('notes');
 assert.equal(api.access.can('notes', 'create'), false);
 assert.equal(api.access.can('notes', 'edit'), false);
 window.eval(readFileSync(new URL('../website-dialogs.js',import.meta.url),'utf8'));
 window.WorkHubDialogs.configure({context:()=>[api.cloud.ready, api.cloud.user.id, api.cloud.generation, api.state(), api.access.snapshot().version]});
 const calls = db.calls.length;
 del(target.id).focus();
 del(target.id).click();
 const dialog = document.getElementById('workhubConfirm');
 assert.ok(dialog?.open);
 assert.match(dialog.textContent, /Old <draft> to remove/);
 assert.equal(dialog.querySelector('draft'), null);
 assert.equal(document.activeElement.dataset.whChoice, 'cancel');
 document.querySelector('[data-wh-choice="cancel"]').click();
 await settle();
 assert.equal(db.calls.length, calls);
 assert.ok(del(target.id));
 del(target.id).click();
 document.querySelector('[data-wh-choice="confirm"]').click();
 await settle();
 assert.equal(db.calls.length, calls + 1, document.getElementById('toast').textContent);
 assert.equal(del(target.id), null);
 assert.ok(del(remaining.id));
 assert.equal(document.querySelector('[data-nt-count="trash"]').textContent, '1');
 assert.equal(document.activeElement.dataset.filter, 'trash');
 assert.deepEqual(Array.from(db.row.document.data.workhub.notebook.notes, note => note.id), [remaining.id, active.id]);
 del(remaining.id).click();
 const stale = document.querySelector('[data-wh-choice="confirm"]');
 assert.ok(stale);
 db.access = {...owner, role:'member', permissions:window.WorkHubAccessCatalog.preset('view'), version:4};
 await api.access.load(api.cloud.user);
 api.showTab('notes');
 assert.equal(document.getElementById('workhubConfirm'), null);
 stale.click();
 await settle();
 assert.equal(db.calls.length, calls + 1);
 assert.equal(api.state().workhub.notebook.notes.length, 2);
});

test('Website designs: live preview cancels without saves, explicit use retains an unfinished editor and persists through cloud and backup',async t=>{
 const {api,document,window,db}=await app(t),ui=api.hub.websiteDesigns;assert.ok(ui);assert.equal(ui.snapshot().design,'current');assert.equal(Object.hasOwn(api.state().workhub.preferences,'design'),false);
 api.editRecord('tasks');const editor=document.getElementById('editForm'),field=editor.elements.task;field.value='UNSAVED 001 / 6.00007';field.focus();field.setSelectionRange(4,8);const before=copy(api.state()),calls=db.calls.length,view=document.getElementById('view').firstElementChild;
 const select=value=>{const radio=document.querySelector('[name="websiteDesign"][value="'+value+'"]');radio.checked=true;radio.dispatchEvent(new window.Event('change',{bubbles:true}));};
 ui.open();select('clear-desk');assert.equal(document.body.dataset.hubDesign,'clear-desk');assert.equal(db.calls.length,calls);ui.close();assert.equal(document.body.dataset.hubDesign,'current');assert.deepEqual(copy(api.state()),before);assert.equal(field.selectionStart,4);
 ui.open();select('modern-hub');document.querySelector('#websiteDesignChooser form').dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));await settle();assert.equal(ui.snapshot().saved,'modern-hub');assert.equal(document.getElementById('editForm'),editor);assert.equal(field.value,'UNSAVED 001 / 6.00007');assert.equal(document.getElementById('view').firstElementChild,view);assert.equal(db.calls.length,calls+1);const expected=copy(before);expected.workhub.preferences.design='modern-hub';assert.deepEqual(copy(api.state()),expected);assert.equal(api.parseBackup(api.payload(api.state())).workhub.preferences.design,'modern-hub');assert.equal(db.row.document.data.workhub.preferences.design,'modern-hub');
 const reopened=await app(t,{remote:copy(db.row),login:false});await reopened.api.loadCloud(sessionUser);await settle();assert.equal(reopened.document.body.dataset.hubDesign,'modern-hub');assert.equal(reopened.api.state().tasks.length,0);assert.equal(reopened.db.calls.length,0);
});
test('Website designs: grouped navigation keeps all existing buttons, access visibility and keyboard cancellation across designs',async t=>{
 const {api,document,window,db}=await app(t),ui=api.hub.websiteDesigns,nodes=[...document.querySelectorAll('#tabs button[data-tab]')],before=copy(api.state()),calls=db.calls.length;ui.open();const radio=document.querySelector('[name="websiteDesign"][value="clear-desk"]');radio.checked=true;radio.dispatchEvent(new window.Event('change',{bubbles:true}));assert.equal(new Set([...document.querySelectorAll('#tabs button[data-tab]')].map(b=>b.dataset.tab)).size,15);assert.ok(nodes.every(n=>n.isConnected));ui.close();assert.deepEqual([...document.querySelectorAll('#tabs > button[data-tab]')],nodes);assert.equal(db.calls.length,calls);assert.deepEqual(copy(api.state()),before);
 const perms=window.WorkHubAccessCatalog.preset();perms.files={mode:'hidden'};db.access={userId:api.cloud.user.id,role:'member',status:'active',version:2,permissions:perms,needsPassword:false};await api.access.load(api.cloud.user);api.showTab('home');ui.open();const r=document.querySelector('[name="websiteDesign"][value="clear-desk"]');r.checked=true;r.dispatchEvent(new window.Event('change',{bubbles:true}));assert.equal(document.querySelector('[data-tab="files"]').hidden,true);document.getElementById('websiteDesignChooser').dispatchEvent(new window.Event('cancel',{cancelable:true}));assert.equal(document.body.dataset.hubDesign,'current');assert.equal(document.querySelector('[data-tab="files"]').hidden,true);
});
test('Website designs: design saves keep a live project cell draft and validation upload/session untouched',async t=>{
 const ctx=await app(t),{api,document,window,db}=ctx,{itemId}=await addProjectDeliverable(ctx);api.closeModal();api.showProjectItems();document.querySelector('[data-pi="layout"][data-value="table"]').click();await settle();api.projectItemsWorkspace.startEdit(itemId,'description');const form=document.getElementById('piInlineEdit');form.elements.value.value='Unfinished project review 001';const ui=api.hub.websiteDesigns;
 const choose=async design=>{ui.open();const radio=document.querySelector('[name="websiteDesign"][value="'+design+'"]');radio.checked=true;radio.dispatchEvent(new window.Event('change',{bubbles:true}));document.querySelector('#websiteDesignChooser form').dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));await settle();};
 for(const design of ['editorial','canvas','compact-pro']){await choose(design);assert.equal(document.getElementById('piInlineEdit'),form);assert.equal(form.elements.value.value,'Unfinished project review 001');}api.projectItemsWorkspace.saveCell(form);await settle();assert.equal(api.state().specs.find(r=>r.id===itemId).description,'Unfinished project review 001');
 api.showTab('validator');const validator=api.hub.validator;await validator.handle({dataset:{val:'example'}});validator.saveDraft();await validator.loadFile({name:'Original.csv',size:62,text:async()=> 'Material,Plant\n"001","FF01,FF02"\n6.00007,FF03'});const snapshot=copy(validator.snapshot()),root=document.querySelector('.validation-studio');for(const design of ['editorial','canvas','compact-pro']){const calls=db.calls.length;await choose(design);assert.equal(document.querySelector('.validation-studio'),root);assert.deepEqual(copy(validator.snapshot()),snapshot);assert.equal(db.calls.length,calls+1);assert.equal(validator.snapshot().sourceRows[0][0],'001');assert.equal(validator.snapshot().sourceRows[1][0],'6.00007');}
});
test('Website designs: preview cannot save after a conflict, denied permission or account change and malformed backups are rejected',async t=>{
 const {api,document,window,db}=await app(t),ui=api.hub.websiteDesigns,before=copy(api.state()),calls=db.calls.length;ui.open();const radio=document.querySelector('[name="websiteDesign"][value="modern-hub"]');radio.checked=true;radio.dispatchEvent(new window.Event('change',{bubbles:true}));api.cloud.conflict=true;document.querySelector('#websiteDesignChooser form').dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));await settle();assert.deepEqual(copy(api.state()),before);assert.equal(db.calls.length,calls);assert.ok(document.getElementById('websiteDesignChooser'));api.cloud.conflict=false;ui.close();
 const invalid=copy(api.state());invalid.workhub.preferences.design='untrusted';assert.throws(()=>api.validate(invalid),/theme|appearance/);api.cloud.user={id:'new-owner'};ui.mount();assert.equal(ui.snapshot().preview,false);await api.loadCloud(null);assert.equal(document.body.dataset.hubDesign,'current');assert.equal(document.getElementById('websiteDesignChooser'),null);
});
test('SAP Tables: Studio search and edition filters open related entries and save personal tables through the account document', async t => {
  const { api, document, window, db } = await app(t);
  api.showTab('studio');
  document.querySelector('[data-hub="tool"][data-tool="tables"]').click();
  await settle();
  const search = document.getElementById('sapTableSearch');
  const find = value => {
    search.value = value;
    search.dispatchEvent(new window.Event('input', { bubbles: true }));
  };
  const scope = value => {
    const select = document.querySelector('[data-sap-table-filter="system"]');
    select.value = value;
    select.dispatchEvent(new window.Event('change', { bubbles: true }));
  };
  const rows = () => [...document.querySelectorAll('#sapTableResults .sap-table-card')];
  const open = (parent, name) => {
    [...parent.querySelectorAll('[data-sap-table="open"]')]
      .find(button => button.dataset.code === name).click();
  };
  scope('public');
  assert.ok(rows().length > 0);
  assert.ok(rows().every(card => card.textContent.includes('CDS view')));
  assert.match(document.getElementById('sapTableResults').textContent, /View Browser/);
  scope('s4');
  search.focus();
  find('EKPO');
  assert.equal(document.activeElement, search);
  assert.equal(document.getElementById('sapTableSearch'), search);
  open(document.getElementById('sapTableResults'), 'EKPO');
  const detail = () => document.getElementById('sapTableDetail');
  assert.match(detail().textContent, /EBELN \+ EBELP/);
  open(detail(), 'EKBE');
  assert.equal(document.getElementById('modalTitle').textContent, 'EKBE');
  assert.match(detail().textContent, /MATDOC/);
  detail().querySelector('[data-sap-table="back"]').click();
  assert.equal(document.getElementById('modalTitle').textContent, 'EKPO');
  assert.equal(db.calls.length, 0);
  api.closeModal();

  document.querySelector('#sapTablesRoot [data-sap-table="add"]').click();
  let form = document.getElementById('sapTableEditor');
  const submit = () => form.dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
  form.elements.code.value = '/acme/po_audit';
  form.elements.title.value = 'QA review for each receipt';
  form.querySelector('[value="s4"]').checked = true;
  form.elements.fields.value = 'EBELN, EBELP';
  form.querySelector('[data-sap-table="add-link"]').click();
  form.elements.relatedCode.value = 'EKPO';
  form.elements.relatedFields.value = 'EBELN + EBELP';
  form.elements.relatedNote.value = 'Additional QA checks after goods receipt';
  submit();
  await settle();
  assert.equal(db.calls.length, 1);
  assert.equal(document.getElementById('modalTitle').textContent, '/ACME/PO_AUDIT');
  open(detail(), 'EKPO');
  assert.match(detail().textContent, /Additional QA checks after goods receipt/);
  detail().querySelector('[data-sap-table="edit"]').click();
  form = document.getElementById('sapTableEditor');
  form.elements.notes.value = 'Check the receipt before posting an invoice.';
  submit();
  await settle();
  assert.equal(db.calls.length, 2);
  detail().querySelector('[data-sap-table="favorite"]').click();
  await settle();
  detail().querySelector('[data-sap-table="archive"]').click();
  await settle();
  assert.equal(api.state().workhub.sapTables.standard.EKPO.archived, true);
  detail().querySelector('[data-sap-table="archive"]').click();
  await settle();
  assert.equal(api.state().workhub.sapTables.standard.EKPO.archived, false);
  const stored = api.parseBackup(api.payload(api.state())).workhub.sapTables;
  assert.equal(stored.records[0].code, '/ACME/PO_AUDIT');
  assert.equal(stored.standard.EKPO.favorite, true);
  assert.match(stored.standard.EKPO.notes, /before posting/);
  assert.equal(db.row.document.data.workhub.tcodes.records.length, 79);
});

test('SAP Tables: account and feature permission changes close a custom draft and block writes', async t => {
  const { api, document, window, db } = await app(t);
  api.showTab('studio');
  document.querySelector('[data-tool="tables"]').click();
  await settle();
  document.querySelector('[data-sap-table="add"]').click();
  const oldForm = document.getElementById('sapTableEditor');
  oldForm.elements.code.value = 'Z_OLD_ACCOUNT';
  oldForm.elements.title.value = 'Private draft';
  oldForm.querySelector('[value="ecc"]').checked = true;
  const permissions = window.WorkHubAccessCatalog.preset('view');
  db.access = { userId: api.cloud.user.id, role: 'member', status: 'active', version: 2, permissions };
  await api.access.load(api.cloud.user);
  api.showTab('studio');
  assert.equal(document.getElementById('modal').open, false);
  assert.equal(document.querySelector('#sapTablesRoot [data-sap-table="add"]'), null);
  oldForm.dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
  assert.equal(db.calls.length, 0);
  permissions['studio.tables'] = { mode: 'hidden' };
  await api.access.load(api.cloud.user);
  api.showTab('studio');
  assert.equal(document.getElementById('sapTablesRoot'), null);
  assert.equal(document.querySelector('[data-tool="tables"]').hidden, true);
  assert.equal(db.calls.length, 0);
});

test('Website designs: every existing section remains reachable in each saved design with one route per section',async t=>{
 const {api,document,db}=await app(t),ids=['home','tickets','tasks','schedule','specs','notes','knowledge','processhub','files','handover','waiting','studio','lab','validator','snippets'];
 for(const design of ['current','clear-desk','modern-hub','editorial','canvas','fiori','compact-pro']){api.mutate(d=>d.workhub.preferences.design=design);await settle();const writes=db.calls.length;for(const id of ids){const node=document.querySelector('#tabs button[data-tab="'+id+'"]');assert.ok(node,design+' '+id);node.click();await settle();assert.ok(document.getElementById('view').innerHTML.length>50,design+' '+id);assert.equal(document.querySelectorAll('#tabs button[data-tab="'+id+'"]').length,1);assert.equal(document.body.dataset.hubDesign,design);}assert.equal(db.calls.length,writes);assert.equal(api.parseBackup(api.payload(api.state())).workhub.preferences.design,design);assert.equal(db.row.document.data.workhub.preferences.design,design);}
 const reopened=await app(t,{remote:copy(db.row),login:false});await reopened.api.loadCloud(sessionUser);await settle();assert.equal(reopened.document.body.dataset.hubDesign,'compact-pro');assert.equal(reopened.db.calls.length,0);
});
test('Website designs: saving colours from an open preview retains the separately saved design',async t=>{
 const {api,document,window,db}=await app(t);api.hub.setTool('theme');api.showTab('studio');document.querySelector('[data-theme-choice="forest"]').click();const form=document.getElementById('hubTheme');assert.equal(api.state().workhub.preferences.theme,'ocean');const ui=api.hub.websiteDesigns;ui.open();const radio=document.querySelector('[name="websiteDesign"][value="clear-desk"]');radio.checked=true;radio.dispatchEvent(new window.Event('change',{bubbles:true}));document.querySelector('#websiteDesignChooser form').dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));await settle();assert.equal(document.getElementById('hubTheme'),form);assert.equal(api.state().workhub.preferences.theme,'ocean');assert.equal(document.body.dataset.hubTheme,'forest');api.hub.submit(form);await settle();assert.equal(api.state().workhub.preferences.theme,'forest');assert.equal(api.state().workhub.preferences.design,'clear-desk');assert.equal(document.body.dataset.hubDesign,'clear-desk');assert.equal(db.row.document.data.workhub.preferences.design,'clear-desk');
});

test('Website designs: Change design opens only from Workspace settings across layouts and in Theme Studio', async t => {
  const { api, document, window, db } = await app(t);
  const menu = document.getElementById('settingsMenu');
  const summary = menu.querySelector('summary');
  const button = menu.querySelector('#settingsGroup-workspace #websiteDesignButton');
  const checkLocation = () =>
    assert.deepEqual([...document.querySelectorAll('[data-website-design-open]')], [button]);
  assert.equal(button.textContent, 'Change design');
  checkLocation();

  summary.click();
  const search = document.getElementById('settingsSearch');
  search.value = 'change design';
  search.dispatchEvent(new window.Event('input', { bubbles: true }));
  assert.equal(menu.open, true);
  assert.equal(button.closest('.settings-entry').hidden, false);
  button.click();
  const chooser = document.getElementById('websiteDesignChooser');
  assert.equal(chooser.open, true);
  assert.equal(menu.open, false);
  for (const radio of chooser.querySelectorAll('[name="websiteDesign"]')) {
    radio.click();
    assert.equal(document.body.dataset.hubDesign, radio.value);
    checkLocation();
  }
  chooser.querySelector('[data-wd-close]').click();
  assert.equal(document.activeElement, summary);

  api.hub.setTool('theme');
  api.showTab('studio');
  await settle();
  assert.ok(document.getElementById('hubTheme'));
  checkLocation();
  assert.equal(db.calls.length, 0);
});

test('Website designs: colours preview on the current shell and My Day without writes, then apply as one appearance save', async t => {
  const { api, document, window, db } = await app(t, { styles: true });
  const root = document.documentElement;
  const ui = api.hub.websiteDesigns;
  const header = document.getElementById('hubHeader');
  const sidebar = document.getElementById('hubSidebar');
  const hero = document.querySelector('.my-day-page .mv-hero');
  const colour = name => root.style.getPropertyValue('--hub-' + name);
  const savedAccent = colour('accent');
  const chooser = () => document.getElementById('websiteDesignChooser');
  const change = (control, value) => {
    control.value = value;
    control.dispatchEvent(new window.Event('change', { bubbles: true }));
  };
  const selectPalette = value => change(chooser().querySelector('[name="websitePalette"]'), value);
  const selectDesign = value => {
    const radio = chooser().querySelector('[name="websiteDesign"][value="' + value + '"]');
    radio.checked = true;
    radio.dispatchEvent(new window.Event('change', { bubbles: true }));
  };
  const submitChooser = () =>
    chooser().querySelector('form').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));

  document.getElementById('websiteDesignButton').click();
  assert.equal(chooser().querySelector('img, [role="img"]').getAttribute('aria-label'), 'Header, navigation, buttons and My Day scenery');
  assert.equal(document.querySelectorAll('#mvSky').length, 1);
  assert.equal(chooser().querySelectorAll('#wdPaletteSky').length, 1);
  selectPalette('dark');
  assert.equal(root.style.colorScheme, 'dark');
  assert.equal(colour('surface'), '#23313d');
  assert.equal(api.state().workhub.preferences.theme, 'ocean');
  assert.equal(db.calls.length, 0);
  assert.equal(document.getElementById('hubHeader'), header);
  assert.equal(document.getElementById('hubSidebar'), sidebar);
  assert.equal(document.querySelector('.my-day-page .mv-hero'), hero);
  chooser().dispatchEvent(new window.Event('cancel', { cancelable: true }));
  assert.equal(chooser(), null);
  assert.equal(colour('accent'), savedAccent);
  assert.equal(root.style.colorScheme, 'light');

  api.hub.setTool('theme');
  api.showTab('studio');
  const form = document.getElementById('hubTheme');
  change(form.elements.radius, '24');
  ui.open();
  selectDesign('clear-desk');
  assert.ok(chooser().querySelector('[data-wd-custom-colours]').hidden);
  selectPalette('custom');
  assert.equal(chooser().querySelector('[data-wd-custom-colours]').hidden, false);
  change(chooser().querySelector('[data-wd-colour="accent"]'), '#ad436d');
  change(chooser().querySelector('[data-wd-colour="secondary"]'), '#bc6e91');
  assert.equal(colour('accent'), '#ad436d');
  assert.equal(colour('secondary'), '#bc6e91');
  assert.ok(document.querySelector('#studioPaletteSky'));
  assert.equal(db.calls.length, 0);
  submitChooser();
  await settle();
  assert.equal(chooser(), null);
  assert.equal(document.getElementById('hubTheme'), form);
  assert.equal(form.elements.theme.value, 'custom');
  assert.equal(form.elements['color-secondary'].value, '#bc6e91');
  assert.equal(form.elements.radius.value, '24');
  assert.match(document.getElementById('hubThemeStatus').textContent, /Preview only/);
  assert.equal(db.calls.length, 1);
  const saved = db.row.document.data.workhub.preferences;
  assert.equal(saved.theme, 'custom');
  assert.equal(saved.design, 'clear-desk');
  assert.equal(saved.colors.secondary, '#bc6e91');
  assert.notEqual(saved.radius, 24);
  document.querySelector('[data-hub="theme-reset-preview"]').click();
  assert.equal(colour('accent'), '#ad436d');
  assert.equal(document.body.dataset.hubDesign, 'clear-desk');
  assert.equal(db.calls.length, 1);
});

async function legacyTaskCompletionFixture(t) {
 const ctx=await app(t),ids=[];
 for(let i=0;i<3;i++){const id=addMainTask(ctx.api,ctx.document,'Legacy '+i+' · 001 / 6.00007');addTaskSub(ctx.api,ctx.document,id,'Child '+i,'Own notes '+i,'Own feedback '+i,'In Progress');ids.push(id);}
 await settle();const remote=copy(ctx.db.row);
 for(const id of ids.slice(0,2)){const task=remote.document.data.tasks.find(r=>r.id===id);for(const sub of task.subTasks)sub.status='Completed';}
 const reopened=await app(t,{remote,login:false});await reopened.api.loadCloud(sessionUser);await settle();reopened.api.showTab('tasks');
 return{...reopened,ids};
}
test('Task completion rollup: last-child quick completion saves parent and child together and survives reopening',async t=>{
 const {api,document,db,window}=await app(t);useDay(window,'2026-11-06');
 const id=addMainTask(api,document,'Parent 001 / 6.00007'),a=addTaskSub(api,document,id,'First','First notes','First feedback'),b=addTaskSub(api,document,id,'Last','Last notes','Last feedback');await settle();
 await api.hub.handle({dataset:{hub:'subtask-complete',parent:id,id:a}});await settle();
 const before=copy(api.state().tasks.find(r=>r.id===id)),writes=db.calls.length;
 await api.hub.handle({dataset:{hub:'subtask-complete',parent:id,id:b}});await settle();
 const task=api.state().tasks.find(r=>r.id===id);assert.equal(task.done,true);assert.equal(task.boardStatus,'done');assert.equal(task.doneDate,'2026-11-06');assert.equal(db.calls.length,writes+1);
 assert.equal(task.task,before.task);assert.deepEqual(copy(task.subTasks[0]),before.subTasks[0]);for(const field of ['title','remarks','feedback','createdAt'])assert.equal(task.subTasks[1][field],before.subTasks[1][field]);
 assert.equal(api.parseBackup(api.payload(api.state())).tasks.find(r=>r.id===id).done,true);
 const reopened=await app(t,{remote:copy(db.row),login:false});await reopened.api.loadCloud(sessionUser);assert.equal(reopened.api.state().tasks.find(r=>r.id===id).done,true);
});
test('Task completion rollup: editor and board details complete the parent while manual reopening remains under user control',async t=>{
 const {api,document,window}=await app(t);const id=addMainTask(api,document,'Editor main'),sub=addTaskSub(api,document,id,'Own child','Notes','Feedback','In Progress');await settle();
 api.editTaskSub(id,sub);let f=document.getElementById('taskSubForm');f.elements.status.value='Completed';api.saveTaskSub(f);await settle();assert.equal(api.state().tasks.find(r=>r.id===id).done,true);
 api.editRecord('tasks',id);f=document.getElementById('editForm');f.elements.boardStatus.value='todo';api.saveEdit(f);await settle();assert.equal(api.state().tasks.find(r=>r.id===id).done,false);assert.equal(api.state().tasks.find(r=>r.id===id).subTasks[0].status,'Not started');
 api.mutate(d=>d.tasks.find(r=>r.id===id).feedback='Unrelated update');await settle();assert.equal(api.state().tasks.find(r=>r.id===id).done,false);
 api.editTaskSub(id,sub);f=document.getElementById('taskSubForm');f.elements.status.value='In Progress';api.saveTaskSub(f);await settle();api.hub.setBoard(true);api.showTab('tasks');await api.hub.handle({dataset:{hub:'task-detail',id}});await settle();
 document.querySelector('#modalBody [data-hub="subtask-complete"]').click();await settle();assert.equal(api.state().tasks.find(r=>r.id===id).done,true);assert.equal(document.getElementById('modal').open,true);assert.match(document.getElementById('modalBody').textContent,/Feedback/);
});
test('Task completion rollup: legacy review does not save on load or cancel and completes only checked parents on the chosen date',async t=>{
 const {api,document,db,ids}=await legacyTaskCompletionFixture(t),before=copy(api.state().tasks);
 assert.equal(db.calls.length,0);assert.match(document.getElementById('taskCompletionNotice').textContent,/2 main tasks/);
 api.hub.taskCompletion.review();api.closeModal();await settle();assert.equal(db.calls.length,0);assert.deepEqual(copy(api.state().tasks),before);
 api.hub.taskCompletion.review();const form=document.getElementById('taskCompletionForm');form.querySelector('[name="tasks"][value="'+ids[1]+'"]').checked=false;form.elements.completionDate.value='2026-11-04';api.hub.taskCompletion.apply(form);await settle();
 const tasks=api.state().tasks;assert.equal(tasks.find(r=>r.id===ids[0]).done,true);assert.equal(tasks.find(r=>r.id===ids[0]).doneDate,'2026-11-04');assert.deepEqual(copy(tasks.find(r=>r.id===ids[0]).subTasks),before.find(r=>r.id===ids[0]).subTasks);
 assert.deepEqual(copy(tasks.find(r=>r.id===ids[1])),before.find(r=>r.id===ids[1]));assert.deepEqual(copy(tasks.find(r=>r.id===ids[2])),before.find(r=>r.id===ids[2]));assert.equal(db.calls.length,1);
});
test('Task completion rollup: stale reviews, closed dialogs, conflicts and changed account generations cannot overwrite tasks',async t=>{
 const {api,document,db,ids}=await legacyTaskCompletionFixture(t);
 api.hub.taskCompletion.review();let form=document.getElementById('taskCompletionForm');api.closeModal();assert.throws(()=>api.hub.taskCompletion.apply(form),/expired/);
 api.hub.taskCompletion.review();form=document.getElementById('taskCompletionForm');api.mutate(d=>d.tasks.find(r=>r.id===ids[0]).feedback='Newer feedback');await settle();assert.throws(()=>api.hub.taskCompletion.apply(form),/changed/);
 api.hub.taskCompletion.review();form=document.getElementById('taskCompletionForm');const before=copy(api.state().tasks);api.cloud.conflict=true;assert.throws(()=>api.hub.taskCompletion.apply(form),/reload cloud records before editing/i);assert.deepEqual(copy(api.state().tasks),before);api.cloud.conflict=false;
 api.hub.taskCompletion.review();form=document.getElementById('taskCompletionForm');api.cloud.generation++;assert.throws(()=>api.hub.taskCompletion.apply(form),/expired/);assert.deepEqual(copy(api.state().tasks),before);
});
test('Task completion rollup: permission loss and rejected parent saves preserve original child statuses and notes',async t=>{
 const {api,document,window,db}=await app(t),id=addMainTask(api,document,'Protected parent');addTaskSub(api,document,id,'Protected child','Exact 001','Keep feedback','In Progress');await settle();
 const before=copy(api.state().tasks);api.editRecord('tasks',id);const form=document.getElementById('editForm');form.elements.boardStatus.value='done';api.cloud.conflict=true;assert.throws(()=>api.saveEdit(form));assert.deepEqual(copy(api.state().tasks),before);api.cloud.conflict=false;api.closeModal();
 api.access.can=(feature,action='view')=>feature!=='tasks'||action==='view';api.showTab('tasks');assert.equal(document.getElementById('taskCompletionNotice'),null);assert.throws(()=>api.hub.taskCompletion.review(),/cannot complete/);assert.deepEqual(copy(api.state().tasks),before);
});

test('Go-Live issues integrate into Projects and survive save and backup', async t => {
  const {api,document,window,db}=await app(t);
  api.showTab('specs');
  document.querySelector('[data-action="project-view"][data-view="go-live-issues"]').click(); await settle();
  assert.ok(document.getElementById('gliWorkspace'));
  document.querySelector('[data-gli="open-import"]').click();
  const pasted=document.getElementById('gliPaste');
  pasted.value='Issue\tStatus\tPlant\nLogin error\tOpen\t0007\nPrinter issue\tResolved\t0008';
  pasted.dispatchEvent(new window.Event('input',{bubbles:true}));
  document.querySelector('[data-gli="preview-paste"]').click(); await settle();
  document.querySelector('[data-gli="commit-import"]').click(); await settle();
  const project=api.state().projects.find(p=>p.id===api.state().activeProjectId);
  assert.equal(project.goLiveIssues.length,2);
  assert.equal(project.goLiveIssues[0].extras[0].value,'0007');
  assert.equal(api.parseBackup(api.payload(api.state())).projects.find(p=>p.id===project.id).goLiveIssues[1].title,'Printer issue');
  assert.ok(db.calls.length>0);
});

test('Go-Live issues link one task and synchronize status from either editor', async t => {
 const {api,document,window,db}=await app(t);
 api.showTab('specs');
 await api.action(document.querySelector('[data-action="project-view"][data-view="go-live-issues"]'));
 const ui=api.hub.goLiveIssues;
 await ui.handle(document.querySelector('[data-gli="new"]'));
 const issueField=(name,value)=>{
  const el=document.getElementById('gliEdit-'+name);
  el.value=value;
  el.dispatchEvent(new window.Event('input',{bubbles:true}));
 };
 issueField('title','Printer labels unavailable');
 issueField('reference','GL-0007');
 issueField('status','On hold');
 issueField('priority','High');
 submitLocal(window,document.getElementById('gliIssueForm'));
 await settle();
 const projectId=api.state().activeProjectId;
 const issue=()=>api.state().projects.find(project=>project.id===projectId).goLiveIssues[0];
 const button=()=>document.querySelector('[data-action="project-source-task"][data-source="issue"]');
 assert.match(button().textContent,/Create task/);
 await api.action(button());
 const form=document.getElementById('editForm');
 assert.equal(form.elements.task.value,'Printer labels unavailable');
 assert.equal(form.elements.priority.value,'High');
 assert.equal(form.elements.boardStatus.value,'blocked');
 api.saveEdit(form);
 await settle();
 const taskId=api.state().tasks[0].id;
 const task=()=>api.state().tasks.find(row=>row.id===taskId);
 assert.equal(task().goLiveIssueId,issue().id);
 assert.equal(task().linkId,projectId);
 assert.equal(button().textContent,'Open task');
 await api.action(button());
 assert.match(document.getElementById('modalBody').textContent,/GO-LIVE ISSUE/);
 assert.equal(api.state().tasks.length,1);
 api.closeModal();

 api.hub.moveTask(taskId,'doing');
 await settle();
 assert.equal(issue().status,'In progress');
 const savedTask=copy(db.row.document.data.tasks[0]);
 await ui.handle(document.querySelector('[data-gli="edit"]'));
 issueField('status','Resolved');
 submitLocal(window,document.getElementById('gliIssueForm'));
 await settle();
 assert.equal(task().done,true);
 assert.ok(task().doneDate);
 assert.deepEqual(db.row.document.data.tasks[0],savedTask);
 assert.equal(api.parseBackup(api.payload(api.state())).tasks[0].boardStatus,'done');

 api.hub.moveTask(taskId,'todo');
 await settle();
 assert.equal(issue().status,'Open');
 assert.equal(task().doneDate,'');
 const issueId=issue().id;
 await ui.handle(document.querySelector('[data-gli="open-import"]'));
 const paste=document.getElementById('gliPaste');
 paste.value='Issue ID / reference\tStatus\ngl-0007\tIn progress';
 paste.dispatchEvent(new window.Event('input',{bubbles:true}));
 await ui.handle(document.querySelector('[data-gli="preview-paste"]'));
 await ui.handle(document.querySelector('[data-gli="commit-import"]'));
 await settle();
 assert.equal(api.state().projects.find(project=>project.id===projectId).goLiveIssues.length,1);
 assert.equal(issue().id,issueId);
 assert.equal(task().goLiveIssueId,issueId);
 assert.equal(task().boardStatus,'doing');
 assert.equal(issue().status,'In progress');
 api.hub.standup.open(projectId);
 const row=document.querySelector('[data-report-item="'+task().projectItemId+'"]');
 assert.match(row.querySelector('summary').textContent,/Linked task/);
 assert.equal(row.open,false);
 assert.equal(api.state().specs[0].goLiveIssueId,issue().id);
});

async function openGoLiveForLinkedWork(ctx) {
 const {api,document}=ctx;
 api.showTab('specs');
 await api.action(document.querySelector('[data-action="project-view"][data-view="go-live-issues"]'));
 return api.hub.goLiveIssues;
}
function setGoLiveField(ctx,selector,value) {
 const el=ctx.document.querySelector(selector);
 el.value=value;
 el.dispatchEvent(new ctx.window.Event('input',{bubbles:true}));
}
async function addGoLiveForLinkedWork(ctx,title,child) {
 const {api,document,window}=ctx;
 const ui=await openGoLiveForLinkedWork(ctx);
 await ui.handle(document.querySelector('[data-gli="new"]'));
 setGoLiveField(ctx,'#gliEdit-title',title);
 setGoLiveField(ctx,'#gliEdit-status','Open');
 if(child) {
  await ui.handle(document.querySelector('[data-gli="add-sub-item"]'));
  setGoLiveField(ctx,'[data-gli-sub="title"]',child);
  setGoLiveField(ctx,'[data-gli-sub="taskType"]','Ticket');
 }
 submitLocal(window,document.getElementById('gliIssueForm'));
 await settle();
 return api.state().projects.find(project=>project.id===api.state().activeProjectId).goLiveIssues.at(-1).id;
}
async function linkGoLiveItem(ctx,issueId,choice='new',alreadyHasTask=false) {
 const {api,document}=ctx;
 const action=alreadyHasTask?'project-link-issue-item':'project-source-task';
 const button=document.querySelector('[data-action="'+action+'"][data-source="issue"][data-id="'+issueId+'"]');
 assert.ok(button);
 await api.action(button);
 const form=document.getElementById('editForm');
 assert.equal(form.elements.taskType.disabled,false);
 form.elements.issueTaskItem.value=choice;
 api.saveEdit(form);
 await settle();
 return api.state().tasks.find(row=>row.goLiveIssueId===issueId);
}

test('Go-Live issues share editable fields and sub-items with Tasks and Project Items after retyping the task',async t=>{
 const ctx=await app(t),{api,document,window}=ctx;
 const issueId=await addGoLiveForLinkedWork(ctx,'Warehouse issue','Confirm label size');
 const linked=await linkGoLiveItem(ctx,issueId);
 const task=()=>api.state().tasks.find(row=>row.id===linked.id);
 const item=()=>api.state().specs.find(row=>row.id===linked.projectItemId);
 const issue=()=>api.state().projects.find(p=>p.id===linked.sourceProjectId).goLiveIssues.find(row=>row.id===issueId);
 assert.equal(item().subItems[0].id,task().subTasks[0].id);
 assert.equal(task().subTasks[0].taskType,'Ticket');

 api.editRecord('tasks',linked.id);
 let form=document.getElementById('editForm');
 fill(form,{task:'Warehouse issue updated',taskType:'Custom',dueDate:'2026-11-26',priority:'Critical',remarks:'Inspect the label stock',customLink:'Warehouse ticket review'});
 form.elements.taskType.dispatchEvent(new window.Event('change',{bubbles:true}));
 form.querySelector('[data-task-field="taskType"]').value='Custom';
 api.saveEdit(form);
 await settle();
 assert.equal(task().taskType,'Custom');
 assert.equal(task().sourceProjectId,linked.sourceProjectId);
 assert.equal(issue().title,'Warehouse issue updated');
 assert.equal(issue().description,'Inspect the label stock');
 assert.equal(issue().priority,'Critical');
 assert.equal(item().priority,'A');
 assert.equal(item().dueDate,'2026-11-26');
 assert.equal(item().subItems[0].taskType,'Custom');

 api.editRecord('specs',linked.projectItemId);
 fill(document.getElementById('editForm'),{description:'Warehouse delivery review',priority:'C',status:'Testing',feedback:'Ready for review'});
 api.saveEdit(document.getElementById('editForm'));
 await settle();
 assert.equal(task().task,'Warehouse delivery review');
 assert.equal(task().priority,'Low');
 assert.equal(task().boardStatus,'doing');
 assert.equal(issue().status,'Testing');
 assert.equal(issue().resolution,'Ready for review');

 const ui=await openGoLiveForLinkedWork(ctx);
 await ui.handle(document.querySelector('[data-gli="edit"]'));
 await ui.handle(document.querySelector('[data-gli="add-sub-item"]'));
 setGoLiveField(ctx,'[data-gli-sub-index="1"] [data-gli-sub="title"]','Test printed sample');
 setGoLiveField(ctx,'[data-gli-sub-index="1"] [data-gli-sub="taskType"]','Project');
 setGoLiveField(ctx,'#gliEdit-dueDate','2026-11-30');
 submitLocal(window,document.getElementById('gliIssueForm'));
 await settle();
 assert.equal(task().subTasks.length,2);
 assert.equal(task().subTasks[1].title,'Test printed sample');
 assert.equal(task().dueDate,'2026-11-30');
 assert.equal(item().subItems[1].taskType,'Project');
 const reopened=api.parseBackup(api.payload(api.state()));
 assert.equal(reopened.tasks.find(row=>row.id===linked.id).subTasks.length,2);
 assert.equal(reopened.tasks.find(row=>row.id===linked.id).taskType,'Custom');
 api.hub.standup.open(linked.sourceProjectId);
 assert.equal(document.querySelector('[data-report-item="'+linked.projectItemId+'"]').open,false);
 assert.equal(document.querySelector('[data-report-task="'+linked.id+'"]'),null);
});

test('Go-Live issues: creating a task for an existing parent cannot adopt its completed task',async t=>{
 const ctx=await app(t),{api,document,db}=ctx;
 const item=standupFixture(api,document);
 api.mutate(d=>{d.specs[0].status='Completed';});
 const earlierId=addMainTask(api,document,'Completed rollout');
 // Existing workspaces can have a task that shares the project item’s original progress.
 api.mutate(d=>Object.assign(d.tasks[0],{taskType:'Project',linkId:item.projectId,sourceProjectId:item.projectId,projectItemId:item.id}));
 await settle();
 const previous=copy(api.state().tasks[0]),parent=copy(api.state().specs[0]);
 assert.equal(previous.done,true);
 const issueId=await addGoLiveForLinkedWork(ctx,'New rollout check','Only this issue step');
 const created=await linkGoLiveItem(ctx,issueId,item.id);
 assert.notEqual(created.id,earlierId);assert.equal(created.parentItemId,item.id);
 assert.deepEqual(copy(created.subTasks.map(sub=>sub.title)),['Only this issue step']);
 assert.equal(created.done,false);assert.equal(api.state().tasks.length,2);
 assert.deepEqual(copy(api.state().tasks[0]),previous);assert.deepEqual(copy(api.state().specs[0]),parent);
 const restored=api.parseBackup(JSON.stringify(db.row.document));
 assert.deepEqual(copy(restored.tasks.find(t=>t.id===earlierId)),previous);
 assert.equal(restored.tasks.find(t=>t.id===created.id).subTasks.length,1);
});

test('Go-Live issues can link an existing Project Item and keep the older task and both sub-item lists', async t=>{
 const ctx=await app(t),{api,document}=ctx;
 const item=standupFixture(api,document);
 const legacyId=addMainTask(api,document,'Previous rollout task');
 addTaskSub(api,document,legacyId,'Keep the original step','Original notes','','Not started');
 const issueId=await addGoLiveForLinkedWork(ctx,'Existing rollout issue','Keep the issue step');
 const projectId=api.state().activeProjectId;
 api.mutate(d=>Object.assign(d.tasks.find(task=>task.id===legacyId),{
  taskType:'Project',linkId:projectId,goLiveIssueId:issueId,
 }));
 await settle();
 const linked=await linkGoLiveItem(ctx,issueId,item.id,true);
 assert.equal(linked.id,legacyId);
 assert.equal(linked.projectItemId,item.id);
 assert.equal(api.state().tasks.length,1);
 const titles=linked.subTasks.map(sub=>sub.title);
 assert.equal(titles.length,4);
 assert.ok(titles.includes('Keep the original step'));
 assert.ok(titles.includes('Keep the issue step'));
 assert.ok(titles.includes('Standard PO'));
});

test('Go-Live issues, linked tasks, and Project Items are deleted together from any of the three entry points',async t=>{
 const ctx=await app(t),{api,document,window,db}=ctx;
 const unaffected=await addGoLiveForLinkedWork(ctx,'Separate issue');
 for (const source of ['issue','task','item']) {
  const issueId=await addGoLiveForLinkedWork(ctx,'Remove work from '+source,'Delete the shared step');
  const linked=await linkGoLiveItem(ctx,issueId);
  const project=()=>api.state().projects.find(row=>row.id===linked.sourceProjectId);
  const remove=async()=>{
   if(source==='issue') {
    const ui=await openGoLiveForLinkedWork(ctx);
    await ui.handle(document.querySelector('[data-gli="delete"][data-id="'+issueId+'"]'));
   } else {
    api.editRecord(source==='item'?'specs':'tasks',source==='item'?linked.projectItemId:linked.id);
    await api.action(document.querySelector('#editForm [data-action="delete"]'));
   }
  };
  let confirmation='';
  window.confirm=message=>{confirmation=message;return false;};
  const writes=db.calls.length;
  await remove();
  assert.match(confirmation,/Go-Live issue.*task.*Project Item/);
  assert.match(confirmation,/1 sub-item/);
  assert.equal(db.calls.length,writes);
  assert.ok(project().goLiveIssues.some(row=>row.id===issueId));

  window.confirm=()=>true;
  await remove();
  await settle();
  assert.equal(api.state().tasks.some(row=>row.id===linked.id),false);
  assert.equal(api.state().specs.some(row=>row.id===linked.projectItemId),false);
  assert.equal(project().goLiveIssues.some(row=>row.id===issueId),false);
  assert.ok(project().goLiveIssues.some(row=>row.id===unaffected));
  assert.equal(db.calls.length,writes+1);
 }
});

test('Excel Report opens inside Validation Studio and does not save uploaded data', async t => {
  const {api,document,window,db}=await app(t);
  api.showTab('validator'); await settle();
  document.querySelector('[data-val="mode"][data-mode="excel-report"]').click(); await settle();
  const ui=api.hub.validator.excelReport;
  assert.ok(document.getElementById('valExcelReport'));
  const blob=await window.WorkHubValidatorFiles.workbook([{name:'Example',rows:[['Code','Description'],['0001','Alpha'],['0002','Beta']],width:2,escapeText:true}]);
  const calls=db.calls.length;
  await ui.loadFile({name:'example.xlsx',size:blob.size,arrayBuffer:()=>blob.arrayBuffer()});
  const area=document.getElementById('erList');area.value='0001\n0099';area.dispatchEvent(new window.Event('input',{bubbles:true}));
  await ui.handle({dataset:{er:'apply-filter'}});
  assert.deepEqual(copy(ui.snapshot().rows),[0]);
  assert.deepEqual(copy(ui.snapshot().filters[0].values),[{value:'0001',count:1},{value:'0099',count:0}]);
  assert.ok(document.querySelector('.er-live-card').nextElementSibling.classList.contains('er-report-card'));
  let liveCallback;const previousTimer=window.setTimeout;
  window.setTimeout=(callback,delay)=>{if(delay===100)liveCallback=callback;return 0;};
  const search=document.getElementById('erLiveText');search.focus();search.value='0001';search.setSelectionRange(4,4);
  search.dispatchEvent(new window.Event('input',{bubbles:true}));assert.equal(typeof liveCallback,'function');liveCallback();
  assert.equal(document.activeElement,search);assert.equal(search.selectionStart,4);
  assert.match(document.querySelector('.er-report-card').textContent,/1 matching rows/);
  window.setTimeout=previousTimer;
  assert.equal(db.calls.length,calls);
});

test('Excel Report selected-column filters and pasted extraction work in the integrated workspace', async t=>{
 const {api,document,window,db}=await app(t);api.showTab('validator');await settle();document.querySelector('[data-val="mode"][data-mode="excel-report"]').click();await settle();
 const ui=api.hub.validator.excelReport,blob=await window.WorkHubValidatorFiles.workbook([{name:'Data',width:3,rows:[['Code','Name','Status'],['0001','Alpha','Open'],['0002','Beta','Closed']]}]);
 await ui.loadFile({name:'example.xlsx',size:blob.size,arrayBuffer:()=>blob.arrayBuffer()});
 const calls=db.calls.length;
 const input=(id,value,type='input')=>{const el=document.getElementById(id);el.value=value;el.dispatchEvent(new window.Event(type,{bubbles:true}));};
 input('erLiveColumn','1','change');input('erLiveText','alpha'); // Uncheck before the debounced update renders.
 const checkbox=document.getElementById('erColumn-1');checkbox.checked=false;checkbox.dispatchEvent(new window.Event('change',{bubbles:true}));
 assert.equal(document.getElementById('erLiveText').value,'');
 assert.deepEqual([...document.getElementById('erLiveColumn').options].map(o=>o.value),['0','2']);
 assert.deepEqual([...document.getElementById('erFilterColumn').options].map(o=>o.value),['0','2']);
 const paste=new window.Event('paste',{bubbles:true,cancelable:true});Object.defineProperty(paste,'clipboardData',{value:{getData:type=>type==='text/plain'?'North\tPlantA\t0001\nSouth\tPlantB\t0009':''}});
 document.getElementById('erList').dispatchEvent(paste);assert.equal(paste.defaultPrevented,true);
 input('erPasteColumn','2','change');document.querySelector('[data-er="use-paste-column"]').click();await settle();
 assert.equal(document.getElementById('erList').value,'0001\n0009');
 document.querySelector('[data-er="apply-filter"]').click();await settle();
 assert.deepEqual(copy(ui.snapshot().filters[0].values),[{value:'0001',count:1},{value:'0009',count:0}]);
 assert.deepEqual(copy(ui.snapshot().rows),[0]);
 const first=document.getElementById('erColumn-0');first.checked=false;first.dispatchEvent(new window.Event('change',{bubbles:true}));
 assert.equal(ui.snapshot().filters.length,0);assert.deepEqual(copy(ui.snapshot().rows),[0,1]);
 assert.ok(document.querySelector('.er-live-card').nextElementSibling.classList.contains('er-report-card'));
 assert.equal(db.calls.length,calls);
});

test('Visual refinement: every section retains navigation, data and working controls',async t=>{
 const {api,document,window,db}=await app(t),buttons=[...document.querySelectorAll('#tabs button[data-tab]')],before=JSON.parse(api.payload(api.state())).data,calls=db.calls.length;
 for(const section of ['home','tickets','tasks','schedule','specs','notes','knowledge','processhub','files','handover','waiting','studio','lab','validator','snippets']){
  api.showTab(section);api.hub.visualRefinement.measureNavigation();
  assert.equal(document.body.dataset.vs,'ready');assert.equal(document.getElementById('view').dataset.vsPage,section);
  for(const button of buttons)assert.equal(document.querySelector('#tabs button[data-tab="'+button.dataset.tab+'"]'),button);
 }
 api.showTab('tickets');api.editRecord('tickets');const input=document.getElementById('editForm').elements.namedItem('description');input.value='Unsaved visual test';input.focus();input.setSelectionRange(3,7);
 api.hub.visualRefinement.mount('tickets');assert.equal(document.activeElement,input);assert.equal(input.value,'Unsaved visual test');assert.equal(input.selectionStart,3);
 assert.equal(db.calls.length,calls);assert.deepEqual(JSON.parse(api.payload(api.state())).data,before);
});

test('User access: restricted Settings hide unavailable actions, search entries and later launchers while retaining account controls',async t=>{
 const {api,document,window,db}=await app(t),C=window.WorkHubAccessCatalog,before=copy(api.state()),calls=db.calls.length,owner=api.access.snapshot();
 const permissions=C.preset('hidden');permissions.home=C.preset().home;permissions.tasks={mode:'use',create:true};
 db.access={...owner,role:'member',version:2,permissions};await api.access.load(api.cloud.user);api.showTab('home');await settle();
 for(const selector of ['#hubSettingsHeader','#websiteDesignButton','[data-batch="settings"]','[data-wl="fields"]','[data-hub="tool"][data-tool="theme"]','[data-action="project-management"]','[data-action="manage-mm-areas"]','[data-action="charge-codes"]','[data-action="edit-lists"]','#claimSettingsButton','#leaveBalanceSettingsButton','#leaveTypeSettingsButton','#recipientSettingsButton','#momoAdventureSettings','#momentsSettings','#atmosphereSettings','#soundscapeSettings','#experienceSettingsButton','#backupButton','#exportButton','#restoreButton','#workspaceResetButton','#storageManagerButton','#driveSettingsButton','#workhubUserManagement']){
  const button=document.querySelector('#settingsMenu '+selector);assert.ok(button,selector);assert.equal(button.closest('.settings-entry').hidden,true,selector);
 }
 for(const id of ['cloudAccountButton','cloudSignOut','cloudReload'])assert.equal(document.getElementById(id).closest('.settings-entry').hidden,false,id);
 api.hub.chromeUX.open();const search=document.getElementById('settingsSearch');search.value='project';search.dispatchEvent(new window.Event('input',{bubbles:true}));assert.equal(document.querySelectorAll('.settings-entry:not([hidden])').length,0);assert.equal(document.getElementById('settingsNoResults').hidden,false);
 document.getElementById('settingsSearchClear').click();document.getElementById('hubSettingsHeader').click();await settle();assert.equal(document.getElementById('hubHeaderForm'),null);assert.match(document.getElementById('toast').textContent,/permissions/);
 const later=document.createElement('button');later.id='restrictedLaterSetting';later.textContent='Later workspace setting';let clicked=0;later.onclick=()=>clicked++;document.getElementById('hubSettingsAppearance').append(later);await settle();assert.equal(later.closest('.settings-entry').hidden,true);later.click();assert.equal(clicked,0);
 assert.deepEqual(copy(api.state()),before);assert.equal(db.calls.length,calls);
 db.access={...owner,version:3};await api.access.load(api.cloud.user);api.showTab('home');await settle();assert.equal(document.getElementById('hubSettingsHeader').closest('.settings-entry').hidden,false);assert.equal(later.closest('.settings-entry').hidden,false);assert.equal(document.querySelector('#settingsMenu [data-hub="tool"][data-tool="theme"]').hidden,false);
 const readOnly=C.preset('view');db.access={...owner,role:'member',version:4,permissions:readOnly};await api.access.load(api.cloud.user);api.showTab('tasks');document.querySelector('#settingsMenu [data-hub="tool"][data-tool="theme"]').click();await settle();assert.equal(document.querySelector('#tabs [aria-current="page"]').dataset.tab,'tasks');assert.equal(document.getElementById('hubTheme'),null);
});

test('User access: Quick add and commands follow target Create permission and reject shortcuts after access changes',async t=>{
 const {api,document,window,db}=await app(t),C=window.WorkHubAccessCatalog,owner=api.access.snapshot(),permissions=C.preset('hidden');
 permissions.home=C.preset().home;permissions.validator={mode:'view'};permissions.tasks={mode:'use',create:true};permissions.schedule={mode:'use',create:true};permissions.specs={mode:'view'};permissions.waiting={mode:'view'};
 db.access={...owner,role:'member',version:2,permissions};await api.access.load(api.cloud.user);api.showTab('validator');await api.hub.handle({dataset:{hub:'quick'}});
 assert.deepEqual([...document.querySelectorAll('#modalBody [data-hub]')].map(b=>b.dataset.hub),['new-task','new-range']);
 document.querySelector('#modalBody [data-hub="new-task"]').click();await settle();const form=document.getElementById('editForm');assert.equal(form.dataset.group,'tasks');fill(form,{task:'Created from a permitted shortcut',taskType:'Custom'});const calls=db.calls.length;form.dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));await settle();assert.equal(api.state().tasks.length,1,document.getElementById('toast').textContent);assert.equal(db.calls.length,calls+1);api.closeModal();
 await api.hub.handle({dataset:{hub:'quick'}});document.querySelector('#modalBody [data-hub="new-range"]').click();await settle();assert.ok(document.getElementById('scheduleForm'));assert.equal(api.access.feature(document.getElementById('scheduleForm')),'schedule');api.closeModal();
 await api.hub.handle({dataset:{hub:'commands'}});const commands=document.getElementById('hubCommandResults').textContent;assert.match(commands,/Add task/);assert.doesNotMatch(commands,/Add ticket|Add knowledge note|Open Tickets|Open Knowledge|Start work timer/);api.closeModal();
 await assert.rejects(api.hub.handle({dataset:{hub:'command',id:'new-ticket'}}),/cannot/);assert.equal(document.getElementById('editForm'),null);
 await api.hub.handle({dataset:{hub:'quick'}});const stale=document.querySelector('#modalBody [data-hub="new-task"]'),title=document.getElementById('modalTitle').textContent;
 db.access={...db.access,version:3,permissions:C.preset('view')};await api.access.load(api.cloud.user);api.access.apply();assert.equal(document.querySelector('[data-hub="quick"]').hidden,true);stale.click();await settle();assert.equal(document.getElementById('editForm'),null);assert.equal(document.getElementById('modalTitle').textContent,title);assert.match(document.getElementById('toast').textContent,/cannot/);
 await assert.rejects(api.hub.handle({dataset:{hub:'new-task'}}),/cannot/);assert.equal(api.state().tasks.length,1);assert.equal(db.calls.length,calls+1);
 db.access={...owner,version:4};await api.access.load(api.cloud.user);api.showTab('home');await api.hub.handle({dataset:{hub:'quick'}});assert.equal(document.querySelectorAll('#modalBody [data-hub]').length,6);assert.equal(document.querySelector('[data-hub="quick"]').hidden,false);
});

test('User access: permitted personal Settings save independently of the current read-only screen',async t=>{
 const {api,document,window,db}=await app(t),C=window.WorkHubAccessCatalog,permissions=C.preset('view');permissions.workspace=C.preset().workspace;
 db.access={...api.access.snapshot(),role:'member',version:2,permissions};await api.access.load(api.cloud.user);api.showTab('tasks');const tasks=copy(api.state().tasks),calls=db.calls.length;
 const header=document.getElementById('hubSettingsHeader');assert.equal(header.closest('.settings-entry').hidden,false);header.click();await settle();const form=document.getElementById('hubHeaderForm');form.elements.namedItem('workspace').value='My permitted title';form.dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));await settle();assert.equal(api.state().workhub.preferences.workspace,'My permitted title');assert.equal(db.calls.length,calls+1);assert.deepEqual(copy(api.state().tasks),tasks);
});

test('Kept experience integration: icon and loading previews save privately, survive backup and preserve renamed moving letters',async t=>{
 const {api,document,window,db}=await app(t);api.hub.setTool('theme');api.showTab('studio');let f=document.getElementById('hubTheme');const before=db.calls.length;
 f.elements.brandMode.value='initials';f.elements.brandInitials.value='HK';f.elements.loadingStyle.value='illustrated';f.elements.brandMode.dispatchEvent(new window.Event('input',{bubbles:true}));
 assert.equal(document.querySelector('[data-ea-icon]').textContent,'HK');assert.match(document.querySelector('link[rel~="icon"]').href,/data:image\/svg\+xml/);assert.equal(api.state().workhub.preferences.branding,undefined);assert.equal(db.calls.length,before);assert.equal(document.querySelector('[data-ea-loading]').dataset.eaLoading,'illustrated');
 f.dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));await settle();assert.equal(db.calls.length,before+1);assert.equal(api.state().workhub.preferences.branding.initials,'HK');assert.equal(api.parseBackup(api.payload(api.state())).workhub.preferences.loadingStyle,'illustrated');
 api.mutate(d=>d.workhub.preferences.workspace='My Renamed Hub');assert.equal(document.querySelector('[data-brand-home]').textContent,'My Renamed Hub');assert.equal(document.querySelectorAll('[data-brand-home] span').length>0,true);assert.equal(document.querySelector('[data-ea-icon]').textContent,'HK');
 api.cloud.user={id:'other-account'};api.cloud.ready=false;api.showTab('home');assert.equal(document.querySelector('[data-ea-icon]'),null);assert.doesNotMatch(document.querySelector('link[rel~="icon"]')?.getAttribute('href')||'',/HK/);
});
test('Kept experience integration: launcher preserves an unfinished form on cancel, passes the original file and rejects revoked targets',async t=>{
 const {api,document,window,db}=await app(t),file={name:'source.json',type:'application/json',size:23};api.editRecord('tasks');const form=document.getElementById('editForm');fill(form,{task:'Unsaved draft'});window.confirm=()=>false;
 await api.hub.fileLauncher.open(file);assert.equal(document.getElementById('editForm'),form);assert.equal(document.getElementById('flChooser'),null);
 window.confirm=()=>true;await api.hub.fileLauncher.open(file);assert.ok(document.querySelector('[data-target="reader"]'));const writes=db.calls.length;let loaded;api.hub.reader.loadFile=async f=>{loaded=f;};await api.hub.fileLauncher.launch('reader');assert.equal(loaded,file);assert.equal(api.hub.currentTool(),'reader');assert.equal(db.calls.length,writes);
 await api.hub.fileLauncher.open(file);const owner=api.access.snapshot();db.access={...owner,role:'member',version:3,permissions:window.WorkHubAccessCatalog.preset('view')};await api.access.load(api.cloud.user);await assert.rejects(api.hub.fileLauncher.launch('reader'),/no longer available/);assert.equal(loaded,file);
 api.cloud.user={id:'other'};api.showTab('home');assert.equal(api.hub.fileLauncher.snapshot().name,'');assert.equal(document.getElementById('flChooser'),null);
});
test('Kept experience integration: grouped search previews records, keyboard opens a selected action and respects record permissions',async t=>{
 const {api,document,window,db}=await app(t);addWishlistTicket(api,document);api.closeModal();await api.hub.handle({dataset:{hub:'commands'}});const q=document.getElementById('hubCommandQuery');assert.ok(document.querySelector('.cp-group[aria-label="Pages"]'));assert.ok(document.querySelector('.cp-group[aria-label="Records"]'));assert.ok(document.querySelector('.cp-group[aria-label="Actions"]'));
 q.value='Add task';q.dispatchEvent(new window.Event('input',{bubbles:true}));assert.match(document.getElementById('hubCommandPreview').textContent,/Add task/);q.dispatchEvent(new window.KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}));await settle();assert.equal(document.getElementById('editForm').dataset.group,'tasks');api.closeModal();
 const owner=api.access.snapshot();db.access={...owner,role:'member',version:2,permissions:window.WorkHubAccessCatalog.preset('view')};db.access.permissions.tickets={mode:'hidden'};await api.access.load(api.cloud.user);await api.hub.handle({dataset:{hub:'commands'}});assert.equal(document.querySelectorAll('[data-hub="ticket"]').length,0);assert.doesNotMatch(document.getElementById('hubCommandResults').textContent,/Add task/);
});
test('Kept experience integration: summary preview downloads only selected data and discards stale async renders',async t=>{
 const {api,document,window,db}=await app(t);addWishlistTicket(api,document);api.closeModal();const drawn=[],revoked=[];let complete;
 const ctx={fillRect(){},beginPath(){},moveTo(){},lineTo(){},stroke(){},roundRect(){},fill(){},fillText(text){drawn.push(text);},measureText(text){return{width:String(text).length*11};}};
 window.HTMLCanvasElement.prototype.getContext=()=>ctx;window.HTMLCanvasElement.prototype.toBlob=function(callback,mime){complete=()=>callback(new Blob(['image'],{type:mime}));};window.URL.createObjectURL=()=> 'blob:summary-test';window.URL.revokeObjectURL=url=>revoked.push(url);let downloads=0;window.HTMLAnchorElement.prototype.click=()=>downloads++;
 const before=db.calls.length;await api.hub.summaryCards.open();const checkbox=document.querySelector('[data-sc-select][value^="tickets:"]');checkbox.checked=true;checkbox.dispatchEvent(new window.Event('change',{bubbles:true}));const pending=api.hub.summaryCards.preview();assert.equal(api.hub.summaryCards.snapshot().busy,true);complete();await pending;assert.equal(api.hub.summaryCards.snapshot().prepared,true);assert.ok(document.querySelector('#scPreview img'));api.hub.summaryCards.download();assert.equal(downloads,1);assert.ok(drawn.includes('Ticket'.toUpperCase()+'  /  01'));assert.equal(db.calls.length,before);
 const ownerProfile=api.access.snapshot();db.access={...ownerProfile,role:'member',version:8,permissions:window.WorkHubAccessCatalog.preset('view')};await api.access.load(api.cloud.user);assert.throws(()=>api.hub.summaryCards.download(),/changed/);assert.equal(api.hub.summaryCards.snapshot().prepared,false);db.access={...ownerProfile,version:9};await api.access.load(api.cloud.user);
 document.getElementById('scTitle').value='Changed title';document.getElementById('scTitle').dispatchEvent(new window.Event('input',{bubbles:true}));assert.equal(api.hub.summaryCards.snapshot().prepared,false);assert.ok(revoked.length);const pending2=api.hub.summaryCards.preview();api.cloud.user={id:'other'};api.showTab('home');complete();await pending2;assert.equal(api.hub.summaryCards.snapshot().prepared,false);assert.equal(document.getElementById('scWorkspace'),null);assert.throws(()=>api.hub.summaryCards.download(),/changed/);
});
test('Kept experience compatibility: older restricted accounts keep their exact appearance document while saving permitted tasks',async t=>{
 const original=await app(t);addWishlistTicket(original.api,original.document);await settle();const row=copy(original.db.row);delete row.document.data.workhub.preferences.branding;delete row.document.data.workhub.preferences.loadingStyle;const preferences=JSON.stringify(row.document.data.workhub.preferences);
 const ctx=await app(t,{remote:row,login:false}),{api,document,window,db}=ctx,C=window.WorkHubAccessCatalog,permissions=C.preset('view');permissions.tasks={mode:'use',create:true};db.access={userId:'11111111-1111-4111-8111-111111111111',role:'member',status:'active',version:2,permissions,needsPassword:false};await api.loadCloud(sessionUser);
 assert.equal(JSON.stringify(api.state().workhub.preferences),preferences);api.editRecord('tasks');fill(document.getElementById('editForm'),{task:'Permitted task from an older workspace',taskType:'Custom'});api.saveEdit(document.getElementById('editForm'));await settle();assert.equal(api.state().tasks.length,1);assert.equal(JSON.stringify(db.row.document.data.workhub.preferences),preferences);assert.equal(db.row.document.data.workhub.preferences.branding,undefined);assert.equal(db.row.document.data.workhub.preferences.loadingStyle,undefined);
 api.hub.setTool('theme');api.showTab('studio');assert.equal(document.querySelector('#hubTheme [name=brandMode]').value,'default');assert.equal(document.querySelector('#hubTheme [name=loadingStyle]').value,'animated');
});

test('Written procedures: example saves, edits, reorders and reopens from the account and backup without becoming animated',async t=>{
 const {api,document,window,db}=await app(t);api.showTab('processhub');assert.ok(document.getElementById('rehearsalRoot'));const before=JSON.stringify(window.WorkHubRehearsalEngine.library(api.state()));
 await api.hub.procedures.handle({dataset:{procedure:'tab',mode:'written'}});assert.ok(document.getElementById('writtenProcedures'));assert.equal(document.getElementById('rehearsalRoot'),null);await api.hub.procedures.handle({dataset:{procedure:'example'}});let form=document.getElementById('wpProcedureForm');assert.equal(form.dataset.owner,api.cloud.user.id);assert.equal(document.querySelector('[data-wp-field=name]').value,'How to handle a CR Form');
 const name=document.querySelector('[data-wp-field=name]');name.value='Our CR Form procedure';name.dispatchEvent(new window.Event('input',{bubbles:true}));const snapshot=api.hub.procedures.snapshot(),second=snapshot.draft.steps[1].id;await api.hub.procedures.handle({dataset:{procedure:'move',id:second,direction:'-1'}});form=document.getElementById('wpProcedureForm');form.dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));await settle();
 const p=api.state().workhub.processes.find(p=>p.kind==='procedure');assert.equal(p.name,'Our CR Form procedure');assert.equal(p.steps[0].title,'Review the form for completeness');assert.equal(db.row.document.data.workhub.processes.find(r=>r.id===p.id).steps.length,6);assert.equal(JSON.stringify(window.WorkHubRehearsalEngine.library(api.state())),before);assert.equal(api.parseBackup(api.payload(api.state())).workhub.processes.find(r=>r.id===p.id).kind,'procedure');
 await api.hub.procedures.handle({dataset:{procedure:'edit'}});const instructions=document.querySelector('[data-wp-field=notes]');instructions.value='Follow our maintained approval matrix.';instructions.dispatchEvent(new window.Event('input',{bubbles:true}));const mounted=document.getElementById('wpProcedureForm');api.showTab('processhub');assert.equal(document.getElementById('wpProcedureForm'),mounted);api.hub.procedures.save(mounted);await settle();
 const reopened=await app(t,{remote:copy(db.row),login:false});await reopened.api.loadCloud(sessionUser);await reopened.api.hub.procedures.open(p.id);assert.match(reopened.document.getElementById('wpReader').textContent,/maintained approval matrix/);assert.equal(reopened.api.hub.processHubMode(),'written');reopened.api.validate(reopened.api.state());
});
test('Written procedures: reading checks and searching do not save, and animated playback can still be selected',async t=>{
 const {api,document,window,db}=await app(t);api.showTab('processhub');await api.hub.procedures.handle({dataset:{procedure:'tab',mode:'written'}});await api.hub.procedures.handle({dataset:{procedure:'example'}});api.hub.procedures.save(document.getElementById('wpProcedureForm'));await settle();const writes=db.calls.length,record=JSON.stringify(api.state().workhub.processes);
 const check=document.querySelector('[data-wp-reviewed]');check.checked=true;check.dispatchEvent(new window.Event('change',{bubbles:true}));const checklist=document.querySelector('[data-wp-check]');checklist.checked=true;checklist.dispatchEvent(new window.Event('change',{bubbles:true}));assert.match(document.getElementById('wpReadingCount').textContent,/1 of 6/);const search=document.getElementById('wpSearch');search.value='no matches';search.dispatchEvent(new window.Event('input',{bubbles:true}));assert.equal(document.querySelectorAll('.wp-card').length,0);assert.equal(document.getElementById('wpSearch'),search);await settle();assert.equal(db.calls.length,writes);assert.equal(JSON.stringify(api.state().workhub.processes),record);
 await api.hub.procedures.handle({dataset:{procedure:'tab',mode:'animated'}});assert.ok(document.getElementById('rehearsalRoot'));assert.equal(document.getElementById('wpReader'),null);assert.equal(window.WorkHubRehearsalEngine.library(api.state()).some(p=>p.name.includes('CR Form')),false);await api.hub.procedures.handle({dataset:{procedure:'tab',mode:'written'}});assert.match(document.getElementById('wpReadingCount').textContent,/1 of 6/);
});
test('Written procedures: read-only access rejects stale create, edit, archive, delete and export actions',async t=>{
 const {api,document,window,db}=await app(t);api.showTab('processhub');await api.hub.procedures.handle({dataset:{procedure:'tab',mode:'written'}});await api.hub.procedures.handle({dataset:{procedure:'example'}});api.hub.procedures.save(document.getElementById('wpProcedureForm'));await settle();const p=api.state().workhub.processes.find(p=>p.kind==='procedure'),owner=api.access.snapshot(),before=JSON.stringify(p),writes=db.calls.length;db.access={...owner,role:'member',version:2,permissions:window.WorkHubAccessCatalog.preset('view')};await api.access.load(api.cloud.user);api.showTab('processhub');
 assert.equal(document.querySelector('[data-procedure=example]'),null);for(const op of ['new','edit','duplicate','archive','delete','download'])await assert.rejects(api.hub.procedures.handle({dataset:{procedure:op}}),/permissions|account/i);assert.equal(JSON.stringify(api.state().workhub.processes.find(r=>r.id===p.id)),before);assert.equal(db.calls.length,writes);
});
test('Written procedures: account changes during confirmation cannot discard or save another account draft',async t=>{
 const {api,document,window,db}=await app(t);api.showTab('processhub');await api.hub.procedures.handle({dataset:{procedure:'tab',mode:'written'}});await api.hub.procedures.handle({dataset:{procedure:'example'}});const stale=document.getElementById('wpProcedureForm');let decide;window.WorkHubDialogs.confirm=()=>new Promise(resolve=>decide=resolve);const action=api.hub.procedures.handle({dataset:{procedure:'cancel'}});await settle();api.cloud.user={id:'another-owner'};api.showTab('home');decide(true);await assert.rejects(action,/account|permissions/i);assert.equal(api.hub.procedures.snapshot().draft,null);assert.throws(()=>api.hub.procedures.save(stale),/Reopen|account|editor/i);assert.equal(db.calls.length,0);
});
test('Written procedures: stale saves retain the draft and search opens saved written procedures through the existing command guard',async t=>{
 const {api,document,window}=await app(t);api.showTab('processhub');await api.hub.procedures.handle({dataset:{procedure:'tab',mode:'written'}});await api.hub.procedures.handle({dataset:{procedure:'example'}});api.hub.procedures.save(document.getElementById('wpProcedureForm'));await settle();const p=api.state().workhub.processes.find(p=>p.kind==='procedure');await api.hub.procedures.handle({dataset:{procedure:'edit'}});const form=document.getElementById('wpProcedureForm');api.mutate(d=>d.workhub.processes.find(r=>r.id===p.id).description='Updated elsewhere');assert.throws(()=>api.hub.procedures.save(form),/changed/);assert.ok(api.hub.procedures.snapshot().draft);window.confirm=()=>true;await api.hub.procedures.handle({dataset:{procedure:'cancel'}});
 await api.hub.handle({dataset:{hub:'commands'}});const q=document.getElementById('hubCommandQuery');q.value='CR Form';q.dispatchEvent(new window.Event('input',{bubbles:true}));const result=document.querySelector('[data-id="written:'+p.id+'"]');assert.ok(result);result.click();await settle();assert.ok(document.getElementById('wpReader'));assert.equal(api.hub.processHubMode(),'written');
});
test('Written procedures: real form submissions distinguish Create from Edit permission',async t=>{
 const {api,document,window,db}=await app(t);api.showTab('processhub');await api.hub.procedures.handle({dataset:{procedure:'tab',mode:'written'}});await api.hub.procedures.handle({dataset:{procedure:'example'}});api.hub.procedures.save(document.getElementById('wpProcedureForm'));await settle();const owner=api.access.snapshot(),permissions=window.WorkHubAccessCatalog.preset('view');permissions.processhub={mode:'use',edit:true};db.access={...owner,role:'member',version:2,permissions};await api.access.load(api.cloud.user);
 await api.hub.procedures.handle({dataset:{procedure:'edit'}});let f=document.getElementById('wpProcedureForm');assert.ok(f.dataset.id);const name=document.querySelector('[data-wp-field=name]');name.value='Edited with Edit permission';name.dispatchEvent(new window.Event('input',{bubbles:true}));f.dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));await settle();assert.equal(api.state().workhub.processes.find(p=>p.kind==='procedure').name,'Edited with Edit permission',document.getElementById('toast').textContent);
 permissions.processhub={mode:'use',create:true};db.access={...owner,role:'member',version:3,permissions};await api.access.load(api.cloud.user);await api.hub.procedures.handle({dataset:{procedure:'example'}});f=document.getElementById('wpProcedureForm');assert.equal(f.dataset.id,'');f.dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));await settle();assert.equal(api.state().workhub.processes.filter(p=>p.kind==='procedure').length,2,document.getElementById('toast').textContent);
});

test('Written procedures: library duplicate, archive, restore, delete undo and Markdown download preserve saved instructions',async t=>{
 const {api,document,window,db}=await app(t);api.showTab('processhub');await api.hub.procedures.handle({dataset:{procedure:'tab',mode:'written'}});await api.hub.procedures.handle({dataset:{procedure:'example'}});api.hub.procedures.save(document.getElementById('wpProcedureForm'));await settle();const original=copy(api.state().workhub.processes.find(p=>p.kind==='procedure'));
 await api.hub.procedures.handle({dataset:{procedure:'duplicate'}});await settle();let duplicate=api.state().workhub.processes.find(p=>p.kind==='procedure'&&p.id!==original.id);assert.equal(duplicate.name,original.name+' (copy)');assert.notEqual(duplicate.steps[0].id,original.steps[0].id);assert.equal(duplicate.steps[0].notes,original.steps[0].notes);
 await api.hub.procedures.handle({dataset:{procedure:'archive'}});await settle();assert.equal(api.state().workhub.processes.find(p=>p.id===duplicate.id).archived,true);await api.hub.procedures.handle({dataset:{procedure:'archive-view'}});assert.equal(document.querySelectorAll('.wp-card').length,1);await api.hub.procedures.open(duplicate.id);await api.hub.procedures.handle({dataset:{procedure:'archive'}});await settle();assert.equal(api.state().workhub.processes.find(p=>p.id===duplicate.id).archived,false);
 await api.hub.procedures.open(duplicate.id);await api.hub.procedures.handle({dataset:{procedure:'archive'}});await api.hub.procedures.open(duplicate.id);window.WorkHubDialogs.confirm=async()=>true;await api.hub.procedures.handle({dataset:{procedure:'delete'}});await settle();assert.equal(api.state().workhub.processes.some(p=>p.id===duplicate.id),false);await api.hub.procedures.handle({dataset:{procedure:'undo'}});await settle();assert.equal(api.state().workhub.processes.find(p=>p.id===duplicate.id).archived,true);assert.equal(api.state().workhub.processes.find(p=>p.id===duplicate.id).steps[0].notes,original.steps[0].notes);
 let downloaded,blob;window.URL.createObjectURL=value=>{blob=value;return 'blob:procedure-test';};window.URL.revokeObjectURL=()=>{};window.HTMLAnchorElement.prototype.click=function(){downloaded={name:this.download,url:this.href};};const writes=db.calls.length;document.querySelector('[data-procedure=download]').click();await settle();assert.match(downloaded.name,/CR-Form.*copy.*\.md$/);assert.equal(downloaded.url,'blob:procedure-test');assert.match(blob.type,/text\/markdown/);assert.match(await blob.text(),/Receive the request/);assert.equal(db.calls.length,writes);assert.deepEqual(copy(api.state().workhub.processes.find(p=>p.id===original.id)),original);
});

test('Momo speech and character placement clear the toolbar after new text, scroll, drag and viewport changes without saving',async t=>{
 const {api,document,window,frames,db}=await app(t),pet=document.getElementById('hubPet'),bubble=document.getElementById('hubPetBubble');
 const rect=(left,top,width,height)=>({left,top,width,height,right:left+width,bottom:top+height});
 Object.defineProperty(window,'innerWidth',{value:570,configurable:true});Object.defineProperty(window,'innerHeight',{value:700,configurable:true});
 pet.getBoundingClientRect=()=>rect(parseFloat(pet.style.left),parseFloat(pet.style.top),parseFloat(pet.style.width),parseFloat(pet.style.height));let toolbar=rect(0,82,570,58),messageHeight=88;
 document.getElementById('hubHeader').getBoundingClientRect=()=>rect(0,0,570,70);document.getElementById('hubToolbar').getBoundingClientRect=()=>toolbar;document.getElementById('tabs').getBoundingClientRect=()=>rect(0,0,0,0);
 bubble.getBoundingClientRect=()=>{const a=pet.getBoundingClientRect();return rect(a.left+(parseFloat(bubble.style.left)||0),a.top+(parseFloat(bubble.style.top)||0),parseFloat(bubble.style.width)||240,Math.min(messageHeight,parseFloat(bubble.style.maxHeight)||280));};
 Object.defineProperty(bubble,'offsetHeight',{get:()=>Math.min(messageHeight,parseFloat(bubble.style.maxHeight)||280)});
 window.dispatchEvent(new window.Event('resize'));const button=pet.querySelector('button');pointer(window,button,'pointerdown',parseFloat(pet.style.left),parseFloat(pet.style.top));pointer(window,document,'pointermove',230,40);pointer(window,document,'pointerup',230,40);
 const source=JSON.stringify(api.state()),writes=db.calls.length;
 const flush=()=>{for(const [id,callback] of [...frames]){frames.delete(id);callback(10);}};
 const separate=(a,b)=>a.bottom<=b.top||a.top>=b.bottom||a.right<=b.left||a.left>=b.right;
 const inView=r=>r.left>=12&&r.right<=window.innerWidth-12&&r.top>=12&&r.bottom<=window.innerHeight-12;
 const clear=()=>{const b=bubble.getBoundingClientRect(),p=pet.getBoundingClientRect();assert.equal(bubble.style.visibility,'visible');assert.ok(separate(b,toolbar));assert.ok(separate(b,p));assert.ok(separate(p,toolbar));assert.ok(inView(b));assert.ok(inView(p));};
 assert.equal(pet.dataset.positionPinned,'true');assert.ok(pet.getBoundingClientRect().top>=toolbar.bottom+10);
 const saved=window.localStorage.getItem('mm-tracker.companion-position.v1');
 bubble.textContent='Back already, Haidid? I kept our little adventure warm.';bubble.hidden=false;await settle();flush();clear();assert.ok(bubble.getBoundingClientRect().top>=pet.getBoundingClientRect().bottom);
 toolbar=rect(0,180,570,58);document.dispatchEvent(new window.Event('scroll'));flush();clear();
 assert.equal(window.localStorage.getItem('mm-tracker.companion-position.v1'),saved);
 messageHeight=180;bubble.append(document.createElement('button'));await settle();flush();clear();
 Object.defineProperty(window,'innerWidth',{value:375,configurable:true});Object.defineProperty(window,'innerHeight',{value:667,configurable:true});toolbar=rect(0,80,375,70);window.dispatchEvent(new window.Event('resize'));clear();
 button.dispatchEvent(new window.KeyboardEvent('keydown',{key:'ArrowDown',bubbles:true,cancelable:true}));clear();
 Object.defineProperty(window,'innerHeight',{value:252,configurable:true});window.dispatchEvent(new window.Event('resize'));
 assert.equal(pet.style.width,'80px');assert.ok(inView(pet.getBoundingClientRect()));assert.ok(separate(pet.getBoundingClientRect(),toolbar));
 toolbar=rect(0,70,375,182);window.dispatchEvent(new window.Event('resize'));assert.equal(pet.style.display,'none');
 toolbar=rect(0,80,375,70);Object.defineProperty(window,'innerHeight',{value:667,configurable:true});window.dispatchEvent(new window.Event('resize'));assert.equal(pet.style.display,'');clear();
 assert.equal(JSON.stringify(api.state()),source);assert.equal(db.calls.length,writes);
});

test('Sentence process: maintained rules, people and generated conditions save, reopen and restore in the real account document',async t=>{
 const {api,document,window,db}=await app(t);api.showTab('processhub');const ui=api.hub.rehearsal.sentences,before=JSON.stringify(api.state().workhub.processes);document.querySelector('[data-ps=rules]').click();document.querySelector('[data-ps=edit][data-key=SLoc]').click();let f=document.getElementById('psRuleForm');f.elements.values.value='QA01 | Quality store | quality warehouse';f.dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));await settle();assert.equal(db.calls.length,0);document.querySelector('[data-ps=save-rules]').click();await settle();assert.ok(db.row.document.data.workhub.rehearsal.sentenceRules);ui.open();f=document.getElementById('psBuilderForm');fill(f,{name:'Receipt by warehouse',owner:'Department: Warehouse',description:'Receive 120 into SLoc QA01. If quantity > 100, Manager: Request approval. Otherwise, review the receipt.'});const calls=db.calls.length;f.dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));await settle();assert.equal(document.querySelector('[data-ps=use]').disabled,false,document.getElementById('psResult').textContent);assert.equal(db.calls.length,calls);document.querySelector('[data-ps=use]').click();await settle();assert.equal(api.hub.rehearsal.snapshot().drafting,true);assert.equal(db.calls.length,calls);document.querySelector('[data-rehearsal=save-draft]').click();await settle();const p=api.state().workhub.rehearsal.processes.at(-1);assert.equal(p.name,'Receipt by warehouse');assert.equal(p.steps[0].entity.storageLocation,'QA01');assert.equal(p.steps[0].owner,'Department: Warehouse');assert.ok(p.steps.some(s=>s.sentenceCondition));assert.equal(JSON.stringify(api.state().workhub.processes),before);const backup=api.parseBackup(api.payload(api.state()));assert.equal(backup.workhub.rehearsal.sentenceRules.fields.find(f=>f.key==='SLoc').values[0].value,'QA01');assert.deepEqual(copy(backup.workhub.rehearsal.processes.at(-1)),copy(p));
 const reopened=await app(t,{remote:copy(db.row),login:false});await reopened.api.loadCloud(sessionUser);assert.deepEqual(copy(reopened.api.state().workhub.rehearsal.sentenceRules),copy(api.state().workhub.rehearsal.sentenceRules));assert.equal(reopened.window.WorkHubRehearsalEngine.plan(reopened.api.state().workhub.rehearsal.processes.at(-1),p.scenarios[0]).values['Received quantity'],120);
});
test('Sentence process: Create-only members can generate/save while Edit-only members maintain rules through real form guards',async t=>{
 const {api,document,window,db}=await app(t),owner=api.access.snapshot(),permissions=window.WorkHubAccessCatalog.preset('view');permissions.processhub={mode:'use',edit:true};db.access={...owner,role:'member',version:2,permissions};await api.access.load(api.cloud.user);api.showTab('processhub');assert.equal(document.querySelector('[data-ps=open]'),null);document.querySelector('[data-ps=rules]').click();document.querySelector('[data-ps=edit][data-key=quantity]').click();let f=document.getElementById('psRuleForm');assert.ok(f.dataset.id);f.elements.label.value='Receipt quantity';f.dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));await settle();assert.equal(document.getElementById('psRuleForm'),null,document.getElementById('toast').textContent);document.querySelector('[data-ps=save-rules]').click();await settle();assert.equal(api.state().workhub.rehearsal.sentenceRules.fields[0].label,'Receipt quantity',document.getElementById('toast').textContent);api.closeModal();
 permissions.processhub={mode:'use',create:true};db.access={...owner,role:'member',version:3,permissions};await api.access.load(api.cloud.user);api.showTab('processhub');assert.equal(document.querySelector('[data-ps=rules]'),null);document.querySelector('[data-ps=open]').click();f=document.getElementById('psBuilderForm');fill(f,{description:'Requester: Receive the form then Reviewer: Review the form.'});f.dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));await settle();document.querySelector('[data-ps=use]').click();await settle();document.querySelector('[data-rehearsal=save-draft]').click();await settle();assert.equal(api.state().workhub.rehearsal.processes.length,1,document.getElementById('toast').textContent);assert.equal(api.state().workhub.rehearsal.processes[0].steps[1].owner,'Reviewer');
});
test('Sentence process: permissions and account switches close stale builders and rule editors without account writes',async t=>{
 const {api,document,window,db}=await app(t);api.showTab('processhub');const ui=api.hub.rehearsal.sentences;ui.open();const stale=document.getElementById('psBuilderForm'),owner=api.access.snapshot();db.access={...owner,role:'member',version:2,permissions:window.WorkHubAccessCatalog.preset('view')};await api.access.load(api.cloud.user);api.showTab('processhub');assert.equal(document.getElementById('modal').open,false);assert.throws(()=>ui.open(),/permissions/);assert.throws(()=>ui.openRules(),/permissions/);stale.dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));assert.equal(db.calls.length,0);db.access={...owner,version:3};await api.access.load(api.cloud.user);api.showTab('processhub');ui.openRules();api.cloud.user={id:'another-account'};api.showTab('home');assert.equal(ui.snapshot().rulesDraft,null);assert.equal(document.getElementById('modal').open,false);assert.equal(db.calls.length,0);
});

test('MM Configuration: Process Hub runs scenarios, carries saved material settings, and opens SAP references', async t => {
  const { api, document, window, db } = await app(t);
  api.showTab('processhub');
  const tab = () => document.querySelector('[data-procedure="tab"][data-mode="configuration"]');
  assert.ok(document.querySelector('[data-mode="animated"]'));
  assert.ok(document.querySelector('[data-mode="written"]'));
  tab().click();
  await settle();
  assert.equal(tab().getAttribute('aria-current'), 'page');
  const content = () => document.getElementById('mmConfigResult').textContent;
  assert.match(content(), /BSX/);
  assert.match(content(), /WRX/);
  assert.match(content(), /What to check in SAP/);
  const change = (selector, value) => {
    const control = document.querySelector(selector);
    if (control.type === 'checkbox') control.checked = value;
    else control.value = value;
    control.dispatchEvent(new window.Event('change', { bubbles: true }));
  };
  change('#mmConfigScenario', 'nonstock-po');
  assert.match(content(), /FI accounting document/);
  change('#mmConfigForm [name="nonValuated"]', true);
  assert.doesNotMatch(content(), /FI accounting document/);
  document.querySelector('#mmConfigResult [data-index="3"]').click();
  assert.match(content(), /Supplier invoice document/);
  assert.match(content(), /Consumption \/ cost account/);
  change('#mmConfigForm [name="edition"]', 'public');
  assert.match(content(), /Public Edition reference/);
  assert.doesNotMatch(content(), /\bMIRO\b/);
  assert.equal(db.calls.length, 0);

  document.querySelector('[data-mm-config="configure"]').click();
  document.querySelector('[data-mm-config="copy"][data-code="UNBW"]').click();
  const editor = document.getElementById('mmConfigEditor');
  editor.elements.code.value = 'ZCCM';
  editor.elements.name.value = 'Quantity managed';
  editor.elements.area.value = '1000';
  editor.dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
  await settle();
  assert.equal(db.calls.length, 1);
  assert.equal(db.row.document.data.workhub.mmConfiguration.materials[0].code, 'ZCCM');
  const restored = api.parseBackup(api.payload(api.state()));
  assert.equal(restored.workhub.mmConfiguration.materials[0].value, false);
  document.querySelector('[data-mm-config="simulate"]').click();
  change('#mmConfigScenario', 'nonvaluated-po');
  change('#mmConfigForm [name="edition"]', 's4');
  change('#mmConfigForm [name="material"]', 'ZCCM');
  assert.match(content(), /ZCCM · My settings/);
  assert.match(content(), /\+10 to stock/);
  assert.match(content(), /Material document/);
  assert.doesNotMatch(content(), /FI accounting document/);
  document.querySelector('#mmConfigResult [data-mm-config="table"][data-code="EKPO"]').click();
  assert.equal(document.getElementById('modalTitle').textContent, 'EKPO');
  api.closeModal();
  api.showTab('processhub');
  assert.ok(document.getElementById('mmConfigRoot'));
  assert.match(content(), /ZCCM/);
  assert.equal(db.calls.length, 1);
});

test('MM Configuration: scope permissions close stale editors and keep the read-only walkthrough available', async t => {
  const { api, document, window, db } = await app(t);
  api.showTab('processhub');
  const tab = () => document.querySelector('[data-mode="configuration"]');
  tab().click();
  document.querySelector('[data-mm-config="configure"]').click();
  document.querySelector('[data-mm-config="add"]').click();
  const oldForm = document.getElementById('mmConfigEditor');
  oldForm.elements.code.value = 'ZCCM';
  oldForm.elements.name.value = 'Private draft';
  const permissions = window.WorkHubAccessCatalog.preset('view');
  db.access = { userId: api.cloud.user.id, role: 'member', status: 'active', version: 2, permissions };
  await api.access.load(api.cloud.user);
  api.showTab('processhub');
  assert.equal(document.getElementById('modal').open, false);
  assert.equal(document.querySelector('[data-mm-config="add"]'), null);
  oldForm.dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
  document.querySelector('[data-mm-config="simulate"]').click();
  assert.equal(document.querySelector('#mmConfigForm fieldset').disabled, true);
  assert.match(document.getElementById('mmConfigResult').textContent, /BSX/);
  permissions['processhub.configuration'] = { mode: 'hidden' };
  await api.access.load(api.cloud.user);
  api.showTab('processhub');
  assert.equal(tab(), null);
  assert.equal(document.getElementById('mmConfigRoot'), null);
  assert.ok(document.querySelector('[data-mode="animated"]'));
  assert.equal(db.calls.length, 0);
});

test('MM Knowledge: live note search preserves the page, switches editions and respects Knowledge access', async t => {
  const { api, document, window, db } = await app(t);
  api.showTab('knowledge');
  assert.ok(document.getElementById('hubSearch'));
  document.querySelector('.mmk-tabs [data-mode="reference"]').click();
  const hero = document.querySelector('.mmk-hero');
  const query = document.getElementById('mmkQuery');
  const writes = db.calls.length;
  assert.equal(document.getElementById('mmkCount').textContent, `${window.WorkHubMmKnowledgeData.guides.length} guides`);
  query.focus();
  query.value = 'earliest expiry';
  query.dispatchEvent(new window.Event('input', { bubbles: true }));
  assert.equal(document.querySelector('.mmk-hero'), hero);
  assert.equal(document.activeElement, query);
  assert.match(document.getElementById('mmkResults').textContent, /among eligible batches/);
  api.showTab('knowledge');
  assert.equal(document.getElementById('mmkQuery'), query);
  assert.equal(query.value, 'earliest expiry');
  document.querySelector('[data-mmk-card="batch-shelf-life"] button').click();
  assert.ok(document.querySelector('[data-rv-slot="configuration"] .mmk-reader'));
  assert.match(document.getElementById('mmkArticleDetails').textContent, /SPRO.+CU70.+Expected result/s);
  const edition = document.getElementById('mmkGuideEdition');
  edition.value = 'cloud';
  edition.dispatchEvent(new window.Event('change', { bubbles: true }));
  const details = document.getElementById('mmkArticleDetails').textContent;
  assert.match(details, /SAP Central Business Configuration/);
  assert.doesNotMatch(details, /SPRO|CU70/);
  document.querySelector('[data-rv="close"]').click();
  document.querySelector('.mmk-tabs [data-mode="notes"]').click();
  assert.ok(document.getElementById('hubSearch'));
  document.querySelector('.mmk-tabs [data-mode="reference"]').click();
  document.querySelector('[data-mmk-card="batch-shelf-life"] button').click();
  const permissions = window.WorkHubAccessCatalog.preset('view');
  permissions.knowledge = { mode: 'hidden' };
  db.access = { userId: api.cloud.user.id, role: 'member', status: 'active', version: 2, permissions };
  await api.access.load(api.cloud.user);
  api.showTab('knowledge');
  assert.equal(document.getElementById('modal').open, false);
  assert.equal(document.querySelector('.mmk-workspace'), null);
  assert.equal(document.querySelector('.rv-pane'), null);
  assert.equal(db.calls.length, writes);
});

test('Account reference: category browsing groups keys and modifiers, combines filters and resets without saving', async t => {
  const { api, document, window, db } = await app(t);
  const writes = db.calls.length, records = copy(api.state());
  api.showTab('knowledge');
  const tab = document.querySelector('.mmk-tabs [data-mode="terms"]');
  assert.equal(tab.textContent, 'Transaction Keys & Account Modifiers');
  tab.click();
  assert.equal(document.querySelector('.sapt-hero h2').textContent, tab.textContent);
  const { entries, categories } = window.WorkHubSapTermsData;
  const category = document.getElementById('saptCategory'), query = document.getElementById('saptQuery');
  assert.equal(category.options.length, Object.keys(categories).length + 1);
  assert.equal(document.querySelectorAll('.sapt-card').length, entries.length);
  for (const type of ['key', 'modifier']) {
    const section = document.querySelector('[data-sapt-kind="' + type + '"]');
    assert.equal(section.querySelectorAll('.sapt-card').length, entries.filter(row => row.kind === type).length);
    assert.ok([...section.querySelectorAll('.sapt-card')].every(card => entries.find(row => row.id === card.dataset.saptCard).kind === type));
  }
  assert.ok([...document.querySelectorAll('.sapt-card')].every(card => card.querySelector('.sapt-category').textContent));
  const choose = (id, value) => { const control = document.getElementById(id); control.value = value; control.dispatchEvent(new window.Event('change', { bubbles: true })); };
  const visible = () => [...document.querySelectorAll('.sapt-card')].map(card => card.dataset.saptCard);
  choose('saptCategory', 'inventory');
  choose('saptTransaction', 'without-po');
  assert.deepEqual(visible(), ['BSX', 'GBB/ZOB']);
  choose('saptKind', 'modifier');
  assert.deepEqual(visible(), ['GBB/ZOB']);
  assert.equal(document.querySelector('[data-sapt-kind="key"]'), null);
  assert.equal(document.getElementById('saptCount').textContent, '1 entry');
  api.showTab('knowledge');
  assert.equal(document.getElementById('saptCategory'), category);
  assert.equal(category.value, 'inventory');
  document.querySelector('[data-sapt-card="GBB/ZOB"] button').click();
  assert.equal(document.querySelector('.sapt-reader').dataset.saptScenario, 'without-po');
  assert.match(document.getElementById('saptScenes').textContent, /501.+GBB\/ZOB/);
  api.closeModal();
  query.value = 'WRX'; query.dispatchEvent(new window.Event('input', { bubbles: true }));
  assert.equal(visible().length, 0);
  assert.match(document.querySelector('#saptResults .mmk-empty').textContent, /No matching keys or modifiers/);
  document.querySelector('[data-sapt="reset"]').click();
  for (const id of ['saptQuery', 'saptCategory', 'saptKind', 'saptEdition', 'saptTransaction']) assert.equal(document.getElementById(id).value, '');
  assert.equal(document.activeElement, query);
  assert.equal(document.querySelectorAll('.sapt-entry-group').length, 2);
  assert.equal(visible().length, entries.length);
  choose('saptCategory', 'historical'); choose('saptEdition', 'ecc');
  assert.equal(visible().length, 0);
  choose('saptEdition', 'historical');
  assert.deepEqual(visible().sort(), ['KDV', 'PRP', 'PRQ', 'PRV', 'WRY']);
  assert.equal(db.calls.length, writes);
  assert.deepEqual(copy(api.state()), records);
});

test('SAP Terms: key lookup keeps every posting visible as the active step changes', async t => {
  const { api, document, window, db } = await app(t);
  api.showTab('knowledge');
  document.querySelector('.mmk-tabs [data-mode="terms"]').click();
  const hero = document.querySelector('.sapt-hero');
  const query = document.getElementById('saptQuery');
  const writes = db.calls.length;
  query.focus();
  query.value = 'WRX';
  query.dispatchEvent(new window.Event('input', { bubbles: true }));
  assert.equal(document.activeElement, query);
  api.showTab('knowledge');
  assert.equal(document.querySelector('.sapt-hero'), hero);
  document.querySelector('[data-sapt-card="WRX"] button').click();
  const [receipt, invoice] = document.getElementById('saptScenes').children;
  assert.equal(document.getElementById('saptPosition').textContent, 'Step 1 of 2');
  assert.equal(receipt.getAttribute('aria-current'), 'step');
  assert.match(receipt.querySelector('.sapt-ledger').textContent, /DebitInventoryBSX.+CreditGR\/IR clearingWRX/);
  assert.match(invoice.querySelector('.sapt-ledger').textContent, /DebitGR\/IR clearingWRX.+CreditVendor payable/);
  assert.equal(receipt.querySelector('.sapt-tcodes code').textContent, 'MIGO');
  assert.equal(invoice.querySelector('.sapt-tcodes code').textContent, 'MIRO');
  const pause = document.querySelector('[data-sapt="play"]');
  pause.click();
  assert.equal(pause.textContent, 'Play');
  assert.equal(document.getElementById('saptPlayer').dataset.playing, 'false');
  document.querySelector('[data-sapt="next"]').click();
  assert.equal(document.getElementById('saptPosition').textContent, 'Step 2 of 2');
  assert.equal(receipt.getAttribute('aria-current'), null);
  assert.equal(invoice.getAttribute('aria-current'), 'step');
  assert.deepEqual([...document.getElementById('saptScenes').children], [receipt, invoice]);
  document.querySelector('[data-sapt="previous"]').click();
  assert.equal(receipt.getAttribute('aria-current'), 'step');
  document.querySelector('[data-sapt="guide"][data-id="gr-ir-clearing"]').click();
  assert.equal(document.querySelector('.mmk-tabs [data-mode="reference"]').getAttribute('aria-pressed'), 'true');
  assert.ok(document.querySelector('.mmk-reader[data-guide="gr-ir-clearing"]'));
  api.closeModal();
  document.querySelector('.mmk-tabs [data-mode="terms"]').click();
  assert.equal(document.getElementById('saptQuery').value, 'WRX');
  document.body.dataset.motion = 'off';
  document.querySelector('[data-sapt-card="WRX"] button').click();
  assert.equal(document.querySelector('[data-sapt="play"]').disabled, true);
  assert.equal(document.getElementById('saptPlayer').dataset.playing, 'false');
  assert.equal(db.calls.length, writes);
});

test('SAP Terms: transaction selection opens the matching example and supports material-document-only movements', async t => {
  const { api, document, window, db } = await app(t);
  const writes = db.calls.length;
  api.showTab('knowledge');
  document.querySelector('.mmk-tabs [data-mode="terms"]').click();
  const select = document.getElementById('saptTransaction');
  assert.ok(select.querySelector('optgroup[label="Goods receipt"] option[value="without-po"]'));
  const choose = (control, value) => {
    control.value = value;
    control.dispatchEvent(new window.Event('change', { bubbles: true }));
  };
  const openStock = () => document.querySelector('[data-sapt-card="BSX"] button').click();
  choose(select, 'without-po');
  assert.match(document.getElementById('saptContextHeading').textContent, /Without PO.+501/);
  assert.equal(document.querySelector('[data-sapt-card="WRX"]'), null);
  openStock();
  assert.equal(document.querySelector('.sapt-reader').dataset.saptScenario, 'without-po');
  assert.match(document.getElementById('saptScenes').textContent, /501.+DebitInventoryBSX.+CreditReceipt without PO offsetGBB\/ZOB/);
  api.closeModal();
  choose(select, 'fixed-asset');
  openStock();
  assert.match(document.getElementById('saptScenes').textContent, /241.+DebitAsset acquisition.+CreditInventoryBSX/);
  api.closeModal();
  choose(select, 'storage-one');
  assert.equal(document.getElementById('saptTermResults').hidden, true);
  document.querySelector('[data-sapt="scenario"]').click();
  assert.match(document.getElementById('saptScenes').textContent, /311.+Document resultMaterial document/);
  assert.equal(document.querySelector('.sapt-ledger'), null);
  api.closeModal();
  choose(document.getElementById('saptEdition'), 'historical');
  assert.equal(select.value, '');
  assert.ok(select.querySelector('[value="legacy-gr-ir"]'));
  assert.equal(select.querySelector('[value="fixed-asset"]'), null);
  assert.equal(db.calls.length, writes);
});

test('SAP MM Scenarios: PID shows its accounting document and supports speed, music, and private variants', async t => {
  const {api, document, window, db} = await app(t);
  const writes = db.calls.length;
  let sounds = 0, stops = 0;
  window.WorkHubLofi.createBuffer = () => ({});
  window.AudioContext = class {
    state = 'running';
    resume() { this.state = 'running'; return Promise.resolve(); }
    suspend() { this.state = 'suspended'; return Promise.resolve(); }
    close() { this.state = 'closed'; return Promise.resolve(); }
    createBufferSource() {
      return { connect() {}, disconnect() {}, start() { sounds++; }, stop() { stops++; } };
    }
    createGain() { return { gain: { setTargetAtTime() {} }, connect() {}, disconnect() {} }; }
  };
  const click = selector => {
    const node = document.querySelector(selector);
    assert.ok(node, selector);
    node.click();
  };
  const event = (selector, type, value) => {
    const node = document.querySelector(selector);
    node.value = value;
    node.dispatchEvent(new window.Event(type, { bubbles: true, cancelable: true }));
  };
  api.showTab('knowledge');
  click('[data-mmk="tab"][data-mode="mm-processes"]');
  event('#mmprocQuery', 'input', 'PID MI11');
  click('[data-mmproc="pid-loss"]');
  assert.match(document.getElementById('saptPosition').textContent, /Step 1 of 4/);
  assert.equal(document.querySelector('.sapt-scene[aria-current="step"] .sapt-tcodes code').textContent, 'MI01');
  assert.equal(sounds, 0);
  click('[data-sapt="step"][data-id="3"]');
  assert.match(document.querySelector('.sapt-scene[aria-current="step"]').textContent, /702.+FI accounting document.+GBB\/INV/);
  assert.equal(document.querySelector('.sapt-scene[aria-current="step"] .sapt-tcodes code').textContent, 'MI07');
  assert.match(document.querySelector('.sapt-scene[aria-current="step"] .sapt-totals').textContent, /FB03/);
  event('#saptSpeed', 'change', '2');
  assert.equal(document.getElementById('saptSpeed').value, '2');
  click('[data-sapt="music"]');
  await settle();
  assert.equal(sounds, 1);
  api.closeModal();
  document.getElementById('modal').dispatchEvent(new window.Event('close'));
  assert.equal(stops, 1);
  click('[data-mmproc-action="edit"][data-id="pid-loss"]');
  const form = document.getElementById('mmprocEdit');
  form.elements.namedItem('label').value = 'PID loss with our G/L';
  form.elements.namedItem('3-tcodes').value = 'zmi07';
  form.elements.namedItem('3-debit-0-gl').value = '610999';
  form.elements.namedItem('3-credit-0-amount').value = '30';
  form.dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
  assert.match(form.querySelector('[data-mmproc-status]').textContent, /must balance/);
  form.elements.namedItem('3-debit-0-amount').value = '30';
  form.dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
  assert.equal(document.getElementById('modal').open, false);
  event('#mmprocQuery', 'input', 'zmi07');
  click('[data-mmproc^="variant-"]');
  click('[data-sapt="step"][data-id="3"]');
  assert.match(document.querySelector('.sapt-scene[aria-current="step"]').textContent, /610999/);
  assert.equal(document.querySelector('.sapt-scene[aria-current="step"] .sapt-tcodes code').textContent, 'ZMI07');
  api.cloud.generation++;
  api.cloud.user = { id: 'next-account' };
  api.showTab('knowledge');
  assert.equal(document.getElementById('modal').open, false);
  await api.access.load(api.cloud.user);
  api.showTab('knowledge');
  click('[data-mmk="tab"][data-mode="mm-processes"]');
  assert.equal(document.querySelector('[data-mmproc^="variant-"]'), null);
  assert.equal(db.calls.length, writes);
});

test('SAP Terms: maintain and restore a predefined entry and add a custom modifier', async t => {
  const {api, document, window} = await app(t);
  api.showTab('knowledge');
  document.querySelector('[data-mmk="tab"][data-mode="terms"]').click();
  const submit = (form, data) => {
    for (const [key, value] of Object.entries(data)) form.elements.namedItem(key).value = value;
    form.dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
    assert.equal(document.getElementById('modal').open, false);
  };
  document.querySelector('[data-sapt-card="BSX"] button').click();
  document.querySelector('[data-sapt="edit"]').click();
  submit(document.getElementById('saptEdit'), { title: 'Stock accounting reference' });
  assert.match(document.querySelector('[data-sapt-card="BSX"]').textContent, /Stock accounting reference/);
  document.querySelector('[data-sapt="add"]').click();
  submit(document.getElementById('saptEdit'), { kind: 'modifier', key: 'GBB', modifier: 'Z91', title: 'Warehouse example', explanation: 'Example expense grouping', example: 'Use a training movement' });
  assert.match(document.querySelector('[data-sapt-card="GBB/Z91"]').textContent, /Warehouse example/);
  document.querySelector('[data-sapt-card="BSX"] button').click();
  document.querySelector('[data-sapt="edit"]').click();
  document.querySelector('[data-sapt="remove-edit"]').click();
  assert.doesNotMatch(document.querySelector('[data-sapt-card="BSX"]').textContent, /Stock accounting reference/);
});

function provideLearningContent(window, failFirst = false) {
  const requests = [];
  window.fetch = async url => {
    const file = new URL(url,window.location.href).pathname.split('/learning/').at(-1);
    requests.push(file);
    if (failFirst && requests.length === 1) throw Error('Offline');
    return { ok: true, json: async () => JSON.parse(readFileSync(new URL('../learning/' + file, import.meta.url), 'utf8')) };
  };
  return requests;
}

test('SAP MM 101: browse without saving, edit and move a chapter, manage folders and keep notes through deletion and reload', async t => {
  const { api, window, db, document } = await app(t);
  const requests = provideLearningContent(window, true);
  const button = (op, id) => document.querySelector('[data-kg="' + op + '"]' + (id === undefined ? '' : '[data-id="' + id + '"]'));
  const modal = () => document.getElementById('modal');
  const writes = db.calls.length;
  api.showTab('knowledge');
  await settle();
  assert.ok(button('retry'));
  button('retry').click();
  await settle();
  button('folder','sap-mm-101').click();
  assert.equal(document.querySelectorAll('.kg-shelf').length, 5);
  button('folder','sap-mm-101-valuation').click();
  assert.ok(document.querySelectorAll('.kg-chapter').length >= 13);
  assert.ok(document.querySelectorAll('.kg-chapter').length <= 24);
  button('read','garden-coverage').click();
  assert.ok(document.querySelector('.kg-reader meter'));
  assert.match(document.querySelector('.kg-reader').textContent, /140/);
  assert.ok(document.querySelector('.kg-reader a[href^="https://"]'));
  assert.equal(db.calls.length, writes);
  assert.equal(api.state().workhub.knowledgeFolders, undefined);
  button('edit').click();
  const edit = document.getElementById('kgEdit');
  edit.elements.name.value = 'My invoice variance example';
  edit.elements.folderId.value = 'sap-mm-101';
  submitLocal(window,edit);
  await settle();
  assert.equal(modal().open, false);
  assert.equal(Object.keys(api.state().workhub.knowledgeChapters).length, 1);
  assert.equal(api.state().workhub.knowledgeChapters['garden-coverage'].body, undefined);
  button('folder','sap-mm-101').click();
  assert.equal(document.querySelector('.kg-chapter h3').textContent, 'My invoice variance example');
  button('add').click();
  let form = document.getElementById('kgEdit');
  form.elements.name.value = 'QA notes';
  submitLocal(window,form);
  await settle();
  const personal = api.state().workhub.knowledgeFolders.find(f => f.name === 'QA notes').id;
  button('folder',personal).click();
  button('rename').click();
  form = document.getElementById('kgEdit');
  form.elements.name.value = 'Receiving notes';
  submitLocal(window,form);
  await settle();
  document.querySelector('[data-hub="note-edit"]').click();
  form = document.getElementById('hubNote');
  assert.equal(form.elements.folderId.value, personal);
  form.elements.title.value = 'My QA receipt';
  form.elements.body.value = 'Receipt at Plant 1000';
  submitLocal(window,form);
  await settle();
  const note = api.state().workhub.notes.find(n => n.title === 'My QA receipt');
  assert.equal(note.folderId, personal);
  button('add').click();
  form = document.getElementById('kgEdit');
  form.elements.name.value = 'My evidence';
  submitLocal(window,form);
  await settle();
  button('remove-folder',personal).click();
  await settle();
  const h = api.state().workhub;
  assert.equal(h.knowledgeFolders.some(f => f.id === personal), false);
  assert.equal(h.notes.find(n => n.id === note.id).folderId, 'sap-mm-101');
  assert.equal(h.knowledgeFolders.find(f => f.name === 'My evidence').parentId, 'sap-mm-101');
  assert.equal(db.row.document.data.workhub.knowledgeChapters['garden-coverage'].title, 'My invoice variance example');
  assert.deepEqual(requests, ['mm-101-index.json', 'mm-101-index.json']);
  const restored = await app(t,{remote:copy(db.row)});
  provideLearningContent(restored.window);
  await restored.api.refreshCloud();
  restored.api.showTab('knowledge');
  await settle();
  restored.document.querySelector('[data-kg="folder"][data-id="sap-mm-101"]').click();
  assert.match(restored.document.getElementById('view').textContent, /My invoice variance example/);
  assert.match(restored.document.getElementById('view').textContent, /My QA receipt/);
});

test('Purchasing transaction guide: technical search, screen modes, independent QA progress, personal findings and reload', async t => {
  const { api, window, db, document } = await app(t);
  const requests = provideLearningContent(window);
  const select = (id,v) => {
    const el = document.getElementById(id);
    el.value = v;
    el.dispatchEvent(new window.Event('change', {bubbles:true}));
  };
  const writes = db.calls.length;
  api.hub.setTool('tcodes');
  api.showTab('studio');
  document.querySelector('[data-pug="enter"]').click();
  await settle();
  assert.equal(document.getElementById('pugTitle').textContent, 'Goods receipt');
  assert.match(document.querySelector('.pug-lesson').textContent,/EKPO-WEPOS/);
  const search = document.getElementById('pugSearch');
  search.value = 'ME23N EKPO-WEPOS';
  search.dispatchEvent(new window.Event('input', {bubbles:true}));
  document.querySelector('#pugResults [data-pug="jump"]').click();
  assert.equal(document.getElementById('pugTx').value, 'ME23N');
  assert.match(document.querySelector('.pug-facts').textContent,/read-only/);
  for (const [doc, count] of [['PR',3],['RFQ',6],['Contract',3],['PO',3]]) {
    select('pugDoc',doc);
    const codes = [...document.getElementById('pugTx').options].map(o => o.value);
    assert.equal(codes.length,count);
    for (const code of codes) {
      select('pugTx',code);
      assert.ok(document.querySelector('.pug-map [data-pug="field"]'),code);
      assert.ok(document.getElementById('pugTitle').textContent.trim(),code);
    }
  }
  select('pugTx','ME21N');
  document.querySelector('.pug-coverage [data-pug="field"][data-id="gr"]').click();
  assert.equal(db.calls.length,writes);
  const check = id => document.querySelector('[data-pug-check="' + id + '"]');
  check('studied').click();
  await settle();
  assert.equal(check('practised').checked,false);
  check('practised').click();
  await settle();
  check('exercises').click();
  await settle();
  assert.equal(document.querySelector('.pug-qa'),null);
  assert.match(document.querySelector('.pug-coverage summary').textContent,/1 of 67/);
  document.querySelector('[data-pug="finding"]').click();
  const form = document.getElementById('pugFinding');
  fill(form,{client:'ECC QA 100 / NB',date:'2026-11-23',status:'Optional',finding:'Checked on a cost-center item.'});
  submitLocal(window,form);
  await settle();
  assert.match(document.querySelector('.pug-findings').textContent,/ECC QA 100 \/ NB/);
  select('pugTx','ME23N');
  assert.equal(check('studied').checked,false);
  assert.doesNotMatch(document.querySelector('.pug-findings').textContent,/ECC QA 100/);
  assert.deepEqual(requests,['purchase-fields.json']);
  assert.equal(api.state().workhub.knowledgeChapters,undefined);
  const restored = await app(t,{remote:copy(db.row)});
  provideLearningContent(restored.window);
  await restored.api.refreshCloud();
  restored.api.hub.setTool('tcodes');
  restored.api.showTab('studio');
  restored.document.querySelector('[data-pug="enter"]').click();
  await settle();
  assert.equal(restored.document.querySelector('[data-pug-check="exercises"]').checked,false);
  assert.equal(restored.document.querySelector('[data-pug-check="studied"]').checked,true);
  assert.match(restored.document.querySelector('.pug-findings').textContent,/Checked on a cost-center item/);
  const record=restored.api.parseBackup(restored.api.payload(restored.api.state())).workhub.tcodes.learning.fields['ME21N/gr'];
  assert.equal(record.practised,true);
  restored.document.querySelector('[data-pug="exit"]').click();
  assert.ok(restored.document.getElementById('sapTcodesRoot'));
});

test('SAP MM 101: member access controls folder creation, chapter edits, view-only reading and stale editors', async t => {
  const {api,window,document,db} = await app(t);
  provideLearningContent(window);
  const rules = window.WorkHubAccessCatalog.preset('view');
  async function rights(knowledge) {
    rules.knowledge = knowledge;
    db.access = {userId:api.cloud.user.id,role:'member',status:'active',version:(db.access?.version||1)+1,permissions:rules};
    await api.access.load(api.cloud.user);
    api.showTab('knowledge');
    await settle();
  }
  await rights({mode:'use',create:true});
  document.querySelector('[data-kg="add"]').click();
  let form=document.getElementById('kgEdit');
  form.elements.name.value='My folder';
  submitLocal(window,form);
  await settle();
  assert.ok(api.state().workhub.knowledgeFolders.some(f=>f.name==='My folder'));
  await rights({mode:'use',edit:true});
  document.querySelector('[data-kg="folder"][data-id="sap-mm-101"]').click();
  document.querySelector('[data-kg="folder"][data-id="sap-mm-101-foundations"]').click();
  const first=document.querySelector('[data-kg="read"]').dataset.id;
  document.querySelector('[data-kg="read"]').click();
  document.querySelector('[data-kg="edit"]').click();
  form=document.getElementById('kgEdit');
  form.elements.name.value='My edited foundation';
  submitLocal(window,form);
  await settle();
  assert.equal(api.state().workhub.knowledgeChapters[first].title,'My edited foundation');
  document.querySelector('[data-kg="read"]').click();
  document.querySelector('[data-kg="edit"]').click();
  const stale=document.getElementById('kgEdit');
  await rights({mode:'view'});
  assert.equal(document.getElementById('modal').open,false);
  assert.equal(document.querySelector('[data-kg="add"]'),null);
  submitLocal(window,stale);
  document.querySelector('[data-kg="read"]').click();
  assert.ok(document.querySelector('.kg-reader'));
  assert.equal(document.querySelector('[data-kg="edit"]'),null);
  await rights({mode:'hidden'});
  assert.equal(document.getElementById('modal').open,false);
  assert.equal(document.getElementById('kgNav'),null);
});

test('SAP MM 101: long chapters open on demand, retry safely and keep edits without duplicating source text', async t => {
  const { api, window, document, db } = await app(t);
  const requests = provideLearningContent(window);
  const fetchFile = window.fetch;
  const id = 'liv-one-hundred-billed-sixty-received';
  const path = 'mm-101-chapters/advanced/' + id + '.json';
  let resolveFirst;
  let attempts = 0;
  window.fetch = async (url,settings) => {
    if (url.includes(path) && ++attempts === 1) {
      await new Promise(resolve => { resolveFirst = resolve; });
      throw Error('Network interruption');
    }
    return fetchFile(url,settings);
  };
  const go = (op, entry) => document.querySelector('[data-kg="' + op + '"]' + (entry ? '[data-id="' + entry + '"]' : '')).click();
  api.showTab('knowledge');
  await settle();
  const search = document.querySelector('#hubSearch');
  search.value = 'one hundred ordered sixty received';
  search.dispatchEvent(new window.Event('input', {bubbles:true}));
  assert.deepEqual(requests,['mm-101-index.json']);
  go('read',id);
  await settle();
  assert.ok(document.querySelector('#kgLoading'));
  assert.equal(attempts,1);
  resolveFirst();
  await settle();
  assert.match(document.querySelector('#kgLoading').textContent,/could not load/);
  go('read',id);
  await settle();
  assert.equal(document.querySelector('.kg-reader table').rows.length > 2,true);
  assert.ok(document.querySelectorAll('.kg-reader h3').length>3);
  assert.ok(document.querySelector('.kg-reader a[href^="https://"]'));
  assert.equal(db.calls.length,0);
  go('edit',id);
  await settle();
  let form = document.querySelector('#kgEdit');
  const original = form.elements.body.value;
  assert.ok(original.split(/\s+/).length >= 1500);
  form.elements.name.value='My receipt variance';
  form.elements.folderId.value='sap-mm-101';
  submitLocal(window,form);
  await settle();
  assert.deepEqual(copy(api.state().workhub.knowledgeChapters[id]),{folderId:'sap-mm-101',title:'My receipt variance'});
  assert.equal(requests.filter(s=>s===path).length,1);
  go('folder');
  go('folder','sap-mm-101');
  go('read',id);
  await settle();
  go('edit',id);
  await settle();
  form=document.querySelector('#kgEdit');
  form.elements.body.value=original+'\n\nMy QA finding for this receipt.';
  submitLocal(window,form);
  await settle();
  assert.match(db.row.document.data.workhub.knowledgeChapters[id].body,/My QA finding/);
  assert.equal(requests.filter(s=>s===path).length,1);
});

test('SAP MM 101: a 3,000-chapter index paginates, filters and can be reorganized from metadata alone', async t => {
  const {api,window,document,db} = await app(t);
  const rows = Array.from({length:3000},(_,i)=>({
    id:'reader-volume-'+i,title:'Worked purchasing question '+i,level:['Practitioner','Advanced','Expert'][i%3],
    shelf:'Purchasing',area:i%2?'Receipt reconciliation':'Order processing',terms:'MIGO',
    topic:'Goods movements',lead:'Read the evidence.',words:1750,revision:'abc123'
  }));
  let attempts=0;
  window.fetch=async url=>{
    assert.match(url,/mm-101-index\.json/);
    attempts++;
    return {ok:true,json:async()=>rows};
  };
  api.showTab('knowledge');
  await settle();
  const change = (id,value) => {
    const input=document.getElementById(id);
    input.value=value;
    input.dispatchEvent(new window.Event('change',{bubbles:true}));
  };
  change('kgLevel','Expert');
  assert.equal(document.querySelectorAll('.kg-chapter').length,24);
  assert.match(document.querySelector('.kg-pager').textContent,/1–24 of 1000/);
  document.querySelector('[data-kg="next"]').click();
  assert.match(document.querySelector('.kg-pager').textContent,/25–48 of 1000/);
  change('kgArea','Receipt reconciliation');
  assert.match(document.querySelector('.kg-pager').textContent,/1–24 of 500/);
  assert.equal(attempts,1);
  assert.equal(db.calls.length,0);
  const model = {notes:[]};
  window.WorkHubKnowledgeGarden.removeFolder(model,'sap-mm-101-purchasing');
  window.WorkHubKnowledgeGarden.validate(model);
  assert.equal(Object.keys(model.knowledgeChapters).length,3000);
  assert.ok(Object.values(model.knowledgeChapters).every(c=>c.folderId==='sap-mm-101' && !('body' in c)));
});

test('November wishlist: Studio calculator keeps a named worksheet in the signed-in browser', async t => {
  const {api, document, window, db} = await app(t);
  api.showTab('studio');
  document.querySelector('[data-tool="calculator"]').click();
  const input = (id, value) => {
    const field = document.getElementById(id);
    field.value = value;
    field.dispatchEvent(new window.Event('input', {bubbles:true}));
  };
  const notes = 'distance = 240 km\nrate = RM0.6/km\ndistance * rate\nsolve(x * 1.2 = 180, x)';
  input('calcSource', notes);
  input('calcName', 'Work calculations');
  assert.deepEqual([...document.querySelectorAll('#calcResults strong')].slice(-2).map(e => e.textContent), ['RM 144.00', '150']);
  document.querySelector('[data-calc="keep"]').click();
  assert.match(document.getElementById('calcStatus').textContent, /saved/);
  const id = document.getElementById('calcSaved').value;
  assert.ok(id);
  document.querySelector('[data-calc="new"]').click();
  await settle();
  assert.equal(document.getElementById('calcSource').value, '');
  const saved = document.getElementById('calcSaved');
  saved.value = id;
  saved.dispatchEvent(new window.Event('change', {bubbles:true}));
  await settle();
  assert.equal(document.getElementById('calcSource').value, notes);
  assert.equal(db.calls.length, 0);
  api.cloud.user = {id:'other-calculator-account'};
  await api.access.load(api.cloud.user);
  api.showTab('studio');
  assert.equal(document.getElementById('calcSource').value, '');
  assert.equal(document.getElementById('calcSaved').options.length, 1);
});

test('November wishlist: stopwatch split preserves the pause and attributes the final interval to a subtask', async t => {
  const {api, document, window} = await app(t);
  api.editRecord('tasks');
  fill(document.getElementById('editForm'), {task:'Follow-up task'});
  api.saveEdit(document.getElementById('editForm'));
  const task = api.state().tasks.at(-1);
  api.editTaskSub(task.id);
  fill(document.getElementById('taskSubForm'), {title:'Discuss evidence'});
  api.saveTaskSub(document.getElementById('taskSubForm'));
  const child = api.state().tasks.at(-1).subTasks[0];
  const source = {
    id:'session-to-split', title:'Original work', kind:'custom', linkId:'', projectId:'',
    start:'2026-11-18T02:00:00.000Z', end:'2026-11-18T03:50:00.000Z', seconds:5400,
    intervals:[
      {start:'2026-11-18T02:00:00.000Z', end:'2026-11-18T03:00:00.000Z'},
      {start:'2026-11-18T03:20:00.000Z', end:'2026-11-18T03:50:00.000Z'},
    ],
    notes:'Keep original notes', chargeCode:'', scheduled:true, scheduleVersion:1,
  };
  api.mutate(d => d.workhub.sessions.push(source));
  api.hub.setTool('sessions');
  api.showTab('studio');
  document.querySelector('[data-hub="session-split"]').click();
  await settle();
  const form = document.getElementById('workSessionSplit');
  assert.match(form.querySelector('#sessionSplitPreview').textContent, /1h.*30m/);
  const record = form.elements.namedItem('linkId');
  record.value = task.id;
  record.dispatchEvent(new window.Event('change', {bubbles:true}));
  form.elements.namedItem('subTaskId').value = child.id;
  form.elements.namedItem('notes').value = 'Second part only';
  form.dispatchEvent(new window.Event('submit', {bubbles:true, cancelable:true}));
  await settle();
  const [first, second] = api.state().workhub.sessions;
  assert.equal(first.id, source.id);
  assert.equal(first.seconds, 3600);
  assert.equal(first.notes, source.notes);
  assert.deepEqual(copy(first.intervals), [source.intervals[0]]);
  assert.equal(second.seconds, 1800);
  assert.equal(second.linkId, task.id);
  assert.equal(second.subTaskId, child.id);
  assert.equal(second.notes, 'Second part only');
  assert.deepEqual(copy(second.intervals), [source.intervals[1]]);
  assert.equal(first.seconds + second.seconds, source.seconds);
  assert.equal(document.querySelectorAll('[data-session-id]').length, 2);
});

test('November wishlist: Focus captures notes privately and leaves them available until their task is saved', async t => {
  const {api, document, window, db} = await app(t);
  api.showTab('home');
  document.getElementById('focusModeButton').click();
  const focusForm = document.getElementById('fpFocusForm');
  focusForm.dispatchEvent(new window.Event('submit', {bubbles:true,cancelable:true}));
  const panel = document.getElementById('focusPanel');
  const capture = () => panel.querySelector('[data-focus="park"]').click();
  capture();
  const park = document.getElementById('fpParkForm');
  park.elements.namedItem('text').value = 'Check the test evidence';
  park.dispatchEvent(new window.Event('submit', {bubbles:true,cancelable:true}));
  assert.equal(panel.dataset.running, 'true');
  assert.equal(document.getElementById('fpParked').hidden, true);
  assert.equal(db.calls.length, 0);
  capture();
  park.elements.namedItem('text').value = 'Finish typing after the timer ends';
  panel.querySelector('[data-focus="end"]').click();
  assert.equal(panel.dataset.running, 'false');
  assert.equal(park.hidden, false);
  park.dispatchEvent(new window.Event('submit', {bubbles:true,cancelable:true}));
  const items = document.getElementById('fpParkedItems');
  assert.equal(items.children.length, 2);
  items.querySelector('[data-focus="create-parked"]').click();
  await settle();
  let task = document.getElementById('editForm');
  assert.equal(task.elements.namedItem('task').value, 'Check the test evidence');
  api.closeModal();
  assert.equal(items.children.length, 2);
  items.querySelector('[data-focus="create-parked"]').click();
  await settle();
  task = document.getElementById('editForm');
  api.saveEdit(task);
  assert.equal(api.state().tasks.at(-1).task, 'Check the test evidence');
  assert.equal(items.children.length, 1);
  assert.match(items.textContent, /Finish typing after/);
  items.querySelector('[data-focus="remove-parked"]').click();
  await settle();
  assert.equal(document.getElementById('fpParked').hidden, true);
});

test('November wishlist: splitting a legacy tracked booking replaces its old calendar block without touching plans', async t => {
  const {api, document, window} = await app(t);
  api.mutate(d => {
    d.workhub.sessions.push({
      id:'legacy-stopwatch', title:'Legacy stopwatch', kind:'custom', linkId:'', projectId:'',
      start:'2026-11-18T00:00:00.000Z',end:'2026-11-18T01:30:00.000Z',seconds:5400,
      notes:'',chargeCode:'',scheduled:true,
    });
    d.schedule.push({
      date:'2026-11-18',time:'08:00',endTime:'09:00',text:'Legacy stopwatch',kind:'custom',
      activity:'',location:'',linkId:'',bookingId:'legacy-one',planId:'',sessionId:'legacy-stopwatch',
    },{
      date:'2026-11-18',time:'10:00',endTime:'10:30',text:'Independent work plan',kind:'custom',
      activity:'',location:'',linkId:'',bookingId:'plan-one',planId:'',
    });
  });
  api.hub.setTool('sessions');
  api.showTab('studio');
  document.querySelector('[data-session-id="legacy-stopwatch"] [data-hub="session-split"]').click();
  const f = document.getElementById('workSessionSplit');
  const select = f.elements.namedItem('kind');
  select.value = 'custom';
  select.dispatchEvent(new window.Event('change', {bubbles:true}));
  f.elements.namedItem('title').value = 'Other actual work';
  f.dispatchEvent(new window.Event('submit', {bubbles:true,cancelable:true}));
  await settle();
  assert.deepEqual(copy(api.state().schedule.map(row=>row.bookingId)), ['plan-one']);
  const saved = window.WorkHubScheduleEngine.sessions(api.state());
  assert.deepEqual(copy(saved.map(row=>[row.title,row.seconds])), [['Legacy stopwatch',3600],['Other actual work',1800]]);
  assert.equal(saved[0].end, saved[1].start);
});

test('Knowledge tools connect related notes both ways and print chosen sections with live source links', async t => {
  const { api, document, window } = await app(t);
  provideLearningContent(window);
  const note = (id, title, body, testing) => ({
    id, title, body, testing, tags: '', tcodes: '', configuration: '', errors: '',
    projectId: '', ticketId: '', itemId: '',
  });
  api.mutate(d => {
    d.workhub.notes.push(
      note('release-notes', 'Release checklist', 'List the changes.', 'Verify the affected reports.'),
      note('handover-guide', 'Handover guide', 'Explain the next action.', 'Confirm the owner.')
    );
  });
  api.showTab('knowledge');
  await settle();
  const press = (action, value) => document.querySelector('[data-kt="' + action + '"]' +
    (value === undefined ? '' : '[data-value="' + value + '"]')).click();
  press('map');
  press('center', 'note:release-notes');
  press('connect', 'note:handover-guide');
  assert.deepEqual(copy(api.state().workhub.notes[0].relatedArticles), ['note:handover-guide']);
  assert.match(document.querySelector('.kt-map-links').textContent, /Handover guide/);
  press('center', 'note:handover-guide');
  assert.match(document.querySelector('.kt-map-links').textContent, /Release checklist/);
  api.closeModal();
  press('handout');
  press('pick', 'note:release-notes');
  await settle();
  press('add', '1');
  press('pick', 'note:handover-guide');
  await settle();
  press('add', '0');
  press('up', '1');
  let printed;
  window.print = () => {
    printed = document.getElementById('ktPrint').cloneNode(true);
    window.dispatchEvent(new window.Event('afterprint'));
  };
  document.getElementById('ktTitle').value = 'Before the handover';
  press('print');
  assert.equal(printed.querySelector('h1').textContent, 'Before the handover');
  assert.deepEqual([...printed.querySelectorAll('section h2')].map(node => node.textContent),
    ['Situation, cause and solution', 'Testing checklist']);
  assert.match(printed.textContent, /Explain the next action/);
  assert.match(printed.textContent, /Verify the affected reports/);
  assert.doesNotMatch(printed.textContent, /List the changes|Confirm the owner/);
  const source = printed.querySelector('a').hash;
  api.closeModal();
  api.showTab('home');
  window.location.hash = source;
  window.dispatchEvent(new window.Event('hashchange'));
  await settle();
  assert.equal(document.getElementById('rvTitle').textContent, 'Handover guide');
});

test('Account bookmarks migrate from browser storage and merge distinct edits and deletions', async t => {
  const owner = '11111111-1111-4111-8111-111111111111';
  const key = 'workhub.reading.bookmarks.v1:' + owner;
  const position = { index: 0, key: 12, offset: 0, progress: 0 };
  const { api, window, db } = await app(t, {
    storage: { [key]: JSON.stringify([{ id: 'existing', kind: 'personal-note', position }]) },
  });
  await settle();
  await api.flushCloud();
  const rows = api.state().preferences.readingBookmarks;
  assert.equal(rows[0].articleId, 'existing');
  assert.equal(window.localStorage.getItem(key), null);
  assert.equal(db.row.document.data.preferences.readingBookmarks[0].articleId, 'existing');
  const record = (articleId, updated, position) => ({
    id: 'personal-note|' + articleId, articleId, kind: 'personal-note', updated, position,
  });
  const doc = readingBookmarks => ({ data: { preferences: { readingBookmarks } } });
  const merged = window.MMTrackerMerge.merge(
    doc(undefined),
    doc([record('a', 1, position), record('b', 2, position)]),
    doc([record('c', 3, position), record('a', 4, null)])
  );
  assert.equal(merged.conflicts.length, 0);
  assert.deepEqual(copy(merged.data.preferences.readingBookmarks.map(row => [row.articleId, row.position === null])),
    [['a', true], ['b', false], ['c', false]]);
});

test('WorkHub enhancements: capture, bulk tasks, comments, reviews, folder quiz and printable study pack', async t => {
  const { api, document, window } = await app(t);
  const click = selector => {
    const button = document.querySelector(selector);
    assert.ok(button, selector);
    button.click();
  };
  function submit(values = {}) {
    const form = document.querySelector('[data-whx-form]');
    assert.ok(form, document.querySelector(".whx-dialog")?.textContent || document.body.querySelector("#toast")?.textContent);
    for (const [key, value] of Object.entries(values)) form.elements.namedItem(key).value = value;
    form.requestSubmit();
    assert.equal(document.querySelector('[data-whx-error]')?.textContent || '', '');
  }
  click('#whx-capture');
  submit({ text: 'Prepare the walkthrough' });
  assert.equal(api.state().workhub.captureInbox.length, 1);
  click('[data-whx="convert"]');
  submit();
  assert.equal(api.state().workhub.captureInbox.length, 0);
  click('[data-whx="close"]');
  api.showTab('home');
  click('[data-whx="paste"]');
  submit({ list: '1. Send the agenda\n- [x] Collect files' });
  submit();
  assert.deepEqual(copy(api.state().tasks.map(row => row.task)), [
    'Prepare the walkthrough', 'Send the agenda', 'Collect files',
  ]);
  api.mutate(d => {
    d.workhub.knowledgeFolders = [{ id: 'study', name: 'Cert prep', parentId: '' }];
    d.workhub.notes.push({ id: 'study-note', folderId: 'study', title: 'Source determination',
      body: 'Use the correct source.', configuration: '', errors: '', testing: '', tags: '', tcodes: '',
      projectId: '', ticketId: '', itemId: '' });
  });
  api.showTab('knowledge');
  click('[data-kg="folder"][data-id="study"]');
  click('[data-hub="note-view"][data-id="study-note"]');
  const passage = document.querySelector('[data-whx-passage="body"]');
  const range = document.createRange();
  range.setStart(passage.firstChild, 8);
  range.setEnd(passage.firstChild, 22);
  window.getSelection().removeAllRanges();
  window.getSelection().addRange(range);
  assert.equal(window.getSelection().toString(), "correct source");
  click('[data-whx="comment"]');
  submit({ text: 'Confirm this in the workshop' });
  assert.match(document.querySelector('[data-whx-passage="body"] mark').textContent, /correct source/);
  click('[data-whx="card"]');
  submit({ question: 'Which source should I use?', answer: 'The correct source.' });
  click('[data-whx="study"]');
  click('[data-whx="review"]');
  click('[data-whx="rate-good"]');
  assert.ok(api.state().workhub.reviewCards[0].due > Date.now());
  click('[data-whx="quiz-setup"]');
  document.querySelector('[name="folder"][value="study"]').checked = true;
  submit({ count: '1' });
  submit({ q0: 'THE CORRECT SOURCE.' });
  assert.match(document.querySelector('.whx-dialog').textContent, /1 \/ 1/);
  click('[data-whx="close"]');
  click('[data-whx="study"]');
  click('[data-whx="pack"]');
  document.querySelector('[name="note"][value="study-note"]').checked = true;
  document.querySelector('[name="card"]').checked = true;
  const print = new JSDOM('');
  t.after(() => print.window.close());
  print.window.focus = () => {};
  window.open = () => print.window;
  submit({ title: 'My Study Pack' });
  const headings = [...print.window.document.querySelectorAll('h2')].map(h => h.textContent);
  assert.deepEqual(headings, ['Source determination', 'Questions', 'Answer key']);
  assert.match(print.window.document.querySelector('.key').textContent, /The correct source/);
  api.validate(api.state());
});

test('Schedule copies one source day to several dates and skips conflicts per date', async t => {
  const ctx = await app(t);
  const { api, document, window } = ctx;
  addBooking(api, document, '09:00', '10:00', { date: '2026-10-21', text: 'Source work' });
  addBooking(api, document, '09:30', '10:30', { date: '2026-10-22', text: 'Conflict' });
  await settle();
  const form = await openCopyDay(ctx, '2026-10-21');
  await api.action(form.querySelector('[data-action=schedule-copy-add-date]'));
  await api.action(form.querySelector('[data-action=schedule-copy-add-date]'));
  const inputs = [...form.querySelectorAll('[name=targetDate]')];
  for (const [index, date] of [[1, '2026-10-23'], [2, '2026-10-24']]) {
    inputs[index].value = date;
    inputs[index].dispatchEvent(new window.Event('change', { bubbles: true }));
  }
  const rows = [...form.querySelectorAll('[name=booking]')];
  assert.deepEqual(rows.map(row => [row.disabled, row.checked]), [[true, false], [false, true], [false, true]]);
  assert.match(form.textContent, /Overlaps Conflict/);
  submitLocal(window, form);
  await settle();
  assert.deepEqual(copy(api.state().schedule.filter(slot => slot.text === 'Source work').map(slot => slot.date)),
    ['2026-10-21', '2026-10-23', '2026-10-24']);
});

test('Start work saves actual intervals automatically and supports lunch and switching from Pause', async t => {
  const { api, document, window } = await app(t);
  const clock = executionClock(window, '2026-10-28T09:00:00+08:00');
  const task = addMainTask(api, document, 'Review the design');
  const start = document.querySelector('#hubToolbar [data-quick-work]');
  assert.match(start.textContent, /Start work/);
  await api.hub.handle(start);
  const form = document.getElementById('hubTimerStart');
  assert.deepEqual(Array.from(form.elements.kind.options).map(option => option.value).filter(Boolean).sort(),
    ['custom', 'project', 'task', 'ticket']);
  form.elements.kind.value = 'task';
  form.elements.kind.dispatchEvent(new window.Event('change', { bubbles: true }));
  form.elements.linkId.value = task;
  api.hub.submit(form);
  const first = api.hub.timer().id;
  clock('2026-10-28T10:00:00+08:00');
  await hubAction(api, 'timer-pause');
  let pause = document.getElementById('batchTimerPause');
  fill(pause, { reason: 'lunch', notes: 'Out for lunch' });
  api.hub.batchA.submit(pause);
  assert.equal(api.hub.timer().runningSince, null);
  clock('2026-10-28T11:00:00+08:00');
  await hubAction(api, 'timer-resume');
  clock('2026-10-28T11:30:00+08:00');
  await hubAction(api, 'timer-pause');
  pause = document.getElementById('batchTimerPause');
  fill(pause, { reason: 'switch', notes: 'Incoming issue' });
  api.hub.batchA.submit(pause);
  const next = document.getElementById('hubTimerStart');
  assert.equal(next.dataset.expectedTimer, first);
  assert.equal(next.elements.actualStart.value, '');
  assert.equal(api.state().workhub.sessions.length, 0);
  clock('2026-10-28T11:35:00+08:00');
  fill(next, { kind: 'custom', title: 'Investigate issue' });
  api.hub.submit(next);
  assert.notEqual(api.hub.timer().id, first);
  assert.equal(api.hub.timer().started, new window.Date().toISOString());
  assert.equal(api.state().workhub.sessions[0].seconds, 5400);
  assert.equal(api.state().workhub.sessions[0].pauseReason, 'switch');
  assert.equal(api.state().workhub.sessions[0].linkId, task);
  clock('2026-10-28T11:45:00+08:00');
  await hubAction(api, 'timer-stop');
  await settle();
  assert.equal(api.hub.timer(), null);
  const rows = window.WorkHubScheduleEngine.day(api.state(), '2026-10-28');
  assert.deepEqual(Array.from(rows, row => [row.title, row.minutes]), [
    ['Review the design', 90], ['Investigate issue', 10],
  ]);
  assert.ok(rows.every(row => row.scheduled && row.status === 'Actual'));
});

test('Work timer cancellation discards paused time and leaves saved work untouched', async t => {
  const { api, document, window, db } = await app(t);
  const clock = executionClock(window, '2026-10-28T09:00:00+08:00');
  api.hub.startTimer({ kind: 'custom', title: 'Keep this work' });
  clock('2026-10-28T09:15:00+08:00');
  api.hub.finishTimer();
  await settle();
  const saved = copy(api.state().workhub.sessions), writes = db.calls.length;
  api.hub.startTimer({ kind: 'custom', title: 'Discard this work' });
  clock('2026-10-28T10:00:00+08:00');
  await hubAction(api, 'timer-pause');
  const pause = document.getElementById('batchTimerPause');
  fill(pause, { reason: 'lunch' });
  api.hub.batchA.submit(pause);
  assert.equal(api.hub.timer().runningSince, null);
  const key = 'mm-tracker.timer.v1:' + api.cloud.user.id;
  window.confirm = () => false;
  await hubAction(api, 'timer-cancel');
  assert.ok(api.hub.timer());
  assert.ok(window.localStorage.getItem(key));
  window.confirm = () => true;
  await hubAction(api, 'timer-cancel');
  await settle();
  assert.equal(api.hub.timer(), null);
  assert.equal(window.localStorage.getItem(key), null);
  assert.equal(document.getElementById('hubTimerBar'), null);
  assert.deepEqual(copy(api.state().workhub.sessions), saved);
  assert.equal(db.calls.length, writes);
});

test('Schedule deletes only the confirmed actual record, including retained history and legacy dates', async t => {
  const { api, document, window, db } = await app(t);
  executionClock(window, '2026-10-28T17:00:00+08:00');
  addBooking(api, document, '09:00', '12:00', { date: '2026-10-28', text: 'Keep this plan' });
  api.hub.workSchedule.recordEarlier({ kind: 'custom', title: 'Keep this actual',
    start: '2026-10-28T13:00', end: '2026-10-28T14:00' });
  api.hub.workSchedule.recordEarlier({ kind: 'custom', title: 'Remove this actual',
    start: '2026-10-28T10:00', end: '2026-10-28T10:30' });
  const selected = api.state().workhub.sessions.find(s => s.title === 'Remove this actual');
  await hubAction(api, 'session-delete', { id: selected.id });
  assert.ok(api.state().workhub.daySchedule.retained.some(s => s.id === selected.id));
  assert.ok(document.getElementById('hubUndo'));
  await settle();
  api.setMonth('2026-10');
  api.showTab('schedule');
  await api.action(document.querySelector('[data-action="schedule-day"][data-date="2026-10-28"]'));
  const button = () => document.querySelector(`[data-actual-id="${selected.id}"] [data-work-schedule="delete-actual"]`);
  const writes = db.calls.length;
  window.confirm = () => false;
  button().click();
  await settle();
  assert.equal(db.calls.length, writes);
  assert.ok(button());
  window.confirm = () => true;
  button().click();
  await settle();
  assert.equal(button(), null);
  assert.equal(document.getElementById('hubUndo'), null);
  assert.equal(api.state().workhub.daySchedule.retained.length, 0);
  assert.deepEqual(copy(api.state().workhub.sessions.map(s => s.title)), ['Keep this actual']);
  assert.equal(api.scheduleTimeStatus(api.state().schedule[0]), 'Actual');
  assert.ok(!db.row.document.data.workhub.daySchedule.retained.length);

  api.mutate(d => {
    d.workhub.sessions.push({ id: 'legacy-work', title: 'Old saved work', kind: 'custom',
      linkId: '', projectId: '', start: '2026-10-27T23:00:00.000+08:00',
      end: '2026-10-28T01:00:00.000+08:00', seconds: 7200, notes: '', chargeCode: '', scheduled: true });
    for (const [date, time, endTime] of [['2026-10-27', '23:00', '24:00'], ['2026-10-28', '00:00', '01:00']])
      d.schedule.push({ date, time, endTime, text: 'Old saved work', kind: 'custom', activity: '',
        location: '', linkId: '', bookingId: 'legacy-' + date, planId: '', sessionId: 'legacy-work' });
  });
  api.viewBooking('2026-10-28', '00:00');
  document.querySelector('#modal [data-work-schedule="delete-actual"]').click();
  await settle();
  assert.ok(api.state().schedule.every(slot => !slot.sessionId));
  assert.deepEqual(copy(api.state().workhub.sessions.map(s => s.title)), ['Keep this actual']);
  assert.ok(api.state().schedule.every(slot => slot.text === 'Keep this plan'));
  api.validate(api.state());
});
