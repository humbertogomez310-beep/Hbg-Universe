import assert from "node:assert/strict";
import test from "node:test";
import { buildContextBlock, getAIStatus } from "./aiLocalEngine.ts";
import { hbgCore } from "./hbgCore.ts";

test("local AI starts in idle state when the module is imported", () => {
  assert.equal(getAIStatus().state, "idle");
});

test("buildContextBlock returns a non-empty string when HBG context exists", () => {
  hbgCore.setContext("test.context", { ready: true });
  try {
    const contextBlock = buildContextBlock();
    assert.equal(typeof contextBlock, "string");
    assert.ok(contextBlock.trim().length > 0);
  } finally {
    hbgCore.deleteContext("test.context");
  }
});

test("buildContextBlock includes keys stored in HBG context", () => {
  hbgCore.setContext("test.key", "visible-in-context");
  try {
    assert.match(buildContextBlock(), /test\.key/);
  } finally {
    hbgCore.deleteContext("test.key");
  }
});
