import {
  askLocal as askWebLLM,
  askLocalStream as askWebLLMStream,
  disposeLocalAI as disposeWebLLM,
  getAIStatus as getWebLLMStatus,
  initLocalAI as initWebLLM,
  LOCAL_AI_MODEL_ID,
  EXPERIMENTAL_SMOLLM2_MODEL_ID,
  buildContextBlock,
  type LocalAIRequestOptions,
  type LocalAIProgressListener,
} from "./aiLocalEngine.ts";
import { checkWebGpuCompatibility } from "./webGpuCompatibility.ts";
import {
  askWllamaLocal,
  askWllamaLocalStream,
  disposeWllama,
  getWllamaStatus,
  initWllama,
  WLLAMA_MODEL_ID,
} from "./aiLocalEngineWllama.ts";

export { buildContextBlock };
export const CPU_LOCAL_AI_MODEL_ID = WLLAMA_MODEL_ID;
export type LocalAIEngine = "webllm" | "wllama";
export interface LocalAISelectorStatus {
  state: "idle" | "loading" | "ready" | "error";
  modelId: string;
  progress: number;
  progressText: string;
  error?: string;
  engine?: LocalAIEngine;
  model?: string;
}

export const LOCAL_AI_INSTALL_RECORD_KEY = "hbg.local-ai.install.v1";
export type LocalAIInstallMode = "light" | "complete" | "auto";
export interface LocalAIInstallRecord {
  version: 1;
  mode: LocalAIInstallMode;
  modelId: string;
  engine: LocalAIEngine;
  installedAt: number;
}
interface LocalAIInstallStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}
function getLocalAIInstallStorage(): LocalAIInstallStorage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}
export function readLocalAIInstallRecord(storage = getLocalAIInstallStorage()): LocalAIInstallRecord | null {
  if (!storage) return null;
  try {
    const value: unknown = JSON.parse(storage.getItem(LOCAL_AI_INSTALL_RECORD_KEY) ?? "null");
    if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
    const record = value as Record<string, unknown>;
    if (
      record.version !== 1 ||
      !["light", "complete", "auto"].includes(String(record.mode)) ||
      typeof record.modelId !== "string" ||
      !["webllm", "wllama"].includes(String(record.engine)) ||
      typeof record.installedAt !== "number" ||
      !Number.isFinite(record.installedAt)
    ) return null;
    return record as unknown as LocalAIInstallRecord;
  } catch {
    return null;
  }
}
export function saveLocalAIInstallRecord(status: LocalAISelectorStatus, storage = getLocalAIInstallStorage()): boolean {
  if (!storage || status.state !== "ready" || !status.engine) return false;
  const mode: LocalAIInstallMode = status.engine === "wllama"
    ? "light"
    : status.modelId === EXPERIMENTAL_SMOLLM2_MODEL_ID
      ? "complete"
      : "auto";
  const record: LocalAIInstallRecord = {
    version: 1,
    mode,
    modelId: status.modelId,
    engine: status.engine,
    installedAt: Date.now(),
  };
  try {
    storage.setItem(LOCAL_AI_INSTALL_RECORD_KEY, JSON.stringify(record));
    return true;
  } catch {
    return false;
  }
}
export function clearLocalAIInstallRecord(storage = getLocalAIInstallStorage()): void {
  try { storage?.removeItem(LOCAL_AI_INSTALL_RECORD_KEY); } catch { /* Storage may be unavailable. */ }
}
interface EnginePort {
  init(progress?: LocalAIProgressListener, signal?: AbortSignal, modelId?: string): Promise<unknown>;
  ask(prompt: string, options?: LocalAIRequestOptions): Promise<string>;
  stream(prompt: string, onToken: (token: string) => void, options?: LocalAIRequestOptions): Promise<string>;
  dispose(): Promise<void>;
  status(): { state: "idle" | "loading" | "ready" | "error"; modelId: string; progress: number; progressText: string; error?: string };
}
interface SelectorDependencies {
  checkWebGpu: () => Promise<{ supported: boolean; message?: string }>;
  wasmSimdAvailable: () => boolean;
  memoryAvailable: () => boolean;
  webllm: EnginePort;
  wllama: EnginePort;
}

const WASM_SIMD_PROBE = new Uint8Array([
  0, 97, 115, 109, 1, 0, 0, 0,
  1, 4, 1, 96, 0, 0,
  3, 2, 1, 0,
  10, 9, 1, 7, 0, 65, 0, 253, 15, 26, 11,
]);

export function isWasmSimdAvailable(): boolean {
  try {
    return typeof WebAssembly !== "undefined" && WebAssembly.validate(WASM_SIMD_PROBE);
  } catch {
    return false;
  }
}

const CPU_UNAVAILABLE =
  "Este dispositivo no ofrece WebAssembly SIMD o memoria suficiente para ejecutar la IA local CPU. Puedes usar OpenAI si está configurado.";
const CPU_INIT_FAILED =
  "No se pudo iniciar el motor IA local CPU en este dispositivo. Libera memoria y vuelve a intentarlo.";
const STREAM_FAILURE_AFTER_TOKEN =
  "La generación IA local WebGPU se interrumpió durante el streaming. Intenta de nuevo o usa OpenAI si está configurado.";

export function hasSufficientCpuMemory(deviceMemory?: number): boolean {
  // deviceMemory is optional and rounded by browsers; unknown is not treated as a failure.
  return typeof deviceMemory !== "number" || !Number.isFinite(deviceMemory) || deviceMemory >= 2;
}
const BOTH_ENGINES_FAILED =
  "No se pudo iniciar la IA local en este dispositivo. Prueba de nuevo o usa OpenAI si está configurado.";
const CPU_DOWNLOAD_FAILED =
  "No se pudo descargar el modelo. Si estás en red corporativa puede haber restricciones CORS. Prueba otra red o usa OpenAI si está configurado.";

export function createLocalAIEngineSelector(deps: SelectorDependencies) {
  let active: LocalAIEngine | null = null;
  let lastError: string | undefined;

  function getAIStatus(): LocalAISelectorStatus {
    if (active === "webllm") {
      const current = deps.webllm.status();
      return { ...current, engine: "webllm", model: current.modelId };
    }
    if (active === "wllama") {
      const current = deps.wllama.status();
      return { ...current, engine: "wllama", model: WLLAMA_MODEL_ID };
    }
    return {
      state: lastError ? "error" : "idle",
      modelId: active === "wllama" ? WLLAMA_MODEL_ID : LOCAL_AI_MODEL_ID,
      progress: 0,
      progressText: lastError ? "Error al iniciar IA local" : "IA local sin inicializar",
      ...(lastError ? { error: lastError } : {}),
    };
  }

  async function startCpu(progress?: LocalAIProgressListener, signal?: AbortSignal): Promise<LocalAISelectorStatus> {
    await deps.webllm.dispose().catch(() => undefined);
    if (!deps.wasmSimdAvailable() || !deps.memoryAvailable()) {
      lastError = CPU_UNAVAILABLE;
      throw new Error(CPU_UNAVAILABLE);
    }
    try {
      await deps.wllama.init(progress, signal);
    } catch (error) {
      const message = error instanceof Error ? error.message : "";
      lastError = message === CPU_DOWNLOAD_FAILED
        ? CPU_DOWNLOAD_FAILED
        : /descarga cancelada/i.test(message)
          ? message
          : CPU_INIT_FAILED;
      throw new Error(lastError);
    }
    active = "wllama";
    lastError = undefined;
    return getAIStatus();
  }

  async function initLocalAI(
    progress?: LocalAIProgressListener,
    signal?: AbortSignal,
    installModel?: "light" | "complete",
  ): Promise<LocalAISelectorStatus> {
    if (active) {
      const current = getAIStatus();
      if (installModel === "light" && active !== "wllama") throw new Error("Hay otro motor IA local activo.");
      if (installModel === "complete" && (active !== "webllm" || current.modelId !== EXPERIMENTAL_SMOLLM2_MODEL_ID)) {
        throw new Error("Hay otro modelo IA local activo.");
      }
      return current;
    }
    if (installModel === "light") return startCpu(progress, signal);
    if (installModel === "complete") {
      await deps.wllama.dispose().catch(() => undefined);
      const gate = await deps.checkWebGpu();
      if (!gate.supported) {
        lastError = gate.message || "IA completa requiere un dispositivo compatible con WebGPU.";
        throw new Error(lastError);
      }
      try {
        await deps.webllm.init(progress, undefined, EXPERIMENTAL_SMOLLM2_MODEL_ID);
      } catch (error) {
        lastError = error instanceof Error ? error.message : BOTH_ENGINES_FAILED;
        throw new Error(lastError);
      }
      active = "webllm";
      lastError = undefined;
      return getAIStatus();
    }
    const gate = await deps.checkWebGpu();
    if (gate.supported) {
      try {
        await deps.webllm.init(progress);
        active = "webllm";
        lastError = undefined;
        return getAIStatus();
      } catch {
        try {
          return await startCpu(progress, signal);
        } catch (error) {
          lastError = error instanceof Error && error.message === CPU_DOWNLOAD_FAILED
            ? `${BOTH_ENGINES_FAILED} ${CPU_DOWNLOAD_FAILED}`
            : error instanceof Error && /descarga cancelada/i.test(error.message)
              ? error.message
              : BOTH_ENGINES_FAILED;
          throw new Error(lastError);
        }
      }
    }
    try {
      return await startCpu(progress, signal);
    } catch (error) {
      lastError = error instanceof Error ? error.message : CPU_UNAVAILABLE;
      throw new Error(lastError);
    }
  }

  async function ensureReady(progress?: LocalAIProgressListener) {
    if (!active) await initLocalAI(progress);
  }

  async function fallbackToCpu(progress?: LocalAIProgressListener) {
    try {
      await startCpu(progress);
      return true;
    } catch (error) {
      active = null;
      lastError = error instanceof Error && error.message === CPU_DOWNLOAD_FAILED
        ? `${BOTH_ENGINES_FAILED} ${CPU_DOWNLOAD_FAILED}`
        : BOTH_ENGINES_FAILED;
      return false;
    }
  }

  async function askLocal(prompt: string, options: LocalAIRequestOptions = {}): Promise<string> {
    await ensureReady();
    if (active === "webllm") {
      try {
        return await deps.webllm.ask(prompt, options);
      } catch {
        if (await fallbackToCpu()) {
          try { return await deps.wllama.ask(prompt, options); } catch { /* Generic error below. */ }
        }
        throw new Error(lastError ?? BOTH_ENGINES_FAILED);
      }
    }
    if (active === "wllama") {
      try { return await deps.wllama.ask(prompt, options); } catch { throw new Error(BOTH_ENGINES_FAILED); }
    }
    throw new Error(BOTH_ENGINES_FAILED);
  }

  async function askLocalStream(
    prompt: string,
    onToken: (token: string) => void,
    options: LocalAIRequestOptions = {},
  ): Promise<string> {
    await ensureReady();
    if (active === "webllm") {
      let emitted = false;
      try {
        return await deps.webllm.stream(prompt, (token) => {
          emitted = true;
          onToken(token);
        }, options);
      } catch {
        if (emitted) {
          await deps.webllm.dispose().catch(() => undefined);
          active = null;
          lastError = STREAM_FAILURE_AFTER_TOKEN;
          throw new Error(STREAM_FAILURE_AFTER_TOKEN);
        }
        if (await fallbackToCpu()) {
          try { return await deps.wllama.stream(prompt, onToken, options); } catch { /* Generic error below. */ }
        }
        throw new Error(lastError ?? BOTH_ENGINES_FAILED);
      }
    }
    if (active === "wllama") {
      try { return await deps.wllama.stream(prompt, onToken, options); } catch { throw new Error(BOTH_ENGINES_FAILED); }
    }
    throw new Error(BOTH_ENGINES_FAILED);
  }

  async function disposeLocalAI(): Promise<void> {
    await Promise.allSettled([deps.webllm.dispose(), deps.wllama.dispose()]);
    active = null;
    lastError = undefined;
  }

  return { initLocalAI, askLocal, askLocalStream, disposeLocalAI, getAIStatus };
}

const selector = createLocalAIEngineSelector({
  checkWebGpu: async () => {
    const gpu = typeof navigator !== "undefined"
      ? (navigator as Navigator & { gpu?: { requestAdapter: () => Promise<{ limits?: { maxComputeWorkgroupStorageSize?: number } } | null> } }).gpu
      : undefined;
    const result = await checkWebGpuCompatibility(gpu);
    return { supported: result.supported, message: result.message };
  },
  wasmSimdAvailable: isWasmSimdAvailable,
  memoryAvailable: () => {
    const deviceMemory = typeof navigator !== "undefined"
      ? (navigator as Navigator & { deviceMemory?: number }).deviceMemory
      : undefined;
    return hasSufficientCpuMemory(deviceMemory);
  },
  webllm: {
    init: (progress, _signal, modelId) => initWebLLM(progress, modelId),
    ask: askWebLLM,
    stream: askWebLLMStream,
    dispose: disposeWebLLM,
    status: getWebLLMStatus,
  },
  wllama: {
    init: initWllama,
    ask: askWllamaLocal,
    stream: askWllamaLocalStream,
    dispose: disposeWllama,
    status: getWllamaStatus,
  },
});

export const initLocalAI = selector.initLocalAI;
export const askLocal = selector.askLocal;
export const askLocalStream = selector.askLocalStream;
export const disposeLocalAI = selector.disposeLocalAI;
export const getAIStatus = selector.getAIStatus;
