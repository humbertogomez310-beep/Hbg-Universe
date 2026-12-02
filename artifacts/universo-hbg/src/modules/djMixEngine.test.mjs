import assert from "node:assert/strict";
import test from "node:test";
import {
  createEqualPowerCrossfadeCurves,
  normalizeCrossfadeDurationMs,
  VibraDjMixEngine,
} from "./djMixEngine.ts";

class FakeAudioParam {
  value = 1;
  cancelScheduledValues() {}
  setValueAtTime(value) { this.value = value; }
  setValueCurveAtTime(curve) { this.value = curve[curve.length - 1]; }
  setTargetAtTime(value) { this.value = value; }
}

class FakeNode {
  gain = new FakeAudioParam();
  connections = [];
  connect(target) { this.connections.push(target); }
  disconnect() { this.connections = []; }
}

class FakeAudio {
  preload = "none";
  src = "";
  paused = true;
  readyState = 4;
  currentTime = 0;
  duration = 60;
  volume = 1;
  failLoad = false;
  failPlay = false;
  listeners = new Map();

  addEventListener(name, listener) {
    const listeners = this.listeners.get(name) ?? new Set();
    listeners.add(listener);
    this.listeners.set(name, listeners);
  }
  removeEventListener(name, listener) {
    this.listeners.get(name)?.delete(listener);
  }
  removeAttribute(name) {
    if (name === "src") this.src = "";
  }
  load() {
    if (this.failLoad) {
      for (const listener of this.listeners.get("error") ?? []) listener();
    }
  }
  async play() {
    if (this.failPlay) throw new Error("simulated play rejection");
    this.paused = false;
  }
  pause() {
    this.paused = true;
  }
}

class FakeAudioContext {
  currentTime = 10;
  destination = new FakeNode();
  gains = [];
  sources = [];
  createGain() {
    const gain = new FakeNode();
    this.gains.push(gain);
    return gain;
  }
  createMediaElementSource() {
    const source = new FakeNode();
    this.sources.push(source);
    return source;
  }
  async resume() {}
}

function createHarness() {
  const audio = [];
  const timers = [];
  const revoked = [];
  let objectUrlSequence = 0;
  const context = new FakeAudioContext();
  const engine = new VibraDjMixEngine(context, {
    audioFactory: () => {
      const element = new FakeAudio();
      audio.push(element);
      return element;
    },
    createObjectURL: () => `blob:track-${++objectUrlSequence}`,
    revokeObjectURL: (url) => revoked.push(url),
    setTimer: (callback, delayMs) => {
      const timer = { callback, delayMs, cleared: false };
      timers.push(timer);
      return timer;
    },
    clearTimer: (timer) => { timer.cleared = true; },
  });
  return { engine, audio, timers, revoked };
}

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

test("the existing VIBRA player and incoming deck share the same EQ output", () => {
  const context = new FakeAudioContext();
  const primaryAudio = new FakeAudio();
  const primarySource = new FakeNode();
  const eqInput = new FakeNode();
  const engine = new VibraDjMixEngine(context, {
    primaryAudio,
    primarySource,
    outputNode: eqInput,
    audioFactory: () => new FakeAudio(),
  });

  assert.equal(engine.activeAudio, primaryAudio);
  assert.equal(engine.audioElements[0], primaryAudio);
  assert.equal(context.sources.length, 1);
  assert.equal(primarySource.connections[0], context.gains[4]);
  assert.equal(context.sources[0].connections[0], context.gains[5]);
  assert.equal(context.gains[4].connections[0], context.gains[1]);
  assert.equal(context.gains[5].connections[0], context.gains[1]);
  assert.equal(context.gains[1].connections[0], eqInput);
  engine.destroy();
});

test("crossfade duration is clamped once and shared by audio scheduling and cleanup", async () => {
  assert.equal(normalizeCrossfadeDurationMs(60_000), 30_000);
  assert.equal(normalizeCrossfadeDurationMs(1), 500);
  assert.equal(normalizeCrossfadeDurationMs(Number.NaN), 8_000);

  const { engine, audio, timers } = createHarness();
  assert.equal(await engine.loadActive(new Blob(["current"])), true);
  assert.equal(await engine.prepareNext(new Blob(["next"])), true);
  assert.equal(await engine.crossfadeToNext(60_000), true);

  assert.equal(engine.activeAudio, audio[1]);
  assert.equal(engine.isTransitioning, true);
  assert.equal(timers.at(-1).delayMs, 30_000);

  timers.at(-1).callback();
  assert.equal(engine.isTransitioning, false);
  assert.equal(engine.activeAudio, audio[1]);
  assert.equal(audio[0].paused, true);
  assert.equal(audio[0].src, "");
  engine.destroy();
});

test("manual interruption cancels a transition and restores the outgoing deck", async () => {
  const { engine, audio, timers } = createHarness();
  await engine.loadActive(new Blob(["current"]));
  await audio[0].play();
  await engine.prepareNext(new Blob(["next"]));
  assert.equal(await engine.crossfadeToNext(8_000), true);

  assert.equal(engine.cancelTransition(false), true);
  assert.equal(engine.activeAudio, audio[0]);
  assert.equal(engine.isTransitioning, false);
  assert.equal(audio[0].paused, false);
  assert.equal(audio[1].paused, true);
  assert.equal(audio[1].src, "");
  assert.equal(timers.at(-1).cleared, true);
  engine.destroy();
});

test("a failed local deck load releases its object URL and leaves the current deck intact", async () => {
  const { engine, audio, revoked } = createHarness();
  await engine.loadActive(new Blob(["current"]));
  audio[1].failLoad = true;

  assert.equal(await engine.prepareNext(new Blob(["unreadable"])), false);
  assert.equal(engine.activeAudio, audio[0]);
  assert.equal(audio[1].src, "");
  assert.deepEqual(revoked, ["blob:track-2"]);
  engine.destroy();
});

test("a rejected incoming play does not switch the active deck", async () => {
  const { engine, audio } = createHarness();
  await engine.loadActive(new Blob(["current"]));
  await engine.prepareNext(new Blob(["next"]));
  audio[1].failPlay = true;

  assert.equal(await engine.crossfadeToNext(4_000), false);
  assert.equal(engine.activeAudio, audio[0]);
  assert.equal(engine.isTransitioning, false);
  assert.equal(audio[0].paused, true);
  engine.destroy();
});

test("destroy releases both decks and their local object URLs", async () => {
  const { engine, audio, revoked } = createHarness();
  await engine.loadActive(new Blob(["current"]));
  await engine.prepareNext(new Blob(["next"]));
  engine.destroy();

  assert.ok(audio.every((deck) => deck.paused));
  assert.deepEqual(revoked.sort(), ["blob:track-1", "blob:track-2"]);
  assert.equal(engine.isTransitioning, false);
});
