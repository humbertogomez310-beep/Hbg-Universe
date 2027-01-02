import assert from "node:assert/strict";
import test from "node:test";
import { HBGCapabilityRegistry } from "./capabilities.ts";
import { HBGCore } from "./hbgCore.ts";

function capability(overrides = {}) {
  return {
    name: "music.play",
    action: "music.play",
    module: "vibra",
    description: "Play music",
    contractVersion: 1,
    enabled: true,
    ...overrides,
  };
}

test("capability contract versions are positive integers", () => {
  const registry = new HBGCapabilityRegistry([]);
  assert.throws(() => registry.register(capability({ contractVersion: 0 })), /entero positivo/i);
  assert.throws(() => registry.register(capability({ contractVersion: 1.5 })), /entero positivo/i);
});

test("a capability action cannot be reassigned to another module owner", () => {
  const registry = new HBGCapabilityRegistry([capability()]);
  assert.throws(
    () => registry.register(capability({ name: "instinto.play", module: "instinto" })),
    /ya pertenece a "vibra"/i,
  );
});

test("a capability contract version cannot change without an explicit migration", () => {
  const registry = new HBGCapabilityRegistry([capability()]);
  assert.throws(
    () => registry.register(capability({ contractVersion: 2 })),
    /migración explícita/i,
  );
});

test("same-owner metadata overrides remain reversible and preserve contract version", () => {
  const registry = new HBGCapabilityRegistry([capability()]);
  const unregister = registry.register(capability({ description: "Temporary description", enabled: false }));
  assert.equal(registry.getByAction("music.play").enabled, false);
  unregister();
  assert.equal(registry.getByAction("music.play").enabled, true);
  assert.equal(registry.getByAction("music.play").contractVersion, 1);
});

test("HBG Core diagnostics distinguish unknown, missing, disabled, unmounted, internal-only and ready actions", () => {
  const core = new HBGCore();
  assert.equal(core.getActionDiagnostic("not.a.real.action").status, "unknown-action");
  assert.equal(core.getActionDiagnostic("music.scanLibrary").status, "capability-not-found");
  assert.equal(core.getActionDiagnostic("instinto.createSong").status, "handler-not-mounted");
  assert.equal(core.getActionDiagnostic("instinto.createSong").contractVersion, 1);

  const disabled = core.getCapabilities().find((item) => item.action === "music.favorite");
  const unregisterDisabled = core.registerCapability({ ...disabled, enabled: false });
  assert.equal(core.getActionDiagnostic("music.favorite").status, "capability-disabled");
  unregisterDisabled();

  core.registerAction("music.scanLibrary", () => ({ success: true }));
  assert.equal(core.getActionDiagnostic("music.scanLibrary").status, "handler-without-capability");

  core.registerAction("music.play", () => ({ success: true }));
  assert.equal(core.getActionDiagnostic("music.play").status, "ready");
  assert.equal(core.getActionDiagnostic("music.play").handlerRegistered, true);
});
