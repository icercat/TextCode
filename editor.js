window.MonacoEnvironment = {
  getWorker(_, label) {
    return new Worker(
      (["typescript", "javascript"].includes(label)
        ? "ts"
        : ["css", "scss", "less"].includes(label)
          ? "css"
          : ["html", "handlebars", "razor"].includes(label)
            ? "html"
            : label === "json"
              ? "json"
              : "editor") + ".worker.js",
    );
  },
};
import { mountHost } from "./host.js";
import { mountTerminal } from "./terminal.js";
import { localItems, pythonHover } from "./completions.js";
import { keywordProvider } from "./python-keywords.js";
import * as monaco from "monaco-editor";
const $ = (id) => document.getElementById(id);
window.addEventListener("message", async function init(e) {
  if (e.source !== parent || !e.ports[0] || e.data?.site !== e.origin) return;
  window.removeEventListener("message", init);
  const port = e.ports[0],
    { value, start, end, site } = e.data;
  const close = () => port.postMessage({ close: true });
  $("cancel").onclick = close;
  const select = await languages(site, e.data.python);
  let {
    plugins = [],
    pythonEnabled = true,
    theme,
    mySnippets = [],
  } = await chrome.storage.local.get([
    "plugins",
    "mySnippets",
    "theme",
    "pythonEnabled",
  ]);
  {
    const M = monaco,
      E = M.editor,
      L = M.languages;
    const custom = plugins.flatMap((p) => p.themes).find((t) => t.id === theme);
    let style = "vs-dark";
    if (custom)
      try {
        E.defineTheme("custom", custom.data);
        style = "custom";
      } catch {}
    const editor = E.create($("code"), {
      value,
      language: select.value,
      theme: style,
      automaticLayout: true,
      quickSuggestions: { other: true, comments: false, strings: false },
      suggestOnTriggerCharacters: true,
      wordBasedSuggestions: "currentDocument",
      tabCompletion: "on",
      fontSize: 15,
      minimap: { enabled: false },
      stickyScroll: { enabled: false },
      wordWrap: "on",
      padding: { top: 12 },
      scrollBeyondLastLine: false,
    });
    const model = editor.getModel();
    mountTerminal(editor, pythonEnabled);
    mountHost(editor, M, plugins);
    editor.setSelection(
      M.Range.fromPositions(
        model.getPositionAt(start),
        model.getPositionAt(end),
      ),
    );
    editor.revealPositionInCenter(editor.getPosition());
    editor.focus();
    chrome.storage.onChanged.addListener((changes) => {
      if (changes.mySnippets) mySnippets = changes.mySnippets.newValue || [];
      const change = changes["lang:" + site];
      if (change) E.setModelLanguage(model, change.newValue);
    });
    L.registerCompletionItemProvider("python", keywordProvider(M));
    L.registerHoverProvider("python", {
      provideHover(m, pos) {
        return pythonHover(M, m, pos);
      },
    });
    L.registerCompletionItemProvider(
      Array.from(select.options, (o) => o.value),
      {
        triggerCharacters: ["."],
        provideCompletionItems(m, pos) {
          const word = m.getWordUntilPosition(pos);
          const before = m
            .getLineContent(pos.lineNumber)
            .slice(0, word.startColumn - 1);
          const local = localItems(M, m, pos, word, before);
          if (before.endsWith(".")) return { suggestions: local };
          const print =
            m.getLanguageId() === "python" &&
            word.word &&
            "print".startsWith(word.word.toLowerCase()) &&
            !before.endsWith(".");
          const suggestions = [
            ...mySnippets,
            ...plugins.flatMap((p) => p.snippets),
          ]
            .filter(
              (s) => !s.scope.length || s.scope.includes(m.getLanguageId()),
            )
            .filter(
              (s) =>
                !print ||
                s.prefix.toLowerCase() !== "print" ||
                !/^\s*Print\s*\(/.test(s.body),
            )
            .map((s) => ({
              label: s.prefix,
              detail: s.name,
              sortText: s.id ? "0" + s.prefix : "2" + s.prefix,
              kind: L.CompletionItemKind.Snippet,
              insertText: s.body,
              insertTextRules: L.CompletionItemInsertTextRule.InsertAsSnippet,
              range: new M.Range(
                pos.lineNumber,
                word.startColumn,
                pos.lineNumber,
                pos.column,
              ),
            }));
          if (print) {
            const paren = /^\s*\(/.test(
              m.getLineContent(pos.lineNumber).slice(pos.column - 1),
            );
            suggestions.unshift({
              label: "print",
              detail: "Python · print()",
              kind: L.CompletionItemKind.Function,
              preselect: true,
              sortText: "000",
              filterText: word.word + "print".slice(word.word.length),
              insertText: paren ? "print" : "print($0)",
              insertTextRules: L.CompletionItemInsertTextRule.InsertAsSnippet,
              range: new M.Range(
                pos.lineNumber,
                word.startColumn,
                pos.lineNumber,
                pos.column,
              ),
            });
          }
          return { suggestions: [...suggestions, ...local] };
        },
      },
    );
    const ask = document.querySelector("dialog");
    $("stay").onclick = () => {
      ask.close();
      editor.focus();
    };
    $("discard").onclick = close;
    const cancel = () =>
      model.getValue() === value ? close() : ask.showModal();
    $("cancel").onclick = cancel;
    port.onmessage = ({ data }) => {
      if (data.cancel) cancel();
      else $("status").textContent = data.error;
    };
    const save = () =>
      port.postMessage({
        save: true,
        text: model.getValue(),
        cursor: model.getOffsetAt(editor.getPosition()),
      });
    $("apply").disabled = false;
    $("apply").onclick = save;
    editor.addCommand(M.KeyMod.CtrlCmd | M.KeyCode.Enter, save);
    document.addEventListener("keydown", (ev) => {
      if (ev.key === "Escape" && !ev.defaultPrevented && !ask.open) {
        ev.preventDefault();
        cancel();
      }
    });
  }
});
