const $ = (id) => document.getElementById(id);

export function mountTerminal(editor, enabled) {
  const model = editor.getModel();
  let session;
  const panel = $("terminal"),
    output = $("output"),
    input = $("stdin"),
    form = $("console-input");
  function visible(show) {
    panel.hidden = !show;
    $("terminal-toggle").setAttribute("aria-expanded", String(show));
    if (show && !form.hidden) input.focus();
    else editor.focus();
  }
  function state(text, cls = "") {
    $("run-state").textContent = text;
    $("run-state").className = cls;
  }
  function append(text, kind) {
    const span = document.createElement("span");
    span.className = kind;
    span.textContent = text;
    output.append(span);
    $("screen").scrollTop = $("screen").scrollHeight;
  }
  function finish(message, cls) {
    if (!session) return;
    clearTimeout(session.timer);
    session.port.close();
    session.frame.remove();
    session.abort.abort();
    session = null;
    $("run").hidden = false;
    $("stop").hidden = form.hidden = true;
    input.value = "";
    state(message, cls);
  }
  function timeout(ms) {
    clearTimeout(session.timer);
    session.timer = setTimeout(() => finish("執行逾時，已停止", "error"), ms);
  }
  function failure(text) {
    append(text + "\n", "stderr");
    finish("無法執行", "error");
  }
  function receive({ data }) {
    if (!session || typeof data?.text !== "string") return;
    const { type, text } = data;
    if (type === "ready") {
      state("執行中");
      timeout(30000);
    } else if (type === "input") {
      clearTimeout(session.timer);
      state("等待輸入");
      form.hidden = false;
      visible(true);
    } else if (type === "stdout" || type === "stderr") {
      append(text, type);
    } else if (type === "limit") {
      finish("輸出已達上限，已停止", "error");
    } else if (type === "exit") {
      finish(
        text === "0" ? "執行完成" : "結束代碼 " + text,
        text === "0" ? "success" : "error",
      );
    } else if (type === "failure") failure(text);
  }
  async function run() {
    if (
      !enabled ||
      session ||
      model.getLanguageId() !== "python" ||
      document.querySelector("dialog").open
    )
      return;
    visible(true);
    output.replaceChildren();
    state("啟動 Python…");
    $("run").hidden = true;
    $("stop").hidden = false;
    const source = model.getValue();
    const frame = document.createElement("iframe");
    frame.hidden = true;
    frame.src = "python/sandbox.html";
    const { port1, port2 } = new MessageChannel();
    const abort = new AbortController();
    const current = (session = { frame, port: port1, abort });
    timeout(30000);
    port1.onmessage = (event) => {
      if (session === current) receive(event);
    };
    const ready = new Promise((resolve) => (frame.onload = resolve));
    document.body.append(frame);
    async function asset(name) {
      const res = await fetch("python/" + name, { signal: abort.signal });
      if (!res.ok) throw Error("無法讀取 " + name);
      return res.arrayBuffer();
    }
    try {
      const [wasm, stdlib, lock] = await Promise.all([
        asset("pyodide.asm.wasm"),
        asset("python_stdlib.zip"),
        asset("pyodide-lock.json"),
        ready,
      ]);
      if (session !== current) return;
      frame.contentWindow.postMessage(
        {
          type: "start",
          source,
          wasm,
          stdlib,
          lock: new TextDecoder().decode(lock),
        },
        "*",
        [port2, wasm, stdlib],
      );
    } catch (err) {
      if (session === current) failure(String(err));
    }
  }
  function stop() {
    finish("已停止");
    editor.focus();
  }
  function sync() {
    $("python").hidden = !enabled || model.getLanguageId() !== "python";
    if ($("python").hidden) {
      finish("已停止");
      visible(false);
    }
  }
  sync();
  model.onDidChangeLanguage(sync);
  chrome.storage.onChanged.addListener(({ pythonEnabled }, area) => {
    if (pythonEnabled && area === "local") {
      enabled = pythonEnabled.newValue !== false;
      sync();
    }
  });
  window.addEventListener("pagehide", () => finish("已停止"));
  $("run").onclick = (e) => {
    if (e.isTrusted) run();
  };
  $("stop").onclick = stop;
  $("terminal-toggle").onclick = () => visible(panel.hidden);
  $("hide-terminal").onclick = () => visible(false);
  $("maximize").onclick = () => panel.classList.toggle("large");
  $("clear-output").onclick = () => output.replaceChildren();
  function submit(eof = false) {
    if (!session || form.hidden) return;
    const text = eof ? undefined : input.value;
    append((eof ? "^D" : text) + "\n", "input");
    form.hidden = true;
    input.value = "";
    session.port.postMessage({ type: "line", text });
    state("執行中");
    timeout(30000);
    editor.focus();
  }
  form.onsubmit = (e) => {
    e.preventDefault();
    submit();
  };
  $("eof").onclick = () => submit(true);
  input.onkeydown = (e) => {
    if (e.ctrlKey && e.key === "d") {
      e.preventDefault();
      submit(true);
    }
  };
  document.addEventListener(
    "keydown",
    (e) => {
      if (
        e.isTrusted &&
        e.key === "F5" &&
        !e.ctrlKey &&
        !e.altKey &&
        !e.metaKey &&
        !$("python").hidden
      ) {
        e.preventDefault();
        e.stopPropagation();
        if (!e.repeat) e.shiftKey ? stop() : run();
      }
    },
    true,
  );
}
