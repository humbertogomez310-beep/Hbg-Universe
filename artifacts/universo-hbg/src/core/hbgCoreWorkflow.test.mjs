import assert from "node:assert/strict";
import test from "node:test";
import { HBGCore, HBG_CORE_EVENTS } from "./hbgCore.ts";

test("HBG Core runs sequential cross-engine workflows and shares prior results", async () => {
  const core = new HBGCore();
  const calls = [];
  core.setContext("creative.project", { title: "Proyecto de viaje" });
  core.setContext("private.account.note", "no compartir con este paso");
  core.registerAction("instinto.generateIdea", async (payload) => {
    calls.push("idea");
    return { success: true, data: { idea: payload?.topic } };
  });
  core.registerAction("instinto.createLyricDraft", async (payload) => {
    calls.push("lyrics");
    return { success: true, data: { draft: `Draft: ${payload?.idea}`, project: payload?.projectTitle, privateContextWasShared: payload?.privateContextWasShared } };
  });

  const workflow = await core.dispatchWorkflow([
    { id: "idea", action: "instinto.generateIdea", payload: { topic: "viaje" } },
    {
      id: "lyrics",
      action: "instinto.createLyricDraft",
      contextKeys: ["creative.project"],
      payload: ({ results, sharedContext }) => ({
        idea: results.idea.data.idea,
        projectTitle: sharedContext["creative.project"].title,
        privateContextWasShared: Object.prototype.hasOwnProperty.call(sharedContext, "private.account.note"),
      }),
    },
  ]);

  assert.equal(workflow.success, true);
  assert.deepEqual(calls, ["idea", "lyrics"]);
  assert.equal(workflow.results.lyrics.data.draft, "Draft: viaje");
  assert.equal(workflow.results.lyrics.data.project, "Proyecto de viaje");
  assert.equal(workflow.results.lyrics.data.privateContextWasShared, false);
});

test("HBG Core stops a workflow after a failed step and preserves completed results", async () => {
  const core = new HBGCore();
  let laterStepRan = false;
  core.registerAction("music.search", () => ({ success: true, data: { trackId: "track-1" } }));
  core.registerAction("music.playTrack", () => ({
    success: false, code: "PLAYBACK_DENIED", error: "Guard rejected playback",
  }));
  core.registerAction("music.next", () => {
    laterStepRan = true;
    return { success: true };
  });

  const workflow = await core.dispatchWorkflow([
    { id: "find", action: "music.search" },
    { id: "play", action: "music.playTrack" },
    { id: "next", action: "music.next" },
  ]);

  assert.equal(workflow.success, false);
  assert.equal(workflow.failedStep, "play");
  assert.equal(workflow.code, "PLAYBACK_DENIED");
  assert.equal(workflow.results.find.success, true);
  assert.equal(laterStepRan, false);
});

test("HBG Core validates workflow size and unique step identifiers", async () => {
  const core = new HBGCore();
  const workflow = await core.dispatchWorkflow([
    { id: "duplicate", action: "music.play" },
    { id: "duplicate", action: "music.pause" },
  ]);
  assert.equal(workflow.success, false);
  assert.equal(workflow.code, "INVALID_WORKFLOW");
  assert.equal(Object.getPrototypeOf(workflow.results), null);
  assert.deepEqual(Object.keys(workflow.results), []);
});

test("HBG Core workflow lifecycle events expose metadata, not action payloads", async () => {
  const core = new HBGCore();
  const events = [];
  core.subscribeEvent(HBG_CORE_EVENTS.WORKFLOW_REQUESTED, (event) => events.push(event));
  core.subscribeEvent(HBG_CORE_EVENTS.WORKFLOW_SUCCEEDED, (event) => events.push(event));
  core.registerAction("music.play", (payload) => ({
    success: true, data: { privateValue: payload?.secret },
  }));

  const workflow = await core.dispatchWorkflow([
    { id: "play", action: "music.play", payload: { secret: "private-workflow-data" } },
  ]);
  await new Promise((resolve) => setTimeout(resolve, 0));

  assert.equal(workflow.success, true);
  assert.equal(events.length, 2);
  assert.equal(events[0].payload.stepCount, 1);
  assert.equal(events[1].payload.completedSteps, 1);
  assert.equal(JSON.stringify(events).includes("private-workflow-data"), false);
});


test("HBG Core stops safely when a step payload cannot be prepared", async () => {
  const core = new HBGCore();
  let actionRan = false;
  core.registerAction("music.play", () => {
    actionRan = true;
    return { success: true };
  });
  const workflow = await core.dispatchWorkflow([
    { id: "broken", action: "music.play", payload: () => { throw new Error("private detail"); } },
  ]);
  assert.equal(workflow.success, false);
  assert.equal(workflow.failedStep, "broken");
  assert.equal(workflow.code, "WORKFLOW_PAYLOAD_FAILED");
  assert.equal(actionRan, false);
  assert.equal(workflow.error.includes("private detail"), false);
});

test("HBG Core treats prototype-sensitive workflow step IDs as ordinary data", async () => {
  const core = new HBGCore();
  const observed = [];
  core.registerAction("music.search", () => ({
    success: true,
    data: { trackId: "track-safe" },
  }));
  core.registerAction("music.next", (payload) => {
    observed.push(payload?.trackId);
    return {
      success: true,
      data: {
        trackId: payload?.trackId,
        hasOwnProtoResult: payload?.hasOwnProtoResult,
      },
    };
  });

  const workflow = await core.dispatchWorkflow([
    { id: "__proto__", action: "music.search" },
    {
      id: "constructor",
      action: "music.next",
      payload: ({ results }) => ({
        trackId: results["__proto__"].data.trackId,
        hasOwnProtoResult: Object.hasOwn(results, "__proto__"),
      }),
    },
    {
      id: "toString",
      action: "music.next",
      payload: ({ results }) => ({
        trackId: results.constructor.data.trackId,
      }),
    },
  ]);

  assert.equal(workflow.success, true);
  assert.deepEqual(observed, ["track-safe", "track-safe"]);
  assert.equal(Object.getPrototypeOf(workflow.results), null);
  assert.equal(Object.hasOwn(workflow.results, "__proto__"), true);
  assert.equal(Object.hasOwn(workflow.results, "constructor"), true);
  assert.equal(Object.hasOwn(workflow.results, "toString"), true);
  assert.equal(workflow.results.constructor.data.hasOwnProtoResult, true);
  assert.equal(Object.prototype.polluted, undefined);
});



test("HBG Core cancellation stops an active workflow step and preserves completed results", async () => {
  const core = new HBGCore();
  const controller = new AbortController();
  let laterStepRan = false;
  core.registerAction("music.search", () => ({ success: true, data: { trackId: "track-1" } }));
  core.registerAction("music.playTrack", (_payload, context) => new Promise((resolve) => {
    context.signal.addEventListener("abort", () => resolve({
      success: false,
      code: "ACTION_CANCELLED",
      error: "Playback cancelled.",
    }), { once: true });
  }));
  core.registerAction("music.next", () => {
    laterStepRan = true;
    return { success: true };
  });

  const workflowPromise = core.dispatchWorkflow([
    { id: "find", action: "music.search" },
    { id: "play", action: "music.playTrack" },
    { id: "next", action: "music.next" },
  ], { signal: controller.signal });
  await new Promise((resolve) => setTimeout(resolve, 0));
  controller.abort();
  const workflow = await workflowPromise;

  assert.equal(workflow.success, false);
  assert.equal(workflow.code, "WORKFLOW_CANCELLED");
  assert.equal(workflow.failedStep, "play");
  assert.equal(workflow.results.find.success, true);
  assert.equal(workflow.results.play.code, "ACTION_CANCELLED");
  assert.equal(laterStepRan, false);
});

test("HBG Core does not automatically retry failed cross-engine side effects", async () => {
  const core = new HBGCore();
  let attempts = 0;
  let laterStepRan = false;
  core.registerAction("music.favorite", () => {
    attempts += 1;
    return { success: false, code: "TEMPORARY_FAILURE", error: "Try again later." };
  });
  core.registerAction("music.next", () => {
    laterStepRan = true;
    return { success: true };
  });

  const workflow = await core.dispatchWorkflow([
    { id: "favorite", action: "music.favorite" },
    { id: "next", action: "music.next" },
  ]);

  assert.equal(workflow.success, false);
  assert.equal(workflow.failedStep, "favorite");
  assert.equal(workflow.results.favorite.code, "TEMPORARY_FAILURE");
  assert.equal(attempts, 1);
  assert.equal(laterStepRan, false);
});
