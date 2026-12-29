import { unzipSync, strFromU8 } from "fflate";
import { parse } from "jsonc-parser";
import { inspect, report, webEntry, webLabel } from "./compatibility.js";
export function unpack(bytes, languages) {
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
  const skipped = new Set(inspect(pkg, languages).unsupported);
  for (const item of c.snippets || []) {
    if (
      !/\.(json|code-snippets)$/i.test(item?.path) ||
      (item.language && !languages.has(item.language))
    )
      continue;
    try {
      for (const [name, s] of Object.entries(read(item.path))) {
        const body = Array.isArray(s.body) ? s.body.join("\n") : s.body;
        if (typeof body !== "string") continue;
        const scope = item.language
          ? [item.language]
          : (s.scope || "")
              .split(",")
              .map((x) => x.trim())
              .filter(Boolean);
        if (scope.some((lang) => !languages.has(lang))) {
          for (const lang of scope)
            if (!languages.has(lang)) skipped.add("片段語言 " + lang);
          if (!scope.some((lang) => languages.has(lang))) continue;
        }
        for (const prefix of [s.prefix].flat())
          if (typeof prefix === "string")
            snippets.push({ name, prefix, scope, body });
      }
    } catch {
      skipped.add("無法讀取片段 " + item.path);
    }
  }
  const hex = (v) =>
    typeof v === "string" && /^#([a-f\d]{3,4}|[a-f\d]{6}|[a-f\d]{8})$/i.test(v);
  for (const t of c.themes || []) {
    if (!/\.json$/i.test(t?.path)) continue;
    try {
      const source = read(t.path);
      if (source.include || typeof source.tokenColors === "string")
        skipped.add("外部佈景參照");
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
      else skipped.add("沒有可匯入的佈景色彩 " + t.path);
    } catch {
      skipped.add("無法讀取佈景 " + t.path);
    }
  }
  const entry = webEntry(pkg);
  let web;
  if (entry) {
    try {
      if (!/^[a-z0-9_-]+\.[a-z0-9_.-]+$/i.test(id))
        throw Error("外掛識別碼無效");
      const path = "extension/" + entry;
      let found = false;
      const source = unzipSync(bytes, {
        filter: (f) => {
          if (f.name !== path) return false;
          if (found || !f.originalSize || f.originalSize > 3 * 1024 * 1024)
            throw Error("Web 入口重複、空白或超過 3 MB");
          found = true;
          return true;
        },
      })[path];
      if (!source) throw Error("缺少 Web 入口 " + entry);
      const { name, publisher, version, engines, displayName } = pkg;
      const commands = Array.isArray(c.commands)
        ? c.commands
            .filter((x) => typeof x?.command === "string")
            .map(({ command, title }) => ({
              command,
              title: typeof title === "string" ? title : command,
            }))
        : [];
      web = {
        source: strFromU8(source),
        manifest: {
          name,
          publisher,
          version,
          engines,
          displayName,
          contributes: { commands },
        },
      };
    } catch (err) {
      skipped.add(err.message);
    }
  }
  if (!themes.length && !snippets.length && !web)
    throw new Incompatible(
      "沒有可用的片段、佈景或 Web 入口。" + [...skipped].join("、"),
    );
  return {
    id,
    ...(web ? { web } : {}),
    version: String(pkg.version || ""),
    snippets,
    themes,
    displayName: pkg.displayName || pkg.name,
    compatibility: report(
      [
        web && webLabel,
        snippets.length && "程式碼片段",
        themes.length && "色彩佈景",
      ].filter(Boolean),
      [...skipped],
    ),
  };
}

export class Incompatible extends Error {}
