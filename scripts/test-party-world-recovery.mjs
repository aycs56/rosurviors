import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const source=readFileSync(new URL('../client/build/main-BhDiOjbR.js',import.meta.url),'utf8');
const noop=()=>{};
const el=()=>({replaceChildren:noop,classList:{add:noop,remove:noop}});
function client(){
 const context=vm.createContext({w:(o,k,v)=>o[k]=v,document:{getElementById:el,createElement:el},
  H6:class{update(){}},xU:class{},GG:class{constructor(url,hello,on){this.on=on;this.sent=[];this.online=true;}
   send(p){this.sent.push({p,ok:this.online});return this.online;}},DG:()=>'',se:null,d:x=>x,tq:10,
  localGroupCaps:()=>({}),localMergeGroupCaps:noop});
 for(const name of ['localReconcileReplicaWorld','localResetReplicaWorld']){
  const helper=source.indexOf('function '+name+'(');
  if(helper>=0)vm.runInContext(source.slice(helper,source.indexOf('\n}',helper)+2),context);
 }
 vm.runInContext(source.slice(source.indexOf('const SU=5e3,'),source.indexOf('function FU(',source.indexOf('class OU{')))+';globalThis.Coop=OU;',context);
 context.Coop.prototype.add=function(m){this.mates.set(m.mid,{avatar:{destroy:noop}});};
 const start=source.indexOf('replicaPickups(e,t){'),end=source.indexOf('sweepPickups(){',start);
 vm.runInContext('globalThis.pickupMethods=({'+source.slice(start,end)+'});',context);
 return context;
}
function game(){return {enemies:[],pickups:[],state:'playing',time:10,level:1,exp:0,expNext:10,zeny:0,
 chestsOpened:0,mobLoot:0,bossesOut:0,mvpUntil:-1,secsToTimeUp:()=>100,events:{onLoot:noop},
 netEcon:noop,netClock:noop,vanishEnemy:e=>e.removed=true,netPickupGone:noop,
 sweepPickups(){this.pickups=this.pickups.filter(p=>!p.dead);}};}

test('same-host reconnect discards stale replicated entities and keeps personal drops',()=>{
 const {Coop}=client(),host=new Coop(game(),'host',{},[]),replica=new Coop(game(),'replica',{},[]);
 host.me=host.host=1;replica.me=2;replica.host=1;
 replica.game.enemies.push({nid:100,dead:false});
 replica.game.pickups.push({nid:200,kind:'gem_blue',dead:false},{nid:201,kind:'drop',dead:false},{kind:'ball',dead:false});
 host.known.set(100,[]);host.knownPk.add(200);
 replica.link.on.welcome(2,1,[{mid:1}]);host.link.on.join({mid:2,name:'replica'});
 assert.equal(replica.game.enemies[0].removed,undefined,'welcome alone must preserve entities for in-flight death packets');
 host.sendMobs();replica.applyMobs(host.link.sent.at(-1).p);
 assert.equal(replica.game.enemies[0].removed,true);
 assert.equal(replica.game.pickups.some(p=>p.nid===200),false);
 assert.deepEqual(replica.game.pickups.map(p=>p.kind),['drop','ball']);
});

test('in-flight death before the authoritative resync is applied once',()=>{
 const {Coop}=client(),replica=new Coop(game(),'replica',{},[]);
 replica.me=2;replica.host=1;replica.game.enemies=[{nid:100,dead:false}];let kills=0;
 replica.game.netKill=enemy=>{if(!enemy.dead){enemy.dead=true;kills++;}};
 replica.link.on.welcome(2,1,[{mid:1}]);
 replica.applyMobs({n:[],u:[],d:[100],g:[]});
 replica.applyMobs({n:[],u:[],d:[],g:[],sync:{m:[],p:[]}});
 assert.equal(kills,1);assert.equal(replica.game.enemies[0].dead,true);
});

test('resync resets unacknowledged pickup magnet without replacing live monsters',()=>{
 const {Coop}=client(),replica=new Coop(game(),'replica',{},[]);
 const enemy={nid:100,dead:false},pickup={nid:200,kind:'gem_blue',dead:false,magnet:true,view:{visible:false}};
 replica.game.enemies=[enemy];replica.game.pickups=[pickup];
 replica.applyMobs({n:[],u:[],d:[],g:[],sync:{m:[100],p:[200]}});
 assert.equal(enemy.removed,undefined);assert.equal(pickup.magnet,false);assert.equal(pickup.view.visible,true);
});

test('failed pickup sends retry instead of leaving invisible uncollected XP',()=>{
 const context=client(),c=new context.Coop(game(),'replica',{},[]);
 Object.assign(c,{me:2,host:1,started:true,skillsIn:999,sendIn:999,sendHits:noop,sendMe:noop,syncPause:noop,updateDown:noop});
 const pickup={nid:200,kind:'gem_blue',x:0,y:0,value:2,dead:false,magnet:false,view:{visible:true},update:noop};
 Object.assign(c.game,{player:{x:0,y:20,dead:false},pickups:[pickup],chestCost:()=>1,coop:c});
 context.pickupMethods.replicaPickups.call(c.game,1,100);
 c.link.online=false;c.update(.11);
 assert.equal(c.takes.length,1,'unsent request remains queued');
 c.link.online=true;
 for(let i=0;i<5;i++){context.pickupMethods.replicaPickups.call(c.game,1,100);c.update(.11);}
 assert.equal(c.link.sent.filter(x=>x.p.k==='take'&&x.ok).length,1);
 assert.equal(c.takes.length,0);
});

test('host reconnect and initial replica welcome preserve the existing world',()=>{
 const {Coop}=client();
 for(const priorMe of [0,1]){
  const coop=new Coop(game(),'player',{},[]);coop.me=priorMe;coop.host=1;
  coop.game.enemies.push({nid:100,dead:false});
  coop.link.on.welcome(priorMe||2,1,[]);
  assert.equal(coop.game.enemies[0].removed,undefined);
 }
});
