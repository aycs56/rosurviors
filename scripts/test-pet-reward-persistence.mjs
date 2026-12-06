import './native-host.mjs';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const {nativeTransaction:tx}=await import('../native-engine.mjs');
const fixture=JSON.parse(readFileSync('var/run-settlement-test/story-fixture.json','utf8')).before;
const doc={...fixture,'pets.v1':JSON.stringify({pets:{}})};
const char=JSON.parse(doc['characters.v1'])[0];
const rates={version:0,values:JSON.parse(readFileSync('probability-defaults.json','utf8')).values};
const run={character_id:char.id,stage:'prontera',request:{mult:1,speed:1},cap:{mob:4,card:4,boss:{}},probabilities:rates};
const original=Math.random;
try{
 Math.random=()=>0;
 const first=tx(doc,{op:'loot',kills:{poring:1},dr:{},secs:1},run);
 assert.equal(first.granted.eggs.length,1);
 assert.ok(JSON.parse(first.doc['pets.v1']).pets.poring);
 const second=tx(first.doc,{op:'loot',kills:{poring:1},dr:{},secs:1},run);
 assert.deepEqual(second.granted.eggs,[]);
 const owned={...first.doc,'pets.v1':JSON.stringify({pets:{poring:{intimacy:1000,at:1,acc:true}}})};
 const granted=tx(owned,{op:'groupGrant'},{...run,id:'qa-run',group_award:[{kind:'egg',ref:first.granted.eggs[0]}]});
 assert.deepEqual(granted.granted.eggs,[]);
 assert.deepEqual(JSON.parse(granted.doc['pets.v1']).pets.poring,{intimacy:1000,at:1,acc:true});
 console.log(JSON.stringify({ok:true,checks:['solo egg persists','owned pet excluded from repeated drops','group claim rechecks current ownership','existing intimacy and accessory preserved']}));
}finally{Math.random=original;}
process.exit(0);
