# R60 發送紀錄建立副本

目前發布狀態：功能與實心配色已更新本機正式後台。2026-12-07依使用者最新要求，連同R61的功能發布提交`5338256`推送至GitHub origin/main；下文原「未推送」是先前階段紀錄，已由此次明確授權完成同步。

基準 `cc60241`。只擴充既有本機管理後台的發送紀錄與寄信流程；原 HTML／CSS／JS、操作列、四步驟 modal、預覽收據、防重送及領獎權限沿用。CEO v4 的私人 Windows 原生服務方向不變，沒有新平台或收費模型。PM／UI／工程／QA 由主會話負責；不新增外部 runtime。

## 條件與行為

使用者追加詞條搜尋。V1.6.1沿既有詞條格改可搜尋的既有值選擇器：輸入篩選、↑／↓移動、Enter選取、Esc關閉清單且不取消信件、Tab保留已選值；空白搜尋顯示全部與隨機選項，無結果明示且不改獎勵。選項仍由原物品／品質／槽位規則提供，不能創建任意詞條。手機詞條格改單欄以避免附件表的水平捲動截斷搜尋欄。

V1.6.1 PM已檢查桌面與390px手機實圖及6項互動結果，無JS錯誤；使用者已明示「同意，依此實作」。V1.6 副本流程亦已獲相同明確核准。元件採已查閱的 [Atlas Combobox](https://huangchiyu.com/Vibe-UI-Atlas/components/combobox/)（2026-12-06）責任與共享picker-range／search-filter-list模式，原生HTML／CSS／JS，不新增套件或複製第三方程式。原生datalist試驗無法在實際鍵盤測試確定選取，PM改採明確listbox；保留工具錯誤與決策於search-checks.json，不反覆猜修產品。

- 在任一發送紀錄按「建立副本」時，開啟新信件，帶入原標題、換行內文與完整獎勵設定。查看功能仍可使用。
- 副本預設指定玩家，清空舊收件人、全體選項、發送同意及舊預覽收據。建立副本不寄信、不改舊紀錄或領取狀態。
- 未修改獎勵時，預覽沿用原伺服器固定獎勵，包含每件裝備的品質、精煉與詞條數值、點數、蛋、外觀及其他素材。來源從伺服器讀取，不接受客戶端自帶獎勵快照。修改附件後則依既有規則建立新的獎勵預覽；顯示提示。
- 管理員可以修改標題／內容及重新選擇指定或全體對象，最後重新預覽與確認才送出新信。新的發送紀錄與領取狀態獨立；同一預覽的重送仍防重。
- 讀取來源失敗時留在紀錄並顯示可重試錯誤；取消不產生信件；一般「撰寫信件」仍為空白草稿。權限失效沿既有登入流程。

## 設計及實作順序

V1.6 只增加 H 發送紀錄操作列按鈕與副本來源提示；W1–W4 沿原版型。canonical：`design/mail-admin.html`、`design/mail-admin.js`；共用 `design/access.css`、`design/mail-admin.css`、既有 SVG 與遊戲物品圖片。設計資料都是示意，無正式發信。

1. 更新並渲染 H → 建立副本 → W1 內容 → W2 附件 → W3 空收件人 → W4 預覽 → 確認／取消與失敗。
2. PM 核對需求、UI 檢查桌面／手機可讀與操作；新增設計確認後實作受影響 UI。
3. 後端以來源 batch ID 讀取固定快照；原附件相同才沿用，變更則重新 compile。沿原登入／預覽 token／交易／領獎規則，不新增發信捷徑。
4. 隔離 QA55432 真寄信只用自有帳號：來源與副本兩筆、重新選人、所有附件／裝備數值、雙次發送防重、取消／錯誤／一般空白草稿、手機操作列；正式不寄測試信。

QA診斷與PM修訂：初次工具省略PG啟動埠，已正常停止自有QA並明確使用55432；staged native缺相對build依賴，已補自有runtime副本；兩者不列產品失敗。UI工具的登入按鈕缺type屬性，以及用JSON字串順序比PG jsonb獎勵造成假失敗，均經來源與結構比較確認後修正。真副本預覽／新對象發送／實際領獎／防重／取消已通過，重登入恢復則回429：既有server最多2個並行請求，showView的history與composer的catalog／players合計3個。PM停止此恢復旅程，選擇composer依序讀取catalog→players，保留server上限；不加自動重送發信或放寬授權。重新驗證完整登入恢復及相鄰草稿行為。

## V1.6 PM 與 UI 檢核（2026-12-06）

主會話已實際渲染 canonical HTML，沿既有配色、字型、44px操作按鈕與行動版卡片列。文字依 speak-human-tw 校對。1440×1000 與390×844均通過，手機沒有水平溢出；焦點框與欄位邊界清楚。15個設計操作檢查通過、無JS錯誤。這是記憶體示意，並非正式發送或後端驗收。

| 需求 | 畫面／操作與證據 | PM 結果 |
| --- | --- | --- |
| 紀錄建立副本 | H 操作列查看旁新增按鈕；`evidence/mail-v1.6/history-desktop.png`、`history-mobile.png` | passed |
| 原內容與完整附件帶入 | W1標題／換行、W2四類附件與裝備品質／精煉；`copy-content.png`、`copy-rewards.png` | passed |
| 重新指派與確認 | 全體來源轉為指定且0人，未選人不可下一步；W4同意未勾，模擬確認後只新選1人收到新紀錄；`copy-recipients.png`、`checks.json` | passed |
| 取消／讀取失敗／空白草稿 | 取消無新紀錄；失敗留H可重試；一般撰寫仍空白；`checks.json` | passed |
| 手機操作 | H操作與W1 modal可操作；`copy-mobile.png`、`history-mobile.png` | passed |

來源為 `design/mail-admin.html`／JS，圖檔皆位於 `design/evidence/mail-v1.6/`。設計示意與後端驗收分開記錄；後續 PG 測試已確認固定獎勵結構及數值完全一致，JSON 欄位順序不作語意比較。

設計狀態：V1.6 與 V1.6.1 均經 PM 覆蓋檢核與使用者確認，已實作。原 V1.6 來源可由規劃提交 `e51c646` 還原；現行 canonical 為 V1.6.1。

原 V1.6 核准時 SHA256：
- `docs/ai-team/design/mail-admin.html`：`760a823753defffcf63433e9b1f74d427b89faefa89d4a485f4a3ed1cd7b04ab`
- `docs/ai-team/design/mail-admin.js`：`352a118675bf4e7d4102aaf8bd0464caf7cb59311b069cb4cedfd2ed1907163a`

主流程使用 PowerShell 5.1、專案 Python runtime、Node 24.19 與既有 Playwright。有效權限為本會話 unrestricted/full-access/never；實際檔案讀寫、程序與隔離 PG 已執行，無提權或新模型預算。`var/mail-copy`／`feat/mail-copy` 由主會話建立，接受成果目的地為本地 master，正式 DB 不作測試寫入。

## 實作與驗收

- 後端只接受來源批次 ID，從 DB 讀取固定快照。先驗證附件，規範化省略的預設值及順序後比較；相同才沿用 mail.v2/v3 固定快照。未保存固定快照的舊信重新產生並明示，來源本身不修改。
- 編輯器以既有合法選項組成 combobox/listbox；無結果、失焦與 Esc 都不更改選擇。重登入時等附件及收件人載入完成才開放下一步；依序載入避免既有兩請求上限產生 429。防重送、預覽憑證與權限保持。
- `scripts/test-mail-copy.py`：14 項真 PG 測試通過（含原 10 項）；涵蓋七類獎勵、兩件不同固定裝備、舊信已領、新收件人、防重、通知信、無效來源、預設值／順序及舊格式。
- `scripts/test-mail-copy-ui.cjs`：29 項真 AdminServer／Chromium 操作通過；包含實際送至新 QA 玩家、領取後核對卡普拉與裝備詞條、修改附件、取消、來源失敗、401 同帳號重新登入恢復、桌面與手機搜尋。單一瀏覽器／頁面；自有測試資料已清除。證據見 [checks.json](evidence/mail-copy/checks.json)。
- 已同步舊 `test-admin-integration.cjs`、`test-mail-tooltip-ui.cjs` 的詞條操作方式，本次未另跑整套舊 harness；不能將來源更新視為重跑通過。
- 獨立唯讀審查已修正首次 ↑ 選項及登入載入門檻；複審無阻擋。實際產品圖與 V1.6.1 在同尺寸比較，按鈕、提示、焦點、詞條搜尋清單及手機單欄符合；不新增美術風格修訂。
- 限制：Chromium 桌面及手機視窗尺寸已驗，未宣稱 Safari／Firefox 或手機實機已測。正式不寄測試郵件。

## 整合與保留

使用者追加實心操作按鈕，並指定副本綠色：同一列一般操作 `#195ed2`、副本 `#157347`、刪除 `#a62337` 配白字，停用 `#e3e9f1` 配深字。沿原尺寸、焦點框與行為，兩次明確配色指示記為本位置修訂1／2；未新增方案。canonical 與產品 CSS 使用同一組規則，主會話已比對桌面／390px手機實圖，PM需求與可讀性檢核通過。20項檢查含三類列表、hover／active／disabled／鍵盤焦點、查看開啟與正式既有／新 context 的CSS雜湊；[證據](evidence/mail-copy/solid-actions.json)。這次 API 使用只讀示意資料，沒有重新執行14項PG／29項寄信旅程，也未向正式玩家寄信。正式CSS已更新，回復備份另存 `var/backups/before-solid-list-actions.css`。

工具診斷：首輪本機後台已關閉導致無法讀頁，沿原入口暫時開啟後正常；樣式 harness 的詳情等待、重複關閉按鈕 selector 及 PowerShell 中文字串編碼已修正，再完整驗證20項通過。這些不是產品行為修補；最後只改10條CSS。驗證用後台與瀏覽器已正常結束，恢復原未開啟後台狀態。

實作／隔離驗收提交 `f13bee8` 已快轉整合本地 master，四個執行檔與候選 SHA256 一致。本機正式後台8790的一般重載／新 context 均取得新版 HTML、JS、CSS（200／no-store），匿名管理請求仍按原權限拒絕；見 [正式驗證](evidence/mail-copy/production.json) 與 [摘要](evidence/mail-copy/summary.json)。此功能沒有遊戲前端、原生引擎或資料庫 schema 變更，遊戲與後台程序保持運行；沒有正式寄信。QA55432正常停止、測試瀏覽器關閉。四檔回復備份位於 `var/backups/before-mail-copy-20261206`。此新增功能本輪僅本地提交，沒有 GitHub 推送。

設計同一用途保留最新三版 design-2／4／5。design-1 的 31 個舊快照已逐檔確認與 Git `cc60241` 相同後退役；歷史引用改為固定提交，原共用 `design/access.css` 與啟動器保留為 canonical。`artifacts.json` 保留來源／雜湊與歷史依賴；不複製舊快照到 archive 規避上限。

收尾：主線已包含 `f13bee8`；確認 worktree 無修改、無未追蹤或忽略的唯一成果後，正常移除 `var/mail-copy` 與已合併分支 `feat/mail-copy`。本輪 `var/mail-copy-design`、隔離 native 副本／helper／Python cache 已在路徑及 reparse 預檢後清理；正式來源／圖檔／測試證據與回復備份保留。現役產物清單驗證無超額或待刪項，不處理先前任務遭拒的目錄。
