import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {test} from 'node:test';
import {JSDOM} from 'jsdom';

const root=new URL('../',import.meta.url);
const html=readFileSync(new URL('index.html',root),'utf8');
const workspaceAssets=(document,selector,template)=>[...document.querySelectorAll(selector),...document.getElementById(template).content.querySelectorAll(selector)];


test('production loads existing local assets, engines before interfaces, and the application last',t=>{
 const dom=new JSDOM(html,{url:'https://losthaidid.github.io/mm-tracker/'});t.after(()=>dom.window.close());
 const {document}=dom.window;
 const scripts=workspaceAssets(document,'script[src]','workspaceScripts').map(s=>new URL(s.getAttribute('src'),document.baseURI).pathname.split('/mm-tracker/')[1]);
 const styles=workspaceAssets(document,'link[rel="stylesheet"]','workspaceStyles').map(s=>new URL(s.getAttribute('href'),document.baseURI).pathname.split('/mm-tracker/')[1]);
 for(const file of [...scripts,...styles])assert.ok(existsSync(new URL(file,root)),file+' exists');
 assert.equal(new Set(scripts).size,scripts.length);
 assert.equal(scripts.at(-1),'app.js');assert.equal(styles[0],'base.css');assert.equal(styles.at(-1),'custom.css');
 assert.ok(scripts.indexOf('world-window.js')<scripts.indexOf('website-designs.js'));
 assert.ok(styles.indexOf('workspace-redesign.css')>styles.indexOf('website-fiori.css'));
 for(const [before,after]of [['validator-engine.js','validator-corrections.js'],['validator-transform.js','validator-corrections.js'],['validator-corrections.js','validator-studio.js']])assert.ok(scripts.indexOf(before)<scripts.indexOf(after),before+' before '+after);
 for(const [before,after]of [['english-grammar-data.js','english-grammar-checks.js'],['english-grammar-checks.js','english-coach-engine.js'],['english-coach-engine.js','english-grammar.js'],['english-grammar.js','english-coach.js'],['english-coach-engine.js','english-coach-proofreader.js'],['english-coach-proofreader.js','english-coach.js']])assert.ok(scripts.indexOf(before)<scripts.indexOf(after),before+' before '+after);
 for(const [before,after] of [['validator-engine.js','validator-reference-data.js'],['validator-reference-data.js','validator-studio.js'],['vendor/ssf.js','validator-files.js'],['validator-files.js','validator-xls.js'],['validator-xls.js','validator-csv.js'],['validator-files.js','validator-csv.js'],['validator-csv.js','validator-studio.js'],['validator-files.js','validator-compare-engine.js'],['validator-compare-engine.js','validator-compare.js'],['validator-compare.js','validator-studio.js'],['validator-transform.js','validator-reconcile-engine.js'],['validator-compare-engine.js','validator-reconcile-engine.js'],['validator-reconcile-engine.js','validator-reconcile.js'],['validator-reconcile.js','validator-studio.js']])assert.ok(scripts.indexOf(before)<scripts.indexOf(after),before+' before '+after);
 for(const [before,after]of [['vendor/jszip.min.js','app.js'],['tng-wallet.js','tng-engine.js'],['tng-engine.js','tng-files.js'],['schedule-engine.js','work-schedule.js'],['work-schedule.js','studio.js'],['studio.js','app.js'],['my-day-engine.js','my-day.js'],['my-day-quotes.js','my-day-visuals.js'],['my-day-scenes.js','my-day-visuals.js'],['my-day-visuals.js','my-day.js'],['my-day.js','studio.js'],['validator-engine.js','validator-studio.js'],['validator-files.js','validator-studio.js'],['leave-balance-engine.js','leave-balances.js'],['leave-balances.js','studio.js'],['claims-engine.js','claims.js'],['recipients-engine.js','recipients.js'],['work-library-engine.js','work-library.js']])assert.ok(scripts.indexOf(before)<scripts.indexOf(after),before+' before '+after);
 for(const [before,after]of [['rehearsal-engine.js','process-sentences-engine.js'],['process-sentences-engine.js','process-sentences.js'],['process-sentences.js','process-canvas.js'],['batch-c-engine.js','batch-c-files.js'],['batch-c-files.js','batch-c-store.js'],['batch-c-store.js','batch-c.js'],['batch-c.js','studio.js'],['rehearsal-engine.js','process-hub-files.js'],['process-hub-files.js','rehearsal.js'],['presentation-break.js','focus-panel.js'],['rest-audio.js','rest-room.js'],['rest-room.js','my-day.js']])assert.ok(scripts.indexOf(before)<scripts.indexOf(after));
 assert.ok(styles.indexOf('my-day.css')<styles.indexOf('my-day-visuals.css'));assert.ok(styles.indexOf('my-day-visuals.css')<styles.indexOf('rest-room.css'));
 assert.ok([...document.querySelectorAll('script:not([src])')].every(s=>s.type==='application/json'),'page only embeds JSON, not executable application code');
 const seed=JSON.parse(document.getElementById('seedData').textContent);
 for(const name of ['tickets','trackers','tasks','specs','schedule'])assert.deepEqual(seed[name],[],name+' starts empty');
});

test('production and development previews share the supplied ZIP reader',()=>{
 const vendor=readFileSync(new URL('vendor/jszip.min.js',root),'utf8');assert.match(vendor,/JSZip v3\.10\.1/);assert.match(vendor,/MIT license/);
 assert.ok(!existsSync(new URL('tests/validator-zip.js',root)));
 for(const file of ['tests/validator-preview.html','tests/wishlist-preview.html'])assert.match(readFileSync(new URL(file,root),'utf8'),/\.\.\/vendor\/jszip\.min\.js/);
});
test('audience window loads only its isolated renderer and controller, with no account client',t=>{
 const dom=new JSDOM(readFileSync(new URL('audience.html',root),'utf8'));t.after(()=>dom.window.close());
 const scripts=[...dom.window.document.querySelectorAll('script[src]')].map(s=>s.getAttribute('src').split('?')[0]);
 assert.deepEqual(scripts,['./process-canvas-art.js','./audience-view.js','./audience.js']);
 assert.match(dom.window.document.querySelector('meta[http-equiv="Content-Security-Policy"]').content,/connect-src 'none'/);
 const main=new JSDOM(html);t.after(()=>main.window.close());const order=workspaceAssets(main.window.document,'script[src]','workspaceScripts').map(s=>s.getAttribute('src').split('?')[0]);
 assert.ok(order.indexOf('./audience-view.js')<order.indexOf('./presenter.js'));assert.ok(order.indexOf('./presenter.js')<order.indexOf('./rehearsal.js'));
});
test('private presenter shell loads no account client and keeps network access closed',t=>{
 const dom=new JSDOM(readFileSync(new URL('presenter-window.html',root),'utf8'));t.after(()=>dom.window.close());
 const d=dom.window.document;
 assert.deepEqual([...d.querySelectorAll('script[src]')].map(s=>s.getAttribute('src').split('?')[0]),['./presenter-window.js']);
 assert.match(d.querySelector('meta[http-equiv="Content-Security-Policy"]').content,/connect-src 'none'/);
 assert.equal(d.querySelectorAll('button,input,select').length,0);
});
