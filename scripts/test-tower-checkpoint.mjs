import './native-host.mjs';
import fs from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
const engine=await import(pathToFileURL(resolve(process.env.COFFEE_ENGINE_PATH)));
const doc=JSON.parse(fs.readFileSync('var/run-settlement-test/story-fixture.json')).before;
const c=JSON.parse(doc['characters.v1'])[0];
// Controlled survival fixture, not a character-build or balance acceptance.
Object.assign(c,{level:99,jobLevel:50,job:'mage',promotion:'wizard',mvpsDefeated:['mastering','golden_thief_bug','drake','kraken','eddga','moonlight','bacsojin','kobold_leader','goblin_king'],stats:{str:99,agi:99,vit:99,int:99,dex:99,luk:99},endless:{reached:1,best:0,earned:100000,spent:0,ups:Object.fromEntries(['damage','crit','critDmg','haste','area','hp','guard','speed','regen','proj','boss','dot','double','cast','reach','targets','pierce','flee','lifesteal'].map(k=>[k,100])),skills:['firebolt','coldbolt','lightningbolt']}});
doc['characters.v1']=JSON.stringify([c]);
const root='client/assets/',base=root+'maps/endless/',meta=JSON.parse(fs.readFileSync(base+'map.json'));
const map={...meta,walk:{w:meta.collision.w,h:meta.collision.h,mask:new Uint8Array(fs.readFileSync(base+meta.collision.file))},warps:meta.warps??[],fires:meta.fires??[],lights:meta.lights??[],name:'endless',ambient:null};
const sheets={},manifest=JSON.parse(fs.readFileSync(root+'manifest.json'));
for(const [key,path] of Object.entries(manifest.sprites))sheets[key]=JSON.parse(fs.readFileSync(root+path));
const game=engine.nativeTower(doc,c.id,123,map,1,sheets);game.endless.autoPicks=true;
for(let i=0;i<5000;i++)game.tick(1/60);
const claim=engine.nativeTowerClaim(game),cut=engine.nativeTowerCut(game),runs=[];
assert.ok(claim.cleared>0&&cut>0&&game.ticks>cut);
for(let i=0;i<game.moves.length;i+=2){const x=game.moves[i],y=game.moves[i+1],last=runs.length-3;if(last>=0&&runs[last]===x&&runs[last+1]===y)runs[last+2]++;else runs.push(x,y,1);}
fs.writeFileSync('var/run-settlement-test/tower-fixture.json',JSON.stringify({doc,claim,cut,packet:{t:'in',at:0,runs,from:0,checks:game.checks,picks:game.endless.picks}}));
console.log(JSON.stringify({ticks:game.ticks,cut,claim,checks:game.checks.length}));
process.exit(0);
