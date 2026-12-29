const vscode = require("vscode");
exports.activate = (context) => {
  context.subscriptions.push(
    vscode.commands.registerCommand("draft.insert", async () => {
      const editor = vscode.window.activeTextEditor;
      const name = editor.document.getText(editor.selection) || "TextCode";
      const ok = await editor.edit((edit) =>
        edit.replace(
          editor.selection,
          "print(" + JSON.stringify("Hello " + name) + ")",
        ),
      );
      if (ok) vscode.window.showInformationMessage("已插入問候語");
    }),
    vscode.languages.registerCompletionItemProvider("python", {
      provideCompletionItems() {
        const item = new vscode.CompletionItem(
          "tcgreet",
          vscode.CompletionItemKind.Function,
        );
        item.insertText = 'print("Hello TextCode")';
        item.detail = "TextCode · 插入問候語";
        return [item];
      },
    }),
    vscode.languages.registerHoverProvider("python", {
      provideHover(document, pos) {
        const word = document.getWordRangeAtPosition(pos);
        if (word && document.getText(word) === "print")
          return new vscode.Hover("TextCode · 將內容輸出到終端機");
      },
    }),
  );
};
