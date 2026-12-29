import { chromium } from "playwright-core";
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
ctx.on("weberror", (e) => console.log(e.error()));
const page = await ctx.newPage();
page.setDefaultTimeout(5500);
try {
  page.setDefaultTimeout(18000);
  await page.goto(
    "https://www.w3schools.com/python/trypython.asp?filename=demo_default",
    { waitUntil: "domcontentloaded" },
  );
  await page.waitForSelector(".CodeMirror");
  const popup = await ctx.newPage();
  await page.bringToFront();
  await popup.goto(base + "popup.html");
  await popup.waitForFunction(
    () => document.querySelector("#lang").value === "python",
  );
  await popup.click("#open");
  await page.waitForTimeout(1200);
  const editor = page.frames().find((f) => f.url() === base + "editor.html");
  await editor.waitForSelector(".monaco-editor");
  await editor.click(".view-lines");
  await page.keyboard.press("Control+a");
  await page.keyboard.type("Print");
  await page.keyboard.press("Control+Space");
  await editor.waitForSelector(".suggest-widget.visible .monaco-list-row");
  await page.keyboard.press("Tab");
  await page.keyboard.insertText('"Print"');
  await editor.click("#run");
  await editor.waitForSelector("#run:visible");
  assert.equal((await editor.textContent("#output")).trim(), "Print");
  await editor.click("#apply");
  const code = await page.locator("#textareaCode").inputValue();
  console.log(code);
  assert.equal(code, 'print("Print")');
  assert.equal(await page.locator(".CodeMirror-code").innerText(), code);
  console.log("PASS");
} finally {
  await ctx.close();
}
