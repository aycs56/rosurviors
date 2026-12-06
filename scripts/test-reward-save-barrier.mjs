import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const src=readFileSync(new URL('../client/build/main-BhDiOjbR.js',import.meta.url),'utf8');
function fixture(name){
 const calls=[];let clean=false;const session={id:1,name:'QA'};
 const c=vm.createContext({se:session,Xw:false,Ys:async()=>calls.push('save'),K4:()=>clean,d:s=>s,
  et:async()=>{calls.push('request');return{rev:2,doc:{},trade:{},pending:[],name:'QA'};},
  Qo:()=>calls.push('replace'),Wt:()=>({rev:1}),Wc:()=>({'account.v1':'{}'}),localFlushGroupCheckpoints:async()=>{},Ww:()=>{},
  Fb:false,Yi:null,ni:null,Ot:class extends Error{},Zs:e=>e.message});
 const start=src.indexOf('async function '+name+'(');
 const end=src.indexOf(name==='ml'?'let Ob=':name==='vB'?'async function an(':'async function oT(',start);
 vm.runInContext(src.slice(start,end),c);
 return{c,calls,setClean:v=>clean=v};
}
for(const name of ['vB','an','ml']){
 test(name+' preserves unsaved state and resumes once saved',async()=>{
  const {c,calls,setClean}=fixture(name);
  await c[name]('qa-group').catch(()=>{});assert.ok(calls.includes('save'));assert.ok(!calls.includes('request'));assert.ok(!calls.includes('replace'));
  setClean(true);calls.length=0;await c[name]('qa-group');assert.ok(calls.includes('request'));assert.ok(calls.includes('replace'));
 });
 test(name+' stops when session changes while saving',async()=>{
  const {c,calls,setClean}=fixture(name);c.Ys=async()=>{c.se={id:2};setClean(true);};
  await c[name]('qa-group').catch(()=>{});assert.ok(!calls.includes('request'));assert.ok(!calls.includes('replace'));
 });
 test(name+' does not overwrite a locked unsaved tab',async()=>{
  const {c,calls}=fixture(name);c.Xw=true;
  await c[name]('qa-group').catch(()=>{});assert.ok(!calls.includes('request'));assert.ok(!calls.includes('replace'));
 });
}
test('ml captures the session before checkpoint flushing',async()=>{
 const {c,calls}=fixture('ml');c.localFlushGroupCheckpoints=async()=>{c.se={id:2};};
 await c.ml();assert.ok(!calls.includes('request'));assert.ok(!calls.includes('replace'));
});
test('ml bootstrap with no local account still loads the authoritative account',async()=>{
 const {c,calls}=fixture('ml');c.Wc=()=>({});await c.ml();assert.ok(calls.includes('request'));assert.ok(calls.includes('replace'));
});
