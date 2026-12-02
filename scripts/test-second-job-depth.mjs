import './native-host.mjs';
import assert from 'node:assert/strict';
import * as rules from '../client/build/soul_linker-B1Cg7XXW.js';
import {nativeTransaction} from '../native-engine.mjs';
const results=[];
for(const job of rules.c.filter(c=>c.rank===2)) {
  for(const branch of [0,1,2]) {
    const nodes=Object.values(rules.d).filter(t=>t.job===job.id&&t.branch===branch).sort((a,b)=>a.row-b.row);
    const ranks={};let spent=0;
    while(spent<50) {
      const next=nodes.find(t=>rules.w(t,job.id,50,ranks,branch));
      if(!next)break;
      ranks[next.id]=(ranks[next.id]??0)+1;spent++;
      assert.ok(rules.co(ranks),'Every incremental allocation must validate');
    }
    results.push({job:job.id,branch,spent});
    const c={id:'depth-qa',job:job.id,jobLevel:50,jobExp:0,talents:{}};
    const doc=x=>({'characters.v1':JSON.stringify([x])});
    assert.ok(nativeTransaction(doc(c),{op:'secondJobsValidate',next:doc({...c,spec:branch,talents:ranks})}).ok,'Complete build must pass the server save validator');
    if(spent===50)assert.equal(nodes.some(t=>rules.w(t,job.id,50,ranks,branch)),false);
  }
}
assert.deepEqual(results.filter(r=>r.spent!==50),[],'Every second-job specialization needs a reachable legal 50-point build');
let combinations=0;
for(const job of ['knight','crusader'])for(const one of ['a','b'])for(const two of ['a','b']) {
  const nodes=Object.values(rules.d).filter(t=>t.job===job&&t.branch===0&&(!t.path||t.id.includes('.s1'+one)||t.id.includes('.s2'+two))).sort((a,b)=>a.row-b.row);
  const ranks={};let spent=0;
  while(spent<50) {
    const next=nodes.find(t=>rules.w(t,job,50,ranks,0));
    assert.ok(next,job+' '+one+two+' must reach 50');
    ranks[next.id]=(ranks[next.id]??0)+1;spent++;
    assert.ok(rules.co(ranks));
  }
  assert.equal(rules.l(rules.d[job+'.0.s1'],ranks),false,'Cannot refund a prerequisite with dependent nodes');
  assert.equal(nodes.some(t=>rules.w(t,job,50,ranks,0)),false);
  for(let remaining=50;remaining>0;remaining--) {
    const removable=[...nodes].reverse().find(t=>rules.l(t,ranks));
    assert.ok(removable,'A valid build must be fully refundable from leaves');
    if(--ranks[removable.id]===0)delete ranks[removable.id];
    assert.ok(rules.co(ranks));
  }
  assert.deepEqual(ranks,{});combinations++;
}
console.log(`PASS ${results.length} complete specialization builds and ${combinations} knight/crusader path combinations; caps, prerequisites and refunds preserved`);
process.exit(0);
