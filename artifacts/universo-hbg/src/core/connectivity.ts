import { hbgApiUrl, remoteApiEnabled } from "./apiConfig.ts";

export type HBGConnectivityStatus =
  | "offline"
  | "local-only"
  | "checking"
  | "online"
  | "degraded";

export interface HBGConnectivityState {
  status: HBGConnectivityStatus;
  browserOnline: boolean;
  remoteApiEnabled: boolean;
  remoteApiAvailable: boolean | null;
  checkedAt: number | null;
  errorCode: string | null;
}

interface ConnectivityDependencies {
  isBrowserOnline: () => boolean;
  isRemoteApiEnabled: () => boolean;
  fetcher: typeof fetch;
  apiUrl: (path: string) => string;
  now: () => number;
  setTimer: (callback: () => void, delayMs: number) => ReturnType<typeof setTimeout>;
  clearTimer: (timer: ReturnType<typeof setTimeout>) => void;
}

const REQUEST_TIMEOUT_MS = 8_000;
const HEALTH_CHECK_INTERVAL_MS = 60_000;
const INITIAL_RETRY_MS = 15_000;
const MAX_RETRY_MS = 120_000;

function browserIsOnline(): boolean {
  return typeof navigator === "undefined" || navigator.onLine !== false;
}

function createInitialState(
  isOnline: boolean,
  apiEnabled: boolean,
): HBGConnectivityState {
  return {
    status: isOnline ? (apiEnabled ? "checking" : "local-only") : "offline",
    browserOnline: isOnline,
    remoteApiEnabled: apiEnabled,
    remoteApiAvailable: null,
    checkedAt: null,
    errorCode: null,
  };
}

/**
 * One app-wide source of truth for browser connectivity and the optional HBG API.
 * Browser online events are only hints; remote availability is confirmed by /api/healthz.
 */
export class HBGConnectivityManager {
  private readonly dependencies: ConnectivityDependencies;
  private state: HBGConnectivityState;
  private readonly listeners = new Set<() => void>();
  private consumers = 0;
  private requestSequence = 0;
  private activeRequest: AbortController | null = null;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private retryDelayMs = INITIAL_RETRY_MS;

  constructor(dependencies: Partial<ConnectivityDependencies> = {}) {
    this.dependencies = {
      isBrowserOnline: dependencies.isBrowserOnline ?? browserIsOnline,
      isRemoteApiEnabled: dependencies.isRemoteApiEnabled ?? remoteApiEnabled,
      fetcher: dependencies.fetcher ?? fetch,
      apiUrl: dependencies.apiUrl ?? hbgApiUrl,
      now: dependencies.now ?? Date.now,
      setTimer: dependencies.setTimer ?? setTimeout,
      clearTimer: dependencies.clearTimer ?? clearTimeout,
    };
    this.state = createInitialState(
      this.dependencies.isBrowserOnline(),
      this.dependencies.isRemoteApiEnabled(),
    );
  }

  getSnapshot = (): HBGConnectivityState => this.state;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  /** Start monitoring once; multiple consumers share the same listeners and probe loop. */
  start(): () => void {
    this.consumers += 1;
    if (this.consumers === 1) {
      if (typeof window !== "undefined") {
        window.addEventListener("online", this.handleOnline);
        window.addEventListener("offline", this.handleOffline);
      }
      if (typeof document !== "undefined") {
        document.addEventListener("visibilitychange", this.handleVisibility);
      }
      void this.refresh();
    }

    let released = false;
    return () => {
      if (released) return;
      released = true;
      this.consumers = Math.max(0, this.consumers - 1);
      if (this.consumers === 0) this.stopMonitoring();
    };
  }

  /** Re-check remote availability without ever making remote API access mandatory. */
  async refresh(): Promise<void> {
    const browserOnline = this.dependencies.isBrowserOnline();
    const apiEnabled = this.dependencies.isRemoteApiEnabled();

    if (!browserOnline) {
      this.cancelActiveRequest();
      this.requestSequence += 1;
      this.clearRetry();
      this.publish({
        status: "offline",
        browserOnline: false,
        remoteApiEnabled: apiEnabled,
        remoteApiAvailable: apiEnabled ? false : null,
        checkedAt: this.dependencies.now(),
        errorCode: null,
      });
      return;
    }

    if (!apiEnabled) {
      this.cancelActiveRequest();
      this.requestSequence += 1;
      this.clearRetry();
      this.publish({
        status: "local-only",
        browserOnline: true,
        remoteApiEnabled: false,
        remoteApiAvailable: null,
        checkedAt: null,
        errorCode: null,
      });
      return;
    }

    this.cancelActiveRequest();
    const requestId = ++this.requestSequence;
    const controller = new AbortController();
    this.activeRequest = controller;
    this.publish({
      ...this.state,
      status: "checking",
      browserOnline: true,
      remoteApiEnabled: true,
      errorCode: null,
    });

    const timeout = this.dependencies.setTimer(
      () => controller.abort(),
      REQUEST_TIMEOUT_MS,
    );

    let available = false;
    try {
      const response = await this.dependencies.fetcher(
        this.dependencies.apiUrl("/api/healthz"),
        {
          method: "GET",
          cache: "no-store",
          credentials: "omit",
          headers: { Accept: "application/json" },
          signal: controller.signal,
        },
      );
      if (requestId !== this.requestSequence) return;
      available = response.ok;
      this.publish({
        status: available ? "online" : "degraded",
        browserOnline: true,
        remoteApiEnabled: true,
        remoteApiAvailable: available,
        checkedAt: this.dependencies.now(),
        errorCode: available ? null : `HTTP_${response.status}`,
      });
    } catch {
      if (requestId !== this.requestSequence) return;
      this.publish({
        status: "degraded",
        browserOnline: true,
        remoteApiEnabled: true,
        remoteApiAvailable: false,
        checkedAt: this.dependencies.now(),
        errorCode: controller.signal.aborted ? "HEALTH_CHECK_TIMEOUT" : "NETWORK_ERROR",
      });
    } finally {
      this.dependencies.clearTimer(timeout);
      if (this.activeRequest === controller) this.activeRequest = null;
    }

    if (requestId === this.requestSequence) this.scheduleNextCheck(available);
  }

  private readonly handleOnline = (): void => {
    void this.refresh();
  };

  private readonly handleOffline = (): void => {
    this.cancelActiveRequest();
    this.requestSequence += 1;
    this.clearRetry();
    this.publish({
      status: "offline",
      browserOnline: false,
      remoteApiEnabled: this.dependencies.isRemoteApiEnabled(),
      remoteApiAvailable: this.dependencies.isRemoteApiEnabled() ? false : null,
      checkedAt: this.dependencies.now(),
      errorCode: null,
    });
  };

  private readonly handleVisibility = (): void => {
    if (typeof document !== "undefined" && document.visibilityState === "visible") {
      void this.refresh();
    }
  };

  private scheduleNextCheck(available: boolean): void {
    if (this.consumers === 0 || !this.dependencies.isBrowserOnline() ||
        !this.dependencies.isRemoteApiEnabled()) return;
    this.clearRetry();
    const delay = available ? HEALTH_CHECK_INTERVAL_MS : this.retryDelayMs;
    this.retryDelayMs = available
      ? INITIAL_RETRY_MS
      : Math.min(this.retryDelayMs * 2, MAX_RETRY_MS);
    this.retryTimer = this.dependencies.setTimer(() => {
      this.retryTimer = null;
      void this.refresh();
    }, delay);
  }

  private cancelActiveRequest(): void {
    if (!this.activeRequest) return;
    this.activeRequest.abort();
    this.activeRequest = null;
  }

  private clearRetry(): void {
    if (this.retryTimer === null) return;
    this.dependencies.clearTimer(this.retryTimer);
    this.retryTimer = null;
  }

  private stopMonitoring(): void {
    this.cancelActiveRequest();
    this.requestSequence += 1;
    this.clearRetry();
    if (typeof window !== "undefined") {
      window.removeEventListener("online", this.handleOnline);
      window.removeEventListener("offline", this.handleOffline);
    }
    if (typeof document !== "undefined") {
      document.removeEventListener("visibilitychange", this.handleVisibility);
    }
  }

  private publish(next: HBGConnectivityState): void {
    this.state = next;
    this.listeners.forEach((listener) => listener());
  }
}

export const hbgConnectivity = new HBGConnectivityManager();

