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
// Primitives use their Python name. Containers additionally carry element
// information and, when known, the values at individual indices or keys.
methods.bool = methods.int;
fields.bool = fields.int;
methods.bytes =
  "capitalize center count decode endswith find hex index isalnum isalpha isdigit islower isspace istitle isupper join lower lstrip replace rfind rindex rsplit rstrip split splitlines startswith strip title upper";
methods.range = "count index";
fields.range = "start stop step";
const builtins = new Set([
  "str",
  "list",
  "tuple",
  "set",
  "dict",
  "int",
  "float",
  "bool",
  "bytes",
  "range",
]);
const nameOf = (t) => t?.name || t || "";
const element = (t) =>
  t?.item ||
  (t === "str" ? "str" : t === "range" || t === "bytes" ? "int" : "");
const sequence = (name, item, parts) => ({ name, item, parts });
const tuple = (parts) => sequence("tuple", common(parts), parts);
const dictionary = (item, value, keys) => ({ name: "dict", item, value, keys });
function common(types) {
  if (!types.length || !types[0]) return "";
  if (types.every((t) => t === types[0])) return types[0];
  const first = nameOf(types[0]);
  return types.every((t) => nameOf(t) === first) ? first : "";
}
function describe(t, depth = 0) {
  const name = nameOf(t);
  if (!name || depth >= 3 || typeof t === "string") return name;
  const args =
    name === "dict"
      ? [t.item, t.value]
      : name === "tuple" && t.parts
        ? t.parts.slice(0, 5)
        : [t.item];
  if (!args.some(Boolean)) return name;
  return (
    name + "[" + args.map((a) => describe(a, depth + 1) || "?").join(", ") + "]"
  );
}
function* children(n) {
  for (let c = n?.firstChild; c; c = c.nextSibling) yield c;
}
const argsOf = (n) =>
  Array.from(children(n)).filter(
    (c) =>
      !["(", ")", "[", "]", "{", "}", ",", ":", "Comment"].includes(c.name) &&
      !c.type.isError,
  );
const typeAliases = new Map([
  ["List", "list"],
  ["Tuple", "tuple"],
  ["Set", "set"],
  ["Dict", "dict"],
  ["Sequence", "list"],
]);
const strings = new Set(
  "input str repr format ascii chr bin hex oct".split(" "),
);
const integers = new Set("len ord id hash int".split(" "));
function builtinCall(name, types) {
  const first = types[0];
  switch (name) {
    case "sorted":
    case "list":
      return sequence("list", element(first));
    case "set":
    case "tuple":
      return sequence(name, element(first));
    case "enumerate":
      return sequence(name, tuple(["int", element(first)]));
    case "zip":
      return sequence(name, tuple(types.map(element)));
    case "map":
      return sequence(name, first);
    case "reversed":
    case "iter":
      return sequence(name, element(first));
    case "sum":
    case "min":
    case "max":
    case "next":
      return element(first) || common(types);
    case "abs":
    case "round":
      return name === "round" && types.length === 1 ? "int" : first;
    case "all":
    case "any":
    case "isinstance":
    case "issubclass":
    case "hasattr":
      return "bool";
    case "dir":
      return sequence("list", "str");
  }
  if (strings.has(name)) return "str";
  if (integers.has(name)) return "int";
  if (builtins.has(name)) return name;
  return "";
}
function methodReturn(base, method, args, key) {
  const name = nameOf(base);
  if (name === "str" || name === "bytes") {
    if (["split", "rsplit", "splitlines"].includes(method))
      return sequence("list", name);
    if (["partition", "rpartition"].includes(method))
      return tuple([name, name, name]);
    if (["startswith", "endswith"].includes(method) || method.startsWith("is"))
      return "bool";
    if (["count", "find", "index", "rfind", "rindex"].includes(method))
      return "int";
    if (method === "encode") return "bytes";
    if (method === "decode" || method === "hex") return "str";
    if (methods[name].split(" ").includes(method)) return name;
  }
  if (method === "copy") return base;
  if (
    ["list", "tuple", "range"].includes(name) &&
    ["count", "index"].includes(method)
  )
    return "int";
  if (name === "dict") {
    if (["get", "pop", "setdefault"].includes(method))
      return base.keys?.get(key) || base.value || args[1] || "";
    if (method === "items")
      return sequence("dict_items", tuple([base.item, base.value]));
    if (method === "keys" || method === "values")
      return sequence(
        "dict_" + method,
        method === "keys" ? base.item : base.value,
      );
  }
  if (method === "pop") return element(base);
  if (name === "math" && methods.math.split(" ").includes(method)) {
    if (method.startsWith("is") && method !== "isqrt") return "bool";
    if (["frexp", "modf"].includes(method))
      return tuple(["float", method === "frexp" ? "int" : "float"]);
    return [
      "ceil",
      "factorial",
      "floor",
      "gcd",
      "isqrt",
      "trunc",
      "comb",
      "perm",
      "lcm",
    ].includes(method)
      ? "int"
      : "float";
  }
  if (name === "random") {
    if (method === "choice") return element(args[0]);
    if (["choices", "sample"].includes(method))
      return sequence("list", element(args[0]));
    if (["randint", "randrange", "getrandbits"].includes(method)) return "int";
    if (["random", "uniform"].includes(method)) return "float";
  }
  if (name === "json" && method === "dumps") return "str";
  if (name === "datetime") return "datetime." + method;
  if (name === "datetime.datetime" || name === "datetime.date") {
    if (method === "date" || method === "time") return "datetime." + method;
    return ["isoformat", "strftime"].includes(method) ? "str" : name;
  }
  if (method === "bit_length" || method === "bit_count") return "int";
  if (method === "is_integer") return "bool";
  return "";
}
function binary(left, op, right) {
  const a = nameOf(left),
    b = nameOf(right);
  if (["==", "!=", "<", "<=", ">", ">=", "in", "is"].includes(op))
    return "bool";
  if (["int", "float"].includes(a) && ["int", "float"].includes(b))
    return op === "/" || a === "float" || b === "float" ? "float" : "int";
  if (op === "*" && a === "int") return right;
  if (op === "*" && b === "int") return left;
  if (op === "+" && a === "list" && b === "list")
    return sequence("list", common([element(left), element(right)]));
  if (op === "+" && a === b) return left;
  return "";
}

export function pythonHints(code, offset, member) {
  // The placeholder preserves scope after trailing whitespace and incomplete dots.
  const tree = parser.parse(code.slice(0, offset) + "_");
  const text = (n) => (n ? code.slice(n.from, n.to) : "");
  const key = (n) => (n?.name === "String" ? text(n).slice(1, -1) : undefined);
  const classes = new Map(),
    seen = new Map(),
    active = new Set();
  const symbols = new Map();
  // Bound nested calls and work per request for incomplete or recursive programs.
  let budget = 60000;
  function add(env, label, type = "", kind = "Variable", fn) {
    if (label) env.set(label, { label, type, kind, fn });
  }
  function annotation(n) {
    if (!n) return "";
    if (n.name === "TypeDef") return annotation(n.lastChild);
    if (n.name === "BinaryExpression")
      return n.lastChild.name === "None" ? annotation(n.firstChild) : "";
    if (n.name === "MemberExpression" && n.lastChild.name === "Subscript") {
      const name = annotation(n.firstChild),
        args = argsOf(n.lastChild).map(annotation);
      if (name === "Optional") return args[0];
      if (name === "dict") return dictionary(args[0], args[1]);
      if (name === "tuple") return tuple(args);
      return sequence(name, args[0]);
    }
    const raw = text(n)
      .replace(/^typing\./, "")
      .replace(/^['"]|['"]$/g, "");
    return typeAliases.get(raw) || raw;
  }
  function index(base, sub) {
    if (sub?.name === "Slice") return base;
    if (nameOf(base) === "dict")
      return base.keys?.get(key(sub)) || base.value || "";
    if (base?.parts && /^-?\d+$/.test(text(sub)))
      return base.parts.at(Number(text(sub))) || element(base);
    return element(base);
  }
  function infer(n, env, depth = 0) {
    if (!n || depth > 32 || --budget < 0 || n.from >= offset) return "";
    const get = (c) => infer(c, env, depth + 1);
    const first = n.firstChild,
      last = n.lastChild;
    switch (n.name) {
      case "String":
        return /^([rb]*b)/i.test(text(n)) ? "bytes" : "str";
      case "FormatString":
        return "str";
      case "Number":
        return !/^0[xob]/i.test(text(n)) && /[.e]/i.test(text(n))
          ? "float"
          : "int";
      case "Boolean":
        return "bool";
      case "VariableName":
        return env.get(text(n))?.type ?? (builtins.has(text(n)) ? text(n) : "");
      case "ParenthesizedExpression":
        return get(first.nextSibling);
      case "UnaryExpression":
        return text(first) === "not" ? "bool" : get(last);
      case "BinaryExpression":
        return binary(get(first), text(first.nextSibling), get(last));
      case "ConditionalExpression":
        return common([get(first), get(last)]);
      case "ArrayExpression":
      case "TupleExpression":
      case "SetExpression": {
        const parts = argsOf(n).slice(0, 128).map(get);
        return n.name === "TupleExpression"
          ? tuple(parts)
          : sequence(
              n.name === "SetExpression" ? "set" : "list",
              common(parts),
              parts,
            );
      }
      case "DictionaryExpression": {
        const keys = new Map(),
          kt = [],
          vt = [];
        for (const p of children(n)) {
          if (p.name !== ":") continue;
          const k = p.prevSibling,
            v = get(p.nextSibling);
          kt.push(get(k));
          vt.push(v);
          if (key(k) !== undefined) keys.set(key(k), v);
        }
        return dictionary(common(kt), common(vt), keys);
      }
      case "ArrayComprehensionExpression":
      case "SetComprehensionExpression":
      case "DictionaryComprehensionExpression": {
        const scoped = new Map(env);
        loop(n, scoped, depth + 1);
        const value = infer(first.nextSibling, scoped, depth + 1);
        if (n.name === "DictionaryComprehensionExpression")
          return dictionary(
            value,
            infer(n.getChild(":")?.nextSibling, scoped, depth + 1),
          );
        return sequence(
          n.name === "ArrayComprehensionExpression" ? "list" : "set",
          value,
        );
      }
      case "MemberExpression": {
        const base = get(first),
          attr = text(last);
        if (last.name === "Subscript") return index(base, argsOf(last)[0]);
        const name = nameOf(base);
        if (name === "math" && fields.math.split(" ").includes(attr))
          return "float";
        if (name === "os" && attr === "path") return "os.path";
        if (name === "datetime" && ["date", "datetime", "time"].includes(attr))
          return "datetime." + attr;
        return classes.get(name)?.get(attr)?.type || "";
      }
      case "CallExpression": {
        const args = argsOf(last),
          types = args.map(get);
        if (first.name === "MemberExpression") {
          const base = get(first.firstChild),
            attr = text(first.lastChild);
          const fn = classes.get(nameOf(base))?.get(attr)?.fn;
          return fn
            ? call(fn, [base, ...types], env, depth + 1)
            : methodReturn(base, attr, types, key(args[0]));
        }
        const name = text(first),
          entry = env.get(name);
        if (entry?.fn) return call(entry.fn, types, env, depth + 1);
        if (classes.has(name)) return name;
        if (entry?.kind === "Module" && entry.type.includes(".")) {
          const [module, method] = entry.type.split(".");
          return methodReturn(module, method, types, key(args[0]));
        }
        return builtinCall(name, types);
      }
      default:
        return "";
    }
  }
  function parameters(fn, env, args) {
    let i = 0;
    for (const p of children(fn.getChild("ParamList"))) {
      if (
        p.name !== "VariableName" ||
        !["(", ",", "*", "**"].includes(p.prevSibling?.name)
      )
        continue;
      const next = p.nextSibling,
        op = next?.name === "TypeDef" ? next.nextSibling : next;
      const hint = next?.name === "TypeDef" ? annotation(next) : "";
      const value =
        hint ||
        args[i] ||
        (op?.name === "AssignOp" ? infer(op.nextSibling, env) : "");
      add(env, text(p), value);
      i++;
    }
  }
  function call(fn, args, env, depth) {
    const hint = annotation(fn.getChild("TypeDef"));
    if (hint) return hint;
    if (active.size >= 12 || depth > 12 || active.has(fn.from) || budget < 0)
      return "";
    active.add(fn.from);
    const scoped = new Map(env),
      returns = [];
    budget -= env.size;
    parameters(fn, scoped, args);
    visit(fn.getChild("Body"), scoped, returns);
    active.delete(fn.from);
    return common(returns);
  }
  function bind(targets, type, env) {
    targets.forEach((v, i) =>
      add(
        env,
        text(v),
        targets.length === 1 ? type : type?.parts?.[i] || element(type),
      ),
    );
  }
  function loop(n, env, depth = 0) {
    const targets = [];
    for (let p = n.getChild("for")?.nextSibling; p; p = p.nextSibling) {
      if (p.name === "in") {
        bind(targets, element(infer(p.nextSibling, env, depth)), env);
        break;
      }
      if (p.name === "VariableName") targets.push(p);
    }
  }
  function assign(n, env) {
    const op = n.getChildren("AssignOp").at(-1),
      hint = annotation(n.getChild("TypeDef"));
    if (op && n.to > offset) return; // RHS may still be reading the old value
    if (!op) {
      if (hint && n.firstChild.name === "VariableName")
        add(env, text(n.firstChild), hint);
      return;
    }
    const values = [];
    for (let value = op.nextSibling; value; value = value.nextSibling) {
      if (value.name !== "," && value.name !== "Comment")
        values.push(infer(value, env));
    }
    const type = hint || (values.length > 1 ? tuple(values) : values[0]);
    let targets = [];
    for (const p of children(n)) {
      if (p.name === "AssignOp") {
        bind(targets, type, env);
        if (env === symbols) for (const v of targets) seen.delete(text(v));
        targets = [];
        if (p.from === op.from) break;
      } else if (p.name === "VariableName") targets.push(p);
      else if (
        p.name === "MemberExpression" &&
        p.lastChild.name === "Subscript"
      ) {
        const name = text(p.firstChild),
          base = env.get(name)?.type,
          k = key(argsOf(p.lastChild)[0]);
        if (nameOf(base) === "dict" && k !== undefined) {
          const keys = new Map(base.keys);
          keys.set(k, type);
          add(env, name, dictionary("str", common([...keys.values()]), keys));
        }
      }
    }
  }
  function observe(n, env) {
    const target = n.firstChild;
    if (
      target?.name !== "MemberExpression" ||
      target.firstChild.name !== "VariableName"
    )
      return;
    const label = text(target.firstChild),
      method = text(target.lastChild),
      base = env.get(label)?.type;
    if (!base) {
      // Only guess from a method when it points to a single common container.
      const types = ["str", "list", "dict", "set", "tuple"].filter((t) =>
        methods[t].split(" ").includes(method),
      );
      if (types.length === 1) add(env, label, types[0]);
    }
    const name = nameOf(env.get(label)?.type);
    if (
      (name === "list" && ["append", "extend", "insert"].includes(method)) ||
      (name === "set" && method === "add")
    ) {
      const args = argsOf(n.lastChild);
      let item = infer(args.at(-1), env);
      if (method === "extend") item = element(item);
      add(
        env,
        label,
        sequence(name, base?.item ? common([base.item, item]) : item),
      );
    }
  }
  function visit(n, env, returns, cls = "", level = 0) {
    if (!n || n.from >= offset || level > 80 || --budget < 0) return;
    switch (n.name) {
      case "ClassDefinition": {
        const name = text(n.getChild("VariableName")),
          props = new Map();
        classes.set(name, props);
        add(env, name, name, "Class");
        for (const fn of children(n.getChild("Body"))) {
          if (fn.name !== "FunctionDefinition") continue;
          const label = text(fn.getChild("VariableName"));
          if (!label.startsWith("__"))
            props.set(label, { label, kind: "Method", fn });
          const scoped = new Map(env);
          parameters(fn, scoped, [name]);
          for (const stmt of children(fn.getChild("Body"))) {
            if (stmt.name !== "AssignStatement") continue;
            const lhs = stmt.firstChild;
            if (
              lhs.name === "MemberExpression" &&
              text(lhs.firstChild) === "self"
            ) {
              const field = text(lhs.lastChild);
              props.set(field, {
                label: field,
                kind: "Field",
                type:
                  annotation(stmt.getChild("TypeDef")) ||
                  infer(stmt.lastChild, scoped),
              });
            }
          }
        }
        if (offset <= n.to)
          visit(n.getChild("Body"), env, returns, name, level + 1);
        return;
      }
      case "FunctionDefinition": {
        add(
          env,
          text(n.getChild("VariableName")),
          annotation(n.getChild("TypeDef")),
          "Function",
          n,
        );
        if (offset > n.to) return;
        parameters(n, env, [cls]);
        break;
      }
      case "ReturnStatement":
        if (returns) {
          const values = argsOf(n)
            .slice(1)
            .map((v) => infer(v, env));
          returns.push(values.length > 1 ? tuple(values) : values[0]);
        }
        return;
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
          add(env, text(p), from + name, "Module");
        }
        return;
      }
      case "IfStatement": {
        const condition = n.firstChild.nextSibling;
        const body = n.getChild("Body");
        if (
          body &&
          body.from <= offset &&
          body.to >= offset &&
          condition?.name === "CallExpression" &&
          text(condition.firstChild) === "isinstance"
        ) {
          const [target, type] = argsOf(condition.lastChild);
          if (target?.name === "VariableName" && type)
            add(env, text(target), annotation(type));
        }
        break;
      }
      case "ForStatement":
        loop(n, env);
        break;
      case "AssignStatement":
        assign(n, env);
        break;
      case "ExpressionStatement":
        if (n.firstChild?.name === "CallExpression" && n.to < offset)
          observe(n.firstChild, env);
        break;
      case "MemberExpression":
        if (
          env === symbols &&
          n.lastChild?.name === "PropertyName" &&
          n.to < offset
        ) {
          const base = text(n.firstChild),
            label = text(n.lastChild);
          if (!seen.has(base)) seen.set(base, new Map());
          seen.get(base).set(label, {
            label,
            kind: n.parent.name === "CallExpression" ? "Method" : "Field",
          });
        }
        break;
    }
    for (const child of children(n)) visit(child, env, returns, cls, level + 1);
  }
  visit(tree.topNode, symbols);
  const display = (map) =>
    Array.from(map.values(), ({ label, kind, type }) => ({
      label,
      kind,
      type: describe(type),
    }));
  if (!member) return display(symbols);
  let node = tree.resolveInner(offset, -1);
  while (node && node.name !== "MemberExpression") node = node.parent;
  if (!node) return [];
  const receiver = node.firstChild,
    type = infer(receiver, symbols),
    name = nameOf(type);
  const result = new Map(seen.get(text(receiver)));
  for (const [key, item] of classes.get(name) || []) result.set(key, item);
  for (const [table, kind] of [
    [methods, "Method"],
    [fields, "Field"],
  ]) {
    if (Object.hasOwn(table, name))
      for (const label of table[name].split(" "))
        result.set(label, { label, kind, type });
  }
  return display(result);
}
