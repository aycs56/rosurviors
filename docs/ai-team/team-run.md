# Discover 探索與驗證紀錄

日期：2026-12-02（Asia/Taipei）。專案：`D:\coffee-surviors`。來源：`https://github.com/hauserJr/coffee-surviors.git`。產品基準：`d5f62828e0ecf0994a880bba2ffe0443002394e6`。

## 範圍與角色決策

使用者明確要求：以 `ai-dev-team-orchestrator` 的 discover 模式讀懂 coffee-surviors，建立專案地圖與程式碼閱讀指南，以實際程式碼為依據，標註來源路徑與未驗證事項，只新增說明文件，不修改產品程式碼。

- 分類：產品 `game`，本次交付 `docs`；變更風險 low，深度 standard；探索涵蓋資料／身分驗證程式，但沒有這些行為的修改或執行。
- 沿用使用者已明確指定的兩份文件目標；無待決架構／業務範圍，不額外要求重複需求確認。
- PM 定義範圍與證據；技術負責人追蹤程式；Technical Writer 編排導讀；QA 核對來源與 Git 變更。角色在目前會話依序執行，沒有啟動子代理、跨廠商 runner 或額外模型呼叫。
- 實際套用：`ai-dev-team-orchestrator`、`project-work-governance`、`gamedev-router`（識別保存的自訂 JS 遊戲及輔助匯出工具）、`speak-human-tw`（保留來源、限制與技術名稱）、`verification-before-completion`（交付前證據）。各角色所需候選不超過五項，不擴張 Skill 清單。
- 未套用 `game-docs`：交付是架構／程式導讀，沒有要求新 GDD。未套用 UI 設計、引擎實作、auto-doc CLI、資安稽核或外部研究流程。
- CEO／UIUX／Release 不另產出文件：沒有商業決策、產品規劃、視覺更動或發布。既有 `DEVELOPMENT.md` 是歷史來源，不改寫。

## 需求覆蓋與完成條件

| ID | 要求 | 對應交付 | 完成條件 |
| --- | --- | --- | --- |
| R1 | 建立專案地圖 | [project-map.md](project-map.md) | 能找到目前入口、另一套路徑、目錄責任、產生鏈、資料／API 與工具界線 |
| R2 | 建立程式閱讀指南 | [code-reading-guide.md](code-reading-guide.md) | 有閱讀順序、符號錨點、實際呼叫鏈、測試與啟動前置條件 |
| R3 | 以程式為據，標註來源及未驗證 | 兩份文件、[功能主檔](../../專案功能主檔.md) | 本地連結與行號有效；程式觀察、歷史聲明與未實跑事項分開 |
| R4 | 只新增說明文件 | 本紀錄列出的五份 Markdown | 原追蹤檔內容不變，沒有 runtime 產生物、玩家資料或設定改動 |

| 工作 | 負責角色 | 依賴 | 驗證 |
| --- | --- | --- | --- |
| 讀取基線與工作流程、建立必要工作規範 | PM | 使用者範圍、Git／啟動檔 | 基準與寫入邊界清楚 |
| 追蹤主線、另一條主線、資料與腳本 | 技術負責人 | 專案前置檢查 | 每項關係回到定義／呼叫處 |
| 撰寫地圖、指南與現況索引 | Technical Writer | 程式探索證據 | 中文校對保留數字、來源與不確定性 |
| 核對文件／來源、精準本地提交 | QA／PM | 五份文件 | 文件驗證、差異檢查、本地 commit |

這是一個文件交付階段；使用者讀者任務為「從地圖辨識主入口 → 依指南追一條功能鏈 → 找到資料與測試 → 看清未驗證範圍」。不以文件驗收宣稱遊戲已驗收。

## 主機與能力證據

| 項目 | 本次證據／層級 |
| --- | --- |
| 主工具與執行 | Codex 主會話的 exec_command／apply_patch；PowerShell 5.1.26100.10068、Git 2.54.0.windows.1 實際版本輸出 |
| 目錄／分支 | `D:\coffee-surviors`、`master`；開始時索引與工作樹乾淨，與 origin/master 同步 |
| 權限 | 主機宣告 danger-full-access、approval never、網路啟用；實際讀取與必要文件寫入成功。未以此推定第三方／DB／子 CLI 可用 |
| 模型 | Codex 設定檔為 `gpt-6-astra`、effort `xhigh`；目前會話精確模型型號沒有可核實的 runtime metadata，未聲稱已切換或改設定 |
| Python／Node | `py -3 --version`：3.12.7；`node --version`：v24.19.0。容器來源要求 Python 3.12、Node 22，未執行容器確認 |
| Docker | `Get-Command docker` 未找到；未查 daemon、容器或外部主機。不等於斷言整台機器未安裝 |
| 私人／產生檔 | `.env`、`var/`、`native-engine.mjs` 開始時不存在；不生成、不探查玩家資料 |
| 網路／外部系統 | 本次探索只讀本地 checkout；沒有連官網、外部模型、帳號或資料庫 |

沒有新增／更新 Skill；因此不進行 Codex／Claude Code／Antigravity Skill 轉換或相容性宣稱。已安裝 Skill 的「發現／閱讀／實際套用」與產品 runtime 可用性分開記錄。

## 已取得的靜態證據

- `git ls-files`：基準 9,674 個追蹤檔，`client/` 9,388、`reference/` 6、`public/` 221、`scripts/` 31、`tools/` 4、`docs/` 1。
- 啟動鏈：Start-Coffee → prepare-client → Compose → Dockerfile CMD `standalone.py`；另一套 server/public 路徑不在該 COPY／CMD。
- JSON 讀取：rules 有 306 個 items、147 個 monsters、13 個 stages；assets-lock 的 build 為 `9742f92f6`，檔案 9,385 筆、failed 0。這不是逐檔下載／hash 驗收。
- SHA-256：`reference/shared.js` 與 `client/build/soul_linker-B1Cg7XXW.js` 均為 `83087b4ecd2c472c9e02047932cc336ea26aea770d78f9e86ef6396091a561ee`。
- SHA-256：`reference/main.js` 為 `fc528e6c489a6bf0251a2498f76ca8a957c4215d550c6559f4b9c94fed23039d`；目前 `client/build/main-BhDiOjbR.js` 為 `4545dc8231672b7747ae8f428619211779039bbe942cf412b08fe30bd63038a6`。本次沒有重生 bundle，不宣稱已驗證產生結果完全相符。
- 程式閱讀涵蓋 Python 主入口、SQL、補丁與 Node 橋接、搬家／恢復、測試前置條件，以及 bundle 的指定符號。未逐行稽核所有壓縮程式／vendor 或逐張檢查素材。
- 原始碼搜尋首次使用 `scripts/test-*.py` 遭 Windows 路徑萬用字元錯誤；改用 `rg --glob` 成功取得測試索引。這是唯讀搜尋語法問題，不是產品測試失敗。

## 文件驗證

| 檢查 | 實際結果 | 範圍與限制 |
| --- | --- | --- |
| Python 內嵌唯讀驗證：逐一解析本次 Markdown 相對連結與 `#L`／章節錨點 | PASS：237 個相對連結、113 個來源行號，缺失 0 | 檔案／目錄存在、行號未越界、文件章節匹配；來源內容另經人工交叉閱讀 |
| UTF-8、程式碼區塊 | PASS：五份文件可讀，無替代字元、fence 成對 | 靜態 Markdown 檢查；Mermaid 以文字核對節點與來源，未做圖形渲染驗收 |
| 原始碼導覽的 AST 解析 | PASS：25 份追蹤 Python 原始檔均可解析 | 只用 `ast.parse`，沒有 import／執行產品；不代表單元／整合測試通過 |
| `git diff --exit-code HEAD --`（暫存前） | PASS：原追蹤檔無差異 | 與五份未追蹤新文件清單合看，確認只新增說明文件 |
| 暫存差異與最終範圍檢查 | PASS：`git diff --cached --check` 無錯誤，五個路徑全為新增 Markdown；無未暫存修改 | 再驗 237 個連結／113 個行號通過；`.env`、`var/`、`native-engine.mjs` 仍不存在 |
| 讀者任務與文字校對 | PASS：由主入口一路追到保存／原生操作／二轉／搬家來源及對應測試 | QA 依 R1–R4 回讀，保留歷史證據與 U1–U8；沒有替遊戲作功能驗收 |
| 遊戲測試、瀏覽器、DB、建置、部署 | SKIPPED | 本次限新增文件；Docker 指令未解析到、native engine／私人 fixture 缺少；採來源與依賴盤點 |

內嵌驗證工具的前兩次執行未通過：先因 PowerShell 5 管線編碼使程式中的中文字面路徑變成問號，再因 Python encoding 名稱誤用 `utf8-sig`。改為從 Git UTF-8 清單取得路徑並使用 `utf-8-sig` 後，完整檢查才通過；前兩次不計 PASS，未改任何產品檔案。

## 產物清單與保留

| 文件 | 用途／維護方式 |
| --- | --- |
| [工作規範.md](../../工作規範.md) | 專案流程與本次邊界；根目錄固定檔 |
| [專案功能主檔.md](../../專案功能主檔.md) | 唯一功能現況索引；分列來源、實作與驗證 |
| [project-map.md](project-map.md) | 專案結構／資料流的固定文件 |
| [code-reading-guide.md](code-reading-guide.md) | 開發者閱讀順序與測試索引 |
| [team-run.md](team-run.md) | 本次需求覆蓋、證據與產物清單 |

以上全為持續維護的 Markdown 說明來源；沒有生成安裝包、測試日誌批次或設計版次。為遵守「只新增說明文件」，清單留在本紀錄，沒有另建 JSON 管理檔／驗證腳本。既有離線教學、截圖、素材與開發手冊保留原樣，未將其擅自歸類為可刪除快照。沒有本次產物超過三版的情況，也沒有進行清理。

## 本地提交與限制

整合目標是現有 `master`。五份新增文件已驗證並精準暫存；執行 `git commit -m "docs: map project architecture and code reading paths"` 時，Git 回覆 `Author identity unknown`／`unable to auto-detect email address`。查詢 `user.name`／`user.email` 無設定，HEAD 仍為產品基準，沒有建立 commit。

目前狀態為「文件交付已驗證；本地提交待作者資訊」。已向使用者請求姓名與 email，預計只設定此儲存庫；不編造身分、不沿用歷史作者冒名、不改全域設定，未在原因解除前重試。作者資訊到位後再完成本地提交。沒有 worktree、臨時分支或預覽程序需要清理，不 push／不建立 PR。

完整 runtime 未驗證清單見 [專案地圖 U1–U8](project-map.md#7-未驗證與接手時的缺口)。Docker、私人 QA fixture、Node 版本與 Mac 實機等限制不妨礙完成這次來源導讀，但不能據此宣稱新電腦已能遊玩或所有產品測試通過。

## 目前檢查點：私人服務與管理後台

需求已更新 v5、設計 V1.1 已確認，原生服務與私人HTTPS已部署。上方 discover 紀錄保留為歷史，不代表目前只有文件變更。

當前輸出及證據以 [implementation-evidence.md](implementation-evidence.md)、[service-enablement.md](service-enablement.md)、[功能主檔](../../專案功能主檔.md) 為準。34項自動化測試、真實遊戲／保存、正式HTTPS/WSS、使用者手機外網確認、系統服務正常停啟均已通過。Windows Service Auto/LocalService、Caddy既有SYSTEM BootTrigger；整機重開機尚未實測。

審查依 requesting-code-review Skill 明確要求，由 review_private_access 唯讀代理完成；沒有跨廠商調度。審查發現已修正並重審通過；第一次管理員安裝ACL失敗修正後，使用者第二次exit0，核對實際狀態成功。沒有繞過OS權限。

Git作者仍缺失，未提交／推送。QA／預覽只停止本任務擁有的程序；正式服務保留。預覽來源、V1原版、V1.1證據及產品截圖均保留，未超過三版；沒有清理不明素材。
# MAIL01 2026-12-03

Profile game／web-admin，risk high，depth deep；變更 UI、API、持久資料、管理身分與必要部署。PM、CEO、設計、工程、QA、安全、文件在同會話執行，無新子代理或外部模型。已確認需求 v11；新可視版本待確認。實際主機為 PowerShell 5.1、workspace D:\coffee-surviors、danger-full-access／approval never，工具讀寫已可用，Windows 非管理員的既有界線保留。

本階段 Top 5／選用：PM 為 governance、brainstorming、pm-expert、requirements-format、speak-human-tw，分別處理專案前置／範圍／故事／格式／文案；設計為 html-mockup-sketcher、speak-human-tw、taste-skill、ui-component-demo、ui-ux-designer，前三套用，後兩沿用既有風格與閱讀必要元件參考，不重選樣式。QA 為 playwright-interactive、verification-before-completion、requesting-code-review、security-best-practices、systematic-debugging，本階段僅用瀏覽器設計驗證，後續按實作證據選最小集合。未進行技能修改、套件安裝或遠端推送；Git 作者缺失仍為先前已知提交阻擋。

## MAIL01 正式實作與複查（2026-12-03）
主代理依已讀 orchestrator／executing-plans inline完成；既有review_private_access以requesting-code-review指派唯讀安全與UI/UX審查，沒有額外模型或外部runtime。發現管理員驗證競態、寄信鎖順序、UI不確定狀態409、disabled對比等，均保留原因及測試；impeccable檢視核准與產品實圖，必要hover修正有PM有限重規劃。QA原生22項檢查與實際旅程完成；正式先備份再重啟，其他網站/Caddy未動。Scope與限制見mail-admin-guide.md。Git作者缺失仍未commit，不假稱已提交。

## GitHub交付（2026-12-03）
使用者明示目標aycs56/rosurviors，主代理依finishing-a-development-branch與project-work-governance完成來源、身分、remote、敏感樣式與大小檢查。目標為空公開倉庫，已驗證aycs56有push權限；本地程式提交`9b8207ceae4c40953554780ee6494b998dba35a8`，原origin保留為upstream。發布文件同步提交後僅推送master:main，不force；完成時比對遠端SHA與HEAD。原正式服務不需重啟，Skill未修改、沒有新增代理或額外模型呼叫。
# v12／V1.4 設計檢查點（2026-12-03）

承接R34–R40，game／web-admin、risk high（設定與獎勵持久化）、範圍UI／API／原生規則／資料。已讀功能主檔、工作規範、既有CEO報告與正式來源；沿用模型／框架／風格，不改Skill或跨廠商調度。主會話依ai-dev-team-orchestrator、brainstorming、html-mockup-sketcher、ui-component-demo參考、speak-human-tw、Taste／既有impeccable檢查進行來源探索與設計。既有review_private_access執行Skill要求的唯讀獨立設計／覆蓋審查，沒有外部CLI或新增模型設定。

扭蛋粒度已取得使用者回覆：三池各自卡片／外觀比例、池內等機率。R34明確缺陷已修正CSS；新增17項設定、附件品質／精煉及49外觀完成記憶體預覽及51項瀏覽器／版面斷言，尚待視覺確認。目錄示例遺漏魔珠／碎片的review發現已補；一次hashchange未等待測試時序已定位重驗。正式admin8790當時停止，沒有啟動／登入或修改正式DB；正式遊戲不重啟。詳細來源、限制與版本見probability-mail-v12.md、ui-ux-spec.md及mail-v1.4-review.md。

## v12.1／V1.4.1 修訂（2026-12-03）

使用者將掉寶改成實際百分比並追加外觀權重，更新canonical與需求後驗證，未實作正式後端。32項瀏覽器檢查與既有review_private_access獨立數學／DOM／7張實圖審查通過，無阻擋。新增來源與截圖見design/evidence/mail-v1.4.1；舊V1.4未確認稿已保存Git4f0382d，取代的機率截圖按雜湊退役、未變鄰近證據保留。沒有新設計風格候選、沒有改Skill或正式玩家資料。待本版視覺確認後接續正式實作。

### V1.4.1附件同列補充
使用者指示物品及數量／品質／精煉同列，標題統一固定第一列。canonical W2改語義表格與sticky表頭，手機局部橫捲；16項實際瀏覽器檢查通過。初次手機繼承樣式隱藏欄位造成逾時，已定位access.css全域規則並scoped修正，桌面／手機重跑通過。詞條問題已查原BJ/Zb，現行正式郵件無詞條；新稿依品質自動生成，沒有擅自加入手動編輯。正式不變，整合稿待視覺確認。

W2-border：依使用者截圖重現表頭左右4／19px白帶，取消容器padding及多餘gutter後為0／0px。6項實際瀏覽器檢查通過並更新桌面／手機圖。正式服務與玩法不變；沒有重新發出同一整合稿確認問題，沿用尚待回覆的V1.4.1確認。

## V1.4.1 正式實作接續（基準5c7177d）
使用者已授權採用整合設計，另要求表頭水平／垂直置中。PM沿用v12.1／R34–R40、CEO既有v12補充；game＋web／high（資料與正式部署）／deep。UI同一位置共享Taste調整3：本次明示置中，之後維持已確認樣式。
角色：PM／技術主導／後端／前端／QA與Release／文件。沿既有Skill路由，工程採ponytail、subagent-driven-development、dispatching-parallel-agents（獨立檔案責任）、requesting-code-review；真實browser用playwright-interactive。沒有跨廠商runner、模型呼叫預算變更、Skill修改或新風格研究。
Task A（主代理）：機率schema、PG版本／稽核、管理API、一般／塔副本快照、原生與前台抽樣一致；整合生成／QA／部署。
Task B（郵件代理）：mail-rules.js／mail_rewards.py及對應測試、新player郵件顯示patch helper；品質精煉固定快照、49外觀解鎖與舊信相容。不改prepare-client或主機率檔。
Task C（前端代理）：tools/access-admin內HTML／JS／CSS與必要新rates.js/css。從已確認canonical直接移植功能；不修改後端、生成器或正式資料。
契約：POST /api/rates/get回傳ok/version/values/defaults/updatedBy/updatedAt/pools；POST /api/rates/save帶version、完整values，回傳同格式，版本衝突409。values使用設計69個flat keys；pools使用gachaPreviewPools shape。mail entries裝備可帶quality/refine，非裝備key/count；catalog加refinable及外觀。主代理整合static routes／actions。
驗收：各lane必要規則與負向測試→獨立review→隔離HTTP／PG與真實browser管理save-refresh、寄信領取、重複與舊信→生成與正式預設/資產版本驗證。保留原服務、資料、唯一origin。只有主代理整合commit與生成，避免代理互覆；不開額外子代理。


2026-12-03 最終交付：實作／QA／獨立審查完成：frontend與mail lane交叉核對，review lane找出持久撤銷及無world snapshot恢復兩個問題並已修復、回歸通過。主代理完成正式備份、SCM正常停啟、HTTPS產物SHA及健康監測驗證；沒有正式測試寄信、沒有外部付費模型呼叫、沒有重新提權或更改其他網站。


R41：quick game/admin extension，基準cd0b58b。主代理負責PM、既有設計資料同步、實作與QA；完成後獨立code reviewer審核。來源/權限沿用現有PowerShell danger-full-access/never、僅QA55432寫測試資料；既有Windows服務保持運行。DoR：W2→W4→H及郵差領取復用，成功條件為正確累加KP且只入帳一次。DoD：規則、PG、真瀏覽器、來源雜湊、文件與本地commit。


2026-12-03 R41交付：郵件附件已加入卡普拉點數（每位1–999,999,999整數點）。既有W2分類／同列表格、W4預覽、H紀錄和玩家郵差支援點數；可單獨或與裝備／外觀混合，領取時累加帳號kafra且防重領。新含KP信標記mail.v3，使不支援KP的舊引擎拒絕領取而非漏發；新引擎仍讀既有mail.v2及舊entries信。沒有修改遊戲機率、增加新頁面或變動原遊戲UI。

R41-QA1：最後v3瀏覽器複驗在進城後等待「現在不要」逾時。畫面已在城內、JS/HTTP零錯誤，Playwright log證實addLocatorHandler先關閉按鈕、explicit click仍等待同按鈕，為測試攔截器競態；與KP產品程式無因果。PM修訂：進城後移除同一locator攔截器，再由單一顯式操作關閉提示；僅改test-game-boot.cjs，重跑原旅程，不弱化領取條件。第一次修正，證據mail-kafra/harness-failure-before-fix.json。

R41最終驗收：隔離PostgreSQL10項、實際瀏覽器28項及獨立邊界29項通過；無本輪P1/P2。實際玩家領取12,345KP、與傳說+10裝備／外觀混合、重新讀回及重複領取不加點已驗證；零數量有畫面驗證。新v3快照、v2相容已交叉審查。正式以已驗staging原生引擎原子替換，SHA相同，無需服務重啟且健康；未寄正式測試信。初次v3瀏覽器複驗遇測試雙重關閉提示競態，已修test-only並通過原旅程。證據：docs/ai-team/evidence/mail-kafra/{checks.json,production.json,source-hashes.json}。其他瀏覽器及壓力測試未執行。

R42–R43：基準0f91d91，game/web，延伸既有授權樣式與後台。主代理負責PM／UI／工程／QA／Release，唯讀review_experience_v15依requesting-code-review檢查。PowerShell full access/never，測試資料只寫QA55432，未修改Skill或調度外部runtime。新經驗倍率使用獨立CAS/audit表，於既有run快照附加巢狀experience。
審查P1：無條件改卡片上限會使舊塔卡片/RNG重播偏離。PM修訂為新副本cap15、缺標記舊副本原規則，技能實例固定規則。第一次相容性修正觸發模組初始化TDZ；原因是技能定義在尾端let快照初始化前實例化。PM確認改為hoisted專用純量讀取，不搬動整個原始module；重建後完整33,600次原版抽卡序列相同，59種新上限測試仍通過。僅staging受影響，正式未部署失敗版。
測試開發記錄：初次Node測試誤把passive當作castable、以及gainExp比對切到呼叫而非method；已依實際定義修正測試範圍。QA PostgreSQL首次以預設5432啟動，已依確認的data目錄停止並以55432重啟；未連到或修改正式55433。

R43-QA戰鬥旅程停止並改案：三次嘗試的新建／準備角色皆在3秒死亡、0擊殺，沒有JS或API錯誤，不能以零經驗當作非零倍率成功證據。已停止重試此戰鬥策略。PM評估：本需求修改結算而非戰鬥，把驗收拆為原生qw真函式非零獨立倍率與保存＋真實瀏覽器的固定未完成關卡恢復／領取／後端讀回。使用自有隔離玩家、真HTTP建立run與遊戲產生的checkpoint，再於QA儲存建立已知100/200原始EXP fixture；不注入／更改產品戰鬥實作。原普通遊戲擊殺取得非零經驗未完成此輪端到端驗收，另列限制，不宣稱已解決3秒死亡原因。畫面與原失敗紀錄保留於var/qa-progression-build及本輪evidence；後續只驗固定資料的恢復結算，非重試相同戰鬥。

R43最終玩家驗收：固定checkpoint在帳號doc而非localStorage，準備fixture需Origin，介面結果為繁中「經驗」而非EXP；三處test-only契約已逐項核對修正。原生非零倍率與真瀏覽器恢復顯示+200／+600、伺服器讀回exp=200/jobExp=600均通過。最後15項browser checks全部通過。

R42–R43正式發布：來源ab35873，備份完成後正常停啟Windows服務及本機後台。正式Base／Job為1／1，原69機率版本1保持；HTTPS雙bundle和native-engine與QA SHA相同。匿名asset401、登入noindex、監測healthy/600秒/0重試。自有臨時入口帳號已刪除，無正式玩家或郵件測試。關閉本輪QA55432，不影響正式55433。證據登記progression-1；本輪未執行GitHub push。

R44 intake：畫面顯示8790被占用。核對2892為本專案Python scripts/access_admin.py，由上輪部署背景啟動；main原邏輯在bind失敗後直接exit1，且launch key僅在記憶體，造成bat無法重開。採最小修復：每checkout／使用者launch state、直接loopback驗證後開browser；保留帳密和排他綁定。新增真HTTP回歸先觀察main exit1失敗，再修正至exit0；10項HTTP回歸通過。獨立review_admin_reopen唯讀審查。

R44 release：review發現固定成功回覆可由外來listener冒充，PM採nonce＋方向分離HMAC，以RED/GREEN冒充200測試驗證修復；複核無P1/P2。最終11項HTTP通過。正常退出的狀態清除先於port釋放，以避免新舊程序競態。正式只更新本專案管理程序；實際bat exit0、HMAC重開成功、API未登入401。遊戲supervisor未換、健康。來源與驗證在evidence/admin-launch.json；無GitHub push、無新Skill變更。

R45：沿ai-dev-team-orchestrator、brainstorming、ponytail及writing-plans的局部設計維護流程；既有直接製作授權有效，不重啟風格選單。主代理負責資料來源、W2 tooltip設計／實作與真browser QA，完成後唯讀code review。計畫：1)原生kn/Ri/wn/yi與卡片/寵物規則提供純讀取inspect，禁止直接採manifest原RO數值；2)管理auth API接線；3)共用popover及canonical預覽，候選與已選資料分流；4)真數值／負向與互動驗收；5)只部署原生mail adapter與後台，備份、保持遊戲服務和玩家資料。

R45-QA1：UI測試漏開既有詞條details，selectOption不可見；補真實展開操作後通過桌面。R45-QA2：手機第二次點圖被tooltip覆蓋，實際重現為左右皆不足時clamp到螢幕左邊且保持圖片同高。PM/UI修訂W2T窄螢幕改在圖片上／下方，視可用高度限制內容捲動，保留圖片可再次點按；一次有根據的定位修正，不更換風格。

R45完成：staging首次缺client父目錄與未變動依賴，建立隔離目錄／補齊原bundle後通過；不把環境前置失敗當產品規則失敗。1,254查詢、11invalid、無RNG，21browser、11HTTP、mail規則回歸通過。Review QA路徑穿越P2已修、65種canonical指定詞條比對通過；複核無P1/P2。備份後部署native＋管理程式34376，遊戲supervisor保持32724且健康。無DB測試／正式資料變更，QA child與瀏覽器已清除。只本地commit，未GitHub push。
