export interface LoginAttemptStatus {
  blocked: boolean;
  capacityExceeded: boolean;
  retryAfterSeconds: number;
}

interface FailureEntry {
  count: number;
  resetAt: number;
}

export class LoginAttemptLimiter {
  private readonly failures = new Map<string, FailureEntry>();

  constructor(
    private readonly windowMs = 15 * 60 * 1000,
    private readonly maxFailures = 5,
    private readonly maxTrackedClients = 4_096,
  ) {
    if (
      !Number.isSafeInteger(windowMs) ||
      windowMs <= 0 ||
      !Number.isSafeInteger(maxFailures) ||
      maxFailures <= 0 ||
      !Number.isSafeInteger(maxTrackedClients) ||
      maxTrackedClients <= 0
    ) {
      throw new RangeError("Los límites del control de intentos deben ser enteros positivos.");
    }
  }

  private prune(now: number): void {
    for (const [key, entry] of this.failures) {
      if (entry.resetAt <= now) this.failures.delete(key);
    }
  }

  status(key: string, now = Date.now()): LoginAttemptStatus {
    const entry = this.failures.get(key);
    if (entry && entry.resetAt > now && entry.count >= this.maxFailures) {
      return {
        blocked: true,
        capacityExceeded: false,
        retryAfterSeconds: Math.max(1, Math.ceil((entry.resetAt - now) / 1_000)),
      };
    }

    if (!entry && this.failures.size >= this.maxTrackedClients) {
      this.prune(now);
      if (this.failures.size >= this.maxTrackedClients) {
        const earliestReset = Math.min(...Array.from(this.failures.values(), (item) => item.resetAt));
        return {
          blocked: true,
          capacityExceeded: true,
          retryAfterSeconds: Math.max(1, Math.ceil((earliestReset - now) / 1_000)),
        };
      }
    }

    return { blocked: false, capacityExceeded: false, retryAfterSeconds: 0 };
  }

  registerFailure(key: string, now = Date.now()): boolean {
    this.prune(now);
    const entry = this.failures.get(key);
    if (entry && entry.resetAt > now) {
      entry.count += 1;
      return true;
    }
    if (!entry && this.failures.size >= this.maxTrackedClients) return false;
    this.failures.set(key, { count: 1, resetAt: now + this.windowMs });
    return true;
  }

  clear(key: string): void {
    this.failures.delete(key);
  }

  get trackedClients(): number {
    return this.failures.size;
  }
}
