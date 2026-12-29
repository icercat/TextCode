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
export function inspect(pkg, languages) {
  const supported = [],
    unsupported = new Set();
  if (pkg.main || pkg.browser || pkg.activationEvents?.length)
    unsupported.add("執行外掛程式（需要 VS Code 擴充功能主機）");
  if (pkg.extensionPack?.length) unsupported.add("擴充功能套件組");
  if (pkg.extensionDependencies?.length) unsupported.add("相依外掛");
  const c = pkg.contributes || {};
  for (const key of Object.keys(c)) {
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
    state: !supported.length
      ? "blocked"
      : unsupported.length
        ? "partial"
        : "ready",
  };
}
