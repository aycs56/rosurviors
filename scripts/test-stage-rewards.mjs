import './native-host.mjs';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const {nativeTransaction:tx,settlementQA:p}=await import('../var/run-settlement-test/engine.mjs');
const doc=JSON.parse(readFileSync('var/run-settlement-test/story-fixture.json')).before;
const run={character_id:'settlement-qa',stage:'prontera',request:{mult:1,speed:1},cap:{mob:4,card:4,boss:{}}};
const request={op:'loot',kills:{poring:1},dr:{}};
const original=Math.random;
try{
  Math.random=()=>0;
  const first=tx(doc,request,run);assert.equal(first.granted.eggs.length,1,'online kill can grant its pet egg');
  assert.ok(JSON.parse(first.doc['pets.v1']).pets.poring);
  assert.equal(tx(first.doc,request,run).granted.eggs.length,0,'owned pets are not awarded again');
  for(const stage of ['sunken_story','prt_castle','louyang'])assert.equal(tx(doc,request,{...run,stage}).granted.eggs.length,0,stage);
  Math.random=()=>0.000075;
  assert.equal(tx(doc,request,run).granted.eggs.length,1);
  assert.equal(tx(doc,request,{...run,request:{mult:1,speed:2}}).granted.eggs.length,0,'pace divides egg chance');
  Math.random=()=>0.9;
  assert.equal(tx(doc,request,run).granted.eggs.length,0,'no guaranteed egg');
  for(const roll of [.1,.975,.99])for(const disc of [0,3,10])for(const mask of [0,1,2,4,8,15]){
    Math.random=()=>roll;
    const stage='geffen',count=[1,2,4,8].filter(b=>mask&b).length;
    const got=tx(doc,{...request,disc,dr:{poring:[1,0]}},{...run,stage,request:{...run.request,t3:mask}}).granted.gear[0].quality;
    assert.equal(got,p.Ek(roll,p.NS,0,disc,false,count,true),`quality roll=${roll},disc=${disc},mask=${mask}`);
  }
  for(const disc of [-1,Infinity,NaN,'1'])assert.throws(()=>tx(doc,{...request,disc},run));
  console.log('Egg grant, ownership, stage exclusions and chance boundaries: passed');
}finally{Math.random=original;}
process.exit(0);
