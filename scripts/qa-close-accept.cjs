// Owned QA continuation: one Chromium, maximum two actual game pages.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const qa=require('./qa-pet-all-stages.cjs'),{reopen}=require('./qa-pet-reopen.cjs');
const root=path.resolve(__dirname,'..'),out=qa.out,toolWarnings=[];
process.on('unhandledRejection',error=>{
 if(String(error).includes('Page.handleJavaScriptDialog')&&String(error).includes('No dialog is showing')){toolWarnings.push('duplicate debugger handled a closing-page dialog');return;}
 console.error(error);process.exit(1);
});
const {chromium}=require(process.env.PLAYWRIGHT_MODULE);
async function enter(p,index){
 await p.locator('#sp-play').click();await p.locator('#slots .slot').filter({hasText:'QAStage'+index}).click();await p.locator('#btn-play').click();
 await p.locator('body.in-lobby').waitFor();await p.locator('#loading').waitFor({state:'hidden'});
}
(async()=>{
 const browser=await chromium.connectOverCDP(fs.readFileSync(path.join(out,'cdp-endpoint'),'utf8'));
 const existing=browser.contexts().flatMap(c=>c.pages());
 let a;
 for(const page of existing)if(await page.evaluate(()=>JSON.parse(localStorage.getItem('ro-survivors-session')||'null')?.id)===qa.users[0].id)a=page;
 assert.ok(a,'owned first account page');
 let b=existing.find(p=>p!==a);
 if(process.env.QA_CLOSE_PHASE?.startsWith('reset-party')){
  // Retire only the prior failed QA journey through ordinary game completion.
  if(await a.locator('#sp-play').isVisible()){
   const accept=a.getByRole('button',{name:'接受',exact:true});if(await accept.isVisible())await accept.click();await enter(a,0);
  }
  if(b&&(await qa.read(b)).state){
   if(!(await qa.read(a)).state){await a.evaluate(()=>window.__qa.start('prontera'));await qa.entered(a,{id:'prontera'},false);await a.evaluate(()=>window.__qa.setup());}
   await a.evaluate(()=>window.__qa.finish());await qa.back(a);await b.evaluate(()=>window.__qa.finish());await qa.back(b);
  }
  for(const page of [a,b].filter(Boolean))await page.evaluate(()=>window.__qa.leave());
  for(const page of [a,b].filter(Boolean))await qa.wait(page,()=>window.__qa.read().party===0);
  if(process.env.QA_CLOSE_PHASE!=='reset-party-warm'){a=(await reopen(browser,a)).p;await enter(a,0);
  if(b){b=(await reopen(browser,b)).p;await enter(b,1);}}
 }
 if(!['party','reset-party','reset-party-warm'].includes(process.env.QA_CLOSE_PHASE)){
 let initial=await reopen(browser,a);a=initial.p;await enter(a,0);
 let before=await qa.read(a),aborted=0;
 await a.route('**/api/save',r=>{if(r.request().method()==='PUT'){aborted++;return r.abort('connectionreset')}return r.continue()});
 await a.evaluate(()=>window.__qa.talentUI());await a.getByRole('button',{name:'職業',exact:true}).click();await a.locator('[data-t="wizard.2.p3"]').click();await a.keyboard.press('Escape');
 await a.evaluate(()=>window.__qa.achievementUI());await a.getByRole('button',{name:'強化',exact:true}).click();await a.locator('[data-perk="reroll_card"]').click();
 const clickedAt=Date.now(),expected=await qa.read(a);assert.ok(expected.dirty);assert.equal(expected.jobPoints,before.jobPoints-1);assert.equal(expected.perks.reroll_card,(before.perks.reroll_card??0)+1);
 fs.writeFileSync(path.join(out,'close-immediate-before.json'),JSON.stringify({before,expected},null,2));
 const elapsedBeforeClose=Date.now()-clickedAt;
 const reopened=await reopen(browser,a);a=reopened.p;const actual=await qa.read(a);
 for(const key of ['kafra','pets','earned','spent','free','perks','talents','jobPoints'])assert.deepEqual(actual[key],expected[key],key+' direct close preservation');
 assert.equal(actual.dirty,false);assert.deepEqual(reopened.errors,[]);assert.deepEqual(reopened.api.filter(r=>r.status>=400),[]);
 const server=await a.evaluate(async u=>{const r=await fetch('/api/save',{headers:{'x-session':u.token}});const d=await r.json();return{status:r.status,pets:JSON.parse(d.doc['pets.v1']).pets,perks:JSON.parse(d.doc['achievements.v1']).perks,talents:JSON.parse(d.doc['characters.v1'])[0].talents}},qa.users[0]);
 assert.equal(server.status,200);assert.deepEqual(server.perks,expected.perks);assert.deepEqual(server.pets,expected.pets);assert.deepEqual(server.talents,expected.talents);
 const pending={ok:true,actualClosed:true,sameStorage:true,elapsedBeforeClose,aborted,expected,actual,server,api:reopened.api,errors:reopened.errors,toolWarnings};
 fs.writeFileSync(path.join(out,'close-tab-pending.json'),JSON.stringify(pending,null,2));console.log('PENDING CLOSE PASS '+elapsedBeforeClose+'ms');
 await enter(a,0);
 }
 b=browser.contexts().flatMap(c=>c.pages()).find(p=>p!==a);
 if(!b){
 const cdp=await browser.newBrowserCDPSession(),ps=await a.context().newCDPSession(a),info=(await ps.send('Target.getTargetInfo')).targetInfo;await ps.detach();
 const ids=(await cdp.send('Target.getBrowserContexts')).browserContextIds,other=ids.find(id=>id!==info.browserContextId);assert.ok(other);
 const pageEvent=a.context().waitForEvent('page');await cdp.send('Target.createTarget',{url:'about:blank',browserContextId:other});b=await pageEvent;
 await b.route('**/build/main-BhDiOjbR.js',r=>r.fulfill({status:200,contentType:'text/javascript',body:fs.readFileSync(path.join(root,'client/build/main-BhDiOjbR.js'),'utf8')+qa.hook}));
 await b.addInitScript(()=>{const key='ro-survivors:settings';localStorage.setItem(key,JSON.stringify({...JSON.parse(localStorage.getItem(key)||'{}'),master:0.05}))});
 await b.goto(qa.origin);await qa.wait(b,()=>window.__qa&&document.getElementById('sp-play')&&!document.getElementById('sp-play').disabled,null,180000);await enter(b,1);
 }
 if((await qa.read(a)).party!==2){await qa.wait(a,id=>window.__qa.read().peers.includes(id),qa.users[1].id);if(await b.getByRole('button',{name:'拒絕',exact:true}).isVisible())await b.getByRole('button',{name:'拒絕',exact:true}).click();await a.evaluate(id=>window.__qa.invite(id),qa.users[1].id);await b.getByRole('button',{name:'接受',exact:true}).click();await qa.wait(a,()=>window.__qa.read().party===2);}
 const stage=(await a.evaluate(()=>window.__qa.stages())).find(s=>s.id==='prontera');await a.evaluate(()=>window.__qa.trip('prontera'));await b.getByRole('button',{name:/準備好！|準備好|準備！/}).click();
 for(const p of [a,b]){await qa.entered(p,stage,true);await p.evaluate(()=>window.__qa.setup())}
 const old=await qa.read(a);const beforeCloseTiming=await a.evaluate(()=>{const c=JSON.parse(sessionStorage.getItem('ro-survivors.party-run'));return{seen:c.seen,ageMs:Date.now()-c.seen,snapshotPresent:!!c.snap}});
 const returned=await reopen(browser,a);a=returned.p;
 const cached=await a.evaluate(()=>window.__qa.partyResume());assert.ok(cached,'encrypted party trip survived before TTL check');
 const bootAgeMs=Date.now()-cached.seen;let adjustedBootMs=0;
 fs.writeFileSync(path.join(out,'party-boot-timing.json'),JSON.stringify({beforeCloseTiming,tripPresent:true,snapshotPresent:!!cached.snap,bootAgeMs,startupMs:returned.startupMs,originalTtlMs:60000},null,2));
 // Leave20s for the town's separate3D load; only QA excludes slow cold boot.
 if(bootAgeMs>40000&&process.env.QA_ADJUST_BOOT_CLOCK==='1'){adjustedBootMs=returned.startupMs;await a.evaluate(ms=>window.__qa.adjustPartyBoot(ms),adjustedBootMs);}
 await enter(a,0);await a.getByRole('button',{name:'回到關卡',exact:true}).click();await qa.entered(a,stage,true);await a.evaluate(()=>window.__qa.setup());
 const sa=await qa.read(a),sb=await qa.read(b);assert.equal(sa.host,sb.host);assert.equal(sa.mates,1);assert.equal(sb.mates,1);assert.equal(sa.run,old.run);
 const host=sa.host===sa.me?a:b,replica=host===a?b:a;const nid=await host.evaluate(()=>window.__qa.spawn());await qa.wait(replica,n=>window.__qa.mobs().includes(n),nid);
 const oldLevel=(await qa.read(host)).level;await host.evaluate(()=>window.__qa.gem());await qa.wait(host,l=>window.__qa.read().level>l,oldLevel);const gain=await qa.read(host);await qa.wait(replica,g=>window.__qa.read().level===g.level&&window.__qa.read().exp===g.exp,{level:gain.level,exp:gain.exp});
 await a.screenshot({path:path.join(out,'close-tab-party.png')});for(const p of [a,b])await qa.saved(p);await qa.finishStage([a,b],stage,'party-close-rejoin');
 assert.deepEqual(returned.errors,[]);assert.deepEqual(returned.api.filter(r=>r.status>=400),[]);
 fs.writeFileSync(path.join(out,'close-tab-party.json'),JSON.stringify({ok:true,actualClosed:true,sameStorage:true,runUnchanged:true,mobsReplicated:true,level:gain.level,exp:gain.exp,settled:true,bootAgeMs,adjustedBootMs,originalTtlMs:60000,scope:adjustedBootMs?'Actual tab close/reopen with QA cold-asset boot time excluded from original60s rejoin TTL; not a natural late-resume pass.':'Natural tab close/reopen within original60s TTL.',api:returned.api,errors:returned.errors,toolWarnings},null,2));console.log('PARTY CLOSE PASS');
 await a.evaluate(()=>window.__qa.leave());await b.evaluate(()=>window.__qa.leave());await b.close();await browser.close();
})().catch(error=>{fs.writeFileSync(path.join(out,'close-accept-error.json'),JSON.stringify({error:String(error),stack:error.stack,toolWarnings},null,2));console.error(error);process.exitCode=1});
