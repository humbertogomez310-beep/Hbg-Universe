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


test("a queued action that times out while another handler runs is never executed later", async () => {
  const processor = new HBGRequestProcessor(1000);
  let secondExecuted = false;
  const first = processor.dispatchAction("music.play", undefined, { timeoutMs: 0 });
  const second = processor.dispatchAction("music.pause", undefined, { timeoutMs: 15 });
  processor.registerAction("music.play", async () => {
    await new Promise((resolve) => setTimeout(resolve, 40));
    processor.registerAction("music.pause", async () => {
      secondExecuted = true;
      return { success: true };
    });
    return { success: true };
  });
  const secondResult = await second;
  assert.equal(secondResult.code, "ACTION_TIMEOUT");
  await first;
  assert.equal(secondExecuted, false);
  assert.equal(processor.getPendingRequests().length, 0);
});

test("a queued action remains cancellable while an earlier handler is running", async () => {
  const processor = new HBGRequestProcessor(1000);
  let releaseFirst;
  const firstGate = new Promise((resolve) => { releaseFirst = resolve; });
  const first = processor.dispatchAction("music.play", undefined, { timeoutMs: 0 });
  const second = processor.dispatchAction("music.pause", undefined, { timeoutMs: 0 });
  processor.registerAction("music.play", async () => {
    await firstGate;
    return { success: true };
  });
  const [queued] = processor.getPendingRequests();
  assert.equal(queued?.name, "music.pause");
  assert.equal(processor.cancelPending(queued.requestId), 1);
  releaseFirst();
  await first;
  const secondResult = await second;
  assert.equal(secondResult.code, "ACTION_CANCELLED");
  assert.equal(processor.getPendingRequests().length, 0);
});

test("dispatch rejects invalid pending timeouts instead of silently waiting forever", async () => {
  const processor = new HBGRequestProcessor();
  const result = await processor.dispatchAction("music.play", undefined, { timeoutMs: -1 });
  assert.equal(result.success, false);
  assert.equal(result.code, "INVALID_TIMEOUT");
});


test("a failing action subscriber cannot block other subscribers or action registration", () => {
  const previous = console.error;
  console.error = () => {};
  try {
    const processor = new HBGRequestProcessor();
    const received = [];
    processor.subscribeActions(() => { throw new Error("action observer failed"); });
    processor.subscribeActions((actions) => received.push(actions));
    const unregister = processor.registerAction("music.play", async () => ({ success: true }));
    assert.deepEqual(received, [[], ["music.play"]]);
    unregister();
    assert.deepEqual(received, [[], ["music.play"], []]);
  } finally {
    console.error = previous;
  }
});


test("pending action queue is capped at 100 requests", async () => {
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
