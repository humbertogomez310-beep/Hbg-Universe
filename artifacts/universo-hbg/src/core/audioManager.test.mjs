import assert from "node:assert/strict";
import test from "node:test";
import {
  beginVoiceAudioSession,
  VOICE_DUCK_FACTOR,
  beginVoiceDuckingSession,
  calculateEffectiveAudioVolume,
  prepareAudioForUpdate,
  cancelAudioUpdatePreparation,
  getCurrentAudioDuckingFactor,
  registerAudioOutput,
  registerPersistentAudioOutput,
  registerAudioSessionLifecycle,
  preventVoiceSessionPlaybackRestore,
  shouldDuckForVoiceInteraction,
} from "./audioManager.ts";

test("HBG audio manager ducks registered outputs and restores their prior level", () => {
  const factors = [];
  const unregister = registerAudioOutput("test-output", (factor) => factors.push(factor));
  try {
    assert.equal(getCurrentAudioDuckingFactor(), 1);
    const release = beginVoiceAudioSession();
    assert.equal(getCurrentAudioDuckingFactor(), VOICE_DUCK_FACTOR);
    release();
    assert.equal(getCurrentAudioDuckingFactor(), 1);
    assert.deepEqual(factors, [1, VOICE_DUCK_FACTOR, 1]);
  } finally {
    unregister();
  }
});

test("overlapping voice sessions keep audio ducked until the final session ends", () => {
  const factors = [];
  const unregister = registerAudioOutput("overlap-output", (factor) => factors.push(factor));
  try {
    const releaseFirst = beginVoiceAudioSession();
    const releaseSecond = beginVoiceAudioSession();
    releaseFirst();
    assert.equal(getCurrentAudioDuckingFactor(), VOICE_DUCK_FACTOR);
    releaseSecond();
    assert.equal(getCurrentAudioDuckingFactor(), 1);
    assert.deepEqual(factors, [1, VOICE_DUCK_FACTOR, 1]);
  } finally {
    unregister();
  }
});

test("persistent audio outputs remain controllable across module unmount and remount", () => {
  const factors = [];
  registerPersistentAudioOutput("persistent-runtime-output", (factor) => factors.push(`first:${factor}`));
  const release = beginVoiceDuckingSession();
  registerPersistentAudioOutput("persistent-runtime-output", (factor) => factors.push(`remounted:${factor}`));
  release();
  assert.deepEqual(factors, ["first:1", "first:0.5", "remounted:0.5", "remounted:1"]);
});

test("voice ducking lowers music to half volume and restores the original level", () => {
  assert.equal(VOICE_DUCK_FACTOR, 0.5);
  assert.equal(calculateEffectiveAudioVolume(0.8, VOICE_DUCK_FACTOR), 0.4);
  assert.equal(calculateEffectiveAudioVolume(0.8, 1), 0.8);
});

test("effective output volume combines the persistent level and temporary ducking safely", () => {
  assert.ok(Math.abs(calculateEffectiveAudioVolume(0.8, VOICE_DUCK_FACTOR) - (0.8 * VOICE_DUCK_FACTOR)) < 1e-12);
  assert.equal(calculateEffectiveAudioVolume(0.8, 1), 0.8);
  assert.equal(calculateEffectiveAudioVolume(2, 0.5), 0.5);
  assert.equal(calculateEffectiveAudioVolume(-1, 0.5), 0);
  assert.equal(calculateEffectiveAudioVolume(Number.NaN, 0.5), 0);
});

test("voice session release is idempotent and a late output receives current ducking", () => {
  const release = beginVoiceAudioSession();
  const factors = [];
  const unregister = registerAudioOutput("late-output", (factor) => factors.push(factor));
  try {
    assert.equal(getCurrentAudioDuckingFactor(), VOICE_DUCK_FACTOR);
    assert.deepEqual(factors, [VOICE_DUCK_FACTOR]);
    release();
    release();
    assert.deepEqual(factors, [VOICE_DUCK_FACTOR, 1]);
  } finally {
    unregister();
  }
});

test("voice session lifecycle restores interrupted playback unless the user explicitly paused", () => {
  const events = [];
  const lifecycle = {
    onStart: () => events.push("start"),
    onEnd: (shouldRestore) => events.push(shouldRestore ? "restore" : "keep-paused"),
  };
  const unregister = registerAudioSessionLifecycle("lifecycle-test", lifecycle);
  try {
    const release = beginVoiceAudioSession();
    release();
    const secondRelease = beginVoiceAudioSession();
    preventVoiceSessionPlaybackRestore();
    secondRelease();
    assert.deepEqual(events, ["start", "restore", "start", "keep-paused"]);
  } finally {
    unregister();
  }
});

test("PWA update preparation pauses registered outputs and cancellation restores them", async () => {
  const events = [];
  const lifecycle = {
    onBeforeUpdate: async () => { events.push("pause"); },
    onUpdateCancelled: async () => { events.push("restore"); },
  };
  const unregister = registerAudioSessionLifecycle("update-lifecycle-test", lifecycle);
  try {
    await prepareAudioForUpdate();
    assert.deepEqual(events, ["pause"]);
    await cancelAudioUpdatePreparation();
    assert.deepEqual(events, ["pause", "restore"]);
  } finally {
    unregister();
  }
});


test("always-on Android wake standby does not keep music ducked", () => {
  assert.equal(shouldDuckForVoiceInteraction({
    wakePending: false,
    browserWakeArmed: false,
    processing: false,
    isAndroidApp: true,
    browserListening: false,
  }), false);
});

test("confirmed Android wake and active commands duck music without ducking idle listening", () => {
  const idle = { wakePending: false, browserWakeArmed: false, processing: false, isAndroidApp: true, browserListening: false };
  assert.equal(shouldDuckForVoiceInteraction({ ...idle, wakePending: true }), true);
  assert.equal(shouldDuckForVoiceInteraction({ ...idle, processing: true }), true);
  assert.equal(shouldDuckForVoiceInteraction({ ...idle, isAndroidApp: false, browserListening: true }), false);
  assert.equal(shouldDuckForVoiceInteraction({ ...idle, isAndroidApp: true, browserListening: true }), false);
});

test("browser wake follow-up capture ducks music only while the confirmed voice session is listening", () => {
  const idleBrowser = { wakePending: false, browserWakeArmed: false, processing: false, isAndroidApp: false, browserListening: true };
  assert.equal(shouldDuckForVoiceInteraction({ ...idleBrowser, browserWakeArmed: true, browserListening: false }), false);
  assert.equal(shouldDuckForVoiceInteraction({ ...idleBrowser, browserWakeArmed: true }), true);
  assert.equal(shouldDuckForVoiceInteraction({ ...idleBrowser, processing: true }), true);
  assert.equal(shouldDuckForVoiceInteraction(idleBrowser), false);
});


test("browser ducking changes volume without firing playback pause or restore lifecycle", () => {
  const events = [];
  const lifecycle = { onStart: () => events.push("pause"), onEnd: () => events.push("restore") };
  const unregisterLifecycle = registerAudioSessionLifecycle("browser-duck-only", lifecycle);
  const factors = [];
  const unregisterOutput = registerAudioOutput("browser-duck-only-output", (factor) => factors.push(factor));
  try {
    const release = beginVoiceDuckingSession();
    assert.equal(getCurrentAudioDuckingFactor(), VOICE_DUCK_FACTOR);
    release();
    assert.equal(getCurrentAudioDuckingFactor(), 1);
    assert.deepEqual(events, []);
    assert.deepEqual(factors, [1, VOICE_DUCK_FACTOR, 1]);
  } finally {
    unregisterOutput();
    unregisterLifecycle();
  }
});
