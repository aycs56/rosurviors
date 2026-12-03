// Execute real generated OV, X4, et and the HV call expression at network/storage boundaries.
import './native-host.mjs';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {dirname, resolve} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import vm from 'node:vm';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const engine=resolve(process.env.COFFEE_ENGINE_PATH||resolve(root,'native-engine.mjs'));
const build=resolve(dirname(engine),'client/build');
const source=readFileSync(resolve(build,'main-BhDiOjbR.js'),'utf8');
const shared=await import(pathToFileURL(resolve(build,'soul_linker-B1Cg7XXW.js')));
const defaults=JSON.parse(readFileSync(resolve(root,'probability-defaults.json'),'utf8')).values;
const oldRates={version:41,values:{...defaults,'drop.normalCard':0}};
const currentRates={version:42,values:{...defaults,'drop.normalCard':100}};
function section(from,to){
  const start=source.indexOf(from),end=source.indexOf(to,start+from.length);
  assert.ok(start>=0&&end>start,`Missing generated function boundary: ${from}`);
  return source.slice(start,end);
}
const functions=[section('function OV(','function C3('),section('async function X4(','const Gx='),
  section('async function et(','function WC(')].join('\n');
const at=source.indexOf('await X4(s,');
const stop=source.indexOf('):{ok:!0,sl:!1}',at);
assert.ok(at>=0&&stop>at,'Missing real HV start call');
const startExpression=source.slice(at,stop+1);
const plain=value=>JSON.parse(JSON.stringify(value));
class ApiError extends Error{constructor(status,body){super('API rejected');this.status=status;this.body=body;}}

function harness(reply,{cache={},worldSnapshot}={}){
  shared.localSetProbabilities(currentRates,'current');
  shared.localSetProbabilities(currentRates,'run');
  let stored={...cache};const requests=[],resumes=[];
  const context={
    localPendingProbabilityTrip:null,se:{id:1,token:'disposable-test-token'},ka:null,ff:false,Di:0,Gx:1,
    Tt:()=>false,Wt:()=>stored,Ua:(_id,value)=>{stored={...value};},Rb:{date:'test-build'},
    Ot:ApiError,P4:value=>value,vm(){},d6(){},Yc:()=>true,Nc:()=>null,VC:()=>'/api/',
    localSaveBeforeRun:async()=>true,Qo(){},
    GR:()=>async(url,options)=>{
      const body=JSON.parse(options.body),request={url,body};requests.push(request);
      const response=await reply(request);
      return {ok:response.status===200,status:response.status,json:async()=>response.body};
    },
    location:{hostname:'localhost'},sessionStorage:{getItem(){return null;},setItem(){},removeItem(){}},
    localSetProbabilities:shared.localSetProbabilities,it:()=>({id:'qa-character'}),Hf(){},y3:()=>true,
    d:value=>value,Re(){},ve(){},Ws(){},Sn:value=>value,_T:()=>1,Nv:()=>true,xn:()=>1,Oi:3,gN:()=>0,
    Qw(key,run,stage){stored={...stored,runKey:key,run,runStage:stage,sl:true};},
    Zi:(...args)=>resumes.push(args),
  };
  vm.createContext(context);vm.runInContext(functions,context);
  context.trip={char:'qa-character',trip:{stage:'prontera',diff:{},probabilityGroup:'party-ticket',probabilities:oldRates},seen:Date.now(),
    ...(worldSnapshot?{snap:worldSnapshot}:{})};
  vm.runInContext('OV("qa-character",trip)',context);
  assert.equal(context.localPendingProbabilityTrip?.probabilityGroup,'party-ticket','OV must recover trip context without a world snapshot');
  assert.equal(resumes.length,1);
  const [character,snapshot,difficulty,stage,party]=resumes[0];
  Object.assign(context,{a:character,e:snapshot,t:difficulty,s:stage,n:party,m:{story:false},g:null});
  return {context,requests,stored:()=>stored,run:()=>vm.runInContext(`(async()=>(${startExpression}))()`,context)};
}
const restored={s:'open',run:'original-run',key:'original-key',stage:'prontera',sl:true,gk:'party-ticket',
  cap:{mob:4,card:4,boss:{}},probabilities:oldRates};
let scenarios=0;
for(const fixture of [
  {name:'no world snapshot and no cached response',cache:{}},
  {name:'no world snapshot with stale unrelated cache',cache:{run:'unrelated-run',runKey:'wrong-key',runStage:'prontera',sl:true}},
  {name:'existing world snapshot',cache:{},worldSnapshot:{rk:'original-key',run:'original-run',stage:'prontera',difficulty:{}}},
]){
  const h=harness(({url,body})=>{
    assert.equal(url,'/api/op','Recovery must not POST a new run');
    if(body.probabilityGroup){
      assert.deepEqual(plain(body),{op:'runstate',probabilityGroup:'party-ticket',char:'qa-character',stage:'prontera'});
      return {status:200,body:restored};
    }
    assert.deepEqual(plain(body),{op:'runstate',run:'original-run',key:'original-key',probabilitySnapshot:true});
    return {status:200,body:{s:'open',probabilities:oldRates}};
  },fixture);
  const result=await h.run();
  assert.equal(result.ok,true,fixture.name);assert.equal(result.sl,true);
  assert.equal(h.stored().run,'original-run');assert.equal(h.stored().runKey,'original-key');
  assert.equal(h.stored().gk,'party-ticket','Recovery must preserve shared-loot routing');
  assert.deepEqual(plain(h.stored().rateSnapshot),oldRates);
  assert.deepEqual(shared.localProbabilitySnapshot(),oldRates);
  assert.equal(h.requests.length,2);scenarios++;
}
{
  const h=harness(({url,body})=>{
    if(url==='/api/op')return {status:200,body:{s:'new',run:null}};
    assert.equal(url,'/api/run');assert.equal(body.probabilityGroup,'party-ticket');assert.equal(body.char,'qa-character');assert.equal(body.rewardProtocol,1);
    return {status:200,body:{run:'first-run',cap:restored.cap,probabilities:oldRates,inc:0}};
  });
  assert.equal((await h.run()).ok,true);
  assert.equal(h.stored().run,'first-run');assert.equal(h.requests.filter(r=>r.url==='/api/run').length,1);
  assert.deepEqual(shared.localProbabilitySnapshot(),oldRates);scenarios++;
}
for(const outcome of ['done','revoked','network']){
  const h=harness(({url})=>{
    assert.equal(url,'/api/op','Denied recovery must never create a new run');
    if(outcome==='network')throw new Error('offline');
    return outcome==='done'?{status:200,body:{...restored,s:'done'}}:{status:403,body:{error:'party'}};
  });
  assert.equal((await h.run()).ok,false,outcome);assert.equal(h.requests.length,1);scenarios++;
}
console.log(JSON.stringify({ok:true,scenarios,actualGeneratedFunctions:['OV','X4','et','HV start expression'],noSnapshotRecovery:true}));
process.exit(0);
