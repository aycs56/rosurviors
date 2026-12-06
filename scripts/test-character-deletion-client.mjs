import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
const source=readFileSync(new URL('../client/build/main-BhDiOjbR.js',import.meta.url),'utf8');
test('deletion unequips protected gear and returns starter socket cards before saving',()=>{
 const starter={uid:'starter',itemId:1101,owner:'deleted',cards:[4001,null]},
  gear={uid:'earned',itemId:9999,quality:4,affixes:[{id:'test'}],cards:[4002]},
  protectedOwned={uid:'protected-owned',itemId:9999,owner:'deleted',cards:[]};
 let account={inventory:[starter,gear,protectedOwned],cards:{4001:2}};
 let chars=[{id:'deleted',equipped:{weapon:'starter',armor:'earned'}},{id:'retained',equipped:{}}];
 const removed=chars[0];let saved=false;
 const ctx=vm.createContext({Pt:()=>account,Tn:()=>chars,Ae:{1101:{starter:true},9999:{}},
  Yo:value=>{assert.deepEqual(Object.keys(removed.equipped),[]);account=value;saved=true;},
  ed:value=>{assert.ok(saved);chars=value;},DL:()=>{},BB:()=>{}});
 vm.runInContext(source.slice(source.indexOf('function XI('),source.indexOf('function YI(')),ctx);
 ctx.XI('deleted');
 assert.deepEqual(account.inventory,[gear,protectedOwned]);
 assert.equal(account.cards[4001],3);
 assert.deepEqual(gear.cards,[4002]);
 assert.deepEqual(chars.map(c=>c.id),['retained']);
});
