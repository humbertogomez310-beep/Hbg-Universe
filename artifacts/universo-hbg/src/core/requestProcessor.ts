import { HBGError, toActionError } from "./errors.ts";
import type {
  HBGActionContext,
  HBGActionHandler,
  HBGActionName,
  HBGActionResult,
  HBGDispatchOptions,
  HBGPendingRequest,
} from "./types";

interface PendingAction extends HBGPendingRequest {
  payload?: Record<string, unknown>;
  options?: HBGDispatchOptions;
  resolve: (result: HBGActionResult) => void;
  timer?: ReturnType<typeof setTimeout>;
  abortListener?: () => void;
}

interface ActiveAction {
  cancel: () => void;
}

const MAX_PENDING_ACTIONS = 64;
const DEFAULT_EXECUTION_TIMEOUT_MS = 30_000;

function requestId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `hbg-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export class HBGRequestProcessor {
  private readonly defaultTimeoutMs: number;

  constructor(defaultTimeoutMs = 15_000) {
    this.defaultTimeoutMs = defaultTimeoutMs;
    if (!Number.isInteger(defaultTimeoutMs) || defaultTimeoutMs < 0) {
      throw new HBGError("INVALID_TIMEOUT", "El tiempo de espera predeterminado no es válido.");
    }
  }

  private readonly handlers = new Map<HBGActionName, HBGActionHandler>();
  private pending: PendingAction[] = [];
  private readonly active = new Map<string, ActiveAction>();
  private readonly actionSubscribers = new Set<(actions: HBGActionName[]) => void>();

  registerAction(name: HBGActionName, handler: HBGActionHandler): () => void {
    const existing = this.handlers.get(name);
    if (existing && existing !== handler) {
      throw new HBGError(
        "ACTION_HANDLER_CONFLICT",
        `La acción "${name}" ya tiene un handler registrado. No se reemplazó.`,
      );
    }
    const changed = existing !== handler;
    this.handlers.set(name, handler);
    if (changed) this.notifyActionSubscribers();
    this.flushPending();
    return () => {
      if (this.handlers.get(name) === handler) {
        this.handlers.delete(name);
        this.notifyActionSubscribers();
      }
    };
  }

  async dispatchAction(
    name: HBGActionName,
    payload?: Record<string, unknown>,
    options?: HBGDispatchOptions,
  ): Promise<HBGActionResult> {
    const id = requestId();
    if (options?.signal?.aborted) {
      return {
        success: false,
        error: "La acción fue cancelada antes de comenzar.",
        code: "ACTION_CANCELLED",
        requestId: id,
      };
    }
    const handler = this.handlers.get(name);
    if (handler) return this.invoke(handler, payload, id, options);

    return new Promise((resolve) => {
      if (this.pending.length >= MAX_PENDING_ACTIONS) {
        resolve({
          success: false,
          error: "La cola de HBG Core está llena. Espera a que terminen algunas acciones.",
          code: "ACTION_QUEUE_FULL",
          requestId: id,
        });
        return;
      }

      const pending: PendingAction = {
        requestId: id,
        name,
        payload,
        options,
        createdAt: Date.now(),
        resolve,
      };
      const timeoutMs = options?.timeoutMs ?? this.defaultTimeoutMs;
      if (timeoutMs > 0) {
        pending.timer = setTimeout(() => {
          this.removePending(id);
          resolve({
            success: false,
            error: `La acción "${name}" agotó el tiempo de espera mientras esperaba que la aplicación estuviera lista.`,
            code: "ACTION_DISCOVERY_TIMEOUT",
            requestId: id,
          });
        }, timeoutMs);
      }
      this.pending.push(pending);
      if (options?.signal) {
        const abortListener = () => {
          if (pending.timer) clearTimeout(pending.timer);
          this.removePending(id);
          resolve({
            success: false,
            error: "La acción fue cancelada mientras esperaba que la aplicación estuviera lista.",
            code: "ACTION_CANCELLED",
            requestId: id,
          });
        };
        pending.abortListener = abortListener;
        options.signal.addEventListener("abort", abortListener, { once: true });
        if (options.signal.aborted) abortListener();
      }
    });
  }

  getRegisteredActions(): HBGActionName[] {
    return [...this.handlers.keys()];
  }

  subscribeActions(subscriber: (actions: HBGActionName[]) => void): () => void {
    this.actionSubscribers.add(subscriber);
    subscriber(this.getRegisteredActions());
    return () => this.actionSubscribers.delete(subscriber);
  }

  getPendingRequests(): HBGPendingRequest[] {
    return this.pending.map(({ requestId: id, name, createdAt }) => ({
      requestId: id,
      name,
      createdAt,
    }));
  }

  cancelPending(requestIdToCancel?: string): number {
    const pending = requestIdToCancel
      ? this.pending.filter((action) => action.requestId === requestIdToCancel)
      : [...this.pending];
    pending.forEach((action) => {
      if (action.timer) clearTimeout(action.timer);
      this.removePending(action.requestId);
      action.resolve({
        success: false,
        error: "La acción fue cancelada antes de ejecutarse.",
        code: "ACTION_CANCELLED",
        requestId: action.requestId,
      });
    });

    const active = requestIdToCancel
      ? [this.active.get(requestIdToCancel)].filter((value): value is ActiveAction => Boolean(value))
      : [...this.active.values()];
    active.forEach((action) => action.cancel());
    return pending.length + active.length;
  }

  private invoke(
    handler: HBGActionHandler,
    payload: Record<string, unknown> | undefined,
    id: string,
    options?: HBGDispatchOptions,
  ): Promise<HBGActionResult> {
    if (options?.signal?.aborted) {
      return Promise.resolve({
        success: false,
        error: "La acción fue cancelada antes de comenzar.",
        code: "ACTION_CANCELLED",
        requestId: id,
      });
    }
    const controller = new AbortController();
    const externalAbortListener = () => {
      if (!controller.signal.aborted) controller.abort();
    };
    options?.signal?.addEventListener("abort", externalAbortListener, { once: true });
    const executionTimeoutMs = options?.executionTimeoutMs ?? DEFAULT_EXECUTION_TIMEOUT_MS;
    if (!Number.isInteger(executionTimeoutMs) || executionTimeoutMs < 0) {
      options?.signal?.removeEventListener("abort", externalAbortListener);
      return Promise.resolve({
        success: false,
        error: "El límite de ejecución de la acción no es válido.",
        code: "INVALID_EXECUTION_TIMEOUT",
        requestId: id,
      });
    }

    return new Promise((resolve) => {
      let settled = false;
      let timer: ReturnType<typeof setTimeout> | undefined;
      const finish = (result: HBGActionResult) => {
        if (settled) return;
        settled = true;
        if (timer) clearTimeout(timer);
        options?.signal?.removeEventListener("abort", externalAbortListener);
        this.active.delete(id);
        resolve({ ...result, requestId: id });
      };
      this.active.set(id, {
        cancel: () => {
          // Signal cancellation to the handler. Keep the action active until
          // it actually settles so callers cannot mistake an abort request for
          // completed work when a handler ignores AbortSignal.
          if (!controller.signal.aborted) controller.abort();
        },
      });

      if (executionTimeoutMs > 0) {
        timer = setTimeout(() => {
          const cancellationWasRequested = controller.signal.aborted;
          controller.abort();
          finish(cancellationWasRequested
            ? {
                success: false,
                error: "La acción no confirmó que se detuvo después de solicitar la cancelación.",
                code: "ACTION_CANCELLATION_UNCONFIRMED",
              }
            : {
                success: false,
                error: "La acción excedió el tiempo máximo permitido para ejecutarse.",
                code: "ACTION_EXECUTION_TIMEOUT",
              });
        }, executionTimeoutMs);
      }

      const context: HBGActionContext = { requestId: id, signal: controller.signal };
      Promise.resolve()
        .then(() => controller.signal.aborted
          ? {
              success: false,
              error: "La acción fue cancelada antes de que el handler comenzara.",
              code: "ACTION_CANCELLED",
            }
          : handler(payload, context))
        .then((result) => {
          if (!result || typeof result.success !== "boolean") {
            throw new HBGError(
              "ACTION_HANDLER_FAILED",
              "El handler devolvió un resultado inválido.",
            );
          }
          // A cancellation request is not proof that work stopped. The handler
          // must settle and explicitly report ACTION_CANCELLED, or reject with
          // AbortError, before HBG Core confirms the cancellation.
          finish(result);
        })
        .catch((error) => finish(
          controller.signal.aborted && error instanceof Error && error.name === "AbortError"
            ? {
                success: false,
                error: "La acción se detuvo después de recibir la solicitud de cancelación.",
                code: "ACTION_CANCELLED",
              }
            : toActionError(error, id),
        ));
    });
  }

  private flushPending(): void {
    if (!this.pending.length) return;
    const remaining: PendingAction[] = [];
    for (const action of this.pending) {
      const handler = this.handlers.get(action.name);
      if (!handler) {
        remaining.push(action);
        continue;
      }
      if (action.timer) clearTimeout(action.timer);
      if (action.abortListener && action.options?.signal) {
        action.options.signal.removeEventListener("abort", action.abortListener);
      }
      void this.invoke(handler, action.payload, action.requestId, action.options)
        .then(action.resolve);
    }
    this.pending = remaining;
  }

  private removePending(id: string): void {
    const action = this.pending.find((item) => item.requestId === id);
    if (action?.abortListener && action.options?.signal) {
      action.options.signal.removeEventListener("abort", action.abortListener);
    }
    this.pending = this.pending.filter((item) => item.requestId !== id);
  }

  private notifyActionSubscribers(): void {
    const actions = this.getRegisteredActions();
    this.actionSubscribers.forEach((subscriber) => subscriber(actions));
  }
}
