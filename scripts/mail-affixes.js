// Appended to the preserved shared module: use its exact affix pools and values.
export function localMailAffixLabels(affixes) {
  return affixes.map(affix=>k8(affix).text(1).replace(/<[^>]*>/g,''));
}

export function localMailAffixSlots(itemId, quality) {
  const mult=c1(1).mult;
  const option=(id,value)=>({id,label:k8({stat:id,value}).text(1).replace(/<[^>]*>/g,''),value});
  const slots=Zb[quality].map(kind=>({kind:kind<=2?'attribute':kind===3?'offense':'defense',options:
    (kind<=2?Object.keys(Iu):kind===3?f8(itemId):g8).map(id=>option(id,kind<=2?p8*mult:Number((E1[id].base*mult).toFixed(3))))}));
  if(quality>=ml)slots.push({kind:'skill',options:[option(Hu,y8(1)),...ay(itemId,undefined,1,true).map(skill=>({id:'skill:'+skill,label:DJ(skill)+' +10–20%',min:z0[0],max:z0[1]}))]});
  return slots;
}

export function localMailAffixes(itemId,quality,choices) {
  if(choices===undefined)return BJ(quality,1,itemId,undefined,true);
  const slots=localMailAffixSlots(itemId,quality);
  if(!Array.isArray(choices)||choices.length!==slots.length)throw new Error('bad');
  const reserved=new Set;
  for(let i=0;i<slots.length;i++){
    const id=choices[i];
    if(id!==null&&(typeof id!=='string'||!slots[i].options.some(o=>o.id===id)))throw new Error('bad');
    if(slots[i].kind==='attribute'&&id!==null){if(reserved.has(id))throw new Error('bad');reserved.add(id);}
  }
  return slots.map((slot,i)=>{
    let id=choices[i];
    if(id===null){
      const pool=slot.options.filter(o=>slot.kind!=='attribute'||!reserved.has(o.id));
      id=pool[Math.floor(Math.random()*pool.length)].id;
      if(slot.kind==='attribute')reserved.add(id);
    }
    const option=slot.options.find(o=>o.id===id);
    return id.startsWith('skill:')?{stat:'skill',skill:id.slice(6),value:Math.round((z0[0]+(z0[1]-z0[0])*Math.random())*100)/100}:{stat:id,value:option.value};
  });
}
