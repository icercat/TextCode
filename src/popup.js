const $ = (id) => document.getElementById(id);
const python = $("python-enabled");
chrome.storage.local.get("pythonEnabled").then(({ pythonEnabled }) => {
  python.checked = pythonEnabled !== false;
  python.disabled = false;
});
python.onchange = async () => {
  python.disabled = true;
  try {
    await chrome.storage.local.set({ pythonEnabled: python.checked });
  } catch {
    python.checked = !python.checked;
    $("status").textContent = "無法儲存 Python 設定。";
  } finally {
    python.disabled = false;
  }
};
$("manage").onclick = () => chrome.runtime.openOptionsPage();
chrome.tabs.query({ active: true, currentWindow: true }).then(async ([tab]) => {
  const origin = await chrome.tabs
    .sendMessage(tab.id, { site: true })
    .catch(() => null);
  if (!origin) {
    $("site").textContent = "請重新整理一般 HTTP 或 HTTPS 網頁後再試。";
    $("lang").disabled = $("open").disabled = true;
    return;
  }
  const url = new URL(origin.origin);
  $("site").textContent = url.host;
  languages(url.origin, origin.python);
  $("open").onclick = async () => {
    try {
      if (await chrome.tabs.sendMessage(tab.id, { open: true })) window.close();
      else $("status").textContent = "找不到可編輯的多行文字區。";
    } catch {
      $("status").textContent = "請重新整理網頁。Chrome 限制頁面無法使用。";
    }
  };
});
$("custom").onclick = () =>
  chrome.tabs.create({ url: chrome.runtime.getURL("snippets.html") });
