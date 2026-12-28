const host = document.createElement("div"),
  root = host.attachShadow({ mode: "closed" });
host.style.cssText =
  "all:initial!important;position:fixed!important;z-index:2147483647!important;top:0!important;left:0!important";
root.innerHTML = `<style>button{position:fixed;background:#192440;color:#74f6db;border:1px solid #465571;box-shadow:0 3px 10px #0003;cursor:pointer;padding:6px 10px;font:bold 13px monospace;border-radius:7px}dialog{margin:auto;padding:0;width:94vw;height:90vh;border:1px solid #415276;border-radius:14px;background:#182033}dialog::backdrop{background:#080d1dbb}iframe{width:100%;height:100%;border:0;display:block}</style><button hidden title="啟用 VS Code 模式 (Alt+Shift+E)">&lt;/&gt; VS Code</button><dialog></dialog>`;
const button = root.querySelector("button"),
  dialog = root.querySelector("dialog");
let target, port;
const w3 =
  location.origin === "https://www.w3schools.com" &&
  location.pathname === "/python/trypython.asp";
const source = () => w3 && document.querySelector("textarea#textareaCode");
const wrapper = () => w3 && document.querySelector(".CodeMirror");
function sync(field, action) {
  if (field !== source() || !wrapper()) return true;
  return !field.dispatchEvent(
    new Event("textcode:" + action, { bubbles: true, cancelable: true }),
  );
}
const editable = (t) =>
  t instanceof HTMLTextAreaElement &&
  t.isConnected &&
  !t.matches(":disabled") &&
  !t.readOnly;
function place() {
  button.hidden = true;
  if (
    dialog.open ||
    !editable(target) ||
    (![host, target].includes(document.activeElement) &&
      !(target === source() && wrapper()?.contains(document.activeElement)))
  )
    return;
  const r = (
    (target === source() && wrapper()) ||
    target
  ).getBoundingClientRect();
  if (r.bottom < 0 || r.top > innerHeight || !r.width) return;
  button.style.left = Math.max(0, Math.min(innerWidth, r.right) - 106) + "px";
  button.style.top =
    (r.top > 36 ? r.top - 34 : Math.min(innerHeight - 34, r.bottom + 2)) + "px";
  button.hidden = false;
}
document.addEventListener(
  "focusin",
  (e) => {
    if (e.target === host) return;
    target =
      wrapper() && wrapper().contains(e.target)
        ? source()
        : editable(e.target)
          ? e.target
          : null;
    if (w3 && target === source()) {
      target.autocapitalize = "off";
      e.target.setAttribute("autocapitalize", "off");
    }
    if (target && !host.isConnected) document.documentElement.append(host);
    place();
  },
  true,
);
document.addEventListener("focusout", () => requestAnimationFrame(place), true);
addEventListener("scroll", place, true);
addEventListener("resize", place);
button.onmousedown = (e) => e.preventDefault();
button.onclick = openEditor;
document.addEventListener(
  "keydown",
  (e) => {
    if (e.altKey && e.shiftKey && e.code === "KeyE" && editable(target)) {
      e.preventDefault();
      openEditor();
    }
  },
  true,
);
dialog.oncancel = (e) => {
  e.preventDefault();
  port?.postMessage({ cancel: true });
};
function openEditor() {
  if (dialog.open || !editable(target)) return;
  if (!sync(target, "read")) return;
  const field = target,
    value = field.value,
    start = field.selectionStart,
    end = field.selectionEnd;
  const iframe = document.createElement("iframe"),
    channel = new MessageChannel();
  port = channel.port1;
  const url = chrome.runtime.getURL("editor.html");
  iframe.src = url;
  iframe.title = "TextCode";
  iframe.onload = () => {
    iframe.onload = null;
    iframe.contentWindow.postMessage(
      { value, start, end, site: location.origin, python: w3 },
      new URL(url).origin,
      [channel.port2],
    );
  };
  port.onmessage = ({ data }) => {
    if (data.save) {
      if (!editable(field) || !sync(field, "read") || field.value !== value)
        return port.postMessage({
          error: "原文字區已變更或無法編輯。請複製草稿後關閉。",
        });
      if (field.maxLength >= 0 && data.text.length > field.maxLength)
        return port.postMessage({ error: "超過字數上限 " + field.maxLength });
      if (data.text !== value) {
        Object.getOwnPropertyDescriptor(
          HTMLTextAreaElement.prototype,
          "value",
        ).set.call(field, data.text);
        if (!sync(field, "apply") || field.value !== data.text)
          return port.postMessage({ error: "網站未接受變更，請複製草稿。" });
        field.dispatchEvent(new Event("input", { bubbles: true }));
        field.dispatchEvent(new Event("change", { bubbles: true }));
      }
    }
    if (data.save || data.close) {
      port.close();
      dialog.close();
      dialog.replaceChildren();
      field.focus();
      if (data.save) field.setSelectionRange(data.cursor, data.cursor);
      place();
    }
  };
  button.hidden = true;
  dialog.append(iframe);
  dialog.showModal();
}
chrome.runtime.onMessage.addListener((msg, _, reply) => {
  if (msg.site) {
    reply({ origin: location.origin, python: w3 });
    return;
  }
  if (msg.open) {
    if (!editable(target))
      target =
        source() ||
        [...document.querySelectorAll("textarea")].find(
          (t) => editable(t) && t.getClientRects().length,
        );
    if (target && !host.isConnected) document.documentElement.append(host);
    openEditor();
    reply(dialog.open);
  }
});
