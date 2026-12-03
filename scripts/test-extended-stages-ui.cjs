// Original browser combat, story continuations and HTTP settlement in guarded QA.
const fs=require('node:fs/promises'),path=require('node:path'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{createInterface}=require('node:readline');
const root=path.resolve(__dirname,'..'),work=path.join(root,'var/extended-stage-test'),evidence=path.join(root,'docs/ai-team/evidence/extended-stages');
(async()=>{
 const {chromium}=require(process.env.PLAYWRIGHT_MODULE);assert.ok(process.env.COFFEE_ENGINE_PATH?.includes('/var/qa-extended-stage-build/'));await fs.mkdir(evidence,{recursive:true});
 const docs=JSON.parse(await fs.readFile(path.join(work,'docs.json'),'utf8'));
 const child=spawn(path.join(root,'var/runtime/python/python.exe'),['-X','utf8','scripts/test-extended-stages-ui.py'],{cwd:root,env:process.env,windowsHide:true,stdio:['pipe','pipe','pipe']});
 let privateErrors='';child.stderr.on('data',v=>privateErrors+=v);const closed=new Promise(r=>child.once('exit',r)),lines=createInterface({input:child.stdout});
 const next=()=>new Promise((resolve,reject)=>{const done=s=>{if(!s.startsWith('{'))return;lines.removeListener('line',done);child.removeListener('exit',failed);resolve(JSON.parse(s));};const failed=()=>{lines.removeListener('line',done);reject(Error('QA fixture ended ('+(privateErrors.match(/\b\w*(?:Error|Timeout|Violation)\b/g)?.at(-1)??'unknown')+')'));};if(child.exitCode!==null)return failed();lines.on('line',done);child.once('exit',failed);});
 const command=async body=>{const promise=next();child.stdin.write(JSON.stringify(body)+'\n');return promise;};let browser;const report=[];
 try{
  const boot=await next();browser=await chromium.launch({headless:false,args:['--window-position=-2400,-2400']});const original=browser.newContext.bind(browser);
  const assetErrors=[];browser.newContext=async options=>{const context=await original(options);context.on('response',r=>{const pathname=new URL(r.url()).pathname;if(r.status()>=400&&/^\/(assets|build)\//.test(pathname))assetErrors.push({path:pathname,status:r.status()});});await context.route('**/build/main-BhDiOjbR.js',async route=>{const response=await route.fetch();await route.fulfill({response,body:await response.text()+'\nwindow.__stagesQA={get game(){return X},get char(){return Ht??js()[0]},chars:js,talents:It,save:Ys,pending:sh,clearPicker:af,stages:St,menus:We,gate:(c,i)=>Km(c,i),tower:Au,start:(stage,restore)=>{Ws();return Zi(js()[0],undefined,An,stage,null,1,null,restore)},finish:Ac,towerExit:UV};'});});return context;};
  const jobs=(process.env.QA_UI_JOBS??'gunslinger,taekwon,ninja,star_gladiator,soul_linker').split(',');
  for(const job of jobs){
   const folder=path.join(evidence,job+(process.env.QA_PROMOTION?'-'+process.env.QA_PROMOTION:process.env.QA_UI_TOWER_ONLY?'-tower':process.env.QA_UI_SKILLS_ONLY?'-skills':''));await fs.mkdir(folder,{recursive:true});let doc=structuredClone(docs[job]);const c=JSON.parse(doc['characters.v1'])[0];
   const prior=process.env.QA_UI_RESUME==='1'?JSON.parse(await fs.readFile(path.join(folder,'browser.json'),'utf8').catch(()=>'{}')).report?.filter(r=>r.saved)??[]:[];report.push(...prior);
   if(!process.env.QA_UI_TOWER_ONLY&&prior.length===(['star_gladiator','soul_linker'].includes(job)?10:12))continue;
   // Prepared progression qualifies this isolated actor for each currently open stage.
   c.mvpsDefeated=['mastering','golden_thief_bug','drake','kraken','eddga','moonlight','high_orc','kobold_leader','goblin_king'];
   if(['star_gladiator','soul_linker'].includes(job))c.stagesCleared=['sunken_story','prt_castle'];
   else if(prior.length)c.stagesCleared=prior.map(r=>r.stage);
   if(c.stagesCleared?.includes('sunken_story')){c.storyWeapon=true;c.storyWeaponIds=[{gunslinger:13150,ninja:13007}[job]??1806];}
   doc['characters.v1']=JSON.stringify([c]);await command({action:'seed',job,doc});
   await require('./test-game-boot.cjs')({browser,origin:boot.gameOrigin,player:boot.players[0],evidence:folder,existingCharacter:true,journey:async({page,context,token,errors,failed,requests})=>{
    page.on('response',async response=>{if(response.status()>=400&&new URL(response.url()).pathname.startsWith('/api/')){const body=await response.json().catch(()=>({}));console.log(JSON.stringify({apiFailure:new URL(response.url()).pathname,status:response.status(),error:body.error}));}});
    await page.setViewportSize({width:390,height:844});const stored=async()=>{const response=await context.request.get(boot.gameOrigin+'/api/save',{headers:{'x-session':token}});assert.equal(response.status(),200);return response.json();};
    const all=await page.evaluate(()=>Object.entries(window.__stagesQA.stages).filter(([id,s])=>id!=='endless'&&!s.story).map(([id])=>id));
    const stages=process.env.QA_UI_TOWER_ONLY?[]:process.env.QA_UI_SKILLS_ONLY?['prontera']:process.env.QA_UI_STAGES?process.env.QA_UI_STAGES.split(','):[...(!['star_gladiator','soul_linker'].includes(job)?['sunken_story']:[]),...all,...(!['star_gladiator','soul_linker'].includes(job)?['prt_castle']:[])];
    for(const stage of stages){
     if(prior.some(r=>r.stage===stage))continue;
     const gate=await page.evaluate(stage=>{const q=window.__stagesQA,i=q.menus.findIndex(s=>s.id===stage||s.story===stage);return i<0?null:q.gate(q.char,i);},stage);assert.ok(gate?.unlocked&&!gate.closed,stage+' menu eligibility');
     const before=(await stored()).doc;await page.evaluate(s=>window.__stagesQA.start(s),stage);await page.locator('#hud').waitFor({state:'visible'});await command({action:'age',seconds:9900});
     const initial=await page.evaluate(()=>{const g=window.__stagesQA.game;g.autoPick=true;g.autoChest=true;g.god=true;g.qaDamage=0;g.qaPhases=[];const hit=g.damageEnemy.bind(g);g.damageEnemy=(e,n,o)=>{const hp=e.hp;const v=hit(e,n,o);g.qaDamage+=Math.max(0,hp-e.hp);return v};return{story:!!g.story,missingWeapon:!!g.loadout.missingWeapon,map:g.map.name};});assert.equal(initial.missingWeapon,false);
     if(initial.story){
      await page.evaluate(async()=>{await window.__stagesQA.game.story.ready});let status;
      for(let step=0;step<2200;step++){
       status=await page.evaluate(()=>{const g=window.__stagesQA.game;if(!g)return{done:true};const s=g.story;if(!g.qaPhases.includes(s.phase))g.qaPhases.push(s.phase);for(let n=0;n<120&&g.state!=='over';n++){
        if(g.state==='playing'){let target=s.target;if(!target){target=g.enemies.filter(e=>!e.dead&&e.def.boss).sort((a,b)=>b.maxHp-a.maxHp)[0];if(target)target={x:target.x+40,y:target.y};}if(target&&Number.isFinite(target.x)&&Number.isFinite(target.y)){const point=g.walk?.nearestWalkable(target.x,target.y)??[target.x,target.y];[g.player.x,g.player.y]=point;}}
        if(s.phase==='descend'&&g.gate?.open&&!g.gate.crossed){const warp=g.map.warps[g.gate.down];g.player.x=(warp.from[0]+.5)*32;g.player.y=(warp.from[1]+.5)*32;g.keys.add('s');}else g.keys.clear();s.advance();g.tick(1/60);
       }return{done:g.state==='over',state:g.state,phase:s.phase,time:g.time,clock:s.clock,kills:g.kills,damage:g.qaDamage,phases:g.qaPhases,target:s.target,locks:s.locks?.map(l=>({on:l.on,charge:l.charge})),hp:g.bosses.filter(e=>!e.dead).map(e=>({id:e.def.id,hp:e.hp,floor:e.hpFloor}))};});
       const title=await page.evaluate(()=>document.querySelector('#picker:not(.hidden)')?.innerText);if(title){
        await page.keyboard.press(/拳聖|悟靈士/.test(title)&&process.env.QA_PROMOTION==='soul_linker'?'2':'1');
       }
       if(status.done||await page.locator('#btn-restart:visible').count())break;
       if(step%100===0){console.log(JSON.stringify({job,stage,step,...status}));await page.screenshot({path:path.join(folder,stage+'-progress.png')});}
       await page.waitForTimeout(10);
      }
      assert.ok(status.done||await page.locator('#btn-restart:visible').count(),stage+' original story must finish '+JSON.stringify(status));
      report.push({job,stage,flow:'complete original story with accelerated ticks, dialogue and navigation assist',...status});
     }else{
      // Real initial combat and rendered models, followed by an explicit QA victory checkpoint.
      await page.keyboard.down('d');await page.waitForTimeout(350);await page.keyboard.up('d');
      const combat=await page.evaluate(async()=>{const g=window.__stagesQA.game;for(let k=0;k<30;k++){for(let n=0;n<60;n++)g.tick(1/60);await Promise.resolve();}return{time:g.time,kills:g.kills,damage:g.qaDamage,casts:g.weapons.map(w=>({id:w.id,casts:w.casts}))};});assert.ok(combat.damage>0,stage+' ordinary combat');
      if(process.env.QA_UI_SKILLS_ONLY){combat.skills=[];const skills=await page.evaluate(job=>Object.values(window.__stagesQA.talents).filter(t=>t.job===job&&t.learn).map(t=>t.learn),job);
       for(const id of skills){const result=await page.evaluate(id=>{const g=window.__stagesQA.game;window.__stagesQA.clearPicker();g.state='playing';g.clearCombatFx();g.scheduled=[];g.weapons=[];g.slots=[];g.addWeapon(id);const w=g.weapons[0],e=g.spawnEnemy('pupa',1,false,{x:g.player.x+40,y:g.player.y});e.hp=e.maxHp=1e7;const at={x:e.x,y:e.y};g.rebuildGrid();const peaks={};for(let n=0;n<960;n++){e.x=at.x;e.y=at.y;g.tick(1/60);for(const key of ['damage','haste','speed','kaizel','kaahi','kaupe'])peaks[key]=Math.max(peaks[key]??0,g.buffValue(key));}g.state='paused';return{id,casts:w.casts,damage:1e7-e.hp,peaks};},id);assert.ok(result.casts>0);assert.ok(['union','kaizel','kaahi','kaupe'].includes(id)?Object.values(result.peaks).some(v=>v>0):result.damage>0,id+' rendered skill effect');combat.skills.push(result);await page.screenshot({path:path.join(folder,id+'.png')});}
      }
      await page.screenshot({path:path.join(folder,stage+'-combat.png')});
      await page.evaluate(()=>{const g=window.__stagesQA.game;window.__stagesQA.clearPicker();g.state='playing';for(const b of g.script.bosses){const e=g.spawnEnemy(b.id,1,true,{x:g.player.x+60,y:g.player.y});g.killEnemy(e);}for(const e of g.enemies.filter(e=>e.def.boss&&!e.dead))g.killEnemy(e);g.nextBoss=g.script.bosses.length;g.rareAsk=async()=>false;g.time=g.script.runLength+121;g.closeAt=-1;g.tick(1/60);});
      await page.waitForTimeout(100);await page.evaluate(()=>{const g=window.__stagesQA.game;if(g.closeAt>0){g.time=g.closeAt+1;g.tick(1/60)}});
      report.push({job,stage,flow:'real initial combat plus controlled original victory/loot checkpoint',combat});
     }
     await page.locator('#btn-restart').waitFor({state:'visible',timeout:45000});await page.waitForFunction(()=>!document.getElementById('btn-restart').disabled,{},{timeout:45000});await page.waitForTimeout(1000);
     const notice=page.locator('#npc-dialog:not(.hidden) button');if(await notice.count())await notice.last().click();
     await page.screenshot({path:path.join(folder,stage+'-settlement.png'),animations:'disabled'});
     await page.locator('#btn-restart').click();await page.locator('body.in-lobby').waitFor();await page.evaluate(()=>window.__stagesQA.save());await page.waitForFunction(()=>!window.__stagesQA.pending(),{},{timeout:45000});
     const saved=(await stored()).doc,character=JSON.parse(saved['characters.v1'])[0];assert.ok(character.stagesCleared.includes(stage));
     const inv=JSON.parse(saved['account.v1']).inventory,oldInv=JSON.parse(before['account.v1']).inventory;assert.ok(inv.length>=oldInv.length);Object.assign(report.at(-1),{saved:true,inventoryBefore:oldInv.length,inventoryAfter:inv.length,jobAfter:character.job});
     if(stage==='prt_castle'&&job==='taekwon'){assert.equal(character.job,process.env.QA_PROMOTION??'star_gladiator');assert.equal(character.jobLevel,1);assert.equal(character.localSecondJob.baseJobLevel,50);}
     console.log(JSON.stringify({job,stage,ok:true,jobAfter:character.job}));await fs.writeFile(path.join(folder,'browser.json'),JSON.stringify({report:report.filter(r=>r.job===job)},null,2));
    }
    const towerEligible=await page.evaluate(()=>window.__stagesQA.tower(window.__stagesQA.char));assert.equal(towerEligible,!['gunslinger','ninja'].includes(job)&&(job!=='taekwon'||stages.includes('prt_castle')));
    if(process.env.QA_UI_TOWER_ONLY){
     const messages=[],serverErrors=[];page.on('websocket',ws=>ws.on('framereceived',event=>{try{const v=JSON.parse(event.payload);if(v.t==='error')serverErrors.push(v);messages.push({t:v.t,status:v.status,why:v.why});}catch{}}));
     await page.evaluate(()=>window.__stagesQA.start('endless'));await page.locator('#hud').waitFor({state:'visible'});await page.waitForFunction(()=>window.__stagesQA.game?.moveTicks>=30);
     await page.keyboard.down('d');await page.waitForTimeout(600);await page.keyboard.up('d');await page.evaluate(()=>window.__stagesQA.towerExit());await page.locator('body.in-lobby').waitFor();
     const r=await context.request.get(boot.gameOrigin+'/api/endless?char='+c.id,{headers:{'x-session':token}});assert.equal(r.status(),200);const info=await r.json();assert.ok(info.suspended);await page.screenshot({path:path.join(folder,'tower-saved.png')});
     const dialog=page.locator('.modal:not(.hidden) button');if(await dialog.count())await dialog.last().click();await page.evaluate(run=>window.__stagesQA.start('endless',run),info.suspended.run);await page.locator('#hud').waitFor({state:'visible'});
     for(let n=0;n<20&&await page.locator('#picker:not(.hidden)').count();n++){await page.keyboard.press('1');await page.waitForTimeout(100);}await page.waitForTimeout(1200);await page.screenshot({path:path.join(folder,'tower-restored.png')});
     await page.evaluate(()=>window.__stagesQA.finish(false));await page.locator('#btn-restart').waitFor({state:'visible'});await page.waitForFunction(()=>!document.getElementById('btn-restart').disabled);
     for(let i=0;i<100&&!messages.some(m=>m.t==='saved');i++)await page.waitForTimeout(100);assert.ok(messages.some(m=>m.t==='saved'&&['empty','pending'].includes(m.status)));assert.deepEqual(serverErrors,[]);
     await page.locator('#btn-restart').click();await page.locator('body.in-lobby').waitFor();await page.evaluate(()=>window.__stagesQA.save());await page.waitForFunction(()=>!window.__stagesQA.pending());report.push({job,stage:'endless',suspended:true,restored:true,settled:true,messages});await fs.writeFile(path.join(folder,'browser.json'),JSON.stringify({report:report.filter(v=>v.job===job)},null,2));
    }
    const beforeReload=failed.length;await page.reload();await page.waitForFunction(()=>window.__stagesQA);const afterReload=failed.length;assert.deepEqual(errors,[]);assert.deepEqual(requests.filter(r=>r.status>=400),[]);assert.deepEqual(assetErrors,[]);const reloadAborts=failed.slice(beforeReload,afterReload).filter(r=>r.error==='net::ERR_ABORTED');const bad=failed.filter((r,i)=>!(i>=beforeReload&&i<afterReload&&r.error==='net::ERR_ABORTED')&&(r.error!=='net::ERR_ABORTED'||!r.path.startsWith('/assets/')));assert.deepEqual(bad,[]);
    await fs.writeFile(path.join(folder,'requests.json'),JSON.stringify({errors,failed,reloadAborts,requests,towerEligible,assetErrors},null,2));
   }});
  }
  await fs.writeFile(path.join(evidence,'browser'+(process.env.QA_PROMOTION?'-'+process.env.QA_PROMOTION:process.env.QA_UI_TOWER_ONLY?'-tower':process.env.QA_UI_SKILLS_ONLY?'-skills':'')+'.json'),JSON.stringify({ok:true,report,assetErrors,scope:'Prepared QA progression/gear and god protection; original complete stories with automatic dialogue/positioning; normal stages combine real initial browser combat with explicit victory checkpoints; full tick combat verified separately in native suite. Tower uses original realtime ticks and WebSocket save/resume/exit. Not physical iPhone Safari.'},null,2));
 }finally{if(browser)await browser.close();if(child.exitCode===null){child.stdin.write('{"action":"stop"}\n');child.stdin.end()}await closed;}
})().catch(e=>{console.error(e.message);process.exitCode=1});
