# 私人服務策略與平台風險查核

## v4 增補：郵件獎勵與多管理員（2026-12-03）

CEO／PM 由本會話執行，適用已確認需求 v11。四項檢查：受眾仍為主機擁有者、協助營運者及受邀玩家；需求證據是使用者明確要求後台寄信與附件、全體／指定對象、多管理員。策略是補齊既有遊戲信箱，降低人工改存檔的維護成本；不引入外部 Email、收費或公開管理站。

平台來源：`standalone.py:241` 目前空信箱，`scripts/native-api.js` 沒有 mail 領取操作，`scripts/access_admin.py:61` 為單筆管理員設定。主要風險是重複領取、越權領取、群發失誤、停用主要帳號與遷移憑證遺失；以 DB 交易／唯一收據、伺服器身分驗證、發送快照／預覽、固定主要帳號保護及雜湊遷移控制。責任為工程實作、QA 並發／越權／真實流程驗證。

資料／授權範圍沿用 v3：不新增真名或 Email，不新增第三方素材來源；只引用既有圖示及合法遊戲定義。既有遊戲素材授權鏈仍未完整核實，不宣稱經法律審核。此增補不作新的法律解釋或外部散布決策。管理員帳號、郵件、操作紀錄留原本主機；測試不向真實玩家群發。

共同維護期間為 12 個月，規模以小型受邀遊戲為假設，尚無玩家人數／負載承諾。比較：A 擴充既有 Python／PG／原信箱（採用，無新服務，須維護交易與權限測試）；B 另開營運網站（功能可達但增加登入、部署與同步邊界，不採用）；C 直接改玩家 JSON（缺少郵件、領取與紀錄，不滿足需求，排除）。A 在本範圍的預期維護負擔最低；不是零風險或完整負載保證。

PM 判定 v4 對本次為 usable。影響：R25–R28 沿用原信箱與帳號存檔；R29–R30 保護主要管理員、保留既有密碼；R31 以隔離測試及可回復遷移驗收。不存在已完成的寄信或管理員遷移宣稱。

v3 · 2026-12-02（Asia/Taipei）。範圍：需求 v5 的私人入口、本機管理、Windows 原生部署與登入前服務。CEO／PM 判讀在同一會話執行；工程另依 requesting-code-review 使用唯讀代理，不冒充外部法律／商業審核。

## 受眾與需求證據

實際使用者是主機擁有者與自行邀請的玩家。使用者明確要求保留 DNS、限制入口、停用／刪除邀請資格，並透過本機 bat 啟動後登入管理員。價值在於可遊玩且能控制名單，不是對外招募或營收。沒有使用者數、營收或全天候服務承諾。現有 [角色搬家工具](../../scripts/transfer-ui.py) 已提供本機啟動、瀏覽器 UI 與 Docker 執行命令的可重用流程。

## 策略與可持續性

依使用者選擇改採 Windows 原生 Python／PostgreSQL／Node＋WinSW，保留 Caddy／DNS，不新增雲端身分平台或前端框架。runtime 固定來源與雜湊，放專案目錄，避免其他專案終止共用 Python 以及 LocalService 無法讀取使用者套件目錄。此方案省去 BIOS／WSL 前置操作，代價是需維護本機 runtime 與系統服務；服務自動啟動及有限次恢復符合新增需求。遊戲、管理、撤銷、保存及手機外網驗證已執行，詳細界線見實作紀錄。

## 平台主要風險

| 證據與風險 | 影響／處置與責任 |
| --- | --- |
| 本機 SVM 關閉，WSL／Docker 不可用 | 使用者選擇原生方案；不再把 BIOS／Docker 當成必要條件；WinSW 安裝由使用者取得管理員權限 |
| Caddy 已有五個站台 | 覆蓋設定會影響其他服務；Release 定位持久設定並新增單一站台，保留備份與原路由，不透過只有遊戲內容的全量設定覆寫 |
| 入口與資料管理涉及密碼／session | 技術／安全角色使用密碼雜湊、HttpOnly／SameSite cookie、HTTPS、來源檢查、限速與 session 撤銷；管理服務 loopback + 啟動授權，防其他網站對本機管理 API 發送操作 |
| 原版客戶端只允許特定網域，後端以 HTTP 原點比較 | 技術角色使用明確設定的外部 origin，補 API／WS 測試，不信任任意轉送標頭 |
| 主機休眠／重開機、DNS／入站未驗證 | Release 分別驗證重啟與手機外網，未通過不宣稱正式可用；使用者仍選擇現機託管 |
| Glassmorphism 透明度與資訊密度 | UI/UX 使用淺底與深字、18px 以下局部模糊，測試最亮背景、手機、焦點與降低透明度模式；不搬用參考頁的行銷指標 |

## 資料與授權查核邊界

本次不要求 Email、真名或其他個資；入口只需帳號與密碼，資料留在本機資料庫，帳密不寫 Git。現有遊戲程式／素材的完整授權鏈尚未核實：根目錄未找到授權主檔，存在 `client/legal.html` 與 third-party license；不能由 GitHub 可下載推論外部使用或再散布權利。此階段只做新增 UI 設計與技術準備，不增加第三方遊戲素材或宣稱法律審核完成。引用參考頁只提取風格，不複製商標、圖表數據、認證或整頁原碼。新圖示自行繪製，字體使用系統字型。沒有收費、付款、廣告、玩家資料匯入或對外素材再散布的新需求。

## 方案比較

共同期間：未來 12 個月；小型受邀使用，實際人數未知。以下為相對維護負擔，不是工時／價格估算。

| 方案 | 完整需求覆蓋 | 維護與風險 | 決定 |
| --- | --- | --- | --- |
| 現有 Caddy + 遊戲入口驗證 + 獨立本機管理工具 | 保留 DNS、bat 啟動／管理員登入與帳號 CRUD 全數可涵蓋 | 增加入口驗證／本機工具測試；重用既有資料庫與工具模式，無額外常駐身分平台；管理員密碼雜湊留在私密本機設定 | 採用；在可滿足條件的方案中依現有依賴判斷維護負擔最低，仍須實測 |
| Caddy 靜態 Basic Auth | 無直接可用的 HTML 管理後台；操作需改反向代理設定 | 玩家變更名單耦合其他站台 reload，仍得另建工具 | 不採用 |
| Cloudflare Tunnel／Access | 不符合保留原 DNS 與本機帳號後台決定 | 引入外部身分／網域管理 | 使用者已明確排除 |

PM 檢查：v3 對原生部署／開機與監測為 `usable`。系統服務及外網已通過所列驗證；整機重開機與長時間負載仍未實測。後續若更換託管、收費或擴大資料用途，需重新檢查受影響決策。

## 來源（2026-12-02 查核）

- [需求 v4](request-prompt.md)、[主機查核](service-enablement.md)、[standalone.py](../../standalone.py)、[transfer-ui.py](../../scripts/transfer-ui.py)。
- [Caddy HTTPS](https://caddyserver.com/docs/automatic-https)、[Docker Windows](https://docs.docker.com/desktop/setup/install/windows-install/)、[Microsoft WSL](https://learn.microsoft.com/en-us/windows/wsl/install)：部署約束。
- [OWASP session 管理](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html)、[CSRF](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html)：入口與本機 API 的保護依據。
- [使用者指定設計參考](https://uupm.cc/demo/saas-analytics-dashboard)：已在 Chromium 實際檢視淺色背景、白色磨砂表面、藍紫重點色；不將來源宣稱當成本產品能力。
