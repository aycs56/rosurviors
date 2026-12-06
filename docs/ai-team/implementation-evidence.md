# 私人入口與原生服務驗證紀錄

## R53 二轉技能詞條交付（2026-12-04）

12,852池檢查、40,058郵件選項驗證、84組真正裝備抽選與84組伺服器獎勵組合通過；舊局及一轉全裝備固定種子hash保留。61技能在0／9次升級的122組對照均有實際HP傷害增加、重複施放且非目標技能不增傷。14職業真QA郵件／穿戴／保存／防重領及塔新舊600ticks／各20checks／恢復通過。Chromium實際領取+10護甲，+20%騎乘攻擊經精煉為+34%；30.18秒4次施放109次命中、靶HP下降及本地恢復保留加成，JS／HTTP錯誤0。瀏覽器測試實例使用明示QA存活／技能控制並繞過原版自動化trap；正式防作弊未改且無QA hooks。全部61技能數值由原生引擎驗證，未宣稱全職業長局或其他瀏覽器完成。

獨立審查無重要阻擋，另複核普通線上掉落由伺服器產生詞條，舊分頁可接收新二轉詞條；塔使用能力協商保護不同池。正式dump483,128 bytes可讀107行目錄，正常服務重啟及原子同步後健康；HTTPS正常重載／fresh共6次main/shared雜湊一致、no-store、匿名401，正式marker與郵件選項可讀。正式玩家doc沒有測試寫入、機率／XP未變、臨時入口已清理。自有QA帳號清理含工具逾時留下的兩個帳號；其他QA資料保留。完整命令、初期fixture修正、回歸與範圍見[交付帳本](second-affixes.md)及[evidence/second-affixes](evidence/second-affixes)。

## R51 三職業限定裝備交付（2026-12-03）

已補7件專屬武器、9個常駐關卡來源及6件武器外觀來源索引。34實際來源／102單人原生案例、9次原引擎擊殺掉落、多人Need／領取／穿戴保存、34來源PG結算與3劇情獎勵、三職業真browser拾取提示→結算→裝備→重讀通過。RNG與拾取成功使用明示QA控制，不冒稱自然掉率統計或全長通關。原數值／既有池及特殊來源保留；完整重建冪等、獨立複審無阻擋。正式dump231,449 bytes可讀，正常stop/start及四產物原子同步（本輪shared/rules內容改變）後，HTTPS、no-store、匿名401及健康確認；臨時入口清除、未寫正式玩家doc。QA55432已停止，本地提交不推送遠端。[來源矩陣與限制](extended-gear-release.md)、[正式證據](evidence/extended-gear/production.json)。

## R50 三個擴充職業交付（2026-12-03）

槍手、跆拳道、忍者創角與圖書館已開放；落踵改為有效距離天賦，風魔原無效穿透天賦改每點 +8% 傷害並保留全穿透／返回。38 原生戰鬥案例、九分支配點／保存格式、48 舊塔重播 checks、三職 16 技能真 browser 及創角→結算→重載通過。正式 dump 226,741 bytes 可讀，正常 stop/start 後原子同步 main/shared/native；HTTPS 三次 main SHA 一致、shared 一致、no-store／匿名 401／健康通過。新局 extendedTalentRules=1、舊局保留原規則；臨時入口已清，未寫正式玩家 doc。supervisor recovered／1 次恢復、600 秒監測。QA55432 已停止，程式與驗收紀錄在本地 master 整合。[完整驗證界線](extended-jobs-release.md)。

## R49 薰香與多人分配交付（2026-12-03）

已完成並部署權威薰香消耗、共同隱王結果、共享池／兩次Need／Greed／放棄、節慶個人球、重連及離線補發。16項專項PG、13項全關卡、10項機率組隊、3項建置及JS邊界通過；真雙瀏覽器一般／節慶、手機實圖與返回保存通過。保留舊團隊收據，舊分頁新局須更新。審查所見刪角、T3、慢載入、legacy稀有王與排除後個人球皆先重現後修正。正式dump203,680 bytes可讀、正常服務重啟、HTTPS三次SHA一致、no-store／匿名401／schema／健康確認，入口探針已清理，沒有正式玩家doc寫入。[完整界線與證據](run-settlement-repair.md)。

## R48 全關卡結算追加檢查（2026-12-03）

單人13入口已完成隔離來源／PG／真瀏覽器結算驗證與正式部署。包含合法超時、召喚與隱王、卡片／節慶球／蛋、18個劇情職業案例、品質、塔截點／續玩後輸入／收據防重與舊連線隔離。手機12關與塔續玩皆通過，正式備份198,981 bytes且TOC可讀，服務正常重啟，HTTPS三次main SHA相同、no-store、匿名401、tower欄位及健康通過。沒有寫正式玩家doc；入口探針已清理。測試與既有未涵蓋功能見[同一修復紀錄](run-settlement-repair.md)。

## R46–R47 正式交付（2026-12-03）

拾取結算與第三關保存修復已部署。以原函式／真PG先重現kills400、authority403及假空掉落；9項PG、前端恢復測試、9項鄰接Python、機率／進度回歸與10項實際瀏覽器checkpoint通過，手機實圖已檢視。獨立審查發現並修正故事重領與城堡資格；最終複審無阻擋。正式pg_dump與舊產物備份後正常服務重啟，HTTPS三次SHA相同、no-store、匿名401及健康通過。完整原因、命令、初期fixture失敗、驗收界線與證據見[結算修復](run-settlement-repair.md)。本輪僅本地提交，未推送遠端。

2026-12-02；任務 coffee-private-access-20261202。基準／HEAD `d5f62828e0ecf0994a880bba2ffe0443002394e6`，現有 master 工作樹，未建立 worktree。依需求 v5、已確認 V1.1 設計；使用者指示「確認這版繼續實作，但 咖啡 RO 改成 堯 の RO」。原 V1 在 `design/versions/v1/`。

## 完成與證據

| 範圍 | 實際證據 |
| --- | --- |
| 設計 | 22 組模擬互動、9 組畫面尺寸；使用者確認，品牌及原生啟動說明同步 |
| 入口 | 全路由／API／WS 伺服器驗證；Host／Origin、防偽造 forwarded headers、cookie、noindex、限速與撤銷測試 |
| 管理 | 真實 loopback HTTP 管理員登入；launch key + session；CRUD、啟用／停用、搜尋與手機排版；原生 helper 真 DB CRUD 後移除自建驗證帳號 |
| 遊戲 | QA 建立 QaPersist、save 200、進普隆德拉、正常 WS、/api/run 與 /api/env 200、戰鬥；重載後角色選單可見 QaPersist。截圖 `design/evidence/product/` |
| 原生 runtime | Python 3.13.17、PG 18.7、Node 24.19.0、WinSW 2.14.2；正式來源與 SHA256 在 runtime-lock；aiohttp 3.14.5／psycopg 3.3.9 |
| 程序恢復 | 先核對擁有權，再故意中斷本專案 web 子程序，要求立即檢查；狀態 recovered、attempts 1；正式 DB 未刪除 |
| 系統服務 | 使用者第二次管理員安裝 exit 0；Win32_Service=Running/Auto/NT AUTHORITY LocalService；private health=true |
| 正常關閉 | 直接 sc stop，WinSW stoparguments 生效，遊戲8787及DB55433 listener全部關閉；再次 start 後健康 |
| 監測 | 每600秒；RecoveryPolicy最多3次，失敗鎖定不無限重試；測試涵蓋例外／提前成功／後續故障／手動恢復 |
| Caddy | 原持久設定與live相符；原SHA256 ac7b2b012b8a0fcfc1dfb17e32f5e5cc593aa35e55aa8ba2f3c669ed487d7df9；備份、validate、reload通過；新增後原5站路由語意保留 |
| Caddy開機 | 管理員安裝唯讀取得既有task：SYSTEM、enabled true、MSFT_TaskBootTrigger；未修改其他專案排程 |
| 正式HTTPS／WSS | 臨時入口帳號實測登入、Secure/HttpOnly/SameSite cookie、bundle 200、WSS升級；刪除後WS關閉、資源401，臨時帳號及憑證檔已移除。遊戲自身帳號仍獨立驗證 |
| DNS／外網 | 使用者新增A，公共DNS=122.116.101.243；本機HTTPS憑證驗證成功，未登入303至入口；使用者手機關Wi-Fi確認登入頁且無憑證警告 |

## 自動化測試

以專案 Python 3.13.17 執行，QA DB 名稱 `coffee_access_qa`，未指向正式 DB：

| 測試 | 數量／結果 |
| --- | --- |
| test-access.py | 5 通過 |
| test-access-http.py | 10 通過 |
| test-access-admin.py | 4 通過 |
| test-client-deployment.py | 2 通過 |
| test-starter-projection.py | 3 通過 |
| test-trade-projection.py | 3 通過 |
| test-service-monitor.py | 4 通過 |
| test-native-service.py | 3 通過 |

共34項通過。HTTP debug slow-callback訊息與撤銷前未送tower hello的日誌不是測試失敗。需要Docker的歷史transfer/equipment測試未跑，不以這些測試替代所有玩法驗收。

## 發現、修正與審查

- 實際遊戲首次保存被403拒絕：共用新手盾／衣服沒有jobs欄位，舊投影驗證排除；修正共用裝備判定並保留角色歸屬、職業、等級限制，3項回歸通過。
- 唯讀審查發現 malformed normal WS 可能漏清理、QA factory在名稱守門前建schema；均修正並測試。
- 原生審查發現WinSW參數相加、LocalService讀不到使用者Node、初始化中斷跳步、Windows日誌handle阻擋輪替；4項已修正，重審無新blocker。
- 實際第一次管理員安裝停在ACL：數值SID須加星號；以自有暫存檔實測正確語法、加安裝日誌後，使用者第二次安裝成功。
- UI自動化失敗曾來自尚在載入即斷言，以及測試工具把fragment誤加key=；修正測試順序／URL，沒有以改產品遮掩測試錯誤。

## 安全與驗證界線

正式密碼只保留scrypt雜湊，不寫前端／文件／Git。管理員檔ACL僅使用者／SYSTEM／Administrators；runtime私密值額外給LocalService只讀。公開服務不提供管理頁或helper。正式服務與QA資料分開，測試帳號只用於驗收。

尚未實測整機重新開機或關機、登入畫面當下連線、長時間負載、全玩法／塔結算／搬家匯入、完整素材授權。web工具外部抓取未成功，故外網成功證據明確記為使用者手機回報，不冒充自動探測。Git作者未設定，未提交／推送；工作樹成果保留。

最後靜態檢查保留原版產生物CRLF，使用 `git -c core.whitespace=cr-at-eol diff --check`；未改成整份壓縮JS重寫。Caddy原五站有效路由一致。UI最終來源及尺寸證據在 `design/evidence/v1.1-results.json`。

收尾：QA browser harness（8896／8897）、設計預覽（8898）、風格庫（8899）與QA PostgreSQL（55432）已停止，查核只剩正式8787／55433 listener。測試資料保留在忽略的var/qa-*，未刪除正式資料。最終唯讀審查無阻擋交付項目，11份Markdown來源連結皆存在。

## v6／V1.2 記住帳號密碼追加驗收

使用者已確認V1.2後才接入產品。玩家與管理員登入新增預設不勾選的記住帳密選項。網站只存username／enabled，登入成功後將同一次送出的密碼交給PasswordCredential/store。silent get只填欄位，不自動登入。管理端改用固定127.0.0.1:8790並SO_EXCLUSIVEADDRUSE排他綁定；正式CLI已實測啟動在該loopback來源。

新增Node驗證11種隱私／回填／競態／不支援／拒絕／逾時情況通過；管理HTTP增加第二listener不能重用埠，現在5項通過（原34項Python總數增加為35）。實際HTTPS玩家登入失敗不保存、成功只存帳號偏好、再次開啟回填、取消清除；QA管理登入／登出清空當前密碼／重開回填通過，手機無水平溢位及pageerror。憑證提供者使用test double，不冒充OS密碼管理員實際跨重啟驗收。

唯讀審查發現送出途中修改密碼、初始化前已有其他帳號、Windows埠重用三項P2；新增回歸先重現失敗，再修正並通過。最終重審無剩餘阻擋問題。產品與canonical CSS一致，對照圖片及來源雜湊在design/evidence/v1.2-results.json。設計來源保留V1、V1.1及目前V1.2，未超過三版。

## R18：密碼8–128字元

依使用者明確指示同步新增帳號的前後端、HTML限制／提示、canonical設計與文件；共用驗證的setup-admin提示亦一致，未執行設定或重設管理員。新增邊界測試先重現8字元拒絕，再修正；CredentialTests 4項通過。透過實際後台UI與原生helper建立一次性8／128字元密碼帳號，正式HTTPS登入均200；7／129字元拒絕。臨時帳號已依測試名單精確移除，沒有操作其他帳號。證據及雜湊見design/evidence/password-length-results.json，截圖見design/evidence/product/password-length-8-128.png。

## 二轉開放檢查：2026-12-02

本次為可開放性稽核，沒有產品修正。14 職業／42 專精／1,050 圖示／84 技能建構與原生城堡結算通過；既有二轉 HTTP 合約 6 項通過。新增 5 個負向／對照案例中，無副本轉職遭 400 拒絕；另 4 個案例暴露門檻／權威驗證缺口，詳見 [報告](second-job-readiness.md) 與 [HTTP 保存後讀回證據](evidence/second-job-http-audit.json)。這次結果是「正式開放未通過」，不能沿用私人入口審查的無阻擋結論到遊戲二轉系統。

獨立唯讀審查同樣確認角色／勝利證據及職業經驗驗算缺口；未確認其他技能空殼或被動接線缺陷，但未完成全技能實戰、平衡、塔／多人驗收。QA 專用 55432／8897，自建帳號按 ID 清除並核對原 QA 帳號集合不變。正式服務與資料未修改。

## R19–R20：多人與卡普拉修復

已完成並部署至正式 Windows 服務。新增 SocialHub；修正 lobbies 的 client header 契約、頻道 tuples、玩家與隊伍同步、runWelcome／同房 relay、取消清理與主機交接；卡普拉回覆改為有 slot 的非空項目，保留現有資料。

14 項 HTTP／WS／DB 合約、1 項取消競態、10 項入口保護共25項通過；實際雙瀏覽器組隊與共同進退場、三欄預設操作、卸裝後套用保存、整頁刷新／退出再登入讀回。正式 HTTPS/WSS 已另測雙玩家互見、邀請、同房 relay、host 交接、預設讀寫隔離；fixture 按 ID 刪除。獨立審查未留本次阻擋。

完整失敗／修訂／驗收、已知邊界與證據來源集中在 [多人與卡普拉修復](social-presets-repair.md)。單次初始化 save403 未定位與既有 logout400 另列，不擴張為全遊戲驗收。未改動已確認介面、Caddy、玩家資料或二轉規則。

## R21–R23：2026-12-03圖示與二轉配點

寶箱及塔強化缺圖同源於32個runitems動態路徑未收錄；補齊原站PNG、鎖定大小與SHA256，2項鏡像／實檔回歸通過。實際寶箱持有列及選項10圖、塔20圖、全部32解碼與正式HTTPS精確雜湊通過。成就圓圈是完成標記，未改造為圖片。詳見 [圖示證據](chest-assets-repair.md)。

二轉真實解鎖原本存在，保留其條件；新增一轉／新角色外職天賦與spec拒絕。原騎士／十字軍騎兵容量不足5與20，修正共用門檻2與19；全42專精合法配50、原生保存validator、8路線完整退點通過。42根節點／繼承／超rank／專精邊界及原14職業／1,050圖示／84技能建構回歸通過；另3部署生成、3新手投影、三bundle語法檢查通過。

QA14個合法舊promotion經登入遷移，真實巫師選專精及學習後save200，DB與全新瀏覽器登入皆保留1/1；一轉UI仍二轉鎖定。圖書館三個相關區塊dev標記／警告為0。模擬頁保留原加減點、預算、前置、互斥、重置；正式頁正常重載／新手機context可用、各108圖解碼，四個變更HTML／JS與本地SHA256一致，入口及noindex/no-store生效。詳見 [配點證據與限制](second-job-talents.md)。

唯讀重審未見本次新增阻擋；沒有以此解除前次兩項P1或宣稱戰鬥平衡驗收。正式靜態／原生產物已部署，沒有重啟服務或修改玩家存檔。正式臨時入口、兩個QA遊戲帳號及其關聯資料精確清除；原兩個QA fixture與原入口保留，QA8897／55432停止、正式healthy。測試／來源雜湊登錄artifacts.json，本地作者未設定，無commit／push。

## R24／LOAD01：前台遊戲載入

使用者提供啟動失敗截圖；服務healthy，正常新頁可成功，但單一圖片503注入可重現相同失敗。原初次2,353個工作全部啟動、沒有單項重試；原版測試4/6失敗。改為原RA佇列8個工作、暫時錯誤最多3次、JSON查HTTP，永久／權限／未知事件保持失敗，終止後不再領新工作。最終7項資產載入、3項生成及二轉depth／unlock通過。

正式一個圖片503與一個JSON502各2次請求自動恢復；自有測試帳號註冊、建立角色、進城及戰鬥／結算可用。去掉攔截後一般重載保留登入、HTTP/pageerror均0，重新進城；正式shared hash與本地相同，試配騎士3點正常。獨立審查無阻擋，兩項測試補強已採用。

詳見 [載入修復與界線](game-loading-repair.md)。臨時正式入口／遊戲帳號及其關聯行已精確刪除，其他玩家未寫入，瀏覽器關閉、正式服務未重啟。原始上游502與Windows PG487的確切因果未獨立定位；本次不是全網路／主機根治宣告。
# MAIL01 設計階段（2026-12-03）

v11 範圍已確認；新可視 V1.3 尚待使用者確認。新增 docs/ai-team/design/mail-admin.{html,css,js}、Preview-Mail-Admin.bat，47 項設計互動與尺寸檢查通過，page errors 0；證據在[歷史 qa.json](https://github.com/aycs56/rosurviors/blob/cc60241d9771638017083b7cd8ebf70ab4d7db97/docs/ai-team/design/evidence/mail-v1.3/qa.json)與同目錄截圖。此階段只改 docs／功能主檔／工作規範，正式後台與遊戲程式、DB、憑證未更動。模擬寄信／管理員不產生網路或持久寫入。

實際來源：standalone.py:241 空信箱；scripts/access_admin.py 單一憑證與單一 session；原 main 的 E9／M9 提供 mailbox 顯示與附件契約，qB 送 /api/op op=mail。後續須實作實際交易、唯一領取、身分與管理員保護，不能將此設計證據當產品驗收。臨時只讀 Node 查目錄程序已停止，Playwright QA 瀏覽器在設計收尾關閉；無新 HTTP 預覽常駐。既有 Git 作者缺失未解除，不偽造提交。

## MAIL01／R32 產品證據（2026-12-03）
5個管理員資料層＋7個HTTP＋6個真實QA PostgreSQL＋3個生成測試＋native附件規則通過。原生規則含1204項目錄、5類附件、唯一gear uid、原存檔欄位／寵物保留及容量拒絕。瀏覽器真實操作見 evidence/mail-admin；丟失寄送回應重試同token、過期草稿返回、已領取與DB素材5／兩件新長劍、原3件初始裝備與1角色保留。正式HTTPS登入200、遊戲HTML200；管理員匿名API401；正式郵件0，沒有寄給真實玩家。前台登入4個X／Discord元素均hidden。UI disabled及hover修正、6.05:1對比另記mail-ui-review.md。


## v12.2 最終交付（2026-12-03）

R35–R40 與詞條追加範圍已完成並部署至既有 Windows 原生服務。後台沿用已核准設計，附件表頭水平／垂直置中；數量、品質及精煉同列。詞條可選合法種類或保留隨機，數值依原遊戲規則；預覽固定每件結果，玩家領取不重抽。49 件扭蛋外觀可選，重複轉原池碎片。69 項機率支援實際百分比、逐外觀權重、單項還原、完整驗證、版本衝突與原子稽核；正式設定仍為版本 0 原預設。

隔離驗收包含：24項元件檢查、21項管理後台真API檢查、23項玩家實際UI旅程；玩家經私人入口及遊戲登入、建角進城、步行至郵差、開信領取兩件傳說+10指定詞條裝備及外觀，存檔讀回與防重領通過。這些是不同層級的檢查，不相加為一個測試總數。

組隊9個HTTP/WS測試方法及7個真產物恢復情境通過：同場快照、延後開局、跨帳號／角色／關卡拒絕、單次票、踢人／離隊撤銷、開局回應丟失且尚無世界快照時找回原run。塔另有1個真HTTP/WS/PG測試及1個worker重播測試：重傳30ticks、修改設定、重建應用、resume原run仍保留原快照，輸入去重且能繼續保存。塔原本固定的點數／樓層獎勵不改為一般掉寶。既有social/presets14項、取消清理1項、管理HTTP7項、管理員資料5項、生成回歸3項通過。獨立審查的持久撤銷及無世界快照恢復問題皆已修復，沒有本輪已知阻擋P1/P2。

正式部署前完成可列讀的PostgreSQL備份及舊產物備份：`var/backups/before-probability-affixes-20261203-104523/`。沿用已授予的服務啟停權限正常重啟，未提權或改其他站台；服務健康、600秒監測、最多3次恢復維持。HTTPS四個遊戲檔案SHA256與本機相同，原生引擎SHA256與完成玩家UI驗收的staging相同。正式未寄測試信，臨時驗證入口已刪除。使用者重開`Manage-Access.bat`可使用新版後台；舊遊戲分頁以Ctrl+F5更新。

證據：[核心規則](evidence/probability-mail-core.json)、[管理API與玩家UI](evidence/admin-v14-integration/checks.json)、[正式部署](evidence/admin-v14-integration/production-checks.json)。當前來源雜湊記錄在同目錄source-hashes.json；舊設計及歷史驗收保留各自來源，未挪用成新驗收。

限制：沒有實測整機重新開機、其他瀏覽器引擎、大量玩家／長局負載、塔suspend/cut清單介面，也不解決先前另列的二轉平衡與既有P1。完整塔重播本輪以30+1ticks驗證，不能據此聲稱任意長局完全驗收。


2026-12-03 R41交付：郵件附件已加入卡普拉點數（每位1–999,999,999整數點）。既有W2分類／同列表格、W4預覽、H紀錄和玩家郵差支援點數；可單獨或與裝備／外觀混合，領取時累加帳號kafra且防重領。新含KP信標記mail.v3，使不支援KP的舊引擎拒絕領取而非漏發；新引擎仍讀既有mail.v2及舊entries信。沒有修改遊戲機率、增加新頁面或變動原遊戲UI。

R41最終驗收：隔離PostgreSQL10項、實際瀏覽器28項及獨立邊界29項通過；無本輪P1/P2。實際玩家領取12,345KP、與傳說+10裝備／外觀混合、重新讀回及重複領取不加點已驗證；零數量有畫面驗證。新v3快照、v2相容已交叉審查。正式以已驗staging原生引擎原子替換，SHA相同，無需服務重啟且健康；未寄正式測試信。初次v3瀏覽器複驗遇測試雙重關閉提示競態，已修test-only並通過原旅程。證據：docs/ai-team/evidence/mail-kafra/{checks.json,production.json,source-hashes.json}。其他瀏覽器及壓力測試未執行。


## R42–R43 正式交付（2026-12-03）
來源提交 `ab35873`，正式已部署同一份 QA 驗證產物。技能卡片的目標數加成上限改為 +15（基礎 1 時僅計卡片可達 16），涵蓋原本個別較低上限；投射物、脈衝與連擊數規則不變。新副本帶有 `targetCardCap:15`，舊副本保留原規則以維持重播及恢復相容。

管理後台新增「基礎經驗值」：Base／Job 分別 0–100 倍、最多三位小數、各自預設 1 倍與還原、儲存確認、版本衝突保留草稿及稽核。每場開始時固定設定，進行中及恢復場次不追隨後續更改；只影響永久角色／職業經驗的結算，不改局內抽卡升級及塔原本無此獎勵的規則。正式讀回版本 0、Base=1、Job=1；既有 69 項機率設定版本 1 保留。

驗證：59 種技能共 885 次目標卡升級至 +15；33,600 次舊版卡片抽取序列逐筆相同；7 組獨立經驗倍率、5 項經驗資料層測試、既有機率／連線副本／塔重播／生成回歸通過。真瀏覽器 15 項檢查涵蓋桌機及手機、設定保存／還原／衝突、越權拒絕、新副本規則與玩家保存。以自有隔離玩家的真實新副本 checkpoint，準備原始 100／200 經驗，再經遊戲恢復結算畫面實際領取：2 倍 Base／3 倍 Job 顯示且伺服器保存為 200／600。這是固定資料的恢復結算驗證；三次一般戰鬥嘗試皆 3 秒死亡、0 擊殺，其原因未查明，故未完成「非零擊殺→一般結算」端到端驗收，不宣稱已驗證戰鬥平衡或存活。

獨立審查發現舊塔重播相容問題，已依每場固定上限修正；複核無新 P1/P2。完整限制見 [checks.json](evidence/progression/checks.json)，真實 UI 結果見 [ui-checks.json](evidence/progression/ui-checks.json)。

部署前備份 `var/backups/before-progression-20261203/coffee.dump` 及舊產物；正常停止／啟動本專案 Windows 服務，監測回報 healthy、600 秒、0 次重試。管理後台已重新啟動。正式 HTTPS 的兩個遊戲 bundle 與本機、QA 產物 SHA256 相同，原生引擎亦相同；匿名遊戲資產回覆 401，登入頁保留 noindex。只建立並清除自有臨時入口驗證帳號，未修改正式玩家存檔、寄信或更動正式倍率。詳見 [production.json](evidence/progression/production.json) 與 [來源雜湊](evidence/progression/source-hashes.json)。玩家請用 Ctrl+F5 載入新版本，再開始新一局；舊分頁不會自動換成新程式。


## R44 後台重複啟動修復（2026-12-03）
修復 Manage-Access.bat 在本專案後台已執行時只回報8790占用的問題：現在驗證既有後台後重新開啟原管理頁面，仍須管理員登入。使用當前使用者LOCALAPPDATA/YaoRO的每專案啟動狀態；HTTP只走固定loopback，不轉向、不經proxy、不傳明文key。nonce配合request／response兩種HMAC證明listener持有授權，避免其他程式冒充管理頁面。正常離開先清除自身狀態再釋放port；遺失／過期／損毀狀態及外來listener不會自動終止任何程序。
11項隔離真HTTP測試通過，包含原重複啟動重現、首次啟停、身分冒充200與轉向拒絕、登入／越權／撤銷／主要帳號保護。獨立審查P2「固定成功回覆可被冒充」已修復，複核無其他P1/P2。只更新已核對來源的本機後台；實際cmd執行Manage-Access.bat回傳0並開啟頁面，同一listener保持、未登入API仍401。遊戲未重啟，supervisor保持32724且健康，未碰玩家資料／倍率。原設計未更動。證據：[admin-launch.json](evidence/admin-launch.json)。


## R45 郵件物品圖片說明（2026-12-03）
已實作並部署。W2候選與已選附件圖片支援Hover、鍵盤聚焦與觸控；顯示名稱、用途／部位／職業／插槽、實際能力與未定事項。候選裝備是普通+0／Tier1；已選裝備依品質、精煉和指定詞條，技能詞條呈現實際可能範圍，未選詞條明標尚未抽定。卡片、寶石、寵物、素材、外觀及KP皆有相應說明。數值直接使用原生kn、Ri、wn、yi、gu與本遊戲卡片定義，未使用manifest原RO攻擊力／卡片敘述；例如波利卡片為+3%迴避、+2%爆擊。

資料驗證：1,254項逐一查詢、11種無效輸入拒絕、禁用Math.random仍可查詢；品質精煉與指定詞條測試通過。既有mail規則回歸含49外觀／固定附件／舊信及玩家renderer通過。管理HTTP11項回歸通過。真實瀏覽器21項檢查通過，含管理員登入、懸停、焦點、Esc、手機點按與第二次點按關閉、彈出層不被modal裁切、品質精煉更新、隨機詞條說明、錯誤重試、過期非同步回覆、關閉撰信、canonical比對及零JS錯誤。QA使用真AdminServer、MailStore與staged原生引擎，測試帳密隔離且不接資料庫；未寄送郵件。

驗證修正：測試先展開既有詞條details才能選詞條；手機左右空間不足時初版提示會遮住圖片，已改在上／下可用空間定位並重驗第二次點按；只做1次有證據的定位修整。UI/UX依impeccable／Taste及speak-human-tw檢查清晰度、焦點、文字與既有Glassmorphism；canonical圖片對齊實際素材、詞條範例直接保存原生計算結果。獨立審查指出QA靜態host的編碼路徑穿越，已改為解碼後resolve＋允許目錄包含判定，複核無P1/P2；另比對65種canonical指定詞條配置一致。

正式只原子替換native-engine並重新啟動本機管理後台，遊戲browser bundles完全不變，遊戲服務／監測未重啟且健康。備份var/backups/before-mail-tooltip-20261203/native-engine.mjs。正式新JS/CSS雜湊匹配、匿名查詢401、原生卡片數值讀回通過；未改玩家存檔、遊戲機率或經驗倍率。證據：[browser checks](evidence/mail-tooltip/checks.json)、[production](evidence/mail-tooltip/production.json)、[source hashes](evidence/mail-tooltip/source-hashes.json)。範圍限制：只驗現有Chromium桌面／觸控模擬，未驗其他瀏覽器；本輪未重跑寄信／領取流程，既有獎勵編譯規則回歸已通過。


## R52 五職業、全關卡及二轉（2026-12-03）

已修復、驗收並部署。槍手／跆拳道／忍者及拳聖／悟靈士的 10 個一般／節慶關卡各逐幀通關，加隱王及 T3 共 60 場，真 PG 保存／重試／再開局均通過；保存 100 件裝備。真瀏覽器主矩陣 56 入口，加第二轉職分支、兩職塔與兩技能場景共 61 旅程；包含七次完整劇情與 12 新技能畫面。修正滿月踢額外次數、新月踢兩範圍節點、艾斯敦範圍缺效，以 secondTalentRules=1 保留舊局重播；28 技能、150 合法配點、兩轉繼承 50 點及獨立複審通過。槍手／忍者未新增二轉或塔資格。正式 HTTPS 雜湊／健康、備份及入口清理通過，QA55432 停止。長流程使用合法高階 QA 裝備、生存及定位輔助；未混稱玩家存活率、平衡、所有塔樓層或 Safari 實機全驗。既有二轉 P1 保持列管。[完整證據與界線](extended-stage-readiness.md)。
