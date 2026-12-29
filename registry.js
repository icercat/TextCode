import { Marked } from "marked";
import DOMPurify from "dompurify";
import { inspect } from "./compatibility.js";
import { unpack } from "./vsix.js";

const registry = "https://open-vsx.org";
export const limit = 20;
export const pageUrl = (ext) =>
  registry +
  "/extension/" +
  [ext.namespace, ext.name].map(encodeURIComponent).join("/");
export const idOf = (ext) => ext.namespace + "." + ext.name;
export function registryURL(value) {
  const url = new URL(value);
  if (
    url.origin !== registry ||
    !url.pathname.startsWith("/api/") ||
    url.username ||
    url.password
  )
    throw Error("無效的外掛來源");
  return url;
}
async function request(url, signal, timeout = 15000) {
  const res = await fetch(registryURL(url), {
    credentials: "omit",
    referrerPolicy: "no-referrer",
    signal: AbortSignal.any([signal, AbortSignal.timeout(timeout)]),
  });
  if (!res.ok) throw Error("Open VSX 回應 " + res.status);
  return res;
}
export async function searchRegistry({ term, category, offset, sort }, signal) {
  const params = new URLSearchParams({
    size: limit,
    offset,
    sortBy: sort || (term ? "relevance" : "downloadCount"),
    sortOrder: "desc",
  });
  if (term) params.set("query", term);
  if (category) params.set("category", category);
  return (await request(registry + "/api/-/search?" + params, signal)).json();
}
function verify(ext, id, version) {
  if (idOf(ext).toLowerCase() !== id.toLowerCase() || ext.version !== version)
    throw Error("套件資訊與商城不一致");
}
export async function check(ext, languages, signal) {
  const url = registryURL(ext.files.download);
  url.pathname = url.pathname.replace(/[^/]+$/, "package.json");
  const pkg = await (await request(url, signal)).json();
  verify(ext, pkg.publisher + "." + pkg.name, pkg.version);
  return inspect(pkg, languages);
}
async function readLimited(res, maxMB) {
  const chunks = [];
  let size = 0;
  for await (const chunk of res.body) {
    if ((size += chunk.length) > maxMB * 1024 * 1024)
      throw Error("檔案超過 " + maxMB + " MB");
    chunks.push(chunk);
  }
  return new Blob(chunks);
}
export async function download(ext, languages) {
  const res = await request(
    ext.files.download,
    new AbortController().signal,
    45000,
  );
  const file = await readLimited(res, 25);
  const plugin = unpack(new Uint8Array(await file.arrayBuffer()), languages);
  verify(ext, plugin.id, plugin.version);
  plugin.displayName = ext.displayName || ext.name;
  plugin.market = {
    description: ext.description,
    files: { icon: ext.files.icon },
    namespace: ext.namespace,
    name: ext.name,
  };
  return plugin;
}
export async function details(ext, signal) {
  const url =
    registry +
    "/api/" +
    [ext.namespace, ext.name, ext.version].map(encodeURIComponent).join("/");
  const meta = await (await request(url, signal)).json();
  verify(ext, idOf(meta), meta.version);
  return meta;
}
const markdown = new Marked({ renderer: { html: () => "", image: () => "" } });
export async function readme(url, signal) {
  const file = await readLimited(await request(url, signal), 1);
  // No remote media, raw HTML or interactive forms in the extension page.
  const html = markdown.parse(await file.text());
  const clean = DOMPurify.sanitize(html, {
    ALLOWED_TAGS: [
      "p",
      "br",
      "hr",
      "h1",
      "h2",
      "h3",
      "h4",
      "h5",
      "h6",
      "blockquote",
      "code",
      "pre",
      "strong",
      "em",
      "del",
      "ol",
      "ul",
      "li",
      "a",
      "table",
      "thead",
      "tbody",
      "tr",
      "td",
      "th",
    ],
    ALLOWED_ATTR: ["href"],
    ALLOW_DATA_ATTR: false,
    ALLOW_ARIA_ATTR: false,
    RETURN_DOM_FRAGMENT: true,
  });
  for (const link of clean.querySelectorAll("a")) {
    if (
      !/^https:\/\//i.test(link.getAttribute("href") || "") ||
      !link.textContent.trim()
    )
      link.replaceWith(...link.childNodes);
    else {
      link.target = "_blank";
      link.rel = "noopener noreferrer";
    }
  }
  return clean;
}

export async function recommended(id, signal) {
  const ext = await (
    await request(registry + "/api/" + id + "/latest", signal)
  ).json();
  if (
    ext.namespace + "/" + ext.name !== id ||
    ext.deprecated ||
    !ext.files?.download
  )
    throw Error("無法推薦這個版本");
  return ext;
}
