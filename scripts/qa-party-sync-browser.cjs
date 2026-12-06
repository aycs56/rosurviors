// Two real simulations, one Chromium, two pages/contexts maximum; isolated QA only.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE);
const root=path.resolve(__dirname,'..'),out=path.join(root,'var/rejoin-qa');
const {origin,entryToken,users}=JSON.parse(fs.readFileSync(path.join(out,'config.json'),'utf8'));
assert.match(origin,/^http:\/\/127\.0\.0\.1:\d+$/);assert.ok(!origin.endsWith(':8787'));
const pages=[],contexts=[],errors=[],api=[],checks=[];let browser;
const hook=`
window.__syncQA={
 read:()=>({state:X?.state,time:X?.time,level:X?.level,exp:X?.exp,expNext:X?.expNext,me:Nt?.me,host:Nt?.host,online:Nt?.link.online,mates:Nt?.mates.size,party:fe?.party?.members.length,dirty:!K4(),lobbyMe:fe?.myId,lobbyOnline:fe?.net?.online,peers:fe?[...fe.others.keys()]:[],mobs:X?.enemies.filter(e=>!e.dead&&!e.removed).map(e=>e.nid).filter(Boolean),pickups:X?.pickups.filter(p=>!p.dead).map(p=>({id:p.nid,kind:p.kind,visible:p.view.visible,magnet:p.magnet})),diag:window.__syncPackets,alone:Nt?.alone,over:Nt?.over,active:X?.coop===Nt,player:X&&{x:X.player.x,y:X.player.y}}),
 invite:id=>fe.net.send({t:'partyInvite',id}), leave:()=>fe.net.send({t:'partyLeave'}), trip:()=>fe.proposeTrip({stage:'prontera',diff:{...An,bank:1}}),
 setup:()=>{X.god=true;window.__syncGame=X;window.__syncCoop=Nt;window.__syncPackets={mobs:0,last:null,errors:[]};const original=Nt.onData;Nt.onData=function(from,p){if(p.k==='mobs'){window.__syncPackets.mobs++;window.__syncPackets.last={from,host:this.host,replica:this.replica,mates:this.mates.has(from),sync:!!p.sync,level:p.e?.[0],n:p.n?.length,d:p.d?.length,g:p.g?.length};}try{return original.call(this,from,p);}catch(e){window.__syncPackets.errors.push(e.message);throw e;}};},
 position:(x,y)=>{X.player.x=x;X.player.y=y;},
 spawn:()=>{const p=X.player;const e=X.spawnEnemy('poring',1,false,{x:p.x+450,y:p.y});e.hp=e.maxHp=1e7;Nt.sendMobs();return e.nid;},
 vanish:id=>{const e=X.enemies.find(e=>e.nid===id);if(!e)throw Error('Missing test enemy');X.vanishEnemy(e);},
 gem:({x,y,value})=>{X.dropPickup('gem_blue',x,y,value);Nt.sendMobs();return X.pickups.at(-1).nid;},
 close:()=>{Nt.link.closed=true;Nt.link.ws.close(4000);}, reconnect:()=>{Nt.link.closed=false;Nt.link.connect();},
 flush:()=>Nt.sendMobs(),
 queueFailure:id=>{const old=Nt.link.send;Nt.link.send=function(p){if(p.k==='take'){window.__syncFailed=(window.__syncFailed||0)+1;return false;}return old.call(this,p);};window.__syncRestore=()=>Nt.link.send=old;const p=X.pickups.find(p=>p.nid===id);X.player.x=p.x;X.player.y=p.y+20;},
 retry:()=>window.__syncRestore(), failed:()=>window.__syncFailed||0
};`;
async function state(page){return page.evaluate(()=>window.__syncQA.read());}
async function wait(page,fn,arg){return page.waitForFunction(fn,arg,{timeout:45000});}
async function login(user,index){
 const context=await browser.newContext({viewport:{width:1024,height:720},locale:'zh-TW'});contexts.push(context);
 await context.addCookies([{name:'coffee_access',value:entryToken,url:origin}]);
 const page=await context.newPage();pages.push(page);page.setDefaultTimeout(30000);
 page.on('pageerror',e=>errors.push({side:index,error:e.message}));
 page.on('response',async r=>{if(!new URL(r.url()).pathname.startsWith('/api/'))return;let data;try{data=await r.json();}catch{}api.push({side:index,path:new URL(r.url()).pathname,status:r.status(),error:data?.error});});
 await page.route('**/build/main-BhDiOjbR.js',r=>r.fulfill({status:200,contentType:'text/javascript',body:fs.readFileSync(path.join(root,'client/build/main-BhDiOjbR.js'),'utf8')+hook}));
 await page.addLocatorHandler(page.getByRole('button',{name:'我已有帳號',exact:true}),b=>b.click());
 await page.goto(origin);await page.locator('[data-sp-tab="login"]').click();
 await page.locator('#sp-login [name=username]').fill(user.name);await page.locator('#sp-login [name=password]').fill(user.password);await page.locator('#sp-login button[type=submit]').click();
 await page.waitForFunction(()=>{const b=document.getElementById('sp-play');return b&&!b.disabled&&!b.textContent.includes('載入')},null,{timeout:150000});
 await page.locator('#sp-play').click();await page.locator('#slots .slot').filter({hasText:user.character.name}).click();await page.locator('#btn-play').click();
 await page.locator('body.in-lobby').waitFor({timeout:60000});await page.locator('#loading').waitFor({state:'hidden',timeout:60000});
 const later=page.getByRole('button',{name:'現在不要',exact:true});await later.waitFor({state:'visible',timeout:10000}).catch(()=>{});if(await later.isVisible())await later.click();
 await page.evaluate(()=>window.__syncQA.leave());console.log('town '+index);return page;
}
(async()=>{try{
 browser=await chromium.launch({headless:false,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-background-timer-throttling','--disable-renderer-backgrounding']});
 const a=await login(users[0],0),b=await login(users[1],1),startApi=api.length;
 await wait(a,id=>window.__syncQA.read().peers.includes(id),users[1].id);
 await wait(b,id=>window.__syncQA.read().peers.includes(id),users[0].id);
 await a.evaluate(id=>window.__syncQA.invite(id),users[1].id);await b.getByRole('button',{name:'接受',exact:true}).click();
 await wait(a,()=>window.__syncQA.read().party===2);await a.evaluate(()=>window.__syncQA.trip());
 await b.getByRole('button',{name:/準備好了|準備好|準備！/}).click();
 for(const p of pages){await wait(p,()=>window.__syncQA.read().online&&window.__syncQA.read().time>1);await p.evaluate(()=>window.__syncQA.setup());}
 let sa=await state(a),sb=await state(b);assert.equal(sa.host,sb.host);assert.equal(sa.mates,1);assert.equal(sb.mates,1);
 const host=sa.me===sa.host?a:b,replica=host===a?b:a;console.log('both playing');checks.push('two actual simulations enter same party');
 const nid=await host.evaluate(()=>window.__syncQA.spawn());await wait(replica,id=>window.__syncQA.read().mobs.includes(id),nid);
 checks.push('actual host enemy appears in replica');
 await replica.evaluate(()=>window.__syncQA.close());await wait(replica,()=>!window.__syncQA.read().online);
 await host.evaluate(id=>window.__syncQA.vanish(id),nid);
 await replica.evaluate(()=>window.__syncQA.reconnect());await wait(replica,()=>window.__syncQA.read().online);
 assert.equal((await state(host)).me,(await state(host)).host,'host must remain host throughout replica reconnect');
 await wait(replica,id=>!window.__syncQA.read().mobs.includes(id),nid);checks.push('same-host reconnect removes enemy that disappeared while offline');
 const h=await state(host);await replica.evaluate(({x,y})=>window.__syncQA.position(x+900,y),h.player);
 const gem=await host.evaluate(p=>window.__syncQA.gem(p),{x:h.player.x+500,y:h.player.y-20,value:250});
 // Stop only outgoing pickup packets briefly; the real frame update must retain/retry them.
 await wait(replica,id=>window.__syncQA.read().pickups.some(p=>p.id===id),gem);
 await replica.evaluate(id=>window.__syncQA.queueFailure(id),gem);
 await wait(replica,()=>window.__syncQA.failed()>0);const before=await state(host);
 await replica.evaluate(()=>window.__syncQA.retry());
 await wait(host,level=>window.__syncQA.read().level>level,before.level);
 const earned=await state(host);await wait(replica,level=>window.__syncQA.read().level===level,earned.level);
 const mirrored=await state(replica);assert.ok(Math.abs(earned.exp-mirrored.exp)<=0.11);
 assert.ok(!earned.pickups.some(p=>p.id===gem));assert.ok(!mirrored.pickups.some(p=>p.id===gem));
 checks.push('failed pickup packet retries through real socket and both simulations gain equal EXP/levels');
 for(let i=0;i<pages.length;i++)await pages[i].screenshot({path:path.join(out,'sync-playing-'+i+'.png')});
 assert.deepEqual(errors,[]);assert.deepEqual(api.slice(startApi).filter(r=>r.status>=400),[]);
 fs.writeFileSync(path.join(out,'sync-browser.json'),JSON.stringify({ok:true,checks,controlledSetup:'Invulnerability, bank level choices, one high-HP poring, one 250-value XP pickup; actual game update, WS, netTake and netEcon.',result:{level:earned.level,exp:earned.exp,replicaLevel:mirrored.level,replicaExp:mirrored.exp},api,errors},null,2));console.log('two simulation sync passed');
}catch(e){for(let i=0;i<pages.length;i++){await pages[i].screenshot({path:path.join(out,'sync-failure-'+i+'.png')}).catch(()=>{});}fs.writeFileSync(path.join(out,'sync-failure.json'),JSON.stringify({error:e.message,checks,api,errors,states:await Promise.all(pages.map(p=>state(p).catch(()=>null))),text:await Promise.all(pages.map(p=>p.locator('body').innerText().catch(()=>'')))},null,2));throw e;
}finally{for(const c of contexts)await c.close();await browser?.close();}})().catch(e=>{console.error(e.message);process.exitCode=1;});
