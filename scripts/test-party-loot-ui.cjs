// Two real browser sessions and real lobby/run sockets; controlled final checkpoint.
const fs=require('node:fs/promises'),path=require('node:path'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{createInterface}=require('node:readline');
const root=path.resolve(__dirname,'..'),evidence=path.join(root,'docs/ai-team/evidence/party-loot');
(async()=>{
 const {chromium}=require(process.env.PLAYWRIGHT_MODULE);
 assert.ok(process.env.COFFEE_ENGINE_PATH?.includes('qa-party-loot-build'));
 await fs.mkdir(evidence,{recursive:true});
 const child=spawn(path.join(root,'var/runtime/python/python.exe'),['-X','utf8','scripts/test-party-loot-ui.py'],{cwd:root,env:process.env,windowsHide:true,stdio:['pipe','pipe','pipe']});
 let privateErrors='';child.stderr.on('data',v=>privateErrors+=v);
 const closed=new Promise(r=>child.once('exit',r));const lines=createInterface({input:child.stdout});
 const next=()=>new Promise((resolve,reject)=>{
  const done=s=>{if(!s.startsWith('{'))return;lines.removeListener('line',done);child.removeListener('exit',failed);resolve(JSON.parse(s));};
  const failed=()=>{lines.removeListener('line',done);reject(Error('QA fixture ended ('+(privateErrors.match(/\b\w*(?:Error|Timeout|Violation)\b/g)?.at(-1)??'unknown')+')'));};
  if(child.exitCode!==null)return failed();lines.on('line',done);child.once('exit',failed);
 });
 const boot=await next();let browser;const sessions=[],checks=[];let release;
 const hold=new Promise(r=>release=r),waiters=[];
 try{
  browser=await chromium.launch({headless:true});const original=browser.newContext.bind(browser);
  browser.newContext=async options=>{const context=await original(options);await context.route('**/build/main-BhDiOjbR.js',async route=>{
   const response=await route.fetch();await route.fulfill({response,body:await response.text()+'\nwindow.__partyQA={get game(){return X},get lobby(){return fe},get meta(){return Wt()},send:m=>fe.net.send(m),propose:stage=>fe.proposeTrip({stage,diff:An}),finish:Ac,save:Ys,monsters:Xe,setInc:v=>ff=v};'});
  });return context;};
  for(let i=0;i<2;i++){
   await fs.mkdir(path.join(evidence,'player-'+i),{recursive:true});
   let ready;const isReady=new Promise(r=>ready=r);
   const task=require('./test-game-boot.cjs')({browser,origin:boot.gameOrigin,player:boot.players[i],evidence:path.join(evidence,'player-'+i),existingCharacter:true,journey:async s=>{sessions[i]=s;ready();await hold;}});
   waiters.push(task);await Promise.race([isReady,task.then(()=>{throw Error('player did not reach town');})]);
  }
  const [a,b]=sessions.map(s=>s.page);
  for(const page of [a,b])await page.waitForFunction(()=>window.__partyQA.lobby?.status==='online');
  const other=await b.evaluate(()=>window.__partyQA.lobby.myId);
  await a.evaluate(id=>window.__partyQA.send({t:'partyInvite',id}),other);
  await b.getByRole('button',{name:'接受',exact:true}).click();
  await a.waitForFunction(()=>window.__partyQA.lobby.partyMembers().length===2);
  await a.evaluate(()=>window.__partyQA.propose('prontera'));
  await b.getByRole('button',{name:/準備|接受|出發/}).last().click();
  for(const page of [a,b])await page.locator('#hud').waitFor({state:'visible',timeout:45000});
  for(const page of [a,b])await page.waitForFunction(()=>window.__partyQA.game?.coop);
  checks.push('two private accounts enter one party through real lobby and run sockets');
  const host=(await a.evaluate(()=>!window.__partyQA.game.coop.replica))?a:b;
  for(const page of [a,b])await page.evaluate(()=>{const g=window.__partyQA.game;g.state='paused';g.hp=1e6;g.killsBy=new Map([['poring',3]]);g.kills=3;g.time=5;});
  await host.evaluate(()=>{const q=window.__partyQA,g=q.game;g.dropMystery({def:q.monsters.poring,x:g.player.x,y:g.player.y},0,1);g.dropMystery({def:q.monsters.poring,x:g.player.x,y:g.player.y},1,1);});
  for(const page of [a,b])await page.evaluate(()=>window.__partyQA.finish(true));
  for(const page of [a,b])await page.locator('[data-c="greed"]').first().waitFor({timeout:20000});
  await a.setViewportSize({width:390,height:844});await a.screenshot({path:path.join(evidence,'shared-choices-mobile.png')});
  const need=a.locator('[data-c="need"]:enabled');if(await need.count())await need.first().click();
  while(await a.locator('[data-c="greed"]').count())await a.locator('[data-c="greed"]').first().click();
  while(await b.locator('[data-c="pass"]').count())await b.locator('[data-c="pass"]').first().click();
  for(const page of [a,b])await page.locator('.gl-mine').waitFor({timeout:20000});
  await a.waitForFunction(()=>document.querySelector('.gl-mine')?.querySelector('img'));
  await a.screenshot({path:path.join(evidence,'shared-award-mobile.png')});
  checks.push('original mobile settlement shows shared gear/card, Need/Greed/Pass and winning rewards');
  for(const page of [a,b]){await page.locator('#btn-restart').click();await page.locator('body.in-lobby').waitFor();await page.evaluate(()=>window.__partyQA.save());}
  const saves=[];for(const s of sessions){const response=await s.context.request.get(boot.gameOrigin+'/api/save',{headers:{'x-session':s.token}});assert.equal(response.status(),200);saves.push(await response.json());assert.deepEqual(s.errors,[]);}
  checks.push('both clients return to town, save and reread without pending errors');
  for(const page of [a,b]){await page.waitForFunction(()=>window.__partyQA.lobby?.status==='online'&&window.__partyQA.lobby.partyMembers().length===2&&window.__partyQA.lobby.partyMembers().every(m=>!m.inRun));await page.evaluate(()=>window.__partyQA.setInc(true));}
  const inc=[];for(const page of [a,b])page.on('response',async r=>{if(r.url().endsWith('/api/run')&&r.status()===200)inc.push(await r.json());});
  for(const page of [a,b])assert.equal(await page.evaluate(()=>window.__partyQA.lobby.partyHooks.blocked({stage:'louyang',diff:{}})),null,'festival fixture must meet the actual entrance requirements');
  await a.evaluate(()=>window.__partyQA.propose('louyang'));
  await b.getByRole('button',{name:/準備|接受|出發/}).last().click();
  for(const page of [a,b])await page.locator('#hud').waitFor({state:'visible',timeout:45000});
  for(const page of [a,b])await page.waitForFunction(()=>window.__partyQA.game?.coop);
  assert.equal(inc.length,2);assert.equal(inc.reduce((v,r)=>v+r.used,0),1);
  for(let i=0;i<2;i++){const r=await sessions[i].context.request.post(boot.gameOrigin+'/api/rare',{headers:{Origin:boot.gameOrigin,'x-session':sessions[i].token},data:{run:await sessions[i].page.evaluate(()=>window.__partyQA.meta.run)}});assert.deepEqual(await r.json(),{rare:true});}
  const festivalHost=(await a.evaluate(()=>!window.__partyQA.game.coop.replica))?a:b;
  for(const page of [a,b])await page.evaluate(()=>{const g=window.__partyQA.game;g.state='paused';g.hp=1e6;g.killsBy=new Map([['dancing_dragon',1]]);g.kills=1;g.time=5;});
  await festivalHost.evaluate(()=>{const q=window.__partyQA,g=q.game;g.dropMystery({def:q.monsters.dancing_dragon,x:g.player.x,y:g.player.y},0,1);});
  for(const page of [a,b])await page.evaluate(()=>window.__partyQA.finish(true));
  for(const page of [a,b])await page.locator('[data-c="greed"]').first().waitFor({timeout:20000});
  await a.locator('[data-c="greed"]').first().click();await b.locator('[data-c="pass"]').first().click();
  await a.waitForFunction(()=>document.querySelector('.gl-mine')?.querySelector('img'));
  await a.screenshot({path:path.join(evidence,'festival-award-mobile.png')});
  for(let i=0;i<2;i++){
   const s=sessions[i];await s.page.locator('#btn-restart').click();await s.page.locator('body.in-lobby').waitFor();await s.page.evaluate(()=>window.__partyQA.save());
   const r=await s.context.request.get(boot.gameOrigin+'/api/save',{headers:{'x-session':s.token}});assert.equal(r.status(),200);
   const current=JSON.parse((await r.json()).doc['account.v1']),before=JSON.parse(saves[i].doc['account.v1']);
   assert.equal(current.materials['25761'],(before.materials['25761']??0)+1);assert.deepEqual(s.errors,[]);
  }
  checks.push('both select incense: one consumed, shared rare guaranteed, each receives one festival ball and one shared gear is awarded');
  await fs.writeFile(path.join(evidence,'browser.json'),JSON.stringify({ok:true,checks,errors:sessions.flatMap(s=>s.errors),scope:'real two-browser party and settlement; controlled kills/drop checkpoint'},null,2));
  console.log(JSON.stringify({ok:true,checks}));
 }catch(error){
  for(let i=0;i<sessions.length;i++){
   const p=sessions[i].page;await p.screenshot({path:path.join(evidence,'failure-'+i+'.png')}).catch(()=>{});
   await fs.writeFile(path.join(evidence,'failure-'+i+'.json'),JSON.stringify({error:error.message,errors:sessions[i].errors,requests:sessions[i].requests,text:(await p.locator('body').innerText()).slice(-5000),party:await p.evaluate(()=>window.__partyQA.lobby?.partyMembers())},null,2));
  }
  throw error;
 }finally{release();await Promise.allSettled(waiters);if(browser)await browser.close();if(child.exitCode===null){child.stdin.write('{"action":"stop"}\n');child.stdin.end();}await closed;}
})().catch(e=>{console.error(e);process.exitCode=1});
