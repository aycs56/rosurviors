// Execute the generated tower API wrappers, including ordering and account isolation.
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const source=readFileSync(process.env.COFFEE_CLIENT_MAIN||'client/build/main-BhDiOjbR.js','utf8');
const from=source.indexOf('function e1('),to=source.indexOf('function iB(',from);
assert.ok(from>=0&&to>from);
const helper=source.includes('async function localTowerRequest(')?source.slice(source.indexOf('let localTowerQueue=')>=0?source.indexOf('let localTowerQueue='):source.indexOf('async function localTowerRequest('),source.indexOf('\n}',source.indexOf('async function localTowerRequest('))+2):'';
for(const name of ['e1','oB','sB','nB']){
 const events=[],session={id:7},reply={rev:12,doc:{saved:'yes'},progress:{skills:['earth_spike']}};
 const context={se:session,Xw:false,K4:()=>true,Wt:()=>({rev:1}),Ys:async()=>events.push('flush'),et:async(...args)=>{events.push(['request',...args]);return reply;},Qo:(...args)=>events.push(['sync',...args]),ni:null,encodeURIComponent,d:x=>x,Zs:e=>e.message};
 vm.createContext(context);vm.runInContext(source.slice(from,to)+'\n'+helper,context);
 assert.equal(await vm.runInContext(`${name}('sage',['earth_spike'])`,context),reply);
 assert.equal(events[0],'flush',name+' must save learned talents first');
 assert.deepEqual(events.at(-1),['sync',7,12,reply.doc],name+' must synchronize the authoritative revision');
 events.length=0;context.Ys=async()=>{context.se={id:8}};
 await assert.rejects(vm.runInContext(`${name}('sage',[])`,context));
 assert.equal(events.length,0,'Account changed during save must not send a tower mutation');
 context.se=session;context.Ys=async()=>{};context.K4=()=>false;
 await assert.rejects(vm.runInContext(`${name}('sage',[])`,context),'Resolved Ys can still mean save failed');
 assert.equal(events.length,0,'Failed save must not read or overwrite local talents');
 context.K4=()=>true;context.Wt=()=>({rev:99});let calls=0;
 context.et=async()=>++calls===1?reply:{...reply,rev:100,progress:{skills:['coldbolt']}};
 const fresh=await vm.runInContext(`${name}('sage',[])`,context);assert.equal(calls,2);assert.equal(fresh.rev,100);assert.equal(events.at(-1)[2],100,'Old idempotent reply must not roll the document back');
}
{
 const pending=[],sync=[],session={id:1};
 const context={se:session,Xw:false,K4:()=>true,Wt:()=>({rev:0}),Ys:async()=>{},et:()=>new Promise(resolve=>pending.push(resolve)),Qo:(_id,rev)=>sync.push(rev),ni:null,encodeURIComponent,d:x=>x};
 vm.createContext(context);vm.runInContext(source.slice(from,to)+'\n'+helper,context);
 const one=vm.runInContext('sB("sage","hp")',context),two=vm.runInContext('sB("sage","damage")',context);
 await new Promise(resolve=>setImmediate(resolve));assert.equal(pending.length,1,'Only one tower transaction may be in flight');
 pending[0]({rev:1,doc:{}});await one;await new Promise(resolve=>setImmediate(resolve));assert.equal(pending.length,2);
 pending[1]({rev:2,doc:{}});await two;assert.deepEqual(sync,[1,2]);
}
{
 // Exercise the real dialog error path, including Re's required action list.
 const start=source.indexOf('O.onclick=async()=>{if(localTowerBusy)'),end=source.indexOf('H.ui("ef_blessing",.25),C()}',start)+'H.ui("ef_blessing",.25),C()}'.length;
 const dialog=source.slice(source.indexOf('function Re('),source.indexOf('function ad('));
 const nodes=new Map,buttons=[],shown=[];
 const context={localTowerBusy:false,O:{dataset:{skill:'earth_spike'}},j:[],N:['earth_spike'],R:[{id:'earth_spike'}],q:5,i:true,o:{progress:{skills:['earth_spike']}},a:'sage',oB:async()=>{throw new Error('unavailable')},d:x=>x,La:x=>x,Zs:e=>e.message,
  Te:id=>{if(!nodes.has(id))nodes.set(id,{appendChild:b=>buttons.push(b)});return nodes.get(id)},document:{createElement:()=>({focus(){}})},ft:id=>shown.push(id),ve(){},H:{ui(){assert.fail('No success sound on failure')}},C(){assert.fail('No success repaint on failure')}};
 vm.createContext(context);vm.runInContext(dialog+'\n'+source.slice(start,end),context);
 await context.O.onclick();assert.equal(context.localTowerBusy,false);assert.deepEqual(context.o.progress.skills,['earth_spike']);
 assert.equal(nodes.get('npc-text').innerHTML,'unavailable');assert.equal(buttons.length,1);assert.deepEqual(shown,['npc-dialog']);
}
console.log('Tower client: save failures, account isolation, stale receipts, serialized writes and real error dialog passed');
