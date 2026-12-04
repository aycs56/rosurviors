# R54 塔之守護者修復與驗收

## R55 選技缺陷重開（2026-12-04）

使用者在 `f6952c8` 後仍遇到技能選取失敗，並確認截圖角色為一轉服事。截圖為四格技能槽、固定「神聖重擊」、零強化點。R54 的二轉高等 fixture 不能代表此情境；原一轉測試錯把後端拒絕當成正確契約。

診斷：原 `p9` 選技介面與離線儲存允許一轉配置，只有入塔檢查 `Au`；native `towerSkills` 卻與升級／重置共用此入塔資格檢查。合法一轉 `skills=[]`、`heal`、`decrease_agi` 均回 `missing`，被通用錯誤文字映射為「無法連線」。獨立唯讀 reviewer 確認同一反例，並確認正常完整 doc 保存可通過 `Ys/K4`；失敗保存的保護不可移除。

方案：A 僅讓選技配置略過入塔資格，保留角色存在、技能池／已學天賦、武器與盾、固定技能、槽數驗證；B 將一轉介面停用。採 A，符合原介面可預先配置的行為與使用者要求，不改實際入塔、付點升級或重置門檻。無視覺改版，不新增 UI 流程。

修訂驗收完成：40/35 級一轉服事、零塔點與固定神聖重擊，從登入、城鎮移動、守護者對話實際點治癒術，原版本回 `400 missing` 並顯示同一錯誤；只替換後端修正後，同一頁回 `200`、1/4 變 2/4。填滿四槽、取消神聖之光、登出再登入後，伺服器仍保存治癒術／緩速術，固定神聖重擊保留。二轉賢者同一瀏覽器依序操作，地震術（`earth_spike`）選取與保存成功，五格正常。無 QA UI hook、無變更玩家角色。

| 本輪驗證 | 結果與界線 |
| --- | --- |
| 新 native 回歸 | 52 配置：九初始職業、十四二轉各三分支、額外精確服事固定技能；81 已學技能單選成功、168 未學技能拒絕；超槽、重複、固定技能、未知角色拒絕。 |
| 舊選技套件修訂 | 51 配置／393 二轉選項通過，並以原 native tower 證明入局授予選定技能；一轉斷言改為可配置但不取得入塔資格。未重跑 840 層戰鬥矩陣。 |
| QA PostgreSQL／真 native worker | 五項通過：一轉選技防重、正常保存／重讀、無效請求不增加 revision、有足夠點數與 Kafra 的一轉仍不能升級／重置、選技後 worker 入塔仍回 `locked`、二轉已學／未學界線。 |
| 客戶端交易保護 | 原完整套件通過：失敗保存、帳號隔離、舊回覆、序列寫入、真錯誤對話。未改 `Ys/K4`。 |
| 獨立審查 | `tower_review` 唯讀複核及獨立輕量探針通過；資源充足與自身二轉技能兩項測試缺口已補。 |

正式部署：備份 `var/backups/before-tower-selection-20261204/native-engine.mjs` 後原子更新 native。新 SHA256 `b4569a4360f2f3c8a1312db5560a85cb087634cfa478b8643b9e3fc22052c38e` 與驗收產物一致；前端 main/shared 位元組未變，後端每次操作啟動新 Node，無須重啟服務。正式健康與 HTTPS 入口／正常重載／依序新 context 通過，匿名 API 仍 401；正式玩家 doc、資料庫 schema 與機率未改。回復時僅原子還原此 native 備份，不回灌玩家資料庫。

全程一個 headed Chromium、同時一個 context／分頁，結束 QA 後才依序驗正式入口；已關閉測試瀏覽器，自建 QA 帳號與入口由 fixture 清除，QA 55432 停止。初次測試副本缺少 splash 資源與 fixture 缺少 `record` 欄位造成載入失敗，補齊後通過；不是玩家斷線原因。新驗證證據見 [R55 evidence](evidence/tower-guardian-r55/summary.json)，沿原 tower-guardian 證據第二版登記。R54 歷史限制仍保留。

R55 收尾：正式證據保存後，先確認並移除本輪 assets junction，再清除唯一自建暫存 `var/tower-selection-repro`；正式 assets 與回復備份保留。前輪政策拒絕的暫存仍原地保留，沒有重試。沿既有 GitHub 指示推送同一修復續作至 `origin/main`。

重跑本輪：先以 `COFFEE_BUILD_ROOT` 建立隔離 release（補入既有 build 依賴），設定 `COFFEE_ENGINE_PATH` 指向隔離 native，執行 `scripts/test-tower-selection.mjs` 產生自給 fixtures 與 52 配置驗證；QA 55432 啟動後執行 `scripts/test-tower-selection.py`。舊套件以 `TOWER_QA_REPORT_ROOT` 指向本輪子目錄，依序執行 `fixtures`／`selection` mode。瀏覽器 pipe 同樣可透過 `TOWER_QA_REPORT_ROOT` 指定本輪帳號擁有權紀錄，不再寫入先前受拒清理目錄。

基準 `be28685`，2026-12-04（Asia/Taipei）。使用者回報賢者第一層不到三分鐘斷線、無法選技能及二轉技能，並要求所有職業、每一層、獎勵和紀錄一併檢查。定位缺陷已修復、獨立審查並正式部署；另有一次測試瀏覽器程序退出未定位，詳見限制。

## 修復內容

- 正式日誌四次 `world3d.scene.add is not a function`，以實際 Bastion、Yggdrasil、Holy Trail 重現。補齊原生重播的 scene、Canvas、camera、ground、zone、sprite 介面；略過未載入 STR 紋理產生的合法 null 視覺結果，保留技能工廠求值、傷害更新與 RNG。
- 塔資訊／技能／強化／重置先保存角色修改，再交易並同步完整 doc/rev。請求依序執行、防快速連點、阻止跨帳號回覆，舊冪等回覆先刷新再套用。失敗以原對話提示呈現。
- 二轉技能按已學天賦、武器／盾、固定技能及技能槽限制選取。原規則 14 個二轉可入塔，9 個初始職業需先取得資格。
- 接通原有分層模式：保存下一層、神性與選卡，支援續層、重選及免費重置；改變技能／配裝後重新選卡。分層重置與付費重置強化分開，舊局遲到結算不能覆蓋新進度。
- 驗證結算同步保存點數／最高層／收據。新客戶端收到 verified，舊客戶端相容 pending。正常保存不能自行改寫塔點數，初建角色也不能夾帶進度。
- 排行榜由已提交收據計算每角色最佳無盡分數，API 支援 UTC 月份、歷史及職業篩選；原畫面提供當月與職業篩選。分層不混入無盡排行，舊版已同步入帳的 pending 收據亦納入。

## 驗收結果

| 範圍 | 結果與控制 |
| --- | --- |
| 全樓層 | 14 職業 × 60 層 = 840 組通過。原 60 Hz 時間、波次、頭目、擊殺、過層與計分；QA 無敵及受控致命傷害、逐層起點。每例實際結算及保存重讀。 |
| 技能／神性 | 188 場景各 65 秒，全部實際 casts > 0；含低血量／受擊條件，幾何與相機數值有限。正式 native adapter，QA 高血量目標及生存控制。 |
| 頭目 | 23 種 × 100%／50%／15% HP，共 69 組、各 90 秒原 AI；沒有替換頭目技能。 |
| 資格／選技 | 9 初始職業 + 14 二轉各 3 分支，共 51 配置；393 合法選項逐一保存、重讀及入局授予，固定技／滿槽／非法技能拒絕。 |
| 獎勵 | 每層點數、最佳層、保存重讀；第 49／50 層 Blood Savage 染色解鎖與防重。14 職業另走原 L3／JV 的染色／外觀順序，1–60 層目前沒有其他 tower 外觀配置。塔原規則沒有一般寶箱／戰利品。 |
| 真 HTTP／WS | 10 項 QA PG 測試通過：版本、點數權威、技能冪等／保存、升級／付費重置、免費分層重置、排行；真 worker 200 秒、斷線回放 checks、重連防重、分層到第 4 層保留 3 張卡。另重跑 2 項增補跨月／歷史、排除分層及重選 preset。 |
| 相鄰回歸 | 結算 16 項、機率快照 1 項、生成部署 3 項、二轉詞條版本 3 項；詞條規則 12,852 裝備組合／40,058 郵件候選。客戶端排序、保存失敗、舊回覆、帳號切換及真對話錯誤分支通過。 |
| 各職業真 UI | 14 二轉逐一選取合法一／二轉技能、進場、選卡及至少 10 秒戰鬥後結算。 |
| 賢者真長局 | headed Chromium，原時間／傷害／反作弊，QA 高階裝備與強化。實際登入、城鎮守護者對話、二轉選技後 4:28，通過 3 層、進入第 4 層，537 checks、36 輸入封包，58,130 分及 3 點同步 verified；零 JS／WS 錯誤。 |
| 分層真 UI | 第一層 1:09 通關、+1 點；重開後帶原神性與 1 張卡從第 2 層繼續。免費重置不改 doc／資產。 |
| 其他真 UI | 強化實扣 1 點；付費重置扣 500 KP、返還 spent 並保留 earned／技能。390×844 城鎮對話、二轉取消／重選、503 提示、重登及 16 個排行篩選（一般、14 職業及舞孃）通過。巫師實際通關後排行顯示 12,170 分／第 1 層。 |

## 調查、審查與界線

初始技能矩陣 16 例失敗：10 例 null STR 特效中斷技能、6 例缺 camera.position；賢者第 3 層約 138 秒另重現 addZone 缺漏。修正後全部通過。第一次 Canvas 適配因 Object.assign 遮蔽 prototype 方法失效（JR1），以 constructor 明確覆寫修正並由 reviewer 重跑真特效確認。

最後手機 503 負向測試找到新增提示呼叫少傳 Re 的 actions 參數。實際 Re／onclick 回歸先 RED，補上關閉按鈕後生成與真瀏覽器均 GREEN；技能保留、零頁面錯誤。排行說明同步改為已通過伺服器驗證。一次測試未指定隔離 main 而讀到尚未部署舊版，呈現預期 RED，指向新 main 後通過。Windows SQLite fixture 鎖以明確關閉連線及回收物件修正。

最初 headless Chromium 約 6 秒觸發原反作弊 springTrap；改普通 headed Chromium，沒有關閉、修改或偽裝反作弊。多職業 UI helper 僅開啟相同 NPC callback，免重複城鎮步行／NPC 前置載入；選技／起局／戰鬥／結算均走原 UI。完整賢者旅程走實際 NPC。正式重建後已移除全部 QA hooks。

另有一次 SwiftShader 測試瀏覽器程序退出：第二個正式遊戲 context 也已載入，發生於巫師已結算後返回／切換排行。未取得確定原因，當時沒有 JS 錯誤，收據與資料仍在。全新 headed Chromium 預設繪圖重登、排行、城鎮手機對話，再戰鬥觀測 35 秒及結算／返回／排行均通過，未再重現。此事件保留為未定位驗收限制。

使用者其後明示，多瀏覽器同時驗證造成 CPU 高負載、卡死，禁止一次開啟 3 個以上。已寫入工作規範：預設單一瀏覽器／活動頁面、同時上限 2 個，context 與驗證分頁也不可規避；不同版本／尺寸／新舊工作階段依序驗證。收到此限制時，本輪自建瀏覽器均已關閉，後續收尾沒有再開啟瀏覽器。使用者觀察作為負載限制依據，不冒稱已由程序日誌證明前次退出的唯一原因。

獨立 `tower_review` 唯讀審查 renderer、真 Ys 保存失敗、交易排序／帳號隔離／舊 revision、初建點數、帳號／局鎖順序、rev CAS、epoch、分層 generation 與遲到結算；已定位問題關閉，最新真對話測試再跑通過，無來源審查阻擋。完整瀏覽器與部署由主代理驗收。

受控逐層不是自然裝備難度驗收；沒有涵蓋每個配裝、隨機種子、長時間多人負載、手機實機或 Safari，不宣稱永不斷線／全面無崩潰。

## 重現入口

設 `COFFEE_BUILD_ROOT=var/qa-tower-guardian-build` 執行 `scripts/prepare-client.py`，複製原有其餘 build 檔至隔離目錄，assets 使用本任務 junction。設 `COFFEE_ENGINE_PATH` 指向隔離 native-engine，執行 `scripts/test-tower-guardian.mjs`：`TOWER_QA_MODE=fixtures` 產合法資料，再執行 `effects`、`selection`、`skills`、`bosses`、`floors`、`rewards`。`sage-crash` 產 200 秒 replay（`TOWER_QA_PRESET=floors` 為分層）。之後執行 `scripts/test-tower-guardian.py`、`scripts/test-tower-settlement.py`、`scripts/test-tower-probabilities.py`。客戶端測試的 `COFFEE_CLIENT_MAIN` 指向隔離 main。

瀏覽器 fixture 為 `scripts/test-tower-guardian-ui.py` 私人 stdin/stdout pipe，短期憑證不進證據。原生與瀏覽器證據分開，詳細數據見同名 evidence/tower-guardian 目錄。

## 發布與收尾

正式備份 `var/backups/before-tower-guardian-20261204` 包含原 main/shared/native、HEAD Python／生成來源及 491,834 bytes PG dump，pg_restore 目錄 107 行可讀。新 schema 僅加 tower_runs.config；回復只處理本輪來源／產物，不回灌玩家 DB。

已沿 windows-service 正常 stop/start 部署，原子同步已驗 main/shared/native。正式健康、新 schema、六次 HTTPS main/shared 雜湊、no-store、一般重載／新 context 及正常入口畫面通過；匿名素材請求 401，無 QA hooks。正式玩家 doc、經驗與機率未測試修改。自建正式入口／sessions、自有 QA 帳號精確清除，QA 55432 停止。

自動工具審核以 blocked by policy 拒絕本輪暫存遞迴刪除；`var/tower-guardian-test`、`var/qa-tower-guardian-build`（含 assets junction）、本輪重建 `var/second-affix-test` 與兩個自建 fixture 暫存目錄原樣保留，未改用其他方式重試。正式證據已保存至 `docs/ai-team/evidence/tower-guardian`。舊任務受拒目錄保持。不修改 AI Skill、不推送遠端。
