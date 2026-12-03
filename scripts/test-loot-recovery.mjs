import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import vm from 'node:vm';
const engine=resolve(process.env.COFFEE_ENGINE_PATH||'native-engine.mjs');
const source=readFileSync(resolve(dirname(engine),'client/build/main-BhDiOjbR.js'),'utf8');
function section(a,b){const start=source.indexOf(a),end=source.indexOf(b,start+a.length);assert.ok(start>=0&&end>start);return source.slice(start,end);}
let code=[section('function sh(','function e1('),section('function nh(','function Hb('),section('async function gB(','async function yB(')].join('\n');
if(source.includes('function localLootBody('))code+=section('function localLootBody(','// End local loot recovery');
class ApiError extends Error {constructor(status){super('request failed');this.status=status;}}
const packet={key:'qa-drop',kills:{poring:1},secs:1,disc:0,dr:{poring:[1,0]},mh:321,pt:['qa-party'],gs:1,sk:['qa-skill']};
function harness(handler){
 let meta={late:{at:Date.now(),rk:structuredClone(packet)}},requests=[];
 const context={se:{id:1},Ot:ApiError,ka:null,Tt:()=>false,Wt:()=>meta,Ua:(_id,value)=>meta=value,
  Ys:async()=>{},K4:()=>true,et:async(_method,_path,body)=>{requests.push(JSON.parse(JSON.stringify(body)));return handler(body);},
  Qo(){},ni:null,Ww(){},pB:0,Wx:1,Uw:1,mB:{gear:[],cards:[],eggs:[]},Gb:false,rp:false,
  window:{setTimeout},packet,Date,Promise};
 vm.createContext(context);vm.runInContext(code,context);
 return {context,requests,meta:()=>meta,run:script=>vm.runInContext(script,context)};
}
const failure=harness(()=>{throw new ApiError(400);});
assert.equal(await failure.run('gB(packet)'),null,'an API rejection must not become a successful empty loot result');
assert.ok(failure.meta().late,'failed loot stays pending');
await failure.run('uB(se,Wt().late)');assert.ok(failure.meta().late,'background retry must not discard rejected loot');
assert.equal(failure.run('sh()'),true,'starting another run must wait for pending loot');
const success=harness(()=>({rev:2,doc:{},granted:{gear:[{uid:'qa'}],cards:[],eggs:[]}}));
await success.run('uB(se,Wt().late)');assert.equal(success.meta().late,undefined);
assert.deepEqual(success.requests[0],{op:'loot',...packet},'foreground and recovered requests preserve the same receipt intent');
assert.equal(success.run('sh()'),false);
const guard=harness(()=>{throw Error('must not send loot after unsaved progress');});guard.context.K4=()=>false;
assert.equal(await guard.run('gB(packet)'),null);assert.equal(guard.requests.length,0);assert.ok(guard.meta().late);
console.log('PASS: rejected loot, background retry, pending gate, complete receipt payload, unsaved progress');
