// Shared by the browser and original Node engine; settings originate at the server.
const localProbabilityDefaults=__PROBABILITY_DEFAULTS__;
let localCurrentRates={version:0,values:{...localProbabilityDefaults},targetCardCap:15,extendedTalentRules:1,secondTalentRules:1,secondAffixRules:1};
let localRunRates={version:0,values:{...localProbabilityDefaults},targetCardCap:15,extendedTalentRules:1,secondTalentRules:1,secondAffixRules:1};
// Some skill definitions are instantiated while the preserved module is loading.
// A hoisted scalar avoids touching the later snapshot initialization in that phase.
var localActiveTargetCap;
var localActiveExtendedTalentRules;
var localActiveSecondTalentRules;
var localActiveSecondAffixRules;
export function localSecondAffixVersion(){return localActiveSecondAffixRules??1;}
export function localExtendedTalentVersion(){return localActiveExtendedTalentRules??1;}
export function localSecondTalentVersion(){return localActiveSecondTalentRules??1;}
export function localCardTargetLimit(){return localActiveTargetCap??15;}
export function localExperienceValues(snapshot){
  if(snapshot==null)return {base:1,job:1};
  if(!Number.isSafeInteger(snapshot.version)||snapshot.version<0||!snapshot.values||Object.keys(snapshot.values).length!==2)throw Error('bad');
  const {base,job}=snapshot.values;
  for(const value of [base,job])if(typeof value!=='number'||!Number.isFinite(value)||value<0||value>100||Math.abs(value*1000-Math.round(value*1000))>1e-7)throw Error('bad');
  return {base,job};
}
function localExperienceSnapshot(snapshot){return {version:snapshot?.version??0,values:localExperienceValues(snapshot)};}
export function localSetProbabilities(snapshot,scope='current') {
  if(!snapshot||!Number.isSafeInteger(snapshot.version)||snapshot.version<0||!snapshot.values)throw Error('bad');
  const values=snapshot.values,keys=Object.keys(localProbabilityDefaults);
  if(Object.keys(values).length!==keys.length)throw Error('bad');
  for(const key of keys){const v=values[key];if(typeof v!=='number'||!Number.isFinite(v)||v<0)throw Error('bad');
    if(key.startsWith('gacha.weight.')){if(!Number.isInteger(v)||v>10000)throw Error('bad');}
    else if(v>100||Math.abs(v*1000-Math.round(v*1000))>1e-7)throw Error('bad');}
  for(const prefix of ['drop.normalGear','drop.bossOtherGear'])if(values[prefix+'Min']>values[prefix+'Max'])throw Error('bad');
  for(let ball=0;ball<3;ball++)if(keys.filter(k=>k.startsWith(`gacha.weight.${ball}.`)).reduce((n,k)=>n+values[k],0)<=0)throw Error('bad');
  if(snapshot.targetCardCap!==undefined&&snapshot.targetCardCap!==15)throw Error('bad');
  if(snapshot.extendedTalentRules!==undefined&&snapshot.extendedTalentRules!==1)throw Error('bad');
  if(snapshot.secondTalentRules!==undefined&&snapshot.secondTalentRules!==1)throw Error('bad');
  if(snapshot.secondAffixRules!==undefined&&snapshot.secondAffixRules!==1)throw Error('bad');
  const safe={version:snapshot.version,values:{...values},
    ...(snapshot.experience!==undefined?{experience:localExperienceSnapshot(snapshot.experience)}:{}),
    ...(snapshot.targetCardCap!==undefined?{targetCardCap:snapshot.targetCardCap}:{}),
    ...(snapshot.extendedTalentRules!==undefined?{extendedTalentRules:1}:{}),
    ...(snapshot.secondTalentRules!==undefined?{secondTalentRules:1}:{}),
    ...(snapshot.secondAffixRules!==undefined?{secondAffixRules:1}:{})};
  if(scope==='run'){localRunRates=safe;localActiveTargetCap=safe.targetCardCap??4;localActiveExtendedTalentRules=safe.extendedTalentRules??0;localActiveSecondTalentRules=safe.secondTalentRules??0;localActiveSecondAffixRules=safe.secondAffixRules??0;}else localCurrentRates=safe;
}
export function localRunProbability(key,values=localRunRates.values){return values[key]/100;}
export function localCurrentProbability(key){return localCurrentRates.values[key];}
export function localProbabilitySnapshot(scope='run'){const s=scope==='run'?localRunRates:localCurrentRates;return {version:s.version,values:{...s.values},...(s.experience!==undefined?{experience:localExperienceSnapshot(s.experience)}:{}),...(s.targetCardCap!==undefined?{targetCardCap:s.targetCardCap}:{}),...(s.extendedTalentRules!==undefined?{extendedTalentRules:1}:{}),...(s.secondTalentRules!==undefined?{secondTalentRules:1}:{}),...(s.secondAffixRules!==undefined?{secondAffixRules:1}:{})};}
export function localWeightedCosmetic(ball,ids,random=Math.random){
  const weights=ids.map(id=>localCurrentRates.values[`gacha.weight.${ball}.${id}`]);
  if(weights.some(v=>!Number.isInteger(v)||v<0))throw Error('bad');
  const total=weights.reduce((a,b)=>a+b,0);if(total<=0)throw Error('bad');
  let roll=random()*total;
  for(let i=0;i<ids.length;i++){if(!weights[i])continue;roll-=weights[i];if(roll<0)return ids[i];}
  throw Error('bad');
}
