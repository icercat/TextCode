import { cpSync as copy } from "node:fs";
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
for (const name of ["fflate", "jsonc-parser"])
  copy(
    "node_modules/" + name + (name === "fflate" ? "/LICENSE" : "/LICENSE.md"),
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
