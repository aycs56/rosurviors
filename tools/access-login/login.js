'use strict';
const form = document.getElementById('player-form');
const error = document.getElementById('player-error');
const password = document.getElementById('player-password');
const remembered = createRememberedLogin({scope: 'player', username: document.getElementById('player-name'),
  password, checkbox: document.getElementById('player-remember')});
document.querySelector('[data-toggle]').addEventListener('click', event => {
  const button = event.currentTarget;
  const visible = password.type === 'password';
  password.type = visible ? 'text' : 'password';
  button.setAttribute('aria-pressed', String(visible));
  button.setAttribute('aria-label', visible ? '隱藏玩家密碼' : '顯示玩家密碼');
});
form.addEventListener('submit', async event => {
  event.preventDefault();
  const button = form.querySelector('[type=submit]');
  if (button.disabled) return;
  const username = document.getElementById('player-name').value.trim();
  const secret = password.value;
  error.hidden = true;
  if (!username || !secret) {
    error.textContent = '請輸入帳號與密碼。'; error.hidden = false;
    document.getElementById(!username ? 'player-name' : 'player-password').focus(); return;
  }
  button.disabled = true; form.setAttribute('aria-busy', 'true');
  try {
    const response = await fetch('/access/login', {
      method: 'POST', credentials: 'same-origin',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({username, password: secret})
    });
    const body = await response.json();
    if (!response.ok) throw new Error(body.error || '登入未完成，請重試。');
    await remembered.save(username, secret);
    password.value = ''; location.replace('/');
  } catch (failure) {
    error.textContent = failure instanceof TypeError ? '目前無法連線，請稍後再試。' : failure.message;
    error.hidden = false;
  } finally { button.disabled = false; form.removeAttribute('aria-busy'); }
});
