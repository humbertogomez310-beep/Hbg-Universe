import assert from "node:assert/strict";
import test from "node:test";
import { executeAIModelToolCall } from "./aiToolDispatch.ts";

function makeRouter(action, overrides = {}, dispatchResult = { success: true, data: {} }) {
  let dispatched = 0;
  let received;
  const capability = {
    name: action,
    action,
    module: action.startsWith("instinto.") ? "instinto" : "vibra",
    description: `test ${action}`,
    enabled: true,
    ...overrides,
  };
  return {
    router: {
      getCapabilities: () => [capability],
      dispatchAction: async (name, payload, options) => {
        dispatched += 1;
        received = { name, payload, options };
        return dispatchResult;
      },
    },
    get dispatched() { return dispatched; },
    get received() { return received; },
  };
}

function tool(name, args) {
  return { id: "call-test", function: { name, arguments: JSON.stringify(args) } };
}

test("rejects unknown model tool names before dispatch", async () => {
  const setup = makeRouter("music.autoDj");
  const result = await executeAIModelToolCall(tool("unknown.action", {}), { router: setup.router });
  assert.equal(result.success, false);
  assert.equal(result.code, "AI_TOOL_UNKNOWN_ACTION");
  assert.equal(setup.dispatched, 0);
});

test("rejects malformed JSON and non-object arguments", async () => {
  const setup = makeRouter("music.autoDj");
  const malformed = await executeAIModelToolCall({ function: { name: "music.autoDj", arguments: "{" } }, { router: setup.router });
  const arrayArgs = await executeAIModelToolCall({ function: { name: "music.autoDj", arguments: "[]" } }, { router: setup.router });
  assert.equal(malformed.code, "AI_TOOL_INVALID_ARGUMENTS");
  assert.equal(arrayArgs.code, "AI_TOOL_INVALID_ARGUMENTS");
  assert.equal(setup.dispatched, 0);
});

test("validates action-specific payload before HBG Core dispatch", async () => {
  const setup = makeRouter("music.autoDj");
  const result = await executeAIModelToolCall(tool("music.autoDj", { enabled: "yes" }), { router: setup.router });
  assert.equal(result.code, "AI_TOOL_INVALID_PAYLOAD");
  assert.equal(setup.dispatched, 0);
});

test("blocks capabilities that require permission or user authentication", async () => {
  const develop = makeRouter("music.autoDj", { requiredPermission: "DEVELOP" });
  const auth = makeRouter("music.autoDj", { requiresUserAuth: true });
  const first = await executeAIModelToolCall(tool("music.autoDj", { enabled: true }), { router: develop.router, confirm: () => true });
  const second = await executeAIModelToolCall(tool("music.autoDj", { enabled: true }), { router: auth.router, confirm: () => true });
  assert.equal(first.code, "AI_TOOL_PERMISSION_REQUIRED");
  assert.equal(second.code, "AI_TOOL_PERMISSION_REQUIRED");
  assert.equal(develop.dispatched, 0);
  assert.equal(auth.dispatched, 0);
});

test("blocks AI navigation into OWNER-only Terminador before dispatch", async () => {
  const setup = makeRouter("universe.navigate");
  const result = await executeAIModelToolCall(tool("universe.navigate", { module: "terminador" }), { router: setup.router });
  assert.equal(result.success, false);
  assert.equal(result.code, "AI_TOOL_INVALID_PAYLOAD");
  assert.equal(setup.dispatched, 0);
});

test("allows AI navigation only among public modules", async () => {
  const setup = makeRouter("universe.navigate");
  const result = await executeAIModelToolCall(tool("universe.navigate", { module: "vibra" }), { router: setup.router });
  assert.equal(result.success, true);
  assert.equal(setup.dispatched, 1);
});

test("dispatches valid Auto DJ action through HBG Core and formats confirmed result", async () => {
  const setup = makeRouter("music.autoDj", {}, { success: true, data: { enabled: true } });
  const result = await executeAIModelToolCall(tool("music.autoDj", { enabled: true }), { router: setup.router });
  assert.equal(result.success, true);
  assert.equal(result.response, "Auto DJ está activado.");
  assert.equal(setup.dispatched, 1);
  assert.equal(setup.received.name, "music.autoDj");
  assert.deepEqual(setup.received.payload, { enabled: true });
  assert.equal(setup.received.options.timeoutMs, 15_000);
});

test("requires user confirmation for persistent favorite changes", async () => {
  const setup = makeRouter("music.favorite");
  const denied = await executeAIModelToolCall(tool("music.favorite", { mode: "add" }), {
    router: setup.router,
    confirm: () => false,
  });
  assert.equal(denied.code, "AI_TOOL_CONFIRMATION_DENIED");
  assert.equal(setup.dispatched, 0);

  const accepted = await executeAIModelToolCall(tool("music.favorite", { mode: "add" }), {
    router: setup.router,
    confirm: (message) => message.includes("favoritos") && message.includes("mode: add"),
  });
  assert.equal(accepted.success, true);
  assert.equal(setup.dispatched, 1);
});

test("playlist playback is non-mutating, but create requires confirmation", async () => {
  const setup = makeRouter("music.playlist");
  const playback = await executeAIModelToolCall(tool("music.playlist", { mode: "play", name: "Favoritas" }), {
    router: setup.router,
  });
  assert.equal(playback.success, true);
  assert.equal(setup.dispatched, 1);

  const creation = await executeAIModelToolCall(tool("music.playlist", { mode: "create", name: "Noche", query: "pop" }), {
    router: setup.router,
    confirm: () => false,
  });
  assert.equal(creation.code, "AI_TOOL_CONFIRMATION_DENIED");
  assert.equal(setup.dispatched, 1);
});

test("returns the module's failure instead of claiming execution", async () => {
  const setup = makeRouter("music.next", {}, { success: false, error: "No hay siguiente pista", code: "NO_NEXT" });
  const result = await executeAIModelToolCall(tool("music.next", {}), { router: setup.router });
  assert.equal(result.success, false);
  assert.equal(result.code, "NO_NEXT");
  assert.equal(result.response, "No hay siguiente pista");
});

test("accepts zero-based first position when moving a playlist track", async () => {
  const setup = makeRouter("music.playlist");
  const result = await executeAIModelToolCall(tool("music.playlist", {
    mode: "move",
    name: "Favoritas",
    id: "track-1",
    index: 0,
  }), { router: setup.router, confirm: () => true });
  assert.equal(result.success, true);
  assert.equal(setup.dispatched, 1);
  assert.equal(setup.received.payload.index, 0);
});
