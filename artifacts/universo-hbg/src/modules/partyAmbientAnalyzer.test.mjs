import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { classifyAmbientLevel, normalizeAmbientEnergy, resolveAmbientEnergyDirection } from "./partyAmbientAnalyzer.ts";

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

test("ambient energy steers Auto DJ only when the user has not fixed a music direction", () => {
  assert.equal(resolveAmbientEnergyDirection("lively", false), "up");
  assert.equal(resolveAmbientEnergyDirection("loud", false), "up");
  assert.equal(resolveAmbientEnergyDirection("quiet", false), "steady");
  assert.equal(resolveAmbientEnergyDirection("normal", false), "steady");
  assert.equal(resolveAmbientEnergyDirection("loud", true), null);
});


test("VIBRA waits for Android to release the wake-word microphone before ambient capture", () => {
  const source = readFileSync(new URL("./vibra.tsx", import.meta.url), "utf8");
  assert.match(source, /acquireAmbientWakePause/);
  assert.match(source, /temporarily-paused/);
  assert.match(source, /No inicié el análisis para evitar conflictos entre capturas/);
  assert.match(source, /resumeVoiceWakeAfterAmbient/);
});
