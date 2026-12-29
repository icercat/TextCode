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
const errors = [];
ctx.on("weberror", (e) => errors.push(e.error().message));
const page = await ctx.newPage();
page.setDefaultTimeout(40000);
const snapshot = async (name) => {
  if (process.env.SHOTS)
    await page.screenshot({ path: process.env.SHOTS + "/" + name + ".png" });
};
const rows = page.locator("#results .entry");
const search = async (term, category) => {
  await page.fill("#query", term);
  await page.selectOption("#category", category);
};
try {
  await page.goto(base + "options.html");
  await page.locator("#results .entry").first().waitFor();
  await page.waitForFunction(
    () =>
      !document.querySelector(".checking") &&
      !document.querySelector("#document").textContent.includes("正在載入"),
  );
  await page.locator("#recommendations .entry").first().waitFor();
  await snapshot("catalog");
  const blocked = rows.filter({ has: page.locator(".blocked") }).first();
  await blocked.click();
  assert.ok(!(await blocked.locator("button").isVisible()));
  await page.click('[data-view="features"]');
  assert.match(await page.innerText("#document"), /不支援/);
  await snapshot("blocked");
  await search("github", "Themes");
  const theme = rows.filter({ hasText: "GitHub Theme" }).first();
  await theme.click();
  await theme.getByText("安裝", { exact: true }).click();
  await page.waitForFunction(
    () =>
      document.querySelector("#count").textContent === "1" &&
      document.querySelectorAll("#theme option").length > 1,
  );
  await page.locator("#document h1").first().waitFor();
  assert.doesNotMatch(await page.innerText("#document"), /無法載入說明文件/);
  assert.equal(
    await page.locator("#document img, #document script").count(),
    0,
  );
  await snapshot("theme");
  await page.click('[data-view="versions"]');
  await page.locator("#document li").first().waitFor();
  await page.selectOption("#theme", { index: 1 });
  await search("javascript", "Snippets");
  await rows.getByText("安裝", { exact: true }).first().click();
  await page.waitForFunction(
    () => document.querySelector("#count").textContent === "2",
  );
  console.log(await page.innerText("#list"));
  await page.selectOption("#filter", "usable");
  await page.waitForFunction(() => !document.querySelector(".checking"));
  assert.equal(
    await page.locator("#results .entry:visible .blocked").count(),
    0,
  );
  await snapshot("install");
  await page.locator("#list button").first().click();
  await page.waitForFunction(
    () => document.querySelector("#count").textContent === "1",
  );
  assert.equal(await page.inputValue("#theme"), "");
  await page.setViewportSize({ width: 390, height: 720 });
  await page.click("#home");
  await snapshot("mobile");
  await page.locator("#results .entry:visible b").first().click();
  await snapshot("mobile-details");
  await page.click("#back");
  assert.ok(await page.locator("aside").isVisible());
  assert.deepEqual(errors, []);
  console.log("PASS");
} catch (e) {
  console.log(
    errors,
    await page.innerText("body").then((x) => x.slice(0, 1800)),
  );
  await snapshot("failure");
  throw e;
} finally {
  await ctx.close();
}
