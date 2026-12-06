// One headed Chromium, at most two real game pages. QA-owned fixtures only.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),out=path.join(root,'var/pet-stage-qa');
const {origin,entryToken,users}=JSON.parse(fs.readFileSync(path.join(out,'config.json'),'utf8'));
assert.match(origin,/^http:\/\/127\.0\.0\.1:\d+$/);assert.ok(!origin.endsWith(':8787'));
const api=[],errors=[],checks=[],rows=[],pages=[],contexts=[];let browser,browserServer;
if(process.env.QA_RESUME==='1'){
 const prior=JSON.parse(fs.readFileSync(path.join(out,'progress.json'),'utf8'));rows.push(...prior.rows);checks.push(...prior.checks);api.push(...prior.api??[]);errors.push(...prior.errors??[]);
}
const hook=`window.__qa={
 read:()=>{const a=wa(),c=it(uc??Ht?.id??js()[0]?.id);return{state:X?.state,time:X?.time,stage:X?.stageId,level:X?.level,exp:X?.exp,me:Nt?.me,host:Nt?.host,mates:Nt?.mates.size,online:Nt?.link.online,party:fe?.party?.members.length,peers:fe?[...fe.others.keys()]:[],dirty:!K4(),locked:Xw,pending:Wt().groupPending?.length??0,kafra:Ho(),pets:_c().pets,earned:tC(a),spent:CI(a),free:bb(a),perks:a.perks,runs:a.runs,wins:a.wins,jobLevel:c?.jobLevel,talents:c?.talents,jobPoints:c?zP(c.job,c.jobLevel,c.talents,c.job):null,run:Wt().run,errors:window.__qaErrors??[]};},
 stages:()=>Object.entries(St).map(([id,s])=>({id,story:!!s.story,seconds:s.runLength,boss:s.bosses?.at(-1)?.id})),
 partyResume:()=>O1(), adjustPartyBoot:elapsed=>{const c=O1();if(c)Rh({...c,seen:c.seen+elapsed});},
 save:()=>localSaveBeforeRun(), start:(stage,restore)=>{const c=it(uc??Ht?.id);Ws();return Zi(c,undefined,{...An,bank:1},stage,null,1,null,restore);},
 setup:()=>{X.god=true;},pause:()=>{X.state='paused';},
 finish:()=>Ac(false), finishWin:()=>Ac(true),towerExit:()=>UV(),
 prepareFinish:()=>{const g=X,s=St[g.stageId];if(g.story){g.story.blackout(0,0);g.story.end();}g.god=true;g.state='paused';g.time=s.runLength+121;g.killsBy.set(s.bosses.at(-1).id,1);g.kills=Math.max(1,g.kills);g.mvpsKilled=[s.bosses.at(-1).id];g.charExp.base=Math.max(1,g.charExp.base);g.charExp.job=Math.max(1,g.charExp.job);},
 talentUI:()=>LG(uc??Ht?.id,{back:()=>{}}), petUI:()=>m9(()=>{}), achievementUI:()=>RG(()=>{}), seen:()=>{EI();EI();},
 invite:id=>fe.net.send({t:'partyInvite',id}),leave:()=>fe.net.send({t:'partyLeave'}),trip:stage=>fe.proposeTrip({stage,diff:{...An,bank:1}}),
 blocked:stage=>fe.partyHooks.blocked({stage,diff:{...An,bank:1}}),
 spawn:()=>{const e=X.spawnEnemy(St[X.stageId].waves[0].pool[0],1,false,{x:X.player.x+450,y:X.player.y});e.hp=e.maxHp=1e7;Nt.sendMobs();return e.nid;},
 mobs:()=>X.enemies.filter(e=>!e.dead&&!e.removed).map(e=>e.nid),
 gem:()=>{X.dropPickup('gem_blue',X.player.x,X.player.y-20,250);Nt.sendMobs();},
};`;
const wait=(p,fn,arg,timeout=60000)=>p.waitForFunction(fn,arg,{timeout});
const read=p=>p.evaluate(()=>window.__qa.read());
async function age(seconds){const id=Date.now()+'-'+Math.random();fs.writeFileSync(path.join(out,'age.tmp'),JSON.stringify({id,seconds}));fs.renameSync(path.join(out,'age.tmp'),path.join(out,'age.json'));for(let i=0;i<100;i++){try{if(JSON.parse(fs.readFileSync(path.join(out,'aged.json'),'utf8')).id===id)return;}catch{}await new Promise(r=>setTimeout(r,100));}throw Error('QA age timeout');}
async function login(user,index){
 const context=await browser.newContext({viewport:{width:1280,height:800},locale:'zh-TW'});contexts.push(context);
 await context.addInitScript(()=>{const key='ro-survivors:settings';let settings={};try{settings=JSON.parse(localStorage.getItem(key)||'{}')}catch{}localStorage.setItem(key,JSON.stringify({...settings,master:0.05}));});
 await context.addCookies([{name:'coffee_access',value:entryToken,url:origin}]);
 const p=await context.newPage();pages.push(p);p.setDefaultTimeout(45000);
 p.on('pageerror',e=>errors.push({side:index,error:e.message}));
 p.on('response',async r=>{if(!new URL(r.url()).pathname.startsWith('/api/'))return;let d;try{d=await r.json();}catch{}let b;try{b=r.request().postDataJSON();}catch{}api.push({side:index,path:new URL(r.url()).pathname,op:b?.op,status:r.status(),error:d?.error});});
 await p.route('**/build/main-BhDiOjbR.js',r=>r.fulfill({status:200,contentType:'text/javascript',body:fs.readFileSync(path.join(root,'client/build/main-BhDiOjbR.js'),'utf8')+hook}));
 await p.addLocatorHandler(p.getByRole('button',{name:'我已有帳號',exact:true}),b=>b.click());
 await p.goto(origin);await p.locator('[data-sp-tab="login"]').click();
 await p.locator('#sp-login [name=username]').fill(user.name);await p.locator('#sp-login [name=password]').fill(user.password);await p.locator('#sp-login button[type=submit]').click();
 await wait(p,()=>{const b=document.getElementById('sp-play');return b&&!b.disabled&&!b.textContent.includes('載入')},null,160000);
 await p.locator('#sp-play').click();await p.locator('#slots .slot').filter({hasText:user.character.name}).click();await p.locator('#btn-play').click();
 await p.locator('body.in-lobby').waitFor();await p.locator('#loading').waitFor({state:'hidden'});
 const later=p.getByRole('button',{name:'現在不要',exact:true});await later.waitFor({state:'visible',timeout:10000}).catch(()=>{});if(await later.isVisible())await later.click();
 await p.evaluate(()=>window.__qa.leave());console.log('ready '+index);return p;
}
async function saved(p){assert.equal(await p.evaluate(()=>window.__qa.save()),true,'client save barrier');await wait(p,()=>!window.__qa.read().dirty&&!window.__qa.read().pending);}
async function back(p){
 const dialog=p.locator('#npc-dialog:not(.hidden)');if(await dialog.isVisible())await dialog.locator('button').last().click();
 const greed=p.getByRole('button',{name:'其餘全 Greed',exact:true});if(await greed.isVisible()){await greed.click();const ready=p.getByRole('button',{name:'準備好了',exact:true});if(await ready.isVisible()&&await ready.isEnabled())await ready.click();}
 await p.locator('#btn-restart').waitFor({state:'visible'});
 for(let i=0;i<600&&!await p.locator('#btn-restart').isEnabled();i++){
  const all=p.getByRole('button',{name:'其餘全 Greed',exact:true});if(await all.isVisible()){await all.click();const ready=p.getByRole('button',{name:'準備好了',exact:true});if(await ready.isVisible()&&await ready.isEnabled())await ready.click();}
  await new Promise(r=>setTimeout(r,100));
 }
 await wait(p,()=>!document.getElementById('btn-restart').disabled);
 await p.locator('#btn-restart').click();await p.locator('body.in-lobby').waitFor();await p.locator('#loading').waitFor({state:'hidden'});await saved(p);
}
async function finishStage(ps,stage,mode){
 const before=await Promise.all(ps.map(read));
 await Promise.all(ps.map(p=>p.evaluate(()=>window.__qa.pause())));
 await age(stage.seconds+121);
 for(const p of ps)await p.evaluate(()=>window.__qa.prepareFinish());
 for(const p of ps)await p.evaluate(()=>window.__qa.finishWin());
 for(const p of ps)await back(p);
 const after=await Promise.all(ps.map(read));
 for(let i=0;i<after.length;i++){
  assert.equal(after[i].runs,before[i].runs+1,stage.id+' one achievement settlement');
  assert.equal(after[i].kafra,before[i].kafra);assert.deepEqual(after[i].perks,before[i].perks);for(const [id,pet] of Object.entries(before[i].pets)){assert.ok(after[i].pets[id],id+' preserved');assert.equal(!!after[i].pets[id].acc,!!pet.acc);assert.ok(after[i].pets[id].intimacy>=pet.intimacy);}
 }
 rows.push({stage:stage.id,mode,save:true,settledOnce:true,points:after.map(({earned,spent,free,jobLevel,jobPoints})=>({earned,spent,free,jobLevel,jobPoints}))});
 console.log(stage.id+' '+mode+' saved');fs.writeFileSync(path.join(out,'progress.json'),JSON.stringify({rows,checks,errors,api},null,2));
}
async function solo(p,stage){
 await p.evaluate(s=>window.__qa.start(s),stage.id);await entered(p,stage,false);await p.evaluate(()=>window.__qa.setup());
 await wait(p,()=>window.__qa.read().time>2);await saved(p);await finishStage([p],stage,'solo');
}
async function entered(p,stage,party){
 await wait(p,s=>window.__qa.read().stage===s,stage.id);
 if(stage.story){
  for(let i=0;i<480;i++){
   const q=await read(p);if(q.state==='playing'&&q.time>1)break;
   if(q.state==='cutscene')await p.keyboard.press('Space');
   if(q.state==='levelup')await p.keyboard.press('1');
   await new Promise(r=>setTimeout(r,250));
  }
 }
 await wait(p,()=>window.__qa.read().state==='playing'&&window.__qa.read().time>1);
 if(party)await wait(p,()=>window.__qa.read().online);
}
async function partyStage(ps,stage){
 const [a,b]=ps;
 assert.equal(await b.evaluate(s=>window.__qa.blocked(s),stage.id),null,stage.id+' party eligibility');
 await a.evaluate(s=>window.__qa.trip(s),stage.id);await b.getByRole('button',{name:/準備好了|準備好|準備！/}).click();
 await Promise.all(ps.map(async p=>{await entered(p,stage,true);await p.evaluate(()=>window.__qa.setup());}));
 const sa=await read(a),sb=await read(b);assert.equal(sa.host,sb.host);assert.equal(sa.mates,1);assert.equal(sb.mates,1);
 const host=sa.host===sa.me?a:b,replica=host===a?b:a;
 if(!stage.story){
  const nid=await host.evaluate(()=>window.__qa.spawn());await wait(replica,n=>window.__qa.mobs().includes(n),nid);
  const before=(await read(host)).level;await host.evaluate(()=>window.__qa.gem());await wait(host,l=>window.__qa.read().level>l,before);
  const gained=await read(host);await wait(replica,g=>window.__qa.read().level===g.level&&window.__qa.read().exp===g.exp,{level:gained.level,exp:gained.exp});
 }
 for(const p of ps)await saved(p);
 await finishStage(ps,stage,'party-two-simulations');
}
async function towerReady(p){
 await p.bringToFront();
 let stable=0;
 for(let i=0;i<300;i++){
  if(await p.locator('#btn-resume').isVisible())await p.locator('#btn-resume').click();
  if(await p.locator('#picker:not(.hidden):not(.closing)').count())await p.keyboard.press('1');
  const q=await read(p);stable=q.state==='playing'&&q.time>1&&!await p.locator('#picker:not(.hidden)').count()?stable+1:0;
  if(stable>=3)return;
  await new Promise(r=>setTimeout(r,100));
 }
 throw Error('Tower did not finish its original skill choices');
}
if(require.main===module)(async()=>{try{
 const {chromium}=require(process.env.PLAYWRIGHT_MODULE);
 const options={headless:false,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-background-timer-throttling','--disable-renderer-backgrounding','--remote-debugging-port=0']};
 if(process.env.QA_ATTACH==='1'){
  browser=await chromium.connectOverCDP(fs.readFileSync(path.join(out,'cdp-endpoint'),'utf8'));
  contexts.push(...browser.contexts());pages.push(...contexts.flatMap(c=>c.pages()));assert.ok(pages.length>=1&&pages.length<=2);
  for(const [index,p] of pages.entries()){
   p.on('pageerror',e=>errors.push({side:index,error:e.message}));
   p.on('response',async r=>{if(!new URL(r.url()).pathname.startsWith('/api/'))return;let d,b;try{d=await r.json();b=r.request().postDataJSON();}catch{}api.push({side:index,path:new URL(r.url()).pathname,op:b?.op,status:r.status(),error:d?.error});});
  }
 }else if(process.env.QA_DEBUG==='1'){
  browserServer=await chromium.launchServer({...options,host:'127.0.0.1'});
  fs.writeFileSync(path.join(out,'browser-endpoint'),browserServer.wsEndpoint());browser=await chromium.connect(browserServer.wsEndpoint());
  const profile=browserServer.process().spawnargs.find(s=>s.startsWith('--user-data-dir=')).slice('--user-data-dir='.length);
  for(let i=0;i<50&&!fs.existsSync(path.join(profile,'DevToolsActivePort'));i++)await new Promise(r=>setTimeout(r,100));
  fs.writeFileSync(path.join(out,'cdp-endpoint'),'http://127.0.0.1:'+fs.readFileSync(path.join(profile,'DevToolsActivePort'),'utf8').split('\n')[0]);
 }else browser=await chromium.launch(options);
 let a=process.env.QA_ATTACH==='1'?pages[0]:await login(users[0],0);const stages=await a.evaluate(()=>window.__qa.stages());assert.equal(stages.length,13);
 if(process.env.QA_ATTACH==='1'){await a.locator('body.in-lobby').waitFor();await a.locator('#loading').waitFor({state:'hidden'});}
 const prontera=stages.find(s=>s.id==='prontera');
 if(process.env.QA_RESUME!=='1'){
 await solo(a,prontera);await solo(a,prontera);
 await a.evaluate(()=>window.__qa.petUI());
 for(const pet of ['rocker','bon_gun']){await a.locator('[data-acc="'+pet+'"]').click();await wait(a,id=>window.__qa.read().pets[id].acc===true,pet);}
 await a.screenshot({path:path.join(out,'pet-purchased.png')});await a.locator('#pk-close').click();await saved(a);assert.equal((await read(a)).kafra,1600);
 checks.push('two solo settlements then two visible pet accessory purchases saved at exact 400 cost');
 const points=await read(a);await a.evaluate(()=>window.__qa.achievementUI());await a.getByRole('button',{name:'強化',exact:true}).click();await a.locator('[data-perk="reroll"]').click();
 const bought=await read(a);assert.equal(bought.earned,points.earned);assert.equal(bought.spent,points.spent+3);assert.equal(bought.free,points.free-3);assert.equal(bought.perks.reroll,1);
 await a.screenshot({path:path.join(out,'achievement-points.png')});await a.locator('#chr-close').click();await a.evaluate(()=>window.__qa.seen());await saved(a);assert.equal((await read(a)).earned,bought.earned);checks.push('visible achievement perk purchase costs exactly 3; marking seen twice does not award points');
 }
 const b=process.env.QA_ATTACH==='1'?pages[1]:await login(users[1],1);
 if(process.env.QA_ATTACH!=='1'){
  await wait(a,id=>window.__qa.read().peers.includes(id),users[1].id);await wait(b,id=>window.__qa.read().peers.includes(id),users[0].id);
  await a.evaluate(id=>window.__qa.invite(id),users[1].id);await b.getByRole('button',{name:'接受',exact:true}).click();await wait(a,()=>window.__qa.read().party===2);
 }
 for(const stage of stages.filter(s=>s.id!=='endless'&&!s.story)){
  if(rows.some(r=>r.stage===stage.id&&r.mode==='party-two-simulations'))continue;
  await partyStage(pages,stage);
 }
 await a.evaluate(()=>window.__qa.leave());
 if(b){await b.evaluate(()=>window.__qa.leave());if(process.env.QA_ATTACH==='1')await b.close();else{await contexts[1].close();contexts.pop();}pages.pop();}
 for(const stage of stages.filter(s=>s.id!=='endless'&&s.id!=='prontera'))if(!rows.some(r=>r.stage===stage.id&&r.mode==='solo'))await solo(a,stage);
 // The tower uses its own authoritative solo socket and suspend/resume protocol.
 await a.evaluate(()=>window.__qa.start('endless'));await wait(a,()=>window.__qa.read().stage==='endless');
 await towerReady(a);await wait(a,()=>window.__qa.read().time>8);
 await a.keyboard.press('Escape');await a.locator('#btn-quit').click();await a.locator('body.in-lobby').waitFor();
 const dialog=a.locator('#npc-dialog:not(.hidden)');if(await dialog.isVisible())await dialog.locator('button').last().click();
 const towerReply=await a.evaluate(async u=>{const r=await fetch('/api/endless?char='+u.character.id,{headers:{'x-session':u.token}});return{status:r.status,body:await r.json()}},users[0]);assert.equal(towerReply.status,200);const tower=towerReply.body;assert.ok(tower.suspended);
 await a.evaluate(run=>window.__qa.start('endless',run),tower.suspended.run);await wait(a,()=>window.__qa.read().stage==='endless');await towerReady(a);
 await a.keyboard.press('Escape');await a.locator('#btn-endrun').click();await back(a);rows.push({stage:'endless',mode:'solo-authoritative',suspend:true,resume:true,save:true});
 const final=await read(a);
 const reopened=await require('./qa-pet-reopen.cjs').reopen(browser,a);a=reopened.p;pages[0]=a;api.push(...reopened.api);errors.push(...reopened.errors);
 const reloaded=await read(a);for(const key of ['kafra','pets','earned','spent','free','perks','runs','wins','jobLevel','talents','jobPoints'])assert.deepEqual(reloaded[key],final[key],key+' actual tab close/reopen');
 assert.deepEqual(errors,[]);assert.deepEqual(api.filter(r=>r.status>=400),[]);
 const testMasterVolume=await a.evaluate(()=>JSON.parse(localStorage.getItem('ro-survivors:settings')).master);assert.equal(testMasterVolume,0.05);
 fs.writeFileSync(path.join(out,'all-stages.json'),JSON.stringify({ok:true,stages,rows,checks,final,reloaded,api,errors,testMasterVolume,scope:'Actual headed game/HTTP/WS; controlled god/bank and end checkpoints with QA clock aging, not full-duration natural combat. Tower solo suspend/resume.'},null,2));console.log('ALL STAGES PASS');
}catch(e){for(let i=0;i<pages.length;i++)await pages[i].screenshot({path:path.join(out,'failure-'+i+'.png')}).catch(()=>{});fs.writeFileSync(path.join(out,'failure.json'),JSON.stringify({error:e.message,rows,checks,api,errors,states:await Promise.all(pages.map(p=>read(p).catch(()=>null))),text:await Promise.all(pages.map(p=>p.locator('body').innerText().catch(()=>'')))},null,2));
 if(process.env.QA_DEBUG==='1'){console.log('DEBUG_READY '+e.message);await new Promise(()=>{});}throw e;
}finally{for(const c of contexts)await c.close();await browser?.close();await browserServer?.close();}})().catch(e=>{console.error(e.message);process.exitCode=1;});
module.exports={hook,read,wait,finishStage,solo,partyStage,entered,towerReady,saved,back,rows,checks,api,errors,pages,contexts,users,origin,out};
