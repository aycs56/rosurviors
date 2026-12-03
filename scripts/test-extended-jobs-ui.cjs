// Ordinary creation and combat, plus controlled skill arenas in a real browser.
const fs=require('node:fs/promises'),path=require('node:path'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{createInterface}=require('node:readline');
const root=path.resolve(__dirname,'..'),evidence=path.join(root,'docs/ai-team/evidence/extended-jobs');
(async()=>{
 const {chromium}=require(process.env.PLAYWRIGHT_MODULE);assert.ok(process.env.COFFEE_ENGINE_PATH?.includes('qa-extended-jobs-build'));await fs.mkdir(evidence,{recursive:true});
 const child=spawn(path.join(root,'var/runtime/python/python.exe'),['-X','utf8','scripts/test-extended-jobs-ui.py'],{cwd:root,env:process.env,windowsHide:true,stdio:['pipe','pipe','pipe']});
 let privateErrors='';child.stderr.on('data',v=>privateErrors+=v);const closed=new Promise(r=>child.once('exit',r)),lines=createInterface({input:child.stdout});
 const next=()=>new Promise((resolve,reject)=>{const done=s=>{if(!s.startsWith('{'))return;lines.removeListener('line',done);child.removeListener('exit',failed);resolve(JSON.parse(s));};const failed=()=>{lines.removeListener('line',done);reject(Error('QA fixture ended ('+(privateErrors.match(/\b\w*(?:Error|Timeout|Violation)\b/g)?.at(-1)??'unknown')+')'));};if(child.exitCode!==null)return failed();lines.on('line',done);child.once('exit',failed);});
 let browser;const report=[];
 try{
  const boot=await next();browser=await chromium.launch({headless:false,args:['--window-position=-2400,-2400']});const original=browser.newContext.bind(browser);
  const assetErrors=[];
  browser.newContext=async options=>{const context=await original(options);context.on('response',r=>{const pathname=new URL(r.url()).pathname;if(r.status()>=400&&/^\/(assets|build)\//.test(pathname))assetErrors.push({path:pathname,status:r.status()});});await context.route('**/build/main-BhDiOjbR.js',async route=>{const response=await route.fetch();await route.fulfill({response,body:await response.text()+'\nwindow.__extendedQA={get game(){return X},get char(){return Ht??js().at(-1)},chars:js,save:Ys,pending:sh,skills:we,pools:qc,otherPools:ig,clearPicker:af,start:()=>{Ws();return Zi(js().at(-1),undefined,An,"prontera",null,1)},finish:Ac};'});});return context;};
  for(const [index,job] of ['gunslinger','taekwon','ninja'].entries()){
   const folder=path.join(evidence,job);await fs.mkdir(folder,{recursive:true});
   await require('./test-game-boot.cjs')({browser,origin:boot.gameOrigin,player:boot.players[0],evidence:folder,createCharacter:async page=>{
    const labels={gunslinger:/槍手/,taekwon:/跆拳/,ninja:/忍者/};const button=page.locator('.job-btn').filter({hasText:labels[job]});assert.equal(await button.count(),1);assert.ok(!(await button.getAttribute('class')).includes('locked'));await button.click();await page.locator('#cc-name').fill('QA'+job);await page.setViewportSize({width:390,height:844});await page.waitForTimeout(1000);await page.screenshot({path:path.join(folder,'create-mobile.png')});
   },journey:async({page,context,token,errors,requests,failed})=>{
    assert.equal(await page.evaluate(()=>window.__extendedQA.char.job),job);
    assert.equal(await page.evaluate(()=>window.__extendedQA.chars().find(c=>c.name===window.__extendedQA.char.name).job),job);
    await page.evaluate(()=>window.__extendedQA.save());
    const stored=async()=>{const r=await context.request.get(boot.gameOrigin+'/api/save',{headers:{'x-session':token}});assert.equal(r.status(),200);return (await r.json()).doc;};
    const initial=await stored();assert.equal(JSON.parse(initial['characters.v1']).at(-1).job,job);assert.deepEqual(JSON.parse(initial['account.v1']).unlocks,[]);
    await page.evaluate(()=>window.__extendedQA.start());await page.locator('#hud').waitFor({state:'visible'});
    await page.waitForFunction(()=>window.__extendedQA.game?.time>=8,{},{timeout:30000});
    await page.screenshot({path:path.join(folder,'combat-mobile.png')});
    const basic=await page.evaluate(()=>{const g=window.__extendedQA.game;return {basic:g.basicAttack,missing:!!g.loadout.missingWeapon,casts:g.weapons.map(w=>({id:w.id,casts:w.casts}))};});assert.equal(basic.basic,{gunslinger:'atk_gun',taekwon:'atk_fist',ninja:'atk_dagger'}[job]);assert.equal(basic.missing,false);
    const skills=await page.evaluate(()=>{const q=window.__extendedQA,g=q.game;g.state='paused';g.hp=1000000;return q.pools[g.classDef.id]??q.otherPools[g.classDef.id];});const tested=[];
    for(const id of skills){
     const result=await page.evaluate(id=>{const g=window.__extendedQA.game;g.state='playing';g.clearCombatFx();g.scheduled=[];g.weapons=[];g.slots=[];g.addWeapon(id);const w=g.weapons[0];w.timer=0;g.hp=1000000;
      const e=g.spawnEnemy('poring',1,false,{x:g.player.x+45,y:g.player.y});e.hp=e.maxHp=1000000;const x=e.x,y=e.y;g.rebuildGrid();let speed=0;
      let ownDamage=0;const damage=g.damageEnemy.bind(g);g.damageEnemy=(enemy,n,opt)=>{const before=enemy.hp;damage(enemy,n,opt);if(opt.src===id)ownDamage+=Math.max(0,before-enemy.hp);};
      if(id==='counter_kick')g.hurtPlayer(1,e,true);
      for(let frame=0;frame<600;frame++){g.stats.maxHp=1000000;g.hp=1000000;for(const drop of g.pickups)drop.dead=true;g.sweepPickups();e.x=x;e.y=y;g.tick(1/60);speed=Math.max(speed,g.buffValue('speed'));}
      const state=g.state;g.damageEnemy=damage;g.state='paused';return {id,damage:ownDamage,casts:w.casts,speed,stageSeconds:g.time,state,dead:g.player.dead,trap:g.trapAt,timer:w.timer,casting:!!w.casting};
     },id);
     assert.ok(id==='sprint'?result.speed>0:result.damage>0,id+' browser skill must take effect: '+JSON.stringify(result));tested.push(result);
    }
    await page.screenshot({path:path.join(folder,'skills-mobile.png')});
    const seconds=await page.evaluate(()=>Math.ceil(window.__extendedQA.game.time)+10);const aged=next();child.stdin.write(JSON.stringify({action:'age',seconds})+'\n');await aged;
    await page.evaluate(()=>{window.__extendedQA.clearPicker();window.__extendedQA.finish(false);});await page.locator('#btn-restart').waitFor({state:'visible'});await page.screenshot({path:path.join(folder,'settlement-mobile.png')});
    await page.locator('#btn-restart').click();await page.locator('body.in-lobby').waitFor();await page.evaluate(()=>window.__extendedQA.save());assert.equal(await page.evaluate(()=>window.__extendedQA.pending()),false);
    const saved=await stored();assert.ok(JSON.parse(saved['characters.v1']).find(c=>c.job===job)?.record.runs>=1);
    await page.reload();await page.locator('#sp-play').waitFor({state:'visible'});await page.waitForFunction(()=>!document.getElementById('sp-play').disabled,{},{timeout:120000});await page.locator('#sp-play').click();await page.locator('#charselect').waitFor({state:'visible'});assert.ok(await page.locator('#charselect').innerText().then(t=>t.includes('QA'+job)));assert.deepEqual(errors,[]);
    // Scene changes cancel unused map textures; genuine network and HTTP
    // failures remain fatal, including every build/asset response >= 400.
    const sceneAborts=failed.filter(r=>r.error==='net::ERR_ABORTED'&&r.path.startsWith('/assets/maps/'));
    assert.deepEqual(failed.filter(r=>!sceneAborts.includes(r)),[]);assert.deepEqual(requests.filter(r=>r.status>=400),[]);assert.deepEqual(assetErrors,[]);
    report.push({job,basic,skills:tested,checks:['unlocked creation card','ordinary starter equipment saved','real rendered combat','all active skills in controlled browser arena','settlement saved','reload character retained'],errors,sceneAborts,assetErrors,failedApi:requests.filter(r=>r.status>=400)});console.log(JSON.stringify({job,ok:true,skills:tested.length}));
   }});
  }
  await fs.writeFile(path.join(evidence,'browser.json'),JSON.stringify({ok:true,report,scope:'QA accounts only; eight seconds ordinary combat per job; up to 600 fixed updates per skill, some pause at levelup after a verified hit; not full-length playthroughs'},null,2));
 }finally{if(browser)await browser.close();if(child.exitCode===null){child.stdin.write('{"action":"stop"}\n');child.stdin.end();}await closed;}
})().catch(e=>{console.error(e.message);process.exitCode=1});
