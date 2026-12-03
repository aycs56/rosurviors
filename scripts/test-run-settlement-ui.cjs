// Run real player UI/HTTP against an isolated DB. Only QA browser routes expose
// checkpoint controls; the deployed game never contains these controls.
const fs=require('node:fs/promises'),path=require('node:path'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{createInterface}=require('node:readline');
const root=path.resolve(__dirname,'..'),evidence=path.join(root,'docs/ai-team/evidence/run-settlement');
(async()=>{
 const {chromium}=require(process.env.PLAYWRIGHT_MODULE);
 assert.ok(process.env.COFFEE_ENGINE_PATH?.includes('qa-loot-build'));
 await fs.mkdir(evidence,{recursive:true});
 const child=spawn(path.join(root,'var/runtime/python/python.exe'),['-X','utf8','scripts/test-run-settlement-ui.py'],{cwd:root,env:process.env,windowsHide:true,stdio:['pipe','pipe','pipe']});
 let privateErrors='';child.stderr.on('data',v=>privateErrors+=v);
 const closed=new Promise(r=>child.once('exit',r));
 const boot=await new Promise((resolve,reject)=>{createInterface({input:child.stdout}).once('line',s=>resolve(JSON.parse(s)));child.once('exit',()=>reject(Error('QA fixture did not start')));});
 let browser;const checks=[];const check=(name,ok)=>{assert.ok(ok,name);checks.push(name);};
 try{
  browser=await chromium.launch({headless:true});
  // Reuse the actual entrance/login/town journey with a QA-only source export.
  const originalNewContext=browser.newContext.bind(browser);
  browser.newContext=async options=>{const context=await originalNewContext(options);
   await context.route('**/build/main-BhDiOjbR.js',async route=>{
    const response=await route.fetch();const source=await response.text();
    await route.fulfill({response,body:source+'\nwindow.__settlementQA={get game(){return X},get character(){return Ht},get meta(){return Wt()},start:stage=>{Ws();return Zi(it("settlement-qa"),undefined,An,stage)},finish:Ac,rewards:()=>q3(Ht,"sunken_story"),save:Ys,pending:sh,monsters:Xe};'});
   });return context;};
  await require('./test-game-boot.cjs')({browser,origin:boot.gameOrigin,player:boot.players[0],evidence,existingCharacter:true,journey:async({page,context,token,errors,requests})=>{
   const stored=async()=>{const r=await context.request.get(boot.gameOrigin+'/api/save',{headers:{'x-session':token}});assert.equal(r.status(),200);return r.json();};
   await page.evaluate(()=>window.__settlementQA.start('prontera'));
   await page.locator('#hud').waitFor({state:'visible'});
   await page.evaluate(()=>{const q=window.__settlementQA,g=q.game;g.hp=1000000;g.killsBy.set('poring',1);g.killsBy.set('dragon_fly',1);g.killsBy.set('chonchon',1);g.kills=3;
    const onLoot=g.events.onLoot;g.events.onLoot=(...args)=>{window.__qaPicked=true;onLoot(...args);};
    g.dropMystery({def:q.monsters.poring,x:g.player.x,y:g.player.y},0,1);});
   await page.waitForFunction(()=>window.__qaPicked===true);
   await page.screenshot({path:path.join(evidence,'picked-drop.png')});
   check('real pickup records one pending drop',await page.evaluate(()=>window.__settlementQA.game.dropsOut().poring[0]===1));
   const loot=page.waitForResponse(r=>r.url().endsWith('/api/op')&&r.request().postDataJSON()?.op==='loot');
   await page.evaluate(()=>window.__settlementQA.finish(false));const response=await loot;
   check('summon-containing loot HTTP 200',response.status()===200);
   await page.locator('#go-server-loot img').waitFor();
   check('settlement displays granted item',await page.locator('#go-server-loot img').count()===1);
   await page.setViewportSize({width:390,height:844});await page.screenshot({path:path.join(evidence,'loot-mobile.png')});
   await page.locator('#btn-restart').click();await page.locator('body.in-lobby').waitFor();
   check('loot persisted after return',JSON.parse((await stored()).doc['account.v1']).inventory.length===1);
   await page.evaluate(()=>window.__settlementQA.start('sunken_story'));await page.locator('#hud').waitFor();
   // A final-story checkpoint uses the actual reward/Ac/qw/save chain. It does
   // not pretend to be a full-duration combat or all dialogue acceptance.
   await page.evaluate(()=>{const q=window.__settlementQA,g=q.game;g.story.blackout(0,0);g.story.end();g.storyLoot=[q.rewards()[0]];g.mvpsKilled=['drake'];g.killsBy=new Map([['drake',1]]);g.kills=1;q.finish(true);});
   await page.locator('#btn-restart').waitFor({state:'visible'});await page.screenshot({path:path.join(evidence,'story-mobile.png')});
   await page.locator('#btn-restart').click();await page.locator('body.in-lobby').waitFor();
   const nextRun=page.waitForResponse(r=>r.url().endsWith('/api/run')&&r.request().postDataJSON()?.stage==='sunken');
   await page.evaluate(()=>window.__settlementQA.start('sunken'));
   check('third-story settlement allows next stage',(await nextRun).status()===200);
   const save=await stored(),account=JSON.parse(save.doc['account.v1']);
   check('both drop and story reward persisted',account.inventory.length===2);
   check('story reward identified by server',account.inventory.every(i=>!i.unid));
   check('pending save guard cleared',await page.evaluate(()=>!window.__settlementQA.pending()));
   await page.evaluate(()=>window.__settlementQA.finish(false));await page.locator('#btn-restart').click();
   await page.reload();await page.waitForFunction(()=>window.__settlementQA);
   check('reloaded save retains both items',JSON.parse((await stored()).doc['account.v1']).inventory.length===2);
   check('no page errors',errors.length===0);
   await fs.writeFile(path.join(evidence,'checks.json'),JSON.stringify({checks,errors,requests,scope:'QA browser with controlled end-of-stage checkpoints; not full-duration playthrough'},null,2));
  }});
  console.log(JSON.stringify({ok:true,checks}));
 }finally{if(browser)await browser.close();child.stdin.write('{"action":"stop"}\n');child.stdin.end();await closed;}
})().catch(e=>{console.error(e);process.exitCode=1});
