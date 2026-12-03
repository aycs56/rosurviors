# 機率與郵件設計審查：V1.4.1（2026-12-03）

狀態：PM coverage passed／independent design review passed／user visual confirmation pending。需求v12.1／R34–R40；V1.4.1取代前版待確認稿。正式掉率、扭蛋抽樣、DB與郵件領取未變更。

## 本次修訂與覆蓋

| 需求 | 已渲染設計與行為 | 結果 |
| --- | --- | --- |
| R35直接百分比 | 七項預設與實際OX／mysteryDrop規則相符；兩組min≤max、0至100、預設值、適用分類與每項候選裝備說明 | PM／獨立審查passed |
| R38外觀權重 | 49件獨立0–10000整數，預設1、0停抽；(100-card%)*weight/sum，總和0阻止儲存，卡片均勻 | PM／獨立數學矩陣passed |
| R39操作與恢復 | 搜尋不改草稿、無結果提示、錯誤欄揭露／清搜尋／focus、單項還原、完整差異、失敗重試／版本衝突 | browser與獨立DOM檢查passed |
| R36／附件同列 | 物品、數量、品質、精煉與移除同列，共用固定表頭；手機局部橫捲，原值保留 | 追加16項browser及獨立renderSelected檢查passed |

32項瀏覽器檢查通過，0 pageerror，見[checks.json](design/evidence/mail-v1.4.1/checks.json)。Chromium151、1440×1000／390×844／360×800、scale1。獨立review_private_access實看七張桌面／手機／錯誤／確認圖，另抽取實際函式測空白、NaN、Infinity、負值、小數、10001、0與10000、各池0/0.1/25/100%類別概率總和；無阻擋P1／P2。

最後補截圖曾因頁面停在郵件而等待不可見的機率頁籤逾時；改為明確開啟#rates後重新擷取，沒有改產品或略過錯誤截圖。最終圖片均確認對應機率頁。

## 版本與保留

V1.3原稿、V1.3交付版、V1.4.1現役共三版。前V1.4未確認稿完整保存在Git `4f0382d`，舊的8個機率／流程／雜湊產物以inventory雜湊驗證後退役（7 PNG與Git逐位元相同；JSON內容相同、行尾正規化）；其他未改郵件／頂距／精煉證據保留，移交新entry作鄰近基線；舊W2品質截圖只作歷史對照，本次以attachments-row-*為準。舊51項檢查是歷史資料，不宣稱驗證了新百分比／權重。只有專案自產設計檔被退役，產品／素材／資料庫未刪除。恢復舊稿可使用 `git show 4f0382d:<相對路徑>`。


## R36同列補充審查

使用者追加明確排版指示，延續尚未交付的V1.4.1稿：物品／數量／品質／精煉／移除同列，單一固定表頭。16項瀏覽器檢查通過，0 pageerror，見[attachment-checks.json](design/evidence/mail-v1.4.1/attachment-checks.json)。桌面1440×1000及手機390×844／360×800；所有欄位保留獨立名稱，非裝備顯示不適用。

第一次手機操作因既有access.css的thead／第3及第4欄隱藏規則逾時。已以computed style定位，PM保留同列需求，局部覆寫table結構display後重跑桌面／手機通過；沒有強制點擊被隱藏欄位。手機兩端截圖展示內部橫捲，外層對話框已捲至附件可完整操作位置。

獨立review_private_access已檢查實際renderSelected輸出與新圖：5個scope=col表頭、捲動區域名稱與tabindex、數量／品質4／精煉10值保留、非裝備兩欄不適用、重新render不改原Map；未發現阻擋問題。機率JS沒有再改動，前次32項及獨立數學審查保持有效。詞條答覆依shared.js的BJ/Zb及現行mail-rules.js，未擅自新增手動詞條編輯器。

## 本版來源雜湊

- `docs/ai-team/design/mail-admin.html`：`33acf148cc0ea7820883354e617cc42ff8c57e3ff705511ef6157c00f2f5d919`
- `docs/ai-team/design/mail-admin.css`：`ad27fe2ec581421627998d859bd5275b47b47fc472a735a7261691ce46b1551c`
- `docs/ai-team/design/mail-admin.js`：`fbdb5cb89ec824bcef47105f66f1d37073c328fa3ab0917a29ad75d40d189661`
- `docs/ai-team/design/mail-rates.css`：`11dcb7b4ed0c966dc73cb0405a83bb29d70102220e33306f0a6231bebde4bfd6`
- `docs/ai-team/design/mail-rates.js`：`40090245b280c1961e2b2743b71f7f1bc401cde03747e45c7e150fdd94233e4c`
- `docs/ai-team/design/Preview-Rates-Mail.bat`：`ed0332fad3cf0178b18da7d582e59a0bfb65caea2df5d970b73af942a300903d`

使用者視覺確認及正式API／設定持久化／原子交易／版本快照／權重抽樣與獎勵領取驗收仍未完成。新設計的儲存提示僅為記憶體模擬。

## W2附件表格外框對齊（2026-12-03）

R36／W2-border，基準3176af0，使用者截圖指出表頭與左右外框間有突兀白帶。Chromium151／1440×1000／DPR1重現：無垂直溢出時，thead左側距內框4px、右側19px；來源為容器padding 4px及scrollbar-gutter:stable額外15px。預期表頭背景貼齊外框、內部文字保留欄位內距。

PM／UI修正範圍：僅picked-table-scroll取消外側padding及無需捲動時的gutter保留；不改物品、欄寬、內容內距、固定表頭或手機局部橫捲。QA檢查無溢出左右零間隙、多列真實捲軸／sticky、手機及焦點邊框。此為第1次此缺陷修復。

共享Taste位置W2/picked-summary：保留先前使用者指定同列改版為調整1，本次邊框對齊預留調整2（最多3，跨角色／手機共用）。本次已通過6項瀏覽器檢查，左右間隙由4／19px降為0／0px；多列僅保留實際捲軸，sticky、390px橫捲與欄位操作保持，pageerror為0。桌面實圖目視確認無白帶、欄位焦點未裁切；使用同一版canonical與附件截圖更新。證據：design/evidence/mail-v1.4.1/border-checks.json。此輪僅設計CSS及文件，正式未改。
