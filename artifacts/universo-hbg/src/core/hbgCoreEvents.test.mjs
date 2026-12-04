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


test("queued action rechecks the current capability when its handler registers", async () => {
  const originalFetch = globalThis.fetch;
  const initialCapability = {
    name: "hbg.action.instinto.createLyricDraft",
    action: "instinto.createLyricDraft",
    module: "instinto",
    description: "Create a lyric draft",
    enabled: true,
  };
  const registry = new HGBCapabilityRegistry([]);
  const core = new HBGCore(registry);
  const unregisterInitial = core.registerCapability(initialCapability);
  let handlerCalls = 0;

  const pending = core.dispatchAction("instinto.createLyricDraft", undefined, { timeoutMs: 1000 });
  assert.equal(core.getPendingRequests().length, 1);
  unregisterInitial();
  core.registerCapability({
    ...initialCapability,
    requiredEntitlement: "instinto.pro",
    authorizationEndpoint: "/api/authority/instinto/authorize",
  });

  globalThis.fetch = async () => ({
    ok: false,
    status: 403,
    json: async () => ({ success: false, error: "Entitlement denied" }),
  });
  try {
    core.registerAction("instinto.createLyricDraft", async () => {
      handlerCalls += 1;
      return { success: true };
    });
    const result = await pending;
    assert.equal(result.success, false);
    assert.equal(result.code, "CAPABILITY_NOT_AUTHORIZED");
    assert.equal(handlerCalls, 0);
    assert.equal(core.getPendingRequests().length, 0);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
