# R53 二轉技能詞條實作與驗收

**Goal:** 二轉角色可取得並使用自身技能傷害詞條，保存、戰鬥與恢復不因新詞條失敗。
**Architecture:** 保留 reference，透過 prepare-client 的共享規則補丁擴充候選池，以 secondAffixRules=1 固定每場規則。技能加成沿原裝備→loadout→weapon→damageEnemy路徑。
**Tech Stack:** 現有 JavaScript/Node 遊戲引擎、Python/PostgreSQL，無新依賴。
**Spec:** 使用者2026-12-04指示與工作規範R53。現有傳說／聖物槽、10–20%範圍、精煉倍率與技能武器限制不變。一轉角色池不變；二轉角色可抽繼承一轉與自身二轉；無職業的郵件池按裝備相容性納入二轉。
**Design and asset baseline:** 非視覺變更；沿原遊戲裝備提示、技能提示、信箱及管理V1.4.1 W2詞條select與W4預覽，不改版型或素材。
**Acceptance and closeout:** 逐一規則、實際傷害與連續tick；真QA郵件領取／穿戴／重載、瀏覽器戰鬥與塔恢復；獨立審查、正式備份／部署／HTTPS核對；更新主檔、本地提交、清理本輪暫存。

基準：2b28da8。原始工作樹乾淨。未修改AI Skill，無跨模型呼叫或預算更動。

## 計畫

- [x] 抽選與版本：先重現 T1 騎士無 Bowling Bash；擴充共享池並保留舊局固定種子結果。
- [x] 效果與保存：全61二轉傷害技能、升級前後實際命中，以及14職業真PG郵件／穿戴／重讀／防重領通過。
- [x] 真瀏覽器：管理寄信、玩家步行至郵差領取、裝備提示／穿戴、渲染戰鬥與本地續玩通過。
- [x] 獨立唯讀審查無重要阻擋；備份、正常服務重啟、正式HTTPS正常重載及健康驗證完成。
- [x] 證據、功能主檔與產物索引同步；本地 master 收尾提交與暫存處置依收尾紀錄執行。

## 驗證帳本

前輪唯讀檢查：14個二轉、61傷害技能，T1–T3無二轉詞條；306件裝備郵件選項無二轉；合成詞條的loadout／modifier可計算加成。這些不是本輪實戰驗收。

## 最終行為

傳說／聖物原有技能槽現在支援二轉。二轉角色裝備池包含繼承一轉與自身二轉；郵件未指定職業時，按裝備可用職業與武器／盾條件提供二轉選項。Buff／control 不新增傷害詞條；一轉裝備池、品質槽數、10–20%基值及精煉倍率不變。既有裝備及已寄出的固定郵件快照不重抽。新增候選會改變二轉技能槽內的相對抽中比例，未改裝備掉率或品質機率。

`secondAffixRules:1` 隨新局快照保存；缺 marker 的局沿原候選池與 RNG 次序。塔 start／resume 宣告能力；舊分頁仍可開舊池塔局，無能力的客戶端恢復新池塔局會收到現有「新版，請重新載入」提示，拒絕時不更動 epoch。普通線上掉落由伺服器結算詞條，舊分頁拾取只送 unidentified 裝備與計數，不比較前端詞條 RNG；舊版已能讀取全部61種二轉詞條，因此普通局無須塔式協商。

## 驗收結果與證據

| 層級 | 已通過內容 | 證據 |
| --- | --- | --- |
| 規則／抽選 | 12,852職業×裝備×tier池檢查、40,058郵件技能選擇；14職業×3tier×2品質，每組600次真正裝備抽選均涵蓋自身技能；一轉與全部舊局 hash 相同 | [rules](evidence/second-affixes/rules.json)、[原版基線](evidence/second-affixes/baseline.json) |
| 伺服器獎勵 | 84種職業／tier／品質組合，各600件由 nativeTransaction groupGrant 真正生成並保存；全部自身二轉技能可出現 | [rewards](evidence/second-affixes/rewards.json) |
| 實際傷害 | 61技能×0或9次升級，共122組有／無詞條對照；每場至少25秒60Hz、至少2次施放／4次命中；原傷害函式與目標HP下降，毒傷、反擊另走真實觸發；非目標技能不加成 | [combat](evidence/second-affixes/combat.json) |
| PostgreSQL | 14職業真郵件編譯／領取／穿戴／保存／取下重穿／重領不增加，普通新局 marker=1 | [persistence](evidence/second-affixes/persistence.json) |
| 塔協定 | 新／舊兩種真WebSocket局各600ticks、20個hash checks與恢復；舊客戶端恢復新局拒絕且epoch不變 | [tower](evidence/second-affixes/tower.json) |
| Chromium | 真後台選「騎乘攻擊」並寄給唯一QA玩家；玩家領取 +20%／+10護甲，UI及loadout均為+34%，DB保存一致；30.18秒渲染戰鬥4次施放109次命中、靶HP下降，升級／寶箱可繼續，離開再續玩加成仍在；JS與HTTP錯誤0 | [browser](evidence/second-affixes/browser.json)、[穿戴實圖](evidence/second-affixes/player-equipped.png) |
| 獨立審查 | 唯讀 reviewer 複核舊局／一轉全部306裝備、14職業精煉／卸下／重穿／序列化、版本協商與普通結算相容；無Critical／Important問題 | [review](evidence/second-affixes/review.json) |

相鄰回歸已通過：生成3、版本協商3、機率69設定與483非法值／12權重邊界／6扭蛋／6精煉、前端恢復7、多人10非故事關卡共享池、進度59技能／885升級／33,600舊抽選／7XP、塔結算16及機率組隊10個Python方法、既有郵件10個方法。不同層級不相加成一個總數。詳見 [regressions](evidence/second-affixes/regressions.json)。

### 測試控制與未涵蓋範圍

原生戰鬥測試使用固定高HP靶及渲染adapter，沒有替換傷害計算。詞條與技能升級為同一傷害項相加，故9次升級後的相對增幅依 `1 + 0.2 / (1 + upgradeDamage)` 驗證，而非錯誤地要求所有情況都再乘1.2。反擊需實際 hurtPlayer(1)；毒傷觀察真實 poison 設定與HP。

瀏覽器測試僅在 staging 附加QA API、直接啟動已測技能、高HP靶、內建god及傷害觀察器；原版防自動化會在數秒後觸發 springTrap，造成初次QA角色死亡，最終驗收只在測試實例停用該 trap。正式產物重新從來源生成，確認沒有QA API，也沒有修改防作弊。第一次工具逾時造成的自有帳號殘留已按記錄ID／名稱清除。這些是測試工具修正，不冒稱產品修復。

Chromium證明實際介面、渲染戰鬥與續玩；完整61技能數值由原生引擎驗證。未執行所有職業的完整長局／平衡、真實掉率統計、其他瀏覽器與多人壓力。600tick塔驗證不等於塔內自然取得傳說掉落；技能抽選／伺服器獎勵另由上述專項覆蓋。`player-combat.png` 保存的是30秒戰鬥後的寶箱畫面，命中與時間以browser.json為據。

## 正式部署與回復

2026-12-04（Asia/Taipei）正式8787／55433、`https://rosurviors.desktoppetstudio.com` 已完成更新。備份 `var/backups/before-second-affixes-20261204` 保存原三產物、HEAD的兩個Python來源與483,128 bytes正式DB dump，pg_restore可列出107行目錄。經既有 windows-service.py stop/start 正常流程，原子同步已驗 main／shared／native；Python新快照及塔協商隨服務重啟載入。服務健康，監測600秒／最多3次恢復設定不變。

既有Caddy反向代理無本次新增快取，回應no-store；service worker沒有fetch快取。正式同一瀏覽器首次及正常重載、全新context共6次資產核對SHA256相同，沒有cache bust、停用快取或清玩家storage。正式shared動態讀到marker=1及Esma／騎乘攻擊郵件選項，匿名資產401、JS錯誤0；臨時私人入口已清除，沒有建立正式遊戲角色或寄測試信。機率／經驗設定與部署前一致。[正式核對](evidence/second-affixes/production.json)。

回復若必要：經正常stop入口，僅還原本次備份的main/shared/native及tower.py、probability_settings.py，start後按相同HTTPS路徑重驗。不得把正式DB dump覆蓋回玩家資料；若已產生新marker塔局，應保留新版引擎或提供相容讀取，不能用舊引擎硬恢復新池塔局。

## 重跑與收尾

以prepare-client.py輸出隔離 `COFFEE_BUILD_ROOT`，並把 `COFFEE_ENGINE_PATH` 指向該native-engine。依序執行：

```powershell
$env:COFFEE_ENGINE_PATH='D:/coffee-surviors/var/qa-second-affix-build/native-engine.mjs'
$env:QA_AFFIX_MODE='rules'; node scripts/test-second-affixes.mjs
$env:QA_AFFIX_MODE='combat'; node scripts/test-second-affixes.mjs
$env:QA_AFFIX_MODE='rewards'; node scripts/test-second-affixes.mjs
& 'var/runtime/python/python.exe' -X utf8 scripts/test-second-affixes.py SecondAffixTests
& 'var/runtime/python/python.exe' -X utf8 scripts/test-second-affix-version.py
```

PG套件強制檢查 coffee_access_qa:55432；不能改成正式DSN。combat建立後續PG所需fixtures。baseline.json為本輪修改前2b28da8的固定種子結果，不以新版重生覆蓋。瀏覽器fixture走stdin/stdout私人管道，不輸出帳密到紀錄。

正式證據位於 `docs/ai-team/evidence/second-affixes`，來源雜湊見同目錄source-hashes.json。自有瀏覽器／fixture程序、QA帳號與正式入口已清除；QA資料庫在本輪停止。兩個任務scratch與assets junction於證據保留及本地提交後處置，不刪既有素材／其他QA目錄。只在現有master本地提交，無遠端推送；提交與清理結果由本輪交付回覆及Git紀錄提供。
