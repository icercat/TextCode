import { chromium } from "playwright-core";
import { zipSync, strToU8 } from "fflate";
import { createServer } from "node:http";
import { resolve } from "node:path";
import assert from "node:assert/strict";
const dir = resolve("dist");
import { createHash } from "node:crypto";
const id = createHash("sha256")
  .update(dir)
  .digest("hex")
  .slice(0, 32)
  .replace(/./g, (h) => String.fromCharCode(97 + parseInt(h, 16)));
const base = "chrome-extension://" + id + "/";
const ctx = await chromium.launchPersistentContext("", {
  executablePath: process.env.BRAVE || "brave-browser",
  headless: true,
  ignoreDefaultArgs: ["--disable-extensions"],
  args: ["--disable-extensions-except=" + dir, "--load-extension=" + dir],
});
const server = createServer((req, res) =>
  res.end('<!doctype html><textarea rows="6"></textarea>'),
).listen(0, "127.0.0.1");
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
  const popup = await ctx.newPage();
  await page.bringToFront();
  await page.goto(site);
  await popup.goto(base + "popup.html");
  await popup.selectOption("#lang", "javascript");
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
  await popup.selectOption("#lang", "python");
  await frame.waitForFunction(
    () => document.querySelector("#lang").value === "python",
  );
  await frame.click("#apply");
  assert.equal(await page.inputValue("textarea"), "console.log();");
  await page.keyboard.press("Alt+Shift+E");
  await page.waitForTimeout(600);
  const second = page.frames()[1];
  await second.waitForSelector(".monaco-editor");
  assert.equal(await second.inputValue("#lang"), "python");
  await page.keyboard.type("hello");
  await page.locator("textarea").evaluate((el) => (el.value = "external"));
  await second.click("#apply");
  await second.getByText(/原文字區/).waitFor();
  await second.click("#cancel");
  await second.click("#discard");
  assert.equal(await page.inputValue("textarea"), "external");
  await popup.click("#open");
  await page.waitForFunction(() => document.activeElement.tagName === "DIV");
  await page.waitForTimeout(600);
  await page.frames()[1].waitForSelector(".monaco-editor");
  console.log("PASS");
} finally {
  server.close();
  await ctx.close();
}
