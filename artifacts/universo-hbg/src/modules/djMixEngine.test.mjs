import assert from "node:assert/strict";
import test from "node:test";
import { calculatePitchPreservingTempoRate, createEqualPowerCrossfadeCurves } from "./djMixEngine.ts";


test("tempo matching requires confident BPM metadata and stays within a conservative range", () => {
  const options = {
    outgoingBpm: 120,
    incomingBpm: 114,
    outgoingConfidence: 0.9,
    incomingConfidence: 0.85,
  };
  assert.equal(calculatePitchPreservingTempoRate(options), 1.0526);
  assert.equal(calculatePitchPreservingTempoRate({ ...options, incomingBpm: 108 }), 1);
  assert.equal(calculatePitchPreservingTempoRate({ ...options, incomingConfidence: 0.2 }), 1);
  assert.equal(calculatePitchPreservingTempoRate({ ...options, outgoingBpm: undefined }), 1);
});

test("tempo adjustment safely falls back to normal speed when pitch preservation is unavailable", async () => {
  const { VibraDjMixEngine } = await import("./djMixEngine.ts");
  const previousAudio = globalThis.Audio;
  globalThis.Audio = FakeAudioElement;
  const engine = new VibraDjMixEngine(new FakeAudioContext());
  try {
    const active = await engine.loadActive(new Blob(["outgoing"]), 0, true);
    assert.ok(active);
    const incoming = engine.incomingAudio;
    delete incoming.preservesPitch;
    assert.equal(await engine.prepareNext(new Blob(["incoming"]), {
      outgoingBpm: 120,
      incomingBpm: 116,
      outgoingConfidence: 0.9,
      incomingConfidence: 0.9,
    }), true);
    assert.equal(incoming.playbackRate, 1);
    assert.equal("preservesPitch" in incoming, false);
  } finally {
    engine.destroy();
    globalThis.Audio = previousAudio;
  }
});

test("two-deck crossfade starts and ends on the correct deck", () => {
  const { outgoing, incoming } = createEqualPowerCrossfadeCurves(5);
  assert.equal(outgoing[0], 1);
  assert.equal(incoming[0], 0);
  assert.ok(outgoing[4] < 0.000001);
  assert.equal(incoming[4], 1);
});

test("equal-power crossfade maintains approximately constant combined power", () => {
  const { outgoing, incoming } = createEqualPowerCrossfadeCurves(128);
  for (let index = 0; index < outgoing.length; index += 1) {
    const power = outgoing[index] ** 2 + incoming[index] ** 2;
    assert.ok(Math.abs(power - 1) < 0.00001);
  }
});

test("crossfade curve supports a bounded minimum number of steps", () => {
  const curves = createEqualPowerCrossfadeCurves(0);
  assert.equal(curves.outgoing.length, 2);
  assert.equal(curves.incoming.length, 2);
});

class FakeAudioParam {
  value = 1;
  cancelScheduledValues() {}
  setValueAtTime(value) { this.value = value; }
  setTargetAtTime(value) { this.value = value; }
  setValueCurveAtTime(curve) { this.value = curve[curve.length - 1]; }
}

class FakeGainNode {
  gain = new FakeAudioParam();
  connect() {}
  disconnect() {}
}

class FakeAudioElement {
  static holdLoad = false;
  preload = "none";
  src = "";
  currentTime = 0;
  duration = 60;
  playbackRate = 1;
  preservesPitch = false;
  paused = true;
  ended = false;
  listeners = new Map();
  addEventListener(name, callback) {
    const list = this.listeners.get(name) ?? new Set();
    list.add(callback);
    this.listeners.set(name, list);
  }
  removeEventListener(name, callback) {
    this.listeners.get(name)?.delete(callback);
  }
  dispatch(name) {
    for (const callback of this.listeners.get(name) ?? []) callback();
  }
  load() {
    if (this.src && !FakeAudioElement.holdLoad) queueMicrotask(() => this.dispatch("canplay"));
  }
  async play() {
    this.paused = false;
    this.ended = false;
    this.dispatch("play");
  }
  pause() {
    if (!this.paused) {
      this.paused = true;
      this.dispatch("pause");
    }
  }
  removeAttribute(name) {
    if (name === "src") this.src = "";
  }
}

class FakeAudioContext {
  currentTime = 0;
  state = "running";
  destination = {};
  createGain() { return new FakeGainNode(); }
  createMediaElementSource() { return { connect() {}, disconnect() {} }; }
  async resume() { this.state = "running"; }
}

test("two-deck engine preloads and crossfades without pausing the outgoing track", async () => {
  const { VibraDjMixEngine } = await import("./djMixEngine.ts");
  const previousAudio = globalThis.Audio;
  globalThis.Audio = FakeAudioElement;
  const engine = new VibraDjMixEngine(new FakeAudioContext());
  try {
    const active = await engine.loadActive(new Blob(["track A"]), 0, true);
    assert.ok(active);
    assert.equal(engine.activeDeck, "A");
    assert.equal(active.paused, false);

    assert.equal(await engine.prepareNext(new Blob(["track B"]), {
      outgoingBpm: 120,
      incomingBpm: 114,
      outgoingConfidence: 0.9,
      incomingConfidence: 0.9,
    }), true);
    const outgoing = engine.activeAudio;
    const incoming = engine.incomingAudio;
    assert.equal(incoming.paused, true);
    assert.equal(incoming.preservesPitch, true);
    assert.equal(incoming.playbackRate, 1.0526);

    assert.equal(await engine.crossfadeToNext(500), true);
    assert.equal(engine.activeDeck, "B");
    assert.equal(outgoing.paused, false);
    assert.equal(incoming.paused, false);
    assert.equal(engine.isTransitioning, true);

    await new Promise((resolve) => setTimeout(resolve, 560));
    assert.equal(outgoing.paused, true);
    assert.equal(incoming.paused, false);
    assert.equal(engine.isTransitioning, false);
  } finally {
    engine.destroy();
    globalThis.Audio = previousAudio;
  }
});

test("manual load and pause cancel an incoming deck and preserve one active transport", async () => {
  const { VibraDjMixEngine } = await import("./djMixEngine.ts");
  const previousAudio = globalThis.Audio;
  globalThis.Audio = FakeAudioElement;
  const engine = new VibraDjMixEngine(new FakeAudioContext());
  try {
    const first = await engine.loadActive(new Blob(["first"]), 0, true);
    assert.ok(first);
    assert.equal(await engine.prepareNext(new Blob(["next"])), true);
    engine.pauseAll();
    assert.equal(engine.activeAudio.paused, true);
    assert.equal(engine.incomingAudio.src, "");

    const replacement = await engine.loadActive(new Blob(["replacement"]), 0, true);
    assert.ok(replacement);
    assert.equal(engine.activeAudio.paused, false);
    assert.equal(engine.incomingAudio.src, "");
  } finally {
    engine.destroy();
    globalThis.Audio = previousAudio;
  }
});


test("cancelling a pending preload resolves it and leaves the active deck untouched", async () => {
  const { VibraDjMixEngine } = await import("./djMixEngine.ts");
  const previousAudio = globalThis.Audio;
  globalThis.Audio = FakeAudioElement;
  const engine = new VibraDjMixEngine(new FakeAudioContext());
  try {
    const active = await engine.loadActive(new Blob(["playing"]), 0, true);
    assert.ok(active);
    const pending = engine.prepareNext(new Blob(["cancel me"]));
    engine.clearPreparedNext();
    assert.equal(await pending, false);
    assert.equal(engine.activeAudio.paused, false);
    assert.equal(engine.incomingAudio.src, "");
  } finally {
    engine.destroy();
    globalThis.Audio = previousAudio;
  }
});

test("cancelling a pending active-deck load settles it without starting playback", async () => {
  const { VibraDjMixEngine } = await import("./djMixEngine.ts");
  const previousAudio = globalThis.Audio;
  globalThis.Audio = FakeAudioElement;
  FakeAudioElement.holdLoad = true;
  const engine = new VibraDjMixEngine(new FakeAudioContext());
  try {
    const pending = engine.loadActive(new Blob(["cancel this load"]), 0, true);
    assert.equal(engine.cancelPendingActiveLoad(), true);
    assert.equal(await pending, null);
    assert.equal(engine.activeAudio.src, "");
    assert.equal(engine.activeAudio.paused, true);
    assert.equal(engine.cancelPendingActiveLoad(), false);
  } finally {
    engine.destroy();
    FakeAudioElement.holdLoad = false;
    globalThis.Audio = previousAudio;
  }
});
