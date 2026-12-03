# R52：五職業、全關卡與二轉驗收

2026-12-03，基準 `6d9aaf7`。範圍為槍手、跆拳道、忍者的當前關卡與結算，追加拳聖、悟靈士的技能、轉職及轉職後玩法。承接 R46–R51 的保存、多人、開放職業與裝備來源修復；本輪沒有重複補發玩家資產。

## 修正

| 節點 | 原問題 | 新局行為 |
| --- | --- | --- |
| `star_gladiator.1.s1bf` | 滿月踢有 count 加成，Ao 未讀取 | 實際多一輪命中，原傷害加成保留 |
| `star_gladiator.1.s2b3` | 新月踢範圍加成未使用 | 有範圍天賦時產生落點附傷 |
| `star_gladiator.1.s2bf` | 新月踢終極節點的範圍部分無效 | 保留主傷，並對附近敵人附傷 |
| `soul_linker.1.s1bf` | 艾斯敦終極節點的範圍部分無效 | 透過既有 kt 範圍結算命中附近敵人 |

新月踢／艾斯敦的附傷基礎半徑明定為 80 px，再乘角色範圍倍率及 `(1 + skill.area)`；鄰敵承受主傷的 70%，與 kt 原本附傷比例一致。這是本輪補完的具體規則，不宣稱原版已有此半徑。主目標只命中一次，範圍外不命中；沒有正範圍技能修飾時仍為單體，即使全域範圍倍率為 3 也不增加附傷。

以獨立 `secondTalentRules:1` 固定每場規則。缺少此標記的舊局保持舊效果；`extendedTalentRules:1` 與原機率值不變。沒有增加技能升級抽卡種類、改變原選敵距離或給所有基本艾斯敦附傷。修改來源是 `scripts/prepare-extended-jobs.py`、`scripts/probability-rules.js` 與 `probability_settings.py`；原始 `reference/**` 保留。

## 驗收範圍

| 入口 | 驗證方式與資格 |
| --- | --- |
| `prontera`、`sewer`、`sunken`、`byalan`、`payon`、`payon_cave`、`louyang`、`geffen`、`goblin_camp`、`goblin_throne` | 五職業各逐幀跑到原始勝利事件，共 50 場 |
| 洛陽隱王、吉芬 T3 | 五職業各一場，共 10 場；包含召喚物、補血印記及頭目流程 |
| `sunken_story`、`prt_castle` | 真瀏覽器沿原劇情、選獎與結算流程；原三職業各驗兩劇情，跆拳道兩條轉職分別驗證 |
| `endless` | 拳聖／悟靈士資格、真 WS 暫存、恢復、繼續操作、結束保存；保留槍手／忍者尚無二轉而不能進塔的原規則 |

### 完整引擎與真資料庫

`scripts/test-extended-stages.mjs` 以實際地圖碰撞、1/60 秒原 tick、波次、頭目、掉落、原 qw 紀錄跑到勝利，60 場通過。不是跳到時間點或直接設定勝利。使用合法高階 QA 裝備／配點、自動選卡、頭目與機制定位輔助，並在驗證正常扣血後啟用生存保護；不是自然玩家操作、存活率或配裝平衡測試。T3 忍者案例約 8,245 遊戲秒，不能據此聲稱清場效率或難度平衡合理。

Node 僅使用視覺 adapter：空材質、無 GPU 場景、decal handle 與缺少裝飾精靈的 null FX 過濾。保留全部有效 `addFx/update` 傷害、預警與印記回呼。洛陽隱王需實際站上印記消除補血機制；支援怪、跨層傳送及首領定位也列為 QA 輔助。每場原始 killsBy、drops、結束角色文件保存在 [native.json](evidence/extended-stages/native.json)，各職業起始文件保存在 [fixtures.json](evidence/extended-stages/fixtures.json)。已通過案例在同一輸入裝備文件下恢復使用，四項天賦修正另以新版本專項驗證，沒有把舊規則案例改標成新效果證明。

`scripts/test-extended-stages-settlement.py` 將這 60 場原始輸出交給真正 dispatch、原生 ledger 與隔離 PostgreSQL 55432。QA run 開始時間調整為對應加速模擬時間；稀有王透過原 API 授權，只有 QA 稀有分支的抽籤控制為成功，裝備抽選 RNG 不改。60 場保存、重讀、重試同收據不加獎、再開局均通過，共保存 100 件裝備。零裝備場次也是合法結果，不把它們改成保底掉落。[結算證據](evidence/extended-stages/settlement.json)。

### 技能、配點與轉職

28 個案例涵蓋兩職普攻及 12 項新技能，各測原級與 9 次合法升級。測試無目標不消耗施放、真傷害／冷卻及 Union、Kaizel、Kaahi、Kaupe 支援效果；無 God 的技能場使用不主動攻擊的 Pupa 靶。另驗四個缺效節點及距離邊界。

150 份合法配置逐一把各天賦節點配至滿級，遵守 Job 50 點數、層級、前置及 a／b 路徑互斥，保存後重讀一致。這是「每節點各自可配到」而非 150 節點同時生效，也不是每一被動效果的數值平衡認證。兩次原 `Ew → qw → io → Wc → Fu` 轉職後實際序列化職業正確、Job 1／EXP 0、原跆拳道 50 點天賦保留、塔資格成立。[技能與轉職證據](evidence/extended-stages/second-skills.json)。

獨立唯讀審查對新隔離版本重跑 28 技能、150 配置及兩轉；14 組技能／普攻升級欄位與固定種子連 9 張升級完全不變。兩種舊快照、共 8 組完整效果／checkpoint/hash 與基準逐筆相同。附傷 raw ratio 恰為 0.7；主目標沒有重擊。[獨立審查記錄](evidence/extended-stages/independent-review.json)。

### 真瀏覽器

全部通過：主矩陣 56 個入口（前三職業各 12、兩二轉各 10），另一次跆拳道轉悟靈士、兩職塔旅程、兩個技能畫面場景，共 61 個旅程。七次完整劇情含兩種王城轉職；12 項新技能均有真實畫面、施放與傷害／增益讀值。塔經真正 WS 保存、恢復、操作及結束收據，兩職均收到保存確認。每輪保存後可讀回、沒有未完成戰利品，頁面重載保留角色。最終沒有 JS、API HTTP 或素材 HTTP 錯誤。

證據：[主矩陣](evidence/extended-stages/browser.json)、[悟靈士轉職](evidence/extended-stages/browser-soul_linker.json)、[塔](evidence/extended-stages/browser-tower.json)、[12 技能畫面](evidence/extended-stages/browser-skills.json)。人工檢視沉船獎勵、原野戰鬥、兩職技能及悟靈士轉職後結算截圖；既有王城結算標題顯示本場起始職業，保存角色已是選定二轉且 Job 1。

QA 使用自有帳號與準備好的等級、裝備及前置進度。一般關卡是實際初期戰鬥加明確勝利 checkpoint，完整逐幀通關由上述 native 測試負責。劇情使用原對話、等待、移動、NPC 戰鬥、頭目與選單，僅加速 tick、對話前進及定位，沒有直接呼叫結局或偽造轉職。這些是 Chromium 390×844 視窗，沒有當作實體 iPhone Safari 驗證。

測試程式修正包含：空的 NativeAvatar 視覺子節點、Node 缺少裝飾 FX、強敵需處理支援怪／隱王印記、劇情拾取選單鍵盤操作、沉船傳送入口定位、恢復已通關 QA 文件的已領劇情武器標記、王座 checkpoint 清除已生成首領及點擊原「待續」通知。歷史失敗圖與報告留作追溯，最終以成功 JSON 為準。重載期間的 ERR_ABORTED 與切換內容時取消素材需與 HTTP 錯誤區分；API／素材 HTTP 400+ 與 JS error 仍使驗收失敗。

## 部署與界線

正式部署前已備份 `var/backups/before-extended-stages-20261203`：原四個產物、舊 `probability_settings.py`、基準 HEAD 及 239,213 bytes 正式 DB dump；`pg_restore --list` 可讀。備份先前的 pg_dump 連線嘗試失敗，已以正式 PostgreSQL 工具與分欄環境參數完成，沒有把空檔當有效備份。

已正常 stop/start 正式服務並原子替換驗證過的 shared，載入新版 Python 快照。main／native／rules 內容保持；正式 shared SHA256 為 `e82fa0c1744e1a8f2e7b78395d049c70c63d1ebd30c09ec4cbee3c88cbac892d`，與獨立審查及 QA 完全一致。正式 HTTPS 同 session 兩次及新 session、no-store、shared／rules 雜湊、匿名資產 401、noindex、snapshot 標記與健康檢查通過。臨時入口已刪，沒有正式遊戲帳號寫入。[正式證據](evidence/extended-stages/production.json)。

正式原生／shared 再驗舊規則雜湊及新 28 技能、150 配置、兩轉通過。6 項機率值驗證與 3 項產物／部署規則回歸通過。QA 自有帳號查核為 0，55432 已停止；最終證據與任務暫存清理範圍列於 [checks.json](evidence/extended-stages/checks.json)，來源與產物雜湊列於 [source-hashes.json](evidence/extended-stages/source-hashes.json)。玩家重新整理遊戲後開始新一局即可使用修正，進行中的舊局保留其原快照。

本輪不改地圖開放順序、GS／MVP／Job 資格、槍手／忍者二轉或掉落來源；先前 R51 七件武器來源保留。未重跑多人瀏覽器長局、自然掉率統計、所有塔樓層戰鬥、其他瀏覽器及負載測試。既有共用二轉城堡／成長證據兩項 P1 不因正常轉職測試通過而視為修復；詳見既有主檔。沒有寫正式玩家角色、補發資產或推送遠端。

回復時正常停服，還原此備份的 shared 與舊 Python 設定來源再啟動；其他產物若有變動則一併還原對應備份。不要用舊 DB 覆蓋發布後玩家進度。
