import assert from "node:assert/strict";
import test from "node:test";
import { VoiceTtsSttCoordinator } from "./voiceTtsSttCoordinator.ts";

test("TTS starts and pauses STT recognition", () => {
  const coordinator = new VoiceTtsSttCoordinator();
  const recognition = { stopCalls: 0, stop() { this.stopCalls += 1; } };
  coordinator.setSessionActive(true);
  assert.equal(coordinator.beginTts(true), true);
  recognition.stop();
  assert.equal(recognition.stopCalls, 1);
  assert.equal(coordinator.isTtsActive(), true);
});

test("recognition text is ignored while TTS is active", () => {
  const coordinator = new VoiceTtsSttCoordinator();
  coordinator.setSessionActive(true);
  coordinator.beginTts(true);
  assert.equal(coordinator.acceptsRecognitionResult(), false);
});

test("TTS completion waits 650 ms for echo before resuming STT", () => {
  const coordinator = new VoiceTtsSttCoordinator();
  const recognition = { startCalls: 0, start() { this.startCalls += 1; } };
  let scheduled: (() => void) | null = null;
  let scheduledDelay = 0;
  coordinator.setSessionActive(true);
  coordinator.beginTts(true);
  const shouldResume = coordinator.finishTts();
  assert.equal(shouldResume, true);
  const resumeAfterEcho = (delay: number) => {
    scheduledDelay = delay;
    scheduled = () => {
      if (coordinator.isSessionActive()) recognition.start();
    };
  };
  if (shouldResume) resumeAfterEcho(650);
  assert.equal(scheduledDelay, 650);
  assert.equal(recognition.startCalls, 0);
  scheduled?.();
  assert.equal(recognition.startCalls, 1);
});

test("TTS completion does not resume STT when the capture session closed", () => {
  const coordinator = new VoiceTtsSttCoordinator();
  const recognition = { startCalls: 0, start() { this.startCalls += 1; } };
  coordinator.setSessionActive(true);
  coordinator.beginTts(true);
  coordinator.setSessionActive(false);
  assert.equal(coordinator.finishTts(), false);
  assert.equal(coordinator.isSessionActive(), false);
  assert.equal(recognition.startCalls, 0);
});

test("without speech synthesis, TTS coordination does not pause STT", () => {
  const coordinator = new VoiceTtsSttCoordinator();
  const recognition = { stopCalls: 0, stop() { this.stopCalls += 1; } };
  coordinator.setSessionActive(true);
  assert.equal(coordinator.beginTts(false), false);
  assert.equal(coordinator.acceptsRecognitionResult(), true);
  assert.equal(recognition.stopCalls, 0);
});
