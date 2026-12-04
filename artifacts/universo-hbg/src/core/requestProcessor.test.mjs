import assert from "node:assert/strict";
import test from "node:test";
import { HBGRequestProcessor } from "./requestProcessor.ts";

test("pending HBG actions time out instead of remaining queued forever", async () => {
  const processor = new HBGRequestProcessor(10);
  const result = await processor.dispatchAction("music.play");
  assert.equal(result.success, false);
  assert.equal(result.code, "ACTION_TIMEOUT");
  assert.equal(processor.getPendingRequests().length, 0);
});

test("pending HBG actions are dispatched when their handler registers", async () => {
  const processor = new HBGRequestProcessor(1000);
  const pending = processor.dispatchAction("music.pause", { source: "test" });
  processor.registerAction("music.pause", async (payload) => ({
    success: true,
    data: { source: payload?.source },
  }));
  const result = await pending;
  assert.equal(result.success, true);
  assert.deepEqual(result.data, { source: "test" });
});

test("pending HBG actions can be cancelled explicitly", async () => {
  const processor = new HBGRequestProcessor(1000);
  const pending = processor.dispatchAction("music.next");
  assert.equal(processor.cancelPending(), 1);
  const result = await pending;
  assert.equal(result.success, false);
  assert.equal(result.code, "ACTION_CANCELLED");
});


test("pending action queue is bounded and rejects overflow without enqueueing", async () => {
  const processor = new HBGRequestProcessor(0);
  const pending = Array.from({ length: 100 }, () => processor.dispatchAction("music.play"));
  const overflow = await processor.dispatchAction("music.play");
  assert.equal(overflow.success, false);
  assert.equal(overflow.code, "PENDING_QUEUE_FULL");
  assert.equal(processor.getPendingRequests().length, 100);
  assert.equal(processor.cancelPending(), 100);
  const results = await Promise.all(pending);
  assert.ok(results.every((result) => result.code === "ACTION_CANCELLED"));
});

test("invalid per-action timeout is rejected without entering the queue", async () => {
  const processor = new HBGRequestProcessor(100);
  for (const timeoutMs of [-1, 1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
    const result = await processor.dispatchAction("music.play", undefined, { timeoutMs });
    assert.equal(result.success, false);
    assert.equal(result.code, "INVALID_TIMEOUT");
  }
  assert.equal(processor.getPendingRequests().length, 0);
});

test("action subscriber failures are isolated and unsubscribe is immediate", () => {
  const processor = new HBGRequestProcessor();
  const errors = [];
  const originalError = console.error;
  console.error = (...args) => errors.push(args);
  try {
    const received = [];
    processor.subscribeActions(() => { throw new Error("observer failure"); });
    let unsubscribeSecond;
    processor.subscribeActions(() => { received.push("first"); if (unsubscribeSecond) unsubscribeSecond(); });
    unsubscribeSecond = processor.subscribeActions(() => received.push("second"));
    const unregister = processor.registerAction("music.pause", async () => ({ success: true }));
    assert.deepEqual(received, ["first", "second", "first"]);
    unregister();
    assert.equal(errors.length, 3);
  } finally { console.error = originalError; }
});

test("action subscribers receive independent snapshots that cannot mutate registry state", () => {
  const processor = new HBGRequestProcessor();
  let observed;
  processor.subscribeActions((actions) => {
    actions.push("music.direct");
    observed = actions;
  });
  processor.registerAction("music.pause", async () => ({ success: true }));
  assert.ok(observed.includes("music.direct"));
  assert.deepEqual(processor.getRegisteredActions(), ["music.pause"]);
});
