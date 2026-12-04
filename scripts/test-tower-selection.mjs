// Regression: configuring a tower loadout is allowed before entry eligibility.
import './native-host.mjs';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {pathToFileURL} from 'node:url';
process.on('uncaughtException',e=>{console.error(e.message);console.error(e.stack?.split('\n').filter(s=>s.length<400).slice(1,9).join('\n'));process.exit(1)});
const root=resolve('.'),work=resolve(process.env.TOWER_SELECTION_REPORT_ROOT||'var/tower-selection-repro');mkdirSync(work,{recursive:true});
const engine=resolve(process.env.COFFEE_ENGINE_PATH||'native-engine.mjs');
const source=readFileSync(engine,'utf8').replaceAll('from"./client/build/','from"'+pathToFileURL(resolve(dirname(engine),'client/build')).href+'/');
writeFileSync(resolve(work,'engine.mjs'),source+'\nexport const selectionQA={RI,ng,Fu,Wc,js,io,hg,zE,NE,Bc,we,It,Ps,Au,Ae,Ao,Eh,tg,G5};');
const mod=await import(pathToFileURL(resolve(work,'engine.mjs'))),p=mod.selectionQA;
const shared=await import(pathToFileURL(resolve(dirname(engine),'client/build/soul_linker-B1Cg7XXW.js')));
function fixture(job,branch=null){
 p.ng(1);p.Fu({});const c={...p.RI(job.id,false),id:'selection-'+job.id,name:'Selection QA',job:job.id,slot:0,level:40,jobLevel:35,starterGiven:true,
  look:{gender:'m',hair:1,hairColor:0,cloth:0},mvpsDefeated:[],record:{runs:0,wins:0,totalKills:0,bestTime:0,bestLevel:0,bestKills:0,totalTime:0},endless:{reached:1,best:0,earned:0,spent:0,ups:{},skills:[]}};
 if(branch!==null){
  const nodes=Object.values(shared.d).filter(t=>t.job===job.id&&t.branch===branch&&t.id!=='acolyte.2.ruwach_cd').sort((a,b)=>a.row-b.row),ranks={};
  for(let n=0;n<35;n++){
   // Reach the capstone using legal points, with only the pictured fixed skill.
   const target=nodes.find(t=>t.id==='acolyte.2.light_strike'&&shared.w(t,job.id,35,ranks,branch));
   const prerequisite=nodes.find(t=>t.id==='acolyte.2.blessed_hand'&&shared.w(t,job.id,35,ranks,branch));
   const next=target??prerequisite??nodes.find(t=>shared.w(t,job.id,35,ranks,branch));if(!next)break;
   ranks[next.id]=(ranks[next.id]??0)+1;if(target)break;
  }
  assert.ok(shared.co(ranks));c.talents=ranks;c.spec=branch;
 }
 let doc={'characters.v1':JSON.stringify([c]),'account.v1':JSON.stringify({inventory:[],materials:{},cards:{},kafra:0,unlocks:[]})};p.Fu(doc);
 const gear=Object.values(p.Ae).find(item=>item.slot==='weapon'&&item.starter&&p.Ao(c,item));
 if(gear){const a=JSON.parse(doc['account.v1']),item={...p.Eh(gear.id,p.tg(gear.id,0)),quality:0,affixes:[],owner:c.id};a.inventory=[item];doc['account.v1']=JSON.stringify(a);p.Fu(doc);const active=p.js()[0];p.G5(active,item.uid);p.io(active);}
 return p.Wc();
}
const docs={},cases=[];
for(const job of [...shared.J,...shared.c])for(const branch of job.rank===2?[0,1,2]:[null]){const key=job.id+(branch===null?'':':'+branch);docs[key]=fixture(job,branch);cases.push({job,key});}
const acolyte=shared.J.find(j=>j.id==='acolyte');docs.acolyte_fixed=fixture(acolyte,2);cases.unshift({job:acolyte,key:'acolyte_fixed'});
p.Fu(docs.acolyte_fixed);assert.deepEqual(p.hg(p.js()[0]).starts.map(s=>s.skill),['holy_smite']);
writeFileSync(resolve(work,'docs.json'),JSON.stringify(docs,null,2));
if(process.env.TOWER_SELECTION_FIXTURES){console.log(JSON.stringify({fixtures:cases.length,acolyteFixed:p.hg(p.js()[0]).starts}));process.exit(0);}
const rows=[];
for(const {job,key} of cases){
 const doc=structuredClone(docs[key]);p.ng(1);p.Fu(doc);const c=p.js()[0],loadout=p.hg(c),eligible=job.rank===2,cap=eligible?5:4;
 assert.equal(p.Au(c),eligible);assert.equal(p.NE(p.Bc(c).rank),cap);
 const fixed=loadout.starts.map(w=>w.skill).filter(id=>p.we[id]?.create);
 const available=p.zE(p.Bc(c).id,loadout.learned).filter(({id})=>!fixed.includes(id)&&(!p.we[id].needsShield||loadout.shield)&&(!p.we[id].weapons||p.we[id].weapons.includes(loadout.weapon?.wtype??''))).map(w=>w.id);
 assert.ok(available.length>0);
 const chosen=available.slice(0,cap-fixed.length);
 const selected=mod.nativeTransaction(doc,{op:'towerSkills',char:c.id,skills:chosen});
 assert.deepEqual(selected.progress.skills,chosen);assert.equal(mod.nativeTowerInfo(selected.doc,c.id).eligible,eligible,'Selecting skills must not change entry eligibility');
 const reloaded=mod.nativeTowerInfo(JSON.parse(JSON.stringify(selected.doc)),c.id);assert.deepEqual(reloaded.progress.skills,chosen);
 const removed=mod.nativeTransaction(selected.doc,{op:'towerSkills',char:c.id,skills:chosen.slice(1)});assert.deepEqual(removed.progress.skills,chosen.slice(1));
 // Enough currency/points makes the first-job eligibility gate observable.
 if(!eligible){
  const funded=structuredClone(doc),char=JSON.parse(funded['characters.v1'])[0],account=JSON.parse(funded['account.v1']);
  char.endless.earned=100;account.kafra=10000;funded['characters.v1']=JSON.stringify([char]);funded['account.v1']=JSON.stringify(account);
  assert.throws(()=>mod.nativeTransaction(funded,{op:'towerUpgrade',char:c.id,id:'hp'}),/missing/);
  assert.throws(()=>mod.nativeTransaction(funded,{op:'towerReset',char:c.id}),/missing/);
 }
 assert.throws(()=>mod.nativeTransaction(doc,{op:'towerUpgrade',char:c.id,id:'hp'}));
 assert.throws(()=>mod.nativeTransaction(doc,{op:'towerReset',char:c.id}));
 assert.throws(()=>mod.nativeTransaction(doc,{op:'towerSkills',char:c.id,skills:['invalid_skill']}));
 assert.throws(()=>mod.nativeTransaction(doc,{op:'towerSkills',char:c.id,skills:[chosen[0],chosen[0]]}));
 if(fixed.length)assert.throws(()=>mod.nativeTransaction(doc,{op:'towerSkills',char:c.id,skills:[fixed[0]]}));
 if(available.length>cap-fixed.length)assert.throws(()=>mod.nativeTransaction(doc,{op:'towerSkills',char:c.id,skills:available.slice(0,cap-fixed.length+1)}));
 assert.throws(()=>mod.nativeTransaction(doc,{op:'towerSkills',char:'nonexistent',skills:[]}));
 const learnedSelected=available.filter(id=>loadout.learned.includes(id));
 for(const skill of learnedSelected)assert.deepEqual(mod.nativeTransaction(doc,{op:'towerSkills',char:c.id,skills:[skill]}).progress.skills,[skill]);
 // A selectable-looking second-job skill still requires its actual talent.
 const unlearned=Object.values(shared.d).filter(t=>t.job===job.id).map(t=>t.learn).filter(id=>typeof id==='string'&&!loadout.learned.includes(id)&&!fixed.includes(id));
 for(const skill of new Set(unlearned))assert.throws(()=>mod.nativeTransaction(doc,{op:'towerSkills',char:c.id,skills:[skill]}));
 rows.push({job:job.id,key,slots:cap,fixed,selected:chosen,learnedSelected,unlearnedRejected:[...new Set(unlearned)],entryEligible:eligible});
}
writeFileSync(resolve(work,'selection.json'),JSON.stringify(rows,null,2));console.log(JSON.stringify({builds:rows.length,passed:true}));process.exit(0);
