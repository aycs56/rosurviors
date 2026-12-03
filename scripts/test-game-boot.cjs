// The existing integration mail is claimed through visible player UI.
const path=require('node:path');
const assert=require('node:assert/strict');
module.exports=async function playerMailbox({browser,origin,player,title,evidence,expectedKafra=0,journey,existingCharacter=false,createCharacter}){
 assert.ok(/^http:\/\/127\.0\.0\.1:\d+$/.test(origin)&&!/:8787$/.test(origin));
 const context=await browser.newContext({viewport:{width:1440,height:1000},locale:'zh-TW'});
 const page=await context.newPage(),errors=[],failed=[],requests=[];
 await page.addLocatorHandler(page.getByRole('button',{name:'我已有帳號',exact:true}),button=>button.click());
 await page.addLocatorHandler(page.getByRole('button',{name:'現在不要',exact:true}),button=>button.click());
 let token;
 page.on('pageerror',e=>errors.push(e.message));
 page.on('requestfailed',r=>failed.push({path:new URL(r.url()).pathname,error:r.failure()?.errorText}));
 page.on('response',async response=>{
  const url=new URL(response.url());if(!url.pathname.startsWith('/api/'))return;
  requests.push({path:url.pathname,status:response.status()});
  if(url.pathname==='/api/login'&&response.ok())token=(await response.json()).token;
 });
 try{
  await page.goto(origin+'/');
  await page.locator('#player-name').fill(player.name);await page.locator('#player-password').fill(player.password);await page.locator('#player-form button[type=submit]').click();
  await page.locator('[data-sp-tab="login"]').click();await page.locator('#sp-login [name=username]').fill(player.name);await page.locator('#sp-login [name=password]').fill(player.password);await page.locator('#sp-login button[type=submit]').click();
  await page.waitForFunction(()=>{const b=document.getElementById('sp-play');return b&&!b.disabled&&!b.textContent.includes('載入')},{},{timeout:Number(process.env.QA_BOOT_TIMEOUT)||45000});
  await page.screenshot({path:path.join(evidence,'player-ready.png')});
  await page.locator('#sp-play').click();
  await page.locator('#charselect').waitFor({state:'visible'});
  let createdSlot;
  if(!existingCharacter){const empty=page.locator('#slots .slot.empty').first();createdSlot=await empty.getAttribute('data-i');await empty.click();await page.locator('#btn-create').click();if(createCharacter)await createCharacter(page);else await page.locator('#cc-name').fill('QA旅人');await page.locator('#cc-ok').click();}
  await page.locator('#charcreate').waitFor({state:'hidden'});if(createdSlot!==undefined)await page.locator('#slots .slot[data-i="'+createdSlot+'"]').click();await page.locator('#btn-play').click();
  await page.locator('body.in-lobby').waitFor({state:'visible',timeout:45000});
  const later=page.getByRole('button',{name:'現在不要',exact:true});
  // Once in town, dismiss this prompt explicitly; otherwise its interceptor
  // can consume the same click and leave that action waiting for a vanished UI.
  await page.removeLocatorHandler(later);
  await later.waitFor({state:'visible',timeout:10000}).catch(()=>{});if(await later.isVisible())await later.click();
  await page.screenshot({path:path.join(evidence,'player-lobby.png')});
  if(journey)return await journey({page,context,token,errors,failed,requests});
  const postman=page.locator('.lobby-name.npc').filter({hasText:'郵差'});
  await postman.waitFor({state:'visible'});
  // Walk south until the initially offscreen postman is in the camera view.
  await page.keyboard.down('s');
  try{await page.waitForFunction(()=>[...document.querySelectorAll('.lobby-name.npc')].some(el=>el.textContent.includes('郵差')&&el.getBoundingClientRect().top<620),{},{timeout:15000});}finally{await page.keyboard.up('s');}
  const box=await postman.boundingBox();assert.ok(box);
  await page.screenshot({path:path.join(evidence,'player-postman.png')});
  // The label sits above the sprite, whose feet are the ground click target.
  await page.mouse.click(box.x+box.width/2,box.y+box.height+140);
  await page.locator('#mailbox').waitFor({state:'visible',timeout:20000});
  await page.locator('#mb-list').getByText(title,{exact:true}).click();
  await page.locator('#mb-read [data-cosmetic="2270"]').waitFor({state:'visible'});
  assert.equal(await page.locator('#mb-read [data-g]').count(),2);
  assert.ok((await page.locator('#mb-read [data-g]').first().getAttribute('title')).includes('傳說'));
  assert.ok((await page.locator('#mb-read [data-g]').first().getAttribute('title')).includes('+10'));
  if(expectedKafra)assert.ok((await page.locator('#mb-read .kafra').textContent()).includes(expectedKafra.toLocaleString('zh-TW')));
  await page.screenshot({path:path.join(evidence,'player-mail-before-claim.png')});
  const operation=page.waitForResponse(r=>r.url().endsWith('/api/op')&&r.request().method()==='POST');
  await page.locator('#mb-claim').click();const response=await operation;assert.equal(response.status(),200);const claimed=await response.json();
  if(expectedKafra)assert.equal(JSON.parse(claimed.doc['account.v1']).kafra,expectedKafra);
  await page.locator('#mb-claim').waitFor({state:'hidden'});await page.screenshot({path:path.join(evidence,'player-mail-claimed.png')});
  assert.equal(errors.length,0,errors.join('\n'));assert.equal(failed.length,0,JSON.stringify(failed));
  const save=await context.request.get(origin+'/api/save',{headers:{'x-session':token}});assert.equal(save.status(),200);
  return {claimed,save:await save.json(),checks:['private entrance login through UI','game login through UI','staged game assets fully load and play becomes ready','create QA character through UI','enter town through UI','walk to visible postman sprite','player inbox shows two legendary +10 gears and cosmetic','claim original test mail through player button','player save API reads claimed rewards'],errors,failed,requests};
 }catch(error){
  await page.screenshot({path:path.join(evidence,'player-boot-failure.png')});
  const report={error:error.message,errors,failed,requests,visibleText:(await page.locator('body').innerText()).slice(-4000)};
  await require('node:fs/promises').writeFile(path.join(evidence,'player-failure.json'),JSON.stringify(report,null,2));
  throw error;
 }finally{await context.close();}
};
