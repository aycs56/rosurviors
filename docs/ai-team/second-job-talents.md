# 二轉天賦與模擬配點

需求追加：2026-12-03。使用者要求完成二轉才開放二轉天賦、移除圖書館開發中標記，並驗證正式 talents.html 可模擬配點。沿用原天賦樹、技能、點數及介面；不把移除標記當成全技能平衡已驗收。

## 已確認與範圍

- 原遊戲依 ao(character.job) 的職業血統鎖定；mage 保持鎖定，真正 wizard 等 rank2 會顯示三專精。合法舊 promotion 在登入時會遷移成實際二轉職業。保留此條件，不用 localSecondJob metadata 直接開鎖。
- talents.html 原本已有獨立記憶體配點器：每職業50點、前置節點、專精互斥、加減點及重置。它不讀寫玩家角色；完整測試並保留原機制，移除現行開發中標記與說明，沿用既有版面。
- 新增 server 驗證：一轉／新註冊角色不能提交二轉專精或外職天賦。先重現 validator 放行，再加檢查；第一次回歸指出一轉 rank 屬性未設，修為 rank??1 後通過。原先城堡勝利與職業經驗 P1 保持另列，不因本次驗證宣稱已修復。
- 原始 talents HTML／JS 先按 assets-lock 雜湊核對，保存為 reference/talents.html、reference/talents.js；所有本地轉換由 prepare-client.py 重現，歷史更新紀錄不刪除。

## 完整配點修復

SJUI02：獨立審查發現 knight.0、crusader.0 第一層總上限2點、下一層卻要求5點；後續row4前也最多只能投入19點，原門檻20不可達。全分支深度測試先重現這兩個專精只能配2點，再修正。

新增 `scripts/talent-tier.js`，僅這兩分支的row1=2、row4=19，其餘維持row×5。`scripts/prepare-client.py` 將共用shared的加點與退點條件、遊戲RA層級線／tooltip、模擬頁fs／us同步引用同一函式；`native-engine.mjs`也引用產出的shared。技能效果、節點maxRank、路線互斥、總預算50點未改。原碼來源仍保存於reference，可重現生成。

## 驗收結果（2026-12-03）

| 範圍 | 已執行結果 |
| --- | --- |
| 原二轉規則 | 14職業、42專精loadout、1,050天賦圖示、84技能建構與原生城堡結算通過；技能建構不等於全部實戰效果驗收 |
| 未轉職邊界 | `test-second-job-unlock.mjs`：舊／新一轉不能提交spec、二轉或外職天賦；14遷移×3專精可配根節點，繼承一轉點數不變，錯專精／超rank遭拒 |
| 完整配點 | `test-second-job-depth.mjs`：42專精逐點合法配滿50，全部通過原生保存validator，第51點遭拒；騎士／十字軍8種路線均可到50並從葉完整退回0，禁止拔除仍被依賴的根節點 |
| 真實遊戲 | 隔離QA準備14個合法舊promotion fixture，登入後14個轉為實際rank2／Job Lv1。巫師選火專精、學隕石術，PUT /api/save=200，DB讀回spec0／wizard.0.s1=1；全新瀏覽器登入仍1/1。這是既有完成轉職資料的遷移／配點流程，非14職業逐一打完城堡 |
| 一轉畫面 | 真實劍士角色的職業頁仍顯示「二轉🔒」；沒有全域解除未轉職限制 |
| 模擬頁操作 | 實際騎士／十字軍50/50；巫師加點、跨專精拒絕、右鍵與減點模式、重置、重載歸零通過。UI上`.can`只代表未加點可用節點，測試亦涵蓋已加點`.some`繼續升級 |
| 圖書館 | 真實技能／職業／神祇介紹dev badge、dev class及開發中警告均0；[技能畫面](evidence/second-job-talents/wiki-skills.png) |
| 語言 | 模擬頁ES／EN／中文實際切換無開發警告；五語字串靜態及獨立審查一致。沒有宣稱另外兩語瀏覽器切換實測 |
| 正式站 | [talents.html](https://rosurviors.desktoppetstudio.com/talents.html) 受邀入口仍生效；HTML／三個bundle SHA256與本地相同，no-store／noindex保留。正常重載與全新390px context通過，桌面／手機各108圖片解碼成功，手機頁面無水平溢位，pageerror為0 |

本次3項部署生成、2項素材、3項既有新手投影Python回歸通過；三個修改後bundle Node語法檢查通過。獨立唯讀審查重跑配點／資產檢查，未發現本輪新增的阻擋問題。瀏覽器證據見 [browser.json](evidence/second-job-talents/browser.json)、[正式結果](evidence/second-job-talents/live.json)、[保存後重新登入](evidence/second-job-talents/wizard-relogin.png)。

QA操作曾因載入中按鈕、恢復未完成局的對話框、重載尚未渲染完成及錯誤selector逾時；檢查實際DOM後修正測試等待／選擇器，不改產品來迎合測試。一次Node REPL逾時重置後，以新瀏覽器完成正式站驗收；最終截圖等待圖片decode完成，避免把尚未下載的圖誤判為缺檔。

## 操作方式

遊戲內完成二轉後，進入「角色 C → 職業」，選二轉職業分頁，選擇一個專精，再點天賦；可用點數依二轉Job等級計算，不是剛轉職就取得50點。第一轉點數保留。已選專精的切換仍走既有200卡普拉點數重置流程。

模擬頁選職業後點天賦加點，右鍵或「減點」收回，「重置天賦」清空該職業。最多50點，三個二轉分支擇一；已配點的前置不能直接拔除。它是獨立試配工具，不寫遊戲角色，正常重新載入會歸零。

## 交付與界線

正式靜態檔與原生規則已可用，不需要重啟遊戲服務。正式DB未修改玩家文件；短暫建立的正式入口已精確刪除。QA8897／55432正常停止，兩個自建遊戲帳號已清除，原 `qa_keep_character`／`qa_play2026` 保留。正式Windows服務healthy。

保留 [前次二轉完整性稽核](second-job-readiness.md) 的兩個P1：城堡成功證據未綁定角色／勝利、二轉經驗可由不相符副本證據放行。本次沒有修復或重複宣稱它們通過；全技能實戰、長局與職業平衡仍未驗證。移除現行開發圖示是使用者指定的介紹修正，並非完整開放安全／平衡簽核。

本地分支master、原HEAD未改；因Git作者資訊缺失，只暫存任務變更，未偽造作者或push。來源與證據雜湊在 [verification.json](evidence/second-job-talents/verification.json)，產物主表保留本批第一版，無超過三版需刪除的情況。
