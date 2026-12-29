import type { Logger } from "pino";
import { logger } from "./logger";

type MonitorLogger = Pick<Logger, "error" | "info">;

export interface HealthMonitorOptions {
  logger?: MonitorLogger;
  threshold?: number;
  cooldownMs?: number;
}

export interface HealthOutcome {
  ok: boolean;
  code?: string;
  now?: number;
}

function positiveInteger(value: string | undefined, fallback: number): number {
  if (!value) return fallback;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : fallback;
}

/**
 * Emits rate-limited structured alerts after consecutive readiness failures.
 * It is deliberately in-process and log-based: no network calls, paid service,
 * user data, or database writes are performed by the monitor.
 */
export function createHealthMonitor(options: HealthMonitorOptions = {}) {
  const log = options.logger ?? logger;
  const threshold = options.threshold ?? 3;
  const cooldownMs = options.cooldownMs ?? 60_000;
  if (!Number.isSafeInteger(threshold) || threshold <= 0) {
    throw new RangeError("Health alert threshold must be a positive integer.");
  }
  if (!Number.isSafeInteger(cooldownMs) || cooldownMs <= 0) {
    throw new RangeError("Health alert cooldown must be a positive integer.");
  }

  let consecutiveFailures = 0;
  let lastFailureCode: string | null = null;
  let lastAlertAt: number | null = null;
  let alerted = false;

  return {
    record(outcome: HealthOutcome): void {
      const now = Number.isFinite(outcome.now) ? outcome.now as number : Date.now();
      if (outcome.ok) {
        const recoveredAfterAlert = alerted;
        const previousFailureCount = consecutiveFailures;
        const previousFailureCode = lastFailureCode;
        consecutiveFailures = 0;
        lastFailureCode = null;
        lastAlertAt = null;
        alerted = false;

        if (recoveredAfterAlert) {
          log.info({
            event: "hbg.health.recovered",
            service: "hbg-api",
            component: "postgresql",
            previousFailureCode,
            previousConsecutiveFailures: previousFailureCount,
            at: new Date(now).toISOString(),
          }, "HBG readiness recovered");
        }
        return;
      }

      consecutiveFailures += 1;
      lastFailureCode = outcome.code ?? "HEALTH_CHECK_FAILED";
      if (consecutiveFailures < threshold) return;
      if (lastAlertAt !== null && now - lastAlertAt < cooldownMs) return;

      lastAlertAt = now;
      alerted = true;
      log.error({
        event: "hbg.health.alert",
        severity: "critical",
        service: "hbg-api",
        component: "postgresql",
        failureCode: lastFailureCode,
        consecutiveFailures,
        threshold,
        cooldownMs,
        at: new Date(now).toISOString(),
      }, "HBG readiness failure threshold reached");
    },

    snapshot() {
      return {
        consecutiveFailures,
        lastFailureCode,
        lastAlertAt,
        alerted,
        threshold,
        cooldownMs,
      };
    },
  };
}

export const healthMonitor = createHealthMonitor({
  threshold: positiveInteger(process.env.HBG_HEALTH_ALERT_THRESHOLD, 3),
  cooldownMs: positiveInteger(process.env.HBG_HEALTH_ALERT_COOLDOWN_MS, 60_000),
});
