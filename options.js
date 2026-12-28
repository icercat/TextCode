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
async function render() {
  const { plugins = [], theme = "" } = await chrome.storage.local.get([
    "plugins",
    "theme",
  ]);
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
    const { plugins = [] } = await chrome.storage.local.get("plugins");
    await chrome.storage.local.set({
      plugins: [...plugins.filter((p) => p.id !== plugin.id), plugin],
    });
    $("status").textContent = "已安裝支援的內容 · " + plugin.id;
  } catch (err) {
    $("status").textContent = "安裝失敗 · " + err.message;
  }
};
$("theme").onchange = (e) =>
  chrome.storage.local.set({ theme: e.target.value });
chrome.storage.onChanged.addListener(render);
render();
