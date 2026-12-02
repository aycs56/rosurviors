import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {test} from 'node:test';

const source=readFileSync(new URL('../client/build/soul_linker-B1Cg7XXW.js',import.meta.url),'utf8');
const start=source.indexOf('async load(e){const a=typeof mx');
const method=source.slice(start,source.indexOf('loadMap(e){',start));
const queue=source.slice(source.indexOf('function RA(t){'),source.indexOf('const nD=RA(4)'));
const helperStart=source.indexOf('// Only the startup manifest/texture/metadata jobs use these helpers.');
const helpers=helperStart<0?'':source.slice(helperStart);

function fixture({flakyTexture=0,textureStatus=503,textureError,jsonStatus=0,manifestStatus=0,invalidJSON=false}={}) {
  const icons=Object.fromEntries(Array.from({length:30},(_,i)=>['i'+i,'icons/'+i+'.png']));
  const manifest={icons,items:{1:{icon:'items/1.png'}},sounds:{hit:'hit.wav'},bgm:{town:'town.ogg'},str:{fx:'str/fx.json'},fxTextures:{fx:'fx/fx.png'},sprites:{sprite:'sprites/sprite.json'}};
  let active=0,peak=0;const calls=new Map(),progress=[];
  const count=url=>{calls.set(url,(calls.get(url)??0)+1);return calls.get(url)};
  const fetch=async url=>{
    const n=count(url);active++;peak=Math.max(peak,active);
    try {await new Promise(setImmediate);} finally {active--;}
    const isManifest=url.includes('manifest.json');
    const status=isManifest?(n===1?manifestStatus:0):(url.includes('str/')&&n===1?jsonStatus:0);
    return {ok:!status,status:status||200,json:async()=>{
      if(status||invalidJSON&&!isManifest)throw new SyntaxError('invalid JSON response');
      return isManifest?manifest:{fps:10,layers:[],image:'sprite.png',frames:[],actions:{}};
    }};
  };
  const Qs={load:async url=>{
    const n=count(url);active++;peak=Math.max(peak,active);
    try {
      await new Promise(setImmediate);
      if(url==='assets/icons/0.png'&&n<=flakyTexture)throw textureError??new Error(`[loadImageBitmap] Failed to fetch ${url}: ${textureStatus} temporary`);
      return {source:{}};
    } finally {active--;}
  }};
  const Asset=vm.runInNewContext(queue+'\n'+helpers+'\n(class Assets{'+method+'})',{
    fetch,Qs,Ys:'assets/',mx:{commit:'qa'},hx:class Sheet{},eD:/sprite/,
    // Retry delays are virtual; async requests still overlap to measure the real queue.
    setTimeout:fn=>setImmediate(fn),clearTimeout:clearImmediate,console
  });
  const assets=new Asset();for(const key of ['sheets','icons','iconTextures','itemTextures','sounds','bgm','strs','fxTextures'])assets[key]=new Map();
  return {assets,calls,progress,peak:()=>peak,run:()=>assets.load(p=>progress.push(p))};
}

test('initial assets use bounded concurrency and preserve all results/progress',async()=>{
  const f=fixture();await f.run();assert.ok(f.peak()<=8,`asset concurrency ${f.peak()} exceeds 8`);
  assert.equal(f.assets.iconTextures.size,30);assert.equal(f.assets.sheets.size,1);
  assert.equal(f.assets.itemTextures.size,1);assert.equal(f.assets.strs.size,1);assert.equal(f.assets.fxTextures.size,1);
  assert.equal(f.assets.sounds.get('hit'),'assets/hit.wav');assert.equal(f.progress.length,34);assert.equal(f.progress.at(-1),1);
});
test('one transient texture failure recovers without double counting progress',async()=>{
  const f=fixture({flakyTexture:1});let error;try{await f.run()}catch(e){error=e}
  assert.equal(error,undefined,'one temporary image failure must recover');assert.equal(f.calls.get('assets/icons/0.png'),2);assert.equal(f.progress.length,34);
});
test('temporary JSON and manifest responses recover',async()=>{
  const f=fixture({jsonStatus:502,manifestStatus:503});let error;try{await f.run()}catch(e){error=e}
  assert.equal(error,undefined,'temporary JSON errors must recover');assert.equal(f.calls.get('assets/str/fx.json'),2);assert.equal(f.calls.get('assets/manifest.json?v=qa'),2);
});
test('persistent temporary failure stops after three total attempts',async()=>{
  const f=fixture({flakyTexture:99});await assert.rejects(f.run());assert.equal(f.calls.get('assets/icons/0.png'),3);
  assert.ok(f.progress.length<34);assert.ok(f.calls.size<36,'queued work must stop after terminal failure');
});
test('authorization and missing textures fail without retries',async()=>{
  for(const textureStatus of [401,403,404]){
    const f=fixture({flakyTexture:99,textureStatus});await assert.rejects(f.run());
    for(let i=0;i<10;i++)await new Promise(setImmediate);
    assert.equal(f.calls.get('assets/icons/0.png'),1);assert.ok(f.calls.size<36,'terminal failure must stop queued work');
  }
});
test('authorization, missing manifest and invalid JSON remain fatal',async()=>{
  for(const manifestStatus of [401,403,404]){const f=fixture({manifestStatus});await assert.rejects(f.run());assert.equal(f.calls.get('assets/manifest.json?v=qa'),1);}
  const f=fixture({invalidJSON:true});await assert.rejects(f.run());assert.equal(f.calls.get('assets/str/fx.json'),1);
});
test('network failures retry but unknown image events fail closed',async()=>{
  const network=fixture({flakyTexture:1,textureError:new TypeError('Failed to fetch')});await network.run();
  assert.equal(network.calls.get('assets/icons/0.png'),2);
  const unknown=fixture({flakyTexture:99,textureError:{type:'error'}});let rejected=false;
  try{await unknown.run()}catch{rejected=true}
  assert.ok(rejected);assert.equal(unknown.calls.get('assets/icons/0.png'),1);
});
