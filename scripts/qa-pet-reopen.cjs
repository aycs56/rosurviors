// Continue the same owned Chromium profile; close the actual tab, never log out.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const qa=require('./qa-pet-all-stages.cjs');
const root=path.resolve(__dirname,'..'),out=qa.out;
async function reopen(browser,p){
 const began=Date.now();
 const cdp=await browser.newBrowserCDPSession();
 const session=await p.context().newCDPSession(p);
 const {targetInfo}=await session.send('Target.getTargetInfo');
 const original=targetInfo.targetId,contextId=targetInfo.browserContextId;
 await session.detach();
 // Accept only this owned page's ordinary leave-page confirmation. Catch a
 // duplicate CDP observer's already-handled dialog instead of killing the test.
 p.on('dialog',dialog=>dialog.accept().catch(error=>{
  if(!String(error).includes('No dialog is showing'))throw error;
 }));
 const closed=p.waitForEvent('close');
 await p.close({runBeforeUnload:true});await closed;
 assert.ok(!(await cdp.send('Target.getTargets')).targetInfos.some(t=>t.targetId===original));
 const nextPage=p.context().waitForEvent('page');
 const next=await cdp.send('Target.createTarget',{url:'about:blank',browserContextId:contextId});
 p=await nextPage;assert.notEqual(next.targetId,original);
 p.setDefaultTimeout(45000);
 if(process.env.QA_SERVER_HOOK!=='1')await p.route('**/build/main-BhDiOjbR.js',r=>r.fulfill({status:200,contentType:'text/javascript',body:fs.readFileSync(path.join(root,'client/build/main-BhDiOjbR.js'),'utf8')+qa.hook}));
 const api=[],errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 p.on('response',async r=>{const url=new URL(r.url());if(!url.pathname.startsWith('/api/'))return;let d;try{d=await r.json()}catch{}api.push({path:url.pathname,method:r.request().method(),status:r.status(),error:d?.error});});
 await p.goto(qa.origin);await p.bringToFront();
 await qa.wait(p,()=>window.__qa&&document.getElementById('sp-play')&&!document.getElementById('sp-play').disabled,null,180000);
 assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem('ro-survivors:settings')).master),0.05);
 return{p,api,errors,tabReplaced:true,sameBrowserContext:true,startupMs:Date.now()-began};
}
if(require.main===module)(async()=>{
 const {chromium}=require(process.env.PLAYWRIGHT_MODULE);
 const browser=await chromium.connectOverCDP(fs.readFileSync(path.join(out,'cdp-endpoint'),'utf8'));
 const p=browser.contexts().flatMap(c=>c.pages())[0];
 const before=await qa.read(p);fs.writeFileSync(path.join(out,'close-tab-before.json'),JSON.stringify(before,null,2));
 const next=await reopen(browser,p);
 const result={before,after:await qa.read(next.p),api:next.api,errors:next.errors,tabReplaced:true,sameBrowserContext:true,text:await next.p.locator('body').innerText()};
 fs.writeFileSync(path.join(out,'close-tab-current.json'),JSON.stringify(result,null,2));
 console.log(JSON.stringify({closedAndReopened:true,api:result.api,errors:result.errors,text:result.text.slice(-1600)}));
 await browser.close();
})().catch(e=>{console.error(e);process.exitCode=1});
module.exports={reopen};
