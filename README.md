# TextCode

在 Chrome 與 Brave 的多行文字區使用 Monaco 編輯器，支援語言切換、離線 Python、片段、佈景與實驗性的 VS Code Web 擴充功能主機。

[下載最新安裝包](https://github.com/icercat/TextCode/releases/latest/download/TextCode.zip) · [查看發行版本](https://github.com/icercat/TextCode/releases)

## 在 Brave 或 Chrome 安裝

1. 解壓縮 TextCode.zip，在 Brave 開啟 `brave://extensions`，或在 Chrome 開啟 `chrome://extensions`。
2. 開啟「開發人員模式」，按「載入未封裝項目」，選擇內含 manifest.json 的資料夾。請保留該資料夾。
3. 重新整理原本已開啟的網頁。建議把 TextCode 釘選到工具列。

## 使用

- 點進可編輯的多行文字區，按浮動的 VS Code 按鈕或 Alt + Shift + E。從工具列開啟時，如果未選文字區，會嘗試使用第一個可編輯且有版面的文字區。
- 點 TextCode 圖示切換程式語言。工具列與編輯器內的選單會依來源（協定、主機、連接埠）記住設定，預設為純文字。
- Ctrl + Enter（macOS 用 Cmd + Enter）套用內容。取消時可捨棄草稿。若網站在編輯期間改變原文，請先複製草稿。關閉或重新整理分頁會清除尚未套用的草稿。
- 從工具列開啟「外掛商城與佈景」，按左上方套件圖示「從 VSIX 安裝」並選取可信來源的本機 VSIX。下次開啟編輯器生效。可用隨附的 demo.vsix 測試，選 Ocean 佈景與 JavaScript，輸入 tclog 後按 Ctrl + Space，再按 Enter 插入 console.log()。

## 直接執行 Python

點工具列 TextCode 圖示，勾選或取消「啟用本機 Python 直譯器」。這是所有網站共用的設定，預設開啟。關閉後會中止執行中的程式並隱藏終端機，保留 Python 語法高亮、補全與片段。

在 TextCode 選擇 Python，按右上角「執行 Python」或 F5，即可在下方的終端機查看輸出及錯誤行號。不必先套用到網頁，也不需要安裝商城中的 Python 外掛。

```python
from math import sqrt
name = input("你的名字？")
n = int(input("數字？"))
print(f"{name}，答案是 {sqrt(n)}")
```

- 遇到 `input()` 時，在終端機輸入一行並按 Enter。使用 `sys.stdin.read()` 可輸入多行，按「EOF」或 Ctrl+D 結束輸入。互動輸入需要支援 WebAssembly JSPI 的新版 Chrome 或 Brave。
- 按「停止」或 Shift+F5 中止程式。隱藏終端機會保留執行狀態，切換到其他語言或關閉編輯器會停止執行。
- 每次執行都會啟動獨立的 Python 3.14.2 環境。變數與暫存檔不會保留。程式連續執行 30 秒或輸出達 65,536 個 UTF-16 單位就會停止。等待輸入時暫停計時，送出後重新計時。
- 直譯器隨安裝包提供，透過 Pyodide 在本機沙箱運作。支援常用的 Python 標準函式庫，例如 `math`、`random` 和 `json`。沒有連接電腦上的 Python、網路服務或 pip 套件。請先確認網頁提供的程式碼可信再執行。
- F5 只執行當前草稿。需要將程式碼寫回原本的文字區，請另按「套用」或 Ctrl+Enter。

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

在 [Try Python](https://www.w3schools.com/python/trypython.asp?filename=demo_default) 開啟 TextCode。未設定網站語言時預設使用 Python。輸入 pri 或 Print，選擇小寫 print 提示並按 Tab，可插入 print()。若提示未出現，按 Ctrl + Space。可按 F5 在本機測試，或套用後按網站的 Run 交由網站執行。程式碼中的既有名稱與字串不會被批次改寫。

## VS Code Web 擴充功能主機（實驗性）

1. 在「外掛商城與佈景」搜尋 `sort lines`，安裝標示為「Web 試用」的 Tyriar.sort-lines。也可以從 VSIX 安裝 [示範外掛](demo-web.vsix)。
2. 開啟文字區，點「擴充功能主機」，選取已安裝的外掛，按「啟動主機」。每個編輯器一次執行一個外掛，預設關閉。
3. 使用 Sort lines 時，選取多行文字，在清單選擇 `Sort lines (ascending, case sensitive)`，按「執行命令」。可用 Ctrl+Z 復原，「套用」才會寫回網頁。
4. 使用示範外掛時，把語言設為 Python，再啟動主機。試著輸入 `tcgr` 後按 Ctrl+Space，選取 `tcgreet`，或執行「插入 Python 問候語」。把游標移到 `print` 上可看說明。
5. 再點主機按鈕可收合面板。按「停止主機」、切換語言、變更已安裝清單或關閉編輯器會結束主機。

只啟動你信任的外掛。外掛可讀寫目前的草稿與選取範圍，工作區預設為已信任。安裝只將套件內容存到瀏覽器，外掛不會隨網站啟動。主機透過 [monaco-vscode-api](https://github.com/CodinGame/monaco-vscode-api) 執行 Code-OSS 的 `ExtensionHostMain`、RPC 和 `require("vscode")`，位於獨立的沙箱 Worker。沙箱禁止一般網路連線，沒有網站 DOM、瀏覽器擴充功能 API 或本機檔案系統權限。

目前支援單檔 CommonJS 的 `browser` 入口、文字文件與選取範圍同步、已註冊的無參數命令、文字編輯、純文字補全與懸停說明。外掛會在手動啟動時載入。未提供完整的 VS Code 工作台、原生 Node.js、外掛相依套件、多檔案載入、持久狀態、除錯器、語言伺服器或終端機 API。啟動成功僅代表完成載入，特定功能仍可能需要尚未支援的 API。

## 外掛商城

從工具列選「外掛商城與佈景」，可搜尋 Open VSX 全部分類。左側顯示已安裝、Marketplace 和推薦清單，支援關鍵字即時搜尋、分類、排序與翻頁。相容性篩選只針對目前這一頁。想找可匯入的內容，建議先選「程式碼片段」或「色彩佈景」。

選取清單項目後，右側可查看說明、功能貢獻和版本歷程。「功能貢獻」會列出可以匯入和不能使用的項目。按「安裝」或「更新」匯入，從已安裝清單可移除。右下角可切換編輯器佈景，重新開啟編輯器後生效。

| 標記 | 意義 |
| --- | --- |
| 綠色「可匯入」 | 套件宣告可匯入的片段或 JSON 佈景。佈景只套用編輯器配色和近似語法色彩。 |
| 藍色「Web 試用」 | 套件宣告瀏覽器入口，可試用主機。請查看「功能貢獻」確認已知限制。 |
| 黃色「部分支援」 | 只匯入可用內容。命令、程式執行、未支援的語言等部分不會生效。 |
| 紅色「不支援」 | 未找到可匯入內容，隱藏安裝按鈕。 |
| 灰色「無法檢查」 | 讀取或核對套件資訊失敗，可按「重試」。 |

相容性先依指定版本的 package.json 判斷，再於安裝時檢查 VSIX 檔案內容。並非所有宣告的功能都能成功匯入。說明文件描述的是原版外掛，請以 TextCode 的相容性標示為準。

開啟商城會向 Open VSX 及其內容伺服器查詢外掛、圖示及套件資訊。搜尋會送出分類和關鍵字，選取外掛會載入該版本的資料與說明。說明文件僅呈現經過清理的 Markdown 文字和 HTTPS 連結，不載入內嵌圖片。文字區內容不會隨搜尋送出。

## 相容性與隱私

支援 W3Schools Try Python 的 CodeMirror 編輯器，以及 HTTP(S) 頂層頁面的原生 textarea，含動態新增的欄位。未涵蓋 iframe、Shadow DOM、單行輸入框及富文字編輯器。瀏覽器保護頁面與部分網站的安全政策可能限制注入或嵌入。

使用 VS Code 的 Monaco Editor。所有文字區沿用 Monaco Standalone 的預設已信任狀態。此狀態不會變更桌面 VS Code 或瀏覽器權限。文字在本機編輯，套用後網站可讀取。擴充功能不儲存草稿或上傳內容。語言偏好、片段與佈景留在瀏覽器本機儲存空間。

從 VSIX 讀取片段、佈景、外掛資訊與指定的 Web 入口。佈景支援部分 JSON 色彩與近似的語法顏色映射。未支援 TextMate 文法、桌面外掛執行碼、語言伺服器、外掛終端機或 Microsoft Visual Studio Marketplace 連線安裝。檔案上限 25 MB，解壓的 JSON 與片段合計上限 20 MB，Web 入口上限 3 MB，另受瀏覽器本機儲存配額限制。

## 從原始碼建置

Node.js 22 以上，執行 npm ci 和 npm run build，再載入 dist。BRAVE 環境變數設為 Brave 執行檔完整路徑後執行 npm run brave，會以暫存設定檔測試。npm test 使用 Linux Chromium 與模擬的擴充功能 API。
設定 BRAVE 後執行 npm run market 可連線 Open VSX 測試搜尋、下載與移除。
執行 npm run complete 可在 Brave 測試自訂片段、Python 變數、成員提示與 JavaScript 物件補全。

設定 BRAVE 後執行 npm run host 測試 Web 外掛安裝、啟動、命令、補全、懸停說明、失敗提示與停止。示範外掛原始碼見 [examples/web](examples/web)，在專案根目錄執行 node examples/web/package.mjs 可重建 demo-web.vsix。

設定 BRAVE 後執行 npm run runtime 可在離線狀態測試內建 Python 直譯器、終端機輸入、錯誤和中止。執行 node python.mjs 可連線 W3Schools 測試執行與套用。
