# R46–R47 拾取結算與第三關劇情保存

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
