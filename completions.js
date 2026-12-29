import { pythonHints } from "./python-completion.js";

// Monaco supplies native semantic suggestions for JavaScript and TypeScript.
// For other languages index identifiers and previously used member names locally.
function identifiers(code, receiver) {
  const items = new Map();
  if (receiver) {
    for (const match of code.matchAll(
      /([\p{L}_$][\p{L}\p{N}_$]*)\.([\p{L}_$][\p{L}\p{N}_$]*)\s*(\()?/gu,
    )) {
      if (match[1] === receiver)
        items.set(match[2], {
          label: match[2],
          kind: match[3] ? "Method" : "Field",
        });
    }
  } else {
    for (const match of code.matchAll(/[\p{L}_$][\p{L}\p{N}_$]*/gu)) {
      items.set(match[0], { label: match[0], kind: "Text" });
      if (items.size >= 2000) break;
    }
  }
  return [...items.values()];
}
export function localItems(M, m, pos, word, before) {
  const language = m.getLanguageId();
  if (language === "javascript" || language === "typescript") return [];
  const member = before.endsWith(".");
  const range = new M.Range(
    pos.lineNumber,
    word.startColumn,
    pos.lineNumber,
    pos.column,
  );
  const offset = m.getOffsetAt(range.getStartPosition());
  // Limit the analysis window so a large pasted document does not block input.
  const start = Math.max(0, offset - 80000);
  const previous = m.getValueInRange(
    M.Range.fromPositions(m.getPositionAt(start), range.getStartPosition()),
  );
  const receiver = member
    ? before.slice(-256).match(/([\p{L}_$][\p{L}\p{N}_$]*)\.$/u)?.[1]
    : null;
  if (member && !receiver && language !== "python") return [];
  const items =
    language === "python"
      ? pythonHints(previous, previous.length, member)
      : identifiers(previous, receiver);
  const paren = /^\s*\(/.test(
    m.getLineContent(pos.lineNumber).slice(pos.column - 1),
  );
  return items.map(({ label, kind, type }) => {
    const call = kind === "Method" && !paren && language === "python";
    return {
      label:
        language === "python" && type ? { label, description: type } : label,
      kind: M.languages.CompletionItemKind[kind],
      detail: type || language,
      sortText: "1" + label,
      range,
      insertText: call ? label + "($0)" : label,
      insertTextRules: call
        ? M.languages.CompletionItemInsertTextRule.InsertAsSnippet
        : 0,
    };
  });
}

export function pythonHover(M, model, pos) {
  const word = model.getWordAtPosition(pos);
  if (!word) return;
  const line = model.getLineContent(pos.lineNumber);
  const before = line.slice(0, word.startColumn - 1);
  if (before.endsWith(".")) return;
  const declaration = /^\s*(?::[^=]+)?=(?!=)/.test(
    line.slice(word.endColumn - 1),
  );
  const end = new M.Position(
    pos.lineNumber,
    declaration ? line.length + 1 : word.startColumn,
  );
  const start = model.getPositionAt(
    Math.max(0, model.getOffsetAt(end) - 80000),
  );
  const code =
    model.getValueInRange(M.Range.fromPositions(start, end)) +
    (declaration ? "\n" : "");
  const symbol = pythonHints(code, code.length, false).find(
    (i) => i.label === word.word,
  );
  if (symbol?.kind !== "Variable" || !symbol.type) return;
  return {
    range: new M.Range(
      pos.lineNumber,
      word.startColumn,
      pos.lineNumber,
      word.endColumn,
    ),
    contents: [
      { value: "推測型別 · `" + symbol.type.replaceAll("`", "") + "`" },
    ],
  };
}
