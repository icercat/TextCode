import { pythonHints } from "./python-completion.js";
import assert from "node:assert/strict";
import test from "node:test";
const labels = (code) =>
  pythonHints(code, code.length, code.endsWith(".")).map((item) => item.label);
for (const [code, want] of [
  ["names = []\nnames.", "append"],
  ['person = {"name": "A"}\nperson.', "keys"],
  ["name = input()\nname.", "lower"],
  ['"hi".upper().', "strip"],
  ["import math as m\nm.", "sqrt"],
  ["def greet(first_name):\n    return ", "first_name"],
  ["def greet(word: str):\n    word.", "upper"],
  ["for item in names:\n    ", "item"],
  [
    "class Profile:\n    def show(self):\n        pass\np=Profile()\np.",
    "show",
  ],
  ["s = input().split()\ns.", "sort"],
  ["d = {}\nd = 'hi'\nd.", "upper"],
])
  test(code, () => assert.ok(labels(code).includes(want)));
test("no leaked variables", () => {
  const result = labels(
    'def other():\n    secret=2\n# fake=1\ntext="otherVar=1"\n',
  );
  assert.ok(
    !result.some((name) => ["secret", "fake", "otherVar"].includes(name)),
  );
});
