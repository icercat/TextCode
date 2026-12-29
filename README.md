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
- 從工具列開啟「外掛商城與佈景」，按「從 VSIX 安裝」並選取可信來源的本機 VSIX。下次開啟編輯器生效。可用隨附的 demo.vsix 測試，選 Ocean 佈景與 JavaScript，輸入 tclog 後按 Ctrl + Space，再按 Enter 插入 console.log()。

## 變數與成員補全

先從工具列或編輯器選擇語言。輸入變數名稱的開頭，用方向鍵選擇，再按 Tab 接受。輸入 `.` 後會自動顯示可用成員。需要重新叫出建議時按 Ctrl + Space。

例如在 Python 寫下 `student_names = []` 後，下一行輸入 `stud` 可補成 `student_names`。繼續輸入 `.`，選擇 `append`，游標會停在括號內。

- Python 會根據目前程式碼推測型別。把滑鼠停在變數上，或查看補全選單右側的型別。分析只使用游標前最多 80,000 個字元，不會執行或上傳程式碼。
- JavaScript 與 TypeScript 使用 Monaco 內建語言服務。其他語言可重用前文識別字及相同變數曾使用的成員名稱。

### Python 關鍵字

選擇 Python 後，輸入 `br`、`cont`、`pas` 或 `ret`，即可選取 `break`、`continue`、`pass` 或 `return`。按 Tab 接受建議，或按 Ctrl + Space 重新顯示清單。誤打 `contuinu` 時也會建議 `continue`，不會自行更改原文。

內建 Python 的 35 個保留字和 `match`、`case`、`type` 三個情境關鍵字。提示會保留 `True`、`False`、`None` 的大小寫。請依程式情境使用，例如 `break` 和 `continue` 只能用在迴圈內。

### Python 型別推斷

| 程式碼 | 推測型別 | 輸入句點後的提示 |
| --- | --- | --- |
| `words = input().split()` | `list[str]` | `words.` 提示 `append`、`sort` |
| `for word in words:` | `str` | 迴圈內的 `word.` 提示 `upper`、`strip` |
| `profile = {"age": 20, "name": "Amy"}` | `dict` | `profile["name"].` 提示字串方法，`profile["age"].` 提示整數方法 |
| `average = sum([1, 2]) / 2` | `float` | `average.` 提示 `is_integer` |

也能辨識簡單函式的回傳值、型別註記、常見內建函式、部分標準函式庫、串列生成式、解包和 `isinstance` 判斷。無法判斷的第三方套件、複雜分支或動態資料可能沒有提示或推測錯誤，可以補上如 `names: list[str]` 的型別註記。

## 我的程式碼片段

1. 點工具列 TextCode 圖示或打開外掛商城，選「我的程式碼片段」。
2. 填寫名稱、前綴、適用語言和程式碼後按「儲存片段」。前綴使用文字、數字或底線，第一個字不能是數字。選「全部語言」可跨語言使用。
3. 也可以按「填入 Python 範例」並儲存。在 Python 編輯器輸入 `eachp`，選取提示後按 Tab。

```text
for ${1:item} in ${2:items}:
    print($1)
$0
```

按 Tab 依序跳至 item、items 和最後的游標位置。改寫 item 時，print 內的 $1 也會同步更新。片段可編輯或刪除，儲存在目前瀏覽器設定檔，變更後下一次叫出提示就能使用。移除擴充功能可能會清除片段，更新時請在相同目錄覆蓋檔案並重新載入。

## W3Schools Python

在 [Try Python](https://www.w3schools.com/python/trypython.asp?filename=demo_default) 開啟 TextCode。未設定網站語言時預設使用 Python。輸入 pri 或 Print，選擇小寫 print 提示並按 Tab，可插入 print()。若提示未出現，按 Ctrl + Space。套用後再按網站的 Run。程式碼中的既有名稱與字串不會被批次改寫。

## 外掛商城

從工具列選「外掛商城與佈景」，切換「色彩佈景」或「程式碼片段」，輸入關鍵字後按 Enter。點外掛名稱可查看 Open VSX 詳情，點「安裝」就會下載並匯入支援的內容。若選的是佈景，請在「已安裝」下方選擇要套用的佈景。重開編輯器即可使用。可在搜尋結果更新套件，或在已安裝清單移除。

開啟商城會向 Open VSX 查詢外掛清單及套件資訊。搜尋會送出分類和關鍵字，下載由 Open VSX 及其內容伺服器提供。文字區內容不會隨搜尋送出。商城檢查外掛宣告的功能，實際匯入仍受格式和大小限制。

## 相容性與隱私

支援 W3Schools Try Python 的 CodeMirror 編輯器，以及 HTTP(S) 頂層頁面的原生 textarea，含動態新增的欄位。未涵蓋 iframe、Shadow DOM、單行輸入框及富文字編輯器。瀏覽器保護頁面與部分網站的安全政策可能限制注入或嵌入。

使用 VS Code 的 Monaco Editor。所有文字區沿用 Monaco Standalone 的預設已信任狀態。此狀態不會變更桌面 VS Code 或瀏覽器權限。文字在本機編輯，套用後網站可讀取。擴充功能不儲存草稿或上傳內容。語言偏好、片段與佈景留在瀏覽器本機儲存空間。

只讀取 VSIX 的 contributes.snippets 與 contributes.themes。佈景支援部分 JSON 色彩與近似的語法顏色映射。未支援 TextMate 文法、外掛執行碼、語言伺服器、終端機或 Microsoft Visual Studio Marketplace 連線安裝。檔案上限 25 MB，解壓的 JSON 與片段合計上限 20 MB，另受瀏覽器本機儲存配額限制。

## 從原始碼建置

Node.js 22 以上，執行 npm ci 和 npm run build，再載入 dist。BRAVE 環境變數設為 Brave 執行檔完整路徑後執行 npm run brave，會以暫存設定檔測試。npm test 使用 Linux Chromium 與模擬的擴充功能 API。
設定 BRAVE 後執行 npm run market 可連線 Open VSX 測試搜尋、下載與移除。
執行 npm run complete 可在 Brave 測試自訂片段、Python 變數、成員提示與 JavaScript 物件補全。
