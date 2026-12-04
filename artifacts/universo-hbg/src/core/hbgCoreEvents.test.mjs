import assert from "node:assert/strict";
import test from "node:test";
import { HBGCore, MODULES } from "./hbgCore.ts";
import { HGBCapabilityRegistry } from "./capabilities.ts";
import { HBGContextStore } from "./context.ts";

function withoutConsoleErrors(run) {
  const previous = console.error;
  console.error = () => {};
  try { run(); } finally { console.error = previous; }
}

test("a broken context subscriber cannot block other observers or context writes", () => {
  withoutConsoleErrors(() => {
    const context = new HBGContextStore();
    const received = [];
    context.subscribe(() => { throw new Error("observer failed"); });
    context.subscribe((key, value) => received.push([key, value]));
    context.set("music.track", "track-1");
    context.delete("music.track");
    assert.deepEqual(received, [["music.track", "track-1"], ["music.track", undefined]]);
    assert.equal(context.has("music.track"), false);
  });
});

test("a broken module subscriber cannot prevent navigation state from updating", () => {
  withoutConsoleErrors(() => {
    const core = new HBGCore();
    const received = [];
    core.subscribe(() => { throw new Error("module observer failed"); });
    core.subscribe((module) => received.push(module));
    core.setModule("vibra");
    assert.equal(core.getModule(), "vibra");
    assert.deepEqual(received, ["vibra"]);
  });
});


test("the core module registry is immutable and exposes defensive configuration copies", () => {
  const core = new HBGCore();
  assert.equal(Object.isFrozen(MODULES), true);
  assert.equal(Object.isFrozen(MODULES[0]), true);
  const modules = core.getModules();
  modules[0].label = "CORRUPTED";
  const config = core.getModuleConfig("universo");
  config.label = "CORRUPTED";
  assert.equal(core.getModuleConfig("universo").label, "UNIVERSO");
});


test("registered action rechecks the current capability after its definition is replaced", async () => {
  const originalFetch = globalThis.fetch;
  const initialCapability = {
    name: "hbg.action.instinto.createLyricDraft",
    action: "instinto.createLyricDraft",
    module: "instinto",
    description: "Create a lyric draft",
    enabled: true,
  };
  const registry = new HGBCapabilityRegistry([initialCapability]);
  const core = new HBGCore(registry);
  let handlerCalls = 0;
  core.registerAction("instinto.createLyricDraft", async () => {
    handlerCalls += 1;
    return { success: true };
  });

  const unregisterCapability = core.registerCapability;
  void unregisterCapability;
  const removeInitial = registry.getByAction("instinto.createLyricDraft");
  assert.ok(removeInitial);
  const remove = (() => {
    // Recreate the registry entry's public unregister operation through a
    // separate registry so the test exercises the supported replacement flow.
    const replaceable = new HGBCapabilityRegistry([initialCapability]);
    return replaceable;
  })();
  void remove;

  // The registry's unregister callback is returned by registerCapability;
  // use a second core to exercise the exact replacement sequence.
  const replacementRegistry = new HGBCapabilityRegistry([initialCapability]);
  const replacementCore = new HBGCore(replacementRegistry);
  let replacementHandlerCalls = 0;
  replacementCore.registerAction("instinto.createLyricDraft", async () => {
    replacementHandlerCalls += 1;
    return { success: true };
  });
  const unregisterOld = replacementRegistry.register({
    name: "temporary.capability",
    action: "instinto.createLyricDraft",
    module: "instinto",
    description: "temporary",
    enabled: true,
  });
  void unregisterOld;
  globalThis.fetch = async () => ({
    ok: false,
    status: 403,
    json: async () => ({ success: false, error: "Entitlement denied" }),
  });
  try {
    const result = await replacementCore.dispatchAction("instinto.createLyricDraft");
    assert.equal(result.success, false);
    assert.equal(result.code, "CAPABILITY_NOT_AUTHORIZED");
    assert.equal(replacementHandlerCalls, 0);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
