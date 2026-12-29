import { report } from "./compatibility.js";
import { unpack, Incompatible } from "./vsix.js";
import {
  check,
  details,
  download,
  idOf,
  limit,
  pageUrl,
  readme,
  registryURL,
  recommended,
  searchRegistry,
} from "./registry.js";
const $ = (id) => document.getElementById(id);
function el(tag, text, cls) {
  const node = document.createElement(tag);
  if (text != null) node.textContent = text;
  if (cls) node.className = cls;
  return node;
}
const icon = (name) => el("i", null, "codicon codicon-" + name);
function action(text, fn, cls = "primary") {
  const btn = el("button", text, cls);
  btn.onclick = fn;
  return btn;
}
function link(text, url) {
  const a = el("a", text);
  a.href = url;
  a.target = "_blank";
  a.rel = "noopener noreferrer";
  return a;
}
function announce(text) {
  $("status").textContent = $("status").title = text;
}
const languages = el("select");
fillLanguages(languages);
const available = new Set(Array.from(languages.options, (o) => o.value));
const compact = new Intl.NumberFormat("en", {
  notation: "compact",
  maximumFractionDigits: 1,
});
const number = new Intl.NumberFormat("zh-TW");
const labels = {
  web: ["Web 試用", "beaker"],
  ready: ["可匯入", "check"],
  partial: ["部分支援", "warning"],
  blocked: ["不支援", "circle-slash"],
  unknown: ["無法檢查", "error"],
  checking: ["檢查中", "sync"],
};
const key = (ext) => idOf(ext).toLowerCase();
let installed = [],
  results = [],
  suggestions = [],
  active,
  controller,
  detailController,
  offset = 0,
  timer,
  view = "readme";
const installing = new Set();
function logo(node, ext) {
  const fallback = () => node.replaceChildren(icon("extensions"));
  fallback();
  if (!ext.files?.icon) return;
  try {
    const image = el("img");
    image.alt = "";
    image.referrerPolicy = "no-referrer";
    image.onerror = () => {
      if (image.parentNode === node) fallback();
    };
    image.src = registryURL(ext.files.icon);
    node.replaceChildren(image);
  } catch {}
}
function describe(info) {
  const { state, supported, unsupported } = info;
  if (state === "checking") return "正在讀取外掛宣告…";
  if (state === "unknown") return "無法讀取這個版本的套件資訊，請重試。";
  const text = [];
  if (supported.length)
    text.push(
      (state === "partial" ? "僅能匯入" : "") + supported.join("、") + "。",
    );
  if (unsupported.length) {
    if (state === "blocked")
      text.push("此版本沒有可用的片段、佈景或 Web 入口。");
    text.push(
      "不支援" +
        (unsupported.length > 3
          ? unsupported.slice(0, 3).join("、") +
            " 等 " +
            unsupported.length +
            " 項"
          : unsupported.join("、")) +
        "。",
    );
  }
  if (state === "web")
    text.push(
      "安裝後需在編輯器手動啟動，外掛可讀寫目前草稿。只執行可信外掛，部分 VS Code API 尚未支援。",
    );
  if (supported.includes("色彩佈景"))
    text.push("佈景只套用編輯器配色與近似語法色彩。");
  return text.join("");
}
function makeRow(ext, local = false) {
  const row = $("entry").content.firstElementChild.cloneNode(true);
  const get = (s) => row.querySelector(s);
  const item = {
    row,
    ext,
    local,
    info: ext.compatibility || { state: "checking" },
  };
  logo(get(".logo"), ext);
  const title = ext.displayName || ext.name;
  get("b").textContent = title;
  row.title = title + " v" + ext.version;
  if (ext.downloadCount != null)
    get("small").append(
      icon("cloud-download"),
      compact.format(ext.downloadCount),
    );
  if (ext.averageRating)
    get("small").append(icon("star-full"), ext.averageRating.toFixed(1));
  if (ext.verified) get(".author").append(icon("verified-filled"));
  get(".author").append(ext.namespace);
  get("p").textContent = local
    ? "v" + ext.version + " · " + summary(ext)
    : ext.description;
  row.tabIndex = 0;
  row.setAttribute("aria-label", title + "，查看詳細資料");
  row.onclick = (e) => {
    if (!e.target.closest("button")) select(item, true);
  };
  row.onkeydown = (e) => {
    if (e.target !== row) return;
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      select(item, true);
    }
    if (["ArrowUp", "ArrowDown"].includes(e.key)) {
      e.preventDefault();
      const rows = [
        ...document.querySelectorAll(".entry:not([hidden])"),
      ].filter((r) => r.offsetHeight);
      const next = rows[rows.indexOf(row) + (e.key === "ArrowUp" ? -1 : 1)];
      if (next) {
        next.focus();
        next.click();
      }
    }
  };
  return item;
}
function paint(item) {
  const { row, ext, local, info } = item;
  const { state } = info;
  const [label, symbol] = labels[state];
  const badge = row.querySelector(".state");
  badge.className = "state " + state;
  badge.replaceChildren(icon(symbol), label);
  badge.title = describe(info);
  const btn = row.querySelector("button");
  const old = installed.find((p) => key(p.ext) === key(ext));
  const busy = installing.has(key(ext));
  const same =
    old?.ext.version === ext.version && (state !== "web" || !!old.ext.web);
  btn.hidden = false;
  btn.disabled = busy;
  btn.title = "";
  if (local) {
    btn.textContent = "移除";
    btn.className = "primary secondary";
    btn.onclick = () => change(ext, true);
  } else if (state === "unknown") {
    btn.textContent = "重試";
    btn.onclick = () => probe(item, controller.signal);
  } else if (["ready", "partial", "web"].includes(state)) {
    btn.textContent = busy
      ? "安裝中…"
      : same
        ? "已安裝"
        : old
          ? "更新"
          : "安裝";
    btn.disabled = busy || same;
    btn.title = state === "partial" ? "僅匯入" + info.supported.join("、") : "";
    btn.onclick = () => change(ext, false, item);
  } else btn.hidden = true;
  if (active !== item) return;
  const notice = $("notice");
  notice.className = state;
  const message = el("div");
  message.append(el("b", label), el("span", badge.title));
  if (key(ext) === "ms-python.python") {
    message.append(
      el(
        "p",
        "TextCode 已內建 Python 3.14。在工具列開啟直譯器，將編輯器語言切換為 Python，按 F5 即可執行，無須安裝此外掛。",
        "ready",
      ),
    );
  }
  notice.replaceChildren(icon(symbol), message);
  const actions = $("actions");
  actions.replaceChildren();
  if (!btn.hidden && !local && (!same || state === "unknown")) {
    const copy = action(btn.textContent, btn.onclick);
    copy.disabled = btn.disabled;
    actions.append(copy);
  }
  if (old) {
    actions.append(
      action("解除安裝", () => change(old.ext, true), "secondary"),
    );
    if (old.ext.themes.length)
      actions.append(action("設定色彩佈景", pickTheme, "secondary"));
  }
  if (!local || ext.market)
    actions.append(link("在 Open VSX 開啟 ↗", pageUrl(ext)));
  if (view === "features") renderDocument();
}
function select(item, explicit = false) {
  detailController?.abort();
  active?.row.classList.remove("active");
  active = item;
  $("welcome").hidden = !!item;
  $("detail").hidden = !item;
  $("tab").hidden = !item;
  if (!item) {
    document.body.classList.remove("show-detail");
    return;
  }
  if (explicit) document.body.classList.add("show-detail");
  item.row.classList.add("active");
  const { ext, local } = item;
  $("detail").scrollTop = 0;
  $("caption").textContent = "擴充功能：" + (ext.displayName || ext.name);
  $("name").textContent = ext.displayName || ext.name;
  $("desc").textContent = ext.description || (local ? summary(ext) : "");
  logo($("logo"), ext);
  const author = el("span", ext.namespace);
  if (ext.verified) {
    const mark = icon("verified-filled");
    mark.title = "Open VSX 已驗證發行者";
    author.prepend(mark);
  }
  $("publisher").replaceChildren(author);
  if (ext.downloadCount != null) {
    const downloads = el("span", number.format(ext.downloadCount) + " 次下載");
    downloads.prepend(icon("cloud-download"));
    $("publisher").append(downloads);
  }
  if (ext.averageRating) {
    const stars = el("span"),
      rating = el("span", null, "stars");
    for (let n = 1; n <= 5; n++)
      rating.append(
        icon(
          n <= Math.round(ext.averageRating * 2) / 2
            ? "star-full"
            : n - ext.averageRating <= 0.75
              ? "star-half"
              : "star-empty",
        ),
      );
    stars.append(
      rating,
      ext.averageRating.toFixed(1) + " (" + ext.reviewCount + ")",
    );
    $("publisher").append(stars);
  }
  view = "readme";
  paint(item);
  renderMeta();
  renderDocument();
  if ((local && !ext.market) || item.loaded) return;
  detailController = new AbortController();
  loadDetails(item, detailController.signal);
}
async function loadDetails(item, signal) {
  try {
    const meta = await details(item.ext, signal);
    if (signal.aborted) return;
    item.meta = meta;
    renderMeta();
    if (view === "versions") renderDocument();
    if (meta.files?.readme) item.doc = await readme(meta.files.readme, signal);
  } catch {
    if (signal.aborted) return;
    item.error = true;
  }
  if (!signal.aborted) {
    item.loaded = true;
    renderDocument();
  }
}
function renderMeta() {
  const { ext, meta } = active;
  const box = $("metadata");
  box.replaceChildren(el("h3", "更多資訊"));
  function field(label, value) {
    const p = el("p", value);
    box.append(el("small", label), p);
    return p;
  }
  const copy = action(
    "",
    async () => {
      try {
        await navigator.clipboard.writeText(idOf(ext));
        announce("已複製 " + idOf(ext));
      } catch {
        announce("請選取識別碼並手動複製");
      }
    },
    "",
  );
  copy.append(icon("copy"));
  copy.title = "複製識別碼";
  copy.setAttribute("aria-label", copy.title);
  field("識別碼", idOf(ext)).append(copy);
  field("版本", ext.version);
  if (ext.timestamp || meta?.timestamp)
    field(
      "上次更新",
      new Date(ext.timestamp || meta.timestamp).toLocaleDateString("zh-TW"),
    );
  if (meta?.license) field("授權", meta.license);
  if (meta?.categories?.length) {
    box.append(el("h3", "類別"));
    for (const c of meta.categories) box.append(el("span", c, "tag"));
  }
  if (meta) {
    box.append(el("h3", "資源"));
    for (const [label, url] of [
      ["Marketplace", pageUrl(ext)],
      ["原始碼", meta.repository],
      ["問題回報", meta.bugs],
      ["首頁", meta.homepage],
    ])
      if (typeof url === "string" && /^https:\/\//i.test(url))
        box.append(link(label + " ↗", url));
  }
}
function renderDocument() {
  for (const b of $("tabs").children)
    b.setAttribute("aria-pressed", b.dataset.view === view);
  const doc = $("document");
  doc.replaceChildren();
  const { info, ext, local, doc: content, loaded, meta, error } = active;
  const offline = local && !ext.market;
  const pending = !offline && !loaded;
  if (view === "readme") {
    if (content?.textContent.trim()) doc.append(content.cloneNode(true));
    else if (pending) doc.append(el("p", "正在載入說明文件…"));
    else {
      doc.append(
        el("h1", ext.displayName || ext.name),
        el("p", ext.description || (local ? summary(ext) : "")),
      );
      if (!offline)
        doc.append(
          el("p", error ? "無法載入說明文件。" : "發行者沒有提供說明文件。"),
        );
      if (offline) doc.append(el("p", "從本機 VSIX 安裝。"));
    }
  } else if (view === "features") {
    if (!info.supported) {
      doc.append(el("p", describe(info)));
      return;
    }
    for (const [title, items, cls] of [
      ["可匯入", info.supported, "ready"],
      ["不支援", info.unsupported, "blocked"],
    ]) {
      doc.append(el("h2", title));
      const list = el("ul");
      for (const name of items) list.append(el("li", name, cls));
      doc.append(items.length ? list : el("p", "無"));
    }
    doc.append(
      el(
        "p",
        "Web 試用表示套件宣告瀏覽器入口。主機可試跑單檔 CommonJS，支援命令、文字修改、補全和懸停說明。無法使用 Node.js、檔案系統或網路。",
      ),
    );
  } else {
    doc.append(el("h2", "版本歷程"));
    if (pending && !meta) {
      doc.append(el("p", "正在載入版本…"));
      return;
    }
    const versions = Object.keys(meta?.allVersions || {}).filter((v) =>
      /^\d+\./.test(v),
    );
    const list = el("ul");
    for (const version of versions.length ? versions : [ext.version])
      list.append(
        el("li", version + (version === ext.version ? " · 目前查看" : "")),
      );
    doc.append(list);
    if (!meta)
      doc.append(
        el("p", offline ? "本機 VSIX 僅顯示安裝版本。" : "無法載入其他版本。"),
      );
  }
}
function summary(plugin) {
  return (
    plugin.snippets.length +
    " 個片段 / " +
    plugin.themes.length +
    " 個佈景" +
    (plugin.web ? " · 在編輯器開啟「擴充功能主機」試用" : "")
  );
}
async function renderInstalled() {
  const { plugins = [], theme = "" } = await chrome.storage.local.get([
    "plugins",
    "theme",
  ]);
  installed = plugins.map((p) => {
    const [namespace, ...name] = p.id.split(".");
    return makeRow(
      {
        namespace,
        name: name.join("."),
        ...p,
        ...p.market,
        compatibility:
          p.compatibility ||
          report(
            [
              p.snippets.length && "程式碼片段",
              p.themes.length && "色彩佈景",
            ].filter(Boolean),
            [],
          ),
      },
      true,
    );
  });
  $("count").textContent = installed.length;
  $("list").replaceChildren(...installed.map((i) => i.row));
  $("theme").replaceChildren(new Option("Monaco 深色", ""));
  for (const p of plugins)
    for (const t of p.themes)
      $("theme").add(new Option(t.label, t.id, false, t.id === theme));
  if (active?.local) {
    const id = key(active.ext);
    select(
      installed.find((i) => key(i.ext) === id) ||
        results.find((i) => !i.row.hidden && key(i.ext) === id),
    );
  }
  for (const item of [...installed, ...results, ...suggestions]) paint(item);
}
async function change(ext, remove, item) {
  const id = key(ext);
  if (installing.has(id)) return;
  installing.add(id);
  const refresh = () =>
    [...installed, ...results, ...suggestions]
      .filter((i) => key(i.ext) === id)
      .forEach(paint);
  refresh();
  try {
    const plugin = item ? await download(ext, available) : ext;
    await navigator.locks.request("plugins", async () => {
      const { plugins = [], theme = "" } = await chrome.storage.local.get([
        "plugins",
        "theme",
      ]);
      const next = plugins.filter((p) => p.id.toLowerCase() !== id);
      if (!remove) next.push(plugin);
      const update = { plugins: next };
      if (theme && !next.some((p) => p.themes.some((t) => t.id === theme)))
        update.theme = "";
      await chrome.storage.local.set(update);
    });
    if (item) {
      item.info = plugin.compatibility;
      applyFilter();
    }
    if (!remove) $("installed").open = true;
    announce(
      remove
        ? "已移除 " + plugin.id
        : "已安裝 " + plugin.id + " · " + summary(plugin),
    );
  } catch (err) {
    if (item && err instanceof Incompatible) {
      item.info = report([], [err.message]);
      applyFilter();
    }
    announce((remove ? "移除失敗" : "安裝失敗") + " · " + err.message);
  } finally {
    installing.delete(id);
    refresh();
  }
}
$("pick").onclick = () => $("file").click();
$("file").onchange = async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  e.target.value = "";
  try {
    if (file.size > 25 * 1024 * 1024) throw Error("檔案超過 25 MB");
    const plugin = unpack(new Uint8Array(await file.arrayBuffer()), available);
    const [namespace, ...name] = plugin.id.split(".");
    await change({ ...plugin, namespace, name: name.join(".") }, false);
  } catch (err) {
    announce("安裝失敗 · " + err.message);
  }
};
function pickTheme() {
  $("theme").focus();
  $("theme").showPicker?.();
}
$("palette").onclick = pickTheme;
$("theme").onchange = async (e) => {
  await chrome.storage.local.set({ theme: e.target.value });
  announce("佈景將在下次開啟編輯器時生效");
};
chrome.storage.onChanged.addListener((changes) => {
  if (changes.plugins) renderInstalled();
  else if (changes.theme) $("theme").value = changes.theme.newValue;
});

async function probe(item, signal) {
  item.info = { state: "checking" };
  paint(item);
  try {
    item.info = await check(item.ext, available, signal);
  } catch {
    if (signal.aborted) return;
    item.info = { state: "unknown" };
  }
  if (signal.aborted) return;
  paint(item);
  applyFilter();
}
function applyFilter() {
  const filter = $("filter").value;
  for (const item of results) {
    const { state } = item.info;
    item.row.hidden =
      filter === "usable"
        ? !["ready", "partial", "web"].includes(state)
        : !!filter && state !== filter;
  }
  const first = results.find((item) => !item.row.hidden);
  if (
    active?.row.hidden ||
    (filter && suggestions.includes(active)) ||
    (!active && first && !$("scroll").dataset.closed)
  )
    select(first);
  $("suggestions").hidden = !!filter || !suggestions.length;
  if (!results.length) return;
  $("empty").hidden = !!first;
  $("empty").textContent = results.some(
    (item) => item.info.state === "checking",
  )
    ? "正在檢查相容性…"
    : "本頁沒有符合條件的外掛。請切換頁面或篩選條件。";
}
async function loadSuggestions(signal) {
  const items = await Promise.allSettled(
    ["GitHub/github-vscode-theme", "EricSia/pythonsnippets3"].map(
      async (id) => {
        const ext = await recommended(id, signal);
        const info = await check(ext, available, signal);
        if (!info.supported.length) return null;
        const item = makeRow(ext);
        item.info = info;
        return item;
      },
    ),
  );
  if (signal.aborted) return;
  suggestions = items.map((result) => result.value).filter(Boolean);
  suggestions.forEach(paint);
  $("recommendations").replaceChildren(...suggestions.map((i) => i.row));
  $("suggestions").hidden = !!$("filter").value || !suggestions.length;
}
async function search(start = 0) {
  clearTimeout(timer);
  controller?.abort();
  controller = new AbortController();
  const { signal } = controller;
  offset = start;
  results = [];
  $("scroll").scrollTop = 0;
  delete $("scroll").dataset.closed;
  $("results").replaceChildren();
  $("empty").hidden = false;
  $("empty").textContent = "正在搜尋 Open VSX…";
  $("result").textContent = $("page").textContent = "";
  $("next").disabled = $("prev").disabled = true;
  select(null);
  suggestions = [];
  $("suggestions").hidden = true;
  $("recommendations").replaceChildren();
  if (
    !start &&
    !$("query").value.trim() &&
    !$("category").value &&
    !$("sort").value
  )
    loadSuggestions(signal);
  try {
    const data = await searchRegistry(
      {
        term: $("query").value.trim(),
        category: $("category").value,
        sort: $("sort").value,
        offset,
      },
      signal,
    );
    if (signal.aborted) return;
    $("prev").disabled = !start;
    $("next").disabled = start + limit >= data.totalSize;
    $("result").textContent = number.format(data.totalSize);
    $("page").textContent = data.totalSize
      ? "第 " +
        (1 + start / limit) +
        " / " +
        Math.ceil(data.totalSize / limit) +
        " 頁"
      : "";
    $("empty").textContent = "找不到擴充功能，請更換關鍵字或分類。";
    results = data.extensions.map((ext) => makeRow(ext));
    $("results").replaceChildren(...results.map((i) => i.row));
    applyFilter();
    for (const item of results) probe(item, signal);
  } catch {
    if (!signal.aborted) {
      $("empty").textContent =
        "無法連線到 Open VSX。請重新整理或從 VSIX 安裝。";
      $("prev").disabled = !start;
    }
  }
}
function focusSearch() {
  document.body.classList.remove("show-detail");
  $("query").focus();
  $("query").select();
}
$("focus").onclick = $("browse").onclick = $("home").onclick = focusSearch;
$("tabs").onclick = (e) => {
  if (!e.target.dataset.view) return;
  view = e.target.dataset.view;
  renderDocument();
};
$("back").onclick = () => document.body.classList.remove("show-detail");
$("close").onclick = () => {
  $("scroll").dataset.closed = "true";
  select(null);
};
$("prev").onclick = () => search(offset - limit);
$("next").onclick = () => search(offset + limit);
$("refresh").onclick = () => search(offset);
$("search").onsubmit = (e) => {
  e.preventDefault();
  search();
};
$("query").oninput = () => {
  clearTimeout(timer);
  timer = setTimeout(() => search(), 350);
};
$("category").onchange = $("sort").onchange = () => search();
$("filter").onchange = () => {
  delete $("scroll").dataset.closed;
  applyFilter();
};
$("clear").onclick = () => {
  for (const field of ["query", "category", "filter", "sort"])
    $(field).value = "";
  focusSearch();
  search();
};
document.onkeydown = (e) => {
  if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === "x") {
    e.preventDefault();
    focusSearch();
  }
  if (e.key === "Escape" && document.body.classList.contains("show-detail"))
    $("back").click();
};
renderInstalled();
search();
