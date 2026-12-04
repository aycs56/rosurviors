// Each case starts the real ledger cold; tower/mail warm-up must not hide this bug.
import './native-host.mjs';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {pathToFileURL} from 'node:url';
const root=resolve('.'),work=resolve('var/tower-selection-live-repro');mkdirSync(work,{recursive:true});
const engine=resolve(process.env.COFFEE_ENGINE_PATH||'native-engine.mjs');
const shared=await import(pathToFileURL(resolve(dirname(engine),'client/build/soul_linker-B1Cg7XXW.js')));
function fixture(job,kind,equipped=true){
 const c={id:'loadout-'+job,name:'Loadout QA',job,slot:0,level:16,exp:0,jobLevel:34,jobExp:0,levelRules:5,starterGiven:true,
  look:{gender:'m',hair:1,hairColor:0,cloth:0},stats:{str:1,agi:1,vit:1,int:1,dex:1,luk:1},talents:{},equipped:equipped?{armor:'qa-armor'}:{},mvpsDefeated:[],
  record:{runs:0,wins:0,totalKills:0,bestTime:0,bestLevel:0,bestKills:0,totalTime:0},endless:{reached:1,best:0,earned:0,spent:0,ups:{},skills:[]}};
 const item={uid:'qa-armor',itemId:2301,quality:4,ilvl:1,tier:1,refine:0,cards:[],owner:c.id,affixes:[{stat:kind,value:.1,...kind==='skill'?{skill:'holy_light'}:{}}]};
 return {'characters.v1':JSON.stringify([c]),'account.v1':JSON.stringify({inventory:[item],materials:{},cards:{},kafra:0,unlocks:[]})};
}
const rows=[],fixtures={};
const cases=process.env.LEDGER_LOADOUT_RED?[{job:'acolyte',kind:'skill',equipped:true}]:[
 ...[...shared.J,...shared.c].flatMap(j=>['skill','basic'].map(kind=>({job:j.id,kind,equipped:true}))),
 {job:'acolyte',kind:'skill',equipped:false},
];
for(const row of cases){
 const doc=fixture(row.job,row.kind,row.equipped),skills=row.job==='acolyte'?['heal']:[];
 fixtures[row.job+':'+row.kind+':'+row.equipped]=doc;
 const result=spawnSync(process.execPath,[resolve(process.env.COFFEE_LEDGER_PATH||'scripts/native-ledger.mjs')],{input:JSON.stringify({doc,body:{op:'towerSkills',char:'loadout-'+row.job,skills}}),encoding:'utf8',timeout:20000,windowsHide:true,env:{...process.env,COFFEE_ENGINE_PATH:engine}});
 let reply;try{reply=JSON.parse(result.stdout)}catch{}
 rows.push({...row,exit:result.status,error:result.stderr,skills:reply?.progress?.skills});
 if(result.status!==0){writeFileSync(resolve(work,'ledger-red.json'),JSON.stringify(rows,null,2));assert.fail(`${row.job}/${row.kind}: cold ledger exited ${result.status}: ${result.stderr}`);}
 assert.deepEqual(reply.progress.skills,skills);
 assert.deepEqual(JSON.parse(reply.doc['account.v1']).inventory[0].affixes,JSON.parse(doc['account.v1']).inventory[0].affixes,'Selection preserves original affix values');
}
writeFileSync(resolve(work,'ledger-loadout.json'),JSON.stringify(rows,null,2));
writeFileSync(resolve(work,'synthetic-docs.json'),JSON.stringify(fixtures,null,2));
console.log(JSON.stringify({coldLedgerCases:rows.length,jobs:23,passed:true}));process.exit(0);
