# 私人遊戲入口與本機帳號管理：設計規格

## V1.3：郵件獎勵與多管理員（已確認，正式實作中）

2026-12-03 使用者回覆「確認 V1.3，繼續正式實作」（call_f40598d7e5464f5bbffd31df5f15fc7c）。確認 mail-admin.html SHA256 `cb78cbffc6f528df4952f8ac72bae0b3957504c16595ef7ef5780915f3b7e7cd` 及同版 CSS／JS／證據；以下「待確認」僅保留為設計階段歷史，不再阻擋相依實作。

2026-12-03，需求 v11 已確認；本節為新範圍的 canonical 設計，下方 V1.1／V1.2 為已實作的歷史基線。開啟 [mail-admin.html](design/mail-admin.html) 或 [Preview-Mail-Admin.bat](design/Preview-Mail-Admin.bat)。此版仍是記憶體模擬，沒有正式郵件、管理員遷移或 API 接線。

沿用 access.css 的淺色 Glassmorphism、系統字型、藍紫 primary、SVG、原入口管理結構；新增 mail-admin.css／js。保持原生 HTML／CSS／JS，不引入套件／外部字型。新列表選擇、數量與文字元件已依 [Textarea](https://huangchiyu.com/Vibe-UI-Atlas/components/textarea/)、[Multi-select](https://huangchiyu.com/Vibe-UI-Atlas/components/multi-select/) 及 [Number Input](https://huangchiyu.com/Vibe-UI-Atlas/components/number-input/) 於 2026-12-03 查閱；玩家選擇採可搜尋的 checkbox 清單，對象模式使用 radio，數量使用 number 而非 slider。既有 Data Table／Confirmation Dialog／Password Field 模式沿用。共享行為 ID 為 labeled-input、search-filter-list、input-and-choice、picker-range、multi-field-dialog、action-feedback。新圖示是本機 SVG path，物品圖引用 client/assets，不新增第三方來源。

### PM 覆蓋與畫面契約

| 需求／故事 | 畫面／錨點 | 狀態與預期操作 | PM 設計檢查 |
| --- | --- | --- | --- |
| R25／US-M1 | M screen-mail；W1 step-1 | 新增選單、撰寫、標題 80／內文 4,000 字、必填錯誤、取消 | passed，compose-desktop/mobile |
| R26／US-M1 | W2 step-2、catalog、picked-summary | 搜尋／類別、多選／清除、各項數量、無附件／零結果／非法數量；原素材圖示 | passed，attachments-desktop/mobile |
| R27／US-M1 | W3 step-3；W4 step-4 | 指定多帳號或全體；離線可選；空收件人拒絕；列每人附件、帳號與數量、確認勾選、取消／返回 | passed，recipients/all-recipients/confirmation |
| R28／US-M3 | H screen-history；H1 history-detail | 搜尋／範圍篩選、無結果、送達／領取數、內容與附件；失敗保留重試 | passed，history/detail/send-failure |
| R29–R30／US-M4 | A screen-admins；A1 admin-create；A2 admin-confirm | 新增、重複、密碼不符、啟停、刪除輸入名稱、操作失敗；主要 aycs56 與目前登入者無停刪操作 | passed，admins/admin-create/admin-disable/admin-delete |
| R12／R29 | L login-screen；C screen-access | 改登入說明，多管理員示意登入；原入口 CRUD 與新選單保持同頁 | passed，login/access desktop/mobile；原密碼驗證待工程 |
| R28／US-M2 | P 原遊戲郵差／mailbox | 遊戲畫面沿用原 M9/E9；已有附件格、領取、刪除與錯誤提示，新增後端而不重畫 | 來源已核對；真實收信／領取尚待實作與 QA |
| R31 | review-flow、驗證矩陣 | 測試與正式資料隔離、真正冪等／交易／越權／容量與遷移驗證 | 設計不證明後端安全；必須工程驗收 |

PM／UI/UX 在同會話逐項核對 v11，47 項設計互動／排版斷言、Chromium 151.0.7922.34、1440×1000／390×844／360×800、DPR 1，JS page errors 0。結果見 [qa.json](https://github.com/aycs56/rosurviors/blob/cc60241d9771638017083b7cd8ebf70ab4d7db97/docs/ai-team/design/evidence/mail-v1.3/qa.json)。實際檢視桌面總覽、確認信件、管理員名單與手機確認信件；各主頁 15 組尺寸無頁面水平溢位。此通過僅表示設計覆蓋，使用者尚未確認 V1.3 可視版本，正式功能未完成。

### 尺寸、素材與移交

| 物件／資產 | 具體規則／採用來源 | 正式目的地與處理 |
| --- | --- | --- |
| M/A/H/C/L 外框 | 1440 上限、左右 32px；sidebar 200px／gap28；≤700px sidebar 2×2，左右14px；標題30/26px | tools/access-admin/index.html、style.css；保留可見選單與既有入口 |
| W 四步對話框 | 桌面寬960px、padding30；手機寬 viewport−16px／padding18；最大高 viewport−16px、footer sticky；44px 最小操作區 | 管理前端相同原生 dialog，鍵盤 Tab 限定、Esc 取消，提交時防重複 |
| A/H/C 名單 | 桌面表格、460px 高內捲動；手機有欄名的卡片、440px 內捲動 | 正式資料替換 demo；不縮小文字或藏主要操作 |
| 表單／焦點 | 原 #7e8faa 框、#2662d5 3px focus、深字 #14213b；textarea line-height1.7 | 沿用 accepted tokens；明確欄名與錯誤，不能只靠顏色 |
| 物品圖示 | client/assets/items/{1101,1201,985,984,1010,9001}.png、cards/4001.png、icons/jewel_r.png；32/44px object-fit contain、pixelated | 後台安全資產端點／完整合法目錄；現為8筆示意，不宣稱全部物品已驗 |
| SVG | coffee/users/shield/mail/history/plus/close/arrow 及既有 CRUD path；20px、stroke1.7 | 正式 UI 使用相同 SVG；不使用文字字元代替圖示 |
| review-toolbar、review-flow | visible「設計說明｜不納入產品」、data-design-only=true | exclude，含模擬失敗工具；正式程式不得包含 |
| 示意收件人、history、admins、入口名單、目錄 | data-demo-content=true；只有 aycs56 名稱是使用者指定保護身分，不含真實密碼 | replace，改用已驗證 API／目錄／session，所有網路操作禁用示意資料 |

附件界線為此版明列實作選擇：最多20項；裝備／寵物蛋各1–10件；其他堆疊附件各1–9,999。一般裝備為普通、未精煉；不新增自訂非法屬性。示意目錄僅供展示挑選，正式須用實際遊戲定義／容量規則，不能把「寶石示意 key」當成真實 ID。原信箱 attach 契約涵蓋 gear/cards/pets/jewels/ores，領取操作為 /api/op op=mail，ID 為數值；後端目前未實作。

文案已依 speak-human-tw 校對本版標題、欄位、提示、無結果、失敗及權限後果，未引入新品牌。Taste：初稿1候選；A/H/C 手機列表因操作在橫向捲動外改為欄名卡片，視覺修正1次（同位置跨角色共用，最多3）；其餘0。一次斷言因 hash 導航未完成而誤查歷史列，修正為等待管理頁可見，不當作產品缺陷。所有錯誤模擬只為設計；未宣稱 API 保護或寄送／領取已驗收。

完整來源與圖片 SHA256 登記於 artifacts.json 的 mail-admin-design-1。正式實作採同一版畫面與來源，幾何容差主要邊界±2 CSS px，字型 OS 抗鋸齒差異允許；未確認的新視覺範圍保持待辦，不改先前已確認 V1.2。

2026-12-02，設計 V1.2，對應 [需求 v6](request-prompt.md)。PM 覆蓋通過；使用者已確認預覽並指定「堯 の RO」，產品已依此實作。原 V1 留存 versions/v1；原生啟動說明同步。

## 開啟與範圍

- [互動 HTML](design/index.html)，或執行 [Preview-Access-Design.bat](design/Preview-Access-Design.bat)。驗收時使用 `http://127.0.0.1:8898/index.html#admin-login`；臨時伺服器已停止，之後可用預覽 bat 開啟本機 HTML。
- 預設顯示管理員登入；上方設計工具列可切換玩家登入及帳號管理。「操作流程與測試」提供流程圖、示意帳密與錯誤情境。
- 這個 bat **只開啟設計預覽**，不是正式 `Manage-Access.bat`。示意操作只改記憶體，重新載入會重設；不連資料庫、不啟動遊戲。不要在預覽輸入真實密碼。
- 最終玩家路徑：公開網址 → 玩家入口登入 → 既有遊戲。最終管理路徑：本機 bat → loopback 工具 → 管理員登入 → 帳號管理。最後的管理員登入要求取代之前的免登入要求。
- 初始管理員憑證已依會話授權，以 scrypt 雜湊保存於 Git 忽略的 `var/private/admin-auth.json`；已接上正式管理員驗證。文件、設計頁及示意名單不包含實際帳密。

## 視覺方向與來源

使用者已選定 **Glassmorphism**，精確參考 [UUPM SaaS Analytics Dashboard](https://uupm.cc/demo/saas-analytics-dashboard)。已以真實瀏覽器開啟並渲染：參考是淺色背景、白色半透明卡片、藍紫點綴。採用這個具體方向，不沿用先前口頭提出的深色配色。[參考頁截圖](design/evidence/reference-dashboard.png) 僅供比較，不納入產品資產。

已安裝風格來源為 `ui-ux-pro-max/data/styles.csv` 第 3 項及 `ui-ux-designer/references/frontend-style-contracts.json` 的 `pro-max-glassmorphism`。使用者指定的實際參考優先於通用風格樣本。沒有修改 Skill 或安裝第三方設計套件。

元件選擇已讀取 [Text Field](https://huangchiyu.com/Vibe-UI-Atlas/components/text-field/)、[Password Field](https://huangchiyu.com/Vibe-UI-Atlas/components/password-field/)、[Data Table](https://huangchiyu.com/Vibe-UI-Atlas/components/data-table/)、[Modal Dialog](https://huangchiyu.com/Vibe-UI-Atlas/components/modal-dialog/)、[Confirmation Dialog](https://huangchiyu.com/Vibe-UI-Atlas/components/confirmation-dialog/)、[Button](https://huangchiyu.com/Vibe-UI-Atlas/components/button/) 與 [Alert](https://huangchiyu.com/Vibe-UI-Atlas/components/alert/)。採其輸入、狀態、確認及回饋行為；沒有複製示例程式。共享庫對應 `labeled-input`、`search-filter-list`、`identity-status`、`multi-field-dialog`、`action-feedback`、`feedback-and-recovery`。

## 畫面、狀態與實作對照

| 畫面／需求 | HTML 錨點 | 內容與必要狀態 | 預定產品承接處 |
| --- | --- | --- | --- |
| A 玩家登入；R3、R13 | `#screen-player-login`、`#player-form` | 帳號、密碼、顯示／隱藏、送出中、錯誤、成功接遊戲；無管理入口 | `standalone.py` 的入口驗證及獨立登入資產；確切檔名在實作時登記 |
| B 管理員登入；R12、R13 | `#screen-admin-login`、`#admin-form` | 管理員帳密、顯示／隱藏、錯誤、逾時、工具關閉；成功到 C | 本機管理工具的 HTML 與驗證 API；不得放入公開 `client/` |
| C 帳號管理；R11、R12 | `#screen-admin`、`#account-rows`、`#list-state` | 名單、三種數量、搜尋、狀態篩選、啟用、重新整理、登出；空名單、零結果、斷線與重試 | 本機管理工具；讀取入口帳號，排除管理員設定 |
| D 新增帳號；R11 | `#create-dialog`、`#create-form` | 帳號、密碼、確認密碼；重複、格式、密碼不符、儲存失敗、重試、成功；取消返回 C | 本機管理 API 與資料庫 helper |
| E 停用／刪除；R11 | `#confirm-dialog`、`#confirm-action` | 顯示目標與後果；刪除需輸入帳號，取消優先；成功返回 C | 停用／刪除並撤銷入口 session；保留遊戲角色 |

新增玩家入口帳號規則為 3–32 個英文字母、數字、底線或連字號；帳號不分大小寫判重。新玩家密碼為 8–128 字元；不套用此新帳號規則去改寫使用者已指定的管理員密碼。這是實作選擇，不改遊戲原有帳號規則。

畫面中的狀態與結果是設計契約；後端仍須獨立處理登入節流、Host／Origin、啟動授權、CSRF、session 撤銷、HTTP／WS 保護及 noindex。預覽按鈕可切畫面不代表正式版可以跳過驗證。

## 版面、素材與互動基準

| 項目 | V1 基準 |
| --- | --- |
| 平台／單位 | HTML、CSS、原生 JavaScript；CSS px，截圖 deviceScaleFactor 1，瀏覽器縮放 100% |
| 字型 | Segoe UI、Microsoft JhengHei、sans-serif；不依賴外部字型下載 |
| 背景／文字 | 背景 `#f5f8fd`，淡藍 `#dcecff`、淡紫 `#e9e1fc`；文字 `#14213b`、次文字 `#52627a` |
| 玻璃／操作色 | 白色 alpha .78、blur 14px、白色細框與輕陰影；主要按鈕 `#195ed2` → `#6840c6` |
| 桌面版框架 | 內容 max-width 1280px、左右 padding 36px、頂欄至少 78px；登入區 max-width 1060px、兩欄 gap 80px |
| 字級／卡片 | 登入主標 52px，管理頁主標 34px，表單標題 26px；登入卡片 padding 36/34/30px、radius 23px |
| 輸入與焦點 | 邊框 `#7e8faa`、radius 10px；輸入／按鈕至少 44px；焦點 3px、offset 3px；密碼欄右 padding 58px，圖示不遮擋輸入或外框 |
| 對話框 | width min(460px, viewport − 32px)，max-height viewport − 36px；Tab／Shift+Tab 留在對話框，Escape／取消返回觸發按鈕 |
| 手機版 | 720px 以下登入單欄、左右 padding 16px；名單以帳號／狀態／操作優先，日期欄隱藏；已檢查 390px 與 360px |
| 素材 | 咖啡杯及操作圖示均為本次自行繪製的 inline SVG symbols `#i-*`，無裁切圖片或外部圖示依賴；產品沿用同一組 |
| 動態 | hover 約 150ms；預覽送出模擬 350ms，正式版依實際請求 pending；支援 reduced-motion，減少透明或不支援 blur 時用實色背景 |
| 保真檢查 | 以同 viewport／縮放配對截圖，檢查層級、字型、卡片、間距、欄位與圖示；預期幾何差異不超過約 2px，字型反鋸齒差異除外；不得另改風格 |

## 設計註記與示意資料移交

| 來源 | 處置 | 版本與原因 |
| --- | --- | --- |
| `#review-bar`、`#review-details`、`#review-status` | exclude | V1，均為設計說明或測試工具；不納入產品 |
| `#game-ready` | exclude | V1，成功後的示意占位；正式版接既有遊戲 |
| `data-demo-content` 名單／統計／日期 | replace | V1，以真實入口帳號及時間取代；不自動建立示意帳號 |
| `access.js` 的示意帳密、記憶體資料、模擬錯誤與切頁捷徑 | exclude／replace | V1，正式版使用伺服器 API／session，不把此檔直接作為驗證系統 |
| SVG、版面 CSS、標籤、欄位規則、狀態文案 | keep／adapt | V1，依核准畫面搬入產品；真實結果由伺服器決定 |

上方註記有可見「設計說明｜不納入產品」及 `data-design-only="true"`；示意資料有獨立替換標示。`?clean=1` 僅用於產出乾淨畫面證據。

## 實際渲染與 PM 覆蓋檢查

執行環境：Windows、已存在的 Playwright 1.62.1 npm cache、Chromium 151.0.7922.34；沒有安裝或更新套件。CUA 沒有可用瀏覽器，改以 headless Playwright 實際渲染；未聲稱已在使用者可見瀏覽器開啟。`.bat` 目標的 file URL 已確認可用，但沒有直接執行 bat。

| 檢查／需求 | 結果與證據 | 限制 |
| --- | --- | --- |
| R3 玩家帳密流程 | 設計通過；[桌面](design/evidence/player-login-desktop.png)、[手機](design/evidence/player-login-mobile.png) | 遊戲成功畫面為占位，非遊戲驗收 |
| R12 本機管理員登入 | 設計通過；[登入畫面](design/evidence/admin-login-desktop.png) | 正式 bat、loopback 身分與管理 session 待實作 |
| R11 名單與 CRUD | 設計通過；[桌面名單](design/evidence/admin-desktop.png)、[手機名單](design/evidence/admin-mobile.png)、[新增](design/evidence/create-desktop.png)、[手機新增](design/evidence/create-mobile.png) | 記憶體資料，不等於 DB CRUD、撤銷或角色保留實測 |
| R11 確認與恢復 | 設計通過；[刪除](design/evidence/delete-desktop.png)、[停用](design/evidence/disable-desktop.png)、[斷線](design/evidence/offline-state.png) | 最後一次調整僅加深次文字及輸入框，舊狀態截圖保留行為證據；最終色彩以更新的登入／名單／新增截圖為準 |
| R13 指定風格 | 設計通過；與已渲染參考的淺色玻璃材質一致 | 使用者已確認；品牌由使用者指定為堯 の RO |
| 流程／覆蓋 | [註記與流程圖](design/evidence/review-flow.png)；A→遊戲，B→C→D/E→C，錯誤／取消／重試均具下一步 | R1、R2、R4–R10 的部署與安全要求須工程驗收，不能以 UI 代替 |
| 互動檢查 | 22 組斷言完成、最後一輪 JS runtime errors 0；詳見 [qa-results.json](design/evidence/qa-results.json) | 只驗設計，不是正式登入安全測試 |
| 尺寸與鍵盤 | 1440×1000、390×844、360×800 × 3 主畫面，共 9 組無水平溢位；對話框循環焦點與 Escape 完成 | 未實測所有瀏覽器及輔助科技 |
| 對比／文案 | 次文字對淡藍背景 5.16:1，欄位框對輸入背景 3.23:1；繁中標籤、錯誤、後果已校對並查看排版 | 指定色票計算與目視，不宣稱完整 WCAG 認證 |

PM 結論：v4 的新增可見 UI 與主要結果均有設計；本機管理員登入修正已同步 HTML、流程、錨點及截圖，無未處理的可見需求差異。使用者已確認，產品對照及真實流程驗收見下方 V1.1 紀錄。

## 修正紀錄、版本與待驗證

功能檢查曾發現只變 hash 不切畫面、確認圖示誤用 ID 查詢、原生 dialog 的 Tab 可離開文件三項問題；修正後重跑受影響流程與完整設計檢查。這些是功能修正，不計作視覺風格重選。Taste 對同一位置的視覺調整計數：次文字／欄位框 **1 次**，加深顏色改善對比；沒有第二候選或擅自重選風格。

同一設計 V1.1；V1 原始來源保留 versions/v1，沒有重選風格。保留 canonical HTML/CSS/JS、必要截圖與 QA JSON；不清理既有教學或產品素材。V1.1 歷史來源 SHA-256（目前 V1.2 見文末紀錄）：

```text
index.html  10baaa8efa168db00209e3880f5cdc046dae659130e42266b5a614cd68d66354
access.css  2350035ce53a53c8c5ea46238fd093238af20f01c4fb00d5821455e96bec4f40
access.js   cfa1f75db6f3e1cbf2ec44c46cb25fff03a9fcdac6da1672b08128f78fed8757
```

V1.1 最終證據：[v1.1-results.json](design/evidence/v1.1-results.json)，9 組尺寸無水平溢位；產品桌面／手機截圖在 design/evidence/product。設計與兩個產品 CSS SHA256 完全相同，SVG／表單結構沿用，示意說明與密碼未進入產品。已目視檢查玩家手機登入與後台手機名單的字色、欄位框、焦點、按鈕和表格卡片；功能覆蓋包含實際登入、CRUD、搜尋、撤銷及遊戲讀檔。UI/UX 回看無待修項目。未驗所有瀏覽器／輔助科技；整機重開機仍待實測。

## V1.2：R17 記住帳號密碼（已確認／已實作）

PM／UI/UX於2026-12-02在同會話完成局部審查，需求v6，canonical HTML SHA256 c33b15067fc4b66bfb72cec36f5ceeb63222a42587cf91050c07ce110774f698。原已確認V1.1來源保留versions/v1.1。玩家／管理員各在密碼下方新增remember checkbox與瀏覽器密碼管理員說明；預設未勾選、可滑鼠及Space切換。1440×1000、390×844實際Chromium渲染，手機無水平溢位；圖片為evidence/remember-{player,admin}-{desktop,mobile}-v1.2.png。標籤依使用者原文，焦點、對比及鄰近欄位已查看。此為設計互動，未儲存真實憑證。

| 需求 | 預期結果／錨點 | PM結果 |
| --- | --- | --- |
| R17 玩家入口 | player-remember，記住帳號密碼，提示瀏覽器控制儲存 | passed |
| R17 管理員登入 | admin-remember，保持現有管理員驗證 | passed |
| 鍵盤與窄螢幕 | label可點、Space可切換、欄位與按鈕不遮擋 | passed |

使用者明確回覆「確認，繼續實作」，已依此接入正式功能；對照圖片在evidence/product/remember-*-v1.2.png。UI/UX回看勾選框、提示、焦點及手機排列無待修項；CSS三份SHA256相同。最新來源雜湊／測試範圍見evidence/v1.2-results.json；舊V1.1雜湊保留為歷史。

R18局部規則更新：使用者直接指定8–128，canonical新增帳號對話框與產品同步為minlength=8及8–128提示；沿用V1.2版面。實際新增流程及上限／下限已通過，最新來源雜湊以evidence/password-length-results.json為準；歷史V1／V1.1來源及舊驗收證據保留原規則。

## V1.3 正式交付與可讀性修正（2026-12-03）
原確認HTML SHA256 cb78cbffc6f528df4952f8ac72bae0b3957504c16595ef7ef5780915f3b7e7cd 保留於[歷史 V1.3 HTML](https://github.com/aycs56/rosurviors/blob/cc60241d9771638017083b7cd8ebf70ab4d7db97/docs/ai-team/design/versions/mail-v1.3/mail-admin.html)。產品移除設計工具列／示意資料，使用相同HTML布局、CSS、SVG及遊戲原圖。資料標籤以真實帳號與1204項目錄替代示意；寵物依唯一解鎖規則每種1份。必要disabled/hover文字對比修正同步canonical與產品，6.05:1；原風格／流程與使用者授權不變。比較與修正紀錄見 [mail-ui-review.md](mail-ui-review.md)，實圖見 evidence/mail-admin/contrast*.png。R32以使用者截圖為明確刪減指示，隱藏兩個登入社群按鈕，無新增介面。

## V1.4：機率設置及郵件屬性（待確認）

需求 v12／R34–R40；本次仍用 Glassmorphism。canonical 為 `design/mail-admin.html`，新增 `mail-rates.css`、`mail-rates.js`，使用 `Preview-Rates-Mail.bat` 開啟。V1.3 初版及實際交付版分別保留 [V1.3 初版](https://github.com/aycs56/rosurviors/tree/cc60241d9771638017083b7cd8ebf70ab4d7db97/docs/ai-team/design/versions/mail-v1.3)、`versions/mail-v1.3-delivered`，連同 V1.4 共三個設計來源版本。原始遊戲資料與技術界線見 [來源紀錄](probability-mail-v12.md)。

### 新元件決策

2026-12-03 已讀 canonical Atlas 的 [Number Input](https://huangchiyu.com/Vibe-UI-Atlas/components/number-input/)、[Select](https://huangchiyu.com/Vibe-UI-Atlas/components/select/)、[Tabs](https://huangchiyu.com/Vibe-UI-Atlas/components/tabs/)，並開啟本機共享 `component-pattern-library.html#picker-range`；沿用既有 Button／Alert／Confirmation Dialog 決策。

- 精確機率採 Number Input（0–100、最多三位小數），單位始終顯示、可輸入 0。不用僅有 Slider 的模糊值；無效數值保留、標示 aria-invalid 與修正提示。共用 `picker-range`。
- 品質採六選項 Select，精煉採 +0～+10 Select；不能精煉的裝備固定 +0，旁附原因。非裝備沒有品質／精煉欄位，防止誤認為適用。共用 `picker-range`，數量沿用原整數欄。
- 機率使用三個平行 Tabs，箭頭、Home／End 切換、aria-selected／tabpanel 同步；每個設定單項還原但整份確認儲存。獎池明細用原生 details，主要卡片與外觀機率不隱藏於明細內。共用 `navigation-disclosure`。
- 保留既有確認對話框，列修改前後值；失敗保留草稿與重試，版本衝突返回頁面並引導重新載入。捨棄／重新載入有未保存草稿時先確認。後端 audit 是 R39 的持久驗收項目，本版沒有新增查閱紀錄頁；「最近修改」不當作完整紀錄。

### 畫面與驗收對照

| 需求 | 預期結果／HTML 錨點 | 實際證據與 PM 覆蓋 |
| --- | --- | --- |
| R34 | history/admins filters 桌面上 padding24、手機18 | `spacing-{product,admin-product}-{desktop,mobile}.png`；兩頁正式 HTML/CSS 配示意資料，沒有登入或 DB 操作 |
| R35 | `#rate-drop` 四項、`#rate-refine` 十項，預設值與生效說明 | `rates-drop-desktop.png`、`rates-refine-desktop.png`；十級與全17項還原實際操作 |
| R36 | `#picked-summary` 數量、六品質、+0～+10；確認與詳情保留 | `mail-quality-{desktop,mobile}.png`、`mail-detail-desktop.png`；不可精煉固定0、屬性保留通過 |
| R37 | `#catalog` 含49外觀、三種魔珠／碎片、六扭蛋卡，外觀解鎖說明 | 目錄依目前 native engine 讀取值，圖示全存在；搜尋與選取檢查見 checks.json |
| R38 | `#rate-gacha` 三池獨立卡片率，外觀補100%，展示單件均勻機率 | `rates-gacha-{desktop,mobile}.png`、`gacha-pool-desktop.png`；0/100與池規則通過 |
| R39 | `#rates-confirm`、`#rates-notice`、`[data-rate-reset]` 還原／差異確認／錯誤／衝突恢復 | `rates-confirm-desktop.png`、`rates-error-desktop.png`、checks.json；持久audit待後端 |
| R40 | 生效時機說明與 `#review-flow`；正式保存、權限及交易驗收另列 | `review-flow.png`；不把記憶體成功視為正式服務成功 |

上述圖片皆在 `design/evidence/mail-v1.4/`。Chromium 151.0.7922.34、scale1、1440×1000／390×844／360×800；51 項設計／排版斷言通過，pageerror0。一次即時讀取 hashchange 之前造成測試時序失敗，待 locator 可見後重新檢查通過，紀錄保留；不是被略過的產品錯誤。正式後台8790當時未啟動，因此 R34 採正式檔案與停止 script 的靜態 fixture 渲染，未宣稱真實帳號資料驗收。

### 移交與設計複查

UI/UX：既有字型／色票／圓角沿用；新頁內距26px、手機18px，機率欄至少44px高，欄位框與焦點無裁切。次文字 `#52627a` 對淡底保持既有對比，disabled `#405879`／`#e3ebf7` 沿用已驗證6.05:1；實際桌面／手機圖已目視。speak-human-tw 核對本次標題、控制、範圍、還原／儲存／衝突／失敗文字，單位、0%界線、遊戲名詞未改意義。Taste 此次新頁為初次產出0修訂；列表頂距為使用者明確指定的缺陷修復1次，未另改風格。

PM 由主會話對照 v12 完整需求與上述實際互動證據，設計覆蓋通過；獨立唯讀 reviewer 發現目錄未提供魔珠／碎片示例，已補實際資料並操作選取。後端 audit 與真實遊戲效果列為相依實作後驗收，未以預覽通過。最終獨立複查結果及來源雜湊登記於 `mail-v1.4-review.md`。

`#review-toolbar/#review-flow`、故障／衝突／逾時模擬與示意帳號都為 design-only，正式版排除；圖示／文字／欄位與版面承接，目錄由伺服器資料取代。HTML 仍 noindex/nofollow，不引入外部資源。**V1.4 尚未取得使用者視覺確認；正式新增 API／機率／獎勵尚未實作。**
## V1.4.1 最新修訂：實際百分比與外觀權重（待確認）

2026-12-03，需求 v12.1。使用者選擇掉寶直接填百分比，並明確追加每件外觀權重；取代前述歷史 V1.4 的倍率／外觀均勻方案。沿用已選 Glassmorphism，未重選風格；canonical仍為 `design/mail-admin.html`，同一 `Preview-Rates-Mail.bat` 可開啟。

- R35／R1：七個百分比欄位，分一般怪裝備上下界0.015%／0.03%、首領攻擊型5%、其他首領上下界10%／15%，及卡片0.01%／0.1%。0–100%、最多3位小數，每組min≤max。分組說明適用範圍，永久顯示單位／原始預設與區間摘要，強調每項候選裝備的機率不是擊殺總掉寶率。
- R38／R3：保留三池卡片／外觀比例；49件外觀使用獨立Number Input，0–10,000整數、預設1、0停抽，總權重須正數。每列顯示實際遊戲圖示、名稱、ID、權重、包含外觀類別比例的每抽機率、還原按鈕。搜尋只切顯示，不改權重；摘要顯示整池總權重及可抽件數。卡片池仍均勻，原重複碎片規則保留。
- R39／R4：儲存差異以完整類別／外觀名稱顯示。跨欄位／全零錯誤有可見提示；儲存時揭露含錯誤的獎池、清除遮住錯誤的搜尋並聚焦欄位。失敗保留草稿、版本衝突不覆寫，還原先改草稿再確認儲存。

沿用已核對 Atlas Number Input／Search Field／Disclosure／Data Table 的責任及共享 `picker-range`、`search-filter-list`、`navigation-disclosure`。表格為平行項目編輯，桌面四欄、700px以下每物品一塊；沒有採用下拉選單藏主要操作。列表最高490px、手機580px，可滾動至所有外觀；焦點外框留有4px內距。原生input／details支援鍵盤，0停抽用數字與機率呈現。

實際Chromium151、scale1、1440×1000／390×844／360×800，32項新設計／相鄰功能檢查通過、pageerror0。含min=max、min>max、0/100、還原衝突、49權重、非整數／超界、全零、單件獨占外觀池、搜尋零結果、跨池隔離、儲存重試／版本衝突、隱藏錯誤定位及手機無橫向溢出；精煉十級與郵件品質精煉回歸。圖片和checks在 `design/evidence/mail-v1.4.1/`。主會話PM覆蓋及review_private_access獨立數學／DOM／實圖複查通過；此為設計，沒有正式API或領取驗收。

speak-human-tw已核對單位、標籤、權重公式及錯誤文字，不把百分比誤寫成倍率，不把權重3寫成3%或保證必得。新數值組合為使用者要求的功能修訂；無額外美術風格修訂。可視設計待用戶確認，R37等未改鄰近範圍保留；R36另依本節下列最新要求調整。

V1.4前版來源與被取代的機率截圖可從本機Git提交 `4f0382d` 精確還原。其未改動的郵件／列表證據保留作本版鄰近功能基線，不將前版51項宣稱為本次新規則驗收。現役設計來源維持V1.3原稿、V1.3交付版、V1.4.1三版；新雜湊與審查狀態見 `mail-v1.4-review.md`（持續維護的審查檔名）。


### V1.4.1 W2附件同列補充（2026-12-03，使用者截圖指示）

- R36／W2：每件物品一列，依序物品、數量、品質、精煉、移除。單一共用thead，數量／品質／精煉不再逐列顯示標籤；表頭在附件清單內sticky。非裝備顯示「—」，不能精煉的裝備固定+0並標註原因。
- HTML語義table／scope=col、每個控制有物品專屬aria-label；桌面欄位同列，手機在附件區局部橫捲，保留可見提示與可鍵盤聚焦的區域。無整頁橫向溢出。沿既有字型與色彩；這是使用者指定排版修訂，非另開風格候選。
- 16項互動／幾何檢查通過：同列、共用表頭、固定表頭、不可精煉、數量錯誤、前後步值保存、移除／清空、外觀、390／360px與0 pageerror。證據：design/evidence/mail-v1.4.1/attachment-checks.json；attachments-row-desktop.png、attachments-header-scroll.png、attachments-row-mobile{,-left}.png。
- 首次手機驗證逾時，讀取computed style查明是access.css既有全域thead隱藏、td第3/4欄隱藏。PM保留同列要求、採本表格scoped display覆寫，不改其他表格；修正後重跑桌面及手機並通過。沒有繞過可見性或使用force操作。
- 詞條問答依reference/shared.js的Zb/BJ與scripts/mail-rules.js核對：普通0、優良1、稀有2、史詩4、傳說／聖物4加1項技能或普攻詞條。現行郵件affixes=[]；新版依品質合法自動生成與固定快照。使用者尚未要求手動選擇詞條，此次不擴增詞條編輯器。
- PM覆蓋：使用者要求的同列與固定第一列表頭、原R36品質／精煉及R37外觀流程均通過本次設計檢查。仍待整合V1.4.1視覺確認後接正式產品。

W2-border補正：使用者指出表頭左右白帶。picked-table-scroll padding改0、scrollbar-gutter改auto；文字／控制仍使用td/th內距。1440px無溢出時表頭左右距內框均0px（原4／19px），6項邊框／sticky／手機檢查通過。共享W2/picked-summary視覺調整2／3，保留同列改版為前次1；本次停止於符合要求，原V1.4.1確認仍待使用者。最新附件截圖已同路徑更新，前次可由3176af0還原。

## V1.5 / E、E1：基礎經驗值
沿用使用者已核准Glassmorphism與直接採用設計的授權；E新增於既有功能選單，列／倍率欄／還原／footer及E1差異確認皆復用R系列的元件責任與狀態，不新增風格選擇。canonical mail-admin.html與正式index.html使用相同E/E1片段，並共用正式experience.js（canonical僅memory api樣本）。已逐句檢查繁中說明、0倍語意、當局快照與塔不適用範圍；未把設計工具列搬入產品。PM覆蓋R43：讀取／載入失敗→編輯／錯誤→確認→保存／409保留→單項還原／捨棄→登出清草稿。設計與產品1440×1000、390×844實圖比對，同列欄位及手機堆疊清楚，無水平溢出。來源見evidence/progression/design-desktop.png、admin-desktop.png、admin-mobile.png；不需美術素材。

## R45 W2 圖片提示（沿用現有 Glassmorphism／直接實作授權）
設計錨點：mail-admin.html W2；圖片44×44保留，作為可聚焦按鈕；提示卡寬340px、螢幕內距12px、最大高min(480px,viewport-24px)，使用既有文字／邊框／淡藍底tokens。內容順序為名稱→類別／品質／精煉→用途→數值→未定事項。使用popover頂層避免被清單／modal裁切。Hover延遲180ms、移出可移入提示卡閱讀；Esc優先關提示，不關撰信。手機點圖顯示，再點圖／外部關閉，不誤勾附件。載入／失敗／無戰鬥數值皆有清楚文字。canonical與產品共用tooltip資源，預覽僅示意資料。PM檢查：W2候選、已選與品質/精煉/詞條更新、錯誤/越界/鍵盤/觸控均有對應；沒有更換風格，沿既有使用者直接製作授權。

R45 W2T修訂1（手機定位）：左右空間不足時改用圖片上／下方，選較充足空間並限制可捲動高度；提示不得蓋住觸發圖片。QA須實際第二次點圖關閉，不使用force點擊。保留桌面樣式，Taste同一位置第1次修整。

R45設計／產品驗收：21項真browser通過，桌面卡片與已選裝備、手機及canonical均已看圖核對；tooltip同一份JS/CSS。正式卡片使用遊戲現有卡片icon，canonical已對齊。詞條範例使用native查詢建立effects表，支援選定品質／精煉／詞條；文字已依speak-human-tw校對。沒有新視覺方向或再次風格選單。

## V1.6.1／R60：信件副本與詞條搜尋

使用者直接指定的列表配色修訂：H／入口／管理員列一般操作藍底白字，H 建立副本綠底白字，刪除紅底白字。hover／active 加深同色，disabled 實心灰底；尺寸與焦點框沿原設定。canonical `mail-admin.css` 與產品 `mail.css` 同步；`solid-actions-{desktop,mobile}.png` 在原設計及產品證據目錄各保存一組。主會話 PM／UI 已實際核對，20項渲染檢查通過。這兩次配色指定屬同位置修訂1／2，不改字句、流程或按鈕位置。

使用者分別核准 V1.6 副本及 V1.6.1 搜尋；PM 需求覆蓋已通過。H 操作列沿用現有 quiet 按鈕與 row-actions；W1–W4 增加既有 alert 提示，保留四步驟和發送確認。W2 搜尋依 [Atlas Combobox](https://huangchiyu.com/Vibe-UI-Atlas/components/combobox/) 的輸入／選項責任及共享 picker-range、search-filter-list 模式，以原生 DOM 實作，沒有導入套件或複製來源碼。

欄位使用有標籤的 combobox 與內嵌 listbox，清單高上限 176px；焦點和選中態可見，查無結果有文字提示。滑鼠、↑／↓、Enter 選取；Esc 只關清單不關信件，失焦恢復已選名稱。手機 700px 以下詞條單欄，390px 實圖中的輸入與結果完整可見；原附件表其他欄仍維持既有區內橫捲。沒有新增動畫、圖示或風格方向。

canonical：`design/mail-admin.html`、`mail-admin.js`、`mail-admin.css`；產品：`tools/access-admin/index.html`、`mail.js`、`mail.css`。同一組詞條元件行為及樣式已同步。設計圖 `design/evidence/mail-v1.6/affix-search-{desktop,mobile}.png` 與實際產品 `evidence/mail-copy/search-{desktop,mobile}.png`、`copy-preview.png`、`history-mobile.png` 已逐一看圖核對。提示文字依 speak-human-tw 校對；新副本與來源快照、載入／失敗／重新登入及取消均由29項實際操作證據覆蓋，未將設計示意當成真實發送。首次鍵盤 ↑ 與登入載入修正為必要行為修復，不增加美術修訂次數；本輪無額外美術修訂。
