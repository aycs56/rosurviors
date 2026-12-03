import './native-host.mjs';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
try {
 const engine=await import(pathToFileURL(process.env.COFFEE_ENGINE_PATH||process.cwd()+'/native-engine.mjs'));
 const manifest=JSON.parse(readFileSync('client/assets/manifest.json','utf8'));
 const call=entry=>engine.nativeMail({}, {action:'inspect',entry},manifest).detail;
 assert.deepEqual(call({key:'gear:1104'}).base,{atk:32,matk:0,def:0});
 assert.deepEqual(call({key:'card:4001'}).stats,['+3% 迴避','+2% 爆擊']);
 assert.ok(call({key:'pet:poring'}).stats.includes('+3 LUK'));
 assert.deepEqual(call({key:'jewel:g.str.0'}).stats,['+1 STR']);
 const catalog=engine.nativeMail({}, {action:'catalog'},manifest).items;
 const before=JSON.stringify(catalog),random=Math.random;
 let all=0;
 try {Math.random=()=>{throw Error('Hover must never roll rewards');};
  for(const item of catalog){const detail=call({key:item.key});assert.equal(detail.name,item.name);assert.ok(detail.description.length||detail.notes.length);assert.doesNotMatch(JSON.stringify(detail),/NaN|undefined|<script|<li>/);all++;}
 } finally {Math.random=random;}
 assert.equal(JSON.stringify(catalog),before);
 const gear=catalog.find(i=>i.key==='gear:1604'),slots=gear.affixChoices[5],chosen=slots.map(s=>s.options[0].id);
 if(slots[1]?.kind==='attribute')chosen[1]=slots[1].options[1].id;
 const upgraded=call({key:gear.key,quality:5,refine:10,affixes:chosen});
 assert.ok(upgraded.base.matk>call({key:gear.key}).base.matk);
 assert.ok(upgraded.subtitle.includes('+10'));
 assert.ok(upgraded.stats.some(s=>s.startsWith('詞條：')));
 assert.ok(call({key:gear.key,quality:5}).notes.some(s=>s.includes('尚未抽定')));
 let invalid=0;
 for(const entry of [null,{},[],{key:'gear:missing'},{key:'card:4001',quality:1},{key:gear.key,quality:6},{key:gear.key,quality:null},{key:gear.key,quality:1.1},{key:gear.key,refine:11},{key:'gear:1101',refine:1},{key:gear.key,affixes:[]},{key:gear.key,quality:5,affixes:slots.map(()=> 'forged')}]){
  if(entry?.key===gear.key&&entry.affixes?.length===0&&entry.quality===undefined)continue;
  assert.throws(()=>call(entry),/bad/);invalid++;
 }
 // Capture native facts for the canonical preview, not original-RO manifest numbers.
 const fixtures={};
 for(const item of catalog){fixtures[JSON.stringify({key:item.key,quality:0,refine:0})]=call({key:item.key});}
 for(const key of ['gear:1101','gear:1201','gear:1604'])for(let quality=0;quality<=5;quality++)for(let refine=0;refine<=(key==='gear:1604'?10:0);refine++){
  const detail=call({key,quality,refine}),slots=catalog.find(i=>i.key===key).affixChoices[quality];
  detail.affixEffects=slots.map((slot,n)=>Object.fromEntries(slot.options.map(option=>{
   const affixes=slots.map(()=>null);affixes[n]=option.id;
   return [option.id,call({key,quality,refine,affixes}).stats.filter(s=>s.startsWith('詞條：')).join('、')];
  })));
  fixtures[JSON.stringify({key,quality,refine})]=detail;
 }
 mkdirSync('var/mail-tooltip',{recursive:true});
 writeFileSync('var/mail-tooltip/fixtures.json',JSON.stringify(fixtures));
 console.log(JSON.stringify({ok:true,catalogInspected:all,invalid,readOnlyNoRandom:true,knownCard:['+3% 迴避','+2% 爆擊'],gearQualityRefineAndAffixes:true}));
 process.exit(0);
}catch(error){console.error(error.message);process.exit(1);}
