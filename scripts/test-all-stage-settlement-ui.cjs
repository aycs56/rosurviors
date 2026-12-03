// Real UI/HTTP journey with QA-only final-stage checkpoints.
const fs=require('node:fs/promises'),path=require('node:path'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{createInterface}=require('node:readline');
const root=path.resolve(__dirname,'..'),tower=process.env.QA_TOWER_UI==='1';
const evidence=path.join(root,'docs/ai-team/evidence/all-stage-settlement',tower?'tower':'stages');
(async()=>{
 const {chromium}=require(process.env.PLAYWRIGHT_MODULE);
 assert.ok(process.env.COFFEE_ENGINE_PATH?.includes('qa-stage-settlement-build'));
 await fs.mkdir(evidence,{recursive:true});
 const child=spawn(path.join(root,'var/runtime/python/python.exe'),['-X','utf8','scripts/test-run-settlement-ui.py'],{cwd:root,env:process.env,windowsHide:true,stdio:['pipe','pipe','pipe']});
 let privateErrors='';child.stderr.on('data',v=>privateErrors+=v);const serverEvents=[];
 const closed=new Promise(r=>child.once('exit',r));
 const lines=createInterface({input:child.stdout});lines.on('line',s=>{if(s.startsWith('tower_error'))serverEvents.push(s);});
 const next=()=>new Promise((resolve,reject)=>{
  const done=s=>{if(!s.startsWith('{'))return;lines.removeListener('line',done);child.removeListener('exit',failed);resolve(JSON.parse(s));};
  const failed=()=>{lines.removeListener('line',done);reject(Error('QA fixture exited before response ('+(privateErrors.match(/\b\w*(?:Error|Timeout|Violation)\b/g)?.at(-1)??'unknown')+')'));};
  if(child.exitCode!==null)return failed();lines.on('line',done);child.once('exit',failed);
 });
 const boot=await next();let browser;const checks=[];
 try{
  browser=await chromium.launch({headless:true});
  const original=browser.newContext.bind(browser);
  browser.newContext=async options=>{const context=await original(options);await context.route('**/build/main-BhDiOjbR.js',async route=>{
   const response=await route.fetch();await route.fulfill({response,body:await response.text()+'\nwindow.__stageQA={get game(){return X},get meta(){return Wt()},start:(stage,restore)=>{Ws();return Zi(it("settlement-qa"),undefined,An,stage,null,1,null,restore)},finish:Ac,rewards:stage=>q3(Ht,stage),save:Ys,pending:sh,monsters:Xe,stages:St,towerExit:UV};'});
  });return context;};
  await require('./test-game-boot.cjs')({browser,origin:boot.gameOrigin,player:boot.players[0],evidence,existingCharacter:true,journey:async({page,context,token,errors})=>{
   const stored=async()=>{const r=await context.request.get(boot.gameOrigin+'/api/save',{headers:{'x-session':token}});assert.equal(r.status(),200);return r.json();};
   await page.setViewportSize({width:390,height:844});
   if(tower){
    const messages=[],sent=[];page.on('websocket',ws=>{ws.on('framereceived',event=>{try{const m=JSON.parse(event.payload);messages.push({t:m.t,status:m.status,why:m.why});}catch{}});ws.on('framesent',event=>{try{const m=JSON.parse(event.payload);if(['in','end','suspend'].includes(m.t))sent.push(m);}catch{}});});
    await page.evaluate(()=>window.__stageQA.start('endless'));await page.locator('#hud').waitFor({state:'visible'});
    await page.waitForFunction(()=>window.__stageQA.game?.moveTicks>=30);
    await page.evaluate(()=>window.__stageQA.towerExit());await page.locator('body.in-lobby').waitFor();
    const r=await context.request.get(boot.gameOrigin+'/api/endless?char=settlement-qa',{headers:{'x-session':token}}),info=await r.json();assert.ok(info.suspended);
    await page.screenshot({path:path.join(evidence,'saved-mobile.png')});checks.push('real tower save-exit acknowledged and listed');
    // Dismiss the informational dialog via its actual visible button.
    const visible=page.locator('.modal:not(.hidden) button');
    if(await visible.count())await visible.last().click();
    await page.evaluate(run=>window.__stageQA.start('endless',run),info.suspended.run);await page.locator('#hud').waitFor({state:'visible'});
    for(let n=0;n<6&&await page.locator('#picker:not(.hidden)').count();n++){await page.keyboard.press('1');await page.waitForTimeout(300);}
    await page.screenshot({path:path.join(evidence,'restored-mobile.png')});checks.push('real tower resume recreates run');
    // Ending uses the real client claim/flush/final save path.
    await page.evaluate(()=>window.__stageQA.finish(false));await page.locator('#btn-restart').waitFor({state:'visible'});
    for(let n=0;n<100&&!messages.some(m=>m.t==='saved');n++)await new Promise(r=>setTimeout(r,100));
    await fs.writeFile(path.join(evidence,'protocol.json'),JSON.stringify({messages,sent,serverEvents},null,2));
    assert.ok(messages.some(m=>m.t==='saved'&&['empty','pending'].includes(m.status)),JSON.stringify({messages,serverEvents}));
    await page.locator('#btn-restart').click();await page.locator('body.in-lobby').waitFor();
    checks.push('resumed tower settles and returns to character');
   }else{
    const stages=await page.evaluate(()=>Object.keys(window.__stageQA.stages).filter(s=>s!=='endless'));
    for(const stage of stages){
     await page.evaluate(s=>window.__stageQA.start(s),stage);await page.locator('#hud').waitFor({state:'visible'});
     const details=await page.evaluate(s=>{const q=window.__stageQA,g=q.game,d=q.stages[s];if(g.story){g.story.blackout(0,0);g.story.end();}g.state='paused';g.hp=1000000;return{story:!!d.story,seconds:d.runLength+121,mob:d.waves?.flatMap(w=>w.pool).find(m=>m!=='argiope_egg'),boss:d.bosses.at(-1).id};},stage);
     const aged=next();child.stdin.write(JSON.stringify({action:'age',seconds:details.seconds})+'\n');await aged;
     const before=JSON.parse((await stored()).doc['account.v1']).inventory.length;
     let response;
     if(!details.story)response=page.waitForResponse(r=>r.url().endsWith('/api/op')&&r.request().postDataJSON()?.op==='loot');
     await page.evaluate(({stage,details})=>{const q=window.__stageQA,g=q.game;g.time=details.seconds;g.killsBy=new Map([[details.boss,1]]);g.kills=1;g.mvpsKilled=[details.boss];
      if(details.story){g.storyLoot=q.rewards(stage);q.finish(true);}else{const boss=details.boss;g.dropMystery({def:q.monsters[boss],x:g.player.x,y:g.player.y},0,1);q.finish(true);}
     },{stage,details});
     if(response)assert.equal((await response).status(),200,stage+' loot HTTP');
     await page.locator('#btn-restart').waitFor({state:'visible'});
     if(!details.story){await page.locator('#go-server-loot img').first().waitFor();}
     if(await page.locator('#npc-dialog:not(.hidden) button').count())await page.locator('#npc-dialog:not(.hidden) button').last().click();
     await page.screenshot({path:path.join(evidence,stage+'.png')});
     await page.locator('#btn-restart').click();await page.locator('body.in-lobby').waitFor();
     await page.evaluate(()=>window.__stageQA.save());
     const after=JSON.parse((await stored()).doc['account.v1']).inventory.length;
     assert.equal(after,before+1,stage+' persisted one reward');assert.ok(await page.evaluate(()=>!window.__stageQA.pending()),stage+' no pending loot');
     checks.push(stage+': overtime checkpoint, reward shown, saved, next stage allowed');
     console.log(JSON.stringify({stage,ok:true}));
    }
   }
   await page.reload();await page.waitForFunction(()=>window.__stageQA);assert.equal(errors.length,0);checks.push('reload without page errors');
   await fs.writeFile(path.join(evidence,'checks.json'),JSON.stringify({checks,errors,scope:'Real private browser; controlled settlement checkpoints, not full-duration combat'},null,2));
  }});
  console.log(JSON.stringify({ok:true,checks}));
 }finally{if(browser)await browser.close();if(child.exitCode===null){child.stdin.write('{"action":"stop"}\n');child.stdin.end();}await closed;}
})().catch(e=>{console.error(e);process.exitCode=1});
