// Server-only adapter. Never appended to a browser bundle or reachable via a player op.
export function nativeMail(doc, request, manifest) {
  re.manifest=manifest; Be.lang='zh-TW';
  const catalog=[];
  const add=(key,name,id,category,image,max,info='')=>catalog.push({key,name,id,category,image,max,info});
  for(const def of Object.values(Ae))if(manifest.items[def.id])
    add('gear:'+def.id,wt(def.id),def.id,'裝備',manifest.items[def.id].icon,10,'普通 · 未精煉');
  for(const id of new Set([...Object.keys(cb).map(Number),...Dc,bu,...vi]))if(manifest.items[id])
    add('ore:'+id,wt(id),id,'素材',manifest.items[id].icon,9999);
  for(const id of Object.keys(manifest.cards))
    add('card:'+id,jt(Number(id)),Number(id),'卡片',manifest.cards[id].icon||'icons/card.png',9999);
  for(const pet of Object.values($n))if(manifest.items[pet.egg])
    add('pet:'+pet.id,wt(pet.egg),pet.egg,'寵物蛋',manifest.items[pet.egg].icon,1,'解鎖帳號寵物；已擁有時不重複解鎖');
  const gems=new Set;
  for(const [color,stats] of Object.entries(hw))for(const stat of stats)for(let q=0;q<=4;q++)gems.add(`${color}.${stat}.${q}`);
  for(const [job,skills] of Object.entries(Hr))for(const [skill,def] of Object.entries(skills)) {
    const key=skill==='basic'?'basic-'+job:skill;
    for(let q=0;q<=4;q++){
      if(def.dmg)gems.add(`r.${key}.${q}`);
      for(const util of def.utils)gems.add(`y.${key}.${util}.${q}`);
    }
  }
  for(const key of gems){const gem=na(key);if(gem)add('jewel:'+key,Yn(gem),key,'寶石','icons/'+_s[gem.color].icon+'.png',9999,Ue[gem.quality].name);}
  if(request.action==='catalog')return {items:catalog};
  if(!['compile','grant'].includes(request.action))throw new Error('bad');
  const entries=request.entries;
  if(!Array.isArray(entries)||entries.length>20)throw new Error('bad');
  const byKey=new Map(catalog.map(i=>[i.key,i])),seen=new Set,attach={gear:[],cards:{},pets:[],jewels:{},ores:{}};
  for(const entry of entries){
    if(!entry||typeof entry!=='object'||Object.keys(entry).some(k=>!['key','count'].includes(k)))throw new Error('bad');
    const def=byKey.get(entry.key),n=entry.count;
    if(!def||seen.has(entry.key)||!Number.isInteger(n)||n<1||n>def.max)throw new Error('bad');
    seen.add(entry.key);
    const [kind,...parts]=entry.key.split(':'),id=parts.join(':');
    if(kind==='gear')for(let i=0;i<n;i++)attach.gear.push({itemId:Number(id),cards:Array.from({length:tg(Number(id),0)},()=>null),quality:0,affixes:[],ilvl:1,tier:1});
    if(kind==='ore')attach.ores[id]=n;
    if(kind==='card')attach.cards[id]=n;
    if(kind==='jewel')attach.jewels[id]=n;
    if(kind==='pet')attach.pets.push({item:$n[id].egg});
  }
  const selected=entries.map(e=>({...byKey.get(e.key),count:e.count}));
  if(request.action==='compile')return {attach:entries.length?attach:null,selected};
  ng(1);Fu(doc);
  const account=Pt();
  if(account.inventory.length+attach.gear.length>20000)throw new Error('mailFull');
  for(const gear of attach.gear)account.inventory.push({...gear,uid:Eh(gear.itemId,gear.cards.length).uid,isNew:true});
  const addCounts=(dest,source)=>{for(const [key,n] of Object.entries(source)){
    const total=(dest[key]??0)+n;
    if(!Number.isSafeInteger(total)||total>1e15)throw new Error('mailFull');
    dest[key]=total;
  }};
  addCounts(account.materials,attach.ores);addCounts(account.cards,attach.cards);
  account.jewels??={};addCounts(account.jewels,attach.jewels);
  D_(null,0,attach.pets.map(p=>p.item));
  Yo(account);
  const saved=Wc(),result={...doc,'account.v1':saved['account.v1']};
  if(attach.pets.length)result['pets.v1']=saved['pets.v1'];
  if(Object.values(result).some(s=>s.length>4000000))throw new Error('mailFull');
  return {doc:result};
}
