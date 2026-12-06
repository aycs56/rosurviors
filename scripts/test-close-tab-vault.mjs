import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../client/build/main-BhDiOjbR.js',import.meta.url),'utf8');
const flush=()=>new Promise(setImmediate);
function fixture(){
 const jobs=[],encryptions=[],stored=[];let doc={points:1};
 const c=vm.createContext({se:{id:7,token:'owned'},Ji:{rev:1,sent:''},Tt:()=>false,Wc:()=>doc,
  queueMicrotask:f=>jobs.push(f),window:{setTimeout:f=>{jobs.push(f);return 1}},
  TextEncoder,YC:async()=>({}),Bb:id=>'sync.'+id,Fx:b=>Buffer.from(b).toString('base64'),
  Fc:(key,value)=>stored.push({key,value}),crypto:{getRandomValues:a=>a,
   subtle:{encrypt:(_algorithm,_key,data)=>new Promise(resolve=>encryptions.push({data,resolve}))}}});
 const start=source.indexOf('let wu=0;'),end=source.indexOf('async function QC(',start);
 vm.runInContext(source.slice(start,end),c);
 return{c,jobs,encryptions,stored,setDoc:value=>doc=value};
}
test('local changes begin encrypted persistence within the current task, without250ms timer',async()=>{
 const f=fixture();f.c.window.setTimeout=()=>{throw Error('debounced past close')};
 f.c.JC();f.setDoc({points:2});f.c.JC();assert.equal(f.jobs.length,1);f.jobs.shift()();await flush();
 assert.equal(f.encryptions.length,1);f.encryptions[0].resolve(f.encryptions[0].data);await flush();assert.equal(f.stored.length,1);
 assert.equal(JSON.parse(Buffer.from(f.stored[0].value.split('.')[1],'base64').toString()).doc.points,2);
});
test('an older encryption finishing last cannot overwrite the newest snapshot',async()=>{
 const f=fixture();const older=f.c.Kw();await flush();f.setDoc({points:2});const newer=f.c.Kw();await flush();
 f.encryptions[1].resolve(f.encryptions[1].data);await newer;
 f.encryptions[0].resolve(f.encryptions[0].data);await older;
 assert.equal(f.stored.length,1);const text=Buffer.from(f.stored[0].value.split('.')[1],'base64').toString();assert.equal(JSON.parse(text).doc.points,2);
});
test('a departed account cannot write its old encrypted snapshot',async()=>{
 const f=fixture();const writing=f.c.Kw();await flush();f.c.se={id:8,token:'other'};f.encryptions[0].resolve(f.encryptions[0].data);await writing;assert.equal(f.stored.length,0);
});
