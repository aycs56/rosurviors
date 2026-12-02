# coffee-surviors 專案地圖

查核日期：2026-12-02（Asia/Taipei）。來源基準：`d5f62828e0ecf0994a880bba2ffe0443002394e6`。

這個專案把保存的 RO Survivors 瀏覽器程式接到本機 Python／PostgreSQL 後端。遊戲主鏈是 `standalone.py` → `scripts/native-api.js`。根目錄另有 `server.py`、`game.py` 與 `public/`，屬於另一套實作，沒有被目前正式啟動鏈採用。

## 私人服務追加後的入口（目前實作）

後續使用者已授權部署與產品變更。Windows 正式路徑改為 [Start-Coffee.cmd](../../Start-Coffee.cmd) → [windows-service.py](../../scripts/windows-service.py) → WinSW／原生 Python → [serve-native.py](../../scripts/serve-native.py) → `standalone.py`，資料庫使用 PostgreSQL 18／loopback 55433。系統服務 Automatic／LocalService，監測 600 秒、最多恢復 3 次；[service_monitor.py](../../scripts/service_monitor.py) 是有限次恢復策略。

公開 HTTPS → 既有 Caddy 新增的遊戲站台 → loopback 8787 → [access_web.py](../../access_web.py) 入口、Host／Origin／session／noindex → 原有遊戲。名單及 session 由 [access_control.py](../../access_control.py) 與 [access-schema.sql](../../access-schema.sql) 的 `local_access` schema 保存，遊戲角色仍在 `localro`。

本機 [Manage-Access.bat](../../Manage-Access.bat) → [access_admin.py](../../scripts/access_admin.py) → 管理員登入＋啟動授權 → [access-manage.py](../../scripts/access-manage.py) 固定 stdin 命令。新 UI 在 `tools/access-login`／`tools/access-admin`，不公開管理工具。runtime／私密設定／DB 都在 Git 忽略的 `var/`；來源雜湊在 [runtime-lock.json](../../deploy/runtime-lock.json)。

目前驗證見 [implementation-evidence.md](implementation-evidence.md)。以下原探索章節保留 Git 基準的 Docker 路徑與行號；不能將其中「未執行」或「目前 Docker」視為新服務的現況。舊 Docker 仍可由 `Start-Coffee-Docker.cmd` 進入，但未在這台電腦驗證。

本文是程式碼探索結果，不是遊戲可用性驗收。`程式確認` 代表已核對檔案與呼叫關係；`歷史紀錄` 代表既有文件的說法；`未驗證` 代表這次未取得執行證據。行號以本次基準為準；壓縮程式請搭配函式名搜尋。

接著閱讀：[程式碼閱讀指南](code-reading-guide.md) · [功能主檔](../../專案功能主檔.md) · [探索與驗證紀錄](team-run.md)。

## 1. 原始基準的 Docker 執行架構

```mermaid
flowchart TD
    Start["Start-Coffee.ps1 / .command"] --> Prepare["scripts/prepare-client.py"]
    Ref["reference/main.js + index.html"] --> Prepare
    Patch["second-jobs.js / native-api.js / native-simulation-api.js"] --> Prepare
    Prepare --> Client["client/index.html + build + assets"]
    Prepare --> Native["native-engine.mjs（產生物）"]
    Start --> Compose["compose.yaml / Dockerfile"]
    Compose --> Web["standalone.py · aiohttp · 容器 8786"]
    Compose --> DB[("PostgreSQL 18 · localro schema")]
    Browser["瀏覽器 · 主機預設 8787"] -->|"靜態頁面 / API / WebSocket"| Web
    Web --> Client
    Web -->|"psycopg 交易"| DB
    Web -->|"JSON stdin / stdout"| Ledger["native-ledger.mjs · Node"]
    Ledger --> Native
    Web -->|"endless=1"| Tower["tower.py → native-tower.mjs"]
    Tower --> Native
    Tower --> DB
```

來源：[啟動器](../../Start-Coffee.ps1#L1)、[Compose](../../compose.yaml#L1)、[Dockerfile](../../Dockerfile#L1)、[HTTP／靜態服務註冊](../../standalone.py#L345)、[原生規則橋接](../../standalone.py#L28)、[塔分流](../../standalone.py#L323)。圖中塔只有程式路徑確認，尚無本次實跑結果。

### 技術與版本

| 層次 | 程式碼中的設定 | 判讀 |
| --- | --- | --- |
| 瀏覽器 | ES modules；`client/build/main-BhDiOjbR.js` 及多個共享 chunk | 已編譯的瀏覽器 bundle，不是可直接套用 npm 開發指令的原始前端專案；見 [HTML 載入點](../../client/index.html#L36) |
| 遊戲引擎 | 保存的自訂 JavaScript 遊戲程式；共享 bundle 含 PixiJS 與 Three.js 程式 | 沿用 bundle 的實際 API；未從套件鎖檔確認各函式庫精確版本，見 [shared.js](../../reference/shared.js) |
| Web 後端 | Docker `python:3.12-slim`；`aiohttp>=3.13,<4`、`psycopg[binary]>=3.2,<4` | 依賴範圍不是完整版本鎖定，見 [requirements.txt](../../requirements.txt)、[Dockerfile](../../Dockerfile#L1) |
| 原生規則程序 | 從 `node:22-bookworm-slim` 複製 Node 執行檔 | 不是額外的 HTTP Node 服務，見 [Dockerfile](../../Dockerfile#L1) |
| 資料庫 | `postgres:18`、具名 volume `coffee-data` | 儲存本機帳號與遊戲資料，見 [compose.yaml](../../compose.yaml#L4) |
| 版本標記 | `BUILD='9742f92f6'`、`LOCAL_VERSION='second-jobs-1'` | 本機程式常數，不代表官網目前版本，見 [standalone.py](../../standalone.py#L21) |

`scripts/map-export/project.godot` 的名稱是 Coffee map importer，只是另一條資產轉換工具鏈；不能據此把目前遊戲誤判為 Godot 執行專案。見 [工具設定](../../scripts/map-export/project.godot)、[地圖匯出程式](../../scripts/map-export/maps.gd)。

## 2. 目錄與檔案責任

基準提交共有 9,674 個追蹤檔，其中 `client/` 9,388 個、`public/` 221 個；大量檔案是素材。理解專案時先讀下表的手寫入口，再查 bundle 與特定素材，不必逐檔閱讀圖像。

| 路徑 | 責任與建議讀法 |
| --- | --- |
| [README.md](../../README.md) | 只有指向離線玩家教學的提示，不是架構文件 |
| [DEVELOPMENT.md](../../DEVELOPMENT.md) | 既有實作、歷史驗收與限制；與實際程式交叉核對 |
| [Start-Coffee.ps1](../../Start-Coffee.ps1)、[Start-Coffee.command](../../Start-Coffee.command) | 準備 bundle、建立缺少的 `.env`、建置／重建容器 |
| [standalone.py](../../standalone.py) | 目前 HTTP／WebSocket 入口、身分驗證、存檔版本、投影限制、操作交易與靜態頁面 |
| [standalone-schema.sql](../../standalone-schema.sql) | 目前 `localro` schema 的 8 張表與索引；`standalone.main()` 啟動時執行 |
| [tower.py](../../tower.py) | 塔的連線、Node worker、輸入檢查回放、checkpoint 與結算提交 |
| [reference/](../../reference/) | 保存的主程式、共享 bundle、HTML、manifest、service worker 與資產 hash 清單；作為本機產生鏈輸入 |
| [client/](../../client/) | 目前靜態服務根目錄；包含 `build/`、素材與 `rules.json`，部分檔案由準備腳本覆寫 |
| [scripts/prepare-client.py](../../scripts/prepare-client.py) | 本機 host 適配、二轉補丁、API 操作 ID、browser／Node 產生物 |
| [scripts/native-api.js](../../scripts/native-api.js) | Node 端規則適配：二轉驗證、購買、精煉、出售、寶石、抽取、掉落等 |
| [scripts/second-jobs.js](../../scripts/second-jobs.js) | browser 與 Node 共用的二轉啟用、舊一轉資料保存、專精重置呼叫 |
| [scripts/native-ledger.mjs](../../scripts/native-ledger.mjs)、[native-host.mjs](../../scripts/native-host.mjs)、[native-tower.mjs](../../scripts/native-tower.mjs) | 一次性交易橋接、模擬 DOM host、長駐塔回放程序；三者用途不同 |
| [tools/character-transfer/](../../tools/character-transfer/) | 搬家頁面、前端狀態與官網匯出 bookmarklet |
| [transfer_archive.py](../../transfer_archive.py)、[scripts/transfer-ui.py](../../scripts/transfer-ui.py)、[scripts/import-save.py](../../scripts/import-save.py) | 存檔解析、獨立 loopback 工具、資料庫原子匯入 |
| [scripts/diagnose-login.py](../../scripts/diagnose-login.py)、[scripts/repair-db.py](../../scripts/repair-db.py) | 登入只讀診斷、資料庫憑證診斷／明確指定修復 |
| [scripts/](../../scripts/) 的 `test-*` | 分層契約、規則、HTTP、瀏覽器與恢復測試；部分依賴私人 fixture，見閱讀指南 |
| [server.py](../../server.py)、[db.py](../../db.py)、[game.py](../../game.py)、[schema.sql](../../schema.sql)、[public/](../../public/) | 另一套自製客戶端／伺服器路徑，不在目前 Docker COPY／CMD 中 |
| [scripts/import-art.py](../../scripts/import-art.py)、[scripts/map-export/](../../scripts/map-export/) | 從本地 Godot PCK 轉出另一套 `public/` 資產的工具；不是目前每次啟動步驟 |
| [scripts/build-player-guide.py](../../scripts/build-player-guide.py)、[CHARACTER-TRANSFER.md](../../CHARACTER-TRANSFER.md) | 離線玩家教學產生器及搬家說明；教學使用 [既有截圖](../player-guide/images/transfer-tool.png) |

`.env`、`var/`、`native-engine.mjs` 被 [.gitignore](../../.gitignore) 排除。本次新 checkout 三者皆不存在。`var/` 是私人備份／測試材料慣用目錄，不能把它當可一律刪除的 cache。

## 3. 來源、補丁與產生物

| 輸入 | 轉換 | 輸出／消費者 |
| --- | --- | --- |
| `reference/main.js`、`scripts/second-jobs.js` | host 白名單、轉職與操作 ID 補丁；`patch_once` 斷言命中一次 | `client/build/main-BhDiOjbR.js`，由瀏覽器載入 |
| 上列已補丁程式、`scripts/native-api.js`、`scripts/native-simulation-api.js` | 移除 browser 自動啟動、改寫相對 import、替換部分繪圖介面、附加規則匯出 | `native-engine.mjs`，由兩種 Node worker 載入 |
| `reference/index.html` | 移除外部字型 link、加入本機 build meta | `client/index.html` |
| 準備腳本常數 | 寫入狀態與簡化 service worker | `client/status.json`、`client/sw.js` |
| `reference/sw.js`、manifest、既有 rules | `scripts/mirror-official.py` 列舉並下載官網檔案 | `client/`、`reference/assets-lock.json`；不是日常啟動步驟 |

來源：[prepare-client.py](../../scripts/prepare-client.py#L8)、[輸出段落](../../scripts/prepare-client.py#L38)、[鏡像工具](../../scripts/mirror-official.py#L38)。若將來修改行為，要追到補丁來源；只改產生物可能在下一次啟動被覆寫。

`client/rules.json` 是後端與匯入驗證使用的現成規則快照，含 306 個物品、147 個怪物、13 個 stage 定義。準備腳本會匯出 `preservedRules`，但**不會寫入 `rules.json`**；目前可讀腳本中未找到完整、明確的 rules 快照重建步驟。不能假定執行準備腳本就會同步這份 JSON。

`reference/assets-lock.json` 記錄 build `9742f92f6`、9,385 筆檔案與空的 `failed` 清單；這次只確認清單內容，未重下載或逐筆重算所有資產 hash。已另外確認 `reference/shared.js` 與 `client/build/soul_linker-B1Cg7XXW.js` 的 SHA-256 相同；見 [驗證紀錄](team-run.md)。

## 4. API、資料與權威邊界

`standalone.api()` 接受 GET／POST／PUT，驗 Origin、限制登入頻率、解析 JSON 或 query，再把同步交易交給背景執行緒中的 `dispatch()`。身分由 `x-session` 傳入，資料庫保存 token 的 SHA-256。路由使用 action 字串分派，部分 action 沒有逐一限制 method；下表列程式內的功能分支，不是 OpenAPI 規格。來源：[api](../../standalone.py#L301)、[dispatch](../../standalone.py#L123)。

| 入口／分支 | 程式行為與資料 |
| --- | --- |
| `/api/register`、`login`、`logout` | 帳密、scrypt、session；登入與有效 session 存取可能觸發二轉遷移 |
| `GET /api/save`、`PUT /api/save` | 完整／patch 存檔；`rev` 樂觀版本檢查，`wid`＋digest 收據；先檢查經濟／裝備投影及二轉規則 |
| `/api/run`、`/api/op` 的 `loot`、`runstate` | 本人角色的 run、相同 key 的意圖檢查、時間／怪物／掉落上限、結算收據 |
| `/api/op` 的其他已實作操作 | `nativeTransaction` 產生新 doc，與回覆收據在同一 PostgreSQL 交易內保存 |
| `/api/name`、`presets*` | 名稱登記、10 格配置；配置存入 `services`，不是一般 doc patch |
| `/api/endless*`、`/ws?endless=1`、`/ws-run?endless=1` | 塔資訊／強化，以及獨立回放 worker；不能以接口存在宣稱塔已可完整遊玩 |
| `/api/mail*`、`ladder`、`lobbies`；一般 `/ws` | 郵件為空／確認回覆、排行榜空資料、固定單頻道；一般 WS 回空玩家／好友並處理頻道查詢，非完整多人社交 |
| `/api/health` | 真正連接資料庫讀 server version，與單純 HTTP 存活不同 |
| 未實作 action／原生 operation | 分別回 `unsupported`；不能從保存的前端 UI 推定後端均有支援 |

### 存檔不是直接的角色 JSON

`accounts.doc` 是 JSONB **字典**；其中 `characters.v1`、`account.v1` 等值仍是 JSON **字串**。角色陣列需再 `JSON.parse`／`json.loads`。`valid_doc()`、`parse_archive()` 都檢查這種形狀。見 [valid_doc](../../standalone.py#L58)、[匯入格式](../../transfer_archive.py#L26)。

| `localro` 表 | 用途 | 來源 |
| --- | --- | --- |
| `accounts` | 帳號、password hash、doc、rev、recovery | [schema](../../standalone-schema.sql#L2) |
| `sessions` | token digest、帳號、到期時間 | [schema](../../standalone-schema.sql#L19) |
| `writes` | `(account,wid)` 唯一；請求 digest 與已提交回覆，供保存／操作重送 | [schema](../../standalone-schema.sql#L24) |
| `runs` | 一般副本請求、角色、stage、開始時間、結算結果；`(account,key)` 唯一 | [schema](../../standalone-schema.sql#L31) |
| `migrations` | 二轉遷移版本與完整 before_doc 快照 | [schema](../../standalone-schema.sql#L12) |
| `names` | 名稱與帳號／角色對應 | [schema](../../standalone-schema.sql#L42) |
| `tower_runs` | seed、初始存檔、輸入封包、塔結算狀態；每帳號最多一筆未結束紀錄 | [schema](../../standalone-schema.sql#L48) |
| `services` | presets 與搬家 `transfer:<wid>` 收據 | [schema](../../standalone-schema.sql#L60)、[import_account](../../scripts/import-save.py#L9) |

一般副本戰鬥主要在 browser 執行，本機後端驗證提交條件並發放規則操作結果；塔另有輸入回放。兩者並非同一套伺服器全程模擬。這是由 [validate_run](../../standalone.py#L289)、[loot 操作](../../scripts/native-api.js#L181) 與 [塔 worker](../../scripts/native-tower.mjs) 推得的架構界線，不代表已證明與官方伺服器等價或完成資安稽核。

## 5. 搬家與恢復工具是獨立路徑

```mermaid
flowchart LR
    Official["官網已登入分頁"] -->|"export-official.js 讀取 save"| Archive["JSON 匯出檔"]
    Archive --> UI["Move-Coffee → transfer-ui.py → 搬家頁"]
    UI -->|"preview：不寫 DB"| Parse["transfer_archive.parse_archive"]
    UI -->|"import"| Backup["var/transfers 備份"]
    Backup -->|"固定 Docker 指令 / stdin JSON"| Import["import-save.py"]
    Import --> DB[("新帳號 + transfer 收據")]
```

來源：[匯出器](../../tools/character-transfer/export-official.js)、[頁面狀態](../../tools/character-transfer/app.js)、[工具服務](../../scripts/transfer-ui.py#L10)、[備份與匯入](../../scripts/transfer-ui.py#L24)、[資料庫交易](../../scripts/import-save.py#L9)。工具綁定 `127.0.0.1` 動態 port，POST 檢查 Host、Origin 與啟動 token。SHA-256 是檔案校驗，沒有官方簽章驗證；同名帳號不覆蓋。

`diagnose-login.py` 使用只讀 SQL，分析帳號格式與記憶體內遷移；`repair-db.py` 則檢查 Compose 設定與既有 volume，預設只診斷，`--repair` 才進入備份、同步憑證及 web 重建。預設診斷仍會啟動一次性 web probe 容器，不能當作毫無程序副作用的檔案檢查。來源：[診斷](../../scripts/diagnose-login.py#L24)、[probe](../../scripts/repair-db.py#L45)、[修復](../../scripts/repair-db.py#L52)。本次兩者皆未執行。

## 6. 另一套路徑如何區分

| 項目 | 目前 Compose 路徑 | `server.py` 路徑 |
| --- | --- | --- |
| Web server | aiohttp `standalone.py` | 標準庫 `ThreadingHTTPServer` |
| 靜態根目錄 | `client/` | `public/` |
| 身分傳遞 | `x-session` | `coffee` HttpOnly cookie |
| 資料庫 | psycopg 直接操作 `localro.*` | `db.Database.call()` → SQL `coffee_call()`；另有本地 postgres single-user 模式 |
| 遊戲狀態 | 原版 doc 字典、JS 規則橋接 | `game.py` 的 `begin/step/rewards` 與獨立角色 sheet |
| API | `save/run/op` 等 | `roster/create/equip/start/tick/choice/finish/pause` 等 |

來源：[server.py](../../server.py#L35)、[db.py](../../db.py#L11)、[schema.sql](../../schema.sql#L21)、[game.py](../../game.py#L60)。稱它「另一套／非預設路徑」是根據目前啟動引用；沒有推定它可刪除、已正式棄用，或仍能正常啟動。

## 7. 未驗證與接手時的缺口

| ID | 已知依據 | 本次未驗證事項 |
| --- | --- | --- |
| U1 | 命令環境找不到 `docker`；checkout 無 `.env`、`native-engine.mjs` | Docker 安裝／daemon、產生鏈執行、建置、登入與實際遊玩；不代表整台電腦必然未安裝 Docker |
| U2 | 測試含私人 QA 帳號、`var/` fixture 或 Playwright 依賴 | 乾淨 checkout 尚不足以直接重跑所有測試；不能用玩家資料替代 |
| U3 | [既有手冊](../../DEVELOPMENT.md#L5) 記載塔驗收未完成 | 塔長局回放、畫面、斷線恢復及正常結算 |
| U4 | [既有手冊](../../DEVELOPMENT.md#L20) 限定二轉實際畫面證據 | 全職業長局、完整城堡故事；歷史代表職業驗收不等於全職業通過 |
| U5 | mail／ladder／社交程式存在簡化回覆 | 完整官方社交、交易、郵件與掉率等價性；空回覆不能當成功實作 |
| U6 | `rules.json` 與主 bundle 分別保存 | 規則快照重建／同步方式、上游新版本相容、所有資產 hash 與使用權範圍未做完整稽核 |
| U7 | [Mac 啟動器](../../Start-Coffee.command) 與 [歷史驗收紀錄](../../DEVELOPMENT.md#L58) | Mac 實機；目前主機 Node 24 與容器 Node 22 的執行相容性 |
| U8 | 本基準沒有 `.github/`；依賴使用版本範圍 | 自動 CI 門檻、依賴完整鎖定與新環境重現性 |

完整驗證邊界與本次真正執行的檢查，見 [team-run.md](team-run.md)。
