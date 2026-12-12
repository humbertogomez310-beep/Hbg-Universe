import assert from "node:assert/strict";
import test from "node:test";
import {
  createEqualPowerCrossfadeCurves,
  normalizeCrossfadeDurationMs,
  VibraDjMixEngine,
} from "./vibraDjIndependentEngine.ts";

class FakeAudioParam {
  value = 1;
  cancelScheduledValues() {}
  setValueAtTime(value) { this.value = value; }
  setValueCurveAtTime(curve) { this.value = curve[curve.length - 1]; }
  setTargetAtTime(value) { this.value = value; }
}
class FakeNode {
  gain = new FakeAudioParam();
  frequency = { value: 0 };
  Q = { value: 0 };
  type = "peaking";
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
  listeners = new Map();
  addEventListener(name, listener) {
    const listeners = this.listeners.get(name) ?? new Set();
    listeners.add(listener);
    this.listeners.set(name, listeners);
  }
  removeEventListener(name, listener) { this.listeners.get(name)?.delete(listener); }
  removeAttribute(name) { if (name === "src") this.src = ""; }
  load() {}
  async play() { this.paused = false; }
  pause() { this.paused = true; }
}
class FakeAudioContext {
  currentTime = 10;
  destination = new FakeNode();
  gains = [];
  filters = [];
  sources = [];
  createGain() { const node = new FakeNode(); this.gains.push(node); return node; }
  createBiquadFilter() { const node = new FakeNode(); this.filters.push(node); return node; }
  createMediaElementSource(audio) { const node = new FakeNode(); node.audio = audio; this.sources.push(node); return node; }
  async resume() {}
}
function createHarness() {
  const audio = [];
  const timers = [];
  const revoked = [];
  let sequence = 0;
  const context = new FakeAudioContext();
  const engine = new VibraDjMixEngine(context, {
    audioFactory: () => { const element = new FakeAudio(); audio.push(element); return element; },
    createObjectURL: () => `blob:dj-track-${++sequence}`,
    revokeObjectURL: (url) => revoked.push(url),
    setTimer: (callback, delayMs) => {
      const timer = { callback, delayMs, cleared: false };
      timers.push(timer);
      return timer;
    },
    clearTimer: (timer) => { timer.cleared = true; },
  });
  return { engine, audio, timers, revoked, context };
}

test("crossfade curves start and end on the correct decks", () => {
  const { outgoing, incoming } = createEqualPowerCrossfadeCurves(5);
  assert.equal(outgoing[0], 1);
  assert.equal(incoming[0], 0);
  assert.ok(outgoing[4] < 0.000001);
  assert.equal(incoming[4], 1);
});

test("equal-power curves keep combined power approximately constant", () => {
  const { outgoing, incoming } = createEqualPowerCrossfadeCurves(128);
  for (let index = 0; index < outgoing.length; index += 1) {
    assert.ok(Math.abs(outgoing[index] ** 2 + incoming[index] ** 2 - 1) < 0.00001);
  }
});

test("curve generation and duration normalization handle invalid values", () => {
  assert.equal(createEqualPowerCrossfadeCurves(Number.NaN).outgoing.length, 128);
  assert.equal(normalizeCrossfadeDurationMs(1), 500);
  assert.equal(normalizeCrossfadeDurationMs(60_000), 30_000);
  assert.equal(normalizeCrossfadeDurationMs(Number.NaN), 8_000);
});

test("DJ engine owns two independent audio elements and separate output nodes", () => {
  const { engine, audio, context } = createHarness();
  assert.equal(audio.length, 2);
  assert.notEqual(audio[0], audio[1]);
  assert.equal(engine.activeAudio, audio[0]);
  assert.equal(engine.activeDeck, "A");
  assert.equal(engine.incomingDeck, "B");
  assert.equal(context.sources.length, 2);
  assert.equal(context.sources[0].audio, audio[0]);
  assert.equal(context.sources[1].audio, audio[1]);
  assert.equal(context.filters.length, 20);
  assert.equal(context.sources[0].connections[0], context.filters[0]);
  assert.equal(context.sources[1].connections[0], context.filters[10]);
  assert.equal(context.filters[9].connections[0], context.gains[4]);
  assert.equal(context.filters[19].connections[0], context.gains[5]);
  assert.equal(context.gains[4].connections[0], context.gains[1]);
  assert.equal(context.gains[5].connections[0], context.gains[1]);
  engine.setEqualizer([100, 50, 50, 50, 50, 50, 50, 50, 50, 0]);
  assert.equal(context.filters[0].gain.value, 12);
  assert.equal(context.filters[10].gain.value, 12);
  assert.equal(context.filters[9].gain.value, -12);
  assert.equal(context.filters[19].gain.value, -12);
  engine.destroy();
});

test("prepared next track crossfades and cleanup uses the effective duration", async () => {
  const { engine, audio, timers } = createHarness();
  assert.equal(await engine.loadActive(new Blob(["current"])), true);
  assert.equal(await engine.prepareNext(new Blob(["next"])), true);
  assert.equal(await engine.crossfadeToNext(60_000), true);
  assert.equal(engine.activeAudio, audio[1]);
  assert.equal(engine.activeDeck, "B");
  assert.equal(engine.isTransitioning, true);
  assert.equal(timers.at(-1).delayMs, 30_000);
  timers.at(-1).callback();
  assert.equal(engine.isTransitioning, false);
  assert.equal(audio[0].paused, true);
  assert.equal(audio[0].src, "");
  assert.equal(engine.activeAudio, audio[1]);
  engine.destroy();
});

test("manual cancellation restores the outgoing deck and releases the incoming deck", async () => {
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

test("failed deck load releases its object URL without changing the active deck", async () => {
  const { engine, audio, revoked } = createHarness();
  await engine.loadActive(new Blob(["current"]));
  audio[1].load = () => {
    for (const listener of audio[1].listeners.get("error") ?? []) listener();
  };
  assert.equal(await engine.prepareNext(new Blob(["broken"])), false);
  assert.equal(engine.activeAudio, audio[0]);
  assert.equal(audio[1].src, "");
  assert.deepEqual(revoked, ["blob:dj-track-2"]);
  engine.destroy();
});

test("failed active-track replacement preserves the currently playing deck", async () => {
  const { engine, audio, revoked } = createHarness();
  assert.equal(await engine.loadActive(new Blob(["current"])), true);
  await audio[0].play();
  audio[1].load = () => {
    for (const listener of audio[1].listeners.get("error") ?? []) listener();
  };

  assert.equal(await engine.loadActive(new Blob(["unsupported"])), false);
  assert.equal(engine.activeDeck, "A");
  assert.equal(engine.activeAudio, audio[0]);
  assert.equal(audio[0].paused, false);
  assert.equal(audio[0].src, "blob:dj-track-1");
  assert.deepEqual(revoked, ["blob:dj-track-2"]);
  engine.destroy();
});

test("successful active-track replacement swaps decks only after preparation", async () => {
  const { engine, audio, revoked } = createHarness();
  assert.equal(await engine.loadActive(new Blob(["current"])), true);
  await audio[0].play();

  assert.equal(await engine.loadActive(new Blob(["replacement"])), true);
  assert.equal(engine.activeDeck, "B");
  assert.equal(engine.activeAudio, audio[1]);
  assert.equal(audio[1].paused, true);
  assert.equal(audio[0].paused, true);
  assert.equal(audio[0].src, "");
  assert.deepEqual(revoked, ["blob:dj-track-1"]);
  engine.destroy();
});

test("a failed incoming play does not switch the active deck", async () => {
  const { engine, audio } = createHarness();
  await engine.loadActive(new Blob(["current"]));
  await engine.prepareNext(new Blob(["next"]));
  audio[1].play = async () => { throw new Error("simulated play rejection"); };
  assert.equal(await engine.crossfadeToNext(4_000), false);
  assert.equal(engine.activeAudio, audio[0]);
  assert.equal(engine.isTransitioning, false);
  engine.destroy();
});

test("destroy releases both decks and their local object URLs", async () => {
  const { engine, audio, revoked } = createHarness();
  await engine.loadActive(new Blob(["current"]));
  await engine.prepareNext(new Blob(["next"]));
  engine.destroy();
  assert.ok(audio.every((deck) => deck.paused));
  assert.deepEqual(revoked.sort(), ["blob:dj-track-1", "blob:dj-track-2"]);
  assert.equal(engine.isTransitioning, false);
});


test("DJ recovery only skips after playback has actually started", async () => {
  const { shouldRecoverDjPlaybackError } = await import("./vibraDjIndependentEngine.ts");
  assert.equal(shouldRecoverDjPlaybackError(false, 0), false);
  assert.equal(shouldRecoverDjPlaybackError(false, 0.1), false);
  assert.equal(shouldRecoverDjPlaybackError(false, 0.26), true);
  assert.equal(shouldRecoverDjPlaybackError(true, 0), true);
  assert.equal(shouldRecoverDjPlaybackError(false, Number.NaN), false);
});


test("independent DJ engine instances never share audio elements or deck ownership", () => {
  const first = createHarness();
  const second = createHarness();
  assert.equal(first.audio.length, 2);
  assert.equal(second.audio.length, 2);
  for (const firstDeck of first.audio) {
    for (const secondDeck of second.audio) {
      assert.notEqual(firstDeck, secondDeck);
    }
  }
  first.engine.destroy();
  second.engine.destroy();
});
