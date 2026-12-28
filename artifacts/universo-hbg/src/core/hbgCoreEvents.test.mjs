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

test("HBG Core publishes structured mood context without losing explicit music intent", async () => {
  const core = new HBGCore();
  const received = [];
  core.subscribeEvent(HBG_CORE_EVENTS.MOOD_CHANGED, (event) => received.push(event.payload));

  core.setMoodContext({
    mood: "triste",
    confidence: 0.9,
    source: "conversation",
    musicIntentExplicit: true,
  });
  await new Promise((resolve) => setTimeout(resolve, 0));

  assert.equal(received.length, 1);
  assert.equal(received[0].mood, "triste");
  assert.equal(received[0].musicIntentExplicit, true);
  assert.equal(core.recall("core.mood"), "triste");
  assert.equal(core.recall("core.moodContext").source, "conversation");
});

test("HBG Core publishes validated aggregate party ambient context", async () => {
  const core = new HBGCore();
  const received = [];
  core.subscribeEvent(HBG_CORE_EVENTS.AMBIENT_CHANGED, (event) => received.push(event.payload));

  core.setAmbientContext({
    level: "lively",
    energy: 1.4,
    confidence: 0.8,
    source: "local-microphone",
    sampledAt: 123,
  });
  await new Promise((resolve) => setTimeout(resolve, 0));

  assert.equal(received.length, 1);
  assert.deepEqual(received[0], {
    level: "lively",
    energy: 1,
    confidence: 0.8,
    source: "local-microphone",
    sampledAt: 123,
  });
  assert.deepEqual(core.getContext("vibra.partyAmbient"), received[0]);
  assert.throws(() => core.setAmbientContext({
    level: "conversation",
    energy: 0.5,
    confidence: 0.5,
    source: "local-microphone",
    sampledAt: 123,
  }));
  core.clearAmbientContext();
  assert.equal(core.getContext("vibra.partyAmbient"), undefined);
});
