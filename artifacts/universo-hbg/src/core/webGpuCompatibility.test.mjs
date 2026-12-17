import assert from "node:assert/strict";
import test from "node:test";
import {
  checkWebGpuCompatibility,
  evaluateWebGpuAdapter,
  isSmolLM2ExperimentalEnabled,
  LLAMA_MIN_WORKGROUP_STORAGE_BYTES,
  SMOLLM2_MIN_WORKGROUP_STORAGE_BYTES,
} from "./webGpuCompatibility.ts";

test("WebGPU gate rejects a 16 KB workgroup limit and marks SmolLM2 experimental eligible", () => {
  const result = evaluateWebGpuAdapter({
    limits: { maxComputeWorkgroupStorageSize: SMOLLM2_MIN_WORKGROUP_STORAGE_BYTES },
  });
  assert.equal(result.supported, false);
  assert.equal(result.code, "workgroup-limit-too-low");
  assert.equal(result.experimentalSmolLM2Eligible, true);
  assert.match(result.message, /32 KB/);
});

test("WebGPU gate accepts a 32 KB workgroup limit for Llama 3.2 1B", () => {
  const result = evaluateWebGpuAdapter({
    limits: { maxComputeWorkgroupStorageSize: LLAMA_MIN_WORKGROUP_STORAGE_BYTES },
  });
  assert.equal(result.supported, true);
  assert.equal(result.experimentalSmolLM2Eligible, false);
  assert.match(result.message, /Llama 3\.2 1B/);
});

test("WebGPU gate reports absence of navigator.gpu in Spanish", async () => {
  const result = await checkWebGpuCompatibility(undefined);
  assert.equal(result.supported, false);
  assert.equal(result.code, "webgpu-unavailable");
  assert.equal(result.message, "WebGPU no disponible. Este navegador o dispositivo no permite IA local.");
});

test("WebGPU gate reports requestAdapter null as incompatible GPU", async () => {
  const result = await checkWebGpuCompatibility({ requestAdapter: async () => null });
  assert.equal(result.supported, false);
  assert.equal(result.code, "gpu-incompatible");
  assert.match(result.message, /GPU no compatible/);
});

test("WebGPU gate rejects limits below 16 KB", () => {
  const result = evaluateWebGpuAdapter({
    limits: { maxComputeWorkgroupStorageSize: SMOLLM2_MIN_WORKGROUP_STORAGE_BYTES - 1 },
  });
  assert.equal(result.supported, false);
  assert.equal(result.experimentalSmolLM2Eligible, false);
});

test("SmolLM2 experimental flag accepts env flag exactly set to 1", () => {
  assert.equal(isSmolLM2ExperimentalEnabled("1", ""), true);
  assert.equal(isSmolLM2ExperimentalEnabled("true", ""), false);
});

test("SmolLM2 experimental flag accepts testSmolLM2=1 query parameter only", () => {
  assert.equal(isSmolLM2ExperimentalEnabled(undefined, "?testSmolLM2=1"), true);
  assert.equal(isSmolLM2ExperimentalEnabled(undefined, "?testSmolLM2=0"), false);
  assert.equal(isSmolLM2ExperimentalEnabled(undefined, "?other=1"), false);
});
