// Server-only adapter. Never appended to a browser bundle or reachable via a player op.
export function nativeMail(doc, request, manifest) {
  nativeSetManifest(manifest); Be.lang='zh-TW';
  const catalog=[];
  const add=(key,name,id,category,image,max,info='',extra={})=>catalog.push({key,name,id,category,image,max,info,...extra});
  add('currency:kafra','卡普拉點數','KP','點數','icons/gd_kafracontract.png',999999999,'領取後加入帳號卡普拉點數；每位收件人 1–999,999,999 點');
  for(const def of Object.values(Ae))if(manifest.items[def.id])
    add('gear:'+def.id,wt(def.id),def.id,'裝備',manifest.items[def.id].icon,10,'普通 · 未精煉',{
      refinable:!!Zd(def),...(request.action==='catalog'?{affixChoices:Object.fromEntries(Ue.map((_,q)=>[q,localMailAffixSlots(def.id,q)]))}:{})});
  for(const def of Object.values(Pa))if(Number.isInteger(def.ball)&&def.ball>=0&&def.ball<Dc.length)
    add('cosmetic:'+def.id,wt(def.id),def.id,'扭蛋外觀',manifest.items[def.id]?.icon||'icons/'+def.id+'.png',1,
      '解鎖帳號外觀；已擁有時轉為 1 枚'+wt(vi[def.ball]),{pool:def.ball});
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
  if(!['compile','grant','inspect'].includes(request.action))throw new Error('bad');
  const byKey=new Map(catalog.map(i=>[i.key,i]));
  if(request.action==='inspect')return {detail:localMailItemInfo(request.entry,byKey)};
  let attach,selected=[];
  if(request.action==='grant'&&request.attach!==undefined){
    // The stored preview is authoritative. Never regenerate its randomized attributes.
    attach=structuredClone(request.attach);
    if(!attach||!['mail.v2','mail.v3'].includes(attach.schema)||attach.schema==='mail.v3'&&attach.kafra===undefined||!Array.isArray(attach.gear)||attach.gear.length>200||
       !Array.isArray(attach.cosmetics)||attach.cosmetics.some(id=>!byKey.has('cosmetic:'+id))||
       !Array.isArray(attach.pets)||!attach.cards||!attach.jewels||!attach.ores)throw new Error('bad');
    for(const gear of attach.gear)if(!byKey.has('gear:'+gear.itemId)||!Number.isInteger(gear.quality)||gear.quality<0||gear.quality>5||
      !Number.isInteger(gear.refine)||gear.refine<0||gear.refine>10||gear.refine&&!Zd(Ae[gear.itemId])||
      !Array.isArray(gear.cards)||!Array.isArray(gear.affixes)||gear.tier!==1||gear.ilvl!==1)throw new Error('bad');
  }else{
  const entries=request.entries;
  if(!Array.isArray(entries)||entries.length>20)throw new Error('bad');
  const seen=new Set;attach={schema:'mail.v2',gear:[],cards:{},pets:[],jewels:{},ores:{},cosmetics:[]};
  for(const entry of entries){
    if(!entry||typeof entry!=='object')throw new Error('bad');
    const def=byKey.get(entry.key),n=entry.count;
    if(!def||seen.has(entry.key)||!Number.isInteger(n)||n<1||n>def.max)throw new Error('bad');
    seen.add(entry.key);
    const [kind,...parts]=entry.key.split(':'),id=parts.join(':');
    if(Object.keys(entry).some(k=>!(kind==='gear'?['key','count','quality','refine','affixes']:['key','count']).includes(k)))throw new Error('bad');
    const {affixChoices,...display}=def;
    if(kind==='gear'){
      const quality=entry.quality===undefined?0:entry.quality,refine=entry.refine===undefined?0:entry.refine;
      if(!Number.isInteger(quality)||quality<0||quality>5||!Number.isInteger(refine)||refine<0||refine>10||refine&&!def.refinable)throw new Error('bad');
      const gear=[];
      for(let i=0;i<n;i++)gear.push({itemId:Number(id),cards:Array.from({length:tg(Number(id),quality)},()=>null),quality,refine,affixes:localMailAffixes(Number(id),quality,entry.affixes),ilvl:1,tier:1});
      attach.gear.push(...gear);
      selected.push({...display,count:n,quality,refine,affixes:entry.affixes??null,gear,affixLabels:gear.map(g=>localMailAffixLabels(g.affixes)),info:d(Ue[quality].name)+' · +'+refine});
    }else selected.push({...display,count:n});
    if(kind==='ore')attach.ores[id]=n;
    if(kind==='card')attach.cards[id]=n;
    if(kind==='jewel')attach.jewels[id]=n;
    if(kind==='pet')attach.pets.push({item:$n[id].egg});
    if(kind==='cosmetic')attach.cosmetics.push(Number(id));
    if(kind==='currency'&&id==='kafra'){attach.kafra=n;attach.schema='mail.v3';}
  }
  if(request.action==='compile')return {attach:entries.length?attach:null,selected};
  }
  ng(1);Fu(doc);
  const account=Pt();
  if(attach.kafra!==undefined){
    if(!Number.isSafeInteger(attach.kafra)||attach.kafra<1||attach.kafra>999999999)throw new Error('bad');
    const total=account.kafra+attach.kafra;
    if(!Number.isSafeInteger(account.kafra)||account.kafra<0||!Number.isSafeInteger(total)||total>1e15)throw new Error('mailFull');
    account.kafra=total;
  }
  if(account.inventory.length+attach.gear.length>20000)throw new Error('mailFull');
  for(const gear of attach.gear)account.inventory.push({...structuredClone(gear),uid:Eh(gear.itemId,gear.cards.length).uid,isNew:true});
  const addCounts=(dest,source)=>{for(const [key,n] of Object.entries(source)){
    const total=(dest[key]??0)+n;
    if(!Number.isSafeInteger(n)||n<1||!Number.isSafeInteger(total)||total>1e15)throw new Error('mailFull');
    dest[key]=total;
  }};
  addCounts(account.materials,attach.ores);addCounts(account.cards,attach.cards);
  account.jewels??={};addCounts(account.jewels,attach.jewels);
  D_(null,0,attach.pets.map(p=>p.item));
  if(attach.cosmetics.length){
    const cosmetic=JSON.parse(Wc()['cosmetics.v1']??'{"owned":[],"worn":{}}'),owned=new Set(cosmetic.owned);
    for(const id of attach.cosmetics){
      if(owned.has(id))addCounts(account.materials,{[vi[Pa[id].ball]]:1});
      else owned.add(id);
    }
    cosmetic.owned=[...owned];ds.setItem(xa('ro-survivors.cosmetics.v1'),JSON.stringify(cosmetic));
  }
  Yo(account);
  const saved=Wc(),result={...doc,'account.v1':saved['account.v1']};
  if(attach.pets.length)result['pets.v1']=saved['pets.v1'];
  if(attach.cosmetics.length)result['cosmetics.v1']=saved['cosmetics.v1'];
  if(Object.values(result).some(s=>s.length>4000000))throw new Error('mailFull');
  return {doc:result};
}

// Read-only values from the same functions used by the game's equipment tooltips.
// Never roll affixes here: hovering must not create a mail preview or consume RNG.
function localMailItemInfo(entry,catalog) {
  if(!entry||typeof entry!=='object'||Array.isArray(entry)||Object.keys(entry).some(k=>!['key','quality','refine','affixes'].includes(k)))throw new Error('bad');
  const item=catalog.get(entry.key);if(!item)throw new Error('bad');
  const plain=value=>String(value).replace(/<[^>]*>/g,'').replace(/&(?:amp|lt|gt|quot|#39);/g,x=>({'&amp;':'&','&lt;':'<','&gt;':'>','&quot;':'"','&#39;':"'"})[x]);
  const detail={name:item.name,category:item.category,subtitle:item.category,description:[],stats:[],notes:[]};
  const [kind,...parts]=item.key.split(':'),id=parts.join(':');
  if(kind!=='gear'&&Object.keys(entry).some(k=>k!=='key'))throw new Error('bad');
  if(kind==='gear') {
    const def=Ae[Number(id)],quality=entry.quality===undefined?0:entry.quality,refine=entry.refine===undefined?0:entry.refine;
    if(!Number.isInteger(quality)||quality<0||quality>5||!Number.isInteger(refine)||refine<0||refine>10||refine&&!Zd(def))throw new Error('bad');
    const gear={itemId:Number(id),quality,refine,tier:1,ilvl:1,cards:[],affixes:[]};
    const slots=localMailAffixSlots(Number(id),quality),choices=entry.affixes===undefined?slots.map(()=>null):entry.affixes;
    if(!Array.isArray(choices)||choices.length!==slots.length)throw new Error('bad');
    const used=new Set,chosen=[];let random=0;
    choices.forEach((choice,n)=>{
      if(choice===null){random++;return;}
      const option=slots[n].options.find(o=>o.id===choice);if(!option)throw new Error('bad');
      if(slots[n].kind==='attribute'){if(used.has(choice))throw new Error('bad');used.add(choice);}
      const texts=value=>wn(Gv([choice.startsWith('skill:')?{stat:'skill',skill:choice.slice(6),value}:{stat:choice,value}]).map(b=>gL(b,Jc(refine)))).map(plain).join('、');
      chosen.push(option.min===undefined?texts(option.value):texts(option.min)+' ～ '+texts(option.max));
    });
    detail.subtitle=`${d(Ue[quality].name)} · 精煉 +${refine} · Tier 1`;
    detail.description.push('裝備部位：'+(ua.find(s=>s.gear===def.slot)?.name??def.slot));
    detail.description.push(def.jobs?'適用職業：'+def.jobs.map(j=>Ie(j).name).join('、'):'適用職業：所有職業');
    if(Vo(def))detail.description.push('雙手武器，無法同時裝備盾牌。');
    detail.base=kn(gear);
    for(const [key,label] of [['atk','ATK'],['matk','MATK'],['def','DEF']])if(detail.base[key])detail.stats.push(label+' +'+detail.base[key]);
    detail.stats.push(...wn(Ri(gear)).map(plain));
    detail.cardSlots=tg(Number(id),quality);detail.description.push('卡片插槽：'+detail.cardSlots);
    if(refine)detail.description.push('精煉倍率：×'+Qe(Jc(refine),2)+'（能力數值已計入）');
    detail.stats.push(...chosen.map(s=>'詞條：'+s));
    if(random)detail.notes.push(random+' 個詞條尚未抽定，確認信件時產生並固定。');
    if(chosen.some(s=>s.includes(' ～ ')))detail.notes.push('所選技能詞條顯示可能範圍，確認信件時固定數值。');
    if(def.starter)detail.notes.push('初始裝備，不提供額外裝備面板數值。');
    if(!Zd(def))detail.notes.push('此裝備無法精煉。');
  } else if(kind==='card') {
    const card=Zt[Number(id)];
    if(card){detail.description.push('可鑲嵌部位：'+d(D7[card.compound]??card.compound));detail.stats.push(...wn(card.bonuses).map(plain));}
    else detail.notes.push('此卡片尚無可顯示的遊戲效果資料。');
  } else if(kind==='jewel') {
    const gem=na(id);detail.subtitle='寶石 · '+d(Ue[gem.quality].name);
    detail.description.push('鑲嵌於裝備的寶石插槽。');detail.stats.push(plain(yi(gem)));
    detail.notes.push('顯示一般鑲嵌效果；雙手武器依遊戲規則加成。');
  } else if(kind==='pet') {
    detail.description.push('領取後解鎖帳號寵物；已擁有時不重複解鎖。');
    detail.stats.push(...gu(id,1).map(plain));detail.notes.push('顯示基礎陪伴效果；實際加成受親密度與寵物配件影響。');
  } else if(kind==='cosmetic') {
    detail.description.push('領取後解鎖帳號外觀。','來源獎池：'+wt(Dc[item.pool]));
    detail.notes.push('已擁有時轉為 1 枚'+wt(vi[item.pool])+'。');
  } else if(kind==='ore') {
    const ball=Dc.indexOf(Number(id)),fragment=vi.indexOf(Number(id));
    detail.description.push(ball>=0?'用於扭蛋機，可抽取該池卡片或外觀。':fragment>=0?'此扭蛋池的重複外觀碎片，可於扭蛋機兌換。':Number(id)===bu?'用於寶石製作。':'用於鐵匠精煉裝備。');
  } else if(kind==='currency') {
    detail.description.push('領取後加入帳號卡普拉點數，可用於遊戲內商店與強化等功能。');
    detail.notes.push('每位收件人可贈送 1–999,999,999 點；同一封信僅可領取一次。');
  }
  return detail;
}
