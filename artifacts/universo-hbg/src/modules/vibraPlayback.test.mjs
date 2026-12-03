import assert from "node:assert/strict";
import test from "node:test";
import {
  chooseNextPlaybackCandidate,
  getNextPlaybackCandidates,
  selectNextPlaybackId,
  selectPreviousPlaybackId,
} from "./vibraPlayback.ts";

const ids = ["a", "b", "c"];

test("VIBRA advances sequentially and stops at the end when repeat is off", () => {
  assert.equal(selectNextPlaybackId(ids, "a", false, "off"), "b");
  assert.equal(selectNextPlaybackId(ids, "c", false, "off"), null);
});

test("VIBRA wraps the queue for repeat-all and repeats the current track for repeat-one", () => {
  assert.equal(selectNextPlaybackId(ids, "c", false, "all"), "a");
  assert.equal(selectNextPlaybackId(ids, "b", false, "one"), "b");
  assert.equal(selectPreviousPlaybackId(ids, "a", false, "all"), "c");
});

test("VIBRA shuffle avoids the current and recent tracks when alternatives exist", () => {
  assert.equal(selectNextPlaybackId(ids, "a", true, "off", ["a", "b"], () => 0), "c");
  assert.equal(selectNextPlaybackId(ids, "a", true, "off", ["a", "b", "c"], () => 0), "b");
  assert.equal(selectPreviousPlaybackId(ids, "c", true, "off", ["c"], () => 0), "a");
});

test("VIBRA handles empty queues and single-track repeat modes", () => {
  assert.equal(selectNextPlaybackId([], null, true, "all"), null);
  assert.equal(selectNextPlaybackId(["solo"], "solo", true, "off"), null);
  assert.equal(selectNextPlaybackId(["solo"], "solo", true, "all"), "solo");
  assert.equal(selectPreviousPlaybackId(["solo"], "solo", true, "off"), null);
  assert.equal(selectPreviousPlaybackId(["solo"], "solo", true, "one"), "solo");
  assert.equal(selectPreviousPlaybackId(["solo"], "solo", true, "all"), "solo");
});

test("normal queue can skip unreadable tracks without mutating the queue", () => {
  const failed = new Set(["b"]);
  assert.deepEqual(getNextPlaybackCandidates(ids, "a", "off", failed), ["c"]);
  assert.deepEqual(ids, ["a", "b", "c"]);
});

test("repeat-all candidate order wraps and excludes failed tracks", () => {
  assert.deepEqual(getNextPlaybackCandidates(ids, "c", "all", new Set(["a"])), ["b", "c"]);
  assert.deepEqual(getNextPlaybackCandidates(ids, null, "off", new Set(["a"])), ["b", "c"]);
});

test("failed-track candidate selection preserves order or shuffles fresh tracks", () => {
  assert.equal(chooseNextPlaybackCandidate(["b", "c"], false), "b");
  assert.equal(chooseNextPlaybackCandidate(["b", "c"], true, ["b"], () => 0), "c");
  assert.equal(chooseNextPlaybackCandidate([], true), null);
});
