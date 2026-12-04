import './native-host.mjs';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
try {
  let engine;
  if(process.argv.includes('--source')){
    const dir=new URL('../var/mail-rules-test/',import.meta.url);mkdirSync(dir,{recursive:true});
    let source=readFileSync(new URL('../native-engine.mjs',import.meta.url),'utf8');
    source=source.slice(0,source.lastIndexOf('export function nativeMail'))+readFileSync(new URL('./mail-rules.js',import.meta.url),'utf8');
    if(!source.includes('data-cosmetic="${id}"')){
      const patch=spawnSync('python',['-X','utf8','-c',"import runpy,sys;print(runpy.run_path('scripts/prepare-mail-client.py')['patch_main'](sys.stdin.read()))"],{cwd:new URL('../',import.meta.url),input:source,encoding:'utf8',maxBuffer:20*1024*1024});
      assert.equal(patch.status,0,patch.stderr);source=patch.stdout;
    }
    source=source.replaceAll('from"./client/build/','from"../../client/build/');
    let shared=readFileSync(new URL('../client/build/soul_linker-B1Cg7XXW.js',import.meta.url),'utf8');
    if(!shared.includes('export function localMailAffixSlots'))shared+='\n'+readFileSync(new URL('./mail-affixes.js',import.meta.url),'utf8');
    shared=shared.replaceAll('from"./','from"../../client/build/');
    writeFileSync(new URL('shared.mjs',dir),shared);
    source=source.replaceAll('from"../../client/build/soul_linker-B1Cg7XXW.js"','from"./shared.mjs"');
    source=source.replaceAll('from"./soul_linker-B1Cg7XXW.js"','from"./shared.mjs"');
    source+='\nexport {M9 as renderMail,$9 as mailClaimSummary};';
    writeFileSync(new URL('engine.mjs',dir),source);
    engine=await import(new URL('engine.mjs',dir));
  }else engine=await import(process.env.COFFEE_ENGINE_PATH?pathToFileURL(process.env.COFFEE_ENGINE_PATH).href:'../native-engine.mjs');
  assert.equal(typeof engine.nativeMail,'function','Server-only mail rules are missing');
  const manifest=JSON.parse(readFileSync(new URL('../client/assets/manifest.json',import.meta.url)));
  const call=(doc,request)=>engine.nativeMail(doc,request,manifest);
  const catalog=call({}, {action:'catalog'}).items;
  assert.ok(catalog.length>200);
  assert.ok(catalog.find(i=>i.key==='gear:1104'));
  assert.ok(catalog.find(i=>i.key==='ore:985'));
  assert.ok(catalog.find(i=>i.key==='pet:poring'));
  assert.ok(catalog.find(i=>i.key==='jewel:g.str.0'));
  const kp=catalog.find(i=>i.key==='currency:kafra');assert.equal(kp.category,'點數');assert.equal(kp.max,999999999);
  const points=call({}, {action:'compile',entries:[{key:kp.key,count:12345}]});
  assert.equal(points.attach.kafra,12345);assert.equal(points.selected[0].count,12345);
  assert.equal(points.attach.schema,'mail.v3','Older engines must fail closed instead of dropping unknown KP rewards');
  const funded={'account.v1':JSON.stringify({inventory:[],cards:{},materials:{},kafra:37,unlocks:[]})};
  assert.equal(JSON.parse(call(funded,{action:'grant',attach:points.attach}).doc['account.v1']).kafra,12382);
  for(const count of [0,-1,.5,'100',null,NaN,Infinity,1000000000]){
    assert.throws(()=>call({}, {action:'compile',entries:[{key:kp.key,count}]}),/bad/);
    assert.throws(()=>call(funded,{action:'grant',attach:{...points.attach,kafra:count}}),/bad/);
  }
  assert.throws(()=>call({}, {action:'compile',entries:[{key:kp.key,count:1},{key:kp.key,count:2}]}),/bad/);
  assert.throws(()=>call({}, {action:'compile',entries:[{key:kp.key,count:1,quality:1}]}),/bad/);
  const atLimit={'account.v1':JSON.stringify({inventory:[],cards:{},materials:{},kafra:1e15,unlocks:[]})};
  assert.throws(()=>call(atLimit,{action:'grant',attach:points.attach}),/mailFull/);
  if(engine.renderMail){assert.ok(engine.renderMail({attach:points.attach}).includes('12,345'));assert.ok(engine.mailClaimSummary({attach:points.attach}).includes('12,345'));}
  const cosmetics=catalog.filter(i=>i.key.startsWith('cosmetic:'));
  assert.equal(cosmetics.length,49,'All three cosmetic pools are available in mail');
  assert.equal(catalog.filter(i=>i.category==='扭蛋外觀').length,49,'The approved cosmetic filter must find every unlock');
  assert.equal(catalog.find(i=>i.key==='gear:2201').refinable,false);
  assert.equal(catalog.find(i=>i.key==='gear:1104').refinable,true);
  const weapon=catalog.find(i=>i.key==='gear:1104');
  assert.deepEqual(Object.values(weapon.affixChoices).map(s=>s.length),[0,1,2,4,5,5]);
  const frozen=call({}, {action:'compile',entries:[{key:'gear:1104',count:2,quality:4,refine:10,affixes:['str','agi','crit','hp','basic']},...cosmetics.slice(0,1).map(c=>({key:c.key,count:1}))]});
  assert.equal(frozen.attach.schema,'mail.v2');
  assert.equal(frozen.attach.gear[0].cards.length,4);
  assert.equal(frozen.selected[0].affixLabels[0].length,5);
  assert.equal(frozen.selected[0].quality,4);assert.equal(frozen.selected[0].refine,10);
  assert.deepEqual(frozen.attach.gear[0].affixes,[{stat:'str',value:1},{stat:'agi',value:1},{stat:'crit',value:.01},{stat:'hp',value:5},{stat:'basic',value:.05}]);
  if(engine.renderMail){
    const html=engine.renderMail({attach:frozen.attach});
    assert.ok(html.includes('data-cosmetic="'+cosmetics[0].id+'"'));
    assert.ok(html.includes(weapon.name));assert.ok(html.includes(cosmetics[0].name));assert.ok(html.includes('+10'));
    assert.ok(engine.mailClaimSummary({attach:frozen.attach}).includes(cosmetics[0].name));
  }
  const skill=call({}, {action:'compile',entries:[{key:'gear:1104',count:1,quality:5,affixes:['str','agi','crit','hp','skill:bash']}]}).attach.gear[0].affixes.at(-1);
  assert.equal(skill.skill,'bash');assert.ok(skill.value>=.1&&skill.value<=.2);
  assert.ok(Math.abs(Math.round(skill.value*100)-skill.value*100)<1e-9);
  assert.throws(()=>call({}, {action:'compile',entries:[{key:'gear:1104',count:1,quality:5,affixes:['str','agi','crit','hp','skill:arrow_shower']}]}),/bad/);
  for(let i=0;i<30;i++){
    const gear=call({}, {action:'compile',entries:[{key:'gear:1104',count:1,quality:3,affixes:[null,'str',null,null]}]}).attach.gear[0];
    assert.notEqual(gear.affixes[0].stat,'str');assert.equal(gear.affixes[1].stat,'str');
  }
  for(const extra of [{quality:6},{refine:11},{quality:1.5},{quality:null},{refine:-1},{affixes:['str']},{quality:3,affixes:['str','str','crit','hp']},{quality:2,affixes:['str','hp']},{quality:4,affixes:['str','agi','crit','hp','skill:fake']}])
    assert.throws(()=>call({}, {action:'compile',entries:[{key:'gear:1104',count:1,...extra}]}),/bad/);
  assert.throws(()=>call({}, {action:'compile',entries:[{key:'gear:2201',count:1,refine:1}]}),/bad/);
  assert.throws(()=>call({}, {action:'compile',entries:[{key:'ore:985',count:1,quality:0}]}),/bad/);
  const blank={'account.v1':JSON.stringify({inventory:[],cards:{},materials:{},kafra:0,unlocks:[]})};
  const frozenBefore=JSON.stringify(frozen.attach);
  const frozenFirst=call(blank,{action:'grant',attach:frozen.attach}).doc;
  const frozenOther=call(blank,{action:'grant',attach:frozen.attach}).doc;
  const frozenGear=[...JSON.parse(frozenFirst['account.v1']).inventory,...JSON.parse(frozenOther['account.v1']).inventory];
  assert.equal(new Set(frozenGear.map(g=>g.uid)).size,4);
  for(const g of frozenGear){const {uid,isNew,...actual}=g;assert.deepEqual(actual,frozen.attach.gear[0]);}
  assert.equal(JSON.stringify(frozen.attach),frozenBefore);
  assert.deepEqual(JSON.parse(call(frozenFirst,{action:'grant',entries:[]}).doc['account.v1']).inventory,
    JSON.parse(frozenFirst['account.v1']).inventory,'A later reload keeps the exact saved equipment');
  assert.throws(()=>call(blank,{action:'grant',attach:{...frozen.attach,schema:'mail.future'},entries:[]}),/bad/);
  const overflowing={'account.v1':JSON.stringify({inventory:[],cards:{},materials:{[22682]:1e15},kafra:0,unlocks:[]}),
    'cosmetics.v1':JSON.stringify({owned:[Number(cosmetics.find(c=>c.pool===0).id)],worn:{}})};
  const duplicate=call({}, {action:'compile',entries:[{key:cosmetics.find(c=>c.pool===0).key,count:1}]}).attach;
  assert.throws(()=>call(overflowing,{action:'grant',attach:duplicate}),/mailFull/);
  const fullCosmetics=cosmetics.flatMap(c=>[{key:c.key,count:1}]);
  let collection=blank;
  for(let i=0;i<fullCosmetics.length;i+=20){const attach=call({}, {action:'compile',entries:fullCosmetics.slice(i,i+20)}).attach;collection=call(collection,{action:'grant',attach}).doc;}
  assert.equal(JSON.parse(collection['cosmetics.v1']).owned.length,49);
  const worn={head_top:cosmetics[0].id};
  collection['cosmetics.v1']=JSON.stringify({...JSON.parse(collection['cosmetics.v1']),worn});
  for(let i=0;i<fullCosmetics.length;i+=20){const attach=call({}, {action:'compile',entries:fullCosmetics.slice(i,i+20)}).attach;collection=call(collection,{action:'grant',attach}).doc;}
  assert.deepEqual(JSON.parse(collection['cosmetics.v1']).worn,worn);
  assert.equal(JSON.parse(collection['cosmetics.v1']).owned.length,49);
  const shards=JSON.parse(collection['account.v1']).materials;
  assert.deepEqual([shards[22682],shards[6481],shards[11723]],[31,9,9]);
  assert.throws(()=>call({}, {action:'compile',entries:[{key:'runitem:cooldown',count:1}]}));
  for(const n of [0,-1,1.5,11])assert.throws(()=>call({}, {action:'compile',entries:[{key:'gear:1104',count:n}]}));
  const entries=[{key:'gear:1104',count:2},{key:'ore:985',count:5},{key:'card:4001',count:3},{key:'pet:poring',count:1},{key:'jewel:g.str.0',count:4}];
  const compiled=call({}, {action:'compile',entries});
  assert.equal(compiled.attach.gear.length,2);
  const before={'account.v1':JSON.stringify({inventory:[],cards:{},materials:{},kafra:0,unlocks:[]})};
  const first=call(before,{action:'grant',entries}).doc;
  const other=call(before,{action:'grant',entries}).doc;
  const a=JSON.parse(first['account.v1']),b=JSON.parse(other['account.v1']);
  assert.equal(a.inventory.length,2);assert.equal(a.materials['985'],5);assert.equal(a.cards['4001'],3);assert.equal(a.jewels['g.str.0'],4);
  assert.equal(new Set([...a.inventory,...b.inventory].map(g=>g.uid)).size,4);
  assert.notDeepEqual(first,before);
  assert.ok(first['pets.v1']);
  assert.ok(JSON.parse(first['pets.v1']).pets.poring);
  const preserved={'account.v1':JSON.stringify({...a,kafra:72}),'characters.v1':'[]','qa-marker.v1':'{"keep":true}','pets.v1':first['pets.v1']};
  const kept=call(preserved,{action:'grant',entries:[{key:'pet:poring',count:1}]}).doc;
  assert.equal(JSON.parse(kept['account.v1']).kafra,72);
  assert.equal(kept['qa-marker.v1'],preserved['qa-marker.v1']);
  assert.equal(kept['pets.v1'],preserved['pets.v1']);
  assert.throws(()=>call({'account.v1':JSON.stringify({...a,materials:{985:1e15}})},{action:'grant',entries:[{key:'ore:985',count:1}]}),/mailFull/);
  console.log(JSON.stringify({ok:true,catalog:catalog.length,cosmetics:49,cosmeticPoolCounts:[31,9,9],frozenEquipment:4,selectedAffixes:true,legacyGrant:true,mailboxRenderer:!!engine.renderMail}));
  process.exit(0);
} catch(error) {console.error(error.message);process.exit(1);}
