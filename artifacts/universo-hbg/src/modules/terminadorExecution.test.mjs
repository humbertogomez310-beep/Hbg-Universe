import assert from "node:assert/strict";
import test from "node:test";
import { createTerminadorPlan } from "./terminadorPlanner.ts";
import { executeTerminadorPlanWithHBG } from "./terminadorExecution.ts";

test("Terminador plays the exact track ID returned by its verified VIBRA library search", async () => {
  const dispatched = [];
  let vibraMounted = false;
  const core = {
    getRegisteredActions: () => vibraMounted ? ["music.search", "music.playTrack"] : [],
    setModule: (module) => {
      assert.equal(module, "vibra");
      vibraMounted = true;
    },
    getContext: () => undefined,
    dispatchAction: async (name, payload) => {
      dispatched.push({ name, payload });
      if (name === "music.search") {
        return {
          success: true,
          data: { results: [{ id: "track-verified-42", title: "Coincidence" }] },
        };
      }
      if (name === "music.playTrack") {
        return {
          success: payload?.id === "track-verified-42",
          data: { trackId: payload?.id },
          error: "Wrong track selected",
        };
      }
      return { success: false, error: "Unexpected action" };
    },
  };
  const plan = createTerminadorPlan({
    providerId: "test",
    originalText: "reproduce Coincidence",
    normalizedText: "reproduce coincidence",
    operations: [{
      type: "music",
      action: { type: "PLAY_TRACK", query: "Coincidence" },
    }],
    module: "vibra",
    entities: [],
    confidence: 1,
    requiresClarification: false,
    explanation: "Local library search",
  });

  const result = await executeTerminadorPlanWithHBG(plan, {
    request: async () => ({ ok: false, status: 500 }),
    core,
  });

  assert.equal(result.state, "completed");
  assert.equal(vibraMounted, true);
  assert.deepEqual(dispatched, [
    { name: "music.search", payload: { query: "Coincidence" } },
    { name: "music.playTrack", payload: { id: "track-verified-42" } },
  ]);
  assert.equal(result.tasks.every((task) => task.state === "completed"), true);
});

test("Terminador blocks playback when the search result has no valid track ID", async () => {
  const core = {
    getRegisteredActions: () => ["music.search", "music.playTrack"],
    setModule: () => undefined,
    getContext: () => undefined,
    dispatchAction: async (name) => name === "music.search"
      ? { success: true, data: { results: [{ title: "Missing ID" }] } }
      : { success: true },
  };
  const plan = createTerminadorPlan({
    providerId: "test",
    originalText: "reproduce canción",
    normalizedText: "reproduce cancion",
    operations: [{
      type: "music",
      action: { type: "PLAY_TRACK", query: "canción" },
    }],
    module: "vibra",
    entities: [],
    confidence: 1,
    requiresClarification: false,
    explanation: "Missing result identifier",
  });

  const result = await executeTerminadorPlanWithHBG(plan, {
    request: async () => ({ ok: false, status: 500 }),
    core,
  });

  assert.equal(result.tasks[0].state, "blocked");
  assert.equal(result.tasks[1].state, "blocked");
  assert.match(result.tasks[0].reason, /resultados incompletos/i);
});


test("Terminador blocks ambiguous search results instead of choosing the first track", async () => {
  const core = {
    getRegisteredActions: () => ["music.search", "music.playTrack"],
    setModule: () => undefined,
    getContext: () => undefined,
    dispatchAction: async (name) => name === "music.search"
      ? {
          success: true,
          data: {
            results: [
              { id: "track-live", title: "Coincidence Live" },
              { id: "track-remix", title: "Coincidence Remix" },
            ],
          },
        }
      : { success: true },
  };
  const plan = createTerminadorPlan({
    providerId: "test",
    originalText: "reproduce Coincidence",
    normalizedText: "reproduce coincidence",
    operations: [{
      type: "music",
      action: { type: "PLAY_TRACK", query: "Coincidence" },
    }],
    module: "vibra",
    entities: [],
    confidence: 1,
    requiresClarification: false,
    explanation: "Ambiguous local search",
  });

  const result = await executeTerminadorPlanWithHBG(plan, {
    request: async () => ({ ok: false, status: 500 }),
    core,
  });

  assert.equal(result.tasks[0].state, "blocked");
  assert.equal(result.tasks[1].state, "blocked");
  assert.match(result.tasks[0].reason, /varias coincidencias/i);
});


test("Terminador blocks development execution even if a client plan marks it as planned", async () => {
  const plan = createTerminadorPlan({
    providerId: "test",
    originalText: "ejecuta un comando del sistema",
    normalizedText: "ejecuta un comando del sistema",
    operations: [{ type: "development", description: "run arbitrary shell command" }],
    module: "terminador",
    entities: [],
    confidence: 1,
    requiresClarification: false,
    explanation: "Security regression test",
  });
  assert.equal(plan.tasks[0].state, "blocked");

  // Treat the plan as untrusted client input: force the task back to planned.
  plan.tasks[0].state = "planned";
  plan.state = "planned";
  const core = {
    getRegisteredActions: () => [],
    setModule: () => { throw new Error("Development task must not mount a module."); },
    getContext: () => undefined,
    dispatchAction: async () => { throw new Error("Development task must not dispatch an action."); },
  };

  const result = await executeTerminadorPlanWithHBG(plan, {
    request: async () => ({ ok: false, status: 500 }),
    core,
  });

  assert.equal(result.tasks[0].state, "blocked");
  assert.match(result.tasks[0].reason, /sesión de desarrollo autorizada/i);
});


test("Terminador cannot use the shared voice mapping to bypass VIBRA library-scan and search boundaries", async () => {
  for (const action of [
    { type: "SCAN_MUSIC_LIBRARY" },
    { type: "SEARCH_MUSIC", query: "jazz" },
    { type: "SEARCH_FREE_MUSIC", query: "jazz" },
  ]) {
    const plan = createTerminadorPlan({
      providerId: "test",
      originalText: "music operation",
      normalizedText: "music operation",
      operations: [{ type: "music", action }],
      module: "terminador",
      entities: [],
      confidence: 1,
      requiresClarification: false,
      explanation: "Boundary regression",
    });
    let dispatches = 0;
    const core = {
      getRegisteredActions: () => [],
      setModule: () => { throw new Error("Blocked voice-only action must not mount VIBRA."); },
      getContext: () => undefined,
      dispatchAction: async () => {
        dispatches += 1;
        return { success: true };
      },
    };
    const result = await executeTerminadorPlanWithHBG(plan, {
      request: async () => ({ ok: false, status: 500 }),
      core,
    });
    assert.equal(result.tasks[0].state, "blocked", action.type);
    assert.equal(dispatches, 0, action.type);
    assert.match(result.tasks[0].reason, /VIBRA mediante su flujo de uso y permisos/i);
  }
});


test("Terminador forwards cancellation to active HBG music actions and stops later tasks", async () => {
  const controller = new AbortController();
  let notifyStarted;
  const started = new Promise((resolve) => { notifyStarted = resolve; });
  let dispatchCount = 0;
  let receivedSignal;
  const core = {
    getRegisteredActions: () => ["music.pause", "music.next"],
    setModule: () => undefined,
    getContext: () => undefined,
    dispatchAction: async (_name, _payload, dispatchOptions) => {
      dispatchCount += 1;
      receivedSignal = dispatchOptions.signal;
      notifyStarted();
      return new Promise((resolve) => {
        dispatchOptions.signal.addEventListener("abort", () => resolve({
          success: false,
          code: "ACTION_CANCELLED",
          error: "Music action cancelled.",
        }), { once: true });
      });
    },
  };
  const plan = createTerminadorPlan({
    providerId: "test",
    originalText: "pausa y avanza",
    normalizedText: "pausa y avanza",
    operations: [
      { type: "music", action: { type: "PAUSE" } },
      { type: "music", action: { type: "NEXT" } },
    ],
    module: "vibra",
    entities: [],
    confidence: 1,
    requiresClarification: false,
    explanation: "Cancellation propagation regression",
  });

  const execution = executeTerminadorPlanWithHBG(plan, {
    request: async () => ({ ok: false, status: 500 }),
    core,
    signal: controller.signal,
  });
  await started;
  controller.abort();
  const result = await execution;

  assert.equal(receivedSignal, controller.signal);
  assert.equal(dispatchCount, 1);
  assert.equal(result.state, "cancelled");
  assert.equal(result.tasks[0].state, "cancelled");
  assert.equal(result.tasks[1].state, "cancelled");
});
