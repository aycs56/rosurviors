'use strict';
// Passwords belong to the browser password manager, never Web Storage.
window.createRememberedLogin = function ({scope, username, password, checkbox}) {
  const key = 'yao-ro:remember:' + scope;
  let saved = null, edited = false;
  const forget = () => { try { localStorage.removeItem(key); } catch {} };
  try {
    const value = JSON.parse(localStorage.getItem(key));
    if (value?.enabled === true && typeof value.username === 'string' && /^[A-Za-z0-9_-]{3,32}$/.test(value.username)) saved = value;
  } catch {}
  checkbox.checked = Boolean(saved);
  if (saved && !username.value) username.value = saved.username;
  username.addEventListener('input', () => { edited = true; });
  password.addEventListener('input', () => { edited = true; });
  checkbox.addEventListener('change', () => {
    if (!checkbox.checked) { edited = true; saved = null; forget(); }
  });
  const supported = () => window.isSecureContext && 'PasswordCredential' in window && navigator.credentials;
  // Silent retrieval fills the fields only; it never signs the user in.
  if (saved && supported()) {
    try {
      navigator.credentials.get({password: true, mediation: 'silent'}).then(credential => {
        if (!edited && checkbox.checked && saved && username.value === saved.username && credential?.type === 'password' && credential.id === saved.username && !password.value) {
          username.value = credential.id; password.value = credential.password;
        }
      }).catch(() => {});
    } catch {}
  }
  return {
    async save(name, secret) {
      if (!checkbox.checked) { forget(); return; }
      try { localStorage.setItem(key, JSON.stringify({enabled: true, username: name})); } catch {}
      if (!supported()) return; // Standard autocomplete remains available.
      let timer;
      try {
        const credential = new PasswordCredential({id: name, password: secret});
        // A disabled or unresponsive password manager must not hold up login.
        await Promise.race([
          navigator.credentials.store(credential).catch(() => {}),
          new Promise(resolve => { timer = setTimeout(resolve, 1500); })
        ]);
      } catch {} finally { clearTimeout(timer); }
    }
  };
};
