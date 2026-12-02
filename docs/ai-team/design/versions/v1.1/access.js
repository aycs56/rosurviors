'use strict';
// Design-only state. Never use this mock transport or sample password in production.
const $ = id => document.getElementById(id);
const initialAccounts = [
  {name:'hauser',enabled:true,created:'2026/11/30',last:'今天 16:35'},
  {name:'momo',enabled:true,created:'2026/12/01',last:'今天 15:12'},
  {name:'latte',enabled:true,created:'2026/12/02',last:'尚未登入'},
  {name:'guest_04',enabled:false,created:'2026/12/01',last:'昨天 21:08'}
];
let accounts=structuredClone(initialAccounts),filter='all',listMode='normal',failNext=false,pending=null,view='admin';
const samplePassword='PreviewOnly123!';
const icon=name=>{const s=document.createElementNS('http://www.w3.org/2000/svg','svg');s.classList.add('icon');s.setAttribute('aria-hidden','true');const u=document.createElementNS(s.namespaceURI,'use');u.setAttribute('href','#i-'+name);s.append(u);return s;};
function message(id,text,type='success'){const el=$(id);el.textContent=text;el.hidden=!text;if(id==='admin-status'){el.className='alert '+type;el.setAttribute('role',type==='error'?'alert':'status');}}
function showView(next,notice=''){
  view=next;document.querySelectorAll('.screen').forEach(el=>el.hidden=true);
  if(next==='game-ready')$('game-ready').hidden=false;else $('screen-'+next).hidden=false;
  const local=next==='admin'||next==='admin-login';$('public-marker').hidden=local;$('local-marker').hidden=!local;$('logout').hidden=next!=='admin';$('brand-context').textContent=local?'本機帳號管理工具':'私人遊戲空間';
  document.querySelectorAll('[data-view]').forEach(b=>b.setAttribute('aria-current',b.dataset.view===next?'page':'false'));
  message('admin-notice',notice);message('player-error','');message('admin-error','');
  if(next==='admin')render();
  history.replaceState(null,'','#'+next);window.scrollTo({top:0,behavior:'instant'});
}
function clearInvalid(form){form.querySelectorAll('[aria-invalid]').forEach(x=>x.removeAttribute('aria-invalid'));}
function fieldError(form,id,text,target){clearInvalid(form);message(id,text);if(target){$(target).setAttribute('aria-invalid','true');$(target).focus();}}
async function busy(button,work){const nodes=[...button.childNodes];button.replaceChildren(document.createTextNode('處理中…'));button.disabled=true;try{await new Promise(r=>setTimeout(r,350));await work();}finally{button.disabled=false;button.replaceChildren(...nodes);}}
function resetPasswordVisibility(form){form.querySelectorAll('.password-field input').forEach(i=>i.type='password');form.querySelectorAll('[data-toggle]').forEach(b=>b.setAttribute('aria-pressed','false'));}
document.querySelectorAll('[data-view]').forEach(b=>b.addEventListener('click',()=>showView(b.dataset.view)));
$('flow-toggle').onclick=()=>{const open=$('review-details').hidden;$('review-details').hidden=!open;$('flow-toggle').setAttribute('aria-expanded',String(open));};
document.querySelectorAll('[data-toggle]').forEach(b=>b.onclick=()=>{const input=$(b.dataset.toggle);const show=input.type==='password';input.type=show?'text':'password';b.setAttribute('aria-pressed',String(show));b.setAttribute('aria-label',(show?'隱藏':'顯示')+({ 'player-password':'玩家密碼','admin-password':'管理員密碼','new-password':'新帳號密碼'}[b.dataset.toggle]));});
for(const kind of ['player','admin'])$(''+kind+'-form').onsubmit=async e=>{
  e.preventDefault();const form=e.currentTarget,name=$(kind+'-name').value.trim(),password=$(kind+'-password').value;
  if(!name||!password)return fieldError(form,kind+'-error','請填寫帳號與密碼。',!name?kind+'-name':kind+'-password');
  clearInvalid(form);message(kind+'-error','');
  await busy(form.querySelector('[type=submit]'),()=>{
    const account=accounts.find(x=>x.name.toLowerCase()===name.toLowerCase()&&x.enabled);
    const allowed=kind==='admin'?name==='admin':Boolean(account);
    const expected=kind==='admin'?samplePassword:account?.previewPassword??samplePassword;
    if(!allowed||password!==expected)return fieldError(form,kind+'-error','無法登入，請確認帳號、密碼與登入資格。',kind+'-password');
    $(kind+'-password').value='';resetPasswordVisibility(form);showView(kind==='admin'?'admin':'game-ready');
  });
};
$('logout').onclick=()=>{document.querySelectorAll('dialog[open]').forEach(d=>d.close());$('admin-form').reset();resetPasswordVisibility($('admin-form'));showView('admin-login','已登出管理後台。');};
function render(){
  $('total-count').textContent=accounts.length;$('active-count').textContent=accounts.filter(x=>x.enabled).length;$('disabled-count').textContent=accounts.filter(x=>!x.enabled).length;
  const term=$('search').value.trim().toLowerCase();const rows=accounts.filter(x=>x.name.toLowerCase().includes(term)&&(filter==='all'||x.enabled===(filter==='active')));
  $('account-rows').replaceChildren();$('result-count').textContent=`顯示 ${rows.length} / ${accounts.length} 個帳號`;
  const state=listMode!=='normal'?listMode:accounts.length===0?'empty':rows.length===0?'no-results':'normal';
  $('table-container').hidden=state!=='normal';$('list-state').hidden=state==='normal';$('add-account').disabled=['offline','closed','loading'].includes(state);
  if(state!=='normal'){
    const variants={empty:['還沒有入口帳號','新增第一個帳號，邀請朋友進入遊戲。','新增第一個帳號'], 'no-results':['找不到符合的帳號','試試其他關鍵字，或清除篩選條件。','清除篩選'],offline:['無法讀取帳號名單','請執行 Start-Coffee.cmd 啟動遊戲服務，再重新整理。','重新嘗試'],closed:['管理工具已關閉','請重新雙擊 Manage-Access.bat，再登入管理後台。','返回管理員登入'],loading:['正在讀取帳號…','請稍候，帳號名單即將顯示。','讀取中…']};
    const [title,text,action]=variants[state];$('list-state-title').textContent=title;$('list-state-text').textContent=text;$('list-state-action').textContent=action;$('list-state-action').disabled=state==='loading';
    $('list-state-action').onclick=()=>{if(state==='empty')openCreate();else if(state==='closed')showView('admin-login');else if(state==='no-results'){filter='all';$('search').value='';updateFilter();render();}else{listMode='normal';render();}};
    return;
  }
  for(const [index,account] of rows.entries()){
    const tr=document.createElement('tr');tr.dataset.account=account.name;
    const name=document.createElement('td'),identity=document.createElement('div');identity.className='account-identity';const avatar=document.createElement('span');avatar.className='avatar';avatar.dataset.color=String(index%4);avatar.textContent=account.name.slice(0,2).toUpperCase();avatar.setAttribute('aria-hidden','true');identity.append(avatar,document.createTextNode(account.name));name.append(identity);
    const status=document.createElement('td'),pill=document.createElement('span');pill.className='status-pill'+(account.enabled?'':' disabled');pill.textContent=account.enabled?'啟用中':'已停用';status.append(pill);
    const created=document.createElement('td'),last=document.createElement('td');created.textContent=account.created;last.textContent=account.last;
    const actions=document.createElement('td'),group=document.createElement('div');group.className='row-actions';const toggle=document.createElement('button');toggle.textContent=account.enabled?'停用':'啟用';toggle.setAttribute('aria-label',`${account.enabled?'停用':'啟用'} ${account.name}`);toggle.onclick=()=>account.enabled?confirmAccount(account,'disable'):enableAccount(account,toggle);
    const del=document.createElement('button');del.className='delete';del.setAttribute('aria-label','刪除 '+account.name);del.title='刪除 '+account.name;del.append(icon('trash'));del.onclick=()=>confirmAccount(account,'delete');group.append(toggle,del);actions.append(group);tr.append(name,status,created,last,actions);$('account-rows').append(tr);
  }
}
function updateFilter(){document.querySelectorAll('[data-filter]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.filter===filter)));}
document.querySelectorAll('[data-filter]').forEach(b=>b.onclick=()=>{filter=b.dataset.filter;updateFilter();render();});$('search').oninput=render;
$('refresh').onclick=async()=>{listMode='loading';render();await new Promise(r=>setTimeout(r,450));listMode='normal';render();message('admin-status','帳號名單已更新。');};
function openCreate(){const form=$('create-form');form.reset();resetPasswordVisibility(form);clearInvalid(form);message('create-error','');$('create-dialog').showModal();$('new-name').focus();}
$('add-account').onclick=openCreate;
document.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>$(b.dataset.close).close());
document.querySelectorAll('dialog').forEach(dialog=>dialog.addEventListener('keydown',event=>{if(event.key!=='Tab')return;const controls=[...dialog.querySelectorAll('button,input')].filter(el=>!el.disabled&&el.getClientRects().length);const first=controls[0],last=controls.at(-1);if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}}));
$('create-dialog').addEventListener('close',()=>{$('create-form').reset();resetPasswordVisibility($('create-form'));$('add-account').focus();});
$('create-form').onsubmit=async e=>{
  e.preventDefault();const form=e.currentTarget,name=$('new-name').value.trim(),password=$('new-password').value,confirm=$('new-confirm').value;
  if(!/^[A-Za-z0-9_-]{3,32}$/.test(name))return fieldError(form,'create-error','帳號須為 3–32 個英文字母、數字、底線或連字號。','new-name');
  if(accounts.some(x=>x.name.toLowerCase()===name.toLowerCase()))return fieldError(form,'create-error','此帳號已存在，請換一個名稱。','new-name');
  if(password.length<12||password.length>128)return fieldError(form,'create-error','密碼須為 12–128 個字元。','new-password');
  if(password!==confirm)return fieldError(form,'create-error','兩次輸入的密碼不一致，請重新確認。','new-confirm');
  clearInvalid(form);message('create-error','');await busy(form.querySelector('[type=submit]'),()=>{if(!$('create-dialog').open)return;if(failNext){failNext=false;message('create-error','尚未建立帳號，請確認服務連線後重試。');return;}accounts.push({name,enabled:true,created:'2026/12/02',last:'尚未登入',previewPassword:password});filter='all';$('search').value='';updateFilter();render();$('create-dialog').close();message('admin-status',`已建立帳號「${name}」，目前為啟用中。`);});
};
async function enableAccount(account,button){await busy(button,()=>{if(failNext){failNext=false;message('admin-status','啟用未完成，請重新嘗試。','error');return;}account.enabled=true;render();message('admin-status',`已啟用「${account.name}」，玩家可重新登入。`);});}
function confirmAccount(account,action){pending={account,action};$('confirm-title').textContent=`${action==='delete'?'刪除':'停用'}「${account.name}」？`;$('confirm-description').textContent=action==='delete'?'刪除後，這個帳號將失去入口資格，既有登入也會失效。此操作無法復原。':'停用後，這個帳號將無法進入遊戲，既有登入也會失效。你可以隨時重新啟用。';$('confirm-action').textContent=action==='delete'?'刪除帳號':'停用帳號';document.querySelector('#confirm-icon use').setAttribute('href',action==='delete'?'#i-trash':'#i-pause');$('delete-label').hidden=action!=='delete';$('delete-name').hidden=action!=='delete';$('delete-name').value='';$('delete-name').removeAttribute('aria-invalid');message('confirm-error','');$('confirm-dialog').showModal();$('cancel-confirm').focus();}
$('confirm-action').onclick=async()=>{const {account,action}=pending;if(action==='delete'&&$('delete-name').value!==account.name){message('confirm-error','請輸入要刪除的完整帳號名稱。');$('delete-name').setAttribute('aria-invalid','true');$('delete-name').focus();return;}await busy($('confirm-action'),()=>{if(!$('confirm-dialog').open)return;if(failNext){failNext=false;message('confirm-error','操作未完成，帳號狀態未變更。請重新嘗試。');return;}if(action==='delete')accounts=accounts.filter(x=>x!==account);else account.enabled=false;$('confirm-dialog').close();render();const focusTarget=[...document.querySelectorAll('.row-actions button')].find(b=>b.getAttribute('aria-label')==='啟用 '+account.name);(focusTarget||$('add-account')).focus();message('admin-status',`已${action==='delete'?'刪除':'停用'}「${account.name}」；角色與存檔會保留。`);});};
$('confirm-dialog').addEventListener('close',()=>{if(!pending)return;const target=[...document.querySelectorAll('.row-actions button')].find(b=>b.getAttribute('aria-label')===`${pending.action==='delete'?'刪除':'停用'} ${pending.account.name}`);(target||$('add-account')).focus();});
document.querySelectorAll('[data-scenario]').forEach(b=>b.onclick=()=>{const mode=b.dataset.scenario;document.querySelectorAll('dialog[open]').forEach(d=>d.close());message('review-status','');if(mode==='expired'){showView('admin-login','管理登入已逾時，請重新登入。');return;}if(mode==='save-fail'){failNext=true;showView('admin');message('review-status','設計狀態：下一次儲存會顯示失敗，可在原視窗重試。');return;}if(mode==='reset'){accounts=structuredClone(initialAccounts);filter='all';$('search').value='';failNext=false;updateFilter();listMode='normal';}else if(mode==='empty'){accounts=[];listMode='normal';}else listMode=mode;message('admin-status','');showView('admin');});
if(new URLSearchParams(location.search).get('clean')==='1')document.body.classList.add('clean');
showView(['player-login','admin-login','admin'].includes(location.hash.slice(1))?location.hash.slice(1):'admin-login');
window.addEventListener('hashchange',()=>{const next=location.hash.slice(1);if(['player-login','admin-login','admin'].includes(next))showView(next);});
