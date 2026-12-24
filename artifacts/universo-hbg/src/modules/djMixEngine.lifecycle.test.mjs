import assert from "node:assert/strict";
import test from "node:test";
import { VibraDjMixEngine } from "./djMixEngine.ts";

class MockAudioParam {
  value = 1;
  events = [];
  cancelScheduledValues(time) { this.events.push(["cancel", time]); }
  setValueAtTime(value, time) { this.value = value; this.events.push(["set", value, time]); }
  setValueCurveAtTime(curve, time, duration) { this.events.push(["curve", curve.length, time, duration]); }
  setTargetAtTime(value, time, constant) { this.value = value; this.events.push(["target", value, time, constant]); }
}

class MockNode {
  constructor() { this.gain = new MockAudioParam(); this.connections = []; }
  connect(node) { this.connections.push(node); return node; }
  disconnect() { this.connections = []; }
}

class MockMediaElementAudioSourceNode extends MockNode {}

class MockAudio {
  constructor() {
    this.paused = true;
    this.currentTime = 0;
    this.duration = 100;
    this.preload = "";
    this.listeners = new Map();
    this.src = "";
  }
  addEventListener(name, callback) {
    const callbacks = this.listeners.get(name) ?? new Set();
    callbacks.add(callback);
    this.listeners.set(name, callbacks);
  }
  removeEventListener(name, callback) { this.listeners.get(name)?.delete(callback); }
  dispatch(name) {
    for (const callback of [...(this.listeners.get(name) ?? [])]) callback();
  }
  load() { queueMicrotask(() => this.dispatch("canplay")); }
  async play() { this.paused = false; }
  pause() { this.paused = true; }
  removeAttribute(name) { if (name === "src") this.src = ""; }
}

class MockAudioContext {
  currentTime = 12;
  destination = {};
  async resume() {}
  createGain() { return new MockNode(); }
  createMediaElementSource() { return new MockMediaElementAudioSourceNode(); }
}

test("DJ engine loads two decks, crossfades, cleans the outgoing deck, and ducks voice interaction", async () => {
  const originalAudio = globalThis.Audio;
  const originalCreateObjectURL = URL.createObjectURL;
  const originalRevokeObjectURL = URL.revokeObjectURL;
  let urlSequence = 0;
  globalThis.Audio = MockAudio;
  URL.createObjectURL = () => `blob:mock-${++urlSequence}`;
  URL.revokeObjectURL = () => {};

  const engine = new VibraDjMixEngine(new MockAudioContext());
  try {
    assert.equal(await engine.loadInitial(new Blob(["track-a"]), 10), true);
    assert.equal(engine.activeDeck, "A");
    assert.equal(engine.activeAudio.currentTime, 10);

    engine.setInteractionActive(true);
    assert.ok(engine.musicBus.gain.events.some((event) => event[0] === "target" && event[1] === 0.55));
    engine.setInteractionActive(false);
    assert.ok(engine.musicBus.gain.events.some((event) => event[0] === "target" && event[1] === 1));

    assert.equal(await engine.prepareNext(new Blob(["track-b"])), true);
    assert.equal(engine.incomingDeck, "B");
    assert.equal(await engine.crossfadeToNext(500), true);
    assert.equal(engine.activeDeck, "B");
    assert.equal(engine.activeAudio.paused, false);
    assert.equal(engine.isTransitioning, true);

    await new Promise((resolve) => setTimeout(resolve, 550));
    assert.equal(engine.isTransitioning, false);
    assert.equal(engine.incomingAudio.paused, true);
    assert.equal(engine.incomingAudio.src, "");
    assert.equal(engine.activeAudio.paused, false);
  } finally {
    engine.destroy();
    globalThis.Audio = originalAudio;
    URL.createObjectURL = originalCreateObjectURL;
    URL.revokeObjectURL = originalRevokeObjectURL;
  }
});
