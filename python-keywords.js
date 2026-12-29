import { parser } from "@lezer/python";

// Keywords are language syntax, independent of names found in the current file.
const keywords = {
  False: "布林假值",
  None: "空值",
  True: "布林真值",
  and: "邏輯且",
  as: "指定別名",
  assert: "檢查條件",
  async: "定義非同步操作",
  await: "等待非同步結果",
  break: "跳出目前的迴圈",
  class: "定義類別",
  continue: "跳過本次迴圈的剩餘程式碼，進入下一輪",
  def: "定義函式",
  del: "刪除名稱或項目",
  elif: "檢查下一個條件",
  else: "其他情況",
  except: "處理例外",
  finally: "無論是否發生例外都執行",
  for: "逐項迭代",
  from: "指定匯入來源或例外原因",
  global: "宣告全域變數",
  if: "條件判斷",
  import: "匯入模組",
  in: "迭代或檢查成員資格",
  is: "檢查是否為同一個物件",
  lambda: "建立匿名函式",
  nonlocal: "引用外層函式的變數",
  not: "邏輯否定",
  or: "邏輯或",
  pass: "空敘述，保留程式區塊",
  raise: "拋出例外",
  return: "結束函式並回傳結果",
  try: "嘗試執行並處理例外",
  while: "條件成立時重複執行",
  with: "使用上下文管理器",
  yield: "產生一個值並暫停生成器",
  match: "模式比對（Python 3.10 以上）",
  case: "模式比對分支（Python 3.10 以上）",
  type: "定義型別別名（Python 3.12 以上）",
};

export function keywordHints(previous, prefix) {
  // Automatic suggestions already skip comments/strings. Also guard Ctrl+Space.
  if (previous.trimEnd().endsWith(".")) return [];
  const tree = parser.parse(previous + "_");
  for (
    let node = tree.resolveInner(previous.length + 1, -1);
    node;
    node = node.parent
  ) {
    if (node.name === "FormatReplacement") break;
    if (["Comment", "String", "FormatString"].includes(node.name)) return [];
  }
  const lower = prefix.toLowerCase();
  return Object.entries(keywords).flatMap(([label, detail]) => {
    const typo =
      label === "continue" &&
      lower.startsWith("contu") &&
      "contuinu".startsWith(lower);
    if (!typo && !label.toLowerCase().startsWith(lower)) return [];
    return [{ label, detail, filterText: typo ? prefix : label }];
  });
}

export function keywordProvider(M) {
  return {
    provideCompletionItems(model, pos) {
      const word = model.getWordUntilPosition(pos);
      const range = new M.Range(
        pos.lineNumber,
        word.startColumn,
        pos.lineNumber,
        pos.column,
      );
      const start = range.getStartPosition();
      const previous = model.getValueInRange(
        M.Range.fromPositions(
          model.getPositionAt(Math.max(0, model.getOffsetAt(start) - 8000)),
          start,
        ),
      );
      const suggestions = keywordHints(previous, word.word).map(
        ({ label, detail, filterText }) => ({
          label,
          filterText,
          detail,
          documentation: detail,
          kind: M.languages.CompletionItemKind.Keyword,
          sortText: "15" + label,
          insertText: label,
          range,
        }),
      );
      // Recheck the mistyped prefix as the user types, without rebuilding other providers.
      return {
        suggestions,
        incomplete:
          !!word.word && "contuinu".startsWith(word.word.toLowerCase()),
      };
    },
  };
}
