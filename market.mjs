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
ctx.on("console", (m) => console.log(m.text().slice(0, 250)));
ctx.on("weberror", (e) => console.log(e.error()));
const page = await ctx.newPage();
page.setDefaultTimeout(5500);
try {
  await page.goto(base + "options.html");
  page.setDefaultTimeout(35000);
  page.on("requestfailed", (r) =>
    console.log(r.url().slice(0, 90), r.failure()),
  );
  await page.fill("#query", "github");
  await page.click("form button");
  const theme = page
    .locator("article")
    .filter({ hasText: "GitHub Theme" })
    .first();
  await theme.getByText("安裝", { exact: true }).click();
  await page.waitForFunction(
    () => document.querySelector("#status").textContent,
  );
  assert.ok((await page.locator("#theme option").count()) > 1);
  await page.fill("#query", "javascript");
  await page.selectOption("#category", "Snippets");
  await page
    .locator("article")
    .getByText("安裝", { exact: true })
    .first()
    .click();
  await page.waitForFunction(
    () => document.querySelector("#count").textContent === "2",
  );
  assert.equal(await page.innerText("#count"), "2");
  console.log(await page.innerText("#list"));
  await page.locator("#list button").first().click();
  await page.waitForFunction(
    () => document.querySelector("#count").textContent === "1",
  );
  console.log("PASS");
} finally {
  await ctx.close();
}
