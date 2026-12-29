import assert from "node:assert/strict";
import test from "node:test";
import { calculateTempoMatchRate, createEqualPowerCrossfadeCurves } from "./djMixEngine.ts";

test("BPM tempo matching handles small corrections and half/double-time readings", () => {
  assert.equal(calculateTempoMatchRate(120, 126), 0.952);
  assert.equal(calculateTempoMatchRate(120, 60), 1);
  assert.equal(calculateTempoMatchRate(120, 240), 1);
  assert.equal(calculateTempoMatchRate(120, 140), null);
  assert.equal(calculateTempoMatchRate(120, 128), null);
  assert.equal(calculateTempoMatchRate(120, 132, 0.12), 0.909);
  assert.equal(calculateTempoMatchRate(120, 100, 1), null, "maximum adjustment remains capped at 12%");
  assert.equal(calculateTempoMatchRate(undefined, 120), null);
  assert.equal(calculateTempoMatchRate(0, 120), null);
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
  paused = true;
  ended = false;
  playbackRate = 1;
  preservesPitch = false;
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

    assert.equal(await engine.prepareNext(new Blob(["track B"])), true);
    const outgoing = engine.activeAudio;
    const incoming = engine.incomingAudio;
    assert.equal(incoming.paused, true);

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

test("incoming DJ deck applies bounded BPM matching and resets on cancellation", async () => {
  const { VibraDjMixEngine } = await import("./djMixEngine.ts");
  const previousAudio = globalThis.Audio;
  globalThis.Audio = FakeAudioElement;
  const engine = new VibraDjMixEngine(new FakeAudioContext());
  try {
    assert.equal(await engine.loadActive(new Blob(["120 BPM"]), 0, true) !== null, true);
    assert.equal(await engine.prepareNext(new Blob(["126 BPM"])), true);
    assert.equal(engine.setIncomingTempoMatch(120, 126), 0.952);
    assert.equal(engine.incomingAudio.playbackRate, 0.952);
    assert.equal(engine.incomingAudio.preservesPitch, true);
    engine.clearPreparedNext();
    assert.equal(engine.incomingAudio.playbackRate, 1);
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

test("DJ mixer accepts public remote stream URLs for both active and incoming decks", async () => {
  const { VibraDjMixEngine } = await import("./djMixEngine.ts");
  const previousAudio = globalThis.Audio;
  globalThis.Audio = FakeAudioElement;
  const engine = new VibraDjMixEngine(new FakeAudioContext());
  try {
    const active = await engine.loadActive("https://api.audius.co/v1/tracks/remote-a/stream", 0, true);
    assert.ok(active);
    assert.equal(active.src, "https://api.audius.co/v1/tracks/remote-a/stream");
    assert.equal(active.crossOrigin, "anonymous");
    assert.equal(engine.activeDeck, "A");
    assert.equal(await engine.prepareNext("https://audio.jamendo.com/remote-b.mp3"), true);
    assert.equal(engine.incomingAudio.src, "https://audio.jamendo.com/remote-b.mp3");
    assert.equal(engine.incomingAudio.crossOrigin, "anonymous");
    assert.equal(engine.incomingAudio.paused, true);
  } finally {
    engine.destroy();
    globalThis.Audio = previousAudio;
  }
});

test("manual crossfader applies equal-power gains to active and incoming decks", async () => {
  const { VibraDjMixEngine } = await import("./djMixEngine.ts");
  const previousAudio = globalThis.Audio;
  globalThis.Audio = FakeAudioElement;
  const engine = new VibraDjMixEngine(new FakeAudioContext());
  try {
    const decks = engine["decks"];
    assert.equal(engine.setManualCrossfader(0), true);
    assert.equal(decks[0].gain.gain.value, 1);
    assert.equal(decks[1].gain.gain.value, 0);

    assert.equal(engine.setManualCrossfader(0.5), true);
    assert.ok(Math.abs(decks[0].gain.gain.value - Math.SQRT1_2) < 0.00001);
    assert.ok(Math.abs(decks[1].gain.gain.value - Math.SQRT1_2) < 0.00001);

    assert.equal(engine.setManualCrossfader(1), true);
    assert.ok(Math.abs(decks[0].gain.gain.value) < 0.00001);
    assert.equal(decks[1].gain.gain.value, 1);
    assert.equal(engine.setManualCrossfader(Number.NaN), true);
    assert.equal(decks[0].gain.gain.value, 1);
    assert.equal(decks[1].gain.gain.value, 0);
  } finally {
    engine.destroy();
    globalThis.Audio = previousAudio;
  }
});

test("manual two-deck blend starts incoming audio and promotes it safely", async () => {
  const { VibraDjMixEngine } = await import("./djMixEngine.ts");
  const previousAudio = globalThis.Audio;
  globalThis.Audio = FakeAudioElement;
  const engine = new VibraDjMixEngine(new FakeAudioContext());
  try {
    const active = await engine.loadActive(new Blob(["track A"]), 0, true);
    assert.ok(active);
    assert.equal(await engine.prepareNext(new Blob(["track B"])), true);
    const incoming = engine.incomingAudio;
    assert.equal(incoming.paused, true);
    assert.equal(await engine.startIncomingForManualBlend(), true);
    assert.equal(incoming.paused, false);
    assert.equal(engine.setManualCrossfader(0.5), true);

    assert.equal(engine.promoteIncomingDeck(), true);
    assert.equal(engine.activeDeck, "B");
    assert.equal(engine.activeAudio.paused, false);
    assert.equal(engine.incomingAudio.paused, true);
    assert.equal(engine.incomingAudio.src, "");
  } finally {
    engine.destroy();
    globalThis.Audio = previousAudio;
  }
});
