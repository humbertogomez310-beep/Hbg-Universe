import assert from "node:assert/strict";
import test from "node:test";
import { HBG_MEMORY_SYNC_MAX_BYTES, mergeHBGMemorySyncEnvelopes, parseHBGMemorySyncEnvelope, sameHBGMemorySyncEnvelope } from "./syncMemory.ts";
const entry = (value, revision, updatedAt, writerId = "device-a", deleted = false) => ({
  ...(deleted ? {} : { value }), deleted, revision, updatedAt, writerId,
});
test("validates bounded versioned memory envelopes", () => {
  const parsed = parseHBGMemorySyncEnvelope({ version: 2, entries: { "core.mood": entry("enfocado", 1, 100) } });
  assert.ok(parsed);
  assert.equal(parsed.entries["core.mood"].value, "enfocado");
  assert.equal(parseHBGMemorySyncEnvelope({ version: 1, entries: {} }), null);
  assert.equal(parseHBGMemorySyncEnvelope({ version: 2, entries: { " ": entry("x", 1, 1) } }), null);
  assert.equal(parseHBGMemorySyncEnvelope({ version: 2, entries: Object.fromEntries([["__proto__", entry("x", 1, 1)]]) }), null);
  assert.equal(parseHBGMemorySyncEnvelope({ version: 2, entries: { x: entry("x", 0, 1) } }), null);
  assert.equal(parseHBGMemorySyncEnvelope({ version: 2, entries: { x: { deleted: false, revision: 1, updatedAt: 1, writerId: "a" } } }), null);
});
test("rejects oversized envelopes and more than 500 keys", () => {
  const many = Object.fromEntries(Array.from({ length: 501 }, (_, i) => ["k" + i, entry(i, 1, 1)]));
  assert.equal(parseHBGMemorySyncEnvelope({ version: 2, entries: many }), null);
  const huge = { version: 2, entries: { note: entry("x".repeat(HBG_MEMORY_SYNC_MAX_BYTES), 1, 1) } };
  assert.equal(parseHBGMemorySyncEnvelope(huge), null);
});
test("merges by revision, timestamp and writer ID while preserving tombstones", () => {
  const existing = parseHBGMemorySyncEnvelope({ version: 2, entries: {
    keep: entry("old", 1, 100, "device-a"), tie: entry("left", 2, 200, "device-a"), remove: entry("old value", 1, 100, "device-a"),
  } });
  const incoming = parseHBGMemorySyncEnvelope({ version: 2, entries: {
    keep: entry("new", 2, 110, "device-b"), tie: entry("right", 2, 200, "device-z"),
    remove: entry(undefined, 2, 120, "device-b", true), added: entry("new key", 1, 90, "device-b"),
  } });
  assert.ok(existing && incoming);
  const merged = mergeHBGMemorySyncEnvelopes(existing, incoming);
  assert.equal(merged.entries.keep.value, "new");
  assert.equal(merged.entries.tie.value, "right");
  assert.equal(merged.entries.remove.deleted, true);
  assert.equal(merged.entries.added.value, "new key");
  assert.equal(sameHBGMemorySyncEnvelope(merged, mergeHBGMemorySyncEnvelopes(incoming, existing)), true);
});
