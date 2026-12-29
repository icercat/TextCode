const $ = (id) => document.getElementById(id);
const hint =
  "實驗性功能 · 外掛能讀寫目前草稿。只啟動可信的外掛，切換語言或關閉編輯器時自動停止。";
const suffix = {
  python: "py",
  javascript: "js",
  typescript: "ts",
  plaintext: "txt",
  markdown: "md",
  csharp: "cs",
  rust: "rs",
  ruby: "rb",
  shell: "sh",
  powershell: "ps1",
  kotlin: "kt",
};
const short = (value) => (typeof value === "string" ? value.slice(0, 500) : "");

export function mountHost(editor, M, plugins) {
  const model = editor.getModel(),
    toggle = $("host-toggle"),
    panel = $("host-panel"),
    picker = $("host-plugin"),
    start = $("host-start"),
    stop = $("host-stop"),
    commands = $("host-commands"),
    execute = $("host-execute"),
    status = $("host-status");
  let session,
    extensions,
    seq = 0;
  function show(message, error = false) {
    status.textContent = short(message);
    status.classList.toggle("error", error);
  }
  function load(list) {
    extensions = list.filter((x) => x.web);
    picker.replaceChildren(
      ...extensions.map((x) => new Option(x.id + " · " + x.version, x.id)),
    );
    picker.hidden = start.disabled = !extensions.length;
    show(
      extensions.length
        ? hint
        : "尚未安裝 Web 外掛。前往外掛商城，選擇「Web 試用」或從 VSIX 安裝。",
    );
  }
  function finish(message, error = false) {
    if (!session) return;
    clearTimeout(session.timer);
    session.port.close();
    session.frame.remove();
    for (const provider of session.providers.values()) provider.dispose();
    for (const resolve of session.pending.values()) resolve([]);
    session = null;
    toggle.classList.remove("running");
    $("host-label").textContent = "擴充功能主機";
    commands.hidden = execute.hidden = stop.hidden = true;
    picker.disabled = start.hidden = false;
    show(message, error);
  }
  function validRange(r) {
    if (
      !r ||
      ![r.startLineNumber, r.startColumn, r.endLineNumber, r.endColumn].every(
        Number.isSafeInteger,
      )
    )
      return;
    const range = model.validateRange(r);
    return M.Range.equalsRange(range, r) ? range : undefined;
  }
  function edit({ version, changes }) {
    if (
      version !== model.getVersionId() ||
      !Array.isArray(changes) ||
      changes.length > 10000
    )
      return false;
    const edits = [];
    let size = 0;
    for (const change of changes) {
      const range = validRange(change?.range),
        text = change?.text ?? "";
      if (!range || typeof text !== "string" || (size += text.length) > 4000000)
        return false;
      edits.push({ range, text, forceMoveMarkers: true });
    }
    editor.pushUndoStop();
    const ok = editor.executeEdits("web-extension", edits);
    editor.pushUndoStop();
    return ok;
  }
  function register(current, { handle, kind, triggers }) {
    if (
      !Number.isInteger(handle) ||
      current.providers.size >= 64 ||
      current.providers.has(handle)
    )
      return;
    const language = model.getLanguageId();
    async function provide(position, context) {
      if (current !== session || !current.active || current.pending.size >= 32)
        return [];
      const version = model.getVersionId();
      const id = ++seq;
      const items = await new Promise((resolve) => {
        const timer = setTimeout(() => done([]), 1600);
        function done(items) {
          clearTimeout(timer);
          current.pending.delete(id);
          resolve(items);
        }
        current.pending.set(id, done);
        current.port.postMessage({
          type: "provide",
          kind,
          handle,
          position,
          context,
          seq: id,
        });
      });
      return session === current &&
        model.getVersionId() === version &&
        Array.isArray(items)
        ? items.slice(0, 200)
        : [];
    }
    if (kind === "complete" && Array.isArray(triggers)) {
      current.providers.set(
        handle,
        M.languages.registerCompletionItemProvider(language, {
          triggerCharacters: triggers
            .filter((t) => typeof t === "string" && t.length === 1)
            .slice(0, 32),
          async provideCompletionItems(m, pos, context) {
            const items = await provide(pos, context);
            const suggestions = [];
            for (const item of items) {
              const label = short(item?.label),
                range = validRange(item?.range?.insert ?? item?.range);
              if (
                !label ||
                !range ||
                !range.containsPosition(pos) ||
                range.startLineNumber !== range.endLineNumber
              )
                continue;
              // Do not forward executable commands, snippet variables, or Markdown.
              suggestions.push({
                label,
                range,
                kind:
                  Number.isInteger(item.kind) &&
                  item.kind >= 0 &&
                  item.kind <= 27
                    ? item.kind
                    : M.languages.CompletionItemKind.Text,
                detail: short(item.detail) || current.plugin.id,
                insertText:
                  typeof item.insertText === "string" && !(item.rules & 4)
                    ? item.insertText.slice(0, 65536)
                    : label,
              });
            }
            return { suggestions };
          },
        }),
      );
    } else if (kind === "hover") {
      current.providers.set(
        handle,
        M.languages.registerHoverProvider(language, {
          async provideHover(m, pos) {
            const lines = (await provide(pos))
              .map(short)
              .filter(Boolean)
              .slice(0, 10);
            if (lines.length)
              return {
                contents: lines.map((text) => ({
                  value: text
                    .split("\n")
                    .map((line) => "    " + line)
                    .join("\n"),
                  isTrusted: false,
                  supportHtml: false,
                })),
              };
          },
        }),
      );
    }
  }
  function receive(current, data) {
    if (session !== current || !data) return;
    const { port, plugin } = current;
    switch (data.type) {
      case "active":
        clearTimeout(current.timer);
        current.active = true;
        toggle.classList.add("running");
        $("host-label").textContent = "主機執行中";
        execute.disabled = false;
        show(
          plugin.id + " 已啟動 · " + (current.notice || "只連接目前的文字區"),
        );
        break;
      case "notice":
        if (!current.active) current.notice = short(data.text);
        show(plugin.id + " · " + short(data.text));
        break;
      case "failure":
        finish("啟動或執行失敗 · " + short(data.text), true);
        break;
      case "commands": {
        if (!Array.isArray(data.commands)) return;
        const titles = new Map(
          plugin.web.manifest.contributes.commands.map((c) => [
            c.command,
            c.title,
          ]),
        );
        const list = data.commands
          .filter((c) => typeof c === "string" && c.length <= 500)
          .slice(0, 300);
        commands.replaceChildren(
          ...list.map((c) => new Option(short(titles.get(c)) || c, c)),
        );
        commands.hidden = execute.hidden = !list.length;
        break;
      }
      case "edit": {
        let ok = false;
        try {
          ok = edit(data);
        } catch {}
        port.postMessage({ type: "edited", seq: data.seq, ok });
        if (!ok) show("無法套用外掛修改，請確認草稿版本及範圍。", true);
        break;
      }
      case "selections": {
        if (
          !Array.isArray(data.selections) ||
          data.selections.length > 1000 ||
          !data.selections.length
        )
          break;
        const selections = [];
        for (const s of data.selections) {
          const coords = [
            s?.selectionStartLineNumber,
            s?.selectionStartColumn,
            s?.positionLineNumber,
            s?.positionColumn,
          ];
          if (!coords.every(Number.isSafeInteger)) return;
          const selection = new M.Selection(...coords);
          if (!validRange(selection)) return;
          selections.push(selection);
        }
        editor.setSelections(selections);
        break;
      }
      case "register":
        register(current, data);
        break;
      case "unregister":
        current.providers.get(data.handle)?.dispose();
        current.providers.delete(data.handle);
        break;
      case "result":
        current.pending.get(data.seq)?.(data.items);
        break;
    }
  }
  function launch() {
    if (session) return;
    const plugin = extensions.find((x) => x.id === picker.value);
    if (!plugin) return;
    const frame = document.createElement("iframe");
    frame.hidden = true;
    frame.src = "host/sandbox.html";
    const { port1, port2 } = new MessageChannel();
    const current = (session = {
      plugin,
      frame,
      port: port1,
      providers: new Map(),
      pending: new Map(),
    });
    show("正在啟動 " + plugin.id + "…");
    start.hidden = picker.disabled = execute.disabled = true;
    stop.hidden = false;
    current.timer = setTimeout(
      () => finish("啟動逾時，已停止主機", true),
      15000,
    );
    port1.onmessage = ({ data }) => receive(current, data);
    frame.onload = () => {
      if (session !== current) return;
      frame.onload = null;
      const languageId = model.getLanguageId();
      const filename =
        languageId === "dockerfile"
          ? "Dockerfile"
          : "main." + (suffix[languageId] || languageId);
      frame.contentWindow.postMessage(
        {
          type: "start",
          id: plugin.id,
          web: plugin.web,
          versionId: model.getVersionId(),
          lines: model.getLinesContent(),
          selections: editor.getSelections(),
          languageId,
          filename,
          EOL: model.getEOL(),
        },
        "*",
        [port2],
      );
      current.connected = true;
    };
    document.body.append(frame);
    editor.focus();
  }
  toggle.onclick = () => {
    panel.hidden = !panel.hidden;
    toggle.setAttribute("aria-expanded", String(!panel.hidden));
  };
  $("host-market").onclick = () => chrome.runtime.openOptionsPage();
  start.onclick = (e) => {
    if (e.isTrusted) launch();
  };
  stop.onclick = () => finish("已停止主機 · " + hint);
  execute.onclick = (e) => {
    if (!e.isTrusted || !session?.active || !commands.value) return;
    session.port.postMessage({ type: "command", id: commands.value });
    editor.focus();
  };
  editor.onDidChangeModelContent((event) => {
    if (session?.connected) session.port.postMessage({ type: "change", event });
  });
  editor.onDidChangeCursorSelection(() => {
    if (session?.connected)
      session.port.postMessage({
        type: "select",
        selections: editor.getSelections(),
      });
  });
  model.onDidChangeLanguage(() => finish("語言已切換，主機已停止。" + hint));
  window.addEventListener("pagehide", () => finish("已停止"));
  chrome.storage.onChanged.addListener(({ plugins }, area) => {
    if (area !== "local" || !plugins) return;
    finish("外掛清單已更新");
    load(plugins.newValue || []);
  });
  load(plugins);
}
