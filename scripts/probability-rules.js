// Shared by the browser and original Node engine; settings originate at the server.
const localProbabilityDefaults=__PROBABILITY_DEFAULTS__;
let localCurrentRates={version:0,values:{...localProbabilityDefaults}};
let localRunRates={version:0,values:{...localProbabilityDefaults}};
export function localSetProbabilities(snapshot,scope='current') {
  if(!snapshot||!Number.isSafeInteger(snapshot.version)||snapshot.version<0||!snapshot.values)throw Error('bad');
  const values=snapshot.values,keys=Object.keys(localProbabilityDefaults);
  if(Object.keys(values).length!==keys.length)throw Error('bad');
  for(const key of keys){const v=values[key];if(typeof v!=='number'||!Number.isFinite(v)||v<0)throw Error('bad');
    if(key.startsWith('gacha.weight.')){if(!Number.isInteger(v)||v>10000)throw Error('bad');}
    else if(v>100||Math.abs(v*1000-Math.round(v*1000))>1e-7)throw Error('bad');}
  for(const prefix of ['drop.normalGear','drop.bossOtherGear'])if(values[prefix+'Min']>values[prefix+'Max'])throw Error('bad');
  for(let ball=0;ball<3;ball++)if(keys.filter(k=>k.startsWith(`gacha.weight.${ball}.`)).reduce((n,k)=>n+values[k],0)<=0)throw Error('bad');
  const safe={version:snapshot.version,values:{...values}};
  if(scope==='run')localRunRates=safe;else localCurrentRates=safe;
}
export function localRunProbability(key,values=localRunRates.values){return values[key]/100;}
export function localCurrentProbability(key){return localCurrentRates.values[key];}
export function localProbabilitySnapshot(scope='run'){const s=scope==='run'?localRunRates:localCurrentRates;return {version:s.version,values:{...s.values}};}
export function localWeightedCosmetic(ball,ids,random=Math.random){
  const weights=ids.map(id=>localCurrentRates.values[`gacha.weight.${ball}.${id}`]);
  if(weights.some(v=>!Number.isInteger(v)||v<0))throw Error('bad');
  const total=weights.reduce((a,b)=>a+b,0);if(total<=0)throw Error('bad');
  let roll=random()*total;
  for(let i=0;i<ids.length;i++){if(!weights[i])continue;roll-=weights[i];if(roll<0)return ids[i];}
  throw Error('bad');
}
