import assert from "node:assert/strict";
import test from "node:test";
import { createHealthMonitor } from "./healthMonitor.ts";

function createLoggerCapture() {
  const entries = [];
  return {
    entries,
    logger: {
      error(fields, message) { entries.push({ level: "error", fields, message }); },
      info(fields, message) { entries.push({ level: "info", fields, message }); },
    },
  };
}

test("does not alert before the consecutive failure threshold", () => {
  const capture = createLoggerCapture();
  const monitor = createHealthMonitor({ logger: capture.logger, threshold: 3, cooldownMs: 1_000 });

  monitor.record({ ok: false, code: "DATABASE_UNAVAILABLE", now: 100 });
  monitor.record({ ok: false, code: "DATABASE_UNAVAILABLE", now: 200 });

  assert.equal(capture.entries.length, 0);
  assert.equal(monitor.snapshot().consecutiveFailures, 2);
});

test("emits one structured alert at threshold and rate-limits repeats", () => {
  const capture = createLoggerCapture();
  const monitor = createHealthMonitor({ logger: capture.logger, threshold: 3, cooldownMs: 1_000 });

  monitor.record({ ok: false, code: "DATABASE_UNAVAILABLE", now: 100 });
  monitor.record({ ok: false, code: "DATABASE_UNAVAILABLE", now: 200 });
  monitor.record({ ok: false, code: "DATABASE_UNAVAILABLE", now: 300 });
  monitor.record({ ok: false, code: "DATABASE_UNAVAILABLE", now: 900 });

  assert.equal(capture.entries.length, 1);
  assert.equal(capture.entries[0].level, "error");
  assert.equal(capture.entries[0].fields.event, "hbg.health.alert");
  assert.equal(capture.entries[0].fields.severity, "critical");
  assert.equal(capture.entries[0].fields.consecutiveFailures, 3);

  monitor.record({ ok: false, code: "DATABASE_UNAVAILABLE", now: 1_300 });
  assert.equal(capture.entries.length, 2);
  assert.equal(capture.entries[1].fields.consecutiveFailures, 5);
});

test("logs recovery once and resets the failure window", () => {
  const capture = createLoggerCapture();
  const monitor = createHealthMonitor({ logger: capture.logger, threshold: 2, cooldownMs: 1_000 });

  monitor.record({ ok: false, code: "DATABASE_SCHEMA_NOT_READY", now: 100 });
  monitor.record({ ok: false, code: "DATABASE_SCHEMA_NOT_READY", now: 200 });
  monitor.record({ ok: true, now: 300 });
  monitor.record({ ok: true, now: 400 });
  monitor.record({ ok: false, code: "DATABASE_UNAVAILABLE", now: 500 });

  assert.equal(capture.entries.filter(entry => entry.fields.event === "hbg.health.alert").length, 1);
  const recovery = capture.entries.filter(entry => entry.fields.event === "hbg.health.recovered");
  assert.equal(recovery.length, 1);
  assert.equal(recovery[0].fields.previousFailureCode, "DATABASE_SCHEMA_NOT_READY");
  assert.equal(monitor.snapshot().consecutiveFailures, 1);
  assert.equal(monitor.snapshot().alerted, false);
});

test("rejects invalid alert configuration", () => {
  assert.throws(() => createHealthMonitor({ threshold: 0 }), /threshold/);
  assert.throws(() => createHealthMonitor({ cooldownMs: -1 }), /cooldown/);
});
