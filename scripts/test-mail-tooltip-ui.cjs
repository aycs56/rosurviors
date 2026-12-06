const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path');
const {spawn}=require('node:child_process'),{createInterface}=require('node:readline');
const root=path.resolve(__dirname,'..'),evidence=path.join(root,'docs/ai-team/evidence/mail-tooltip');
(async()=>{
 const {chromium}=require(process.env.PLAYWRIGHT_MODULE);
 assert.ok(process.env.COFFEE_ENGINE_PATH?.includes('qa-mail-tooltip-build'));
 const child=spawn(path.join(root,'var/runtime/python/python.exe'),['-X','utf8','scripts/test-mail-tooltip-http.py'],{cwd:root,env:process.env,windowsHide:true,stdio:['pipe','pipe','pipe']});
 let privateErrors='';child.stderr.on('data',v=>privateErrors+=v);
 const closed=new Promise(resolve=>child.once('exit',resolve));
 const boot=await new Promise((resolve,reject)=>{const lines=createInterface({input:child.stdout});lines.once('line',line=>resolve(JSON.parse(line)));child.once('exit',()=>reject(Error('QA host ended before ready')));});
 let browser,page;const checks=[],errors=[];const check=(name,value)=>{assert.ok(value,name);checks.push(name);};
 const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
 try{
  await fs.mkdir(evidence,{recursive:true});browser=await chromium.launch({headless:true});
  const login=async(options={})=>{const context=await browser.newContext({viewport:{width:1440,height:1000},locale:'zh-TW',...options}),p=await context.newPage();p.on('pageerror',e=>errors.push(e.message));await p.goto(boot.origin+'/#'+boot.key);await p.locator('#login-name').fill(boot.username);await p.locator('#login-password').fill(boot.password);await p.locator('#login-form button').click();await p.locator('#console').waitFor();return p;};
  const compose=async p=>{await p.locator('#compose').click();await p.locator('#mail-title').fill('Tooltip QA');await p.locator('#mail-body').fill('Read-only inspection; no mail will be sent.');await p.locator('#wizard-next').click();await p.locator('#catalog [data-item]').first().waitFor();};
  const search=async(p,value)=>{await p.locator('#item-search').fill(value);};
  const trigger=(p,key,selected=false)=>p.locator(`[data-item-info="${key}"][data-selected="${selected}"]`);
  const tooltip=p=>p.locator('#mail-item-tooltip:popover-open');
  const ready=async(p,key,selected=false)=>{await trigger(p,key,selected).hover();await tooltip(p).waitFor();await p.waitForFunction(()=>{const t=document.getElementById('mail-item-tooltip');return t.matches(':popover-open')&&!t.textContent.includes('載入道具說明中');});};
  const fits=async p=>tooltip(p).evaluate(t=>{const r=t.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight;});
  page=await login();let writes=0;page.on('request',r=>{if(/\/api\/mail\/(send|preview)$/.test(r.url()))writes++;});await compose(page);
  const guest=await browser.newContext();
  check('item inspection requires administrator login',(await guest.request.post(boot.origin+'/api/mail/item-info',{headers:{Origin:boot.origin,'X-Admin-Key':boot.key},data:{entry:{key:'card:4001'}}})).status()===401);
  check('preview rejects encoded traversal',(await guest.request.get(new URL('/docs/ai-team/design/%2e%2e/%2e%2e/%2e%2e/mail_rewards.py',boot.preview).href)).status()===404);await guest.close();
  await search(page,'4001');await ready(page,'card:4001');
  check('native card effects instead of original RO manifest stats',(await tooltip(page).innerText()).includes('+3% 迴避')&&(await tooltip(page).innerText()).includes('+2% 爆擊'));
  check('popover visible above modal and within viewport',await fits(page));
  await page.screenshot({path:path.join(evidence,'desktop-card.png')});
  await tooltip(page).hover();await wait(220);check('pointer can enter tooltip to read it',await tooltip(page).isVisible());
  await page.keyboard.press('Escape');check('escape closes tooltip but keeps mail draft',await tooltip(page).count()===0&&await page.locator('#wizard').isVisible());
  await page.locator('[data-item="card:4001"]').focus();await page.keyboard.press('Tab');await tooltip(page).waitFor();check('keyboard focus exposes tooltip',await trigger(page,'card:4001').getAttribute('aria-describedby')==='mail-item-tooltip');await page.keyboard.press('Escape');
  await trigger(page,'card:4001').click();check('image click does not select reward',!(await page.locator('[data-item="card:4001"]').isChecked()));await page.keyboard.press('Escape');
  await search(page,'1604');await page.locator('[data-item="gear:1604"]').check();
  await page.locator('[data-quality="gear:1604"]').selectOption('4');await page.locator('[data-refine="gear:1604"]').selectOption('10');
  const affix=page.locator('[data-affix="gear:1604"]').first();if(await affix.count()){await page.locator('[data-affix-editor="gear:1604"] summary').click();await affix.focus();await affix.press('ArrowDown');await affix.press('ArrowDown');await affix.press('Enter');}
  await ready(page,'gear:1604',true);const selectedText=await tooltip(page).innerText();
  check('selected gear reflects current quality and refine',selectedText.includes('傳說')&&selectedText.includes('精煉 +10')&&selectedText.includes('MATK'));
  check('random affixes are disclosed rather than invented',selectedText.includes('尚未抽定'));
  await page.screenshot({path:path.join(evidence,'desktop-selected.png')});
  await page.keyboard.press('Escape');await ready(page,'gear:1604');check('catalog remains ordinary unrefined baseline',(await tooltip(page).innerText()).includes('普通 · 精煉 +0'));
  await search(page,'1201');await page.route('**/api/mail/item-info',route=>route.fulfill({status:503,contentType:'application/json',body:'{"error":"QA offline"}'}));
  await ready(page,'gear:1201');check('failed lookup shown in tooltip',(await tooltip(page).innerText()).includes('暫時無法載入'));await page.screenshot({path:path.join(evidence,'error-state.png')});
  await page.unroute('**/api/mail/item-info');await page.mouse.move(1,1);await wait(200);await ready(page,'gear:1201');check('failed lookup can retry',(await tooltip(page).innerText()).includes('初始裝備'));
  await search(page,'985');let release;const delayed=new Promise(resolve=>release=resolve);await page.route('**/api/mail/item-info',async route=>{const response=await route.fetch();await delayed;await route.fulfill({response});});
  await trigger(page,'ore:985').hover();await tooltip(page).waitFor();await search(page,'4001');await ready(page,'card:4001');release();await wait(350);check('stale response cannot overwrite newer tooltip',(await tooltip(page).innerText()).includes('波利卡片'));await page.unroute('**/api/mail/item-info');
  await page.locator('#close-wizard').click();check('closing composer removes popover',await tooltip(page).count()===0);check('hover issued no reward writes',writes===0);
  const mobile=await login({viewport:{width:390,height:844},isMobile:true,hasTouch:true});await compose(mobile);await search(mobile,'4001');await trigger(mobile,'card:4001').tap();await tooltip(mobile).waitFor();await mobile.waitForFunction(()=>document.getElementById('mail-item-tooltip').textContent.includes('+3%'));
  check('touch opens tooltip without selecting',!(await mobile.locator('[data-item="card:4001"]').isChecked()));check('mobile tooltip fits viewport',await fits(mobile));
  await mobile.screenshot({path:path.join(evidence,'mobile-card.png')});await trigger(mobile,'card:4001').tap();check('second touch dismisses tooltip',await tooltip(mobile).count()===0);
  const design=await browser.newPage({viewport:{width:1440,height:1000}});await design.goto(boot.preview+'#mail');await compose(design);await search(design,'4001');await ready(design,'card:4001');await design.screenshot({path:path.join(evidence,'design-card.png')});
  check('canonical preview uses same native card facts',(await tooltip(design).innerText()).includes('+3% 迴避'));
  check('no browser JavaScript errors',errors.length===0);
  await fs.writeFile(path.join(evidence,'checks.json'),JSON.stringify({checks,errors,noDatabaseAccess:true,noMailSent:true},null,2)+'\n');
  console.log(JSON.stringify({ok:true,checks:checks.length,errors:errors.length}));
 }catch(error){if(page)await page.screenshot({path:path.join(root,'var/mail-tooltip/ui-failure.png')}).catch(()=>{});console.error(error.message);process.exitCode=1;}
 finally{if(browser)await browser.close();child.stdin.end('done\n');await closed;}
})().catch(error=>{console.error(error.message);process.exitCode=1;});
