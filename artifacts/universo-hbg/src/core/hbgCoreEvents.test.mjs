import assert from "node:assert/strict";
import test from "node:test";
import { HBGCore, HBG_CORE_EVENTS } from "./hbgCore.ts";

test("HBG Core emits action requested and succeeded lifecycle events", async () => {
  const core = new HBGCore();
  const requested = [];
  const succeeded = [];

  core.subscribeEvent(HBG_CORE_EVENTS.ACTION_REQUESTED, (event) => requested.push(event));
  core.subscribeEvent(HBG_CORE_EVENTS.ACTION_SUCCEEDED, (event) => succeeded.push(event));
  core.registerAction("music.play", () => ({
    success: true,
    data: { internalValue: "must-not-enter-event" },
  }));

  const result = await core.dispatchAction("music.play", { privateInput: "must-not-enter-event" });
  await new Promise((resolve) => setTimeout(resolve, 0));

  assert.equal(result.success, true);
  assert.equal(requested.length, 1);
  assert.deepEqual(requested[0].payload, { action: "music.play" });
  assert.equal(succeeded.length, 1);
  assert.deepEqual(succeeded[0].payload, {
    action: "music.play",
    requestId: result.requestId,
  });
  assert.equal(JSON.stringify([...requested, ...succeeded]).includes("must-not-enter-event"), false);
});

test("HBG Core emits a failed lifecycle event with a safe error code", async () => {
  const core = new HBGCore();
  const failed = [];
  core.subscribeEvent(HBG_CORE_EVENTS.ACTION_FAILED, (event) => failed.push(event));
  core.registerAction("music.pause", () => ({
    success: false,
    error: "Private handler detail",
    code: "TEST_FAILURE",
  }));

  const result = await core.dispatchAction("music.pause");
  await new Promise((resolve) => setTimeout(resolve, 0));

  assert.equal(result.success, false);
  assert.equal(failed.length, 1);
  assert.deepEqual(failed[0].payload, {
    action: "music.pause",
    requestId: result.requestId,
    code: "TEST_FAILURE",
  });
  assert.equal(JSON.stringify(failed).includes("Private handler detail"), false);
});

test("HBG Core exposes active event channels and unsubscribe", () => {
  const core = new HBGCore();
  const unsubscribe = core.subscribeEvent("hbg_core.test", () => undefined);
  assert.deepEqual(core.getActiveEventChannels(), ["hbg_core.test"]);
  unsubscribe();
  assert.deepEqual(core.getActiveEventChannels(), []);
});

test("HBG Core shared action router preserves lifecycle notifications", async () => {
  const core = new HBGCore();
  const completed = [];
  core.subscribeEvent(HBG_CORE_EVENTS.ACTION_SUCCEEDED, (event) => completed.push(event));
  const router = core.getActionRouter();
  router.registerAction("music.next", () => ({ success: true }));

  const result = await router.dispatchAction("music.next");
  await new Promise((resolve) => setTimeout(resolve, 0));

  assert.equal(result.success, true);
  assert.equal(completed.length, 1);
  assert.equal(completed[0].payload.action, "music.next");
});

test("HBG Core publishes module notifications without treating them as actions", async () => {
  const core = new HBGCore();
  const received = [];
  core.subscribeEvent("instinto.note_saved", (event) => received.push(event));

  core.publishEvent("instinto.note_saved", { noteId: "note-1" });
  await new Promise((resolve) => setTimeout(resolve, 0));

  assert.equal(received.length, 1);
  assert.deepEqual(received[0].payload, { noteId: "note-1" });
  assert.deepEqual(core.getRegisteredActions(), []);
  assert.throws(() => core.publishEvent(HBG_CORE_EVENTS.ACTION_SUCCEEDED, {
    action: "music.play",
  }));
  assert.throws(() => core.publishEvent(HBG_CORE_EVENTS.MOOD_CHANGED, {
    mood: "energia",
  }));
});

test("HBG Core emits mood changes through the shared event bus", async () => {
  const core = new HBGCore();
  const moodEvents = [];
  core.subscribeEvent(HBG_CORE_EVENTS.MOOD_CHANGED, (event) => moodEvents.push(event));

  core.remember("core.mood", "creativo");
  await new Promise((resolve) => setTimeout(resolve, 0));

  assert.equal(moodEvents.length, 1);
  assert.deepEqual(moodEvents[0].payload, { mood: "creativo" });

  core.remember("unrelated.preference", "value");
  core.remember("core.mood", { unexpected: true });
  core.remember("core.mood", "unknown-mood");
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(moodEvents.length, 1);
});


test("HBG Core notifies the shell when navigating again to the already active module", () => {
  const core = new HBGCore();
  const received = [];
  core.setModule("instinto");
  const unsubscribe = core.subscribe((module) => received.push(module));
  core.setModule("instinto");
  assert.deepEqual(received, ["instinto"]);
  unsubscribe();
});

test("HBG Core activates the owning lazy app before dispatching a capability", async () => {
  const core = new HBGCore();
  let activated = null;
  core.subscribe((module) => {
    activated = module;
    if (module === "vibra" && !core.getRegisteredActions().includes("music.play")) {
      core.registerAction("music.play", () => ({ success: true, data: { module } }));
    }
  });

  const result = await core.dispatchAction("music.play");
  assert.equal(activated, "vibra");
  assert.equal(result.success, true);
  assert.deepEqual(result.data, { module: "vibra" });
  assert.equal(core.getCapabilities().some((capability) => capability.action === "music.play" && capability.module === "vibra"), true);
});

test("HBG Core exposes INSTINTO capabilities without mounting them prematurely", () => {
  const core = new HBGCore();
  const capability = core.getCapabilities().find((item) => item.action === "instinto.createSong");
  assert.equal(capability.module, "instinto");
  assert.equal(core.getModule(), "universo");
  assert.deepEqual(core.getRegisteredActions(), []);
});


test("HBG Core lazily activates VIBRA for explicit stop and cancellation capabilities", async () => {
  const core = new HBGCore();
  const activated = [];
  core.subscribe((module) => {
    activated.push(module);
    if (module === "vibra") {
      core.registerAction("music.stop", () => ({ success: true, data: { stopped: true } }));
      core.registerAction("music.cancel", () => ({ success: true, data: { cancelled: true } }));
    }
  });

  const stop = await core.dispatchAction("music.stop");
  const cancel = await core.dispatchAction("music.cancel");
  assert.equal(stop.success, true);
  assert.equal(cancel.success, true);
  assert.deepEqual(stop.data, { stopped: true });
  assert.deepEqual(cancel.data, { cancelled: true });
  assert.deepEqual(activated, ["vibra"]);
  assert.equal(core.getCapabilities().some((item) => item.action === "music.stop"), true);
  assert.equal(core.getCapabilities().some((item) => item.action === "music.cancel"), true);
});
