import assert from "node:assert/strict";
import test from "node:test";
import { classifyAmbientLevel, normalizeAmbientEnergy } from "./partyAmbientAnalyzer.ts";

test("ambient meter classifies silence and progressively louder room energy", () => {
  assert.equal(classifyAmbientLevel(0), "quiet");
  assert.equal(classifyAmbientLevel(0.001), "quiet");
  assert.equal(classifyAmbientLevel(0.015), "normal");
  assert.equal(classifyAmbientLevel(0.03), "lively");
  assert.equal(classifyAmbientLevel(0.09), "loud");
});

test("ambient energy is bounded and ignores invalid samples", () => {
  assert.equal(normalizeAmbientEnergy(-1), 0);
  assert.equal(normalizeAmbientEnergy(Number.NaN), 0);
  assert.ok(normalizeAmbientEnergy(0.001) >= 0);
  assert.ok(normalizeAmbientEnergy(0.5) <= 1);
});
