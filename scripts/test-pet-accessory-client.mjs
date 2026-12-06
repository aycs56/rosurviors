import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
const source=readFileSync(new URL('../client/build/main-BhDiOjbR.js',import.meta.url),'utf8');
function fixture(){
 let saved=false,flushes=0,purchases=0,balance=1000;
 const c=vm.createContext({se:{id:1},Xw:false,en:()=>true,K4:()=>saved,Ys:async()=>{flushes++;saved=true;},
  Ho:()=>balance,Wn:200,N_:()=>{purchases++;return purchases===1;},Lw:n=>balance+=n});
 const start=source.indexOf('let localPetPurchaseBusy=');
 assert.ok(start>=0,'generated client must contain guarded purchase helper');
 vm.runInContext(source.slice(start,source.indexOf('// End pet accessory purchase',start)),c);
 return {c,read:()=>({flushes,purchases,balance}),setSaved:v=>saved=v};
}
test('flushes current pet eligibility and charges once',async()=>{
 const {c,read}=fixture();assert.equal(await c.localBuyPetAccessory('rocker'),true);
 assert.deepEqual(read(),{flushes:1,purchases:1,balance:800});
});
test('failed flush, locked tab, and switched account cannot purchase',async()=>{
 for(const kind of ['failed','locked','switched']){
  const {c,read}=fixture();c.Ys=async()=>{if(kind==='locked')c.Xw=true;if(kind==='switched')c.se={id:2};};
  await assert.rejects(c.localBuyPetAccessory('rocker'));assert.equal(read().purchases,0);
 }
});
test('in-flight older snapshot gets one bounded second flush',async()=>{
 const {c,read,setSaved}=fixture();let n=0;c.Ys=async()=>{setSaved(++n===2);};
 assert.equal(await c.localBuyPetAccessory('rocker'),true);assert.equal(n,2);assert.equal(read().balance,800);
});
test('rapid duplicate clicks and eligibility changes cannot double-charge',async()=>{
 const {c,read,setSaved}=fixture();let release;c.Ys=()=>new Promise(r=>release=()=>{setSaved(true);r();});
 const first=c.localBuyPetAccessory('rocker');assert.equal(await c.localBuyPetAccessory('rocker'),false);
 release();assert.equal(await first,true);assert.equal(read().purchases,1);
 c.Ys=async()=>{};c.Ho=()=>0;assert.equal(await c.localBuyPetAccessory('rocker'),false);assert.equal(read().purchases,1);
});
test('offline path keeps local purchase behavior',async()=>{
 const {c,read}=fixture();c.en=()=>false;await c.localBuyPetAccessory('rocker');assert.equal(read().flushes,0);assert.equal(read().balance,800);
});
