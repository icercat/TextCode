import { zipSync, strToU8 } from "fflate";
import { chromium } from "playwright-core";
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
  res.end('<!doctype html><textarea rows="8"></textarea>'),
).listen(0, "127.0.0.1");
ctx.on("console", (m) => console.log("console", m.text().slice(0, 350)));
ctx.on("weberror", (e) => console.log("err", e.error()));
const page = await ctx.newPage();
page.setDefaultTimeout(16000);
const site = "http://127.0.0.1:" + server.address().port;
let frame;
try {
  const options = await ctx.newPage();
  await options.goto(base + "options.html");
  await options.locator("#file").setInputFiles("demo-web.vsix");
  await options.getByText("移除").waitFor();
  await options.evaluate(
    (site) => chrome.storage.local.set({ ["lang:" + site]: "python" }),
    site,
  );
  await page.bringToFront();
  await page.goto(site);
  await page.fill("textarea", "test");
  await page.keyboard.press("Alt+Shift+E");
  frame = await page
    .waitForEvent("framenavigated", {
      predicate: (f) => f.url() === base + "editor.html",
      timeout: 2500,
    })
    .catch(() => page.frames()[1]);
  await frame.waitForSelector("#apply:enabled");
  await frame.click("#host-toggle");
  assert.equal(
    await frame.locator("#host-plugin").inputValue(),
    "textcode.draft-tools",
  );
  assert.equal(page.frames().length, 2);
  const launch = async () => {
    await frame.click("#host-start");
    await frame.waitForSelector("#host-toggle.running,#host-status.error");
    console.log(await frame.innerText("#host-status"));
    assert.ok(await frame.isVisible("#host-toggle.running"));
    await frame.waitForSelector("#host-execute:enabled");
  };
  await launch();
  await page.keyboard.press("Control+a");
  await page.keyboard.insertText("Brave");
  await page.keyboard.press("Control+a");
  await frame.click("#host-execute");
  await frame.waitForFunction(() =>
    document.querySelector("#host-status").innerText.includes("已插入"),
  );
  assert.equal(await page.inputValue("textarea"), "test");
  console.log("draft", await frame.innerText(".view-lines"));
  assert.match(
    (await frame.innerText(".view-lines")).replaceAll("\xa0", " "),
    /print\("Hello Brave"\)/,
  );
  await frame
    .locator(".view-lines span")
    .getByText("print", { exact: true })
    .first()
    .hover();
  await frame
    .getByText(/將內容輸出到終端機/)
    .first()
    .waitFor({ timeout: 4000 });
  await page.keyboard.press("Escape");
  await page.keyboard.press("Control+End");
  await page.keyboard.press("Enter");
  await page.keyboard.type("tcgr");
  await page.keyboard.press("Control+Space");
  await frame
    .locator(".suggest-widget.visible .monaco-list-row")
    .filter({ hasText: "tcgreet" })
    .first()
    .waitFor();
  await page.keyboard.press("Enter");
  await frame.click("#host-stop");
  assert.equal(await frame.isVisible("#host-execute"), false);
  await options.locator("#file").setInputFiles({
    name: "failure.vsix",
    mimeType: "application/octet-stream",
    buffer: Buffer.from(
      zipSync({
        "extension/package.json": strToU8(
          JSON.stringify({
            publisher: "example",
            name: "failure",
            version: "1.0.0",
            engines: { vscode: "*" },
            browser: "entry.js",
          }),
        ),
        "extension/entry.js": strToU8(`exports.activate=async()=>{
   if(typeof chrome!=="undefined"&&chrome.runtime?.id)throw Error("unexpected privilege");
   try{await fetch("https://example.invalid/");}catch{throw Error("isolation verified")}
   throw Error("unexpected network");
   }`),
      }),
    ),
  });
  await frame.selectOption("#host-plugin", "example.failure");
  await frame.click("#host-start");
  await frame.waitForSelector("#host-status.error");
  assert.match(await frame.innerText("#host-status"), /isolation verified/);
  await frame.selectOption("#host-plugin", "textcode.draft-tools");
  await launch();
  await frame.selectOption("#lang", "javascript");
  await frame.waitForSelector("#host-start:visible");
  await frame.click("#apply");
  assert.equal(
    await page.inputValue("textarea"),
    'print("Hello Brave")\nprint("Hello TextCode")',
  );
  console.log("PASS");
} catch (err) {
  console.log(page.frames().map((f) => f.url()));
  if (frame && !frame.isDetached())
    console.log((await frame.innerText("body")).slice(-1200));
  throw err;
} finally {
  server.close();
  await ctx.close();
}
