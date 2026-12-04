import { resolveAudioImportMimeType } from "./vibraDB.ts";
import assert from "node:assert/strict";
import test from "node:test";
import { getAudioDuration } from "./vibraDB.ts";

class FakeAudio {
  preload = "none";
  src = "";
  duration = 123;
  readyState = 0;
  paused = false;
  oncanplay = null;
  onerror = null;
  loadAction = "ready";
  load() {
    if (this.loadAction === "ready") queueMicrotask(() => this.oncanplay?.());
    if (this.loadAction === "error") queueMicrotask(() => this.onerror?.());
  }
  pause() { this.paused = true; }
  removeAttribute(name) { if (name === "src") this.src = ""; }
}

function createHarness(loadAction = "ready", duration = 123) {
  const audio = new FakeAudio();
  audio.loadAction = loadAction;
  audio.duration = duration;
  const revoked = [];
  const timers = [];
  const cleared = [];
  const options = {
    createAudio: () => audio,
    createObjectURL: () => "blob:test-audio",
    revokeObjectURL: (url) => revoked.push(url),
    setTimer: (callback, delayMs) => {
      const timer = { callback, delayMs };
      timers.push(timer);
      return timer;
    },
    clearTimer: (timer) => cleared.push(timer),
  };
  return { audio, revoked, timers, cleared, options };
}

test("audio metadata probe returns duration after canplay and releases resources", async () => {
  const h = createHarness();
  assert.equal(await getAudioDuration(new Blob(["audio"]), h.options), 123);
  assert.equal(h.audio.paused, true);
  assert.equal(h.audio.src, "");
  assert.deepEqual(h.revoked, ["blob:test-audio"]);
  assert.equal(h.cleared.length, 1);
});

test("unsupported audio codec returns zero and releases resources", async () => {
  const h = createHarness("error");
  assert.equal(await getAudioDuration(new Blob(["broken"]), h.options), 0);
  assert.equal(h.audio.paused, true);
  assert.equal(h.audio.src, "");
  assert.deepEqual(h.revoked, ["blob:test-audio"]);
});

test("audio probe timeout is bounded and cleans up the media element", async () => {
  const h = createHarness("never");
  const result = getAudioDuration(new Blob(["unknown"]), { ...h.options, timeoutMs: 900 });
  assert.equal(h.timers[0].delayMs, 900);
  h.timers[0].callback();
  assert.equal(await result, 0);
  assert.equal(h.audio.paused, true);
  assert.equal(h.audio.src, "");
  assert.deepEqual(h.revoked, ["blob:test-audio"]);
});

test("non-finite or zero duration is rejected", async () => {
  const h = createHarness("ready", Number.NaN);
  assert.equal(await getAudioDuration(new Blob(["no duration"]), h.options), 0);
});

test("audio import MIME resolver accepts MP4 containers but rejects unsupported video", () => {
  assert.equal(resolveAudioImportMimeType("concert.mp4", "video/mp4"), "audio/mp4");
  assert.equal(resolveAudioImportMimeType("concert.mp4", "application/octet-stream"), "audio/mp4");
  assert.equal(resolveAudioImportMimeType("track.mp4", ""), "audio/mp4");
  assert.equal(resolveAudioImportMimeType("track.m4a", ""), "audio/x-m4a");
  assert.equal(resolveAudioImportMimeType("track.mp3", ""), "audio/mpeg");
  assert.equal(resolveAudioImportMimeType("clip.webm", "video/webm"), null);
});
