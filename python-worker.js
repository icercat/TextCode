import { loadPyodide } from "pyodide";
import createPyodideModule from "pyodide/pyodide.asm.mjs";
import bootstrap from "./python-bootstrap.py";

const send = (type, text = "") => postMessage({ type, text });
let answer;
function readInput() {
  return new Promise((resolve) => {
    answer = resolve;
    send("input");
  });
}

// Batch writes from print loops, but always flush before an input prompt.
let buffer = "",
  stream = "stdout",
  last = -Infinity,
  total = 0;
function flush() {
  if (buffer) send(stream, buffer);
  buffer = "";
  last = performance.now();
}
function write(type, text) {
  if (total >= 65536) return;
  if (stream !== type) flush();
  stream = type;
  buffer += text.slice(0, 65536 - total);
  total += text.length;
  if (buffer.length >= 4096 || performance.now() - last > 50) flush();
  if (total >= 65536) {
    flush();
    send("limit");
  }
}
async function run({ source, wasm, stdlib, lock }) {
  // Supply the two binary resources directly. No runtime network fetches.
  const base = "https://offline.invalid/";
  self.fetch = async (url) => {
    if (String(url) === base + "pyodide.asm.wasm")
      return new Response(wasm, {
        headers: { "Content-Type": "application/wasm" },
      });
    if (String(url) === base + "python_stdlib.zip") return new Response(stdlib);
    throw Error("本機 Python 無法連線到網路");
  };
  const py = await loadPyodide({
    indexURL: base,
    packageBaseUrl: base,
    lockFileContents: lock,
    createPyodideModule,
    jsglobals: Object.create(null),
  });
  py.registerJsModule("textcode_io", {
    read: () => {
      flush();
      return readInput();
    },
    write,
    flush,
  });
  const execute = py.runPython(bootstrap);
  send("ready");
  const code =
    typeof WebAssembly.promising === "function"
      ? await execute.callPromising(source)
      : execute(source);
  flush();
  send("exit", String(code));
}
onmessage = ({ data }) => {
  if (data.type === "start") {
    run(data).catch((e) => {
      flush();
      send("failure", String(e));
    });
  } else if (answer && data.type === "line") {
    answer(data.text);
    answer = null;
  }
};
