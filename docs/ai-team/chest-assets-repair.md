# 寶箱局內道具圖示修復

2026-12-02，build 9742f92f6。IMG01：使用者實際截圖中「冷卻祝福」與持有列顯示破圖，料理及神器正常；補充其他寶箱選項也受影響。這是原資產還原，不更動已確認視覺或玩法。

確認原因：reference/shared.js 對 potion／elixir／blessing 動態指派 `runitems/${id}.png`；client/build/main-BhDiOjbR.js 的 Li 直接使用該 img，料理與神器則走 manifest 的 item icon。原 mirror-official.py 只追蹤 manifest／JSON／service worker，未收錄動態路徑。共32張 runitems 圖示全部不在本機；9,385筆鎖定檔沒有遺失，兩筆變動是先前已授權的 HTML／主程式部署修改。

實作前 QA：確認 b_cd 對應的普通 items/12220.png 存在且 PNG 正常，但此介面實際取 assets/runitems/b_cd.png；32個實際路徑全部404。`scripts/test-runitem-assets.py` 先重現漏收與漏檔，再修復。使用原站精確路徑補回32張圖（合計12,173 bytes），沒有替換既有圖、修改resolver或抽取機率。

執行沿用 Windows PowerShell 5.1、專案 Python、Node／Playwright，cwd D:/coffee-surviors、danger-full-access、approval never。正式服務8787／55433保持運行；QA8897／55432獨立。沒有改動Skill、模型／預算或OS權限。

## 修復與來源

- `scripts/mirror-official.py` 從 preserved shared.js 的 potion／elixir／blessing 定義收錄動態路徑；固定版本應有32個不同ID，數量不符即停止，避免悄悄漏檔。
- 新增 `client/assets/runitems/*.png`；`reference/assets-lock.json` 只新增這32筆大小與SHA256，未改既有資產雜湊。
- 來源是 `https://www.ro-survivors.com/assets/runitems/` 原版公開圖示。逐檔URL、時間、大小、SHA256見 [sources.json](evidence/chest-assets/sources.json)。下載時Python urllib收到403，改用專案既有curl方式後200；這是HTTP工具相容性診斷，非權限繞過。PNG簽章、chunk CRC及zlib解壓均通過。
- 缺檔原先沒有鎖定雜湊，因此只能證明本次原站取得的內容及後續一致性，不能宣稱已核對2026-11-30當日原始位元組。沿用既有同人素材來源與權利聲明，沒有新增商用授權結論。

## 實際驗收

| 情境 | 結果與證據 |
| --- | --- |
| 鏡像收錄、32實檔與雜湊 | 2項回歸由失敗轉通過；測試mock下載、不依賴外網 |
| 瀏覽器解碼 | 32/32通過；[before.json](evidence/chest-assets/before.json)、[after.json](evidence/chest-assets/after.json) |
| 塔之守護者→強化 | 20/20圖示解碼；[修復前](evidence/chest-assets/tower-before.png)、[修復後](evidence/chest-assets/tower-after.png) |
| 寶箱與持有列 | 原game.onChest渲染器搭配隔離測試選項；10個可見圖示均解碼；[畫面](evidence/chest-assets/chest-after.png)。不是宣稱隨機抽到指定三張卡 |
| 正式HTTPS | 受邀登入後32張200且SHA256一致，匿名401；[live.json](evidence/chest-assets/live.json) |
| 事蹟成就的空圓圈 | 原碼 `.chr-check` 是完成時顯示✓、未完成留空的span，不是img；109筆清單及完成／未完成狀態實見，[畫面](evidence/chest-assets/achievements.png)。未擅自填圖 |

2026-12-03已部署，正式服務保持healthy。測試入口、兩個QA遊戲帳號精確清除，保留原兩個QA fixture；QA8897／55432已正常停止。沒有改正式玩家存檔。全遊戲每張素材與所有隨機寶箱組合不屬本次已驗證範圍。
