import assert from "node:assert/strict";
import test from "node:test";
import {
  EQ_BANDS,
  EQ_FREQUENCIES,
  equalizerValueToGainDb,
  getEqualizerFilterConfiguration,
  normalizeEqualizerValues,
} from "./audioEqualizer.ts";

test("VIBRA exposes ten ordered EQ bands with valid filter configurations", () => {
  assert.equal(EQ_BANDS.length, 10);
  assert.equal(EQ_FREQUENCIES.length, 10);
  assert.deepEqual([...EQ_FREQUENCIES], [...EQ_FREQUENCIES].sort((a, b) => a - b));

  const configurations = EQ_BANDS.map((_, index) => getEqualizerFilterConfiguration(index));
  assert.equal(configurations[0].type, "lowshelf");
  assert.equal(configurations[0].q, 0.7);
  assert.equal(configurations.at(-1).type, "highshelf");
  assert.equal(configurations.at(-1).q, 0.7);
  assert.ok(configurations.slice(1, -1).every((item) => item.type === "peaking" && item.q === 1));
  assert.deepEqual(configurations.map((item) => item.frequency), [...EQ_FREQUENCIES]);
});

test("equalizer gain maps the flat midpoint to 0 dB and clamps to ±12 dB", () => {
  assert.equal(equalizerValueToGainDb(50), 0);
  assert.equal(equalizerValueToGainDb(0), -12);
  assert.equal(equalizerValueToGainDb(100), 12);
  assert.equal(equalizerValueToGainDb(-50), -12);
  assert.equal(equalizerValueToGainDb(150), 12);
  assert.equal(equalizerValueToGainDb(Number.NaN), 0);
  assert.equal(equalizerValueToGainDb(Number.POSITIVE_INFINITY), 0);
});

test("equalizer preferences normalize missing, invalid and out-of-range bands safely", () => {
  assert.deepEqual(normalizeEqualizerValues({
    "60Hz": -10,
    "170Hz": 25,
    "310Hz": 110,
    "600Hz": Number.NaN,
    "1kHz": "75",
  }), {
    "60Hz": 0,
    "170Hz": 25,
    "310Hz": 100,
    "600Hz": 50,
    "1kHz": 50,
    "3kHz": 50,
    "6kHz": 50,
    "12kHz": 50,
    "14kHz": 50,
    "16kHz": 50,
  });
  assert.deepEqual(normalizeEqualizerValues(null), Object.fromEntries(EQ_BANDS.map((band) => [band, 50])));
  assert.deepEqual(normalizeEqualizerValues(["invalid"]), Object.fromEntries(EQ_BANDS.map((band) => [band, 50])));
});

test("equalizer filter configuration rejects invalid indexes", () => {
  assert.throws(() => getEqualizerFilterConfiguration(-1), RangeError);
  assert.throws(() => getEqualizerFilterConfiguration(10), RangeError);
  assert.throws(() => getEqualizerFilterConfiguration(1.5), RangeError);
});
