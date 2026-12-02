'use strict';
const $ = id => document.getElementById(id);
const launchKey = location.hash.slice(1);
history.replaceState(null, '', '/');
let accounts = [], filter = 'all', listMode = 'normal', pending = null, signedIn = false, refreshId = 0;
let remembered;
const icon = name => {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.classList.add('icon'); svg.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS(svg.namespaceURI, 'use');
  use.setAttribute('href', '#i-' + name); svg.append(use); return svg;
};
function message(id, text, type = 'success') {
  const el = $(id); el.textContent = text; el.hidden = !text;
  if (id === 'admin-status') { el.className = 'alert ' + type; el.setAttribute('role', type === 'error' ? 'alert' : 'status'); }
}
function resetPasswordVisibility(form) {
  form.querySelectorAll('.password-field input').forEach(input => input.type = 'password');
  form.querySelectorAll('[data-toggle]').forEach(button => {
    button.setAttribute('aria-pressed', 'false');
    button.setAttribute('aria-label', button.dataset.toggle === 'admin-password' ? '顯示管理員密碼' : '顯示新帳號密碼');
  });
}
function loginView(notice = '') {
  signedIn = false; refreshId++; accounts = [];
  document.querySelectorAll('dialog[open]').forEach(dialog => dialog.close());
  $('screen-admin').hidden = true; $('screen-admin-login').hidden = false; $('logout').hidden = true;
  $('account-rows').replaceChildren(); $('admin-password').value = '';
  resetPasswordVisibility($('admin-form')); message('admin-notice', notice);
}
async function api(action, data = {}) {
  const controller = new AbortController(); const timer = setTimeout(() => controller.abort(), 35000);
  try {
    const response = await fetch('/api/' + action, {
      method: 'POST', credentials: 'same-origin', signal: controller.signal,
      headers: {'Content-Type': 'application/json', 'X-Admin-Key': launchKey}, body: JSON.stringify(data)
    });
    const body = await response.json();
    if (!response.ok) {
      if (response.status === 401 && action !== 'login') loginView('管理員登入已逾時，請重新登入。');
      if (response.status === 403) loginView(body.error);
      throw new Error(body.error || '操作未完成，請重新整理確認。');
    }
    return body;
  } catch (error) {
    if (error.name === 'AbortError') throw new Error('操作結果尚未確認。請重新整理名單，確認後再操作。');
    if (error instanceof TypeError) throw new Error('管理工具無法連線。請確認視窗仍開啟，或重新執行 Manage-Access.bat。');
    throw error;
  } finally { clearTimeout(timer); }
}
async function busy(button, work) {
  if (button.disabled) return;
  const children = [...button.childNodes]; button.replaceChildren(document.createTextNode('處理中…')); button.disabled = true;
  try { await work(); } finally { button.disabled = false; button.replaceChildren(...children); }
}
function clearInvalid(form) { form.querySelectorAll('[aria-invalid]').forEach(el => el.removeAttribute('aria-invalid')); }
function fieldError(form, id, text, target) {
  clearInvalid(form); message(id, text); $(target).setAttribute('aria-invalid', 'true'); $(target).focus();
}
document.querySelectorAll('[data-toggle]').forEach(button => button.onclick = () => {
  const input = $(button.dataset.toggle), show = input.type === 'password'; input.type = show ? 'text' : 'password';
  button.setAttribute('aria-pressed', String(show));
  button.setAttribute('aria-label', (show ? '隱藏' : '顯示') + (input.id === 'admin-password' ? '管理員密碼' : '新帳號密碼'));
});
$('admin-form').onsubmit = async event => {
  event.preventDefault(); const form = event.currentTarget;
  const username = $('admin-name').value.trim(), password = $('admin-password').value;
  if (!username || !password) return fieldError(form, 'admin-error', '請填寫帳號與密碼。', !username ? 'admin-name' : 'admin-password');
  clearInvalid(form); message('admin-error', '');
  await busy(form.querySelector('[type=submit]'), async () => {
    try {
      await api('login', {username, password}); await remembered.save(username, password);
      $('admin-password').value = ''; resetPasswordVisibility(form);
      signedIn = true; $('screen-admin-login').hidden = true; $('screen-admin').hidden = false; $('logout').hidden = false;
      message('admin-notice', ''); message('admin-status', ''); await refresh();
    } catch (error) { message('admin-error', error.message); }
  });
};
$('logout').onclick = async () => {
  await busy($('logout'), async () => {
    try {
      await api('logout');
      if (!$('admin-remember').checked) $('admin-form').reset();
      loginView('已登出管理後台。');
    }
    catch (error) { message('admin-status', error.message, 'error'); }
  });
};
function formatDate(value, time = false) {
  if (!value) return '尚未登入';
  const date = new Date(value);
  return time ? date.toLocaleString('zh-TW', {month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false}) : date.toLocaleDateString('zh-TW');
}
function updateFilter() { document.querySelectorAll('[data-filter]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.filter === filter))); }
function render() {
  $('total-count').textContent = accounts.length;
  $('active-count').textContent = accounts.filter(account => account.enabled).length;
  $('disabled-count').textContent = accounts.filter(account => !account.enabled).length;
  const term = $('search').value.trim().toLowerCase();
  const rows = accounts.filter(account => account.name.toLowerCase().includes(term) && (filter === 'all' || account.enabled === (filter === 'active')));
  $('account-rows').replaceChildren(); $('result-count').textContent = `顯示 ${rows.length} / ${accounts.length} 個帳號`;
  const state = listMode !== 'normal' ? listMode : !accounts.length ? 'empty' : !rows.length ? 'no-results' : 'normal';
  $('table-container').hidden = state !== 'normal'; $('list-state').hidden = state === 'normal';
  $('add-account').disabled = state === 'offline' || state === 'loading';
  if (state !== 'normal') {
    const variants = {
      empty: ['還沒有入口帳號', '新增第一個帳號，邀請朋友進入遊戲。', '新增第一個帳號'],
      'no-results': ['找不到符合的帳號', '試試其他關鍵字，或清除篩選條件。', '清除篩選'],
      offline: ['無法讀取帳號名單', '請執行 Start-Coffee.cmd 啟動遊戲服務，再重新整理。', '重新嘗試'],
      loading: ['正在讀取帳號…', '請稍候，帳號名單即將顯示。', '讀取中…']
    };
    const [title, text, action] = variants[state];
    $('list-state-title').textContent = title; $('list-state-text').textContent = text; $('list-state-action').textContent = action;
    $('list-state-action').disabled = state === 'loading';
    $('list-state-action').onclick = () => {
      if (state === 'empty') openCreate();
      else if (state === 'no-results') { filter = 'all'; $('search').value = ''; updateFilter(); render(); }
      else refresh();
    };
    return;
  }
  for (const [index, account] of rows.entries()) {
    const tr = document.createElement('tr'); tr.dataset.account = account.name;
    const name = document.createElement('td'), identity = document.createElement('div'); identity.className = 'account-identity';
    const avatar = document.createElement('span'); avatar.className = 'avatar'; avatar.dataset.color = String(index % 4);
    avatar.textContent = account.name.slice(0, 2).toUpperCase(); avatar.setAttribute('aria-hidden', 'true');
    identity.append(avatar, document.createTextNode(account.name)); name.append(identity);
    const status = document.createElement('td'), pill = document.createElement('span');
    pill.className = 'status-pill' + (account.enabled ? '' : ' disabled'); pill.textContent = account.enabled ? '啟用中' : '已停用'; status.append(pill);
    const created = document.createElement('td'), last = document.createElement('td');
    created.textContent = formatDate(account.created_at); last.textContent = formatDate(account.last_login, true);
    const actions = document.createElement('td'), group = document.createElement('div'); group.className = 'row-actions';
    const toggle = document.createElement('button'); toggle.textContent = account.enabled ? '停用' : '啟用';
    toggle.setAttribute('aria-label', `${account.enabled ? '停用' : '啟用'} ${account.name}`);
    toggle.onclick = () => account.enabled ? confirmAccount(account, 'disable') : enableAccount(account, toggle);
    const del = document.createElement('button'); del.className = 'delete'; del.title = '刪除 ' + account.name;
    del.setAttribute('aria-label', del.title); del.append(icon('trash')); del.onclick = () => confirmAccount(account, 'delete');
    group.append(toggle, del); actions.append(group); tr.append(name, status, created, last, actions); $('account-rows').append(tr);
  }
}
async function refresh() {
  const id = ++refreshId; listMode = 'loading'; render();
  try {
    const body = await api('list');
    if (!signedIn || id !== refreshId) return;
    accounts = body.accounts; listMode = 'normal'; message('admin-status', ''); render();
  } catch (error) {
    if (!signedIn || id !== refreshId) return;
    accounts = []; listMode = 'offline'; render(); message('admin-status', error.message, 'error');
  }
}
document.querySelectorAll('[data-filter]').forEach(button => button.onclick = () => { filter = button.dataset.filter; updateFilter(); render(); });
$('search').oninput = render; $('refresh').onclick = refresh;
function openCreate() {
  const form = $('create-form'); form.reset(); resetPasswordVisibility(form); clearInvalid(form); message('create-error', '');
  $('create-dialog').showModal(); $('new-name').focus();
}
$('add-account').onclick = openCreate;
document.querySelectorAll('[data-close]').forEach(button => button.onclick = () => $(button.dataset.close).close());
document.querySelectorAll('dialog').forEach(dialog => dialog.addEventListener('keydown', event => {
  if (event.key !== 'Tab') return;
  const controls = [...dialog.querySelectorAll('button,input')].filter(el => !el.disabled && el.getClientRects().length);
  const first = controls[0], last = controls.at(-1);
  if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
  else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
}));
$('create-dialog').addEventListener('close', () => { $('create-form').reset(); resetPasswordVisibility($('create-form')); $('add-account').focus(); });
$('create-form').onsubmit = async event => {
  event.preventDefault(); const form = event.currentTarget;
  const username = $('new-name').value.trim(), password = $('new-password').value;
  if (!/^[A-Za-z0-9_-]{3,32}$/.test(username)) return fieldError(form, 'create-error', '帳號須為 3–32 個英文字母、數字、底線或連字號。', 'new-name');
  if (password.length < 8 || password.length > 128) return fieldError(form, 'create-error', '密碼須為 8–128 個字元。', 'new-password');
  if (password !== $('new-confirm').value) return fieldError(form, 'create-error', '兩次輸入的密碼不一致，請重新確認。', 'new-confirm');
  clearInvalid(form); message('create-error', '');
  await busy(form.querySelector('[type=submit]'), async () => {
    try {
      await api('create', {username, password}); $('create-dialog').close(); filter = 'all'; $('search').value = ''; updateFilter(); await refresh();
      if (signedIn && listMode === 'normal') message('admin-status', `已建立帳號「${username}」，目前為啟用中。`);
    } catch (error) { message($('create-dialog').open ? 'create-error' : 'admin-status', error.message, 'error'); }
  });
};
async function enableAccount(account, button) {
  await busy(button, async () => {
    try {
      await api('toggle', {id: account.id, enabled: true}); await refresh();
      if (signedIn && listMode === 'normal') { message('admin-status', `已啟用「${account.name}」，玩家可重新登入。`); focusAccount(account.name, '停用'); }
    } catch (error) { message('admin-status', error.message, 'error'); }
  });
}
function focusAccount(name, action) {
  const target = [...document.querySelectorAll('.row-actions button')].find(button => button.getAttribute('aria-label') === action + ' ' + name);
  (target || $('add-account')).focus();
}
function confirmAccount(account, action) {
  pending = {account, action};
  $('confirm-title').textContent = `${action === 'delete' ? '刪除' : '停用'}「${account.name}」？`;
  $('confirm-description').textContent = action === 'delete' ? '刪除後，這個帳號將失去入口資格，既有登入也會失效。此操作無法復原。' : '停用後，這個帳號將無法進入遊戲，既有登入也會失效。你可以隨時重新啟用。';
  $('confirm-action').textContent = action === 'delete' ? '刪除帳號' : '停用帳號';
  document.querySelector('#confirm-icon use').setAttribute('href', action === 'delete' ? '#i-trash' : '#i-pause');
  $('delete-label').hidden = action !== 'delete'; $('delete-name').hidden = action !== 'delete'; $('delete-name').value = '';
  $('delete-name').removeAttribute('aria-invalid'); message('confirm-error', ''); $('confirm-dialog').showModal(); $('cancel-confirm').focus();
}
$('confirm-action').onclick = async () => {
  const {account, action} = pending;
  if (action === 'delete' && $('delete-name').value !== account.name) {
    message('confirm-error', '請輸入要刪除的完整帳號名稱。'); $('delete-name').setAttribute('aria-invalid', 'true'); $('delete-name').focus(); return;
  }
  await busy($('confirm-action'), async () => {
    try {
      await api(action === 'delete' ? 'delete' : 'toggle', action === 'delete' ? {id:account.id, name:account.name} : {id:account.id, enabled:false});
      $('confirm-dialog').close(); await refresh();
      if (signedIn && listMode === 'normal') {
        message('admin-status', `已${action === 'delete' ? '刪除' : '停用'}「${account.name}」；角色與存檔會保留。`);
        focusAccount(account.name, '啟用');
      }
    } catch (error) { message($('confirm-dialog').open ? 'confirm-error' : 'admin-status', error.message, 'error'); }
  });
};
$('confirm-dialog').addEventListener('close', () => { if (pending) focusAccount(pending.account.name, pending.action === 'delete' ? '刪除' : '停用'); });
loginView();
remembered = createRememberedLogin({scope:'admin', username:$('admin-name'), password:$('admin-password'), checkbox:$('admin-remember')});
if (!/^[A-Za-z0-9_-]{43}$/.test(launchKey)) {
  message('admin-notice', '請以 Manage-Access.bat 開啟管理工具，取得本次啟動授權。');
  $('admin-form').querySelector('[type=submit]').disabled = true;
}
