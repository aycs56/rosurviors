// Authenticated admin probability settings. Values and prize pools come from the server.
'use strict';
function makeRateFields(){return [
 {key:'drop.normalGearMin',group:'drop',section:'normal',label:'最低機率',fullLabel:'一般怪物裝備・最低機率',hint:'不可高於同組最高機率',upper:'drop.normalGearMax',unit:'%',value:0.015},
 {key:'drop.normalGearMax',group:'drop',section:'normal',label:'最高機率',fullLabel:'一般怪物裝備・最高機率',hint:'不可低於同組最低機率',lower:'drop.normalGearMin',unit:'%',value:0.03},
 {key:'drop.bossAttackGear',group:'drop',section:'bossAttack',label:'基礎機率',fullLabel:'首領攻擊型裝備・基礎機率',hint:'每項候選裝備的基礎機率',unit:'%',value:5},
 {key:'drop.bossOtherGearMin',group:'drop',section:'bossOther',label:'最低機率',fullLabel:'首領其他裝備・最低機率',hint:'不可高於同組最高機率',upper:'drop.bossOtherGearMax',unit:'%',value:10},
 {key:'drop.bossOtherGearMax',group:'drop',section:'bossOther',label:'最高機率',fullLabel:'首領其他裝備・最高機率',hint:'不可低於同組最低機率',lower:'drop.bossOtherGearMin',unit:'%',value:15},
 {key:'drop.normalCard',group:'drop',label:'一般怪物卡片',hint:'0–100%，難度與隊伍修正前的機率',unit:'%',value:0.01},
 {key:'drop.bossCard',group:'drop',label:'首領卡片',hint:'0–100%，原本不掉卡的場合仍不掉落',unit:'%',value:0.1},
 ...[100,100,100,100,90,80,60,40,30,20].map((value,i)=>({key:'refine.'+(i+1),group:'refine',label:`精煉 +${i} → +${i+1}`,hint:'成功率 0–100%',unit:'%',value})),
 ...ratePools.map(p=>({key:'gacha.'+p.ball,group:'gacha',label:'卡片機率',hint:'0–100%，可輸入至小數第 3 位',unit:'%',value:0.1,pool:p})),
 ...ratePools.flatMap(p=>p.cosmetics.map(c=>({key:`gacha.weight.${p.ball}.${c.id}`,group:'gacha',section:'weight',poolBall:p.ball,cosmetic:c,fullLabel:`${p.name}・${c.name}權重`,label:c.name,unit:'權重',value:1})))
];}
let ratePools=[],rateFields=[],rateDefaults={},rateSaved={},rateDraft={},rateVersion=null,rateTab='drop',ratePending=false,rateIntent='save',rateLoaded=false,rateEpoch=0;
function resetRates(){rateEpoch++;ratePools=[];rateFields=[];rateDefaults={};rateSaved={};rateDraft={};rateVersion=null;rateLoaded=false;ratePending=false;for(const id of ['drop-fields','refine-fields','gacha-fields'])$(id).replaceChildren();$('rates-save').disabled=$('rates-discard').disabled=true;$('rates-reload').disabled=false;$('rates-updated').textContent='尚未載入設定';$('rates-dirty').textContent='目前沒有未儲存的變更';$('rates-confirm-action').disabled=false;$('rates-confirm').querySelectorAll('[data-close]').forEach(b=>b.disabled=false);notice('rates-notice','');}
function acceptRates(body){
 const pools=body.pools;
 if(!Array.isArray(pools)||pools.length!==3||!pools.every(p=>Array.isArray(p.cards)&&p.cards.length&&Array.isArray(p.cosmetics)))throw new Error('設定資料不完整，請重新載入。');
 const previous=ratePools;ratePools=pools;
 const fields=makeRateFields();
 if(fields.length!==69||!body.values||!body.defaults||!fields.every(f=>Object.hasOwn(body.values,f.key)&&Object.hasOwn(body.defaults,f.key))){ratePools=previous;throw new Error('設定資料不完整，請重新載入。');}
 rateFields=fields.map(f=>({...f,value:body.defaults[f.key]}));rateDefaults={...body.defaults};rateSaved={...body.values};rateDraft={...body.values};rateVersion=body.version;rateLoaded=true;
 $('rates-updated').textContent=body.updatedAt?`最近修改：${body.updatedBy||'管理員'} · ${date(body.updatedAt)}`:'目前使用遊戲預設值';renderRates();
}
async function loadRates(){if(!rateLoaded&&!ratePending)await reloadRates();}
const rateName=f=>f.pool?`${f.pool.name}・${f.label}`:f.fullLabel||f.label;
const rateId=key=>'setting-'+key.replaceAll('.','-');
const rateChanges=()=>rateFields.filter(f=>rateError(f)||Number(rateDraft[f.key])!==Number(rateSaved[f.key]));
const formatRate=(value,unit)=>`${Number(value).toLocaleString('zh-TW',{maximumFractionDigits:5})}${unit==='權重'?'':unit}`;
function validRate(raw){const n=Number(raw);return String(raw).trim()!==''&&Number.isFinite(n)&&n>=0&&n<=100&&Math.abs(n*1000-Math.round(n*1000))<=1e-7;}
function rateError(f){const raw=rateDraft[f.key],n=Number(raw);if(f.cosmetic)return String(raw).trim()===''||!Number.isInteger(n)||n<0||n>10000?'請輸入 0–10,000 的整數權重。':'';if(!validRate(raw))return `請輸入 0–100${f.unit}，最多 3 位小數。`;if(f.upper&&validRate(rateDraft[f.upper])&&n>Number(rateDraft[f.upper]))return '最低機率不能高於同組的最高機率。';if(f.lower&&validRate(rateDraft[f.lower])&&n<Number(rateDraft[f.lower]))return '最高機率不能低於同組的最低機率。';return '';}
const poolWeights=ball=>rateFields.filter(f=>f.cosmetic&&f.poolBall===ball);
function poolTotal(ball){const fields=poolWeights(ball);return fields.some(f=>rateError(f))?NaN:fields.reduce((n,f)=>n+Number(rateDraft[f.key]),0);}
function poolError(ball){const total=poolTotal(ball);return Number.isNaN(total)?'請修正此獎池標示的外觀權重。':total===0?'至少一件外觀的權重必須大於 0。若要暫停外觀抽取，請將卡片機率設為 100%。':'';}
const displayOdds=n=>n>0&&n<0.00001?'小於 0.00001%':formatRate(n,'%');
function weightRow(f){const id=rateId(f.key);return `<div class="weight-row" data-rate-row="${f.key}" data-weight-search="${esc(f.label+' '+f.cosmetic.id)}"><div class="weight-item"><img src="${assets+f.cosmetic.image}" alt=""><label for="${id}">${esc(f.label)}<small>#${f.cosmetic.id}</small></label></div><div class="weight-value"><span class="mobile-field-label">權重</span><input id="${id}" data-rate="${f.key}" type="number" min="0" max="10000" step="1" inputmode="numeric" value="${rateDraft[f.key]}" aria-label="${esc(rateName(f))}" aria-describedby="${id}-hint ${id}-error"><span id="${id}-hint" class="sr-only">0–10,000 的整數，預設 1；0 代表不抽取。</span></div><span class="weight-odds" id="${id}-odds"><span class="mobile-field-label">每抽機率</span>—</span><button class="secondary rate-reset" data-rate-reset="${f.key}" aria-label="還原${esc(rateName(f))}預設值">還原預設</button><p class="rate-error" id="${id}-error" hidden></p></div>`;}
function revealRate(f){showRateTab(f.group);if(f.cosmetic){$('weight-details-'+f.poolBall).open=true;$('weight-search-'+f.poolBall).value='';filterWeights(f.poolBall);}$(rateId(f.key)).focus();}
function filterWeights(ball){const query=$('weight-search-'+ball).value.trim().toLowerCase();let shown=0;for(const row of $('weight-rows-'+ball).children){row.hidden=!row.dataset.weightSearch.toLowerCase().includes(query);if(!row.hidden)shown++;}$('weight-empty-'+ball).hidden=shown>0;}
function rateRow(f){const id=rateId(f.key);return `<div class="rate-row" data-rate-row="${f.key}"><div class="rate-name"><label for="${id}">${esc(f.label)}</label><small id="${id}-hint">${f.hint}</small></div><div class="rate-value"><input id="${id}" data-rate="${f.key}" type="number" min="0" max="100" step="0.001" inputmode="decimal" value="${rateDraft[f.key]}" aria-describedby="${id}-hint ${id}-error" aria-label="${esc(rateName(f))}"><span>${f.unit}</span></div><span class="rate-default">${formatRate(f.value,f.unit)}</span><button class="secondary rate-reset" data-rate-reset="${f.key}" aria-label="還原${esc(rateName(f))}預設值">還原預設</button><p class="rate-error" id="${id}-error" hidden></p></div>`;}
function renderRates(){
 const dropSections=[
  {id:'normal',title:'一般怪物裝備',description:'一般怪物與菁英的每項候選裝備，依原有掉落權重落在這個機率區間。'},
  {id:'bossAttack',title:'首領攻擊型裝備',description:'適用原本具 ATK／MATK 基礎值的裝備，每項候選裝備使用此機率。'},
  {id:'bossOther',title:'首領其他裝備',description:'其他首領候選裝備，依原有掉落權重落在這個機率區間。'},
  {id:'cards',title:'卡片',description:'只有原本會掉卡片的怪物適用，這裡設定難度與隊伍修正前的機率。'}
 ];
 $('drop-fields').innerHTML=dropSections.map(s=>`<section class="drop-group" aria-labelledby="drop-heading-${s.id}"><div class="drop-group-heading"><h3 id="drop-heading-${s.id}">${s.title}</h3><p>${s.description}</p></div><div class="rate-row-head" aria-hidden="true"><span>設定項目</span><span>基礎機率</span><span>遊戲預設</span><span></span></div>${rateFields.filter(f=>f.group==='drop'&&(f.section||'cards')===s.id).map(rateRow).join('')}${s.id!=='cards'?`<p class="drop-range-summary" id="drop-summary-${s.id}" aria-live="polite"></p>`:''}</section>`).join('');
 $('refine-fields').innerHTML=rateFields.filter(f=>f.group==='refine').map(rateRow).join('');
 $('gacha-fields').innerHTML=rateFields.filter(f=>f.pool).map(f=>{const p=f.pool;return `<article class="gacha-card"><div class="gacha-title"><img src="${assets}items/${p.currency}.png" alt=""><div><h3>${esc(p.name)}</h3><p>${p.cards.length} 種卡片 · ${p.cosmetics.length} 種外觀</p></div></div>${rateRow(f)}<div class="gacha-balance"><span>外觀機率（自動計算）</span><strong id="balance-${p.ball}">99.9%</strong></div><p class="rate-error pool-error" id="pool-error-${p.ball}" role="alert" hidden></p><details class="gacha-pool" id="weight-details-${p.ball}"><summary>設定每件外觀權重（${p.cosmetics.length} 件）</summary><p>權重可填 0–10,000 的整數，預設為 1。權重越高，抽中比例越高；設為 0 不會抽到該外觀。每抽機率＝外觀機率 × 此件權重 ÷ 獎池總權重。</p><div class="weight-toolbar"><label for="weight-search-${p.ball}">搜尋外觀</label><input id="weight-search-${p.ball}" type="search" placeholder="輸入外觀名稱或編號" data-weight-filter="${p.ball}"><span id="weight-total-${p.ball}" aria-live="polite"></span></div><div class="weight-head" aria-hidden="true"><span>外觀</span><span>權重（預設 1）</span><span>每抽機率</span><span></span></div><div class="weight-rows" id="weight-rows-${p.ball}">${poolWeights(p.ball).map(weightRow).join('')}</div><p class="empty-cell" id="weight-empty-${p.ball}" hidden>沒有符合的外觀。清除搜尋可查看全部獎品。</p><p>搜尋僅篩選畫面，不會改變其他外觀的權重。機率顯示至小數第 5 位，計算保留完整精度。</p><div class="gacha-card-prizes"><b>卡片獎池（維持等機率）</b><p id="pool-odds-${p.ball}"></p><div class="gacha-prizes">${p.cards.map(c=>`<span><img src="${assets}icons/card.png" alt="">${esc(c.name)}</span>`).join('')}</div></div></details></article>`;}).join('');
 document.querySelectorAll('[data-rate]').forEach(el=>el.oninput=()=>{rateDraft[el.dataset.rate]=el.value;updateRates();});
 document.querySelectorAll('[data-rate-reset]').forEach(b=>b.onclick=()=>{const key=b.dataset.rateReset;rateDraft[key]=rateDefaults[key];$(rateId(key)).value=rateDraft[key];updateRates();});
 document.querySelectorAll('[data-weight-filter]').forEach(el=>el.oninput=()=>filterWeights(Number(el.dataset.weightFilter)));
 updateRates();
}
function updateRates(){
 if(!rateLoaded)return;
 const changed=rateChanges();
 for(const f of rateFields){const el=$(rateId(f.key)),err=rateError(f),row=el.closest('[data-rate-row]');el.setAttribute('aria-invalid',String(!!err));$(el.id+'-error').textContent=err;$(el.id+'-error').hidden=!err;row.classList.toggle('changed',changed.includes(f));row.querySelector('button').disabled=ratePending||String(rateDraft[f.key])===String(f.value);el.disabled=ratePending;if(f.pool){const p=f.pool,v=Number(rateDraft[f.key]);$('balance-'+p.ball).textContent=err?'請修正卡片機率':formatRate(100-v,'%');$('pool-odds-'+p.ball).textContent=err?'卡片機率有效時，會顯示每張卡片的機率。':`每張卡片：${displayOdds(v/p.cards.length)}。外觀依上方權重分配。`;}}
 for(const pool of ratePools){const total=poolTotal(pool.ball),error=poolError(pool.ball),chance=Number(rateDraft['gacha.'+pool.ball]),valid=validRate(rateDraft['gacha.'+pool.ball])&&!error;$('pool-error-'+pool.ball).textContent=error;$('pool-error-'+pool.ball).hidden=!error;$('weight-total-'+pool.ball).textContent=Number.isNaN(total)?'請修正權重':`總權重 ${total.toLocaleString()} · ${poolWeights(pool.ball).filter(f=>Number(rateDraft[f.key])>0).length} 件可抽取`;for(const f of poolWeights(pool.ball))$(rateId(f.key)+'-odds').innerHTML='<span class="mobile-field-label">每抽機率</span>'+(valid?displayOdds((100-chance)*Number(rateDraft[f.key])/total):'—');}
 $('rates-dirty').textContent=changed.length?`${changed.length} 項變更尚未儲存`:'目前沒有未儲存的變更';
 $('rates-save').disabled=ratePending||!changed.length;
 $('rates-discard').disabled=ratePending||!changed.length;
 $('rates-reload').disabled=ratePending;
 for(const [section,keys] of Object.entries({normal:['drop.normalGearMin','drop.normalGearMax'],bossAttack:['drop.bossAttackGear'],bossOther:['drop.bossOtherGearMin','drop.bossOtherGearMax']})){
  const invalid=keys.some(key=>rateError(rateFields.find(f=>f.key===key)));
  $('drop-summary-'+section).textContent=invalid?'請修正上方機率，才能儲存這組設定。':'目前每項候選裝備的基礎機率：'+keys.map(key=>formatRate(rateDraft[key],'%')).join(' ～ ');
 }
}
function showRateTab(name,focus=false){rateTab=name;for(const b of document.querySelectorAll('[data-rate-tab]')){const active=b.dataset.rateTab===name;b.setAttribute('aria-selected',String(active));b.tabIndex=active?0:-1;$('rate-'+b.dataset.rateTab).hidden=!active;if(active&&focus)b.focus();}}
for(const button of document.querySelectorAll('[data-rate-tab]')){button.onclick=()=>showRateTab(button.dataset.rateTab);button.onkeydown=e=>{const keys=['drop','refine','gacha'],i=keys.indexOf(rateTab);let next;if(e.key==='ArrowRight')next=keys[(i+1)%3];if(e.key==='ArrowLeft')next=keys[(i+2)%3];if(e.key==='Home')next=keys[0];if(e.key==='End')next=keys[2];if(next){e.preventDefault();showRateTab(next,true);}};}
function ratesConfirm(intent){
 rateIntent=intent;notice('rates-confirm-error','');
 $('rates-confirm-title').textContent=intent==='save'?'確認儲存機率設定':intent==='reload'?'重新載入最新設定':'捨棄未儲存的變更';
 $('rates-confirm-description').textContent=intent==='save'?'以下設定會一併儲存。掉落從下一場副本生效；精煉與扭蛋從下一次操作生效。':'目前草稿會被捨棄，回到已儲存的設定。';
 $('rates-diff').innerHTML=intent==='save'?rateChanges().map(f=>`<div><span>${esc(rateName(f))}</span><strong>${formatRate(rateSaved[f.key],f.unit)} → ${formatRate(rateDraft[f.key],f.unit)}</strong></div>`).join(''):'';
 $('rates-confirm-action').textContent=intent==='save'?'確認儲存':intent==='reload'?'重新載入':'捨棄變更';$('rates-confirm').showModal();
}
$('rates-save').onclick=()=>{const invalid=rateFields.find(f=>rateError(f));if(invalid){revealRate(invalid);return notice('rates-notice','有設定值不符合規則，請修正標示的欄位。',true);}const invalidPool=ratePools.find(p=>poolError(p.ball));if(invalidPool){revealRate(poolWeights(invalidPool.ball)[0]);return notice('rates-notice',invalidPool.name+'：'+poolError(invalidPool.ball),true);}ratesConfirm('save');};
$('rates-discard').onclick=()=>ratesConfirm('discard');
$('rates-reload').onclick=()=>rateChanges().length?ratesConfirm('reload'):reloadRates();
async function reloadRates(){
 if(ratePending)return;
 const epoch=rateEpoch;ratePending=true;$('rates-reload').disabled=true;updateRates();
 try{const result=await api('rates/get');if(!signedIn||epoch!==rateEpoch)return;acceptRates(result);notice('rates-notice','已載入最新設定。');}
 catch(error){if(epoch===rateEpoch)notice('rates-notice',error.message+' 目前畫面與草稿已保留，可按「重新載入」重試。',true);}
 finally{if(epoch===rateEpoch){ratePending=false;$('rates-reload').disabled=false;updateRates();}}
}
$('rates-confirm-action').onclick=async()=>{
 if(ratePending)return;
 if(rateIntent!=='save'){$('rates-confirm').close();if(rateIntent==='reload')await reloadRates();else{rateDraft={...rateSaved};renderRates();notice('rates-notice','已捨棄草稿，遊戲設定沒有變更。');}return;}
 const epoch=rateEpoch;
 ratePending=true;$('rates-confirm-action').disabled=true;$('rates-confirm-action').textContent='儲存中…';$('rates-confirm').querySelectorAll('[data-close]').forEach(b=>b.disabled=true);updateRates();
 try{
  const values=Object.fromEntries(rateFields.map(f=>[f.key,Number(rateDraft[f.key])]));
  const result=await api('rates/save',{version:rateVersion,values});
  if(!signedIn||epoch!==rateEpoch)return;
  acceptRates(result);$('rates-confirm').close();notice('rates-notice','設定已儲存。掉落從下一場副本生效；精煉與扭蛋從下一次操作生效。');
 }catch(error){
  if(epoch!==rateEpoch)return;
  if(error.status===409){$('rates-confirm').close();notice('rates-notice','其他管理員已更新設定，本次未儲存；草稿已保留。請重新載入最新設定後再調整。',true);}
  else notice($('rates-confirm').open?'rates-confirm-error':'rates-notice',error.message+' 草稿已保留；若結果尚未確認，請重新載入確認最新設定。',true);
 }finally{if(epoch===rateEpoch){ratePending=false;$('rates-confirm-action').disabled=false;$('rates-confirm-action').textContent='確認儲存';$('rates-confirm').querySelectorAll('[data-close]').forEach(b=>b.disabled=false);updateRates();}}
};
$('rates-confirm').addEventListener('cancel',e=>{if(ratePending)e.preventDefault();});
window.addEventListener('beforeunload',e=>{if(rateChanges().length){e.preventDefault();e.returnValue='';}});
resetRates();
