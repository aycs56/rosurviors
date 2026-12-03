// Actual local admin -> isolated PG -> staged game. Private fixture pipe is never logged.
const fs=require('node:fs/promises'),path=require('node:path'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{createInterface}=require('node:readline'),{pathToFileURL}=require('node:url');
const root=path.resolve(__dirname,'..'),evidence=path.join(root,'docs/ai-team/evidence/progression');
(async()=>{
 const {chromium}=require(process.env.PLAYWRIGHT_MODULE),env={...process.env,QA_PLAYER_UI:'1'};
 env.QA_DATABASE_URL=(await fs.readFile(path.join(root,'var/qa-postgres/dsn'),'utf8')).trim();
 assert.ok(env.COFFEE_ENGINE_PATH?.includes('qa-progression-build'));
 await fs.mkdir(evidence,{recursive:true});
 const child=spawn(path.join(root,'var/runtime/python/python.exe'),['-X','utf8',path.join(__dirname,'test-admin-integration.py')],{cwd:root,env,windowsHide:true,stdio:['pipe','pipe','pipe']});
 let queue=[],pending=[],privateErrors='';child.stderr.on('data',x=>privateErrors+=x);
 const closed=new Promise(r=>child.once('exit',r));createInterface({input:child.stdout}).on('line',l=>{const v=JSON.parse(l);pending.length?pending.shift()(v):queue.push(v);});
 const next=()=>queue.length?Promise.resolve(queue.shift()):Promise.race([new Promise(r=>pending.push(r)),new Promise((_,r)=>{const t=setTimeout(()=>r(Error('QA fixture timeout')),45000);t.unref();})]);
 const command=async body=>{child.stdin.write(JSON.stringify(body)+'\n');const v=await next();assert.notEqual(v.ok,false);return v;};
 let browser;const checks=[],errors=[];const check=(name,ok)=>{assert.ok(ok,name);checks.push(name);};
 try{
  const boot=await next();await command({action:'allow-experience'});browser=await chromium.launch({headless:true});
  const login=async actor=>{const context=await browser.newContext({viewport:{width:1440,height:1000},locale:'zh-TW'}),page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));await page.goto(boot.origin+'/#'+boot.key);await page.locator('#login-name').fill(actor.username);await page.locator('#login-password').fill(actor.password);await page.locator('#login-form button').click();await page.locator('#console').waitFor();await page.locator('[data-view=experience]').click();await page.locator('#experience-base').waitFor();return {page,context};};
  const owner=await login(boot),helper=await login(boot.helper),page=owner.page;
  const api=async(context,action,data={})=>context.request.post(boot.origin+'/api/experience/'+action,{headers:{Origin:boot.origin,'X-Admin-Key':boot.key},data});
  const read=async()=>{const r=await api(owner.context,'get');assert.equal(r.status(),200);return r.json();};
  const save=async p=>{await p.locator('#experience-save').click();const wait=p.waitForResponse(r=>r.url().endsWith('/api/experience/save'));await p.locator('#experience-confirm-action').click();const r=await wait;await p.locator('#experience-confirm').waitFor({state:'hidden'});return r;};
  check('default base and job 1x',(await read()).values.base===1&&(await read()).values.job===1);
  await page.locator('#experience-base').fill('100.001');await page.locator('#experience-save').click();check('invalid multiplier shown inline',await page.locator('#experience-base-error').isVisible());
  await page.locator('#experience-base').fill('2');await page.locator('#experience-job').fill('3');
  await helper.page.locator('#experience-base').fill('4');assert.equal((await save(helper.page)).status(),200);
  assert.equal((await save(page)).status(),409);check('conflict preserves both draft values',await page.locator('#experience-base').inputValue()==='2'&&await page.locator('#experience-job').inputValue()==='3');
  await page.locator('#experience-reload').click();await page.locator('#experience-confirm-action').click();await page.getByText('已載入最新設定。',{exact:true}).waitFor();
  await page.locator('#experience-base').fill('2');await page.locator('#experience-job').fill('3');await page.locator('#experience-save').click();await page.screenshot({path:path.join(evidence,'admin-confirm.png')});await page.locator('#experience-confirm-action').click();await page.locator('#experience-confirm').waitFor({state:'hidden'});
  check('separate base2/job3 persisted',(await read()).values.base===2&&(await read()).values.job===3);
  await page.locator('[data-xp-reset=base]').click();check('single restore only changes draft',(await read()).values.base===2&&await page.locator('#experience-job').inputValue()==='3');await save(page);check('single restore persisted independently',(await read()).values.base===1&&(await read()).values.job===3);
  await page.locator('#experience-base').fill('2');await save(page);await page.screenshot({path:path.join(evidence,'admin-desktop.png')});
  await page.setViewportSize({width:390,height:844});check('mobile no horizontal overflow',await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await page.screenshot({path:path.join(evidence,'admin-mobile.png'),fullPage:true});await page.setViewportSize({width:1440,height:1000});
  const guest=await browser.newContext();check('anonymous settings read denied',(await api(guest,'get')).status()===401);await guest.close();
  check('player API does not expose admin route',(await owner.context.request.post(boot.gameOrigin+'/api/experience/save',{data:{values:{base:100,job:100}}})).status()!==200);
  const preview=await browser.newPage({viewport:{width:1440,height:1000}});await preview.goto(pathToFileURL(path.join(root,'docs/ai-team/design/mail-admin.html')).href+'#experience');await preview.locator('#experience-base').waitFor();await preview.screenshot({path:path.join(evidence,'design-desktop.png')});await preview.close();
  await command({action:'prepare-experience-player'});
  const game=await require('./test-game-boot.cjs')({browser,origin:boot.gameOrigin,player:boot.players[0],evidence,existingCharacter:true,journey:async({page,context,token,errors:gameErrors})=>{
   const getSave=async()=>{const r=await context.request.get(boot.gameOrigin+'/api/save',{headers:{'x-session':token}});assert.equal(r.status(),200);return r.json();};
   const before=await getSave();
   const request=page.waitForResponse(r=>r.url().endsWith('/api/run')&&r.ok());
   await page.locator('#lobby-prompt').click();await page.locator('#stg-go').click();
   await page.locator('#npc-options .primary').waitFor();
   if(await page.locator('#npc-text [data-easy="1"]').isVisible())await page.locator('#npc-text [data-easy="1"]').click();
   for(const slider of await page.locator('#npc-text .diff-sliders input[type=range]').all()){await slider.focus();await slider.press('Home');}
   if(await page.locator('#npc-text [data-bank="1"]').isVisible())await page.locator('#npc-text [data-bank="1"]').click();
   if(await page.locator('#npc-options .primary').isVisible())await page.locator('#npc-options .primary').click();
   const run=await(await request).json();check('new run gets server XP and +15 rules',run.probabilities.targetCardCap===15&&run.probabilities.experience.values.base===2&&run.probabilities.experience.values.job===3);
   await page.locator('#hud').waitFor();
   await page.keyboard.press('Escape');await page.locator('#pause').waitFor();await page.locator('#btn-quit').click();
   await page.locator('#npc-options button').first().waitFor();
   // Known earned totals in an owned QA checkpoint exercise the real recovery
   // settlement UI without making combat survival a requirement of this test.
   await page.goto('about:blank');
   let checkpoint,entry;for(let i=0;i<40;i++){checkpoint=await getSave();entry=Object.entries(checkpoint.doc).find(([k,v])=>{try{const s=JSON.parse(v);return s?.v===1&&s.charExp}catch{return false}});if(entry)break;await new Promise(r=>setTimeout(r,250));}
   assert.ok(entry,'authenticated checkpoint stored in account doc');const raw=JSON.parse(entry[1]);raw.charExp.base=100;raw.charExp.job=200;assert.equal(raw.experience.values.base,2);
   const prepared=await context.request.put(boot.gameOrigin+'/api/save',{headers:{'x-session':token,Origin:boot.gameOrigin},data:{wid:'qa_xp_fixture_'+Date.now(),rev:checkpoint.rev,patch:{[entry[0]]:JSON.stringify(raw)}}});assert.equal(prepared.status(),200);
   await page.goto(boot.gameOrigin+'/');await page.waitForFunction(()=>{const b=document.getElementById('sp-play');return b&&!b.disabled&&!b.textContent.includes('載入')},{},{timeout:45000});await page.locator('#sp-play').click();await page.locator('#btn-play').click();
   await page.locator('#npc-options button').first().waitFor();
   await page.locator('#npc-options button').first().click();await page.locator('#npc-name').filter({hasText:'已捨棄本局'}).waitFor();
   const reward=await page.locator('#npc-text').innerText();check('visible recovered-run settlement applies base2 and job3',reward.includes('+'+Math.round(raw.charExp.base*2))&&reward.includes('+'+Math.round(raw.charExp.job*3)));
   await page.screenshot({path:path.join(evidence,'player-xp-settlement.png')});
   let after;for(let i=0;i<40;i++){after=await getSave();const c=JSON.parse(after.doc['characters.v1'])[0];if(c.exp===200&&c.jobExp===600)break;await new Promise(r=>setTimeout(r,250));}
   const stored=JSON.parse(after.doc['characters.v1'])[0];check('player base200/job600 persists in server save',after.rev>before.rev&&stored.exp===200&&stored.jobExp===600);
   check('game has no JavaScript errors',gameErrors.length===0);
   await fs.writeFile(path.join(root,'var/qa-progression-build/settlement.json'),JSON.stringify({before:before.doc,after:after.doc,raw,reward}));
   return {townLoaded:true};
  }});check('updated game login/select QA character/enter town works',game.townLoaded);
  check('no browser JavaScript errors',errors.length===0);
 }catch(error){await fs.writeFile(path.join(evidence,'failure.json'),JSON.stringify({error:error.message,checks,errors},null,2));throw error;}
 finally{if(browser)await browser.close();child.stdin.end(JSON.stringify({action:'stop'})+'\n');const code=await closed;if(code!==0)throw Error('QA cleanup failed (private stderr withheld)');await fs.writeFile(path.join(evidence,'ui-checks.json'),JSON.stringify({checks,errors,cleanup:true},null,2));}
 console.log(JSON.stringify({ok:true,checks}));
})().catch(e=>{console.error(e.message);process.exitCode=1;});
