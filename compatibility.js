const names = {
  commands: "命令",
  menus: "選單",
  configuration: "設定",
  configurationDefaults: "預設設定",
  keybindings: "鍵盤快速鍵",
  debuggers: "偵錯工具",
  views: "檢視",
  viewsContainers: "檢視容器",
  grammars: "TextMate 語法",
  languages: "語言定義",
  iconThemes: "檔案圖示佈景",
  productIconThemes: "產品圖示佈景",
  semanticTokenScopes: "語意權杖",
  taskDefinitions: "工作定義",
  notebooks: "筆記本",
  terminal: "終端機",
  jsonValidation: "JSON 驗證",
  walkthroughs: "逐步解說",
  problemMatchers: "問題比對器",
  colors: "介面色彩",
};
export const webLabel = "Web 擴充功能主機（實驗性）";
export function webEntry(pkg) {
  if (typeof pkg.browser !== "string" || pkg.extensionDependencies?.length)
    return;
  const path = pkg.browser.replace(/^\.\//, "");
  if (
    !/^[\w@.+/-]+$/.test(path) ||
    path.split("/").some((x) => !x || x === "." || x === "..") ||
    /\.(mjs|json|ts|wasm)$/i.test(path)
  )
    return;
  return path.endsWith(".js") || path.endsWith(".cjs") ? path : path + ".js";
}
export function inspect(pkg, languages) {
  const supported = [],
    unsupported = new Set();
  const web = webEntry(pkg);
  if (web) supported.push(webLabel);
  else if (pkg.browser) unsupported.add("Web 入口無法獨立載入");
  else if (pkg.main || pkg.activationEvents?.length)
    unsupported.add("需要桌面版主機或缺少 Web 入口");
  if (pkg.extensionPack?.length) unsupported.add("擴充功能套件組");
  if (pkg.extensionDependencies?.length) unsupported.add("相依外掛");
  const c = pkg.contributes || {};
  for (const key of Object.keys(c)) {
    if (web && key === "commands") continue;
    if (key !== "themes" && key !== "snippets") {
      unsupported.add(Object.hasOwn(names, key) ? names[key] : key);
    }
  }
  for (const [kind, label, format] of [
    ["snippets", "程式碼片段", /\.(json|code-snippets)$/i],
    ["themes", "色彩佈景", /\.json$/i],
  ]) {
    let usable = false;
    if (!Array.isArray(c[kind])) continue;
    for (const item of c[kind]) {
      if (!format.test(item?.path)) unsupported.add(label + "（格式不支援）");
      else if (
        kind === "snippets" &&
        item.language &&
        !languages.has(item.language)
      )
        unsupported.add("片段語言 " + item.language);
      else usable = true;
    }
    if (usable) supported.push(label);
  }
  if (!supported.length && !unsupported.size) unsupported.add("未列出可用功能");
  return report(supported, [...unsupported]);
}
export function report(supported, unsupported) {
  return {
    supported,
    unsupported,
    state: supported.includes(webLabel)
      ? "web"
      : !supported.length
        ? "blocked"
        : unsupported.length
          ? "partial"
          : "ready",
  };
}
