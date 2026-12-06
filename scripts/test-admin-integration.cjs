// Real Chromium -> AdminServer -> access-manage -> isolated PG + staged native engine.
// The child JSON pipe contains generated credentials; never print its contents.
const fs=require('node:fs/promises');
const path=require('node:path');
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const {createInterface}=require('node:readline');
const root=path.resolve(__dirname,'..');

module.exports=async function integration(chromium){
 const env={...process.env};
 if(!env.QA_DATABASE_URL)env.QA_DATABASE_URL=(await fs.readFile(env.QA_DSN_FILE||path.join(root,'var/qa-postgres/dsn'),'utf8')).trim();
 if(!env.COFFEE_ENGINE_PATH)throw Error('Explicit staged COFFEE_ENGINE_PATH required');
 const python=env.QA_PYTHON||path.join(root,'var/qa-venv/Scripts/python.exe');
 const child=spawn(python,['-X','utf8',path.join(__dirname,'test-admin-integration.py')],{cwd:root,env,windowsHide:true,stdio:['pipe','pipe','pipe']});
 let pending=[],queued=[],childError='';
 const closed=new Promise(resolve=>child.once('exit',code=>resolve(code)));
 child.stderr.on('data',chunk=>{childError+=chunk;});
 const lines=createInterface({input:child.stdout});
 lines.on('line',line=>{const value=JSON.parse(line);if(pending.length)pending.shift()(value);else queued.push(value);});
 const next=()=>queued.length?Promise.resolve(queued.shift()):Promise.race([new Promise(resolve=>pending.push(resolve)),new Promise((_,reject)=>{const timer=setTimeout(()=>reject(Error('Isolated QA helper did not respond')),45000);timer.unref();})]);
 const command=async body=>{child.stdin.write(JSON.stringify(body)+'\n');const reply=await next();if(reply.ok===false)throw Error(reply.error);return reply;};
 let browser,boot;const checks=[],errors=[];let baseline,restored=false;
 const evidence=path.join(root,env.QA_KAFRA_MAIL==='1'?'docs/ai-team/evidence/mail-kafra':'docs/ai-team/evidence/admin-v14-integration');
 const kafra=env.QA_KAFRA_MAIL==='1'?12345:0;
 await fs.mkdir(evidence,{recursive:true});
 const check=(name,value)=>{assert.ok(value,name);checks.push(name);};
 try{
  boot=await next();check('isolated loopback admin port',boot.origin.startsWith('http://127.0.0.1:')&&!/:8790$/.test(boot.origin));
  browser=await chromium.launch({headless:true});
  const login=async actor=>{
   const context=await browser.newContext({viewport:{width:1440,height:1000}}),page=await context.newPage();
   page.on('pageerror',error=>errors.push(error.message));
   await page.goto(boot.origin+'/#'+boot.key);
   await page.locator('#login-name').fill(actor.username);await page.locator('#login-password').fill(actor.password);await page.locator('#login-form button').click();await page.locator('#console').waitFor({state:'visible'});
   return {context,page};
  };
  const owner=await login(boot),helper=await login(boot.helper),page=owner.page;
  const readRates=async context=>{const response=await context.request.post(boot.origin+'/api/rates/get',{headers:{Origin:boot.origin,'X-Admin-Key':boot.key},data:{}});assert.equal(response.status(),200);return response.json();};
  baseline=await readRates(owner.context);check('real API returns 69 fields',Object.keys(baseline.values).length===69);
  await page.locator('[data-view=rates]').click();await page.locator('[data-rate]').first().waitFor();
  check('real API renders all 49 cosmetic weights',await page.locator('[data-rate^="gacha.weight."]').count()===49);
  if(env.QA_RATE_WRITE==='1'){
   await command({action:'allow-rates'});
   await helper.page.locator('[data-view=rates]').click();await helper.page.locator('[data-rate]').first().waitFor();
   await page.locator('#setting-drop-bossCard').fill('12.345');
   await helper.page.locator('#setting-drop-bossCard').fill('23.456');await helper.page.locator('#rates-save').click();await helper.page.locator('#rates-confirm-action').click();await helper.page.locator('#rates-confirm').waitFor({state:'hidden'});
   const conflict=page.waitForResponse(r=>r.url().endsWith('/api/rates/save'));
   await page.locator('#rates-save').click();await page.locator('#rates-confirm-action').click();check('actual competing admin save returns 409',(await conflict).status()===409);
   await page.locator('#rates-confirm').waitFor({state:'hidden'});check('actual 409 preserves typed draft',await page.locator('#setting-drop-bossCard').inputValue()==='12.345');
   await page.locator('#rates-reload').click();await page.locator('#rates-confirm-action').click();await page.getByText('已載入最新設定。',{exact:true}).waitFor();check('reload reads competing admin saved value',await page.locator('#setting-drop-bossCard').inputValue()==='23.456');
   await page.locator('#setting-drop-bossCard').fill('100');await page.locator('#rates-save').click();
   const savedResponse=page.waitForResponse(r=>r.url().endsWith('/api/rates/save'));
   await page.locator('#rates-confirm-action').click();const response=await savedResponse;check('actual save sends full 69-field document',Object.keys(response.request().postDataJSON().values).length===69);assert.equal(response.status(),200);
   await page.locator('#rates-confirm').waitFor({state:'hidden'});check('100 percent persists in PG',(await readRates(owner.context)).values['drop.bossCard']===100);
   await page.locator('[data-rate-reset="drop.bossCard"]').click();check('reset changes draft without saving PG',(await readRates(owner.context)).values['drop.bossCard']===100);
   await page.locator('#rates-save').click();await page.locator('#rates-confirm-action').click();await page.locator('#rates-confirm').waitFor({state:'hidden'});check('reset saved as game default',(await readRates(owner.context)).values['drop.bossCard']===baseline.defaults['drop.bossCard']);
   await page.screenshot({path:path.join(evidence,'rates-real-save.png')});
  }
  await page.locator('[data-view=mail]').click();await page.locator('#compose').click();await page.locator('#mail-title').fill('隔離整合驗收 '+boot.players[0].name);await page.locator('#mail-body').fill('QA 專用：品質、精煉、詞條與外觀快照。');await page.locator('#wizard-next').click();
  await page.locator('#item-search').fill('1104');await page.locator('[data-item="gear:1104"]').check();await page.locator('#item-search').fill('2270');await page.locator('[data-item="cosmetic:2270"]').check();
  await page.locator('[data-count="gear:1104"]').fill('2');await page.locator('[data-quality="gear:1104"]').selectOption('4');await page.locator('[data-refine="gear:1104"]').selectOption('10');await page.locator('[data-affix-editor="gear:1104"] summary').click();
  for(const [slot,id] of [[0,'str'],[1,'agi'],[2,'crit'],[3,'hp'],[4,'basic']]){const label=await page.evaluate(({slot,id})=>selectedItem('gear:1104').affixChoices[4][slot].options.find(o=>o.id===id).label,{slot,id});await page.locator(`[data-affix="gear:1104"][data-slot="${slot}"]`).fill(label);await page.getByRole('option',{name:label,exact:true}).click();}
  if(kafra){await page.locator('#item-filter').selectOption({label:'點數'});await page.locator('#item-search').fill('卡普拉');await page.locator('[data-item="currency:kafra"]').check();await page.locator('[data-count="currency:kafra"]').fill('0');await page.locator('#wizard-next').click();check('zero Kafra amount stays on attachments with validation',await page.locator('#step-2').isVisible()&&(await page.locator('#wizard-error').textContent()).includes('卡普拉'));await page.locator('[data-count="currency:kafra"]').fill(String(kafra));await page.locator('[data-count="currency:kafra"]').scrollIntoViewIfNeeded();await page.screenshot({path:path.join(evidence,'kafra-selected.png')});}
  await page.locator('#wizard-next').click();await page.locator('#player-search').fill(boot.players[0].name);await page.locator(`[data-player="${boot.players[0].id}"]`).check();
  const previewResponse=page.waitForResponse(r=>r.url().endsWith('/api/mail/preview'));
  await page.locator('#wizard-next').click();const preview=await (await previewResponse).json();check('real preview contains frozen per-piece rewards',preview.selected[0].gear.length===2&&preview.selected[0].affixLabels.length===2);
  await page.locator('#step-4').waitFor({state:'visible'});check('review shows actual legendary refine and affix labels',(await page.locator('#review-attachments').textContent()).includes('傳說 · 精煉 +10')&&(await page.locator('#review-attachments').textContent()).includes(preview.selected[0].affixLabels[0][0]));
  if(kafra){check('Kafra reward is frozen in real preview',preview.attach.kafra===kafra);check('review shows Kafra amount',(await page.locator('#review-attachments').textContent()).includes('12,345'));}
  await page.screenshot({path:path.join(evidence,'mail-real-preview.png')});
  await page.locator('#send-consent').check();const sendResponse=page.waitForResponse(r=>r.url().endsWith('/api/mail/send'));await page.locator('#wizard-next').click();const receipt=await (await sendResponse).json();check('one selected QA player receives mail',receipt.delivered===1);
  await page.locator('#screen-history').waitFor({state:'visible'});await page.locator('#history-search').fill(boot.players[0].name);await page.locator('[data-detail]').first().click();await page.locator('#history-detail').waitFor({state:'visible'});check('persisted history retains real affix labels',(await page.locator('#detail-content').textContent()).includes(preview.selected[0].affixLabels[0][0]));await page.screenshot({path:path.join(evidence,'mail-real-history.png')});
  const inbox=await command({action:'inbox'}),other=await command({action:'inbox',player:1});check('unselected QA account receives no mail',other.mail.length===0);check('selected account has one pending reward',inbox.pending===1&&inbox.mail.length===1);
  let claim;
  if(env.QA_PLAYER_UI==='1'){
   const playerResult=await require('./test-game-boot.cjs')({browser,origin:boot.gameOrigin,player:boot.players[0],title:preview.title,evidence,expectedKafra:kafra});
   checks.push(...playerResult.checks);claim=playerResult.claimed;
  }else claim=await command({action:'claim',id:inbox.mail[0].id});
  const account=JSON.parse(claim.doc['account.v1']);if(kafra)check('claim credits Kafra points',account.kafra===kafra);const frozen=preview.selected[0].gear;
  const received=account.inventory.filter(item=>item.itemId===frozen[0].itemId&&item.quality===4&&item.refine===10);
  check('claim preserves both frozen gear pieces',received.length===2&&received.every((item,index)=>JSON.stringify(item.affixes)===JSON.stringify(frozen[index].affixes)));
  const cosmetics=JSON.parse(claim.doc['cosmetics.v1']);check('claim unlocks cosmetic in cosmetic collection',cosmetics.owned.some(id=>String(id)==='2270'));
  const again=await command({action:'claim',id:inbox.mail[0].id});check('repeat claim cannot duplicate gear',JSON.parse(again.doc['account.v1']).inventory.length===account.inventory.length);
  if(kafra)check('repeat claim does not duplicate Kafra points',JSON.parse(again.doc['account.v1']).kafra===account.kafra);
  const stored=await command({action:'stored'});check('separate PG read preserves claimed rewards',JSON.stringify(stored.doc)===JSON.stringify(again.doc));
  check('no browser runtime errors',errors.length===0);
 }finally{
  if(browser)await browser.close();
  child.stdin.end(JSON.stringify({action:'stop'})+'\n');
  const code=await Promise.race([closed,new Promise((_,reject)=>{const timer=setTimeout(()=>reject(Error('QA cleanup timed out')),45000);timer.unref();})]);
  if(code!==0)throw Error('Isolated helper cleanup failed; inspect private child stderr in debugger');
  restored=true;
  await fs.writeFile(path.join(evidence,'checks.json'),JSON.stringify({scope:'Real isolated loopback AdminServer, QA PostgreSQL coffee_access_qa:55432, staged native engine; only disposable recipients.',playerClaim:env.QA_PLAYER_UI==='1'?'Visible player UI':'Real backend dispatch',stageSha256:boot?.stageSha256,checks,errors,cleanup:{helperExited:true,temporaryAdminsRemoved:true,ownedPlayersRemoved:true,rateBaselineRestored:env.QA_RATE_WRITE==='1'&&restored}},null,2));
 }
 return {checks,errors,cleanup:restored};
};
if(require.main===module)(async()=>{
 const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
 console.log(JSON.stringify(await module.exports(chromium),null,2));
})().catch(error=>{console.error(error.message);process.exitCode=1;});
