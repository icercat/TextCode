import { cpSync as copy } from "node:fs";
import { codiconsLibrary } from "./node_modules/monaco-editor/esm/vs/base/common/codiconsLibrary.js";
import { getCodiconFontCharacters } from "./node_modules/monaco-editor/esm/vs/base/common/codiconsUtil.js";
import { build } from "esbuild";
copy("src", "dist", { recursive: true });
for (const file of ["LICENSE", "ThirdPartyNotices.txt"])
  copy("node_modules/monaco-editor/" + file, "dist/" + file, {
    recursive: true,
  });
await build({
  entryPoints: ["options.js"],
  bundle: true,
  outfile: "dist/options.js",
  legalComments: "eof",
});
for (const name of ["fflate", "jsonc-parser", "marked", "dompurify"])
  copy(
    "node_modules/" +
      name +
      (name === "jsonc-parser" ? "/LICENSE.md" : "/LICENSE"),
    "dist/" + name + ".txt",
  );
const root = "node_modules/monaco-editor/esm/vs/";
await build({
  entryPoints: [
    "editor.js",
    root + "editor/editor.worker.js",
    ...["typescript/ts", "css/css", "html/html", "json/json"].map(
      (name) => root + "language/" + name + ".worker.js",
    ),
  ],
  entryNames: "[name]",
  bundle: true,
  minify: true,
  loader: { ".ttf": "file" },
  outdir: "dist",
  legalComments: "eof",
});
for (const lib of ["common", "highlight", "lr", "python"])
  copy("node_modules/@lezer/" + lib + "/LICENSE", "dist/lezer-" + lib + ".txt");

// Use the same font and glyph mapping as the bundled Monaco editor.
const glyphs = getCodiconFontCharacters();
await build({
  stdin: {
    loader: "css",
    resolveDir: process.cwd(),
    contents:
      '@import "./' +
      root +
      'base/browser/ui/codicons/codicon/codicon.css";\n' +
      Object.values(codiconsLibrary)
        .map(
          ({ id }) =>
            ".codicon-" +
            id +
            '::before{content:"' +
            String.fromCodePoint(glyphs[id]) +
            '"}',
        )
        .join("\n"),
  },
  bundle: true,
  loader: { ".ttf": "file" },
  outfile: "dist/codicons.css",
});

// Bundle the interpreter for offline use. Only the isolated sandbox builds a
// worker, using this fixed local bundle, never a URL supplied by the host page.
for (const name of [
  "pyodide.asm.wasm",
  "python_stdlib.zip",
  "pyodide-lock.json",
]) {
  copy("node_modules/pyodide/" + name, "dist/python/" + name);
}
const worker = await build({
  entryPoints: ["python-worker.js"],
  bundle: true,
  format: "iife",
  define: { "import.meta.url": "self.location.href" },
  write: false,
  loader: { ".py": "text" },
  external: ["node:*", "ws"],
  legalComments: "eof",
});
await build({
  entryPoints: ["python-sandbox.js"],
  bundle: true,
  outfile: "dist/python/sandbox.js",
  define: { PYTHON_WORKER_SOURCE: JSON.stringify(worker.outputFiles[0].text) },
});

// Code-OSS runs only in the opaque web extension sandbox.
const host = await build({
  entryPoints: ["host-worker.js"],
  bundle: true,
  format: "iife",
  define: { "import.meta.url": "self.location.href" },
  write: false,
  minify: true,
  loader: { ".css": "empty" },
  legalComments: "eof",
});
await build({
  entryPoints: ["host-sandbox.js"],
  bundle: true,
  outfile: "dist/host/sandbox.js",
  define: { HOST_SOURCE: JSON.stringify(host.outputFiles[0].text) },
});
