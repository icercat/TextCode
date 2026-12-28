import { unzipSync, strFromU8 } from "fflate";
import { parse } from "jsonc-parser";
const $ = (id) => document.getElementById(id);
function unpack(bytes) {
  let size = 0;
  const files = unzipSync(bytes, {
    filter: (f) => {
      if (!/^extension\/.*\.(json|code-snippets)$/i.test(f.name)) return false;
      if ((size += f.originalSize) > 20 * 1024 * 1024)
        throw Error("解壓後超過 20 MB");
      return true;
    },
  });
  function read(path) {
    const buf = files["extension/" + path.replace(/^\.\//, "")];
    if (!buf) throw Error("缺少 " + path);
    const errors = [],
      data = parse(strFromU8(buf).replace(/^\uFEFF/, ""), errors, {
        allowTrailingComma: true,
      });
    if (errors.length) throw Error("無法解析 " + path);
    return data;
  }
  const pkg = read("package.json"),
    c = pkg.contributes || {};
  if (!pkg.name || !pkg.publisher) throw Error("缺少套件識別碼");
  const id = pkg.publisher + "." + pkg.name,
    snippets = [],
    themes = [];
  for (const item of c.snippets || []) {
    for (const [name, s] of Object.entries(read(item.path))) {
      const body = Array.isArray(s.body) ? s.body.join("\n") : s.body;
      if (typeof body !== "string") continue;
      const scope = item.language
        ? [item.language]
        : (s.scope || "")
            .split(",")
            .map((x) => x.trim())
            .filter(Boolean);
      for (const prefix of [s.prefix].flat())
        if (typeof prefix === "string")
          snippets.push({ name, prefix, scope, body });
    }
  }
  const hex = (v) =>
    typeof v === "string" && /^#([a-f\d]{3,4}|[a-f\d]{6}|[a-f\d]{8})$/i.test(v);
  for (const t of c.themes || []) {
    const source = read(t.path);
    const colors = Object.fromEntries(
      Object.entries(source.colors || {}).filter(
        ([k, v]) => k.startsWith("editor") && hex(v),
      ),
    );
    const rules = [];
    if (Array.isArray(source.tokenColors))
      for (const { scope, settings } of source.tokenColors) {
        if (!scope || !hex(settings?.foreground)) continue;
        for (const token of [scope].flat().flatMap((s) => s.split(",")))
          rules.push({
            token: token.trim().split(".")[0],
            foreground: settings.foreground.slice(1),
          });
      }
    if (Object.keys(colors).length || rules.length)
      themes.push({
        id: id + "/" + t.path,
        label: t.label || t.path,
        data: {
          base: t.uiTheme === "vs" ? "vs" : "vs-dark",
          inherit: true,
          colors,
          rules,
        },
      });
  }
  if (!themes.length && !snippets.length)
    throw Error("此外掛沒有可用的程式碼片段或 JSON 佈景。");
  return { id, version: String(pkg.version || ""), snippets, themes };
}
let installed = [];
async function render() {
  const { plugins = [], theme = "" } = await chrome.storage.local.get([
    "plugins",
    "theme",
  ]);
  installed = plugins;
  $("count").textContent = plugins.length;
  refreshButtons();
  $("list").textContent = plugins.length ? "" : "尚未安裝外掛";
  $("theme").replaceChildren(new Option("Monaco 深色", ""));
  for (const plugin of plugins) {
    for (const t of plugin.themes)
      $("theme").add(new Option(t.label, t.id, false, t.id === theme));
    const row = document.createElement("section"),
      info = document.createElement("div"),
      remove = document.createElement("button");
    info.textContent =
      plugin.id +
      "  v" +
      plugin.version +
      " · " +
      plugin.snippets.length +
      " 個片段 / " +
      plugin.themes.length +
      " 個佈景";
    remove.textContent = "移除";
    remove.onclick = async () => {
      await chrome.storage.local.set({
        plugins: plugins.filter((p) => p.id !== plugin.id),
        theme: plugin.themes.some((t) => t.id === $("theme").value)
          ? ""
          : $("theme").value,
      });
      $("status").textContent = "已移除 " + plugin.id;
    };
    row.append(info, remove);
    $("list").append(row);
  }
}
$("pick").onclick = () => $("file").click();
$("file").onchange = async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  e.target.value = "";
  try {
    if (file.size > 25 * 1024 * 1024) throw Error("檔案超過 25 MB");
    const plugin = unpack(new Uint8Array(await file.arrayBuffer()));
    await install(plugin);
  } catch (err) {
    $("status").textContent = "安裝失敗 · " + err.message;
  }
};
$("theme").onchange = (e) =>
  chrome.storage.local.set({ theme: e.target.value });
chrome.storage.onChanged.addListener(render);
const registry = "https://open-vsx.org";
let offset = 0,
  controller,
  cards = [];
const limit = 12;
async function install(plugin) {
  await navigator.locks.request("plugins", async () => {
    const { plugins = [] } = await chrome.storage.local.get("plugins");
    await chrome.storage.local.set({
      plugins: [
        ...plugins.filter(
          (p) => p.id.toLowerCase() !== plugin.id.toLowerCase(),
        ),
        plugin,
      ],
    });
  });
  $("status").textContent =
    "已安裝 " +
    plugin.id +
    " · " +
    plugin.snippets.length +
    " 個片段 / " +
    plugin.themes.length +
    " 個佈景";
}
function refreshButtons() {
  for (const { button, id, version } of cards) {
    const old = installed.find((p) => p.id.toLowerCase() === id);
    button.disabled = old?.version === version;
    button.textContent = button.disabled ? "已安裝" : old ? "更新" : "安裝";
  }
}
async function request(url, signal, timeout = 15000) {
  if (new URL(url).origin !== registry) throw Error("無效的外掛來源");
  const res = await fetch(url, {
    credentials: "omit",
    referrerPolicy: "no-referrer",
    signal: AbortSignal.any([signal, AbortSignal.timeout(timeout)]),
  });
  if (!res.ok) throw Error("Open VSX 回應 " + res.status);
  return res;
}
async function download(ext, id, button) {
  button.disabled = true;
  button.textContent = "安裝中";
  try {
    const res = await request(
      ext.files.download,
      new AbortController().signal,
      45000,
    );
    const reader = res.body.getReader(),
      chunks = [];
    let size = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if ((size += value.length) > 25 * 1024 * 1024) {
        await reader.cancel();
        throw Error("檔案超過 25 MB");
      }
      chunks.push(value);
    }
    const plugin = unpack(new Uint8Array(await new Blob(chunks).arrayBuffer()));
    if (plugin.id.toLowerCase() !== id || plugin.version !== ext.version)
      throw Error("套件資訊與商城不一致");
    await install(plugin);
  } catch (err) {
    $("status").textContent = "無法安裝 " + id + " · " + err.message;
  } finally {
    refreshButtons();
  }
}
async function card(ext, signal) {
  const node = $("entry").content.firstElementChild.cloneNode(true),
    get = (s) => node.querySelector(s);
  const id = (ext.namespace + "." + ext.name).toLowerCase(),
    button = get("button");
  get("a").textContent = ext.displayName || ext.name;
  get("a").href =
    registry +
    "/extension/" +
    [ext.namespace, ext.name].map(encodeURIComponent).join("/");
  get("small").textContent =
    ext.namespace +
    " · v" +
    ext.version +
    " · " +
    Number(ext.downloadCount).toLocaleString() +
    " 次下載";
  get("p").textContent = ext.description;
  get(".badge").textContent = (ext.displayName || ext.name)
    .slice(0, 2)
    .toUpperCase();
  $("results").append(node);
  try {
    const url = new URL(ext.files.download);
    url.pathname = url.pathname.replace(/[^/]+$/, "package.json");
    const { contributes: c = {} } = await (await request(url, signal)).json();
    if (signal.aborted) return;
    const features = [
      c.snippets?.length && "程式碼片段",
      c.themes?.length && "色彩佈景",
    ].filter(Boolean);
    if (!features.length) {
      button.textContent = "不支援";
      return;
    }
    get("span").textContent = features.join(" · ");
    cards.push({ button, id, version: ext.version });
    button.onclick = () => download(ext, id, button);
    refreshButtons();
  } catch {
    button.textContent = "無法檢查";
    button.disabled = false;
    button.onclick = () => search(offset);
  }
}
let term = "",
  category = "";
async function search(start) {
  controller?.abort();
  controller = new AbortController();
  const { signal } = controller;
  cards = [];
  offset = start;
  $("results").replaceChildren();
  $("result").textContent = "正在搜尋 Open VSX…";
  $("next").disabled = $("prev").disabled = true;
  const params = new URLSearchParams({
    category,
    size: limit,
    offset,
    sortBy: term ? "relevance" : "downloadCount",
    sortOrder: "desc",
  });
  if (term) params.set("query", term);
  try {
    const data = await (
      await request(registry + "/api/-/search?" + params, signal)
    ).json();
    if (signal.aborted) return;
    $("prev").disabled = !start;
    $("next").disabled = start + limit >= data.totalSize;
    $("result").textContent = data.totalSize
      ? "Open VSX · " +
        data.totalSize +
        " 筆　 第 " +
        (1 + start / limit) +
        " 頁"
      : "找不到外掛，請更換分類或關鍵字。";
    for (const ext of data.extensions) card(ext, signal);
  } catch {
    if (!signal.aborted)
      $("result").textContent =
        "無法連線到 Open VSX，請按搜尋重試或從 VSIX 安裝。";
  }
}
$("prev").onclick = () => search(offset - limit);
$("next").onclick = () => search(offset + limit);
function submit() {
  term = $("query").value.trim();
  category = $("category").value;
  search(0);
}
$("search").onsubmit = (e) => {
  e.preventDefault();
  submit();
};
$("category").onchange = submit;
render();
submit();
