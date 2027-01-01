import assert from "node:assert/strict";
import test from "node:test";
import { HBGRequestProcessor } from "./requestProcessor.ts";

test("rejects a second handler for the same action instead of silently replacing its owner", async () => {
  const processor = new HBGRequestProcessor();
  const unregister = processor.registerAction("music.play", () => ({
    success: true,
    data: { owner: "first" },
  }));

  assert.throws(
    () => processor.registerAction("music.play", () => ({
      success: true,
      data: { owner: "second" },
    })),
    /ya tiene un handler registrado/i,
  );

  const result = await processor.dispatchAction("music.play");
  assert.equal(result.success, true);
  assert.deepEqual(result.data, { owner: "first" });
  unregister();
  assert.deepEqual(processor.getRegisteredActions(), []);
});

test("pending HBG actions time out while waiting for a lazy app handler", async () => {
  const processor = new HBGRequestProcessor(10);
  const result = await processor.dispatchAction("music.play");
  assert.equal(result.success, false);
  assert.equal(result.code, "ACTION_DISCOVERY_TIMEOUT");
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

test("handler execution has its own bounded deadline", async () => {
  const processor = new HBGRequestProcessor();
  processor.registerAction("music.play", () => new Promise(() => undefined));
  const result = await processor.dispatchAction("music.play", undefined, { executionTimeoutMs: 15 });
  assert.equal(result.success, false);
  assert.equal(result.code, "ACTION_EXECUTION_TIMEOUT");
});

test("running actions receive an abort signal when cancelled", async () => {
  const processor = new HBGRequestProcessor();
  let receivedSignal;
  processor.registerAction("music.pause", (_payload, context) => {
    receivedSignal = context.signal;
    return new Promise((resolve) => {
      context.signal.addEventListener("abort", () => {
        resolve({ success: false, error: "Handler stopped after abort.", code: "ACTION_CANCELLED" });
      }, { once: true });
    });
  });
  const pending = processor.dispatchAction("music.pause", undefined, { executionTimeoutMs: 1000 });
  await Promise.resolve();
  assert.equal(processor.cancelPending(), 1);
  assert.equal(receivedSignal.aborted, true);
  const result = await pending;
  assert.equal(result.code, "ACTION_CANCELLED");
});

test("a handler that finishes successfully is not falsely reported as cancelled", async () => {
  const processor = new HBGRequestProcessor();
  let resolveHandler;
  processor.registerAction("music.play", () => new Promise((resolve) => {
    resolveHandler = resolve;
  }));
  const pending = processor.dispatchAction("music.play", undefined, { executionTimeoutMs: 1000 });
  await Promise.resolve();
  assert.equal(processor.cancelPending(), 1);
  resolveHandler({ success: true, data: { completed: true } });
  const result = await pending;
  assert.equal(result.success, true);
  assert.deepEqual(result.data, { completed: true });
});

test("unresponsive handlers are not reported as cancelled before they settle", async () => {
  const processor = new HBGRequestProcessor();
  let receivedSignal;
  processor.registerAction("music.play", (_payload, context) => {
    receivedSignal = context.signal;
    return new Promise(() => undefined);
  });
  const pending = processor.dispatchAction("music.play", undefined, { executionTimeoutMs: 20 });
  await Promise.resolve();
  assert.equal(processor.cancelPending(), 1);
  assert.equal(receivedSignal.aborted, true);
  const result = await pending;
  assert.equal(result.code, "ACTION_CANCELLATION_UNCONFIRMED");
});

test("one slow pending handler does not block another ready handler", async () => {
  const processor = new HBGRequestProcessor(1000);
  const slow = processor.dispatchAction("music.play");
  const fast = processor.dispatchAction("music.pause");
  processor.registerAction("music.play", () => new Promise((resolve) => setTimeout(() => resolve({ success: true }), 120)));
  processor.registerAction("music.pause", () => ({ success: true, data: { fast: true } }));
  const fastResult = await fast;
  assert.equal(fastResult.success, true);
  assert.deepEqual(fastResult.data, { fast: true });
  assert.equal((await slow).success, true);
});

test("pending HBG actions can be cancelled explicitly", async () => {
  const processor = new HBGRequestProcessor(1000);
  const pending = processor.dispatchAction("music.next");
  assert.equal(processor.cancelPending(), 1);
  const result = await pending;
  assert.equal(result.success, false);
  assert.equal(result.code, "ACTION_CANCELLED");
});


test("external AbortSignal cancels an action waiting for a lazy handler", async () => {
  const processor = new HBGRequestProcessor(1000);
  const controller = new AbortController();
  const pending = processor.dispatchAction("music.next", undefined, { signal: controller.signal });
  controller.abort();
  const result = await pending;
  assert.equal(result.success, false);
  assert.equal(result.code, "ACTION_CANCELLED");
  assert.equal(processor.getPendingRequests().length, 0);
});

test("external AbortSignal reaches an active handler and waits for its cancellation result", async () => {
  const processor = new HBGRequestProcessor();
  const controller = new AbortController();
  let receivedSignal;
  processor.registerAction("music.pause", (_payload, context) => {
    receivedSignal = context.signal;
    return new Promise((resolve) => {
      context.signal.addEventListener("abort", () => resolve({
        success: false,
        code: "ACTION_CANCELLED",
        error: "Handler stopped.",
      }), { once: true });
    });
  });
  const pending = processor.dispatchAction("music.pause", undefined, {
    signal: controller.signal,
    executionTimeoutMs: 1000,
  });
  await Promise.resolve();
  controller.abort();
  const result = await pending;
  assert.equal(receivedSignal.aborted, true);
  assert.equal(result.code, "ACTION_CANCELLED");
});
