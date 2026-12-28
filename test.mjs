import { chromium } from "playwright-core";
import { zipSync, strToU8 } from "fflate";
import { createServer } from "node:http";
import { resolve } from "node:path";
import assert from "node:assert/strict";
const dir = resolve("dist");
import { readFileSync } from "node:fs";
const ctx = await chromium.launchPersistentContext("", {
  executablePath: "/usr/bin/chromium",
  headless: true,
});
const server = createServer((req, res) => {
  const path = req.url.slice(1);
  if (!path)
    return res.end(
      '<!doctype html><textarea rows="6"></textarea><script src="/content.js"></script>',
    );
  try {
    res.setHeader(
      "Content-Type",
      {
        js: "application/javascript",
        css: "text/css",
        html: "text/html",
        ttf: "font/ttf",
      }[path.split(".").pop()] || "image/png",
    );
    res.end(readFileSync(dir + "/" + path));
  } catch {
    res.writeHead(404);
    res.end();
  }
}).listen(0, "127.0.0.1");
await ctx.addInitScript(() => {
  const listeners = [];
  const notify = (changes) => listeners.forEach((cb) => cb(changes));
  window.addEventListener("storage", (e) =>
    notify({ [e.key]: { newValue: JSON.parse(e.newValue) } }),
  );
  chrome.runtime = {
    getURL: (p) => location.origin + "/" + p,
    onMessage: { addListener: (cb) => (window.receive = cb) },
    openOptionsPage() {},
  };
  chrome.tabs = {
    sendMessage: async () => location.origin,
    query: async () => [{ id: 1, url: location.origin }],
  };
  chrome.storage = {
    onChanged: { addListener: (cb) => listeners.push(cb) },
    local: {
      async get(keys) {
        return Object.fromEntries(
          [keys]
            .flat()
            .filter((k) => localStorage.getItem(k))
            .map((k) => [k, JSON.parse(localStorage[k])]),
        );
      },
      async set(obj) {
        for (const [key, newValue] of Object.entries(obj)) {
          localStorage[key] = JSON.stringify(newValue);
          notify({ [key]: { newValue } });
        }
      },
    },
  };
});
const base = "http://127.0.0.1:" + server.address().port + "/";
ctx.on("console", (m) => console.log(m.text().slice(0, 250)));
ctx.on("weberror", (e) => console.log(e.error()));
const page = await ctx.newPage();
page.setDefaultTimeout(5500);
try {
  await page.goto(base + "options.html");
  const json = (x) => strToU8(JSON.stringify(x));
  const buffer = zipSync({
    "extension/package.json": json({
      name: "demo",
      publisher: "textcode",
      version: "1.0.0",
      engines: { vscode: "^1.70.0" },
      contributes: {
        snippets: [{ language: "javascript", path: "./snippet.json" }],
        themes: [{ label: "Ocean", path: "theme.json" }],
      },
    }),
    "extension/snippet.json": json({
      Log: { prefix: "tclog", body: "console.log($1);" },
    }),
    "extension/theme.json": json({
      colors: { "editor.background": "#102135" },
    }),
  });
  await page
    .locator("#file")
    .setInputFiles({
      name: "demo.vsix",
      mimeType: "application/octet-stream",
      buffer: Buffer.from(buffer),
    });
  await page.getByText("移除").waitFor();
  await page.selectOption("#theme", { label: "Ocean" });
  const site = "http://127.0.0.1:" + server.address().port;
  await page.goto(base + "popup.html");
  await page.selectOption("#lang", "javascript");
  await page.goto(site);
  await page.locator("textarea").click();
  await page.keyboard.press("Alt+Shift+E");
  await page.waitForEvent("framenavigated", { timeout: 1000 }).catch(() => {});
  console.log(page.frames().map((f) => f.url()));
  const frame = page.frames()[1];
  await frame.waitForSelector(".monaco-editor");
  assert.equal(await frame.inputValue("#lang"), "javascript");
  console.log(
    await frame
      .locator(".monaco-editor")
      .first()
      .evaluate((e) => getComputedStyle(e).backgroundColor),
  );
  await page.keyboard.type("tclog");
  await page.keyboard.press("Control+Space");
  await frame.waitForSelector(".suggest-widget.visible .monaco-list-row");
  await page.keyboard.press("Enter");
  await frame.selectOption("#lang", "python");
  await frame.click("#apply");
  assert.equal(await page.inputValue("textarea"), "console.log();");
  await page.keyboard.press("Alt+Shift+E");
  await page.waitForTimeout(600);
  const second = page.frames()[1];
  await second.waitForSelector(".monaco-editor");
  assert.equal(await second.inputValue("#lang"), "python");
  await page.keyboard.type("hello");
  await second.click("#cancel");
  await second.click("#discard");
  assert.equal(await page.inputValue("textarea"), "console.log();");
  console.log("PASS");
} finally {
  server.close();
  await ctx.close();
}
