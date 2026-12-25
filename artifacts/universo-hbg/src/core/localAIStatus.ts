export type LocalWebLLMRuntimeState = "idle" | "loading" | "ready" | "error";

export interface LocalWebLLMRuntimeStatus {
  state: LocalWebLLMRuntimeState;
  busy: boolean;
}

let state: LocalWebLLMRuntimeState = "idle";
let inferenceCount = 0;

/** Lightweight runtime signal; importing it never loads either local AI engine. */
export function publishLocalWebLLMState(next: LocalWebLLMRuntimeState): void {
  state = next;
}

export function beginLocalWebLLMInference(): void {
  inferenceCount += 1;
}

export function endLocalWebLLMInference(): void {
  inferenceCount = Math.max(0, inferenceCount - 1);
}

export function getLocalWebLLMRuntimeStatus(): LocalWebLLMRuntimeStatus {
  return { state, busy: inferenceCount > 0 };
}
