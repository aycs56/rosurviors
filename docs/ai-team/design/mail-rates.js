// V1.4 design only. In-memory preview; never contacts the game or admin API.
'use strict';
const rateFields=[
 {key:'drop.normalGear',group:'drop',label:'一般怪物裝備',hint:'0–100 倍，預設為原始機率',unit:'倍',value:1},
 {key:'drop.bossGear',group:'drop',label:'首領裝備',hint:'0–100 倍，保留每隻首領的獎池',unit:'倍',value:1},
 {key:'drop.normalCard',group:'drop',label:'一般怪物卡片',hint:'0–100%，難度與隊伍修正前的機率',unit:'%',value:0.01},
 {key:'drop.bossCard',group:'drop',label:'首領卡片',hint:'0–100%，原本不掉卡的場合仍不掉落',unit:'%',value:0.1},
 ...[100,100,100,100,90,80,60,40,30,20].map((value,i)=>({key:'refine.'+(i+1),group:'refine',label:`精煉 +${i} → +${i+1}`,hint:'成功率 0–100%',unit:'%',value})),
 ...gachaPreviewPools.map(p=>({key:'gacha.'+p.ball,group:'gacha',label:'卡片機率',hint:'0–100%，可輸入至小數第 3 位',unit:'%',value:0.1,pool:p}))
];
const rateDefaults=Object.fromEntries(rateFields.map(f=>[f.key,f.value]));
let rateSaved={...rateDefaults},rateDraft={...rateDefaults},rateVersion=1,rateServerVersion=1,rateTab='drop',ratePending=false,rateIntent='save';
const rateName=f=>f.pool?`${f.pool.name}・${f.label}`:f.label;
const rateId=key=>'setting-'+key.replaceAll('.','-');
const rateChanges=()=>rateFields.filter(f=>rateError(f)||Number(rateDraft[f.key])!==Number(rateSaved[f.key]));
const formatRate=(value,unit)=>`${Number(value).toLocaleString('zh-TW',{maximumFractionDigits:5})}${unit}`;
function rateError(f){const raw=rateDraft[f.key],n=Number(raw);if(String(raw).trim()===''||!Number.isFinite(n)||n<0||n>100||Math.abs(n*1000-Math.round(n*1000))>1e-7)return `請輸入 0–100${f.unit}，最多 3 位小數。`;return '';}
function rateRow(f){const id=rateId(f.key);return `<div class="rate-row" data-rate-row="${f.key}"><div class="rate-name"><label for="${id}">${esc(f.label)}</label><small id="${id}-hint">${f.hint}</small></div><div class="rate-value"><input id="${id}" data-rate="${f.key}" type="number" min="0" max="100" step="0.001" inputmode="decimal" value="${rateDraft[f.key]}" aria-describedby="${id}-hint ${id}-error" aria-label="${esc(rateName(f))}"><span>${f.unit}</span></div><span class="rate-default">${formatRate(f.value,f.unit)}</span><button class="secondary rate-reset" data-rate-reset="${f.key}" aria-label="還原${esc(rateName(f))}預設值">還原預設</button><p class="rate-error" id="${id}-error" hidden></p></div>`;}
function renderRates(){
 for(const group of ['drop','refine'])$(group+'-fields').innerHTML=rateFields.filter(f=>f.group===group).map(rateRow).join('');
 $('gacha-fields').innerHTML=rateFields.filter(f=>f.group==='gacha').map(f=>{const p=f.pool;return `<article class="gacha-card"><div class="gacha-title"><img src="${assets}items/${p.currency}.png" alt=""><div><h3>${esc(p.name)}</h3><p>${p.cards.length} 種卡片 · ${p.cosmetics.length} 種外觀</p></div></div>${rateRow(f)}<div class="gacha-balance"><span>外觀機率（自動計算）</span><strong id="balance-${p.ball}">99.9%</strong></div><details class="gacha-pool"><summary>查看獎池與單件機率</summary><p id="pool-odds-${p.ball}"></p><div class="gacha-prizes">${[...p.cards.map(c=>({...c,image:'icons/card.png'})),...p.cosmetics].map(x=>`<span><img src="${assets+x.image}" alt="">${esc(x.name)}</span>`).join('')}</div></details></article>`;}).join('');
 document.querySelectorAll('[data-rate]').forEach(el=>el.oninput=()=>{rateDraft[el.dataset.rate]=el.value;updateRates();});
 document.querySelectorAll('[data-rate-reset]').forEach(b=>b.onclick=()=>{const key=b.dataset.rateReset;rateDraft[key]=rateDefaults[key];$(rateId(key)).value=rateDraft[key];updateRates();});
 updateRates();
}
function updateRates(){
 const changed=rateChanges();
 for(const f of rateFields){const el=$(rateId(f.key)),err=rateError(f),row=el.closest('.rate-row');el.setAttribute('aria-invalid',String(!!err));$(el.id+'-error').textContent=err;$(el.id+'-error').hidden=!err;row.classList.toggle('changed',changed.includes(f));row.querySelector('button').disabled=ratePending||String(rateDraft[f.key])===String(f.value);el.disabled=ratePending;if(f.pool){const p=f.pool,v=Number(rateDraft[f.key]);$('balance-'+p.ball).textContent=err?'請修正卡片機率':formatRate(100-v,'%');$('pool-odds-'+p.ball).textContent=err?'卡片機率有效時，會顯示每件獎品的機率。':`每張卡片：${formatRate(v/p.cards.length,'%')}；每件外觀：${formatRate((100-v)/p.cosmetics.length,'%')}。顯示至小數第 5 位，計算保留完整精度。`;}}
 $('rates-dirty').textContent=changed.length?`${changed.length} 項變更尚未儲存`:'目前沒有未儲存的變更';
 $('rates-save').disabled=ratePending||!changed.length;
 $('rates-discard').disabled=ratePending||!changed.length;
 $('rates-reload').disabled=ratePending;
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
$('rates-save').onclick=()=>{const invalid=rateFields.find(f=>rateError(f));if(invalid){showRateTab(invalid.group);$(rateId(invalid.key)).focus();return notice('rates-notice','有設定值不符合範圍，請修正標示的欄位。',true);}ratesConfirm('save');};
$('rates-discard').onclick=()=>ratesConfirm('discard');
$('rates-reload').onclick=()=>rateChanges().length?ratesConfirm('reload'):reloadRates();
function reloadRates(){if(shouldFail())return notice('rates-notice','無法讀取最新設定，請稍後再按「重新載入」。目前畫面與草稿已保留。',true);rateDraft={...rateSaved};rateVersion=rateServerVersion;renderRates();notice('rates-notice','已載入最新設定。');}
$('rates-confirm-action').onclick=async()=>{
 if(ratePending)return;
 if(rateIntent!=='save'){$('rates-confirm').close();if(rateIntent==='reload')reloadRates();else{rateDraft={...rateSaved};renderRates();notice('rates-notice','已捨棄草稿，遊戲設定沒有變更。');}return;}
 ratePending=true;$('rates-confirm-action').disabled=true;$('rates-confirm-action').textContent='儲存中…';$('rates-confirm').querySelectorAll('[data-close]').forEach(b=>b.disabled=true);updateRates();await new Promise(r=>setTimeout(r,450));
 ratePending=false;$('rates-confirm-action').disabled=false;$('rates-confirm-action').textContent='確認儲存';$('rates-confirm').querySelectorAll('[data-close]').forEach(b=>b.disabled=false);updateRates();
 if(shouldFail())return notice('rates-confirm-error','尚未完成儲存，草稿已保留。請重試或取消返回。',true);
 if(rateVersion!==rateServerVersion){$('rates-confirm').close();return notice('rates-notice','其他管理員已更新設定，本次未儲存。請重新載入最新設定後再調整。',true);}
 rateSaved=Object.fromEntries(rateFields.map(f=>[f.key,Number(rateDraft[f.key])]));rateDraft={...rateSaved};rateVersion=++rateServerVersion;$('rates-confirm').close();renderRates();$('rates-updated').textContent=`最近修改：${currentActor} · 剛剛`;notice('rates-notice','設定已儲存。掉落從下一場副本生效；精煉與扭蛋從下一次操作生效。');
};
$('rates-confirm').addEventListener('cancel',e=>{if(ratePending)e.preventDefault();});
$('demo-rates-conflict').onclick=()=>{rateServerVersion++;notice('rates-notice','設計情境：另一位管理員已儲存，請嘗試儲存你的草稿以查看衝突提示。',true);location.hash='rates';};
$('demo-expired').onclick=()=>{notice('login-error','登入已逾時，請重新登入。此預覽保留尚未儲存的機率草稿。',true);location.hash='login';};
window.addEventListener('beforeunload',e=>{if(rateChanges().length){e.preventDefault();e.returnValue='';}});
renderRates();
