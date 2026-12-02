# 二轉職業開放檢查

檢查日期：2026-12-02（Asia/Taipei）。基準 HEAD：`d5f62828e0ecf0994a880bba2ffe0443002394e6`，包含目前尚未提交的私人部署變更。實際檔案 SHA-256 見 [HTTP 證據](evidence/second-job-http-audit.json)。

## 判定

**二轉內容已接入，但目前不建議宣告完善並正式開放。** 隔離環境確認兩個影響全部二轉的伺服器驗證缺口：可以跳過城堡通關，以及直接改寫職業等級。這不是缺少職業名稱或圖示，而是會影響角色進度可信度的問題。

現有程式沒有等待本次驗收才開啟的二轉開關；達到條件後已會執行轉職。因此「暫不通過開放驗收」不代表已替正式站關閉二轉。本次僅檢查、增加隔離稽核腳本與文件，沒有修改玩法、停用角色或變更正式服務。

## 已驗證內容

| 範圍 | 本次結果 | 證據與限制 |
| --- | --- | --- |
| 14 個二轉職業 | 規則測試通過 | 每職業 75 個天賦、3 個專精、6 個主動技能定義；不是每個技能的完整戰鬥驗收 |
| 42 個專精 | 根節點配置／技能加入 loadout 通過 | 每支選擇第一個主動技能；沒有把所有天賦配置組合當成已測 |
| 1,050 個天賦圖示 | 資產存在檢查通過 | 84 個 learn 節點，其餘 966 個有 stat 函式或 mod 物件；存在不等於效果數值正確 |
| 84 個主動技能 | 建立與 update 方法存在 | 獨立靜態審查未確認額外技能空殼；反擊由受擊 hook、氣球召喚由 update 處理，不能把 fire 空回傳視為缺陷 |
| 原生城堡結算鏈 | 14 個職業通過 | 呼叫保留版本的轉職與結算函式，二轉 Job Lv1／EXP 0，沒有負數天賦點；未重播完整瀏覽器劇情 |
| HTTP／PostgreSQL 合約 | 既有 6 項全部通過 | 14 職業遷移、舊資料保存、專精保存／再登入、部分竄改拒絕、200 點重置與冪等、註冊拒絕二轉、城堡轉換 |
| 新增負向稽核 | 1 個對照符合預期，4 個案例不符合 | 見下方；不以既有測試全綠掩蓋新發現 |

來源：[規則測試](../../scripts/test-second-job-rules.mjs)、[HTTP 合約](../../scripts/test-second-jobs.py)、[規則清單結果](evidence/second-job-rules-audit.json)。

職業範圍依程式 ID 如下；每列兩個職業都具備上述結構，但都受到共同伺服器缺口影響，未逐一核准正式開放。

| 一轉 | 二轉 |
| --- | --- |
| swordsman | knight、crusader |
| mage | wizard、sage |
| archer | hunter、bard（性別外觀／名稱沿用原始定義） |
| acolyte | priest、monk |
| thief | assassin、rogue |
| merchant | blacksmith、alchemist |
| taekwon | star_gladiator、soul_linker |

## 開放阻擋事項

### P1：轉職證據沒有綁定角色與實際勝利

[standalone.py:167](../../standalone.py#L167) 只依副本 ID／key 與帳號找紀錄，[第 174 行](../../standalone.py#L174) 將它轉成共用 `castle` 布林值。沒有把副本角色、通關結果傳給二轉驗證器。[native-api.js:33](../../scripts/native-api.js#L33) 接受客戶端提交的城堡通關標記。建立副本時，[standalone.py:197](../../standalone.py#L197) 也沒有核對城堡職業門檻。

隔離 QA 重現結果：

- 沒有副本證據就轉職：HTTP 400，符合預期的對照。
- 角色 A 建立城堡副本，尚未戰鬥；角色 B 提交轉職：HTTP 200，重新讀檔確認 B 已成為 wizard。
- 角色自己建立城堡副本，尚未戰鬥就提交轉職：HTTP 200，重新讀檔確認轉職已保存。
- Job Lv1 建立城堡副本：HTTP 200。這項只證明副本建立門檻未守住，**不代表 Lv1 已直接二轉**。

影響：熟悉 API 的受邀玩家可跳過轉職進程。既有私人入口仍有效，本缺口不表示匿名者能通過入口。

修正驗收應要求同帳號、同角色、正確關卡、伺服器確認的勝利與必要條件；結算需有可重送但不可重複發獎的收據。只增加一個由客戶端自行填寫的 `win` 欄位不足以解決。

### P1：任意副本紀錄可以放行二轉職業等級改寫

[standalone.py:174](../../standalone.py#L174) 用任意副本紀錄存在決定 `growth=true`。[native-api.js:40](../../scripts/native-api.js#L40) 驗證職業等級範圍，但第 41 行只在沒有 growth 時禁止變更，未驗算本場合法經驗與升級結果。

隔離 QA 中，角色 A 剛建立一般副本、沒有戰鬥，角色 B 的二轉 Job Lv1 改為 Job Lv50，保存回覆 HTTP 200；再讀檔確認 **Job Lv50 已持久化**。

修正驗收應由可信結算結果推導經驗與升級，並拒絕借用其他角色、未完成或已消耗的副本紀錄。需保留合法重送、斷線重連及正常升級。

這兩個問題位於共用流程，不能只核准某一個二轉職業就避開。

## 未驗證事項與剩餘開放條件

1. 84 個主動技能的實際施放、命中／傷害、治療、召喚、異常狀態與冷卻，尚未逐項完成瀏覽器戰鬥驗收；天賦的裝備／盾牌限制及各種交互作用也未完整實測。
2. 42 專精的完整實戰、長局效能與強度平衡尚未驗證。數量與建構測試不構成「職業平衡已完善」。
3. 需要補完實際使用者流程：一轉達門檻 → 城堡勝利 → 二轉 → 專精／天賦 → 局內選技能 → 戰鬥 → 結算 → 重登入保存，以及失敗／斷線／重送情況。
4. [DEVELOPMENT.md:20](../../DEVELOPMENT.md#L20) 的巫師戰鬥結果屬上游歷史證據，本次沒有冒充重新完成。塔、多人、跨裝備組合亦不在本次通過範圍。

建議順序：先修兩項 P1 並補負向回歸，再完成上述戰鬥與保存驗收；驗收完成前只保留明確標示的受邀測試用途，不將全部二轉標為正式可用。

## 測試隔離與重現

本次使用 Windows 原生 Node 24.19.0、Python 3.13.17；正式服務 8787／DB 55433 持續運行。HTTP 稽核只在 loopback 8897 與 QA PostgreSQL 55432、`coffee_access_qa` 執行。腳本先檢查資料庫名稱與埠，建立獨立遊戲／入口帳號，經實際入口 middleware、HTTP API、PostgreSQL 與原生 Node 規則處理。

[audit-second-job-readiness.py](../../scripts/audit-second-job-readiness.py) 依賴既有 QA starter 角色 `qa_play2026` 與忽略的 QA DSN 檔，不會自動安裝或啟動 QA PostgreSQL。先確認 QA cluster 已啟動且 8897 空閒，再從專案根目錄執行：

```powershell
& '.\var\runtime\node-v24.19.0-win-x64\node.exe' scripts/test-second-job-rules.mjs
& '.\var\runtime\python\python.exe' scripts/audit-second-job-readiness.py
```

稽核工具成功執行不代表可開放；請讀輸出的 `readiness`，本次為 `blocked`。HTTP 證據中 `persisted` 是保存後重新 GET 的實際結果。稽核自建帳號與其副本／收據／遷移資料已依精確 ID 清除，原有 QA 帳號集合保留。沒有讀取或修改正式玩家存檔。

收尾已停止本次 QA HTTP 與 QA PostgreSQL。正式 `YaoROPrivateService` 仍為 Running／Automatic，loopback 登入頁回覆 HTTP 200。報告來源連結與 JSON 證據一致性檢查通過。
