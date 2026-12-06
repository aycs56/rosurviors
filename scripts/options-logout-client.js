let localOptionsLogoutSession = null;
let localOptionsLogoutBusy = false;
let localOptionsTowerFinish = Promise.resolve();
let localOptionsTowerSession = null;

function localSyncOptionsLogout() {
  const button = document.getElementById('opt-logout');
  if (!button) return;
  button.classList.toggle('hidden', !ws());
  button.disabled = localOptionsLogoutBusy || localOptionsLogoutSession === se && !!se;
  button.textContent = iq('Salir', 'Log out', '登出');
}

function localTrackOptionsTowerFinish(promise) {
  localOptionsTowerFinish = promise;
  localOptionsTowerSession = se;
  return promise;
}

function localRequestOptionsLogout() {
  if (!ws() || localOptionsLogoutBusy || localOptionsLogoutSession === se) return;
  localOptionsLogoutSession = se;
  localSyncOptionsLogout();
  uh();
  if (X) {
    // Preserve the existing solo save, party/story settlement and tower routes.
    if (X.state !== 'over') document.getElementById('btn-quit').click();
    return;
  }
  void localCompleteOptionsLogout();
}

function localReturnAfterQuit(characterId, title = false) {
  if (localOptionsLogoutSession && localOptionsLogoutSession === se) {
    return localCompleteOptionsLogout();
  }
  localOptionsLogoutSession = null;
  return characterId === 'dev' ? Tc() : title ? TV() : os(characterId);
}

async function localCompleteOptionsLogout() {
  if (localOptionsLogoutBusy) return;
  const session = localOptionsLogoutSession;
  if (!session || session !== se) return;
  localOptionsLogoutBusy = true;
  localSyncOptionsLogout();
  // Stop town auto-trips while preserving the account until saving succeeds.
  if (fe) Ws();
  document.querySelector('#loading .loading-text').textContent = iq('Guardando…', 'Saving…', '正在保存…');
  ft('loading');
  const current = () => se === session && !Xw;
  try {
    if (localOptionsTowerSession === session) {
      const finish = localOptionsTowerFinish;
      try { await finish; }
      finally {
        if (localOptionsTowerFinish === finish) {
          localOptionsTowerFinish = Promise.resolve();
          localOptionsTowerSession = null;
        }
      }
    }
    await localTowerQueue;
    if (!current()) throw Error('session');
    await localFlushGroupCheckpoints();
    for (let attempt = 0; attempt < 2; attempt++) {
      if (!current()) throw Error('session');
      await Ys(true);
      if (!current()) throw Error('session');
      if (K4()) break;
    }
    if (!K4()) throw Error('save');
    await Kw();
    if (!current()) throw Error('session');
    await et('POST', 'logout', {});
    if (se !== session) return;
    // Only clear the game account after the server accepted logout.
    Zo();
    if (fe) Ws();
    Vc();
    ve('options');
    ve('pause');
    ve('gameover');
    ve('npc-dialog');
    H.music(Qi);
    Gt.welcome('login');
  } catch (error) {
    if (se === session) {
      if (!X && !fe) Tc();
      Re(iq('No se pudo salir', 'Could not log out', '無法登出'),
        '<p>' + iq('No se pudo confirmar el guardado o la salida. Inténtalo de nuevo.',
          'Saving or logout could not be confirmed. Please try again.',
          '尚未確認保存或登出成功，請稍後再試。') + '</p>', [{label: d('Cerrar')}]);
    }
  } finally {
    localOptionsLogoutSession = null;
    localOptionsLogoutBusy = false;
    ve('loading');
    localSyncOptionsLogout();
  }
}
