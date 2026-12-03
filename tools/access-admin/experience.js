// Base and Job EXP use independent versions and drafts from probability settings.
'use strict';
const experienceFields=[{key:'base',label:'角色等級經驗倍率',hint:'影響角色等級（Base EXP），不改變局內選技能卡的升級速度。'},
 {key:'job',label:'職業等級經驗倍率',hint:'影響職業等級（Job EXP），保留轉職條件與職業等級上限。'}];
let xpSaved=null,xpDraft={},xpDefaults={},xpVersion=0,xpBusy=false,xpEpoch=0,xpIntent='save';
const xpValid=value=>String(value??'').trim()!==''&&Number.isFinite(Number(value))&&Number(value)>=0&&Number(value)<=100&&Math.abs(Number(value)*1000-Math.round(Number(value)*1000))<=1e-7;
const xpChanges=()=>xpSaved?experienceFields.filter(f=>!xpValid(xpDraft[f.key])||Number(xpDraft[f.key])!==xpSaved[f.key]):[];
const xpFormat=value=>`${Number(value).toLocaleString('zh-TW',{maximumFractionDigits:3})} 倍`;
function resetExperience(){xpEpoch++;xpSaved=null;xpDraft={};xpDefaults={};xpBusy=false;$('experience-fields').replaceChildren();$('experience-save').disabled=$('experience-discard').disabled=true;$('experience-reload').disabled=false;$('experience-dirty').textContent='目前沒有未儲存的變更';$('experience-updated').textContent='尚未載入設定';$('experience-confirm-action').disabled=false;$('experience-confirm').querySelectorAll('[data-close]').forEach(b=>b.disabled=false);notice('experience-notice','');}
function acceptExperience(body){
 if(!Number.isSafeInteger(body.version)||body.version<0||!body.values||!body.defaults||Object.keys(body.values).length!==2||!experienceFields.every(f=>typeof body.values[f.key]==='number'&&xpValid(body.values[f.key])&&body.defaults[f.key]===1))throw Error('經驗值設定不完整，請重新載入。');
 xpVersion=body.version;xpSaved={...body.values};xpDraft={...body.values};xpDefaults={...body.defaults};
 $('experience-updated').textContent=body.updatedAt?`最近修改：${body.updatedBy||'管理員'} · ${new Date(body.updatedAt).toLocaleString('zh-TW')}`:'目前使用遊戲預設值';renderExperience();
}
function renderExperience(){
 $('experience-fields').innerHTML=experienceFields.map(f=>`<div class="rate-row" data-xp-row="${f.key}"><div class="rate-name"><label for="experience-${f.key}">${f.label}</label><small id="experience-${f.key}-hint">${f.hint}</small></div><div class="rate-value"><input id="experience-${f.key}" data-xp="${f.key}" type="number" min="0" max="100" step="0.001" inputmode="decimal" value="${xpDraft[f.key]}" aria-describedby="experience-${f.key}-hint experience-${f.key}-error"><span>倍</span></div><span class="rate-default">1 倍</span><button class="secondary rate-reset" data-xp-reset="${f.key}" aria-label="還原${f.label}預設值">還原預設</button><p class="rate-error" id="experience-${f.key}-error" hidden></p></div>`).join('');
 for(const input of document.querySelectorAll('[data-xp]'))input.oninput=()=>{xpDraft[input.dataset.xp]=input.value;updateExperience();};
 for(const button of document.querySelectorAll('[data-xp-reset]'))button.onclick=()=>{const k=button.dataset.xpReset;xpDraft[k]=xpDefaults[k];$('experience-'+k).value=xpDraft[k];updateExperience();};
 updateExperience();
}
function updateExperience(){
 if(!xpSaved)return;
 for(const f of experienceFields){const el=$('experience-'+f.key),error=!xpValid(xpDraft[f.key]),row=el.closest('[data-xp-row]');el.disabled=xpBusy;el.setAttribute('aria-invalid',String(error));$(el.id+'-error').textContent=error?'請輸入 0–100 倍，最多 3 位小數。':'';$(el.id+'-error').hidden=!error;row.classList.toggle('changed',xpChanges().includes(f));row.querySelector('button').disabled=xpBusy||Number(xpDraft[f.key])===xpDefaults[f.key];}
 const n=xpChanges().length;$('experience-dirty').textContent=n?`${n} 項變更尚未儲存`:'目前沒有未儲存的變更';$('experience-save').disabled=$('experience-discard').disabled=xpBusy||!n;
}
async function loadExperience(){if(!xpSaved&&!xpBusy)await reloadExperience();}
async function reloadExperience(){
 if(xpBusy)return;const epoch=xpEpoch;xpBusy=true;$('experience-reload').disabled=true;updateExperience();
 try{const body=await api('experience/get');if(epoch!==xpEpoch||!signedIn)return;acceptExperience(body);notice('experience-notice','已載入最新設定。');}
 catch(error){if(epoch===xpEpoch)notice('experience-notice',error.message+' 草稿已保留，可重新載入再試。',true);}
 finally{if(epoch===xpEpoch){xpBusy=false;$('experience-reload').disabled=false;updateExperience();}}
}
function confirmExperience(intent){
 xpIntent=intent;notice('experience-confirm-error','');$('experience-confirm-title').textContent=intent==='save'?'確認儲存經驗倍率':intent==='reload'?'重新載入最新設定':'捨棄未儲存的變更';
 $('experience-confirm-description').textContent=intent==='save'?'適用全伺服器玩家，從下一場副本生效；進行中的副本維持原倍率。':'目前草稿會被捨棄，回到已儲存的設定。';
 $('experience-diff').innerHTML=intent==='save'?xpChanges().map(f=>`<div><span>${f.label}</span><strong>${xpFormat(xpSaved[f.key])} → ${xpFormat(xpDraft[f.key])}</strong></div>`).join(''):'';
 $('experience-confirm-action').textContent=intent==='save'?'確認儲存':intent==='reload'?'重新載入':'捨棄變更';$('experience-confirm').showModal();
}
$('experience-save').onclick=()=>{const invalid=experienceFields.find(f=>!xpValid(xpDraft[f.key]));if(invalid){$('experience-'+invalid.key).focus();return notice('experience-notice','請修正標示的經驗倍率。',true);}confirmExperience('save');};
$('experience-reload').onclick=()=>xpChanges().length?confirmExperience('reload'):reloadExperience();
$('experience-discard').onclick=()=>confirmExperience('discard');
$('experience-confirm-action').onclick=async()=>{
 if(xpBusy)return;
 if(xpIntent!=='save'){$('experience-confirm').close();if(xpIntent==='reload')await reloadExperience();else{xpDraft={...xpSaved};renderExperience();notice('experience-notice','已捨棄草稿，經驗倍率沒有變更。');}return;}
 const epoch=xpEpoch;xpBusy=true;$('experience-confirm-action').disabled=true;$('experience-confirm-action').textContent='儲存中…';$('experience-confirm').querySelectorAll('[data-close]').forEach(b=>b.disabled=true);updateExperience();
 try{const body=await api('experience/save',{version:xpVersion,values:Object.fromEntries(experienceFields.map(f=>[f.key,Number(xpDraft[f.key])]))});if(epoch!==xpEpoch||!signedIn)return;acceptExperience(body);$('experience-confirm').close();notice('experience-notice','經驗倍率已儲存，從下一場副本生效。');}
 catch(error){if(epoch!==xpEpoch)return;if(error.status===409){$('experience-confirm').close();notice('experience-notice','其他管理員已更新設定，本次未儲存；草稿已保留。請重新載入後再調整。',true);}else notice('experience-confirm-error',error.message+' 草稿已保留；可重新載入確認儲存結果。',true);}
 finally{if(epoch===xpEpoch){xpBusy=false;$('experience-confirm-action').disabled=false;$('experience-confirm-action').textContent='確認儲存';$('experience-confirm').querySelectorAll('[data-close]').forEach(b=>b.disabled=false);updateExperience();}}
};
$('experience-confirm').addEventListener('cancel',e=>{if(xpBusy)e.preventDefault();});
window.addEventListener('beforeunload',e=>{if(xpChanges().length){e.preventDefault();e.returnValue='';}});
resetExperience();
