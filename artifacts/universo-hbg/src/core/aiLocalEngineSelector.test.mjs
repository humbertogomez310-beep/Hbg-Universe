import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { createLocalAIEngineSelector, hasSufficientCpuMemory, readLocalAIInstallRecord, saveLocalAIInstallRecord, clearLocalAIInstallRecord, LOCAL_AI_INSTALL_RECORD_KEY } from "./aiLocalEngineSelector.ts";

function setup({ gpuLimit = null, simd = true, memory = true, webFail = false, webAskFail = false, cpuFail = false, cpuDownloadFail = false } = {}) {
  const calls = { webInit: 0, webAsk: 0, webStream: 0, cpuInit: 0, cpuAsk: 0, cpuStream: 0, cpuSignal: null };
  const port = (kind) => ({
    init: async (_progress, signal) => { calls[kind + "Init"]++; if (kind === "cpu") calls.cpuSignal = signal ?? null; if (signal?.aborted) throw new Error("Descarga cancelada. Puedes volver a intentarlo."); if (kind === "web" && webFail) throw new Error("web fail"); if (kind === "cpu" && cpuFail) throw new Error(cpuDownloadFail ? "No se pudo descargar el modelo. Si estás en red corporativa puede haber restricciones CORS. Prueba otra red o usa OpenAI si está configurado." : "cpu fail"); return {}; },
    ask: async () => { calls[kind + "Ask"]++; if (kind === "web" && (webFail || webAskFail)) throw new Error("web fail"); if (kind === "cpu" && cpuFail) throw new Error("cpu fail"); return "respuesta"; },
    stream: async (_prompt, onToken) => { calls[kind + "Stream"]++; if (kind === "web" && (webFail || webAskFail)) throw new Error("web fail"); if (kind === "cpu" && cpuFail) throw new Error("cpu fail"); onToken("token"); return "token"; },
    dispose: async () => {},
    status: () => ({ state: "ready", modelId: kind === "web" ? "llama-webgpu" : "smollm-cpu", progress: 1, progressText: "ready" }),
  });
  const selector = createLocalAIEngineSelector({
    checkWebGpu: async () => ({ supported: typeof gpuLimit === "number" && gpuLimit >= 32768 }),
    wasmSimdAvailable: () => simd,
    memoryAvailable: () => memory,
    webllm: port("web"),
    wllama: port("cpu"),
  });
  return { selector, calls };
}

test("32 KB WebGPU gate routes to WebLLM", async () => {
  const { selector, calls } = setup({ gpuLimit: 32768 });
  const status = await selector.initLocalAI();
  assert.equal(status.engine, "webllm");
  assert.equal(calls.webInit, 1);
  assert.equal(calls.cpuInit, 0);
});
test("16 KB WebGPU gate routes to wllama CPU", async () => {
  const { selector, calls } = setup({ gpuLimit: 16384 });
  const status = await selector.initLocalAI();
  assert.equal(status.engine, "wllama");
  assert.equal(calls.cpuInit, 1);
  assert.equal(calls.webInit, 0);
});
test("missing WebGPU routes to wllama CPU", async () => {
  const { selector } = setup({ gpuLimit: null });
  assert.equal((await selector.initLocalAI()).engine, "wllama");
});
test("missing WASM SIMD fails honestly without initializing either engine", async () => {
  const { selector, calls } = setup({ gpu: false, simd: false });
  await assert.rejects(selector.initLocalAI(), /WebAssembly SIMD/);
  assert.equal(calls.cpuInit, 0);
  assert.equal(calls.webInit, 0);
});
test("same askLocal string contract is returned for WebLLM and wllama", async () => {
  for (const gpuLimit of [32768, 16384]) {
    const { selector } = setup({ gpuLimit });
    assert.equal(await selector.askLocal("hola"), "respuesta");
  }
});
test("streaming contract works on WebLLM and wllama", async () => {
  for (const gpuLimit of [32768, 16384]) {
    const { selector } = setup({ gpuLimit });
    const tokens = [];
    assert.equal(await selector.askLocalStream("hola", (token) => tokens.push(token)), "token");
    assert.deepEqual(tokens, ["token"]);
  }
});
test("WebLLM initialization failure falls back to wllama", async () => {
  const { selector, calls } = setup({ gpuLimit: 32768, webFail: true });
  const status = await selector.initLocalAI();
  assert.equal(status.engine, "wllama");
  assert.equal(calls.cpuInit, 1);
});
test("WebLLM generation failure falls back to wllama", async () => {
  const { selector, calls } = setup({ gpuLimit: 32768, webAskFail: true });
  assert.equal(await selector.askLocal("hola"), "respuesta");
  assert.equal(calls.cpuInit, 1);
  assert.equal(calls.cpuAsk, 1);
});
test("both engines failing returns a safe Spanish error", async () => {
  const { selector } = setup({ gpuLimit: 32768, webFail: true, cpuFail: true });
  await assert.rejects(selector.askLocal("hola"), /No se pudo iniciar la IA local/);
});
test("selector exposes engine and model metadata without changing the response type", async () => {
  const { selector } = setup({ gpu: false });
  const status = await selector.initLocalAI();
  assert.deepEqual([status.engine, status.model], ["wllama", "SmolLM2-135M-Instruct-Q4_K_M.gguf"]);
  assert.equal(typeof await selector.askLocal("hola"), "string");
});
test("selector does not expose capability registration or permission grants", () => {
  const { selector } = setup();
  assert.equal("registerCapability" in selector, false);
  assert.equal("grantPermission" in selector, false);
  assert.equal("dispatchAction" in selector, false);
  const source = readFileSync(new URL("./aiLocalEngineSelector.ts", import.meta.url), "utf8");
  assert.doesNotMatch(source, /HBGCapabilityRegistry|permissionGrants|hbgAuth|dispatchAction/);
});
test("streaming WebLLM failure switches to CPU without leaking partial tokens", async () => {
  const { selector } = setup({ gpuLimit: 32768, webAskFail: true });
  const tokens = [];
  assert.equal(await selector.askLocalStream("hola", (token) => tokens.push(token)), "token");
  assert.deepEqual(tokens, ["token"]);
});

test("WebLLM stream failure after emitting a token does not mix engines", async () => {
  const calls = { cpuInit: 0, cpuStream: 0 };
  const { selector } = setup({ gpuLimit: 32768 });
  const tokens = [];
  const webPort = {
    init: async () => {},
    ask: async () => "ok",
    stream: async (_prompt, onToken) => { onToken("partial"); throw new Error("stream interrupted"); },
    dispose: async () => {},
    status: () => ({ state: "ready", modelId: "llama-webgpu", progress: 1, progressText: "ready" }),
  };
  const cpuPort = {
    init: async () => { calls.cpuInit++; },
    ask: async () => "cpu",
    stream: async (_prompt, onToken) => { calls.cpuStream++; onToken("cpu"); return "cpu"; },
    dispose: async () => {},
    status: () => ({ state: "ready", modelId: "smollm-cpu", progress: 1, progressText: "ready" }),
  };
  const isolated = createLocalAIEngineSelector({
    checkWebGpu: async () => ({ supported: true }),
    wasmSimdAvailable: () => true,
    memoryAvailable: () => true,
    webllm: webPort,
    wllama: cpuPort,
  });
  await isolated.initLocalAI();
  await assert.rejects(isolated.askLocalStream("hola", (token) => tokens.push(token)), /generación IA local WebGPU se interrumpió durante el streaming/);
  assert.deepEqual(tokens, ["partial"]);
  assert.equal(calls.cpuInit, 0);
  assert.equal(calls.cpuStream, 0);
});


test("CPU runtime initialization errors are not mislabeled as CORS failures", async () => {
  const { selector } = setup({ gpuLimit: null, cpuFail: true });
  await assert.rejects(selector.initLocalAI(), /No se pudo iniciar el motor IA local CPU/);
  assert.doesNotMatch(selector.getAIStatus().error, /CORS|restricciones/);
});

test("dispose clears the selected engine", async () => {
  const { selector } = setup({ gpu: false });
  await selector.initLocalAI();
  await selector.disposeLocalAI();
  assert.equal(selector.getAIStatus().state, "idle");
});


test("local AI installation record survives app reload and validates its exact mode/model", () => {
  const values = new Map();
  const storage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: (key) => values.delete(key),
  };
  const status = {
    state: "ready",
    modelId: "SmolLM2-135M-Instruct-Q4_K_M.gguf",
    progress: 1,
    progressText: "ready",
    engine: "wllama",
    model: "SmolLM2-135M-Instruct-Q4_K_M.gguf",
  };
  assert.equal(saveLocalAIInstallRecord(status, storage), true);
  const restored = readLocalAIInstallRecord(storage);
  assert.equal(restored.mode, "light");
  assert.equal(restored.engine, "wllama");
  assert.equal(restored.modelId, status.modelId);
  assert.equal(typeof restored.installedAt, "number");
  clearLocalAIInstallRecord(storage);
  assert.equal(readLocalAIInstallRecord(storage), null);
  assert.equal(values.has(LOCAL_AI_INSTALL_RECORD_KEY), false);
});
test("local AI install record rejects corrupt or unsupported metadata", () => {
  const storage = { getItem: () => JSON.stringify({ version: 1, mode: "admin", modelId: "x", engine: "wllama", installedAt: 1 }), setItem: () => {}, removeItem: () => {} };
  assert.equal(readLocalAIInstallRecord(storage), null);
});

test("reported device memory below 2 GB is rejected; unknown memory remains testable", () => {
  assert.equal(hasSufficientCpuMemory(1), false);
  assert.equal(hasSufficientCpuMemory(2), true);
  assert.equal(hasSufficientCpuMemory(undefined), true);
});
test("insufficient reported memory blocks CPU initialization", async () => {
  const { selector, calls } = setup({ gpuLimit: null, memory: false });
  await assert.rejects(selector.initLocalAI(), /memoria suficiente/);
  assert.equal(calls.cpuInit, 0);
});
test("voice action pipeline remains outside the model selector", () => {
  const moduleSource = readFileSync(new URL("../modules/universo.tsx", import.meta.url), "utf8");
  const actionSource = readFileSync(new URL("../voice/actionExecutor.ts", import.meta.url), "utf8");
  assert.match(moduleSource, /executeVoiceAction/);
  assert.match(moduleSource, /resolveChatResponse/);
  assert.match(actionSource, /hbgCore[.]dispatchAction/);
  const coreSource = readFileSync(new URL("./hbgCore.ts", import.meta.url), "utf8");
  assert.match(coreSource, /this[.]requestProcessor[.]dispatchAction/);
});

test("CPU model download failure exposes only the safe CORS guidance", async () => {
  const { selector } = setup({ gpuLimit: null, cpuFail: true, cpuDownloadFail: true });
  await assert.rejects(selector.initLocalAI(), /No se pudo descargar el modelo.*restricciones CORS.*Prueba otra red o usa OpenAI/);
});

test("GGUF download requires the user-facing install handler", () => {
  const uiSource = readFileSync(new URL("../modules/universo.tsx", import.meta.url), "utf8");
  assert.match(uiSource, /onClick={handleInstallLocalAI}/);
  assert.equal((uiSource.match(/initLocalAI\(/g) ?? []).length, 2, "boot recovery plus explicit install handler");
  assert.match(uiSource, /initLocalAI\(onProgress, undefined, requestedMode\)/);
});


test("selector entrega el callback de progreso a wllama.init", async () => {
  let receivedCallback = false;
  const idlePort = {
    init: async () => {},
    ask: async () => "respuesta",
    stream: async () => "respuesta",
    dispose: async () => {},
    status: () => ({ state: "ready", modelId: "model", progress: 1, progressText: "ready" }),
  };
  const cpuPort = {
    ...idlePort,
    init: async (onProgress) => { receivedCallback = typeof onProgress === "function"; },
  };
  const selector = createLocalAIEngineSelector({
    checkWebGpu: async () => ({ supported: false }),
    wasmSimdAvailable: () => true,
    memoryAvailable: () => true,
    webllm: idlePort,
    wllama: cpuPort,
  });
  await selector.initLocalAI(() => {});
  assert.equal(receivedCallback, true);
});

test("selector propaga sin alteraciones los progresos 0.25, 0.50 y 0.90", async () => {
  const received = [];
  const idlePort = {
    init: async () => {},
    ask: async () => "respuesta",
    stream: async () => "respuesta",
    dispose: async () => {},
    status: () => ({ state: "ready", modelId: "model", progress: 1, progressText: "ready" }),
  };
  const cpuPort = {
    ...idlePort,
    init: async (onProgress) => {
      for (const progress of [0.25, 0.50, 0.90]) onProgress?.(progress, `progreso ${progress}`);
    },
  };
  const selector = createLocalAIEngineSelector({
    checkWebGpu: async () => ({ supported: false }),
    wasmSimdAvailable: () => true,
    memoryAvailable: () => true,
    webllm: idlePort,
    wllama: cpuPort,
  });
  await selector.initLocalAI((progress, progressText) => received.push([progress, progressText]));
  assert.deepEqual(received, [[0.25, "progreso 0.25"], [0.50, "progreso 0.5"], [0.90, "progreso 0.9"]]);
});

test("el handler publica loading antes de iniciar la promesa de instalación", () => {
  const source = readFileSync(new URL("../modules/universo.tsx", import.meta.url), "utf8");
  const start = source.indexOf("  const handleInstallLocalAI = () => {");
  const end = source.indexOf("\n  };", start);
  assert.notEqual(start, -1);
  assert.notEqual(end, -1);
  const handler = source.slice(start, end);
  const loading = handler.indexOf('state: "loading"');
  const init = handler.indexOf("initLocalAI(onProgress, controller.signal)");
  assert.notEqual(loading, -1);
  assert.notEqual(init, -1);
  assert.ok(loading < init, "loading debe establecerse antes de llamar initLocalAI");
  assert.match(handler, /progress: 0/);
  assert.match(handler, /modelId: getAIStatus\(\)\.modelId/);
});

test("el callback de UI conserva loading con progreso incompleto y ready al completar SmolLM2", () => {
  const source = readFileSync(new URL("../modules/universo.tsx", import.meta.url), "utf8");
  assert.match(source, /setLocalAIStatus\(prev => \(\{\s*\.\.\.prev,\s*state: progress >= 1 && \/SmolLM2 CPU listo\/i\.test\(progressText\) \? "ready" : "loading",\s*progress,\s*progressText,/);
  assert.doesNotMatch(source, /setLocalAIStatus\(\{ \.\.\.getAIStatus\(\), progress, progressText \}\)/);
});

test("el selector conserva el error concreto de descarga para la UI", async () => {
  const { selector } = setup({ gpuLimit: null, cpuFail: true, cpuDownloadFail: true });
  await assert.rejects(selector.initLocalAI(), /No se pudo descargar el modelo/);
  assert.match(selector.getAIStatus().error, /No se pudo descargar el modelo/);
});

test("el catch de instalación publica state error y prioriza el error real", () => {
  const source = readFileSync(new URL("../modules/universo.tsx", import.meta.url), "utf8");
  assert.match(source, /const message = cause instanceof Error \? cause\.message : status\.error \|\| "No se pudo preparar la IA local\.";\s*setLocalAIStatus\(\{\s*\.\.\.status,\s*state: "error",/);
  assert.match(source, /onClick=\{handleInstallLocalAI\}>Reintentar/);
});

test("el banner de instalación permanece oculto durante loading", async () => {
  const { shouldShowInstallBanner } = await import("../modules/universoAI.ts");
  assert.equal(shouldShowInstallBanner("loading", undefined), false);
  assert.equal(shouldShowInstallBanner("idle", undefined), true);
});


test("selector forwards AbortSignal to the WLLAMA CPU download", async () => {
  const { selector, calls } = setup({ gpuLimit: 16384 });
  const controller = new AbortController();
  await selector.initLocalAI(() => {}, controller.signal);
  assert.equal(calls.cpuSignal, controller.signal);
});

test("selector keeps a user cancellation as an explicit error", async () => {
  const { selector } = setup({ gpuLimit: null });
  await assert.rejects(selector.initLocalAI(() => {}, AbortSignal.abort()), /Descarga cancelada/);
});
