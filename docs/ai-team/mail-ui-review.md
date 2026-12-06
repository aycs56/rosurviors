# MAIL01 畫面複查（2026-12-03）

基線：使用者已確認 V1.3；沿用原生 HTML/CSS/JS、Glassmorphism 與遊戲圖示。UI/UX reviewer 使用 impeccable，比對實際 1440×1000、390×844 產品圖與核准設計，沒有新增風格或流程。

## MAILUI01：確認寄送按鈕可讀性

- 初次發現：未勾選同意時，白字與 opacity .6 的按鈕，對比約 2.76–3.16:1，未達本案 disabled 標籤也需 4.5:1 的規範。
- 第一修正：背景 #e3ebf7、文字 #405879、opacity 1；預設對比 6.05:1。產品與 canonical 同步，原核准來源保留於[歷史 V1.3 來源](https://github.com/aycs56/rosurviors/tree/cc60241d9771638017083b7cd8ebf70ab4d7db97/docs/ai-team/design/versions/mail-v1.3)。
- 鄰接狀態發現：原 `.primary:hover` specificity 高於 `button:disabled`，hover 時仍覆蓋背景，與新深色文字產生回歸。立即停止該畫面驗收，交 PM／UI/UX／Engineering 診斷；沒有繼續調整整體設計。
- PM 修訂決策：改用明確 disabled:hover 選擇器，讓停用狀態不套用互動漸層。相較修改所有 primary hover 或移除 hover，這是影響範圍最小且能保留原可點按樣式的方案；CEO 既有內部管理、無新增服務與維護成本判斷仍適用。
- 修訂驗收：桌面／手機的 disabled 預設與 hover 都維持相同可讀顏色，啟用後仍用原漸層；後端不受影響。這是核准介面內的必要可讀性修正，沿用既有設計授權。

尚未驗證的產品範圍不得由此推定通過；二轉長局與平衡不在本次驗收範圍。

## 最終複查
2026-12-03：獨立 UI/UX reviewer 實際查看 contrast-hover-desktop.png、contrast-hover-mobile.png 與 canonical-contrast-hover.png，確認 disabled 預設／hover 均為 #405879／#e3ebf7，對比 6.05:1，沒有漸層覆蓋；MAILUI01 關閉。桌面與手機確認寄信、原圖、換行、每人附件說明及玩家已領取狀態通過已呈現範圍。截圖未涵蓋手機名單最下方、極長內容或完整鍵盤旅程，不以本複查宣稱這些全部完成。另11項remember-login隱私與還原情境通過。
