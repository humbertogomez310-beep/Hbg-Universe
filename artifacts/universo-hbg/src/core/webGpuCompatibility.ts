export const LLAMA_MIN_WORKGROUP_STORAGE_BYTES = 32_768;
export const SMOLLM2_MIN_WORKGROUP_STORAGE_BYTES = 16_384;

export type WebGpuGateResult =
  | { supported: true; maxComputeWorkgroupStorageSize: number; experimentalSmolLM2Eligible: false; message: string }
  | { supported: false; code: "webgpu-unavailable" | "gpu-incompatible" | "limit-unavailable" | "workgroup-limit-too-low"; maxComputeWorkgroupStorageSize?: number; experimentalSmolLM2Eligible: boolean; message: string };

export interface WebGpuAdapterLike {
  limits?: { maxComputeWorkgroupStorageSize?: number };
}

export interface WebGpuNavigatorLike {
  requestAdapter: () => Promise<WebGpuAdapterLike | null>;
}

/** Purely evaluates an adapter's advertised workgroup storage limit. */
export function evaluateWebGpuAdapter(adapter: WebGpuAdapterLike | null): WebGpuGateResult {
  if (!adapter) {
    return {
      supported: false,
      code: "gpu-incompatible",
      experimentalSmolLM2Eligible: false,
      message: "GPU no compatible. No se puede inicializar IA local en este dispositivo.",
    };
  }
  const limit = adapter.limits?.maxComputeWorkgroupStorageSize;
  if (typeof limit !== "number" || !Number.isFinite(limit) || limit < 0) {
    return {
      supported: false,
      code: "limit-unavailable",
      experimentalSmolLM2Eligible: false,
      message: "No se pudo verificar el límite de memoria de trabajo de la GPU. IA local no disponible.",
    };
  }
  if (limit >= LLAMA_MIN_WORKGROUP_STORAGE_BYTES) {
    return {
      supported: true,
      maxComputeWorkgroupStorageSize: limit,
      experimentalSmolLM2Eligible: false,
      message: "GPU compatible con Llama 3.2 1B.",
    };
  }
  const experimentalEligible = limit >= SMOLLM2_MIN_WORKGROUP_STORAGE_BYTES;
  return {
    supported: false,
    code: "workgroup-limit-too-low",
    maxComputeWorkgroupStorageSize: limit,
    experimentalSmolLM2Eligible: experimentalEligible,
    message: experimentalEligible
      ? "Tu GPU no alcanza el requisito de 32 KB para Llama 3.2 1B. SmolLM2 solo puede probarse en modo experimental."
      : "Tu GPU dispone de menos de 16 KB de memoria de trabajo. IA local no disponible en este dispositivo.",
  };
}

/** Checks WebGPU availability without prompting for microphone/device permissions. */
export async function checkWebGpuCompatibility(
  gpu: WebGpuNavigatorLike | null | undefined,
): Promise<WebGpuGateResult> {
  if (!gpu || typeof gpu.requestAdapter !== "function") {
    return {
      supported: false,
      code: "webgpu-unavailable",
      experimentalSmolLM2Eligible: false,
      message: "WebGPU no disponible. Este navegador o dispositivo no permite IA local.",
    };
  }
  try {
    return evaluateWebGpuAdapter(await gpu.requestAdapter());
  } catch {
    return {
      supported: false,
      code: "gpu-incompatible",
      experimentalSmolLM2Eligible: false,
      message: "GPU no compatible. No se pudo obtener un adaptador WebGPU.",
    };
  }
}

/** Experimental flag accepts VITE_ENABLE_SMOLLM2_EXPERIMENTAL=1 or ?testSmolLM2=1. */
export function isSmolLM2ExperimentalEnabled(
  envFlag: unknown,
  queryString: string,
): boolean {
  const envEnabled = envFlag === true || envFlag === "1";
  const queryEnabled = /(?:^|[?&])testSmolLM2=1(?:&|$)/.test(queryString);
  return envEnabled || queryEnabled;
}
