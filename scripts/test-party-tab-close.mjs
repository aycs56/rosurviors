import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../client/build/main-BhDiOjbR.js',import.meta.url),'utf8');
const start=source.indexOf('function O1()'),end=source.indexOf('var kV=',start);
const ttl=Number(source.match(/,bV=([\d.e]+);function O1/)[1]);
function fixture(saved={},legacy=null,now=Date.now()){
 let meta=structuredClone(saved);const tab=new Map(legacy?[['trip',JSON.stringify(legacy)]]:[]);
 const c=vm.createContext({se:{id:1},Tt:()=>false,Wt:()=>meta,Ua:(_id,m)=>{meta=m},_v:'trip',bV:ttl,
  sessionStorage:{getItem:k=>tab.get(k)??null,setItem:(k,v)=>tab.set(k,v),removeItem:k=>tab.delete(k)},Date:{now:()=>now}});
 vm.runInContext(source.slice(start,end),c);return{c,tab,meta:()=>structuredClone(meta),setMeta:m=>meta=m};
}
test('party trip and checkpoint survive real tab storage destruction through account vault metadata',()=>{
 const f=fixture();f.c.vV('hero',{stage:'prontera',gk:'owned-group'});f.c.wV('hero',{time:12,level:3});
 const reopened=fixture(f.meta());const result=reopened.c.y3('hero');assert.ok(result);assert.equal(result.trip.gk,'owned-group');assert.equal(result.snap.level,3);assert.equal(result.snap.time,12);
});
test('stay in town and expiration persist the clear marker, including an old tab mirror',()=>{
 const old={char:'hero',trip:{stage:'prontera'},seen:Date.now()};const f=fixture({},old);assert.ok(f.c.y3('hero'));f.c.Hf();assert.equal(fixture(f.meta(),old).c.y3('hero'),null);
 const expired=fixture({partyResume:{...old,seen:Date.now()-60001}},old);assert.equal(expired.c.y3('hero'),null);assert.equal(expired.meta().partyResume,null);
});
test('account metadata and selected character scope remain separate',()=>{
 const f=fixture();f.c.vV('hero-a',{stage:'prontera'});const accountA=f.meta();f.c.se={id:2};f.setMeta({partyResume:null});assert.equal(f.c.O1(),null);assert.equal(f.c.y3('hero-b'),null);
 f.c.se={id:1};f.setMeta(accountA);assert.ok(f.c.y3('hero-a'));assert.equal(f.c.y3('hero-b'),null);
});
test('stored trip and returned checkpoint keep the original JSON snapshot isolation',()=>{
 const f=fixture(),trip={stage:'prontera'};f.c.vV('hero',trip);trip.stage='sewer';assert.equal(f.c.O1().trip.stage,'prontera');
 const copy=f.c.O1();copy.trip.stage='geffen';assert.equal(f.c.O1().trip.stage,'prontera');
});
test('original60s expiry keeps59999/60000ms and clears60001ms',()=>{
 assert.equal(ttl,60000);const now=1700000000000;
 for(const age of [59999,60000,60001]){const f=fixture({partyResume:{char:'hero',trip:{stage:'prontera'},seen:now-age}},null,now);assert.equal(!!f.c.y3('hero'),age<=ttl);}
});
