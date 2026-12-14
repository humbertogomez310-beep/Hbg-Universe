import assert from "node:assert/strict";
import test from "node:test";
import { getCapabilitiesAsTools } from "./capabilitiesAsTools.ts";
import { hbgCore, type HBGModuleCapability } from "./hbgCore.ts";

function registerTemporaryCapability(
  overrides: Partial<HBGModuleCapability> & Pick<HBGModuleCapability, "action">,
): () => void {
  return hbgCore.registerCapability({
    name: overrides.name ?? `test capability ${overrides.action}`,
    action: overrides.action,
    module: overrides.module ?? "universo",
    description: overrides.description ?? `Temporary test capability: ${overrides.action}`,
    enabled: overrides.enabled ?? true,
    ...(overrides.requiredPermission
      ? { requiredPermission: overrides.requiredPermission }
      : {}),
    ...(overrides.requiresUserAuth !== undefined
      ? { requiresUserAuth: overrides.requiresUserAuth }
      : {}),
  });
}

test("returns an array of AITool entries with non-empty names and descriptions", () => {
  const tools = getCapabilitiesAsTools();
  assert.ok(Array.isArray(tools));
  assert.ok(tools.length > 0);
  for (const tool of tools) {
    assert.equal(typeof tool.name, "string");
    assert.ok(tool.name.trim().length > 0);
    assert.equal(typeof tool.description, "string");
    assert.ok(tool.description.trim().length > 0);
    assert.deepEqual(tool.parameters, { type: "object", properties: {} });
  }
});

test("excludes a temporarily registered capability when enabled is false", () => {
  const cleanup = registerTemporaryCapability({
    action: "test.capabilities.disabled",
    enabled: false,
  });
  try {
    assert.ok(!getCapabilitiesAsTools().some(
      (tool) => tool.name === "test.capabilities.disabled",
    ));
  } finally {
    cleanup();
  }
});

test("permittedOnly excludes capabilities requiring DEVELOP permission", () => {
  const cleanup = registerTemporaryCapability({
    action: "test.capabilities.develop",
    requiredPermission: "DEVELOP",
  });
  try {
    assert.ok(getCapabilitiesAsTools({ permittedOnly: false }).some(
      (tool) => tool.name === "test.capabilities.develop",
    ));
    assert.ok(!getCapabilitiesAsTools({ permittedOnly: true }).some(
      (tool) => tool.name === "test.capabilities.develop",
    ));
  } finally {
    cleanup();
  }
});

test("permittedOnly excludes capabilities requiring user authentication", () => {
  const cleanup = registerTemporaryCapability({
    action: "test.capabilities.user-auth",
    requiresUserAuth: true,
  });
  try {
    assert.ok(getCapabilitiesAsTools({ permittedOnly: false }).some(
      (tool) => tool.name === "test.capabilities.user-auth",
    ));
    assert.ok(!getCapabilitiesAsTools({ permittedOnly: true }).some(
      (tool) => tool.name === "test.capabilities.user-auth",
    ));
  } finally {
    cleanup();
  }
});

test("both modes return the 19 baseline capabilities after temporary cleanup", () => {
  assert.equal(getCapabilitiesAsTools({ permittedOnly: false }).length, 19);
  assert.equal(getCapabilitiesAsTools({ permittedOnly: true }).length, 19);
});
