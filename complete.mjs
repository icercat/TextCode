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
  res.end('<!doctype html><textarea rows="6"></textarea>'),
).listen(0, "127.0.0.1");
ctx.on("console", (m) => console.log(m.text().slice(0, 250)));
ctx.on("weberror", (e) => console.log(e.error()));
const page = await ctx.newPage();
page.setDefaultTimeout(18000);
try {
  const site = "http://127.0.0.1:" + server.address().port;
  const options = await ctx.newPage();
  await options.goto(base + "snippets.html");
  await options.click("#example");
  await options.click("#save");
  await options.getByText("編輯", { exact: true }).waitFor();
  await options.reload();
  await options.click("#list section button:first-of-type");
  await options.fill("#prefix", "myloop");
  await options.click("#save");
  await options.getByText("myloop", { exact: true }).waitFor();
  await options.evaluate(
    (site) => chrome.storage.local.set({ ["lang:" + site]: "python" }),
    site,
  );
  await page.bringToFront();
  await page.goto(site);
  await page.locator("textarea").click();
  await page.keyboard.press("Alt+Shift+E");
  const frame = await page
    .waitForEvent("framenavigated", {
      predicate: (f) => f.url() === base + "editor.html",
      timeout: 3000,
    })
    .catch(() => page.frames()[1]);
  await frame.waitForSelector(".monaco-editor");
  const key = page.keyboard;
  async function setup(code) {
    await frame.click(".view-lines");
    await key.press("Control+a");
    await key.insertText(code);
    await key.press("Control+End");
  }
  async function suggest(label) {
    const rows = frame.locator(".suggest-widget.visible .monaco-list-row");
    try {
      await rows.filter({ hasText: label }).first().waitFor({ timeout: 12000 });
    } catch (e) {
      console.log("suggestions:", await rows.allTextContents());
      throw e;
    }
    console.log("found", label);
  }
  for (const [prefix, word] of [
    ["br", "break"],
    ["cont", "continue"],
    ["contuinu", "continue"],
    ["pas", "pass"],
    ["ret", "return"],
    ["tru", "True"],
  ]) {
    await setup("while True:\n    ");
    await key.type(prefix, { delay: 75 });
    await suggest(word);
    await key.press("Tab");
    await frame
      .locator(".view-line")
      .last()
      .filter({ hasText: word })
      .waitFor({ timeout: 3000 });
    assert.equal(
      (await frame.locator(".view-line").last().innerText()).trim(),
      word,
    );
  }
  await setup('names = ["Amy", "Leo"]\nfor student in names:\n    student');
  await key.type(".");
  await suggest("capitalize");
  await key.press("Escape");
  await setup(
    "def get_names():\n    return input().split()\npeople = get_names()\n",
  );
  await key.type("peop");
  await suggest("list[str]");
  await key.press("Tab");
  await key.type("[0]");
  await key.press("Control+End");
  await key.type(".");
  await suggest("capitalize");
  await key.press("Escape");
  await setup("score = 7 / 3");
  await frame
    .locator(".view-line")
    .filter({ hasText: "score" })
    .first()
    .hover({ position: { x: 18, y: 8 }, timeout: 12000 });
  const hover = frame
    .locator(".monaco-hover:visible")
    .filter({ hasText: "推測型別" })
    .first();
  await hover.waitFor({ timeout: 12000 });
  assert.match(await hover.innerText(), /float/);
  console.log("hover", await hover.innerText());
  await setup("student_names = []\n");
  await key.type("stud");
  await suggest("student_names");
  await key.press("Tab");
  await key.type(".");
  await suggest("append");
  await key.type("app");
  await key.press("Tab");
  await key.insertText('"Ann"');
  await frame.click("#apply");
  assert.equal(
    await page.inputValue("textarea"),
    'student_names = []\nstudent_names.append("Ann")',
  );
  await page.keyboard.press("Alt+Shift+E");
  const next = await page
    .waitForEvent("framenavigated", {
      predicate: (f) => f.url() === base + "editor.html",
      timeout: 3000,
    })
    .catch(() => page.frames()[1]);
  await next.waitForSelector(".monaco-editor");
  await key.press("Control+a");
  await key.type("myloo");
  await next
    .locator(".suggest-widget.visible .monaco-list-row")
    .filter({ hasText: "myloop" })
    .first()
    .waitFor();
  await key.press("Tab");
  await key.type("student");
  await key.press("Tab");
  await key.type("student_names");
  await key.press("Tab");
  await next.click("#apply");
  assert.equal(
    await page.inputValue("textarea"),
    "for student in student_names:\n    print(student)\n",
  );
  await options.click("#list section button:last-of-type");
  await options.click("#delete");
  await options.getByText("尚未建立片段。試試 Python 範例。").waitFor();
  await page.bringToFront();
  await page.locator("textarea").click();
  await key.press("Alt+Shift+E");
  const js = await page
    .waitForEvent("framenavigated", {
      predicate: (f) => f.url() === base + "editor.html",
      timeout: 3000,
    })
    .catch(() => page.frames()[1]);
  await js.waitForSelector(".monaco-editor");
  await js.selectOption("#lang", "javascript");
  await js.click(".view-lines");
  await key.press("Control+a");
  await key.insertText('const profile = {nickname:"Anna"};\nprofile');
  await key.type(".");
  await js
    .locator(".suggest-widget.visible .monaco-list-row")
    .filter({ hasText: "nickname" })
    .first()
    .waitFor({ timeout: 12000 });
  console.log("PASS");
} finally {
  server.close();
  await ctx.close();
}
