import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import {
  createWllamaAdapter,
  WLLAMA_MODEL_ID,
  WLLAMA_MODEL_REPO,
  WLLAMA_MODEL_URL,
  WLLAMA_MODEL_SIZE_BYTES,
} from "./aiLocalEngineWllama.ts";

function mockModule({ loadError = null, cachedModelSize = 0 } = {}) {
  const calls = { constructor: null, load: null, completion: null, exit: 0 };
  class MockWllama {
    constructor(paths, options) {
      calls.constructor = { paths, options };
      this.cacheManager = {
        getNameFromURL: async (url) => url,
        getMetadata: async () => cachedModelSize > 0 ? { originalSize: cachedModelSize } : null,
        open: async () => cachedModelSize > 0 ? { size: cachedModelSize } : null,
      };
    }
    async loadModelFromUrl(url, params) {
      calls.load = { url, params };
      params.progressCallback?.({ loaded: 100 * 1024 * 1024, total: 200 * 1024 * 1024 });
      if (loadError) throw loadError;
    }
    async createChatCompletion(options) {
      calls.completion = options;
      if (options.stream) {
        return (async function* () {
          yield { choices: [{ delta: { content: "Hola" } }] };
          yield { choices: [{ delta: { content: " mundo" } }] };
        })();
      }
      return { choices: [{ message: { content: "respuesta local" } }] };
    }
    async exit() { calls.exit++; }
  }
  return { calls, module: { Wllama: MockWllama } };
}
const loader = (module) => async () => module;

test("CPU selector points to the Apache-2.0 SmolLM2-135M-Instruct Q4_K_M GGUF artifact", () => {
  assert.equal(WLLAMA_MODEL_REPO, "bartowski/SmolLM2-135M-Instruct-GGUF");
  assert.equal(WLLAMA_MODEL_ID, "SmolLM2-135M-Instruct-Q4_K_M.gguf");
  assert.equal(WLLAMA_MODEL_SIZE_BYTES, 105_000_000);
});

test("wllama module is imported dynamically, not statically", () => {
  const source = readFileSync(new URL("./aiLocalEngineWllama.ts", import.meta.url), "utf8");
  assert.match(source, /import\("@wllama\/wllama"\)/);
  assert.doesNotMatch(source, /from ["']@wllama\/wllama["']/);
});
test("cache detection recognizes a complete OPFS model without downloading it", async () => {
  const mock = mockModule({ cachedModelSize: WLLAMA_MODEL_SIZE_BYTES });
  const adapter = createWllamaAdapter(loader(mock.module));
  assert.equal(await adapter.hasCachedModel(), true);
  assert.equal(mock.calls.load, null);
  assert.equal(mock.calls.constructor.options.allowOffline, true);
});
test("cache detection rejects a partial OPFS model", async () => {
  const mock = mockModule({ cachedModelSize: 10_000_000 });
  const adapter = createWllamaAdapter(loader(mock.module));
  assert.equal(await adapter.hasCachedModel(), false);
});
test("CPU execution forcibly sets n_gpu_layers to zero", async () => {
  const mock = mockModule();
  const adapter = createWllamaAdapter(loader(mock.module));
  await adapter.initWllama();
  assert.equal(mock.calls.load.params.n_gpu_layers, 0);
  assert.equal(mock.calls.load.params.n_threads, 1);
});
test("loadModelFromUrl uses the stable Hugging Face URL and OPFS cache path", async () => {
  const mock = mockModule();
  const adapter = createWllamaAdapter(loader(mock.module));
  await adapter.initWllama();
  assert.equal(mock.calls.load.url, WLLAMA_MODEL_URL);
  assert.match(mock.calls.load.url, /\/resolve\/main\/SmolLM2-135M-Instruct-Q4_K_M\.gguf$/);
  assert.equal(mock.calls.constructor.options.allowOffline, true);
});
test("progressCallback maps loaded/total and reports downloaded MB plus speed", async () => {
  const mock = mockModule();
  const adapter = createWllamaAdapter(loader(mock.module));
  const progress = [];
  await adapter.initWllama((value, label) => progress.push([value, label]));
  assert.ok(progress.some(([value]) => value === 0.5));
  assert.match(progress.find(([value]) => value === 0.5)[1], /100\.0 \/ 200\.0 MB/);
  assert.match(progress.find(([value]) => value === 0.5)[1], /MB\/s/);
  assert.match(progress.find(([value]) => value === 0.5)[1], /ETA/);
});
test("askWllamaLocal returns a plain string", async () => {
  const mock = mockModule();
  const adapter = createWllamaAdapter(loader(mock.module));
  assert.equal(await adapter.askWllamaLocal("hola"), "respuesta local");
});
test("streaming consumes AsyncIterable chunks in order", async () => {
  const mock = mockModule();
  const adapter = createWllamaAdapter(loader(mock.module));
  const tokens = [];
  assert.equal(await adapter.askWllamaLocalStream("hola", (token) => tokens.push(token)), "Hola mundo");
  assert.deepEqual(tokens, ["Hola", " mundo"]);
  assert.equal(mock.calls.completion.stream, true);
});
test("dispose calls exit and resets state", async () => {
  const mock = mockModule();
  const adapter = createWllamaAdapter(loader(mock.module));
  await adapter.initWllama();
  await adapter.disposeWllama();
  assert.equal(mock.calls.exit, 1);
  assert.equal(adapter.getWllamaStatus().state, "idle");
});
test("download and CORS failures return the prescribed honest message", async () => {
  const mock = mockModule({ loadError: new Error("Failed to fetch: network/CORS request blocked") });
  const adapter = createWllamaAdapter(loader(mock.module), { retryDelay: async () => undefined });
  await assert.rejects(adapter.initWllama(), /restricciones CORS.*Prueba otra red o usa OpenAI/);
  assert.doesNotMatch(adapter.getWllamaStatus().error, /private network stack detail/);
});
test("errors during generation do not leak internal exception text", async () => {
  const mock = mockModule();
  mock.module.Wllama.prototype.createChatCompletion = async () => { throw new Error("secret worker trace"); };
  const adapter = createWllamaAdapter(loader(mock.module));
  await assert.rejects(adapter.askWllamaLocal("hola"), /No se pudo generar/);
});
test("wllama adapter contains no capability registration or Authority bypass", () => {
  const source = readFileSync(new URL("./aiLocalEngineWllama.ts", import.meta.url), "utf8");
  assert.doesNotMatch(source, /HBGCapabilityRegistry|permissionGrants|hbgAuth|dispatchAction|registerCapability/);
});
test("wllama module exposes no permission or capability API", () => {
  const mock = mockModule();
  const adapter = createWllamaAdapter(loader(mock.module));
  assert.equal("registerCapability" in adapter, false);
  assert.equal("grantPermission" in adapter, false);
});

test("model download is only reachable through the explicit install click", () => {
  const uiSource = readFileSync(new URL("../modules/universo.tsx", import.meta.url), "utf8");
  assert.match(uiSource, /onClick={handleInstallLocalAI}/);
  assert.equal((uiSource.match(/initLocalAI\(/g) ?? []).length, 2, "boot recovery plus explicit install handler");
  assert.match(uiSource, /const handleInstallLocalAI = \(\) =>/);
});

test("insufficient memory is surfaced as an actionable local-model error without leaking internals", async () => {
  const mock = mockModule({ loadError: new Error("WebAssembly memory allocation failed") });
  const adapter = createWllamaAdapter(loader(mock.module));
  await assert.rejects(adapter.initWllama(), /Memoria o espacio insuficiente/);
  assert.doesNotMatch(adapter.getWllamaStatus().error, /CORS|memory allocation/);
});


test("initWllama forwards AbortSignal to the model downloader", async () => {
  const mock = mockModule();
  const adapter = createWllamaAdapter(loader(mock.module));
  const controller = new AbortController();
  await adapter.initWllama(undefined, controller.signal);
  assert.ok(mock.calls.load.params.signal instanceof AbortSignal);
  assert.equal(mock.calls.load.params.signal.aborted, false);
});


import { createDownloadProgressTracker } from "./aiDownloadProgress.ts";
const DOWNLOAD_MB = 1024 * 1024;

test("download tracker calculates MB/s from byte and time deltas", () => {
  const tracker = createDownloadProgressTracker(105 * DOWNLOAD_MB);
  tracker.update(10 * DOWNLOAD_MB, 1_000);
  const result = tracker.update(12 * DOWNLOAD_MB, 3_000);
  assert.equal(result.speedMBps, 1);
  assert.match(result.text, /12\.0 \/ 105\.0 MB · 1\.0 MB\/s/);
});
test("download tracker calculates ETA with rolling speed", () => {
  const tracker = createDownloadProgressTracker(100 * DOWNLOAD_MB);
  tracker.update(10 * DOWNLOAD_MB, 1_000);
  tracker.update(20 * DOWNLOAD_MB, 3_000);
  const result = tracker.update(30 * DOWNLOAD_MB, 5_000);
  assert.equal(result.speedMBps, 5);
  assert.equal(result.etaSeconds, 14);
  assert.match(result.text, /ETA menos de 1 min/);
});
test("download tracker reports a paused connection after ten seconds", () => {
  const tracker = createDownloadProgressTracker(100 * DOWNLOAD_MB);
  tracker.update(10 * DOWNLOAD_MB, 1_000);
  const result = tracker.snapshot(11_001);
  assert.equal(result.paused, true);
  assert.match(result.text, /Conexión pausada\. Reintentando/);
});
test("download tracker formats short and over-one-hour ETAs", () => {
  const short = createDownloadProgressTracker(2 * DOWNLOAD_MB);
  short.update(1 * DOWNLOAD_MB, 1_000);
  assert.match(short.update(1.5 * DOWNLOAD_MB, 2_000).text, /ETA menos de 1 min/);
  const long = createDownloadProgressTracker(10_000 * DOWNLOAD_MB);
  long.update(1 * DOWNLOAD_MB, 1_000);
  assert.match(long.update(2 * DOWNLOAD_MB, 2_000).text, /ETA > 1 hora/);
});
test("download tracker sets ETA to zero when the file is complete", () => {
  const tracker = createDownloadProgressTracker(10 * DOWNLOAD_MB);
  tracker.update(5 * DOWNLOAD_MB, 1_000);
  const result = tracker.update(10 * DOWNLOAD_MB, 2_000);
  assert.equal(result.progress, 1);
  assert.equal(result.etaSeconds, 0);
  assert.match(result.text, /ETA 0$/);
});


test("pause stops the current transfer and resume restarts from zero when byte resume is unsupported", async () => {
  let attempts = 0;
  let notifyStarted;
  const started = new Promise((resolve) => { notifyStarted = resolve; });
  const mock = mockModule();
  mock.module.Wllama.prototype.loadModelFromUrl = async function (_model, params) {
    attempts += 1;
    if (attempts === 1) {
      notifyStarted();
      await new Promise((resolve, reject) => {
        params.signal.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")), { once: true });
      });
    }
    params.progressCallback?.({ loaded: 105_000_000, total: 105_000_000 });
  };
  const adapter = createWllamaAdapter(loader(mock.module), { retryDelay: async () => undefined });
  const initializing = adapter.initWllama();
  await started;
  assert.equal(adapter.pauseWllamaDownload(), true);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(adapter.resumeWllamaDownload(), true);
  assert.equal((await initializing).state, "ready");
  assert.equal(attempts, 2);
});

test("cancel removes the exact GGUF file from OPFS and resets download state", async () => {
  const mock = mockModule();
  let notifyStarted;
  const started = new Promise((resolve) => { notifyStarted = resolve; });
  mock.module.Wllama.prototype.loadModelFromUrl = async function (_model, params) {
    notifyStarted();
    await new Promise((resolve, reject) => {
      params.signal.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")), { once: true });
    });
  };
  const removed = [];
  const files = new Set([WLLAMA_MODEL_ID, "unrelated.bin"]);
  const root = {
    async *entries() {
      for (const name of files) yield [name, { kind: "file" }];
    },
    async getDirectoryHandle() { throw new Error("not a directory"); },
    async removeEntry(name) { removed.push(name); files.delete(name); },
  };
  const previousNavigator = Object.getOwnPropertyDescriptor(globalThis, "navigator");
  Object.defineProperty(globalThis, "navigator", {
    configurable: true,
    value: { storage: { getDirectory: async () => root } },
  });
  try {
    const adapter = createWllamaAdapter(loader(mock.module));
    const initializing = adapter.initWllama().catch(() => undefined);
    await started;
    await adapter.cancelWllamaDownload();
    await initializing;
    assert.deepEqual(removed, [WLLAMA_MODEL_ID]);
    assert.deepEqual([...files], ["unrelated.bin"]);
    assert.equal(adapter.getWllamaStatus().state, "idle");
    assert.equal(adapter.getWllamaStatus().progress, 0);
  } finally {
    if (previousNavigator) Object.defineProperty(globalThis, "navigator", previousNavigator);
    else delete globalThis.navigator;
  }
});

test("network failures use 5s then 15s backoff and become ready on retry two", async () => {
  const delays = [];
  let attempts = 0;
  const mock = mockModule();
  mock.module.Wllama.prototype.loadModelFromUrl = async function (_model, params) {
    attempts += 1;
    if (attempts < 3) throw new Error("network fetch failed");
    params.progressCallback?.({ loaded: 105_000_000, total: 105_000_000 });
  };
  const adapter = createWllamaAdapter(loader(mock.module), {
    retryDelay: async (milliseconds) => { delays.push(milliseconds); },
  });
  assert.equal((await adapter.initWllama()).state, "ready");
  assert.equal(attempts, 3);
  assert.deepEqual(delays, [5_000, 15_000]);
});

test("three automatic retries use 5s, 15s, 60s then surface an honest error", async () => {
  const delays = [];
  let attempts = 0;
  const mock = mockModule();
  mock.module.Wllama.prototype.loadModelFromUrl = async () => {
    attempts += 1;
    throw new Error("network fetch failed");
  };
  const adapter = createWllamaAdapter(loader(mock.module), {
    retryDelay: async (milliseconds) => { delays.push(milliseconds); },
  });
  await assert.rejects(adapter.initWllama(), /restricciones CORS|No se pudo descargar/);
  assert.equal(attempts, 4);
  assert.deepEqual(delays, [5_000, 15_000, 60_000]);
  assert.equal(adapter.getWllamaStatus().state, "error");
});

test("background progress is exposed in the persistent module header when another section is selected", () => {
  const uiSource = readFileSync(new URL("../modules/universo.tsx", import.meta.url), "utf8");
  const header = uiSource.slice(uiSource.indexOf('<div className="mod-header"'), uiSource.indexOf("{/* Sub-nav */}"));
  assert.match(header, /HBG CORE LISTO · IA ligera local activa/);
  assert.match(header, /localAIStatus\.state === "loading"/);
  assert.match(header, /\{Math\.round\(localAIStatus\.progress \* 100\)\}%/);

  assert.match(uiSource, /setView\(n\.id\)/);
});
