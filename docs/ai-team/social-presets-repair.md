# 多人與卡普拉修復紀錄

日期：2026-12-02（Asia/Taipei）。沿用保存客戶端 build 9742f92f6、現有原生服務與遊戲介面；不新增設計稿或更改視覺。範圍為使用者回報的玩家連線／組隊及卡普拉預設載入。

## 初始重現與定位

- MP01：大廳回覆缺少 up/state，客戶端判為沒有可選伺服器；channels 應為 [id,count] tuples 卻收到 objects；socket 永遠回 players:[]，沒有組隊或 runWelcome。初始 HTTP/WS 測試重現上述失敗，partyAsk/runWelcome 逾時。來源 client/build/main-BhDiOjbR.js:1082、1093、5140 與 standalone.py 原 socket。
- KP01：GET presets 回傳 10 個包含 null 的元素，已保存項目也缺 slot；client w9 對每個元素讀 v.slot，因此無法正確載入。測試先重現空清單與保存後讀回失敗；修為 sparse records，不變更既有 DB 槽位或刪除玩家資料。畫面實際只有 3 槽，API 保留既有 10 槽格式相容性。

## 實作與嘗試紀錄

KP01 第一次修正後，空清單、保存、重開、改名、清空與帳號隔離測試通過。MP01 新增 app-scoped SocialHub，沿用原 v16 client 協定，處理廣場、頻道、隊伍、出發、房間、host-only relay 與重連。

MP01 首輪發現 host 斷線後 request cancellation 中斷 runLeave 之後的選主機流程；觀測 peers 僅剩新玩家但 host 仍指舊玩家。將 detach 放入有強參照的獨立 task/shield，並先更新狀態再通知；原失敗案例通過。

獨立審查補充 MP02 踢出仍在戰鬥的 host 未撤銷 socket、MP03 同模式連線替換競態、MP04 悄悄話回聲誤指自己。均增加回歸先重現再修正：離隊撤銷 room peer並選主機、每會員 registration lock、分別標記 out 與收件者。三個原重現通過。

## MP02 取消清理的停止與修訂

後續審查在 MP02 新增的直接 await detach 發現同類 request cancellation：三人隊長離隊若中斷，可留下 party leader 指向已移除會員、未送 runHost、未關舊 socket。這是新修影響另一個生命週期情況；該清理修復暫停並由 PM/工程/QA 重新檢視，其他獨立的畫面驗收持續。

替代方案比較：只保護單一 detach 仍不能保證後續關閉／隊伍交接；改成全域鎖會阻塞不相干隊伍。採用與既有斷線清理一致的獨立 task，保護整段離隊狀態轉移並避免同會員重複離隊，保留精確 socket identity guard。屬非視覺狀態修復，不需新 UI。一次有界修復的驗收為 test-social-lifecycle.py 的精確取消點，以及既有踢人／選主機／重連測試。二轉權威驗證 P1 保持另列，不把 relay 當成伺服器重算戰鬥。

## 最後契約修正與回歸

實際 UI 證實 client 的 e$ 使用 fetch(`${VC()}lobbies`) 而不帶遊戲 x-session；只修 up/state 仍會收到 401。新增入口 cookie／無 x-session 的回歸先重現 401，再將人口摘要移至遊戲 authenticate 之前。AccessGate 仍保護路由，無入口 cookie 回 401；沒有開放匿名遊戲資源。來源 client/build/main-BhDiOjbR.js:1082、standalone.py:304。

完整批次第一次因測試共用 process-global 登入限速而最後三項收到 429；每個新測試 app 重設該測試程序的限速狀態，並加入 setup 失敗也會執行的 cleanup。未放寬產品限速。修訂後 14 項完整 HTTP／WS／PostgreSQL 合約、1 項精確取消點及 10 項入口保護全部通過；最後唯讀審查確認既有阻擋已解除。

## 已完成驗收與部署

| 範圍 | 實際結果與證據 |
| --- | --- |
| 隔離 QA 雙瀏覽器 | 兩個獨立 context／帳號互見、邀請與接受、共同選關／準備、雙方 /api/run 200，同房 runWelcome／mobs／me 傳遞、返回廣場；[隊伍畫面](evidence/social/party-lobby.png)、[第一輪網路紀錄](evidence/social/browser-initial.json) |
| 卡普拉完整操作 | 三欄保存、關閉重開、改名；卸下武器後套用預設，PUT save 200 並讀回原武器；單獨清空第三欄、保留其餘兩欄；[套用畫面](evidence/social/kafra-applied.png)、[清空畫面](evidence/social/kafra-cleared.png) |
| 最終 UI | 頻道清單人數正常、GET lobbies 200；重新載入整頁及退出遊戲帳號再登入後讀回預設，無 pageerror；[最後紀錄](evidence/social/browser-final.json)、[重新登入畫面](evidence/social/kafra-relogin.png) |
| 自動化 | test-social-presets.py 14、test-social-lifecycle.py 1、test-access-http.py 10，共 25 PASS；[摘要與來源雜湊](evidence/social/verification.json) |
| 正式部署 | 既有系統服務正常停啟後 healthy=true，Running／Auto／LocalService；600 秒與最多 3 次恢復設定沿用。正式 DB／玩家存檔／既有 Caddy 未重設 |
| 正式 HTTPS／WSS | 經自訂網域與既有 Caddy 實測入口驗證、無遊戲 header 清單、雙玩家互見／組隊／同房 relay、host 交接、預設保存／讀回／清空／帳號隔離；[正式 smoke](evidence/social/live-smoke.json)。這是主機經 HTTPS/WSS 的測試，不冒充兩支手機外網實測 |

新增 social.py 為執行依賴，Dockerfile 已納入 COPY。Windows 原生部署已實跑；Docker build 未執行。保留本次修前 standalone.py 於 Git 忽略的 var/private/social-rollback-standalone.py，沒有憑證進 Git。

QA 瀏覽器與 8897 harness 已關閉；依當次 ID 移除臨時遊戲與入口帳號，沒有清除原 QA fixture 或正式玩家。測試截圖與 JSON 為同一批 social 驗收，不建立多份最新版；原有設計來源沒有改動。

## 驗證邊界與另列觀測

目前為單一託管大廳（阿斯嘉特），頻道分流；組隊狀態保留於服務記憶體，服務重啟後需重新組隊。戰鬥仍由客戶端 host 模擬，後端 relay 不代表伺服器重算戰鬥。此次驗證連線及短局雙人進退場，未驗完整長局掉落／MVP／全職業平衡或持久好友、交易；二轉兩項 P1 仍見原稽核。

第一輪第二位測試玩家初始化曾有一次 PUT save 403，未捕獲原始 body，無法判定原因；其後重新登入及裝卸裝備 PUT 200，主持者預設套用亦 200，沒有以放寬存檔權威檢查掩蓋該觀測。最終 UI「離開」有既有 POST logout 400（空 request body 與 API JSON 解析契約），畫面本地離開後新的 login 200 並讀回預設；不能把此流程標成遊戲 session 撤銷已驗收。上述另列，不宣稱整個遊戲所有 API 已無錯誤。
