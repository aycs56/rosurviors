// Keep a retry byte-for-byte equivalent in all fields that enter its receipt.
function localLootBody(a){return {op:'loot',key:a.key,kills:a.kills,secs:a.secs,disc:a.disc,
  ...a.dr?{dr:a.dr}:{},...a.pt?{pt:a.pt}:{},...a.mh?{mh:a.mh}:{},
  ...a.gs?{gs:1}:{},...a.sk?{sk:a.sk}:{}}}
function localRememberLoot(a){
  if(!se)return;
  const meta=Wt(se.id);
  if(meta.late?.rk.key===a.key)Ua(se.id,{...meta,late:{...meta.late,rk:localLootBody(a)}});
}
// End local loot recovery
