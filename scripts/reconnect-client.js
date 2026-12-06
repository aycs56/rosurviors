function localEntranceRequired(error) {
  return error instanceof Ot && error.status === 401 && error.body.entranceRequired === true;
}

async function localRetryGameRequest(request) {
  const session = se;
  try {
    const response = await request();
    if (![500, 502, 503, 504].includes(response.status)) return response;
  } catch (error) {
    if (error.name === 'AbortError') throw error;
  }
  // A save can already be committed. Replay its original body and write ID.
  await new Promise(resolve => setTimeout(resolve, 150));
  if (se !== session) throw new Error('Game session changed');
  return request();
}

async function localRefreshGameCaches() {
  const workers = navigator.serviceWorker;
  const scope = new URL('/', location.origin).href;
  const registration = await workers?.getRegistration(scope).catch(() => null);
  const script = new URL('/sw.js', scope).href;
  if (registration?.scope === scope && [registration.active, registration.waiting, registration.installing].some(worker => worker?.scriptURL === script)) {
    await registration.unregister().catch(() => false);
  }
  if (!('caches' in window)) return;
  const keys = await caches.keys();
  await Promise.allSettled(keys.filter(key => key === 'ro-fonts' || key.startsWith('ro-shell-') || key.startsWith('ro-assets-')).map(key => caches.delete(key)));
}

let localReconnecting = false;
async function localReconnect() {
  if (localReconnecting) return;
  localReconnecting = true;
  document.querySelector('#loading .loading-text').textContent = iq('Actualizando la caché…', 'Refreshing game cache…', '正在更新遊戲快取…');
  ft('loading');
  await Kw();
  const controller = new AbortController();
  const refresh = fetch('/access/reconnect', {method: 'POST', cache: 'no-store', signal: controller.signal});
  await Promise.race([Promise.allSettled([refresh, localRefreshGameCaches()]), th(3500)]);
  controller.abort();
  location.replace(`/access/login?reconnect=${Date.now()}`);
}

function localReconnectChoice() {
  return {label: iq('Actualizar y volver a entrar', 'Refresh and sign in again', '更新並重新登入'), primary: true, run: localReconnect};
}

function localReconnectDialog(title, message) {
  Re(title, `<p>${La(message)}</p>`, [{label: d('Cerrar')}, localReconnectChoice()]);
}
