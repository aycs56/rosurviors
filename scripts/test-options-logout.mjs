import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('options-logout-client.js',import.meta.url),'utf8');
function fixture(){
 const calls=[],session={id:1},button={classList:{toggle:()=>{}},disabled:false},loading={};let clean=true;
 const c=vm.createContext({se:session,Xw:false,X:null,fe:{},ws:()=>c.se&&!c.se.guest?c.se:null,iq:(_s,_e,z)=>z,d:s=>s,
  document:{getElementById:id=>id==='btn-quit'?{click:()=>calls.push('quit')}:button,querySelector:()=>loading},
  uh:()=>calls.push('close-options'),ft:id=>calls.push('show:'+id),ve:id=>calls.push('hide:'+id),
  Ws:()=>{calls.push('close-town');c.fe=null;},Vc:()=>calls.push('close-selection'),Tc:()=>calls.push('selection'),TV:()=>calls.push('title'),os:id=>calls.push('town:'+id),
  localTowerQueue:Promise.resolve(),localFlushGroupCheckpoints:async()=>calls.push('group-flush'),Ys:async force=>{assert.equal(force,true);calls.push('save');},K4:()=>clean,Kw:async()=>calls.push('vault'),
  et:async(method,url,body)=>{assert.equal(method,'POST');assert.equal(url,'logout');assert.equal(JSON.stringify(body),'{}');calls.push('logout');},Zo:()=>{calls.push('clear');c.se=null;},
  H:{music:()=>{}},Qi:'music',Gt:{welcome:screen=>calls.push('welcome:'+screen)},Re:()=>calls.push('error')});
 vm.runInContext(source,c);return{c,calls,session,button,setClean:value=>clean=value,pending:()=>vm.runInContext('localOptionsLogoutSession=se',c)};
}
test('town closes connection then flushes save and vault before logout/login',async()=>{const f=fixture();f.pending();await f.c.localCompleteOptionsLogout();assert.deepEqual(f.calls.filter(x=>['close-town','group-flush','save','vault','logout','clear','welcome:login'].includes(x)),['close-town','group-flush','save','vault','logout','clear','welcome:login']);});
test('unconfirmed save keeps account and allows retry',async()=>{const f=fixture();f.setClean(false);f.pending();await f.c.localCompleteOptionsLogout();assert.equal(f.c.se,f.session);assert.ok(!f.calls.includes('logout'));assert.ok(f.calls.includes('error'));assert.equal(f.button.disabled,false);f.setClean(true);f.pending();await f.c.localCompleteOptionsLogout();assert.ok(f.calls.includes('welcome:login'));});
test('rejected logout retains account',async()=>{const f=fixture();f.c.et=async()=>{throw Error('offline')};f.pending();await f.c.localCompleteOptionsLogout();assert.equal(f.c.se,f.session);assert.ok(!f.calls.includes('clear'));assert.ok(f.calls.includes('error'));});
test('session change during saving cannot log out a new account',async()=>{const f=fixture();f.c.Ys=async()=>{f.c.se={id:2}};f.pending();await f.c.localCompleteOptionsLogout();assert.equal(f.c.se.id,2);assert.ok(!f.calls.includes('logout'));});
test('locked save tab cannot log out',async()=>{const f=fixture();f.c.Xw=true;f.pending();await f.c.localCompleteOptionsLogout();assert.ok(!f.calls.includes('logout'));assert.equal(f.c.se,f.session);});
test('active run uses existing quit action once and waits for return',async()=>{const f=fixture();f.c.X={state:'paused'};f.c.localRequestOptionsLogout();f.c.localRequestOptionsLogout();assert.equal(f.calls.filter(x=>x==='quit').length,1);assert.ok(!f.calls.includes('logout'));f.c.X=null;await f.c.localReturnAfterQuit('hero');assert.ok(f.calls.includes('welcome:login'));assert.ok(!f.calls.includes('town:hero'));});
test('ordinary return routes stay unchanged without logout intent',()=>{const f=fixture();f.c.localReturnAfterQuit('hero');f.c.localReturnAfterQuit('hero',true);f.c.localReturnAfterQuit('dev');assert.deepEqual(f.calls,['town:hero','title','selection']);});
test('tower finish is awaited and failure does not poison next retry',async()=>{const f=fixture();let release;const finish=new Promise((_r,reject)=>release=reject);f.c.localTrackOptionsTowerFinish(finish);f.pending();const running=f.c.localCompleteOptionsLogout();await Promise.resolve();assert.ok(!f.calls.includes('logout'));release(Error('tower'));await running;assert.equal(f.c.se,f.session);f.pending();await f.c.localCompleteOptionsLogout();assert.ok(f.calls.includes('welcome:login'));});
test('old account tower promise is ignored',async()=>{const f=fixture();f.c.se={id:2};f.c.localTrackOptionsTowerFinish(new Promise(()=>{}));f.c.se=f.session;f.pending();await f.c.localCompleteOptionsLogout();assert.ok(f.calls.includes('logout'));});
test('double completion sends logout once',async()=>{const f=fixture();f.pending();await Promise.all([f.c.localCompleteOptionsLogout(),f.c.localCompleteOptionsLogout()]);assert.equal(f.calls.filter(x=>x==='logout').length,1);});

const built=readFileSync(process.env.COFFEE_QA_MAIN||new URL('../client/build/main-BhDiOjbR.js',import.meta.url),'utf8');
const begin=built.indexOf('document.getElementById("btn-quit").onclick=');
const end=built.indexOf(',window.addEventListener("pagehide"',begin);
assert.ok(begin>0&&end>begin,'Original quit handler found');
for(const [mode,game,canSave,expected] of [
 ['solo',{state:'paused',player:{}},true,['snapshot','destroy','logout-return:hero']],
 ['party',{state:'playing',player:{}},false,['snapshot','settle']],
 ['story',{state:'paused',story:true,player:{}},false,['snapshot','settle']],
 ['tower suspend',{state:'paused',endless:{},player:{}},false,['suspend']],
 ['tower floors',{state:'paused',endless:{floors:true},player:{}},false,['settle']],
 ['tower resumed',{state:'paused',endless:{},player:{}},false,['settle']],
]) test('Generated quit route preserves '+mode,()=>{
 const calls=[],button={};const c=vm.createContext({document:{getElementById:()=>button},ve:()=>{},X:game,Qt:!!game.endless,mh:mode==='tower resumed',Ht:{id:'hero'},Ts:()=>{calls.push('snapshot');return canSave},ll:()=>calls.push('destroy'),Ac:()=>calls.push('settle'),UV:()=>calls.push('suspend'),localReturnAfterQuit:id=>calls.push('logout-return:'+id)});
 vm.runInContext(built.slice(begin,end),c);button.onclick();assert.deepEqual(calls,expected);
});
