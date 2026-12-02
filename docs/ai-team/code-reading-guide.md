# coffee-surviors 程式碼閱讀指南

基準：`d5f62828e0ecf0994a880bba2ffe0443002394e6`；查核日期：2026-12-02（Asia/Taipei）。先看 [專案地圖](project-map.md)，需要功能狀態時查 [功能主檔](../../專案功能主檔.md)。本文中的操作命令是程式來源整理，沒有因此宣稱已在這台電腦執行。

## 私人服務追加部分先讀這裡

目前 Windows 正式部署採原生路徑。先讀 [windows-service.py](../../scripts/windows-service.py) 的 setup／Stack／supervise／install_service，再讀 [service_monitor.py](../../scripts/service_monitor.py) 的 600 秒／3 次恢復策略、[serve-native.py](../../scripts/serve-native.py) 的私密設定與 Node 執行檢查。這些取代下表的 Windows Docker 入口，遊戲 dispatch 與資料流仍適用。

入口安全按 [access_web.py](../../access_web.py) → [access_control.py](../../access_control.py) → [access-schema.sql](../../access-schema.sql) 閱讀；注意遊戲帳號與入口帳號分開、停用撤銷 cookie／WS、明確 public origin。管理端讀 [access_admin.py](../../scripts/access_admin.py) 的 loopback／launch key／管理員 session，再讀 [access-manage.py](../../scripts/access-manage.py) 的固定動作與 JSON stdin。UI 在 `tools/access-admin`／`tools/access-login`，設計來源在 `docs/ai-team/design`。

新測試從 `test-service-monitor.py`、`test-native-service.py`、`test-access.py`、`test-access-http.py`、`test-access-admin.py` 閱讀。HTTP／資料測試只使用明確 QA DB；不可為了試跑而設定正式 DSN。實際已跑項目與未驗證內容見 [implementation-evidence.md](implementation-evidence.md)，日常操作見 [service-enablement.md](service-enablement.md)。

## 1. 原始基準的建議閱讀順序

| 順序 | 讀哪些檔案／符號 | 讀完應能回答 |
| --- | --- | --- |
| 1 | [Start-Coffee.ps1](../../Start-Coffee.ps1)、[compose.yaml](../../compose.yaml)、[Dockerfile](../../Dockerfile) | 啟動前產生什麼？容器執行哪個 Python？主機與容器連接埠有何差異？ |
| 2 | [standalone.py:main/api/dispatch](../../standalone.py#L301) | browser 的 `/api/*`、靜態頁面與 WebSocket 如何分流？哪裡開始資料庫交易？ |
| 3 | [standalone-schema.sql](../../standalone-schema.sql)、[valid_doc/save_reply](../../standalone.py#L58) | `doc`、`rev`、`wid`、`run` 分別是什麼？角色資料在哪一層？ |
| 4 | [validate_projection](../../standalone.py#L78)、[dispatch](../../standalone.py#L123)、[nativeTransaction](../../scripts/native-api.js#L14) | 哪些客戶端修改可以保存？哪些經濟操作必須走後端規則？ |
| 5 | [prepare-client.py](../../scripts/prepare-client.py)、[second-jobs.js](../../scripts/second-jobs.js) | 可維護補丁在哪裡？哪些檔案下次準備時會被覆寫？ |
| 6 | [client/index.html](../../client/index.html#L36)、[reference/main.js](../../reference/main.js)、[shared.js](../../reference/shared.js) | 畫面／規則究竟由哪個 bundle 載入？如何把壓縮名稱連回手寫適配層？ |
| 7 | [transfer-ui.py](../../scripts/transfer-ui.py)、[transfer_archive.py](../../transfer_archive.py)、[import-save.py](../../scripts/import-save.py) | 預覽與匯入的寫入界線？備份、同名衝突與重送如何處理？ |
| 8 | 對照本指南的測試表與 [DEVELOPMENT.md](../../DEVELOPMENT.md) | 測試驗證哪一層？哪些結論只是歷史紀錄？ |

塔與非預設 `server.py` 路徑最後再讀。它們各自有不同的狀態與資料協定，先混讀會讓一般副本的保存鏈變得難懂。

## 2. 先認識六個資料名稱

| 名稱 | 在目前後端的意思 | 來源 |
| --- | --- | --- |
| `doc` | 多個版本化文件的字典，值是 JSON 字串；`characters.v1` 為角色陣列，`account.v1` 為共用帳號資產 | [valid_doc](../../standalone.py#L58)、[parse_archive](../../transfer_archive.py#L26) |
| `rev` | 帳號存檔版本，保存時必須與資料庫目前值相符 | [dispatch/save](../../standalone.py#L123) |
| `wid` | 保存或經濟操作 ID；同 ID＋同請求回舊收據，不重做；不同內容回 `intent` 衝突 | [writes 表](../../standalone-schema.sql#L24)、[dispatch](../../standalone.py#L123) |
| `key`／`run` | 客戶端副本 key 與伺服器 run ID，對應本人角色、stage 與請求 | [runs 表](../../standalone-schema.sql#L31) |
| `promotion`／`localSecondJob` | 原保存格式的二轉選擇，以及本機實際轉職後保留的一轉資訊 | [localActivateSecond](../../scripts/second-jobs.js#L4) |
| `trade` | 玩家回覆的交易投影；本機統一回完整空結構，供裝備／背包 UI 讀取 | [client_reply](../../standalone.py#L71) |

不要把 `trade.uids=[]` 改解讀成玩家沒有背包物品；背包在 doc 中。它描述的是本機沒有授予交易權益的回覆契約，見 [DEVELOPMENT.md](../../DEVELOPMENT.md#L7)。

## 3. 用實際呼叫鏈讀程式

### A. 登入 → 讀檔 → 保存 → 重送

1. browser 的 `et` 統一發送 API 請求並放入 `x-session`；從 [reference/main.js](../../reference/main.js#L251) 搜尋 `async function et` 開始，再看 [prepare-client.py](../../scripts/prepare-client.py#L32) 如何為本機原生操作補 `wid`。
2. [standalone.api](../../standalone.py#L301) 驗來源與格式，將 `method/action/body/token` 交給 `dispatch`。註冊／登入有每 IP 每分鐘 24 次限制。
3. `dispatch` 開啟 PostgreSQL 交易；登入查密碼雜湊並可能執行 [upgrade_second_jobs](../../standalone.py#L115)，再建立 session、回傳 `save_reply`。
4. GET save 先 [authenticate](../../standalone.py#L109)，回 `doc/rev` 等資料。即使是讀取存檔，驗身分時也可能觸發既有角色二轉遷移，不能把這個 API 當作必然只讀。
5. PUT save 先檢查 `wid` 舊收據，再比較 `rev`、組合 doc／patch，經 `valid_doc`、`validate_projection` 與 `secondJobsValidate`；涉及轉職時另找本人城堡 run 證據。
6. 成功才更新 `accounts.doc/rev` 並寫入 `writes`。同一操作重送回收據；舊 rev 回 `conflict`；相同 wid 配不同請求回 `intent`。

對照：[test-backend.py](../../scripts/test-backend.py#L45) 的身分、版本、偽造資產及並發案例；[test-trade-projection.py](../../scripts/test-trade-projection.py) 的回覆形狀案例。這些測試這次沒有執行。

### B. 購買／精煉與一般副本結算

1. 從 [nativeTransaction](../../scripts/native-api.js#L14) 的 `switch(b.op)` 找對應 case。`buy`、`refine`、`sell`、`jcraft` 等修改帳號資產；最後由 `Yo(a)`／`Wc()` 輸出新 doc。
2. [standalone.native](../../standalone.py#L28) 啟動 `native-ledger.mjs`，stdin 為 `{doc,body,run}`，stdout 是 JSON；期限 20 秒。[ledger](../../scripts/native-ledger.mjs#L17) 等 stdout 寫完才退出，這與大型存檔截斷問題有關。
3. 一般 `/api/op` 在目前帳號鎖定的交易內檢查 wid、執行 Node、寫新 doc 和收據；不是先扣款、再另開交易保存。
4. 副本先建立 `/api/run`；loot 以本人 `key` 找 run，經 [validate_run](../../standalone.py#L289) 的時間／怪物／擊殺數檢查及 [run_cap](../../standalone.py#L282) 的上限，再交 [loot case](../../scripts/native-api.js#L181) 發放物品與卡片。
5. loot 的重送依 `runs.result` 中的 intent／granted，不走一般 `writes` 收據；不能把所有「重送」都當成同一條路。

對照：[test-backend.py](../../scripts/test-backend.py#L61) 的購買、精煉、副本與寶石案例；[test-native-pipe.py](../../scripts/test-native-pipe.py) 的大回覆管線案例。普通副本不是由 Python 每一幀重跑戰鬥，仍須把官方伺服器等價性列為未驗證。

### C. 二轉：共用補丁與伺服器驗證

1. 先讀 [localActivateSecond](../../scripts/second-jobs.js#L4)：確認 promotion 是同基底的 rank 2 且一轉等級達門檻，保存一轉資料，將 job 換成二轉、Job Lv.1／EXP 0，移除舊 promotion／spec。
2. 看 [prepare-client.py](../../scripts/prepare-client.py#L16) 的 `qI`、`io`、城堡資格、成就與顯示補丁；`io` 在已通關城堡後啟用轉職，避免城堡結算時序與職業經驗互相干擾。
3. 再讀 [upgrade_second_jobs](../../standalone.py#L115) 與 [nativeTransaction](../../scripts/native-api.js#L15) 的 `secondJobsMigrate/secondJobsValidate`。Python 保存遷移前快照；JS 檢查職業、專精、天賦、點數及是否有城堡證據。
4. 專精重置從 [localResetSpecialization](../../scripts/second-jobs.js#L13) 呼叫 `secondSpecReset`，由 [後端 case](../../scripts/native-api.js#L70) 扣除規則中的費用；不能只清除 browser 的 spec。
5. 想追戰鬥實際用什麼技能，讀 [nativeSecondJobLoadout](../../scripts/native-api.js#L2) 對 `hg` 的使用，以及 [test-second-job-rules.mjs](../../scripts/test-second-job-rules.mjs) 的 loadout／城堡原生函式鏈。

既有 [二轉驗證邊界](../../DEVELOPMENT.md#L20) 說明代表職業畫面與全職業規則檢查的差異；這份指南不把兩者合併成全職業遊玩通過。

2026-12-02 實測補充：上述「城堡證據」目前只綁帳號，沒有完整綁定角色與勝利；任意副本紀錄亦能放行職業等級改寫。兩項 P1 已在隔離 HTTP／DB 重現，不能把程式中存在驗證器理解成完整防護。最新結果與重現工具見 [二轉開放檢查](second-job-readiness.md)。

### D. 角色搬家：匯出 → 預覽 → 備份 → 原子匯入

1. [export-official.js](../../tools/character-transfer/export-official.js) 只在指定 HTTPS 官網讀目前 session 的 save；輸出檔選取 name、doc、來源、時間與校驗碼，不匯出 session token。
2. [Move-Coffee.cmd](../../Move-Coffee.cmd) 或 [.command](../../Move-Coffee.command) 啟動獨立的 `TransferServer`。遊戲 API 不因此多出公開管理接口。
3. [app.js](../../tools/character-transfer/app.js) 選檔後呼叫 `/preview`，以 generation 防止舊回覆覆蓋新檔；角色文字用 `textContent` 呈現。
4. [parse_archive](../../transfer_archive.py#L26) 驗證文件形狀、大小、職業、物品與校驗碼；摘要不等於寫入。
5. `/import` 經 [execute_import](../../scripts/transfer-ui.py#L36) 先備份清理過頂層欄位的 archive，再透過固定 Docker 指令將 JSON 寫入子程序 stdin。
6. [import_account](../../scripts/import-save.py#L9) 在同一交易建立帳號及 `transfer:<wid>` 收據；遇同名既有帳號不覆蓋。相同 wid 的重試還會檢查 doc digest 與密碼。

對照：[test-transfer.py](../../scripts/test-transfer.py)、[test-transfer-exporter.mjs](../../scripts/test-transfer-exporter.mjs)。本次未登入官網、未讀玩家存檔，也未執行匯入。

### E. 塔與登入排錯的閱讀入口

- 塔：[standalone.socket](../../standalone.py#L323) → [tower.websocket](../../tower.py#L30) → [native-tower.mjs](../../scripts/native-tower.mjs) → [native-simulation-api.js](../../scripts/native-simulation-api.js)。追 `start/resume/in/end`，區分資料庫 packets、Node checks 與最終 claim。這條路有獨立 worker 與模擬繪圖物件，不能拿一般 loot 測試代替。
- 登入異常：[diagnose-login.py](../../scripts/diagnose-login.py#L24) 依序查帳號、雜湊格式、角色、記憶體遷移與 JSON 回覆；沒有把帳號存在等同於登入成功。
- 資料庫憑證不符：[repair-db.py](../../scripts/repair-db.py#L52) 先核對 Compose 專案與 volume，再檢查實際密碼連線；明確 `--repair` 才備份、改憑證、驗證及重建 web。閱讀 `probe/repair/main` 足以先理解操作界線，不必為閱讀而執行。

## 4. 如何閱讀壓縮後的前端

主 bundle 有大量長行與短變數。先從手寫適配程式找到符號，再在保存來源定位，不要直接全文輸出幾 MB 的單行。

| 符號／定位文字 | 本次確認的關聯 | 來源 |
| --- | --- | --- |
| `async function $V`、`$V().catch(` | browser 啟動；生成 Node 版本時移除自動啟動呼叫 | [reference/main.js](../../reference/main.js#L5140)、[prepare-client.py](../../scripts/prepare-client.py#L41) |
| `async function et` | API 請求封裝 | [reference/main.js](../../reference/main.js#L251) |
| `qI`、`io` | 角色正規化／保存路徑的二轉補丁錨點 | [prepare-client.py](../../scripts/prepare-client.py#L16) |
| `Ew`、`qw`、`hg`、`G5` | 轉職選擇、結算、loadout、裝備規則的閱讀錨點 | [reference/main.js](../../reference/main.js#L135)、[native-api.js](../../scripts/native-api.js#L2) |
| `Fu`、`Wc` | 載入／輸出 doc；由共享 chunk 匯入，並非都在 main 宣告 | [main 的 import](../../reference/main.js#L3)、[native-api.js](../../scripts/native-api.js#L14) |
| `preservedRules`、`localSecondJobs` | 本機額外匯出，便於規則檢查 | [prepare-client.py](../../scripts/prepare-client.py#L38)、[second-jobs.js](../../scripts/second-jobs.js) |

以下命令只搜尋來源，可在專案根目錄使用：

```powershell
# 找手寫入口，排除素材與壓縮 vendor
rg -n '^def |^async def |^class ' standalone.py tower.py transfer_archive.py
rg -n 'case |secondJobsValidate|nativeTransaction' scripts/native-api.js
rg -n 'write_text|patch_once|native-engine' scripts/prepare-client.py

# 長行只輸出匹配片段；單引號讓 PowerShell 保留 $V
rg -n -o 'async function (et|\$V)\([^)]*\)' reference/main.js
rg -n -o 'function (qI|io|Ew|qw|hg|G5)\([^)]*\)' reference/main.js
```

符號名綁定固定 build；更換上游版本後不能假定仍對應同一功能。`patch_once` 的命中斷言就是一個明確的版本相依點。

## 5. 啟動與測試前置條件

Windows 的既有啟動方式是執行 `Start-Coffee.cmd`，或在專案根目錄呼叫 `Start-Coffee.ps1`；macOS 為 `Start-Coffee.command`。腳本先執行準備程式，才進 Docker。它會改寫產生物、缺少時建立 `.env`、建置與重建 web，因此不是純檔案檢查。本次沒有執行。

新 `.env` 設定主機 `COFFEE_PORT=8787`；Compose 沒取得該值時預設 8786；容器服務固定 8786。不要把測試內的 `127.0.0.1:8786` 直接當作所有主機的遊戲網址。來源：[Start-Coffee.ps1](../../Start-Coffee.ps1#L13)、[compose.yaml](../../compose.yaml#L23)、[standalone.main](../../standalone.py#L345)。

目前環境已確認 `py -3` 為 Python 3.12.7、Node 為 v24.19.0；`Get-Command docker` 未解析到指令，沒有檢查 daemon；容器預期的 Node 22 尚未啟動。剛下載的 checkout 無 `.env`、`var/`、`native-engine.mjs`。直接 `docker compose build` 也不能跳過 Dockerfile 要求的 native engine 產生步驟。

### 測試索引：先看依賴，再決定執行位置

下列全部為**本次未執行**。這張表用來定位證據與依賴，不是可直接整批貼上的測試命令。

| 測試來源 | 覆蓋的層 | 執行前須注意 |
| --- | --- | --- |
| [test-trade-projection.py](../../scripts/test-trade-projection.py) | 回覆投影、舊收據形狀、不共享可變狀態 | Python、aiohttp／psycopg 可匯入；設假 DSN，不連 DB |
| [test-transfer-exporter.mjs](../../scripts/test-transfer-exporter.mjs) | 模擬 browser 的匯出成功／拒絕契約 | Node 內建 VM、WebCrypto；需從專案根目錄執行；不是實際官網驗收 |
| [test-native-pipe.py](../../scripts/test-native-pipe.py) | Node 管線、大型 ASCII／中文 JSON、拒絕操作 | 已產生 native engine、Node；無 DB，歷史問題涉及 Linux 管線 |
| [test-second-job-rules.mjs](../../scripts/test-second-job-rules.mjs) | 二轉規則、城堡結算、技能 loadout／資產 | native engine、client bundle／資產；沒有瀏覽器操作 |
| [test-equipment-rules.mjs](../../scripts/test-equipment-rules.mjs) | 職業／性別／部位裝備規則 | 會建立 `var/equipment-rules-engine.mjs` 與 `var/equipment-fixtures.json` |
| [test-backend.py](../../scripts/test-backend.py) | 8 個 HTTP／DB 契約案例 | 服務 8786、正確 DSN；需要資料庫既有 `coffeeqa1202` fixture；建立並修改 QA 帳號 |
| [test-second-jobs.py](../../scripts/test-second-jobs.py) | 6 個二轉 HTTP／DB 案例 | 沿用 backend 呼叫方法與上述 fixture；建立隔離 QA 帳號 |
| [test-equipment-http.py](../../scripts/test-equipment-http.py) | 裝備保存、重送、衝突與重登入 | `COFFEE_ISOLATED_TEST=1`、專用 QA DB、equipment fixtures、HTTP 服務 |
| [test-large-import-login.py](../../scripts/test-large-import-login.py) | 大型匯入、遷移、登入及操作重送 | `COFFEE_ISOLATED_TEST=1`、隔離 DB／HTTP／native engine |
| [test-equipment-ui.cjs](../../scripts/test-equipment-ui.cjs) | 實際登入、裝備、卸下、重穿、重登入 | 私人 `var/qa/node_modules/playwright`、Chrome、明確測試 URL／帳密環境變數；會操作角色與寫證據 |
| [test-transfer.py](../../scripts/test-transfer.py) | 預覽、備份、匯入、重送、並發與授權 | Docker 服務、既有 QA fixture；啟動本機工具、寫入新 QA 帳號與 `var/transfers` |
| [test-db-recovery.py](../../scripts/test-db-recovery.py) | 密碼不符、備份／還原、回復與 web 啟動失敗 | Docker、既有 `coffee-survivors-web:latest` image；建立／刪除隨機 QA Compose 專案及 volume、寫私人備份 |

Docker image 只 COPY 少量執行期 scripts，`.dockerignore` 也排除其餘 scripts。測試檔不會自動存在於 web image。[DEVELOPMENT.md](../../DEVELOPMENT.md#L19) 記載先 `docker compose cp` 測試檔再在容器執行的做法；仍須檢查每個測試的完整相依檔與隔離資料庫，不能只搬單檔就假定可跑。來源：[Dockerfile](../../Dockerfile#L7)、[.dockerignore](../../.dockerignore)。

## 6. 依未來問題找入口

| 要理解的問題 | 第一站 | 之後交叉核對 |
| --- | --- | --- |
| 乾淨下載無法啟動 | `Start-Coffee.ps1`、`prepare-client.py`、Dockerfile | 是否缺來源／產生物、`.env` 與既有 volume 是否一致 |
| 登入失敗 | `standalone.dispatch`、`upgrade_second_jobs` | `diagnose-login.py`、`native-ledger.mjs`、大型管線測試 |
| 存檔 conflict 或重複扣款疑問 | `rev/wid/digest`、`writes` | 對應 native case、同一交易及重送測試 |
| 裝備按鈕無作用 | `client_reply.trade`、UI 入口 | `G5`、`validate_projection`、裝備 UI／HTTP／規則三層 |
| 二轉／專精／技能問題 | `second-jobs.js`、`secondJobsValidate` | `hg`、城堡原生結算鏈、代表職業的實際畫面 |
| 搬家校驗失敗或帳號衝突 | `parse_archive`、`import_account` | `app.js` 的 pending／wid、備份與收據 |
| 塔不同步 | `tower.py`、`native-tower.mjs` | `native-simulation-api.js`、封包回放與歷史未驗收項目 |
| 看到 `game.py` 的 tick／reward | 先確認是否正在讀 `server.py/public` 路徑 | 不能直接拿它解釋目前 Compose 遊戲行為 |

文件閱讀完成的判準，是能沿這些入口找到實際定義、資料所有者與測試依賴；不是宣稱已逐一理解壓縮 bundle 的所有畫面、數值或隱藏規則。未驗證項目集中在 [專案地圖 U1–U8](project-map.md#7-未驗證與接手時的缺口)。
