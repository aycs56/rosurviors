# R46–R47 拾取結算與第三關劇情保存

## R48 全關卡追加檢查（2026-12-03）

基準 `aef1479`；使用者追加「其他關卡也要檢查」。範圍為單人13入口，沿用原畫面與玩法；多人分配、完整長局／所有樓層與薰香不列為已驗。

- `runLength` 到期只是隕石階段；吉芬540秒才出MVP，王座540秒才進最後階段，原 `runLength+60` 已會拒絕合法王戰。移除錯誤固定截止，仍要求有限非負秒數、真實經過時間×速度＋10秒、關卡怪物與擊殺上限。
- 洛陽隱藏王原來固定 `rare:false`。改用帳號所屬run、原20%規則固定一次抽選，重試讀同一結果；只有獲准run才接受隱藏王與兩種召喚怪，並補其裝備上限與節慶球結算。薰香原有 `run.inc=0` 簡化行為仍未實作，未消耗或宣稱保證召喚。
- 線上模式抑制本地蛋，後端卻未發蛋。改按原普通／頭目機率及難度／速度倍率，使用既有寵物所有權與蛋映射寫入；故事與節慶沿原規則不掉蛋，重送使用原收據。多人普通怪分攤倍率仍待獨立實作／驗收。
- 裝備品質改用原純函式 `Ek`，傳入探索平均值、T3旗標的開啟數及關卡層級；每次使用伺服器隨機值，避免每請求新Node重複固定PRNG首值。品質仍在原收據內固定，不因重試重抽。
- 塔原先把正常 `suspend` 當錯誤，也未提供繼續入口。現在驗證claim與原引擎cut，保存截短輸入，以初始角色／種子回到當層起點。7日內可明確續玩一次，普通短線重連不消耗再次續玩；再次離開、結束、過期後讀取或開新局均用同一收據結算。新局先驗解鎖資格再結算舊局。epoch使舊連線無法覆寫新連線，錯誤訊息不抹除最後有效資料。表格只新增可空checkpoint與預設0的epoch，不改既有玩家doc。

隔離驗證：12個非塔入口各自跑合法怪／召喚、boss多roll與群組、卡片、超時、收據重試與保存；兩個劇情×9職業共18個原生獎勵fixture。`test-all-stage-settlement.py AllStageTests` 13個方法通過。蛋所有權／例外關卡／機率邊界與54組品質對照通過；既有前端恢復與3項生成回歸通過。

塔有真入口、WebSocket、PG與原生worker的6項旅程及1項長封包邊界測試：空局保存／續玩／結算重送、斷線後新局、舊socket失效、到期、二次保存及非空進度。後者以受控生存fixture模擬5,000 ticks，清一層得1點；cut3,842回捲score 9,630→8,960，實際PG earned只增加1且重送rev不增加。這是保存契約測試，並非角色配點或完整長局平衡驗收。

390×844瀏覽器以真登入與QA專用接點走12關結算：顯示物品、返回保存、下一關與重讀均通過；普通關在時限後121秒、劇情走原q3/Ac/qw/save鏈。未逐場遊玩完整時間。初期harness漏關王座「待續」視窗、塔選牌與非同步收據等待，另一次並行負載令QA child連線逾時；保留失敗證據並改循序執行。

實際手機塔續玩又捕捉到cut後packet漏存checks：伺服器回報checks=1，下一包from=1卻因clientChecks為空而拒絕。已把cut重播所得核對值一起保存，並在塔PG旅程加上續玩後再送移動／核對→ping→結束。長局資料依原單包上限拆分，含同方向連續移動最多50,000 ticks、30,000個runs欄位、10,000個checks；先重播移動再驗checks，未放寬客戶端限制。7項塔測試全部通過；拆包後手機save→restore→input→end→reload最後複驗通過，無pageerror。手機截圖已檢視，選牌使用遊戲原有鍵盤選項完成，未宣稱手機觸控選牌的全面驗收。

獨立審查確認epoch、非零原生回捲、品質參數及長包拆分；最新複審無發布阻擋。正式已備份至 `var/backups/before-all-stage-settlement-20261203`，dump198,981 bytes、TOC可讀，另備份舊main/native與HEAD的Python／schema／worker。沿正常服務入口stop/start、原子換入已驗native/main；正式HTTPS普通session兩次及新session一次main雜湊一致、no-store、匿名401、noindex、tower新增欄位與健康確認。正式僅短期入口探針並已刪除，未建立遊戲角色或改寫玩家doc。monitor recovered/attempts1是啟動時健康恢復狀態，不是新故障注入驗收。

本輪證據：[12關手機流程](evidence/all-stage-settlement/stages/checks.json)、[塔手機流程](evidence/all-stage-settlement/tower/checks.json)、[塔通訊](evidence/all-stage-settlement/tower/protocol.json)、[正式驗證](evidence/all-stage-settlement/production.json)。早期failure檔保留為上述已解決測試／產品問題的歷史，不代表最終結果。

本地交付提交 `a5d8948`，未推送遠端。清理前已確認任務目錄位於工作區且無reparse；自動安全檢查仍以 `blocked by policy` 拒絕刪除命令，未改用其他工具繞過。`var/qa-stage-settlement-build`（21檔／7,574,071 bytes）與 `var/run-settlement-test`（4檔／1,887,558 bytes）保留，不宣稱清理完成。本輪啟動的QA55432已正常關閉，正式服務健康，回復備份保留。證據產物清單無超額項目。

2026-12-03（Asia/Taipei）。來源基準 `54cd6b2`；沿用原版畫面，未修改 Skill。正式部署完成。

## 原因與修復

- **R46**：`validate_run` 只接受關卡 wave／boss 清單，蜻蜓實際召喚的 `chonchon` 不在名單，正常擊殺會使整包loot回400。`gB` 又將拒絕變成空granted並刪除late，畫面誤報沒有掉落。以原函式與隔離PG重現後，補入3關共6隻有 `Sc/WF/wF/rF/lF` 來源證據的召喚怪；跨關／任意怪物仍拒絕。Sewer召喚名單沒有相同缺漏，未聲稱由截圖還原該場完整請求。
- **R47**：第三關 `q3 → storyLoot → Ac → qw → io` 新增劇情武器，卻被只接受新角色starter的投影規則拒絕，造成save403與下一場持續等待。新增內部 `storyRewardSave`，核對本人run／角色、原始候選、品質／卡槽／等級及領取資格，伺服器產生詞條並回傳已鑑定存檔；其他資產仍走原投影驗證。
- 領獎與保存共用PG帳號行鎖交易，`runs.result.storyReward` 持久記錄每角色／故事。跨run、刪角色再建同ID、移除旗標不能重領；普通loot合併原收據，不可抹除marker。城堡獎勵保留原 `!localSecondJobId` 資格。
- 失敗保留late，不再回空掉落成功；未保存的角色進度不能被loot回覆覆蓋。前景／背景重試保留完整 `pt/mh/gs/sk` 請求，下一場前重試待領資料，不再六小時到期直接刪除。

## 驗證結果

| 層級 | 結果 |
| --- | --- |
| 紅燈 | 原故事authority403、召喚怪kills400、前端拒絕轉空granted、初版故事重領漏洞均先重現 |
| PostgreSQL | `test-run-settlement.py` 9方法通過，僅 `coffee_access_qa:55432`，自建帳號精確清除 |
| 前端 | `test-loot-recovery.mjs`：保留失敗、背景重試、進關門檻、完整重送、未存進度保護通過 |
| 相鄰回歸 | client生成3、starter3、trade3；機率恢復7情境；進度規則59技能、33,600舊版卡片序列、7經驗組合通過 |
| 瀏覽器 | 真登入、拾取事件、結算圖示、返回角色、故事末段結算、接續sunken、重載保存共10項通過，無pageerror；390×844實圖已檢視 |
| 獨立審查 | 發現初版重領與城堡資格缺漏，修正後複驗通過，無本輪剩餘阻擋 |

瀏覽器透過僅QA route提供的控制接點建立掉落／故事末段checkpoint，再走原遊戲函式與真HTTP；**不是全長戰鬥或逐句劇情驗收**。正式bundle沒有QA控制。初期harness因hair0不存在、等待已移除的dead pickup、未結束checkpoint劇情遮罩失敗；改用hair1、onLoot事件及原story.end／blackout／Ws邊界後通過，未因此改產品UI。

使用專案Python、Node v24.19.0及既有Playwright，未安裝依賴。`COFFEE_ENGINE_PATH=var/qa-loot-build/native-engine.mjs`；先跑 `test-run-settlement.mjs` 產生原生fixture，再跑Python／恢復／UI測試。`test-run-settlement-ui.cjs/.py` 管理一次性服務與帳號。

## 部署與界線

備份 `var/backups/before-run-settlement-20261203` 含正式custom dump（198,270 bytes、pg_restore可列讀）、舊main/native及HEAD standalone。沿 `windows-service.py stop/start` 重啟本遊戲並原子同步已驗main/native；沒有改正式機率、玩家文件或其他網站。

正常HTTPS同session重複2次、新session1次main均200／SHA256相同／no-store；匿名main401、首頁noindex、健康檢查通過。既有SW無fetch快取，未清WebStorage、sessions或其他站台快取。正式臨時入口已刪除，未建立正式角色。服務啟動後monitor recovered／attempts1／600秒，是既有啟動機制，不是崩潰恢復驗收。

舊版已刪除late或未送到伺服器的掉落無法由截圖可靠補發，本輪沒有猜測補償。仍停在第三關儲存提示可先按重試，保存後回角色正常重載取得新前端。既有二轉P1、經驗信任界線、塔／全職業長局驗收不在本輪完成範圍。

證據：[瀏覽器](evidence/run-settlement/checks.json)、[拾取結算](evidence/run-settlement/loot-mobile.png)、[故事獎勵](evidence/run-settlement/story-mobile.png)、[正式驗證](evidence/run-settlement/production.json)、[來源雜湊](evidence/run-settlement/source-hashes.json)。

收尾：實作／驗收本地提交 `ffe8fc4`，未推送；接受產物已整合本地master及正式服務。核對無連結、內容均為本任務生成物後，移除 `var/qa-loot-build` 與 `var/run-settlement-test`，保留正式備份／證據／原素材。瀏覽器與QA服務已停止；本任務啟動的55432 PostgreSQL亦停止，正式55433／8787維持健康。產物保留檢查無超額。
