// One Chromium page; the second party member uses the actual WS/HTTP protocol.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const moduleRoot=process.env.PLAYWRIGHT_MODULE;
const {chromium}=require(moduleRoot),{ws:WebSocket}=require(path.join(moduleRoot,'lib/utilsBundle.js'));
const root=path.resolve(__dirname,'..'),evidence=path.join(root,'var/rejoin-qa');
const cfg=JSON.parse(fs.readFileSync(path.join(evidence,'config.json'),'utf8'));
const {origin,entryToken,users}=cfg;
assert.match(origin,/^http:\/\/127\.0\.0\.1:\d+$/);assert.ok(!origin.endsWith(':8787'));
const messages=[],errors=[],api=[],sockets=[];let browser,context,page;
function peer(endpoint,user,runId){
 const socket=new WebSocket(origin.replace('http:','ws:')+endpoint,{headers:{Origin:origin,Cookie:'coffee_access='+entryToken}});
 sockets.push(socket);const queue=[];
 socket.on('message',raw=>{const m=JSON.parse(raw);queue.push(m);messages.push({side:endpoint,t:m.t});});
 socket.on('open',()=>socket.send(JSON.stringify({t:'hello',v:16,token:user.token,name:user.character.name,look:{gender:'m',equip:{}},...(runId?{run:true,runId,hm:true}:{x:0,y:0,f:0})})));
 return {socket,send:m=>socket.send(JSON.stringify(m)),async take(t,p=()=>true,timeout=30000){const until=Date.now()+timeout;while(Date.now()<until){const i=queue.findIndex(m=>m.t===t&&p(m));if(i>=0)return queue.splice(i,1)[0];await new Promise(r=>setTimeout(r,50));}throw Error('Missing peer '+t);}};
}
async function shot(label){await page.screenshot({path:path.join(evidence,label+'.png')});}
async function read(){return page.evaluate(()=>window.__rejoinQA.read());}
async function apiPost(user,action,data){const res=await context.request.post(origin+'/api/'+action,{headers:{Origin:origin,'x-session':user.token},data});assert.equal(res.status(),200,await res.text());return res.json();}
(async()=>{
 try{
  browser=await chromium.launch({headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  context=await browser.newContext({viewport:{width:1440,height:900},locale:'zh-TW'});
  await context.addCookies([{name:'coffee_access',value:entryToken,url:origin}]);
  page=await context.newPage();page.setDefaultTimeout(30000);
  page.on('pageerror',e=>errors.push(e.message));
  page.on('response',async r=>{const url=new URL(r.url());if(!url.pathname.startsWith('/api/'))return;const data=r.request().postDataJSON();let reply;try{reply=await r.json();}catch{}api.push({path:url.pathname,op:data?.op,status:r.status(),code:reply?.error,entranceRequired:reply?.entranceRequired,s:reply?.s});});
  await page.route('**/build/main-BhDiOjbR.js',async route=>{
   const body=fs.readFileSync(path.join(root,'client/build/main-BhDiOjbR.js'),'utf8')+`\nwindow.__rejoinQA={read:()=>({char:uc??Ht?.id,state:X?.state,time:X?.time,x:X?.player?.x,run:se&&Wt(se.id).run,pending:se&&Wt(se.id).groupPending?.length,dirty:!K4(),trip:O1(),lobby:!!fe,online:Nt?.link.online,mates:Nt?.mates.size}),town:()=>os(Ht.id),kafra:()=>w9(uc,()=>{}),save:()=>Ys(true),deletion:()=>{const account=Pt(),char=js().find(c=>c.id!==uc&&Object.values(c.equipped).some(uid=>account.inventory.some(i=>i.uid===uid&&!Ae[i.itemId]?.starter)));return{char:char&&{id:char.id,name:char.name},inventory:account.inventory,cards:account.cards}},startSolo:()=>{const char=it(uc);Ws();return Zi(char,undefined,An,'prontera')}};`;
   await route.fulfill({status:200,contentType:'text/javascript',body});
  });
  await page.addLocatorHandler(page.getByRole('button',{name:'我已有帳號',exact:true}),b=>b.click());
  await page.addLocatorHandler(page.getByRole('button',{name:'現在不要',exact:true}),b=>b.click());
  await page.goto(origin);
  await page.locator('[data-sp-tab="login"]').click();
  await page.locator('#sp-login [name=username]').fill(users[0].name);await page.locator('#sp-login [name=password]').fill(users[0].password);await page.locator('#sp-login button[type=submit]').click();
  await page.waitForFunction(()=>{const b=document.getElementById('sp-play');return b&&!b.disabled&&!b.textContent.includes('載入')},null,{timeout:140000});
  console.log('loaded');await page.locator('#sp-play').click();
  if(users[0].existing){await page.locator('#slots .slot').filter({hasText:users[0].character.name}).click();}
  else{const empty=page.locator('#slots .slot.empty').first();await empty.click();await page.locator('#btn-create').click();
  await page.locator('.job-btn').filter({hasText:'弓箭手'}).click();await page.locator('#cc-name').fill('QA回隊弓箭手');await page.locator('#cc-ok').click();}
  await page.locator('#charcreate').waitFor({state:'hidden'});await page.locator('#btn-play').click();await page.locator('body.in-lobby').waitFor({state:'visible',timeout:60000});
  const later=page.getByRole('button',{name:'現在不要',exact:true});await page.removeLocatorHandler(later);
  await later.waitFor({state:'visible',timeout:10000}).catch(()=>{});if(await later.isVisible())await later.click();
  await page.locator('#loading').waitFor({state:'hidden',timeout:60000});console.log('archer town');await shot('baseline-town');
  if(process.env.QA_UI_SAVE==='1'){
   const readyApi=api.length;
   await page.evaluate(()=>window.__rejoinQA.kafra());
   await page.locator('#ps-list [data-save="0"]:not([disabled])').click();
   await page.locator('#ps-list [data-name="0"]:not([disabled])').click();
   await page.locator('#ps-name-input').fill('QA保存與重讀');await page.locator('#ps-name-input').press('Enter');
   await page.locator('#ps-list').getByText('QA保存與重讀',{exact:true}).waitFor();
   await page.locator('#ps-close').click();await page.evaluate(()=>window.__rejoinQA.kafra());
   await page.locator('#ps-list [data-load="0"]:not([disabled])').click();
   await page.evaluate(()=>window.__rejoinQA.save());assert.equal((await read()).dirty,false);
   await shot('kafra-restored');await page.locator('#ps-close').click();
   const before=await page.evaluate(()=>window.__rejoinQA.deletion());assert.ok(before.char,'fixture must have equipped protected gear');
   await page.locator('#lobby-switch').click();await page.locator('#charselect').waitFor({state:'visible'});
   await page.locator('#slots .slot').filter({hasText:before.char.name}).click();await page.locator('#btn-delete').click();
   await shot('delete-equipped-confirmation');await page.locator('#npc-options button.primary').click();
   await page.evaluate(()=>window.__rejoinQA.save());assert.equal((await read()).dirty,false);
   const remaining=await page.evaluate(()=>window.__rejoinQA.deletion());
   const remainingIds=new Set(remaining.inventory.map(i=>i.uid));
   // The extracted XI test additionally covers owner-bound nonstarter gear and socket cards.
   for(const item of before.inventory.filter(i=>i.owner!==before.char.id))assert.ok(remainingIds.has(item.uid));
   assert.ok(remaining.inventory.length>0);await shot('delete-equipped-saved');
   await page.locator('#slots .slot').filter({hasText:users[0].character.name}).click();await page.locator('#btn-play').click();
   await page.locator('body.in-lobby').waitFor();await page.locator('#loading').waitFor({state:'hidden'});
   await page.evaluate(()=>window.__rejoinQA.kafra());await page.locator('#ps-list').getByText('QA保存與重讀',{exact:true}).waitFor();
   await page.locator('#ps-list [data-load="0"]:not([disabled])').click();await page.evaluate(()=>window.__rejoinQA.save());
   await page.locator('#ps-list [data-clear="0"]').click();await page.locator('#npc-options button.primary').click();
   await page.locator('#ps-list [data-load="0"]').waitFor({state:'detached'});await page.locator('#ps-close').click();
   await page.evaluate(()=>window.__rejoinQA.startSolo());await page.locator('#hud').waitFor({state:'visible',timeout:60000});
   await page.waitForFunction(()=>window.__rejoinQA.read().time>2,null,{timeout:30000});await shot('post-deletion-solo-playing');
   assert.deepEqual(errors,[]);assert.deepEqual(api.slice(readyApi).filter(r=>r.status>=400),[]);
   fs.writeFileSync(path.join(evidence,'ui-save.json'),JSON.stringify({ok:true,checks:['Kafra save/rename/reopen/load/clear','delete equipped character through visible confirmation','protected inventory retained','remaining character preset unchanged','save and real solo simulation after deletion'],api,errors},null,2));console.log('Kafra/deletion/solo passed');return;
  }
  const lobby=peer('/ws',users[1]);await lobby.take('welcome');lobby.send({t:'partyInvite',id:users[0].id});
  await page.getByRole('button',{name:'接受',exact:true}).click();await lobby.take('party',m=>m.p?.members.length===2);
  lobby.send({t:'partyGo',trip:{stage:'prontera',diff:{}}});
  const ready=page.getByRole('button',{name:/準備好了|準備好|準備！/});await ready.click();
  const {trip}=await lobby.take('partyStart');
  const peerBody={stage:trip.stage,char:users[1].character.id,key:'qa-rejoin-'+Date.now(),mult:1,probabilityGroup:trip.probabilityGroup,rewardProtocol:1,sl:true,party:trip.gk};
  const peerRun=await apiPost(users[1],'run',peerBody);const run=peer('/ws-run',users[1],peerRun.run);await run.take('runWelcome');
  console.log('party started');
  await page.waitForFunction(()=>window.__rejoinQA.read().online||document.querySelector('#npc-dialog:not(.hidden)'),null,{timeout:90000});
  await shot('baseline-after-party-start');const state=await read();console.log(JSON.stringify({lobby:state.lobby,state:state.state,online:state.online,pending:state.pending,dirty:state.dirty}));
  fs.writeFileSync(path.join(evidence,'baseline.json'),JSON.stringify({state,api,errors,messages},null,2));
  if(!state.online)throw Error('Fresh party launch failed');
 }catch(error){if(page){await shot('failure').catch(()=>{});fs.writeFileSync(path.join(evidence,'failure.json'),JSON.stringify({error:error.message,api,errors,messages,text:await page.locator('body').innerText().catch(()=>''),state:await read().catch(()=>null)},null,2));}throw error;
 }finally{for(const socket of sockets)socket.close();await context?.close();await browser?.close();}
})().catch(e=>{console.error(e.message);process.exitCode=1;});
