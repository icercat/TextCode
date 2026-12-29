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
  await options.goto(base + "snippets.html");
  await options.evaluate(
    (site) => chrome.storage.local.set({ ["lang:" + site]: "python" }),
    site,
  );
  const popup = await ctx.newPage();
  await popup.goto(base + "popup.html");
  const enabled = popup.locator("#python-enabled");
  await popup.waitForSelector("#python-enabled:enabled");
  assert.ok(await enabled.isChecked());
  await enabled.uncheck();
  await popup.reload();
  await popup.waitForSelector("#python-enabled:enabled");
  assert.ok(!(await enabled.isChecked()));
  await page.bringToFront();
  await page.goto(site);
  await ctx.setOffline(true);
  const example =
    'from math import sqrt\nname = input("你的名字？")\nn = int(input("數字？"))\nprint(f"{name}，答案是 {sqrt(n)}")';
  await page.fill("textarea", example);
  await page.keyboard.press("Alt+Shift+E");

  await page
    .waitForEvent("framenavigated", {
      predicate: (f) => f.url() === base + "editor.html",
      timeout: 2000,
    })
    .catch(() => {});
  frame = page.frames().find((f) => f.url() === base + "editor.html");
  await frame.waitForSelector("#apply:enabled");
  assert.ok(!(await frame.isVisible("#python")));
  await enabled.check();
  await frame.waitForSelector("#run");
  console.log("editor ready");
  await frame.click("#run");
  await frame.waitForSelector("#stdin:visible, #run:visible");
  console.log(
    await frame.innerText("#run-state"),
    await frame.innerText("#output"),
  );
  assert.equal(await frame.innerText("#run-state"), "等待輸入");
  await frame.fill("#stdin", "小明");
  await page.keyboard.press("Enter");
  await frame.waitForFunction(() =>
    document.querySelector("#output").textContent.includes("數字？"),
  );
  await frame.fill("#stdin", "81");
  await page.keyboard.press("Enter");
  await frame.waitForSelector("#run:visible");
  console.log(await frame.innerText("#output"));
  assert.match(await frame.innerText("#output"), /小明，答案是 9.0/);
  if (process.env.SHOTS)
    await page.screenshot({ path: process.env.SHOTS + "/python.png" });
  assert.equal(await page.inputValue("textarea"), example);
  async function start(code) {
    await frame.click(".view-lines");
    await page.keyboard.press("Control+a");
    // Insert one line at a time so Monaco does not add a second indent.
    for (const [index, line] of code.split("\n").entries()) {
      if (index) {
        await page.keyboard.press("Enter");
        await page.keyboard.press("Shift+Home");
      }
      await page.keyboard.insertText(line);
    }
    await page.keyboard.press("F5");
    await frame.waitForSelector("#stop:visible");
  }
  async function result() {
    await frame.waitForSelector("#run:visible");
    return frame.textContent("#output");
  }
  await start(
    'import sys\nprint(sys.version_info[:2])\nprint("name" in globals())\nprint(sys.stdin.read().upper())',
  );
  await frame.fill("#stdin", "hello");
  await page.keyboard.press("Enter");
  await frame.waitForFunction(() =>
    document.querySelector("#output").textContent.includes("hello"),
  );
  await frame.waitForSelector("#stdin:visible");
  await frame.click("#eof");
  const stdin = await result();
  console.log(stdin);
  assert.match(stdin, /\(3, 14\)\nFalse[\s\S]*HELLO/);
  await start("a = 1\nprint(a / 0)");
  const error = await result();
  console.log(error);
  assert.match(error, /main.py", line 2/);
  assert.match(error, /ZeroDivisionError/);
  assert.doesNotMatch(error, /python-bootstrap/);
  await start('if True\n    print("oops")');
  assert.match(await result(), /SyntaxError/);
  await start('print("running")\nwhile True: pass');
  await frame.waitForFunction(
    () => document.querySelector("#run-state").textContent === "執行中",
  );
  await page.keyboard.press("Shift+F5");
  assert.equal(await frame.innerText("#run-state"), "已停止");
  await start("while True: pass");
  await enabled.uncheck();
  await frame.waitForSelector("#python", { state: "hidden" });
  assert.equal(await frame.textContent("#run-state"), "已停止");
  assert.ok(!(await frame.isVisible("#terminal")));
  assert.ok(
    !page.frames().some((f) => f.url().endsWith("/python/sandbox.html")),
  );
  await enabled.check();
  await frame.waitForSelector("#run:visible");
  console.log("Python switch PASS");
  await start('while True: print("x" * 4096)');
  assert.ok((await result()).length <= 65536);
  assert.match(await frame.innerText("#run-state"), /上限/);
  await start(
    'import js\nprint(hasattr(js,"chrome"), hasattr(js,"fetch"))\nfor n in range(5):\n    if n == 1: continue\n    if n == 3: break\n    print(n)',
  );
  assert.equal((await result()).trim(), "False False\n0\n2");
  assert.equal(await page.inputValue("textarea"), example);
  await frame.selectOption("#lang", "javascript");
  assert.ok(
    !(await frame.isVisible("#python")) &&
      !(await frame.isVisible("#terminal")),
  );
  await frame.click("#apply");
  assert.match(await page.inputValue("textarea"), /import js/);
  console.log("PASS");
} catch (err) {
  console.log(page.frames().map((f) => f.url()));
  if (frame?.innerText)
    console.log((await frame.innerText("body")).slice(-1000));
  throw err;
} finally {
  server.close();
  await ctx.close();
}
