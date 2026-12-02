import test from "node:test";
import assert from "node:assert/strict";
import { LoginAttemptLimiter } from "./loginRateLimit.ts";

test("blocks a client after five failures and expires the block", () => {
  const limiter = new LoginAttemptLimiter(900_000, 5, 10);
  for (let attempt = 0; attempt < 5; attempt += 1) {
    assert.equal(limiter.registerFailure("client-a", 1_000), true);
  }

  assert.deepEqual(limiter.status("client-a", 1_000), {
    blocked: true,
    capacityExceeded: false,
    retryAfterSeconds: 900,
  });
  assert.equal(limiter.status("client-a", 901_000).blocked, false);
});

test("a successful login clears the client's failure counter", () => {
  const limiter = new LoginAttemptLimiter(900_000, 5, 10);
  limiter.registerFailure("client-a", 1_000);
  limiter.registerFailure("client-a", 2_000);
  limiter.clear("client-a");

  assert.equal(limiter.status("client-a", 3_000).blocked, false);
  assert.equal(limiter.trackedClients, 0);
});

test("does not grow beyond its configured client capacity", () => {
  const limiter = new LoginAttemptLimiter(900_000, 5, 2);
  assert.equal(limiter.registerFailure("client-a", 1_000), true);
  assert.equal(limiter.registerFailure("client-b", 1_000), true);
  assert.equal(limiter.registerFailure("client-c", 1_000), false);

  assert.equal(limiter.trackedClients, 2);
  assert.deepEqual(limiter.status("client-c", 1_000), {
    blocked: true,
    capacityExceeded: true,
    retryAfterSeconds: 900,
  });
});

test("reclaims expired entries before rejecting a new client", () => {
  const limiter = new LoginAttemptLimiter(1_000, 5, 1);
  limiter.registerFailure("client-a", 1_000);

  assert.equal(limiter.registerFailure("client-b", 2_000), true);
  assert.equal(limiter.trackedClients, 1);
  assert.equal(limiter.status("client-b", 2_000).blocked, false);
  assert.deepEqual(limiter.status("client-a", 2_000), {
    blocked: true,
    capacityExceeded: true,
    retryAfterSeconds: 1,
  });
});

test("rejects invalid limiter configuration", () => {
  assert.throws(() => new LoginAttemptLimiter(0, 5, 10), RangeError);
  assert.throws(() => new LoginAttemptLimiter(1_000, 0, 10), RangeError);
  assert.throws(() => new LoginAttemptLimiter(1_000, 5, 0), RangeError);
});
