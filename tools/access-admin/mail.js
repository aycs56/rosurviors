'use strict';
const $=id=>document.getElementById(id);
const launchKey=location.hash.slice(1);window.history.replaceState(null,'','/');
const assets='/assets/';
const qualities=['普通','優良','稀有','史詩','傳說','聖物'];
let items=[],players=[],admins=[],entranceAccounts=[],mailHistory=[],currentActor='',signedIn=false;
let step=1,attachments=new Map(),recipients=new Set(),mode='selected',busy=false,adminAction=null,entranceAction,entranceFilter='all',preview=null,uncertain=false,draftOpen=false;
const date=v=>v?new Date(v).toLocaleString('zh-TW'):'尚未登入';
const esc = text => String(text).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const icon = name => `<svg class="icon" aria-hidden="true"><use href="#i-${name}"/></svg>`;
const notice=(id,text,error=false)=>{const e=$(id);e.textContent=text;e.hidden=!text;e.className='alert '+(error?'error':'success');};
function labelTables(){for(const id of ['admin-rows','history-rows']){const body=$(id),labels=[...body.closest('table').querySelectorAll('th')].map(e=>e.textContent);for(const row of body.rows)for(let i=0;i<row.cells.length;i++)if(row.cells[i].colSpan===1)row.cells[i].dataset.label=labels[i];}}
function counts(){$('title-count').textContent=`${$('mail-title').value.length} / 80 字`;$('body-count').textContent=`${$('mail-body').value.length.toLocaleString()} / 4,000 字 · 保留換行，使用純文字`;}
function renderStep(){window.mailItemTooltip?.hide();for(let n=1;n<=4;n++){$(`step-${n}`).hidden=n!==step;const li=document.querySelectorAll('.steps li')[n-1];li.className=n===step?'active':n<step?'done':'';if(n===step)li.setAttribute('aria-current','step');else li.removeAttribute('aria-current');}$('wizard-back').hidden=step===1;$('wizard-next').innerHTML=step===4?`確認發送給 ${chosenPlayers().length} 位玩家`:`下一步${icon('arrow')}`;$('wizard-next').disabled=step===4&&!$('send-consent').checked;if(step===4)renderReview();$('wizard').scrollTop=0;}
function selectedItem(key){return items.find(i=>i.key===key);}
function renderCatalog(){window.mailItemTooltip?.hide();const query=$('item-search').value.trim().toLowerCase(),filter=$('item-filter').value;const found=items.filter(i=>(filter==='all'||filter===i.category)&&`${i.name} ${i.id}`.toLowerCase().includes(query));$('catalog').innerHTML=found.map((i,index)=>`<div class="item-pick"><input type="checkbox" id="mail-pick-${index}" aria-label="選擇${esc(i.name)}" data-item="${i.key}" ${attachments.has(i.key)?'checked':''}>${itemImage(i)}<label class="item-pick-label" for="mail-pick-${index}"><b>${esc(i.name)}</b><small>${i.category} · #${i.id}<br>${esc(i.info)}</small></label></div>`).join('')||'<p class="empty-cell">沒有符合的附件，請換個名稱或類別搜尋。</p>';$('catalog').querySelectorAll('[data-item]').forEach(e=>e.onchange=()=>{if(e.checked){if(attachments.size>=20){e.checked=false;return notice('wizard-error','最多選擇 20 項附件。',true);}attachments.set(e.dataset.item,{count:1,quality:0,refine:0});}else attachments.delete(e.dataset.item);renderSelected();});}
function renderSelected(){window.mailItemTooltip?.hide();
 $('attachment-count').textContent=`已選 ${attachments.size} 項`;
 const rows=[...attachments].map(([key,value])=>{const i=selectedItem(key),gear=i.category==='裝備';return `<tr class="picked-row"><td><div class="picked-identity">${itemImage(i,true)}<span class="picked-label">${esc(i.name)}${gear&&!i.refinable?'<small>無法精煉</small>':''}</span></div></td><td><input type="number" min="1" max="${i.max}" step="1" value="${value.count}" data-count="${key}" aria-label="${esc(i.name)}數量"></td><td>${gear?`<select data-quality="${key}" aria-label="${esc(i.name)}品質">${qualities.map((q,n)=>`<option value="${n}" ${value.quality===n?'selected':''}>${q}</option>`).join('')}</select>`:'<span class="picked-na" aria-label="品質不適用">—</span>'}</td><td>${gear?`<select data-refine="${key}" aria-label="${esc(i.name)}精煉" ${i.refinable?'':'disabled'}>${Array.from({length:11},(_,n)=>`<option value="${n}" ${value.refine===n?'selected':''}>+${n}</option>`).join('')}</select>`:'<span class="picked-na" aria-label="精煉不適用">—</span>'}</td><td><button class="quiet" data-remove="${key}" aria-label="移除${esc(i.name)}">移除</button></td></tr>${gear?affixEditor(key,i,value):''}`;}).join('');
 $('picked-summary').innerHTML=rows?`<p class="picked-scroll-hint">可左右捲動查看品質與精煉欄位。</p><div class="picked-table-scroll" role="region" aria-label="已選附件，可捲動" tabindex="0"><table class="picked-table"><caption class="sr-only">已選附件</caption><colgroup><col class="picked-name-col"><col class="picked-count-col"><col class="picked-quality-col"><col class="picked-refine-col"><col class="picked-action-col"></colgroup><thead><tr><th scope="col">物品</th><th scope="col">數量</th><th scope="col">品質</th><th scope="col">精煉</th><th scope="col"><span class="sr-only">操作</span></th></tr></thead><tbody>${rows}</tbody></table></div>${[...attachments.keys()].some(key=>selectedItem(key).category==='裝備')?'<p class="picked-help">每列裝備共用品質、精煉與詞條種類；未指定的詞條依原規則隨機產生，卡槽依品質決定，基礎階級維持 Tier 1。無法精煉的裝備固定為 +0。</p>':''}${[...attachments.keys()].some(key=>selectedItem(key).category==='扭蛋外觀')?'<p class="picked-help">外觀每個帳號解鎖一次；已擁有時轉為該獎池 1 枚碎片。</p>':''}`:'<p class="muted">尚未選擇附件，將以通知信寄出。</p>';
 for(const field of ['count','quality','refine'])$('picked-summary').querySelectorAll(`[data-${field}]`).forEach(e=>e.oninput=()=>{const value=attachments.get(e.dataset[field]);value[field]=e.value===''?NaN:Number(e.value);if(field==='quality'){delete value.affixes;renderSelected();const select=[...$('picked-summary').querySelectorAll('[data-quality]')].find(el=>el.dataset.quality===e.dataset.quality);select.focus();}});
 bindAffixFields();
 $('picked-summary').querySelectorAll('[data-remove]').forEach(e=>e.onclick=()=>{attachments.delete(e.dataset.remove);renderCatalog();renderSelected();});
}
const attachmentList=()=>[...attachments].map(([key,value])=>selectedItem(key).category==='裝備'?{key,count:value.count,quality:value.quality,refine:value.refine,...(value.affixes?{affixes:[...value.affixes]}:{})}:{key,count:value.count});
const affixSlots=(item,value)=>item.affixChoices?.[value.quality]||[];
function affixEditor(key,item,value){
 const slots=affixSlots(item,value),labels={attribute:'基本屬性',offense:'攻擊詞條',defense:'防禦詞條',skill:'技能詞條'};
 return `<tr class="affix-row"><td colspan="5"><details class="affix-editor" data-affix-editor="${key}"><summary>詞條 · ${slots.length?`${slots.length} 項可設定`:'普通品質無詞條'}</summary><p>可指定詞條種類，或保留隨機。數值依遊戲原規則產生；相同裝備的每件獎勵各自固定結果。</p><div class="affix-fields">${slots.map((slot,n)=>`<label>${labels[slot.kind]||'詞條'} ${n+1}<select data-affix="${key}" data-slot="${n}" aria-label="${esc(item.name)}第 ${n+1} 項詞條"><option value="">隨機（原規則）</option>${slot.options.map(option=>`<option value="${esc(option.id)}" ${value.affixes?.[n]===option.id?'selected':''}>${esc(option.label)}</option>`).join('')}</select></label>`).join('')}</div></details></td></tr>`;
}
function bindAffixFields(){
 for(const select of $('picked-summary').querySelectorAll('[data-affix]'))select.onchange=()=>{
  const value=attachments.get(select.dataset.affix),slots=affixSlots(selectedItem(select.dataset.affix),value),n=Number(select.dataset.slot),chosen=select.value||null;
  const next=value.affixes?[...value.affixes]:slots.map(()=>null);
  if(chosen&&slots[n].kind==='attribute'&&slots.some((slot,index)=>index!==n&&slot.kind==='attribute'&&next[index]===chosen)){select.value=next[n]||'';return notice('wizard-error','同一件裝備的基本屬性詞條不能重複，請選擇其他種類。',true);}
  next[n]=chosen;if(next.some(Boolean))value.affixes=next;else delete value.affixes;notice('wizard-error','');
 };
}
function attachmentError(){
 for(const [key,value] of attachments){const item=selectedItem(key);if(!item||!Number.isInteger(value.count)||value.count<1||value.count>item.max)return '請修正附件數量：裝備 1–10、寵物蛋／扭蛋外觀 1、卡普拉點數 1–999,999,999，其他附件 1–9,999，且必須是整數。';if(item.category==='裝備'&&(!Number.isInteger(value.quality)||value.quality<0||value.quality>5||!Number.isInteger(value.refine)||value.refine<0||value.refine>10||(!item.refinable&&value.refine!==0)))return '請選擇有效品質與精煉等級；無法精煉的裝備固定為 +0。';}
 return '';
}

function visiblePlayers(){const q=$('player-search').value.trim().toLowerCase();return players.filter(p=>`${p.name} ${p.char}`.toLowerCase().includes(q));}
function renderPlayers(){$('players').innerHTML=visiblePlayers().map(p=>`<label class="player-pick"><input type="checkbox" data-player="${p.id}" ${recipients.has(p.id)?'checked':''}><span><b>${esc(p.name)}</b><small>${esc(p.char)}</small></span><span class="status-tag">遊戲帳號</span></label>`).join('')||'<p class="empty-cell">沒有符合的玩家，請換個關鍵字。</p>';$('player-count').textContent=`已選 ${recipients.size} 位 · 搜尋結果 ${visiblePlayers().length} 位`;$('players').querySelectorAll('[data-player]').forEach(e=>e.onchange=()=>{const id=Number(e.dataset.player);e.checked?recipients.add(id):recipients.delete(id);renderPlayers();});}
function setMode(){mode=document.querySelector('[name="audience"]:checked').value;$('player-picker').hidden=mode==='everyone';$('everyone-note').hidden=mode!=='everyone';$('everyone-note').querySelector('h3').textContent=`將寄給 ${players.length} 個遊戲帳號`;}
function chosenPlayers(){if(step===4&&preview)return preview.recipients;return players.filter(p=>mode==='everyone'||recipients.has(p.id));}
function renderReview(){$('review-title').textContent=$('mail-title').value.trim();$('review-body').textContent=$('mail-body').value.trim();$('review-audience').textContent=`${mode==='everyone'?'全體':'指定'} · ${chosenPlayers().length} 位`;$('review-players').textContent=chosenPlayers().map(p=>p.name).join('、');$('review-attachments').innerHTML=attachmentDetails(preview?.selected||attachmentList().map(entry=>({...selectedItem(entry.key),...entry})));}
function renderAdmins(){const q=$('admin-search').value.trim().toLowerCase(),filter=$('admin-filter').value;const found=admins.filter(a=>a.name.toLowerCase().includes(q)&&(filter==='all'||a.active===(filter==='active')));$('admin-rows').innerHTML=found.map(a=>`<tr><td class="admin-name">${esc(a.name)}${a.name===currentActor?'<small>目前登入</small>':''}</td><td>${a.protected?'<span class="tag-owner">主要管理員</span>':'管理員'}</td><td><span class="status-tag ${a.active?'':'off'}">${a.active?'啟用中':'已停用'}</span></td><td>${a.protected?'<span class="lock-hint">受保護 · 無法停用或刪除</span>':a.name===currentActor?'<span class="lock-hint">無法停用或刪除自己</span>':`<div class="row-actions"><button class="quiet" data-admin="${a.id}" data-action="${a.active?'disable':'enable'}">${a.active?'停用':'啟用'}</button><button class="quiet delete" data-admin="${a.id}" data-action="delete">刪除</button></div>`}</td></tr>`).join('')||'<tr><td colspan="4" class="empty-cell">沒有符合的管理員。</td></tr>';$('admin-count').textContent=`顯示 ${found.length} / ${admins.length} 位`;$('admin-rows').querySelectorAll('[data-action]').forEach(b=>b.onclick=()=>openAdminAction(Number(b.dataset.admin),b.dataset.action));}
function openAdminAction(id,action){const a=admins.find(x=>x.id===id);if(!a||a.protected||a.name===currentActor)return;adminAction={id,action};const label={enable:'啟用',disable:'停用',delete:'刪除'}[action];$('admin-confirm-title').textContent=`${label}「${a.name}」？`;$('admin-confirm-text').textContent=action==='enable'?'啟用後，這位管理員可重新登入並使用所有後台功能。':action==='disable'?'這位管理員會立即登出。之後可重新啟用，玩家角色與存檔不受影響。':'這位管理員會立即登出，帳號無法復原。發送紀錄及玩家資料會保留。';$('delete-confirm-field').hidden=action!=='delete';$('delete-admin-name').value='';$('admin-confirm-action').textContent=`確認${label}`;$('admin-confirm-action').className=action==='enable'?'primary':'danger';notice('confirm-error','');$('admin-confirm').showModal();}
function renderEntrance(){const q=$('search').value.trim().toLowerCase(),found=entranceAccounts.filter(a=>a.name.toLowerCase().includes(q)&&(entranceFilter==='all'||a.active===(entranceFilter==='active')));$('total-count').textContent=entranceAccounts.length;$('active-count').textContent=entranceAccounts.filter(a=>a.active).length;$('disabled-count').textContent=entranceAccounts.filter(a=>!a.active).length;$('account-rows').innerHTML=found.map(a=>`<tr><td data-label="帳號"><b>${esc(a.name)}</b></td><td data-label="狀態"><span class="status-tag ${a.active?'':'off'}">${a.active?'啟用中':'已停用'}</span></td><td data-label="建立日期">${esc(date(a.created_at))}</td><td data-label="最後登入">${esc(date(a.last_login))}</td><td data-label="操作"><div class="row-actions"><button class="quiet" data-entry="${a.id}" data-entry-action="${a.active?'disable':'enable'}">${a.active?'停用':'啟用'}</button><button class="quiet delete" data-entry="${a.id}" data-entry-action="delete">刪除</button></div></td></tr>`).join('')||'<tr><td colspan="5" class="empty-cell">沒有符合的入口帳號。</td></tr>';$('result-count').textContent=`顯示 ${found.length} / ${entranceAccounts.length} 個帳號`;$('account-rows').querySelectorAll('[data-entry]').forEach(b=>b.onclick=()=>{const a=entranceAccounts.find(x=>x.id===Number(b.dataset.entry));entranceAction={id:a.id,action:b.dataset.entryAction};const label={delete:'刪除',disable:'停用',enable:'啟用'}[entranceAction.action];$('access-confirm-title').textContent=`${label}「${a.name}」？`;$('confirm-description').textContent=entranceAction.action==='enable'?'玩家可重新登入遊戲入口。':'入口登入資格將撤銷，遊戲角色與存檔會保留。';$('delete-label').hidden=$('delete-name').hidden=entranceAction.action!=='delete';$('delete-name').value='';$('confirm-action').textContent=`確認${label}`;notice('access-confirm-error','');$('confirm-dialog').showModal();});}
const remembered=createRememberedLogin({scope:'admin',username:$('login-name'),password:$('login-password'),checkbox:$('login-remember')});
function loginView(text='') {
  signedIn=false;
  for(const dialog of document.querySelectorAll('dialog[open]'))dialog.close();
  $('login-screen').hidden=false;$('console').hidden=true;$('logout').hidden=true;$('actor-label').hidden=true;
  $('login-password').value='';notice('login-error',text,!!text);
}
async function api(action,data={}) {
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),35000);
  try {
    const response=await fetch('/api/'+action,{method:'POST',credentials:'same-origin',signal:controller.signal,headers:{'Content-Type':'application/json','X-Admin-Key':launchKey},body:JSON.stringify(data)});
    const body=await response.json();
    if(!response.ok){if(response.status===401||response.status===403)loginView(body.error);const error=new Error(body.error||'操作未完成，請重試。');error.status=response.status;throw error;}
    return body;
  }catch(error){if(error.name==='AbortError'||error instanceof TypeError){const pending=new Error('連線中斷或結果尚未確認。請確認服務仍啟動，再重試同一次操作。');pending.uncertain=true;throw pending;}throw error;}
  finally{clearTimeout(timer);}
}
async function task(button,errorId,work){if(button.disabled)return;button.disabled=true;try{await work();}catch(e){notice(errorId,e.message,true);}finally{button.disabled=false;}}
function showView(){
  if(!signedIn)return;
  const requested=location.hash.slice(1),view=['access','mail','history','rates','experience','admins'].includes(requested)?requested:'mail';
  $('login-screen').hidden=true;$('console').hidden=false;$('logout').hidden=false;$('actor-label').hidden=false;
  for(const name of ['access','mail','history','rates','experience','admins']){$('screen-'+name).hidden=view!==name;document.querySelector(`[data-view="${name}"]`).setAttribute('aria-current',view===name?'page':'false');}
  if(view==='rates')loadRates();if(view==='experience')loadExperience();if(view==='access')refreshEntrance();if(view==='history')refreshHistory();if(view==='admins')refreshAdmins();
}
window.addEventListener('hashchange',showView);
$('login-form').onsubmit=async e=>{
  e.preventDefault();const username=$('login-name').value.trim(),password=$('login-password').value;
  await task(e.currentTarget.querySelector('button'),'login-error',async()=>{
    await api('login',{username,password});await remembered.save(username,password);
    const status=await api('status');
    if(currentActor&&currentActor!==status.actor.name){resetRates();resetExperience();draftOpen=false;preview=null;uncertain=false;attachments.clear();recipients.clear();$('mail-body').value='';$('mail-title').value='';}
    currentActor=status.actor.name;signedIn=true;$('actor-label').textContent=currentActor;$('login-password').value='';notice('login-error','');
    showView();
    if(draftOpen){$('wizard').showModal();renderStep();$('wizard-back').disabled=uncertain;}
  });
};
$('logout').onclick=()=>task($('logout'),'admin-status',async()=>{await api('logout');resetRates();resetExperience();draftOpen=false;preview=null;uncertain=false;items=[];players=[];admins=[];entranceAccounts=[];mailHistory=[];loginView('已登出管理後台。');});
async function openComposer(){
  if(busy)return;busy=true;
  step=1;attachments=new Map();recipients=new Set();mode='selected';preview=null;uncertain=false;draftOpen=true;
  $('mail-title').value='';$('mail-body').value='';$('item-search').value='';$('item-filter').value='all';$('player-search').value='';$('send-consent').checked=false;
  document.querySelector('[name="audience"][value="selected"]').checked=true;
  notice('wizard-error','');counts();renderStep();$('wizard').showModal();$('mail-title').focus();$('wizard-next').disabled=true;
  try{const values=await Promise.all([api('catalog'),api('players')]);items=values[0].items;players=values[1].players;renderCatalog();renderSelected();renderPlayers();setMode();}
  catch(e){notice('wizard-error',e.message,true);}
  finally{busy=false;$('wizard-next').disabled=false;}
}
$('compose').onclick=$('compose-secondary').onclick=openComposer;
function closeComposer(){if(busy||uncertain)return;draftOpen=false;$('wizard').close();}
$('close-wizard').onclick=$('cancel-wizard').onclick=closeComposer;
$('wizard').addEventListener('cancel',e=>{if(busy||uncertain)e.preventDefault();else draftOpen=false;});
$('mail-title').oninput=$('mail-body').oninput=counts;
$('item-search').oninput=$('item-filter').onchange=renderCatalog;
$('clear-attachments').onclick=()=>{attachments.clear();renderCatalog();renderSelected();};
$('player-search').oninput=renderPlayers;
$('select-visible').onclick=()=>{visiblePlayers().forEach(p=>recipients.add(p.id));renderPlayers();};
$('clear-players').onclick=()=>{recipients.clear();renderPlayers();};
document.querySelectorAll('[name="audience"]').forEach(e=>e.onchange=setMode);
$('send-consent').onchange=()=>{$('wizard-next').disabled=!$('send-consent').checked;};
$('wizard-back').onclick=()=>{if(busy||uncertain)return;step--;preview=null;notice('wizard-error','');renderStep();};
$('wizard-next').onclick=async()=>{
  if(busy)return;notice('wizard-error','');
  if(step===1&&(!$('mail-title').value.trim()||!$('mail-body').value.trim()))return notice('wizard-error','請填寫信件標題與內容。',true);
  if(step===2&&attachmentError())return notice('wizard-error',attachmentError(),true);
  if(step<3){step++;renderStep();return;}
  if(step===4&&!$('send-consent').checked)return;
  busy=true;$('wizard-next').disabled=true;$('wizard-back').disabled=true;
  try{
    if(step===3){
      preview=await api('mail/preview',{title:$('mail-title').value,body:$('mail-body').value,mode,recipients:[...recipients],entries:attachmentList()});
      step=4;$('send-consent').checked=false;renderStep();
    }else{
      $('wizard-next').textContent='發送中…';
      const receipt=await api('mail/send',{token:preview.token});
      uncertain=false;draftOpen=false;$('wizard').close();location.hash='history';await refreshHistory();
      notice('history-notice',`已發送給 ${receipt.delivered} 位玩家。每個帳號收到一封，附件各可領取一次。`);
    }
  }catch(e){
    if(step===4&&(e.uncertain||e.status>=500))uncertain=true;
    if(step===4&&e.status===409)uncertain=false;
    notice('wizard-error',e.message+(uncertain?' 請按「確認發送」重試，系統會確認同一封信，不會重複發送。':''),true);
  }finally{busy=false;$('wizard-back').disabled=uncertain;renderStep();}
};
function attachmentDetails(list){return list.length?list.map(i=>{
 const gear=i.category==='裝備'||i.key?.startsWith('gear:'),cosmetic=i.category==='扭蛋外觀'||i.key?.startsWith('cosmetic:');
 return `<div class="attachment-chip"><img loading="lazy" src="${assets+esc(i.image)}" alt=""><span>${esc(i.name)} <b>× ${i.count.toLocaleString()}</b>${gear?`<small>${esc(qualities[i.quality||0])} · 精煉 +${Number(i.refine||0)}</small>`:cosmetic?'<small>外觀解鎖 · 已有則轉碎片</small>':''}${attachmentAffixes(i)}</span></div>`;
}).join(''):'<span class="muted">沒有附件</span>';}
function attachmentAffixes(item){
 if(Array.isArray(item.affixLabels)&&item.affixLabels.length)return item.affixLabels.map((labels,index)=>`<small>${item.affixLabels.length>1?`第 ${index+1} 件 · `:''}${labels.length?'固定詞條':'無詞條'}</small><ul class="attachment-affixes">${labels.map(label=>`<li>${esc(label)}</li>`).join('')}</ul>`).join('');
 const slots=selectedItem(item.key)?.affixChoices?.[item.quality]||[];
 if(!Array.isArray(item.affixes)||!item.affixes.length)return '';
 const labels=item.affixes.map((choice,n)=>choice===null?'隨機（原規則）':typeof choice==='string'?(slots[n]?.options.find(option=>option.id===choice)?.label||choice):choice.label||choice.name||'').filter(Boolean);
 return labels.length?`<ul class="attachment-affixes">${labels.map(label=>`<li>${esc(label)}</li>`).join('')}</ul>`:'';
}
function renderHistory(){
  const query=$('history-search').value.trim().toLowerCase(),filter=$('history-filter').value;
  const found=mailHistory.filter(m=>(filter==='all'||m.mode===filter)&&`${m.title} ${m.sender}`.toLowerCase().includes(query));
  $('history-rows').innerHTML=found.map(m=>`<tr><td><b>${esc(m.title)}</b><small>${esc(date(m.at))}</small></td><td>${m.mode==='everyone'?'全體玩家':'指定玩家'}<small>已送達 ${m.recipients.length} 位</small></td><td>${m.attachments.length?`${m.claimed} / ${m.recipients.length}`:'無附件'}</td><td>${esc(m.sender)}</td><td><button class="quiet" data-detail="${m.id}">查看</button></td></tr>`).join('')||'<tr><td colspan="5" class="empty-cell">沒有符合的發送紀錄。</td></tr>';
  $('history-count').textContent=`顯示 ${found.length} / ${mailHistory.length} 筆`;labelTables();
  $('history-rows').querySelectorAll('[data-detail]').forEach(b=>b.onclick=()=>task(b,'history-notice',async()=>{
    const {mail:m}=await api('mail/detail',{id:Number(b.dataset.detail)});
    $('detail-content').innerHTML=`<p class="detail-meta">發送人：${esc(m.sender)} · ${esc(date(m.at))}<br>對象：${m.mode==='everyone'?'全體玩家':'指定玩家'} · ${m.recipients.length} 位</p><article class="letter-preview"><h2>${esc(m.title)}</h2><p>${esc(m.body)}</p><div class="letter-attachments">${attachmentDetails(m.attachments)}</div></article><div class="detail-stats">已送達 ${m.recipients.length} 位 · ${m.attachments.length?`已領取 ${m.claimed} 位`:'沒有附件'}<br><span class="muted">${esc(m.recipients.map(p=>p.name).join('、'))}</span></div>`;$('history-detail').showModal();
  }));
}
async function refreshHistory(){try{const r=await api('mail/history');if(!signedIn)return;mailHistory=r.history;renderHistory();}catch(e){notice('history-notice',e.message,true);}}
$('history-search').oninput=$('history-filter').onchange=renderHistory;$('refresh-history').onclick=refreshHistory;
async function refreshAdmins(){try{const r=await api('admin/list');if(!signedIn)return;admins=r.administrators.map(a=>({...a,active:a.enabled}));renderAdmins();labelTables();}catch(e){notice('admin-notice',e.message,true);}}
$('admin-search').oninput=$('admin-filter').onchange=()=>{renderAdmins();labelTables();};
$('add-admin').onclick=()=>{$('create-admin-form').reset();notice('create-error','');$('admin-create').showModal();$('new-admin-name').focus();};
$('create-admin-form').onsubmit=async e=>{
  e.preventDefault();const username=$('new-admin-name').value.trim(),password=$('new-admin-password').value;
  if(password!==$('new-admin-confirm').value)return notice('create-error','兩次密碼不一致，請重新確認。',true);
  await task(e.currentTarget.querySelector('[type=submit]'),'create-error',async()=>{await api('admin/create',{username,password});$('create-admin-form').reset();$('admin-create').close();await refreshAdmins();notice('admin-notice',`已新增管理員「${username}」。`);});
};
$('admin-confirm-action').onclick=()=>task($('admin-confirm-action'),'confirm-error',async()=>{
  const a=admins.find(x=>x.id===adminAction.id);if(!a)return;
  await api('admin/'+adminAction.action,{id:a.id,name:$('delete-admin-name').value});$('admin-confirm').close();await refreshAdmins();notice('admin-notice','管理員狀態已更新。');
});
async function refreshEntrance(){try{const r=await api('list');if(!signedIn)return;entranceAccounts=r.accounts.map(a=>({...a,active:a.enabled}));renderEntrance();}catch(e){notice('admin-status',e.message,true);}}
$('search').oninput=renderEntrance;
document.querySelectorAll('[data-filter]').forEach(b=>b.onclick=()=>{entranceFilter=b.dataset.filter;document.querySelectorAll('[data-filter]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));renderEntrance();});
$('refresh').onclick=refreshEntrance;
$('add-account').onclick=()=>{$('create-form').reset();$('new-password').type='password';notice('access-create-error','');$('create-dialog').showModal();};
$('create-form').onsubmit=async e=>{
  e.preventDefault();const username=$('new-name').value.trim(),password=$('new-password').value;
  if(password!==$('new-confirm').value)return notice('access-create-error','兩次密碼不一致，請重新確認。',true);
  await task(e.currentTarget.querySelector('[type=submit]'),'access-create-error',async()=>{await api('create',{username,password});$('create-form').reset();$('create-dialog').close();await refreshEntrance();notice('admin-status',`已建立入口帳號「${username}」。`);});
};
$('confirm-action').onclick=()=>task($('confirm-action'),'access-confirm-error',async()=>{
  const a=entranceAccounts.find(x=>x.id===entranceAction.id);if(!a)return;
  await api(entranceAction.action==='delete'?'delete':'toggle',entranceAction.action==='delete'?{id:a.id,name:$('delete-name').value}:{id:a.id,enabled:entranceAction.action==='enable'});
  $('confirm-dialog').close();await refreshEntrance();notice('admin-status','入口帳號已更新，角色與存檔會保留。');
});
document.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>$(b.dataset.close).close());
for(const id of ['admin-create','create-dialog'])$(id).addEventListener('close',()=>$(id).querySelector('form').reset());
document.querySelectorAll('[data-toggle]').forEach(b=>b.onclick=()=>{const input=$(b.dataset.toggle);input.type=input.type==='password'?'text':'password';b.setAttribute('aria-pressed',String(input.type==='text'));});
loginView();
if(!/^[A-Za-z0-9_-]{43}$/.test(launchKey)){$('login-form').querySelector('button').disabled=true;notice('login-error','請用 Manage-Access.bat 開啟管理工具，取得本次啟動授權。',true);}

function itemImage(item,selected=false){return `<button type="button" class="item-info-trigger" data-item-info="${esc(item.key)}" data-selected="${selected}" aria-label="檢視${esc(item.name)}說明"><img loading="lazy" src="${assets+esc(item.image)}" alt=""></button>`;}
function itemInfoRequest(trigger){
 const item=selectedItem(trigger.dataset.itemInfo);if(!item)return null;
 const entry={key:item.key},value=trigger.dataset.selected==='true'?attachments.get(item.key):null;
 if(value&&item.category==='裝備'){entry.quality=value.quality;entry.refine=value.refine;if(value.affixes)entry.affixes=value.affixes;}
 return {entry,name:item.name};
}
window.mailItemTooltip=createItemTooltip({root:$('wizard'),requestFor:itemInfoRequest,load:async entry=>(await api('mail/item-info',{entry})).detail});
