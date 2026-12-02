import assert from "node:assert/strict";
import test from "node:test";
import { HBGCore } from "./hbgCore.ts";
import { HBGCapabilityRegistry } from "./capabilities.ts";

test("music.voiceCapture is registered as a VIBRA capability", () => {
  const registry = new HBGCapabilityRegistry();
  assert.deepEqual(registry.getByAction("music.voiceCapture"), {
    name: "music.voiceCapture",
    action: "music.voiceCapture",
    module: "vibra",
    description: "Capacidad de reproducción y gestión musical de VIBRA: music.voiceCapture",
    enabled: true,
  });
});

test("dispatching music.voiceCapture activates VIBRA and reaches its handler", async () => {
  const core = new HBGCore();
  let activatedModule = null;
  core.subscribe((module) => {
    activatedModule = module;
    if (module === "vibra") {
      core.registerAction("music.voiceCapture", (payload) => ({
        success: true,
        data: { active: payload?.active },
      }));
    }
  });

  const result = await core.dispatchAction(
    "music.voiceCapture",
    { active: true },
    { timeoutMs: 1_000 },
  );

  assert.equal(activatedModule, "vibra");
  assert.equal(result.success, true);
  assert.deepEqual(result.data, { active: true });
});
