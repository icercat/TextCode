// The sandbox has an opaque origin, no extension APIs, and no network access.
// Its only link to the editor is the private port transferred on startup.
addEventListener("message", function init(event) {
  if (
    event.source !== parent ||
    !event.origin.startsWith("chrome-extension://") ||
    !event.ports[0]
  )
    return;
  removeEventListener("message", init);
  const port = event.ports[0];
  const url = URL.createObjectURL(
    new Blob([PYTHON_WORKER_SOURCE], { type: "text/javascript" }),
  );
  try {
    const worker = new Worker(url);
    worker.onerror = (e) =>
      port.postMessage({
        type: "failure",
        text: e.message || "無法啟動 Python Worker",
      });
    worker.onmessage = ({ data }) => port.postMessage(data);
    port.onmessage = ({ data }) => worker.postMessage(data);
    const { wasm, stdlib } = event.data;
    worker.postMessage(event.data, [wasm, stdlib]);
    addEventListener("pagehide", () => worker.terminate(), { once: true });
  } catch (err) {
    port.postMessage({ type: "failure", text: String(err) });
  } finally {
    addEventListener("pagehide", () => URL.revokeObjectURL(url), {
      once: true,
    });
  }
});
