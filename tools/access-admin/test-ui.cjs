// Isolated browser component checks. Every request is intercepted; no real API is used.
const fs=require('node:fs/promises');
const path=require('node:path');
const assert=require('node:assert/strict');
module.exports=async function testAdminUI(browser){
 const root=path.resolve(__dirname,'../..');
 const canonical=await fs.readFile(path.join(root,'docs/ai-team/design/mail-admin.js'),'utf8');
 const pools=JSON.parse(canonical.match(/const gachaPreviewPools = (.*);/)[1]);
 const defaults={'drop.normalGearMin':.015,'drop.normalGearMax':.03,'drop.bossAttackGear':5,'drop.bossOtherGearMin':10,'drop.bossOtherGearMax':15,'drop.normalCard':.01,'drop.bossCard':.1};
 [100,100,100,100,90,80,60,40,30,20].forEach((v,i)=>defaults['refine.'+(i+1)]=v);
 for(const pool of pools){defaults['gacha.'+pool.ball]=.1;for(const item of pool.cosmetics)defaults[`gacha.weight.${pool.ball}.${item.id}`]=1;}
 const attribute={kind:'attribute',options:[{id:'str',label:'STR +1'},{id:'agi',label:'AGI +1'}]},offense={kind:'offense',options:[{id:'crit',label:'暴擊 +1%'}]},defense={kind:'defense',options:[{id:'hp',label:'HP +5'}]},skill={kind:'skill',options:[{id:'skill:bash',label:'狂擊傷害 +10–20%'}]};
 const choices={0:[],1:[attribute],2:[attribute,offense],3:[attribute,attribute,offense,defense],4:[attribute,attribute,offense,defense,skill],5:[attribute,attribute,offense,defense,skill]};
 const items=[{key:'gear:1604',id:1604,name:'橡木魔杖',category:'裝備',max:10,image:'items/1604.png',refinable:true,affixChoices:choices,info:'可設定品質與精煉'},{key:'gear:1101',id:1101,name:'長劍',category:'裝備',max:10,image:'items/1101.png',refinable:false,affixChoices:choices,info:'無法精煉'},{key:'cosmetic:2270',id:2270,name:'草葉',category:'扭蛋外觀',max:1,image:'items/2270.png',info:'外觀解鎖'}];
 let saved={...defaults},version=1,conflict=false,failedRead=false,unauthorized=false,previewBody;
 const calls=[],errors=[],checks=[];
 const context=await browser.newContext({viewport:{width:1440,height:1000}});
 const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
 await context.route('**/*',async route=>{
  const request=route.request(),url=new URL(request.url()),pathname=url.pathname;
  if(pathname.startsWith('/api/')){
   assert.equal(url.hostname,'admin-component.test');assert.equal(request.method(),'POST');assert.equal(request.headers()['x-admin-key'],'x'.repeat(43));
   const data=request.postDataJSON(),action=pathname.slice(5);calls.push({action,data});
   let body={ok:true},status=200;
   const rates=()=>({ok:true,version,values:saved,defaults,pools,updatedBy:'qa_admin',updatedAt:'2026-12-03T01:00:00Z'});
   if(action==='status')body.actor={name:'qa_admin'};
   if(action==='rates/get'){body=rates();if(failedRead){status=503;body={error:'讀取失敗'};failedRead=false;}}
   if(action==='rates/save'){
    if(unauthorized){status=401;body={error:'登入已逾時'};unauthorized=false;}
    else if(conflict){status=409;body={error:'版本衝突'};conflict=false;version++;}
    else{assert.equal(data.version,version);assert.equal(Object.keys(data.values).length,69);saved={...data.values};version++;body=rates();}
   }
   if(action==='catalog')body.items=items;
   if(action==='players')body.players=[{id:1,name:'qa_player',char:'測試角色'}];
   if(action==='mail/preview'){previewBody=data;body={ok:true,token:'test-preview',recipients:[{id:1,name:'qa_player'}],selected:data.entries.map(entry=>({...items.find(i=>i.key===entry.key),...entry,...(entry.key.startsWith('gear:')?{affixLabels:[['STR +1','AGI +1','暴擊 +1%','HP +5','狂擊傷害 +14%']]}:{})}))};}
   if(!['login','status','rates/get','rates/save','catalog','players','mail/preview'].includes(action))throw Error('Unexpected API '+action);
   return route.fulfill({status,contentType:'application/json',body:JSON.stringify(body)});
  }
  if(pathname==='/remember.js')return route.fulfill({contentType:'text/javascript',body:'function createRememberedLogin(){return {save:async()=>{}}}'});
  const file=pathname.startsWith('/assets/')?path.join(root,'client',pathname):path.join(__dirname,pathname==='/'?'index.html':pathname.slice(1));
  try{return route.fulfill({body:await fs.readFile(file),contentType:pathname.endsWith('.css')?'text/css':pathname.endsWith('.js')?'text/javascript':pathname.startsWith('/assets/')?'image/png':'text/html'});}catch{return route.fulfill({status:404,body:''});}
 });
 const check=(name,value)=>{assert.ok(value,name);checks.push(name);};
 const click=id=>page.locator('#'+id).click();
 const login=async()=>{await page.locator('#login-name').fill('qa_admin');await page.locator('#login-password').fill('component-fixture');await page.locator('#login-form button').click();await page.locator('#console').waitFor({state:'visible'});};
 await page.goto('http://admin-component.test/#'+'x'.repeat(43));await login();
 await page.locator('[data-view=rates]').click();await page.locator('[data-rate]').first().waitFor();
 check('all 69 settings rendered',await page.locator('[data-rate]').count()===69);
 check('initial values come from API',await page.locator('#setting-drop-normalGearMin').inputValue()==='.015'||await page.locator('#setting-drop-normalGearMin').inputValue()==='0.015');
 await page.locator('#setting-drop-normalGearMin').fill('0.04');await click('rates-save');check('min/max validation',await page.locator('#setting-drop-normalGearMin').getAttribute('aria-invalid')==='true');
 await page.locator('#setting-drop-normalGearMin').fill('0.016');await click('rates-save');check('confirmation shows changed value',(await page.locator('#rates-diff').textContent()).includes('0.016'));
 conflict=true;await click('rates-confirm-action');await page.locator('#rates-confirm').waitFor({state:'hidden'});check('409 preserves draft',await page.locator('#setting-drop-normalGearMin').inputValue()==='0.016');
 await click('rates-reload');failedRead=true;await click('rates-confirm-action');await page.getByText(/讀取失敗/).waitFor();check('reload failure preserves draft',await page.locator('#setting-drop-normalGearMin').inputValue()==='0.016');
 await click('rates-reload');await click('rates-confirm-action');await page.getByText('已載入最新設定。',{exact:true}).waitFor();
 await page.locator('#setting-drop-normalGearMin').fill('0');await click('rates-save');await click('rates-confirm-action');await page.locator('#rates-confirm').waitFor({state:'hidden'});check('save complete 69 key draft',saved['drop.normalGearMin']===0&&Object.keys(saved).length===69);
 await page.locator('[data-rate-reset="drop.normalGearMin"]').click();check('field reset stays draft',saved['drop.normalGearMin']===0&&await page.locator('#setting-drop-normalGearMin').inputValue()==='0.015');
 await page.locator('[data-rate-tab=gacha]').click();await page.locator('#weight-details-0 summary').click();
 for(const field of await page.locator('[data-rate^="gacha.weight.0."]').all())await field.fill('0');await click('rates-save');check('all-zero pool rejected',await page.locator('#pool-error-0').isVisible());
 await click('rates-discard');await click('rates-confirm-action');
 await page.locator('[data-rate-tab=drop]').click();await page.locator('#setting-drop-bossCard').fill('100');await click('rates-save');unauthorized=true;await click('rates-confirm-action');await page.locator('#login-screen').waitFor({state:'visible'});await login();check('same actor session renewal retains draft',await page.locator('#setting-drop-bossCard').inputValue()==='100');
 await page.locator('[data-view=mail]').click();await click('compose');await page.locator('#mail-title').fill('隔離元件驗證');await page.locator('#mail-body').fill('不會寄出真實信件');await click('wizard-next');await page.locator('[data-item="gear:1604"]').check();await page.locator('[data-item="gear:1101"]').check();await page.locator('[data-item="cosmetic:2270"]').check();
 await page.locator('[data-quality="gear:1604"]').selectOption('4');await page.locator('[data-refine="gear:1604"]').selectOption('10');await page.locator('[data-affix-editor="gear:1604"] summary').click();
 check('five type selectors at legendary quality',await page.locator('[data-affix="gear:1604"]').count()===5);
 await page.locator('[data-affix="gear:1604"][data-slot="0"]').selectOption('str');await page.locator('[data-affix="gear:1604"][data-slot="1"]').selectOption('str');check('duplicate attribute selection rejected',await page.locator('[data-affix="gear:1604"][data-slot="1"]').inputValue()==='');
 await page.locator('[data-affix="gear:1604"][data-slot="1"]').selectOption('agi');await page.locator('[data-affix="gear:1604"][data-slot="4"]').selectOption('skill:bash');
 check('non-refinable gear fixed zero',await page.locator('[data-refine="gear:1101"]').isDisabled());
 check('nongear uses dash cells',await page.locator('.picked-row').last().locator('.picked-na').count()===2);
 check('header centered sticky',await page.locator('.picked-table th').first().evaluate(el=>{const s=getComputedStyle(el);return s.textAlign==='center'&&s.verticalAlign==='middle'&&s.position==='sticky';}));
 await page.setViewportSize({width:390,height:844});
 check('mobile page has no horizontal overflow',await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 check('attachment table has local horizontal scroll',await page.locator('.picked-table-scroll').evaluate(el=>el.scrollWidth>el.clientWidth));
 check('mobile all item cells remain table cells',await page.locator('.picked-row').first().locator('td').evaluateAll(cells=>cells.length===5&&cells.every(el=>getComputedStyle(el).display==='table-cell')));
 await page.setViewportSize({width:1440,height:1000});await click('wizard-next');await page.locator('[data-player="1"]').check();await click('wizard-next');await page.locator('#step-4').waitFor({state:'visible'});
 check('gear request retains quality refine affix selections',previewBody.entries[0].quality===4&&previewBody.entries[0].refine===10&&previewBody.entries[0].affixes[4]==='skill:bash');
 check('nongear request only key and count',Object.keys(previewBody.entries[2]).sort().join(',')==='count,key');
 check('review uses actual frozen affix labels',(await page.locator('#review-attachments').textContent()).includes('狂擊傷害 +14%'));
 await click('wizard-back');await click('wizard-back');await page.locator('[data-quality="gear:1604"]').selectOption('1');await page.locator('[data-affix-editor="gear:1604"] summary').click();check('quality change resets incompatible choices',await page.locator('[data-affix="gear:1604"]').count()===1&&await page.locator('[data-affix="gear:1604"]').inputValue()==='');
 check('no runtime errors',errors.length===0);check('no mail sent',!calls.some(c=>c.action==='mail/send'));
 return {page,context,checks,calls: calls.map(c=>c.action),errors};
};
if(require.main===module)(async()=>{
 const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
 const browser=await chromium.launch({headless:true});
 try{const result=await module.exports(browser);console.log(JSON.stringify({checks:result.checks,errors:result.errors},null,2));}
 finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
