import assert from "node:assert/strict";
import test from "node:test";
import { HBGCore } from "./hbgCore.ts";
import { DEFAULT_HBG_CAPABILITIES, HGBCapabilityRegistry } from "./capabilities.ts";

function withFetch(mock, run) {
  const previous = globalThis.fetch;
  globalThis.fetch = mock;
  return Promise.resolve()
    .then(run)
    .finally(() => {
      if (previous === undefined) delete globalThis.fetch;
      else globalThis.fetch = previous;
    });
}

test("HBG capability registry describes every current action exactly once", () => {
  const actions = DEFAULT_HBG_CAPABILITIES.map((capability) => capability.action);
  assert.equal(new Set(actions).size, actions.length);
  assert.ok(actions.includes("music.party"));
  assert.ok(actions.includes("instinto.createLyricDraft"));
  const party = DEFAULT_HBG_CAPABILITIES.find((capability) => capability.action === "music.party");
  assert.equal(party?.name, "vibra.party_mode.pro");
  assert.equal(party?.requiredEntitlement, "vibra.party_mode.pro");
  assert.equal(party?.authorizationEndpoint, "/api/vibra/party-mode/authorize");
});

test("capability registry rejects duplicate actions and returns defensive copies", () => {
  const registry = new HGBCapabilityRegistry([]);
  const capability = {
    name: "test.capability",
    action: "music.play",
    module: "vibra",
    description: "Capability test",
    enabled: true,
  };
  const unregister = registry.register(capability);
  const returned = registry.getByAction("music.play");
  assert.ok(returned);
  returned.enabled = false;
  assert.equal(registry.getByAction("music.play")?.enabled, true);
  assert.throws(() => registry.register({ ...capability, name: "test.duplicate" }), /ya está registrada/);
  unregister();
  assert.equal(registry.getByAction("music.play"), undefined);
});

test("HBG Core denies PRO actions when HBG Authority denies the entitlement", async () => {
  await withFetch(async () => ({
    ok: false,
    status: 403,
    json: async () => ({ success: false, error: "Concesión requerida." }),
  }), async () => {
    const core = new HBGCore();
    let invoked = false;
    core.registerAction("music.party", async () => {
      invoked = true;
      return { success: true };
    });
    const result = await core.dispatchAction("music.party", { enabled: true });
    assert.equal(result.success, false);
    assert.equal(result.code, "CAPABILITY_NOT_AUTHORIZED");
    assert.equal(invoked, false);
  });
});

test("HBG Core authorizes PRO actions online before dispatching their handler", async () => {
  let calls = 0;
  await withFetch(async (url, init) => {
    calls += 1;
    assert.equal(url, "/api/vibra/party-mode/authorize");
    assert.equal(init?.method, "POST");
    assert.equal(init?.credentials, "include");
    return {
      ok: true,
      status: 200,
      json: async () => ({ success: true, capability: "vibra.party_mode.pro" }),
    };
  }, async () => {
    const core = new HBGCore();
    core.registerAction("music.party", async (payload) => ({
      success: true,
      data: { enabled: payload?.enabled },
    }));
    const result = await core.dispatchAction("music.party", { enabled: true });
    assert.equal(result.success, true);
    assert.deepEqual(result.data, { enabled: true });
    assert.equal(calls, 1);
  });
});

test("turning Modo Fiesta off does not require an online PRO check", async () => {
  let calls = 0;
  await withFetch(async () => {
    calls += 1;
    throw new Error("offline");
  }, async () => {
    const core = new HBGCore();
    core.registerAction("music.party", async (payload) => ({
      success: true,
      data: { enabled: payload?.enabled },
    }));
    const result = await core.dispatchAction("music.party", { enabled: false });
    assert.equal(result.success, true);
    assert.equal(calls, 0);
  });
});

test("getActionRouter cannot bypass HBG Core capability authorization", async () => {
  await withFetch(async () => ({
    ok: false,
    status: 403,
    json: async () => ({ success: false, error: "Concesión requerida." }),
  }), async () => {
    const core = new HBGCore();
    let invoked = false;
    core.registerAction("music.party", async () => {
      invoked = true;
      return { success: true };
    });
    assert.equal(core.getActionRouter(), core);
    const result = await core.getActionRouter().dispatchAction("music.party", { enabled: true });
    assert.equal(result.code, "CAPABILITY_NOT_AUTHORIZED");
    assert.equal(invoked, false);
  });
});

test("HBG Core rejects actions without a registered capability", async () => {
  const core = new HBGCore(new HGBCapabilityRegistry([]));
  const result = await core.dispatchAction("music.play");
  assert.equal(result.success, false);
  assert.equal(result.code, "CAPABILITY_NOT_REGISTERED");
});


test("sensitive HBG capabilities require a server-confirmed OWNER permission", async () => {
  const registry = new HGBCapabilityRegistry([{
    name: "test.sensitive",
    action: "instinto.createLyricDraft",
    module: "instinto",
    description: "Sensitive capability test",
    requiredPermission: "SENSITIVE",
    requiredPermissionName: "terminador.manage",
    enabled: true,
  }]);
  await withFetch(async (url) => {
    assert.equal(url, "/api/auth/me");
    return {
      ok: true,
      status: 200,
      json: async () => ({ authenticated: true, user: { role: "owner" }, isDevelopment: true, permissions: ["terminador.manage"] }),
    };
  }, async () => {
    const core = new HBGCore(registry);
    core.registerAction("instinto.createLyricDraft", async () => ({ success: true }));
    assert.equal((await core.dispatchAction("instinto.createLyricDraft")).success, true);
  });

  await withFetch(async () => ({
    ok: true,
    status: 200,
    json: async () => ({ authenticated: true, user: { role: "owner" }, isDevelopment: true, permissions: [] }),
  }), async () => {
    const core = new HBGCore(registry);
    let invoked = false;
    core.registerAction("instinto.createLyricDraft", async () => {
      invoked = true;
      return { success: true };
    });
    const result = await core.dispatchAction("instinto.createLyricDraft");
    assert.equal(result.code, "CAPABILITY_NOT_AUTHORIZED");
    assert.equal(invoked, false);
  });
});


test("a pending PRO action is authorized when its handler becomes available, not before", async () => {
  let calls = 0;
  await withFetch(async () => {
    calls += 1;
    return { ok: true, status: 200, json: async () => ({ success: true, capability: "vibra.party_mode.pro" }) };
  }, async () => {
    const core = new HBGCore();
    const pending = core.dispatchAction("music.party", { enabled: true }, { timeoutMs: 1000 });
    assert.equal(calls, 0);
    core.registerAction("music.party", async () => ({ success: true }));
    const result = await pending;
    assert.equal(result.success, true);
    assert.equal(calls, 1);
  });
});


test("PRO actions fail closed when HBG Authority is offline", async () => {
  await withFetch(async () => { throw new Error("network unavailable"); }, async () => {
    const core = new HBGCore();
    let invoked = false;
    core.registerAction("music.party", async () => {
      invoked = true;
      return { success: true };
    });
    const result = await core.dispatchAction("music.party", { enabled: true });
    assert.equal(result.success, false);
    assert.equal(result.code, "AUTHORITY_UNAVAILABLE");
    assert.equal(invoked, false);
  });
});


test("capability registry rejects unsafe authorization endpoints and incomplete sensitive policies", () => {
  const registry = new HGBCapabilityRegistry([]);
  const base = { name: "test.policy", action: "music.play", module: "vibra", description: "Policy test", enabled: true };
  assert.throws(() => registry.register({ ...base, requiredEntitlement: "vibra.party_mode.pro", authorizationEndpoint: "https://evil.example/collect" }), /mismo origen/);
  assert.throws(() => registry.register({ ...base, requiredPermission: "SENSITIVE" }), /permiso concreto/);
});
