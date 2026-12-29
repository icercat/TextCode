import { test } from "node:test";
import assert from "node:assert/strict";
import { strToU8, zipSync } from "fflate";
import { inspect } from "./compatibility.js";
import { unpack, Incompatible } from "./vsix.js";

const languages = new Set(["python", "javascript"]);
const snippets = [{ path: "./py.json", language: "python" }];
const themes = [{ path: "./color.json", label: "Dark" }];
const fixture = (contributes, files = {}, extra = {}) =>
  zipSync(
    Object.fromEntries(
      Object.entries({
        "package.json": {
          name: "fixture",
          publisher: "example",
          version: "1.0.0",
          contributes,
          ...extra,
        },
        ...files,
      }).map(([path, data]) => [
        "extension/" + path,
        strToU8(JSON.stringify(data)),
      ]),
    ),
  );
test("only declared static features are offered", () => {
  assert.deepEqual(inspect({ contributes: { snippets, themes } }, languages), {
    supported: ["程式碼片段", "色彩佈景"],
    unsupported: [],
    state: "ready",
  });
});
test("desktop, debug and extension-pack only extensions are blocked", () => {
  for (const pkg of [
    { main: "index.js" },
    { contributes: { debuggers: [{}] } },
    { extensionPack: ["x.y"] },
    {},
  ]) {
    assert.equal(inspect(pkg, languages).state, "blocked");
  }
});
test("mixed contributions explain what will not run and import only usable data", () => {
  const pkg = {
    main: "index.js",
    contributes: { snippets, commands: [{ command: "demo" }], grammars: [{}] },
  };
  const result = inspect(pkg, languages);
  assert.equal(result.state, "partial");
  assert.ok(result.unsupported.includes("命令"));
  assert.ok(result.unsupported.includes("TextMate 語法"));
  const plugin = unpack(
    fixture(
      pkg.contributes,
      { "py.json": { hello: { prefix: "p", body: "print($1)" } } },
      pkg,
    ),
    languages,
  );
  assert.equal(plugin.compatibility.state, "partial");
  assert.equal(plugin.snippets[0].body, "print($1)");
  assert.ok(!("main" in plugin));
});
test("unsupported languages, empty contributions and non-JSON themes cannot be installed", () => {
  for (const contributes of [
    { snippets: [{ path: "py.json", language: "xyz" }] },
    { themes: [{ path: "demo.tmTheme" }] },
    { snippets: [] },
  ]) {
    assert.equal(inspect({ contributes }, languages).state, "blocked");
    assert.throws(() => unpack(fixture(contributes), languages), Incompatible);
  }
});
test("ignore missing files and out-of-scope snippets while keeping the usable theme", () => {
  const plugin = unpack(
    fixture(
      { snippets: [...snippets, { path: "global.code-snippets" }], themes },
      {
        "global.code-snippets": {
          hello: { scope: "xyz", prefix: "xyz", body: "hello" },
        },
        "color.json": { colors: { "editor.background": "#102135" } },
      },
    ),
    languages,
  );
  assert.deepEqual(plugin.compatibility.supported, ["色彩佈景"]);
  assert.equal(plugin.compatibility.state, "partial");
  assert.deepEqual(plugin.snippets, []);
});
test("reject declarations with no actual supported data in the VSIX", () => {
  assert.throws(
    () =>
      unpack(
        fixture(
          { snippets, themes },
          { "py.json": {}, "color.json": { colors: {} } },
        ),
        languages,
      ),
    Incompatible,
  );
});
test("Web entry is opt-in and only the declared JS file is stored", () => {
  const pkg = { main: "node.js", browser: "./dist/web" };
  assert.equal(inspect(pkg, languages).state, "web");
  const plugin = unpack(
    fixture(
      { commands: [{ command: "demo" }] },
      { "dist/web.js": "browser", "node.js": "desktop" },
      pkg,
    ),
    languages,
  );
  assert.equal(plugin.web.source, '"browser"');
  assert.equal(plugin.compatibility.state, "web");
  assert.deepEqual(plugin.compatibility.unsupported, []);
  assert.throws(() => unpack(fixture({}, {}, pkg), languages), Incompatible);
  for (const browser of [
    "../secret.js",
    "/root.js",
    "https://example.com",
    "worker.mjs",
    {},
  ]) {
    assert.equal(inspect({ browser }, languages).state, "blocked");
  }
  assert.equal(
    inspect({ ...pkg, extensionDependencies: ["demo.foo"] }, languages).state,
    "blocked",
  );
});
