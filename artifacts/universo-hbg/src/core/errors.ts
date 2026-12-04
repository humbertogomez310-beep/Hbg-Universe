export type HBGErrorCode =
  | "INVALID_MODULE"
  | "INVALID_TIMEOUT"
  | "ACTION_HANDLER_FAILED"
  | "ACTION_TIMEOUT"
  | "ACTION_CANCELLED"
  | "MEMORY_SERIALIZATION_FAILED"
  | "MEMORY_LIMIT_EXCEEDED"
  | "PENDING_QUEUE_FULL"
  | "INVALID_CAPABILITY"
  | "DUPLICATE_CAPABILITY"
  | "CAPABILITY_NOT_REGISTERED"
  | "CAPABILITY_DISABLED";

export class HBGError extends Error {
  readonly code: HBGErrorCode;

  constructor(code: HBGErrorCode, message: string, options?: { cause?: unknown }) {
    super(message);
    this.name = "HBGError";
    this.code = code;
    if (options && "cause" in options) this.cause = options.cause;
  }
}

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Error desconocido en HBG CORE";
}

export function toActionError(error: unknown, requestId: string) {
  return {
    success: false as const,
    error: errorMessage(error),
    code: "ACTION_HANDLER_FAILED",
    requestId,
  };
}

/** Keep a failing observer from blocking other modules or corrupting shared state. */
export function notifySubscribersSafely<TArgs extends unknown[]>(
  scope: string,
  subscribers: Iterable<(...args: TArgs) => void>,
  ...args: TArgs
): void {
  for (const subscriber of [...subscribers]) {
    try {
      subscriber(...args);
    } catch (error) {
      try {
        const errorName = error instanceof Error ? error.name : "UnknownError";
        console.error("[HBG CORE] " + scope + " subscriber failed (" + errorName + ")");
      } catch {
        // Diagnostics must never break the event pipeline.
      }
    }
  }
}
