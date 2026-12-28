const $ = (id) => document.getElementById(id);
fillLanguages($("scope"));
let editing, pending;
function reset() {
  editing = null;
  $("form").reset();
  $("title").textContent = "新增片段";
  $("status").textContent = "";
}
$("clear").onclick = reset;
$("example").onclick = () => {
  if ($("body").value && !confirm("要將目前表單替換為 Python 範例嗎？")) return;
  reset();
  $("name").value = "逐項列印";
  $("scope").value = "python";
  $("prefix").value = "eachp";
  $("body").value = "for ${1:item} in ${2:items}:\n    print($1)\n$0";
};
$("body").onkeydown = (e) => {
  if (e.key === "Tab" && !e.shiftKey) {
    e.preventDefault();
    const box = e.target;
    box.setRangeText("    ", box.selectionStart, box.selectionEnd, "end");
  }
};
async function snippets() {
  return (await chrome.storage.local.get("mySnippets")).mySnippets || [];
}
async function update(fn) {
  try {
    await navigator.locks.request("mySnippets", async () => {
      const rows = await snippets();
      const message = fn(rows);
      await chrome.storage.local.set({ mySnippets: rows });
      reset();
      $("status").textContent = message;
    });
  } catch (e) {
    $("status").textContent = e.message;
  }
}
$("form").onsubmit = (e) => {
  e.preventDefault();
  const name = $("name").value.trim(),
    prefix = $("prefix").value.trim(),
    lang = $("scope").value,
    body = $("body").value;
  update((rows) => {
    if (!name || !body.trim()) throw Error("請填寫片段名稱和程式碼。");
    if (!/^[\p{L}_][\p{L}\p{N}_]*$/u.test(prefix))
      throw Error("前綴請使用文字、數字或底線，開頭不能是數字。");
    if (
      rows.some(
        (s) =>
          s.id !== editing &&
          s.prefix === prefix &&
          (!lang || !s.scope.length || s.scope.includes(lang)),
      )
    )
      throw Error("這個語言已有相同前綴，請改用其他前綴。");
    const item = {
      name,
      prefix,
      scope: lang ? [lang] : [],
      body,
      id: editing || crypto.randomUUID(),
    };
    const index = rows.findIndex((s) => s.id === editing);
    if (index === -1) rows.push(item);
    else rows[index] = item;
    return "已儲存 " + prefix + "，可在編輯器輸入此前綴。";
  });
};
$("confirm").onclose = () => {
  if ($("confirm").returnValue !== "yes") return;
  update((rows) => {
    const i = rows.findIndex((s) => s.id === pending.id);
    if (i !== -1) rows.splice(i, 1);
    return "已刪除 " + pending.prefix;
  });
};
async function render() {
  const rows = await snippets();
  $("count").textContent = rows.length;
  $("list").textContent = rows.length ? "" : "尚未建立片段。試試 Python 範例。";
  for (const s of rows) {
    const row = document.createElement("section"),
      info = document.createElement("div"),
      prefix = document.createElement("strong"),
      desc = document.createElement("small"),
      edit = document.createElement("button"),
      remove = document.createElement("button");
    prefix.textContent = s.prefix;
    desc.textContent =
      s.name +
      " · " +
      Array.from($("scope").options).find((o) => o.value === (s.scope[0] || ""))
        .text;
    info.append(prefix, desc);
    edit.textContent = "編輯";
    edit.onclick = () => {
      editing = s.id;
      $("title").textContent = "編輯片段";
      $("status").textContent = "";
      for (const key of ["name", "prefix", "body"]) $(key).value = s[key];
      $("scope").value = s.scope[0] || "";
      $("name").focus();
    };
    remove.textContent = "刪除";
    remove.onclick = () => {
      pending = s;
      $("question").textContent = "刪除「" + s.name + "」片段？";
      $("confirm").returnValue = "";
      $("confirm").showModal();
    };
    row.append(info, edit, remove);
    $("list").append(row);
  }
}
chrome.storage.onChanged.addListener((changes) => {
  if (changes.mySnippets) render();
});
render();
