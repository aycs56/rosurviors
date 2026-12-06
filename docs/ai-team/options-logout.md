# R61 ESC 選單登出

使用者指定「安裝」右側新增紅色「登出」，並確認回到遊戲帳號登入畫面。沿既有 RO 字型、圓角、立體按鈕與 ESC 選單；私人入口保持。沒有新增風格選擇或安裝行為改動。位置／配色／目的地均依使用者明確指示。

## 行為與實作

- 角色選擇／廣場：等待群組待存、帳號保存與本機加密保存，伺服器確認登出才清除遊戲帳號並回遊戲登入。廣場先關閉連線，避免等待保存時又收到自動進場。
- 普通單人：沿原退出的快照保存，再登出。組隊／劇情沿原離場與結算畫面，完成原返回動作後登出；不略過結算。塔沿原暫存或終止，終止需等待原 finish Promise 與帳號操作；塔逾時仍保留原「伺服器依已收到進度結束」語義，不宣稱逾時等於獎勵已核准。塔暫存失敗沿原提示返回，沒有假裝登出成功。
- 保存未確認、登出拒絕／網路失敗：保留帳號與待存資料，顯示可重試錯誤；不前往私人入口。重複點擊只發一筆登出，帳號在等待中變更則不登出新帳號。
- 未登入正式遊戲帳號時不顯示按鈕。可安裝時「登出」緊接「安裝」右側；已安裝／不支援安裝時仍可登出。手機保留原可換行頁尾，按鈕不得超出畫面。

變更來源為 `scripts/prepare-options-logout.py`、`options-logout-client.js`，接入原 `prepare-client.py`；原始 reference 不修改。只有 index/main 需部署，原生引擎／後端無需更新或重啟。

## 設計、審查與驗收

canonical [options-logout.html](design/options-logout.html) 的選單片段與紅色規則直接取自候選產物，引用原遊戲CSS；[預覽腳本](design/options-logout-preview.js) 只模擬目的地。實際文字為「登出」，一般／hover／pressed／focus／disabled沿同一紅色規則；沒有說明文字進入產品。主音量測試設定5%。同位置本次初稿，沒有額外美術修訂。

唯讀 `esc_logout_review` 指出不能用 Ts／ll 直接替代所有離場；已採四個原返回位置的窄範圍 hook，保留單人、隊伍／劇情與塔分流。另已修正先關廣場、按帳號追蹤／清除塔 Promise，避免跨帳號或已拒絕的 Promise 阻塞後續登出。

16項流程／生成分支測試及3項隔離建置回歸通過。首輪流程測試指出廣場清理重複呼叫，改為有廣場才清理；沒有變更玩家資料。真 QA55432 瀏覽器已通過11項：5%音量、安裝右側紅底白字、手機邊界、503保留帳號、重試後回遊戲登入、舊token失效、保留入口重新登入、單人關卡登出、關卡快照已保存及無JS例外。最終未附QA hook的候選，已再透過僅瀏覽器測試路由重跑相同11項通過。

首次真瀏覽器停在啟動畫面：`Q7()` 在 `$V()` 第一個 await 前同步綁定選單，但 helper 的 let 狀態位於啟動呼叫之後，造成初始化順序錯誤。PM停止本輪驗收，修訂生成位置為原啟動呼叫之前，並補建置順序檢查；不修改登入流程或拿延長等待掩蓋錯誤。下一次真請求發現原本裸 POST logout 不符合本地後端要求的 JSON 物件，回400；新動作明確傳 `{}`，後端回200並確認舊token401。上述失敗原因以本段留存；同名失敗截圖／JSON為最近一次測試結果，不冒稱各次都有獨立截圖。

補拍桌面穩定畫面時，測試等待已自動略過的伺服器選擇按鈕而逾時；當時登入與進入均200、實際已到選角。已將驗收腳本改為接受原有的伺服器選擇／直接選角兩條路徑，產品程式未因此改動。截圖停在過場透明動畫時無法作視覺驗收，改在截圖時完成CSS動畫後再比較。

獨立覆審確認啟動順序、JSON契約、遊戲session與入口分離及原離場分支無新增阻擋。組隊／劇情／塔的本輪證據為生成程式分支測試與唯讀審查，沒有宣稱真實多人／全塔逐層登出實測；廣場、重登與單人是實際瀏覽器／伺服器旅程。

桌面1440×1000與手機390×844的正式候選渲染已檢視，按鈕位置、對比、文字與原RO介面一致；canonical只簡化原設定內容，新增頁尾為相同HTML/CSS。設計3項位置／手機邊界／鍵盤focus檢查通過，沒有額外美術修訂。證據：[實際桌面](evidence/options-logout/options-desktop.png)、[手機](evidence/options-logout/options-mobile.png)、[流程](evidence/options-logout/checks.json)。

重現測試：將必要client素材複製至`var/esc-logout/client`，設定`COFFEE_BUILD_ROOT=var/esc-logout`後執行`prepare-client.py`；啟動既有QA55432、設定`COFFEE_CLIENT_ROOT`為該候選client、`QA_BOOT_TIMEOUT=90000`後執行`node scripts/test-options-logout-ui.cjs`。腳本從私有QA DSN啟動隔離fixture、自建帳號並在finally清理；唯一QA hook在瀏覽器response route附加，只用原Zi啟動真實單人遊戲，不寫入候選檔。`node --test scripts/test-options-logout.mjs`與Python `test-client-deployment.py`檢查流程及生成；尚未部署時可用`COFFEE_QA_MAIN`指定候選main。正式候選已再生成並核對除換行與測試hook外，和實測來源一致。

## 正式發布

來源提交`384f57d`已於2026-12-07發布。先將正式index/main與雜湊備份到`var/backups/before-options-logout-20261207`，再原子同步兩檔；沒有重啟遊戲、修改後端或玩家資料。第一次發布探針被原有首次進入說明攔住，尚未部署；改用原「我已有帳號」按鈕後，完整執行既有頁正常重載及新context，兩檔SHA256皆等於候選且no-store，匿名API仍401，遊戲登入可見且無帳號時隱藏登出，沒有JS例外。正式main為`aff50666091868f965cda5e378e6ae8d0ae1c0017f7c48a2df8e57d7d41d10dd`，服務健康。[發布檢查](evidence/options-logout/release.json)

正式探針僅自建私人入口，未建立遊戲帳號；入口均按明確ID/name清除。QA自有帳號已由fixture清除，55432已正常停止。原備份保留供回復；回復只原子還原本次index/main，不回灌DB。既有頁正常重新整理即可載入。

2026-12-07使用者追加正式更新與GitHub推送要求。再次核對服務健康、正式index/main與上述候選雜湊一致；未重複部署或重啟。功能發布提交`5338256`已快轉推送唯一遠端`https://github.com/aycs56/rosurviors.git`的main，連同R60先前已部署功能，共6筆提交；私人runtime、資料庫與備份未上傳。

收尾：`var/esc-logout`的30個本輪檔案已在獨立路徑／reparse預檢後逐檔刪除，空資料夾已移除；沒有清理其他任務。`artifacts.json`登記本輪證據，canonical設計維持單一來源，沒有新增競爭主檔或超過三版。
