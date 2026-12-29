import { zipSync, strToU8 } from "fflate";
import { readFileSync, writeFileSync } from "node:fs";
const files = ["package.json", "extension.js"];
writeFileSync(
  "demo-web.vsix",
  zipSync(
    Object.fromEntries(
      files.map((name) => [
        "extension/" + name,
        strToU8(readFileSync(new URL(name, import.meta.url), "utf8")),
      ]),
    ),
  ),
);
