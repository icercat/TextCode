import "@codingame/monaco-vscode-api/vscode/vs/workbench/api/common/extHost.common.services";
import "@codingame/monaco-vscode-api/vscode/vs/workbench/api/worker/extHost.worker.services";
import { ExtensionHostMain } from "@codingame/monaco-vscode-api/vscode/vs/workbench/api/common/extensionHostMain";
import { RPCProtocol } from "@codingame/monaco-vscode-api/vscode/vs/workbench/services/extensions/common/rpcProtocol";
import {
  MainContext,
  ExtHostContext,
} from "@codingame/monaco-vscode-api/vscode/vs/workbench/api/common/extHost.protocol";
import { Emitter } from "@codingame/monaco-vscode-api/vscode/vs/base/common/event";
import { URI } from "@codingame/monaco-vscode-api/vscode/vs/base/common/uri";
import { CancellationToken } from "@codingame/monaco-vscode-api/vscode/vs/base/common/cancellation";

const report = postMessage.bind(self);
// Keep the built-in host transport private to the adapter.
self.postMessage = undefined;
self.importScripts = undefined;
self.Worker = undefined;
const toHost = new Emitter(),
  toMain = new Emitter();
const rpc = new RPCProtocol({
  onMessage: toMain.event,
  send: (msg) => queueMicrotask(() => toHost.fire(msg)),
});
const proxy = (name) => rpc.getProxy(ExtHostContext[name]);
import { score } from "@codingame/monaco-vscode-api/vscode/vs/editor/common/languageSelector";
import {
  ISuggestDataDtoField as field,
  ISuggestResultDtoField as result,
} from "@codingame/monaco-vscode-api/vscode/vs/workbench/api/common/extHost.protocol";

// The two VS Code RPC endpoints stay inside this worker. Only data for the
// active text model crosses the sandbox boundary, never a raw RPC request.
const dir = URI.file("/textcode");
let uri,
  language,
  started = false,
  nextEdit = 0;
const edits = new Map(),
  commands = new Set(),
  providers = new Map();
function register(kind, handle, selector, triggers = []) {
  if (!score(selector, uri, language, true)) return;
  providers.set(handle, kind);
  report({ type: "register", kind, handle, triggers });
}
function listCommands() {
  report({ type: "commands", commands: [...commands] });
}
function failure(error) {
  report({ type: "failure", text: error?.message || String(error) });
}
function warning(error) {
  report({ type: "notice", text: error?.message || String(error) });
}
const api = {
  $getInitialState: () => ({ isFocused: true, isActive: true }),
  $getTools: () => [],
  $trySetSelections(id, selections) {
    if (id === "editor") report({ type: "selections", selections });
  },
  $asBrowserUri: (uri) => uri,
  $registerCommand(id) {
    if (!id.startsWith("__")) {
      commands.add(id);
      listCommands();
    }
  },
  $unregisterCommand(id) {
    commands.delete(id);
    listCommands();
  },
  $getCommands: () => [...commands],
  $registerCompletionsProvider: (h, s, t) => register("complete", h, s, t),
  $registerHoverProvider: (h, s) => register("hover", h, s),
  $unregister(handle) {
    if (providers.delete(handle)) report({ type: "unregister", handle });
  },
  $tryApplyEdits(id, version, changes) {
    if (id !== "editor") return false;
    const seq = ++nextEdit;
    return new Promise((resolve) => {
      edits.set(seq, resolve);
      report({ type: "edit", seq, version, changes });
    });
  },
  $showMessage: (_, text) => warning(text),
  $onExtensionActivationError: (_, error) => failure(error),
  $onExtensionRuntimeError: (_, error) => warning(error),
  $onDidActivateExtension: () => report({ type: "active" }),
  $onUnexpectedError: warning,
};
// Startup notifications for workbench services that TextCode does not expose.
const notifications = new Set([
  "$createLogger",
  "$log",
  "$flush",
  "$logExtensionHostMessage",
  "$registerProcessSupport",
  "$registerSupportedExecutions",
  "$registerTaskSystem",
  "$registerDebugTypes",
  "$setPerformanceMarks",
  "$onWillActivateExtension",
  "$publicLog2",
  "$initializeExtensionStorage",
  "$setValue",
  "$registerExtensionStorageKeysToSync",
]);
for (const [name, id] of Object.entries(MainContext)) {
  rpc.set(
    id,
    new Proxy(
      {},
      {
        get: (_, method) => {
          if (Object.hasOwn(api, method)) return api[method];
          if (notifications.has(method)) return () => {};
          return () => {
            const error = new Error(
              "主機未支援 " + name + "." + String(method),
            );
            warning(error);
            throw error;
          };
        },
      },
    ),
  );
}
async function boot({
  id,
  web,
  languageId,
  lines,
  versionId,
  selections,
  EOL,
  filename,
}) {
  language = languageId;
  uri = URI.file("/textcode/" + filename);
  const identifier = { value: id },
    extensionLocation = URI.file("/extensions/" + id);
  const entry = URI.joinPath(extensionLocation, "extension.js").toString(true);
  self.fetch = async (url) => {
    if (String(url) !== entry) throw Error("外掛無法存取網路或其他檔案");
    return new Response(web.source);
  };
  const extension = {
    ...web.manifest,
    browser: "extension.js",
    identifier,
    extensionLocation,
    isBuiltin: false,
    isUserBuiltin: false,
    isUnderDevelopment: false,
    targetPlatform: "web",
    activationEvents: [],
  };
  new ExtensionHostMain(
    {
      onMessage: toHost.event,
      send: (msg) => queueMicrotask(() => toMain.fire(msg)),
    },
    {
      version: "1.148.0",
      quality: "stable",
      parentPid: 0,
      environment: {
        appName: "TextCode",
        appHost: "web",
        appUriScheme: "textcode",
        appLanguage: "en",
        globalStorageHome: dir,
        workspaceStorageHome: dir,
        isPortable: false,
        isExtensionDevelopmentDebug: false,
      },
      consoleForward: { includeStack: false, logNative: false },
      extensions: {
        versionId: 1,
        allExtensions: [extension],
        myExtensions: [identifier],
        activationEvents: {},
      },
      telemetryInfo: {},
      logLevel: 3,
      loggers: [],
      logsLocation: dir,
      autoStart: true,
      remote: { isRemote: false, connectionData: null },
      uiKind: 2,
    },
    {
      exit: () => self.close(),
      exists: async () => false,
      realpath: async (p) => p,
    },
    null,
    new Map(),
  );
  const empty = { contents: {}, keys: [], overrides: [] };
  await proxy("ExtHostConfiguration").$initializeConfiguration({
    defaults: empty,
    policy: empty,
    application: empty,
    userLocal: empty,
    userRemote: empty,
    user: empty,
    workspace: empty,
    folders: [],
    configurationScopes: [],
  });
  await proxy("ExtHostDocumentsAndEditors").$acceptDocumentsAndEditorsDelta({
    addedDocuments: [
      {
        uri,
        lines,
        EOL,
        languageId,
        versionId,
        isDirty: false,
        encoding: "utf8",
      },
    ],
    addedEditors: [
      {
        id: "editor",
        documentUri: uri,
        options: {
          tabSize: 4,
          indentSize: 4,
          insertSpaces: true,
          cursorStyle: 1,
          lineNumbers: 1,
        },
        selections,
        visibleRanges: [],
      },
    ],
    newActiveEditor: "editor",
  });
  await proxy("ExtHostWorkspace").$initializeWorkspace(null, true);
  await proxy("ExtHostExtensionService").$activate(identifier, {
    startup: false,
    extensionId: identifier,
    activationEvent: "*",
  });
}
async function provide({ kind, handle, position, context }) {
  if (providers.get(handle) !== kind) return [];
  const features = proxy("ExtHostLanguageFeatures");
  if (kind === "hover") {
    const hover = await features.$provideHover(
      handle,
      uri,
      position,
      {},
      CancellationToken.None,
    );
    return hover?.contents.map((c) => c.value) || [];
  }
  const list = await features.$provideCompletionItems(
    handle,
    uri,
    position,
    context,
    CancellationToken.None,
  );
  if (!list) return [];
  try {
    return list[result.completions].slice(0, 200).map((item) => ({
      label: item[field.label]?.label ?? item[field.label],
      detail: item[field.detail],
      kind: item[field.kind],
      insertText: item[field.insertText],
      rules: item[field.insertTextRules],
      range: item[field.range] ?? list[result.defaultRanges],
    }));
  } finally {
    await features.$releaseCompletionItems(handle, list.x);
  }
}
async function receive(data) {
  switch (data.type) {
    case "start":
      if (!started) {
        started = true;
        await boot(data);
      }
      break;
    case "change":
      await proxy("ExtHostDocuments").$acceptModelChanged(
        uri,
        data.event,
        true,
      );
      break;
    case "select":
      await proxy("ExtHostEditors").$acceptEditorPropertiesChanged("editor", {
        selections: { selections: data.selections },
      });
      break;
    case "edited":
      edits.get(data.seq)?.(data.ok);
      edits.delete(data.seq);
      break;
    case "command":
      if (commands.has(data.id))
        await proxy("ExtHostCommands").$executeContributedCommand(data.id, []);
      break;
    case "provide":
      report({ type: "result", seq: data.seq, items: await provide(data) });
      break;
  }
}
self.onmessage = ({ data }) =>
  receive(data).catch(data.type === "start" ? failure : warning);
self.onunhandledrejection = (e) => warning(e.reason);
