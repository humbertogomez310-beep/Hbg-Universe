import assert from "node:assert/strict";
import test from "node:test";
import { HBGCore } from "../core/hbgCore.ts";

test("voice capture requests queue until VIBRA registers, then preserve order", async () => {
  const core = new HBGCore();
  const observed = [];

  const idleRequest = core.dispatchAction("music.voiceCapture", { active: false });
  const startRequest = core.dispatchAction("music.voiceCapture", { active: true });
  const stopRequest = core.dispatchAction("music.voiceCapture", { active: false });

  assert.equal(core.getPendingRequests().length, 3);
  const unregister = core.registerAction("music.voiceCapture", (payload) => {
    observed.push(payload?.active);
    return { success: true, data: { active: payload?.active } };
  });

  const results = await Promise.all([idleRequest, startRequest, stopRequest]);
  assert.ok(results.every((result) => result.success));
  assert.deepEqual(observed, [false, true, false]);
  assert.equal(core.getPendingRequests().length, 0);

  const laterUpdate = await core.dispatchAction("music.voiceCapture", { active: true });
  assert.equal(laterUpdate.success, true);
  assert.deepEqual(observed, [false, true, false, true]);
  unregister();
});

test("stale effect cleanup cannot unregister a newer stable handler", async () => {
  const core = new HBGCore();
  const oldUnregister = core.registerAction("music.voiceCapture", () => ({
    success: true,
    data: { handler: "old" },
  }));
  const newUnregister = core.registerAction("music.voiceCapture", () => ({
    success: true,
    data: { handler: "new" },
  }));

  oldUnregister();
  const result = await core.dispatchAction("music.voiceCapture", { active: true });
  assert.deepEqual(result.data, { handler: "new" });
  newUnregister();
});

test("a failed voice handler does not poison later requests after recovery", async () => {
  const core = new HBGCore();
  let attempts = 0;
  const unregister = core.registerAction("music.voiceCapture", () => {
    attempts += 1;
    if (attempts === 1) throw new Error("simulated ducking failure");
    return { success: true, data: { recovered: true } };
  });

  const failed = await core.dispatchAction("music.voiceCapture", { active: true });
  const recovered = await core.dispatchAction("music.voiceCapture", { active: false });
  assert.equal(failed.success, false);
  assert.equal(recovered.success, true);
  assert.deepEqual(recovered.data, { recovered: true });
  unregister();
});

test("a pending voice request can be cancelled during delayed initialization", async () => {
  const core = new HBGCore();
  const pending = core.dispatchAction(
    "music.voiceCapture",
    { active: true },
    { timeoutMs: 0 },
  );
  assert.equal(core.cancelPending(), 1);
  const result = await pending;
  assert.equal(result.success, false);
  assert.equal(result.code, "ACTION_CANCELLED");
  assert.equal(core.getPendingRequests().length, 0);
});
