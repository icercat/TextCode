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

for (const [code, type, want] of [
  ['names=["Amy","Bob"]\nfor name in names:\n    name.', "str", "upper"],
  ['names=["Amy"]\nnames[0].', "str", "strip"],
  ["items = input().split()\nitems[-1].", "str", "lower"],
  ['data = {"name":"Ada","age":34}\ndata["age"].', "int", "bit_length"],
  ['data = {"name":"Ada","age":34}\ndata.get("name").', "str", "strip"],
  [
    'students=[{"name":"Amy"}]\nfor i,user in enumerate(students):\n    user["name"].',
    "str",
    "replace",
  ],
  ["nums=list(map(int,input().split()))\nnums[0].", "int", "bit_length"],
  [
    'ages = {"a": 1, "b": 3}\nfor k,v in ages.items():\n v.',
    "int",
    "bit_length",
  ],
  [
    "values = [s.upper() for s in input().split()]\nvalues.pop().",
    "str",
    "lower",
  ],
  ['d={}\nd["a"]=[]\nd["a"].', "list", "append"],
  ['record: dict[str, list[int]]\nrecord["scores"][0].', "int", "bit_length"],
  ["price = 5/2\nprice.", "float", "is_integer"],
  ["answer = int(input()) + 1\nanswer.", "int", "bit_count"],
  ["a,b = input().split()\nb.", "str", "strip"],
  ['name, count = ("hi",3)\ncount.', "int", "bit_length"],
  ["a=b=[]\nb.", "list", "append"],
  [
    "def read():\n    return input().split()\nwords = read()\nwords.",
    "list[str]",
    "sort",
  ],
  [
    'def first(text):\n    pieces = text.split()\n    return pieces[0]\nname = first("A B")\nname.',
    "str",
    "upper",
  ],
  ["def read() -> list[str]:\n    pass\nread()[0].", "str", "upper"],
  ["def f(x):\n    if isinstance(x, str):\n        x.", "str", "strip"],
  ["def f(x):\n    x.append(1)\n    x.", "list[int]", "sort"],
  ['a=[]\na.append("Amy")\na[0].', "str", "strip"],
  ["from math import sqrt\nx = sqrt(2)\nx.", "float", "is_integer"],
  ['x = "hello"\nx = x.', "str", "upper"],
  [
    'class A:\n def __init__(self):\n  self.value = "test"\n def get(self):\n  return self.value\na=A()\na.get().',
    "str",
    "upper",
  ],
]) {
  test("infer " + code, () =>
    assert.equal(
      pythonHints(code, code.length, true).find((i) => i.label === want)?.type,
      type,
    ),
  );
}
test("do not assume a mixed list has a single element type", () =>
  assert.deepEqual(labels('a=["a",1]\nfor x in a:\n x.'), []));
test("recursive calls stop", () =>
  assert.deepEqual(
    labels("def recurse():\n return recurse()\nr=recurse()\nr."),
    [],
  ));
test("use the most recent assignment", () =>
  assert.ok(!labels('x=[]\nx.append(1)\nx="ok"\nx.').includes("append")));

import { keywordHints } from "./python-keywords.js";
test("all Python reserved words and contextual keywords are available without imports", () => {
  const all = keywordHints("", "").map((s) => s.label);
  const reserved =
    "False None True and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield".split(
      " ",
    );
  for (const word of [...reserved, "match", "case", "type"])
    assert.ok(all.includes(word), word);
});
test("complete keywords with Python spelling and casing", () => {
  for (const [prefix, expected] of [
    ["br", "break"],
    ["cont", "continue"],
    ["contuinu", "continue"],
    ["ret", "return"],
    ["trU", "True"],
    ["noN", "None"],
  ]) {
    assert.ok(
      keywordHints("for x in items:\n    ", prefix).some(
        (item) => item.label === expected,
      ),
    );
  }
});
test("exclude keywords from attribute, comment and string suggestions", () => {
  for (const code of ["obj.", "obj.   ", "# note ", "s = '", 's = """abc\n'])
    assert.deepEqual(keywordHints(code, "br"), []);
});
