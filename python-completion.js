import { parser } from "@lezer/python";

// Only local syntax and a fixed list of APIs are used. Never execute user code.
const methods = {
  str: "capitalize casefold center count encode endswith expandtabs find format format_map index isalnum isalpha isascii isdecimal isdigit isidentifier islower isnumeric isprintable isspace istitle isupper join ljust lower lstrip maketrans partition removeprefix removesuffix replace rfind rindex rjust rpartition rsplit rstrip split splitlines startswith strip swapcase title translate upper zfill",
  list: "append clear copy count extend index insert pop remove reverse sort",
  dict: "clear copy fromkeys get items keys pop popitem setdefault update values",
  tuple: "count index",
  set: "add clear copy difference difference_update discard intersection intersection_update isdisjoint issubset issuperset pop remove symmetric_difference symmetric_difference_update union update",
  int: "as_integer_ratio bit_count bit_length conjugate from_bytes to_bytes",
  float: "as_integer_ratio conjugate fromhex hex is_integer",
  math: "acos acosh asin asinh atan atan2 atanh ceil comb copysign cos cosh degrees dist exp expm1 fabs factorial floor fmod frexp fsum gamma gcd hypot isclose isfinite isinf isnan isqrt lcm ldexp lgamma log log10 log1p log2 modf nextafter perm pow prod radians remainder sin sinh sqrt tan tanh trunc ulp",
  random:
    "choice choices getrandbits randint random randrange sample seed shuffle uniform",
  json: "dump dumps load loads",
  statistics: "mean median mode multimode pstdev stdev variance",
  os: "chdir getcwd getenv listdir makedirs mkdir remove rename rmdir walk",
  "os.path":
    "abspath basename dirname exists expanduser isdir isfile join normpath split splitext",
  sys: "exit getsizeof",
  time: "ctime localtime monotonic perf_counter sleep strftime strptime time",
  re: "compile escape findall finditer fullmatch match search split sub subn",
  datetime: "date datetime time timedelta timezone",
  "datetime.datetime":
    "now today fromtimestamp strftime strptime isoformat date time",
  "datetime.date": "today fromtimestamp strftime isoformat",
};
const fields = {
  math: "pi e tau inf nan",
  os: "path environ name sep",
  sys: "argv path platform version stdin stdout stderr",
  int: "real imag numerator denominator",
  float: "real imag",
};
const literals = {
  String: "str",
  FormatString: "str",
  ArrayExpression: "list",
  ArrayComprehensionExpression: "list",
  DictionaryExpression: "dict",
  SetExpression: "set",
  TupleExpression: "tuple",
};
const builtinTypes = new Set([
  "str",
  "list",
  "dict",
  "set",
  "tuple",
  "int",
  "float",
]);
function* children(n) {
  for (let c = n?.firstChild; c; c = c.nextSibling) yield c;
}
export function pythonHints(code, offset, member) {
  // A placeholder keeps the current scope open after whitespace (e.g. "return ").
  const tree = parser.parse(code + "_");
  const text = (n) => (n ? code.slice(n.from, n.to) : "");
  const symbols = new Map(),
    classes = new Map(),
    seen = new Map();
  const add = (label, type = "", kind = "Variable") =>
    symbols.set(label, { label, type, kind });
  const annotation = (n) =>
    n?.name === "TypeDef"
      ? text(n).match(/:\s*([\p{L}_][\p{L}\p{N}_]*)/u)?.[1]
      : undefined;
  function infer(n) {
    if (!n) return "";
    if (Object.hasOwn(literals, n.name)) return literals[n.name];
    if (n.name === "Number") return text(n).includes(".") ? "float" : "int";
    if (n.name === "VariableName")
      return (
        symbols.get(text(n))?.type || (builtinTypes.has(text(n)) ? text(n) : "")
      );
    if (n.name === "MemberExpression") {
      const base = infer(n.firstChild),
        attr = text(n.lastChild);
      return classes.get(base)?.get(attr)?.type || base + "." + attr;
    }
    if (n.name === "CallExpression") {
      const name = text(n.firstChild);
      if (builtinTypes.has(name) || classes.has(name)) return name;
      if (name === "input") return "str";
      if (["sorted", "list", "dir"].includes(name)) return "list";
      const target = infer(n.firstChild);
      if (/^str\.(split|rsplit|splitlines)$/.test(target)) return "list";
      if (
        /^str\.(strip|lstrip|rstrip|upper|lower|replace|title|format|join|capitalize|casefold|swapcase)$/.test(
          target,
        )
      )
        return "str";
      if (target.endsWith(".copy")) return target.slice(0, -5);
      if (target.startsWith("datetime.")) return target;
    }
    return "";
  }
  function remember(base, label, kind, type = "") {
    if (!label || !base) return;
    if (!seen.has(base)) seen.set(base, new Map());
    seen.get(base).set(label, { label, kind, type });
  }
  function visit(n, cls) {
    if (!n || n.from >= offset) return;
    switch (n.name) {
      case "ClassDefinition": {
        const name = text(n.getChild("VariableName"));
        const props = new Map();
        classes.set(name, props);
        add(name, name, "Class");
        for (const child of children(n.getChild("Body"))) {
          if (child.name !== "FunctionDefinition") continue;
          const label = text(child.getChild("VariableName"));
          if (!label.startsWith("__"))
            props.set(label, { label, kind: "Method" });
          for (const stmt of children(child.getChild("Body"))) {
            const lhs = stmt.firstChild;
            if (
              stmt.name === "AssignStatement" &&
              lhs?.name === "MemberExpression" &&
              text(lhs.firstChild) === "self"
            ) {
              const label = text(lhs.lastChild);
              props.set(label, {
                label,
                kind: "Field",
                type: infer(stmt.lastChild),
              });
            }
          }
        }
        if (offset <= n.to) visit(n.getChild("Body"), name);
        return;
      }
      case "FunctionDefinition": {
        add(text(n.getChild("VariableName")), "", "Function");
        if (offset > n.to) return;
        for (const p of children(n.getChild("ParamList"))) {
          if (p.name !== "VariableName" || p.prevSibling?.name === "AssignOp")
            continue;
          add(text(p), text(p) === "self" ? cls : annotation(p.nextSibling));
        }
        break;
      }
      case "ImportStatement": {
        const from =
          n.firstChild.name === "from"
            ? text(n.firstChild.nextSibling) + "."
            : "";
        for (let p = n.getChild("import")?.nextSibling; p; p = p.nextSibling) {
          if (p.name !== "VariableName") continue;
          const name = text(p);
          if (p.nextSibling?.name === "as" && p.nextSibling.nextSibling)
            p = p.nextSibling.nextSibling;
          add(text(p), from + name, "Module");
        }
        break;
      }
      case "ForStatement":
        for (const p of children(n)) {
          if (p.name === "in") break;
          if (p.name === "VariableName") add(text(p));
        }
        break;
      case "AssignStatement": {
        const op = n.getChild("AssignOp");
        if (!op || op.to > offset) break;
        const vars = [];
        for (const p of children(n)) {
          if (p.name === "AssignOp") break;
          if (p.name === "VariableName") vars.push(p);
        }
        let value = op.nextSibling;
        for (const v of vars) {
          add(text(v), annotation(v.nextSibling) || infer(value));
          value = value?.nextSibling?.nextSibling;
        }
        break;
      }
      case "MemberExpression":
        if (n.lastChild?.name === "PropertyName" && n.to < offset)
          remember(
            text(n.firstChild),
            text(n.lastChild),
            n.parent.name === "CallExpression" ? "Method" : "Field",
          );
        break;
    }
    for (const child of children(n)) visit(child, cls);
  }
  visit(tree.topNode);
  if (!member) return [...symbols.values()].filter((s) => s.label);
  let node = tree.resolveInner(offset, -1);
  while (node && node.name !== "MemberExpression") node = node.parent;
  if (!node) return [];
  const receiver = node.firstChild,
    type = infer(receiver);
  const result = new Map(seen.get(text(receiver)));
  for (const [key, item] of classes.get(type) || []) result.set(key, item);
  for (const [table, kind] of [
    [methods, "Method"],
    [fields, "Field"],
  ]) {
    if (Object.hasOwn(table, type))
      for (const label of table[type].split(" "))
        result.set(label, { label, kind, type });
  }
  return [...result.values()];
}
