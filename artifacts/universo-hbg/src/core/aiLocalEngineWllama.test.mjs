import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import {
  createWllamaAdapter,
  WLLAMA_MODEL_ID,
  WLLAMA_MODEL_REPO,
  WLLAMA_MODEL_SIZE_BYTES,
} from "./aiLocalEngineWllama.ts";

function mockModule({ loadError = null } = {}) {
  const calls = { constructor: null, load: null, completion: null, exit: 0 };
  class MockWllama {
    constructor(paths, options) { calls.constructor = { paths, options }; }
    async loadModelFromHF(model, params) {
      calls.load = { model, params };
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
test("CPU execution forcibly sets n_gpu_layers to zero", async () => {
  const mock = mockModule();
  const adapter = createWllamaAdapter(loader(mock.module));
  await adapter.initWllama();
  assert.equal(mock.calls.load.params.n_gpu_layers, 0);
  assert.equal(mock.calls.load.params.n_threads, 1);
});
test("loadModelFromHF uses the selected public SmolLM2 GGUF", async () => {
  const mock = mockModule();
  const adapter = createWllamaAdapter(loader(mock.module));
  await adapter.initWllama();
  assert.deepEqual(mock.calls.load.model, { repo: WLLAMA_MODEL_REPO, file: WLLAMA_MODEL_ID });
});
test("progressCallback maps loaded/total and reports downloaded MB plus speed", async () => {
  const mock = mockModule();
  const adapter = createWllamaAdapter(loader(mock.module));
  const progress = [];
  await adapter.initWllama((value, label) => progress.push([value, label]));
  assert.ok(progress.some(([value]) => value === 0.5));
  assert.match(progress.find(([value]) => value === 0.5)[1], /100\.0\/200\.0 MB/);
  assert.match(progress.find(([value]) => value === 0.5)[1], /MB\/s/);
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
  const adapter = createWllamaAdapter(loader(mock.module));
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
  assert.equal((uiSource.match(/initLocalAI\(/g) ?? []).length, 1);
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
  assert.equal(mock.calls.load.params.signal, controller.signal);
});
