// Exercise the preserved settlement functions, not hand-authored save shapes.
import './native-host.mjs';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {pathToFileURL} from 'node:url';
const engine=resolve(process.env.COFFEE_ENGINE_PATH||'native-engine.mjs');
const work=resolve('var/run-settlement-test');mkdirSync(work,{recursive:true});
const build=resolve(dirname(engine),'client/build');
let source=readFileSync(engine,'utf8').replaceAll('from"./client/build/','from"'+pathToFileURL(build).href+'/');
source+='\nexport const settlementQA={RI,ng,Fu,Wc,js,qw,q3,$w,St,TE,Xe,qi,og,Iu,Ek,NS};\n';
writeFileSync(resolve(work,'engine.mjs'),source);
const {settlementQA:p}=await import(pathToFileURL(resolve(work,'engine.mjs')));
const char={...p.RI('mage',false),id:'settlement-qa',name:'Settlement QA',job:'mage',slot:0,
  starterGiven:true,level:12,jobLevel:20,look:{gender:'m',hair:1,hairColor:0,cloth:0},
  record:{runs:0,wins:0,totalKills:0,bestTime:0,bestLevel:0,bestKills:0,totalTime:0}};
const initial={'characters.v1':JSON.stringify([char]),'account.v1':JSON.stringify({inventory:[],materials:{},cards:{},kafra:0,unlocks:[]})};
p.ng(1);p.Fu(initial);const c=p.js()[0],before=p.Wc();
const reward=p.q3(c,'sunken_story')[0];assert.ok(reward);
// Logged-in story rewards are unidentified until the server saves them.
reward.affixes=[];reward.unid=true;p.$w(c,reward.id);
p.qw(c,{time:530,level:29,kills:1489,bossKills:2,mvps:['drake'],stage:'sunken_story',win:true,
  loot:[reward],cards:[],eggs:[],baseExp:100,jobExp:200,killsBy:{drake:1}});
const next=p.Wc(),gear=JSON.parse(next['account.v1']).inventory;
assert.equal(gear.length,1);assert.equal(gear[0].unid,true);
writeFileSync(resolve(work,'story-fixture.json'),JSON.stringify({before,next,char:char.id,reward:reward.id}));
const stories=[];
for(const stage of Object.keys(p.St).filter(id=>p.St[id].story))for(const job of Object.keys(p.TE)){
  const character={...p.RI(job,false),...char,job,id:`qa-${job}-${stage}`};
  p.ng(1);p.Fu({...initial,'characters.v1':JSON.stringify([character])});
  const c=p.js()[0],before=p.Wc(),reward=p.q3(c,stage)[0];assert.ok(reward,`${stage}/${job}`);
  reward.affixes=[];reward.unid=true;if(p.St[stage].jobWeapon)p.$w(c,reward.id);
  p.qw(c,{time:p.St[stage].runLength,level:29,kills:10,bossKills:1,mvps:[p.St[stage].bosses.at(-1).id],stage,win:true,loot:[reward],cards:[],eggs:[],baseExp:0,jobExp:0});
  stories.push({stage,job,char:c.id,before,next:p.Wc(),reward:reward.id});
}
const stages=Object.fromEntries(Object.entries(p.St).filter(([id])=>id!=='endless').map(([id,s])=>{
  const mobs=[...new Set([...s.waves?.flatMap(w=>w.pool)??[],...s.bosses.map(b=>b.id)])];
  return [id,{mobs,gear:mobs.filter(m=>(p.qi[m]??[]).some(x=>!p.Iu(x.id))),cards:mobs.filter(m=>p.og[m]),story:!!s.story}];
}));
writeFileSync(resolve(work,'all-stage-fixture.json'),JSON.stringify({stories,stages}));
console.log('Preserved story -> shared inventory fixture generated');
process.exit(0);
