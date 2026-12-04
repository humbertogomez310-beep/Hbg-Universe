import { HBGError, notifySubscribersSafely, toActionError } from "./errors.ts";
import type {
  HBGActionHandler,
  HBGActionName,
  HBGActionResult,
  HBGDispatchOptions,
  HBGPendingRequest,
} from "./types";

interface PendingAction extends HBGPendingRequest {
  payload?: Record<string, unknown>;
  resolve: (result: HBGActionResult) => void;
  timer?: ReturnType<typeof setTimeout>;
}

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
  private flushingPending = false;
  private readonly actionSubscribers = new Set<(actions: HBGActionName[]) => void>();

  registerAction(name: HBGActionName, handler: HBGActionHandler): () => void {
    const changed = this.handlers.get(name) !== handler;
    this.handlers.set(name, handler);
    if (changed) this.notifyActionSubscribers();
    void this.flushPending();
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
    const timeoutMs = options?.timeoutMs ?? this.defaultTimeoutMs;
    if (!Number.isInteger(timeoutMs) || timeoutMs < 0) {
      return {
        success: false,
        error: "El tiempo de espera de la acción no es válido.",
        code: "INVALID_TIMEOUT",
        requestId: id,
      };
    }
    const handler = this.handlers.get(name);
    if (!handler && this.pending.length >= 100) {
      return {
        success: false,
        error: "La cola de HBG Core alcanzó su límite de 100 acciones pendientes.",
        code: "PENDING_QUEUE_FULL",
        requestId: id,
      };
    }
    if (!handler) {
      return new Promise((resolve) => {
        const pending: PendingAction = {
          requestId: id,
          name,
          payload,
          createdAt: Date.now(),
          resolve,
        };

        if (timeoutMs > 0) {
          pending.timer = setTimeout(() => {
            this.removePending(id);
            resolve({
              success: false,
              error: `La acción "${name}" agotó el tiempo de espera.`,
              code: "ACTION_TIMEOUT",
              requestId: id,
            });
          }, timeoutMs);
        }
        this.pending.push(pending);
      });
    }

    return this.invoke(handler, payload, id);
  }

  getRegisteredActions(): HBGActionName[] {
    return [...this.handlers.keys()];
  }

  subscribeActions(subscriber: (actions: HBGActionName[]) => void): () => void {
    this.actionSubscribers.add(subscriber);
    notifySubscribersSafely("action", [subscriber], this.getRegisteredActions());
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
    const cancelled = requestIdToCancel
      ? this.pending.filter((action) => action.requestId === requestIdToCancel)
      : [...this.pending];

    cancelled.forEach((action) => {
      if (action.timer) clearTimeout(action.timer);
      action.resolve({
        success: false,
        error: "La acción fue cancelada.",
        code: "ACTION_CANCELLED",
        requestId: action.requestId,
      });
      this.removePending(action.requestId);
    });
    return cancelled.length;
  }

  private async invoke(
    handler: HBGActionHandler,
    payload: Record<string, unknown> | undefined,
    id: string,
  ): Promise<HBGActionResult> {
    try {
      const result = await handler(payload);
      if (!result || typeof result.success !== "boolean") {
        throw new HBGError(
          "ACTION_HANDLER_FAILED",
          "El handler devolvió un resultado inválido.",
        );
      }
      return { ...result, requestId: id };
    } catch (error) {
      return toActionError(error, id);
    }
  }

  private async flushPending(): Promise<void> {
    if (this.flushingPending) return;
    this.flushingPending = true;
    try {
      while (true) {
        const index = this.pending.findIndex((action) => this.handlers.has(action.name));
        if (index < 0) break;

        // Keep queued work in the shared list until selected. Timeout/cancellation
        // can then remove it while an earlier handler is still running.
        const [action] = this.pending.splice(index, 1);
        if (!action) continue;
        const handler = this.handlers.get(action.name);
        if (!handler) {
          this.pending.splice(index, 0, action);
          continue;
        }
        if (action.timer) clearTimeout(action.timer);
        const result = await this.invoke(handler, action.payload, action.requestId);
        action.resolve(result);
      }
    } finally {
      this.flushingPending = false;
      if (this.pending.some((action) => this.handlers.has(action.name))) {
        void this.flushPending();
      }
    }
  }

  private removePending(id: string): void {
    this.pending = this.pending.filter((action) => action.requestId !== id);
  }

  private notifyActionSubscribers(): void {
    const actions = this.getRegisteredActions();
    notifySubscribersSafely("action", this.actionSubscribers, actions);
  }
}