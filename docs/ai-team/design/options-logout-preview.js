// Read-only design preview; no account, save, network or game operations.
document.querySelector('.ro-title').textContent='選項';
document.getElementById('opt-tabs').innerHTML='<button class="tab-btn active">音效</button><button class="tab-btn">畫面</button><button class="tab-btn">遊戲</button><button class="tab-btn">語言</button><button class="tab-btn">操作</button>';
document.getElementById('opt-body').innerHTML='<label class="opt-row"><span><b>主音量</b><small>遊戲所有聲音</small></span><input type="range" min="0" max="100" value="5" aria-label="主音量"><b>5%</b></label>';
document.getElementById('opt-defaults').textContent='恢復預設值';
document.getElementById('opt-install').textContent='安裝';
document.getElementById('opt-close').textContent='關閉';
document.getElementById('opt-version').textContent='R61 設計預覽 · 不執行登出';
document.getElementById('opt-logout').onclick=()=>{document.querySelector('.ro-title').textContent='遊戲帳號登入';document.getElementById('opt-body').innerHTML='<p>返回既有遊戲登入畫面；私人入口保持登入。</p>';};
