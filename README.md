# TextCode

在 Chrome 與 Brave 的多行文字區使用 Monaco 編輯器，支援切換程式語言與匯入 VSIX 片段及佈景。

[下載最新安裝包](https://github.com/icercat/TextCode/releases/latest/download/TextCode.zip) · [查看發行版本](https://github.com/icercat/TextCode/releases)

## 在 Brave 或 Chrome 安裝

1. 解壓縮 TextCode.zip，在 Brave 開啟 `brave://extensions`，或在 Chrome 開啟 `chrome://extensions`。
2. 開啟「開發人員模式」，按「載入未封裝項目」，選擇內含 manifest.json 的資料夾。請保留該資料夾。
3. 重新整理原本已開啟的網頁。建議把 TextCode 釘選到工具列。

## 使用

- 點進可編輯的多行文字區，按浮動的 VS Code 按鈕或 Alt + Shift + E。從工具列開啟時，如果未選文字區，會嘗試使用第一個可編輯且有版面的文字區。
- 點 TextCode 圖示切換程式語言。工具列與編輯器內的選單會依來源（協定、主機、連接埠）記住設定，預設為純文字。
- Ctrl + Enter（macOS 用 Cmd + Enter）套用內容。取消時可捨棄草稿。若網站在編輯期間改變原文，請先複製草稿。關閉或重新整理分頁會清除尚未套用的草稿。
- 從工具列開啟「管理 VSIX 外掛與佈景」，選取可信來源的本機 VSIX。下次開啟編輯器生效。可用隨附的 demo.vsix 測試，選 Ocean 佈景與 JavaScript，輸入 tclog 後按 Ctrl + Space，再按 Enter 插入 console.log()。

## 相容性與隱私

適用於 HTTP(S) 頂層頁面的原生 textarea，含動態新增的欄位。未涵蓋 iframe、Shadow DOM、單行輸入框及富文字編輯器。瀏覽器保護頁面與部分網站的安全政策可能限制注入或嵌入。

使用 VS Code 的 Monaco Editor。所有文字區沿用 Monaco Standalone 的預設已信任狀態。此狀態不會變更桌面 VS Code 或瀏覽器權限。文字在本機編輯，套用後網站可讀取。擴充功能不儲存草稿或上傳內容。語言偏好、片段與佈景留在瀏覽器本機儲存空間。

只讀取 VSIX 的 contributes.snippets 與 contributes.themes。佈景支援部分 JSON 色彩與近似的語法顏色映射。未支援 TextMate 文法、外掛執行碼、語言伺服器、終端機或 Marketplace 連線安裝。檔案上限 25 MB，解壓的 JSON 與片段合計上限 20 MB，另受瀏覽器本機儲存配額限制。

## 從原始碼建置

Node.js 22 以上，執行 npm ci 和 npm run build，再載入 dist。BRAVE 環境變數設為 Brave 執行檔完整路徑後執行 npm run brave，會以暫存設定檔測試。npm test 使用 Linux Chromium 與模擬的擴充功能 API。
