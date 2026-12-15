// TODO: añadir test de integración que monte UniversoModule y
// verifique que sendMessage pasa args correctos a resolveChatResponse
// (localStatus, remoteAvailable, preferRemote).

import assert from "node:assert/strict";
import test from "node:test";
import { requestRemoteChat, resolveChatResponse, getAIStatusLabel, shouldShowInstallBanner } from "./universoAI.ts";
import { interpretUtterance, clarifyUtterance } from "../voice/lingua.ts";
import { executeVoiceAction } from "../voice/actionExecutor.ts";
import { applyLearningIfEligible, getLearnableIntent, isFailedResponse, resolveModuleForIntent } from "../voice/learningDetection.ts";
import { createInstintoLearningProfile, recordConfirmedIntent } from "./instintoLearning.ts";

const unknownAction = (raw = "Explícame la teoría de cuerdas") => ({
  type: "UNKNOWN",
  raw,
});

function dependencies(overrides = {}) {
  const calls = { local: 0, remote: 0, action: 0 };
  return {
    calls,
    options: {
      action: unknownAction(),
      prompt: "Explícame la teoría de cuerdas",
      localStatus: "idle",
      remoteAvailable: false,
      executeVoiceAction: async () => { calls.action += 1; return "acción"; },
      askLocal: async () => { calls.local += 1; return "respuesta local"; },
      requestRemote: async () => { calls.remote += 1; return "respuesta remota"; },
      clarify: () => "aclaración",
      ...overrides,
    },
  };
}

test('"hola" se resuelve con LINGUA y el ejecutor; no llama askLocal', async () => {
  const interpretation = interpretUtterance("hola");
  assert.equal(interpretation.action.type, "GREETING");
  let localCalls = 0;
  const response = await resolveChatResponse({
    action: interpretation.action,
    prompt: "hola",
    localStatus: "ready",
    remoteAvailable: true,
    executeVoiceAction,
    askLocal: async () => { localCalls += 1; return "no debe ejecutarse"; },
    requestRemote: async () => "no debe ejecutarse",
    clarify: clarifyUtterance,
  });
  assert.match(response, /Hola\./);
  assert.equal(localCalls, 0);
});

test("UNKNOWN + idle + remoto disponible usa remoto, no askLocal", async () => {
  const { calls, options } = dependencies({ localStatus: "idle", remoteAvailable: true });
  let requestedUrl = "";
  let requestInit;
  options.requestRemote = async () => {
    calls.remote += 1;
    return requestRemoteChat("/api/core/chat", [{ role: "user", content: options.prompt }], async (url, init) => {
      requestedUrl = String(url);
      requestInit = init;
      return { ok: true, json: async () => ({ success: true, text: "respuesta remota" }) };
    });
  };
  const response = await resolveChatResponse(options);
  assert.equal(response, "respuesta remota");
  assert.equal(requestedUrl, "/api/core/chat");
  assert.equal(requestInit.method, "POST");
  assert.equal(requestInit.credentials, "include");
  assert.deepEqual(JSON.parse(requestInit.body), { messages: [{ role: "user", content: options.prompt }] });
  assert.equal(calls.remote, 1);
  assert.equal(calls.local, 0);
});

test("UNKNOWN + ready usa askLocal y no remoto", async () => {
  const { calls, options } = dependencies({ localStatus: "ready" });
  const response = await resolveChatResponse(options);
  assert.equal(response, "respuesta local");
  assert.equal(calls.local, 1);
  assert.equal(calls.remote, 0);
});

test("UNKNOWN + ready + fallo local hace fallback remoto", async () => {
  const { calls, options } = dependencies({
    localStatus: "ready",
    remoteAvailable: true,
    askLocal: async () => { calls.local += 1; throw new Error("fallo local"); },
  });
  const response = await resolveChatResponse(options);
  assert.equal(response, "respuesta remota");
  assert.equal(calls.local, 1);
  assert.equal(calls.remote, 1);
});

test("UNKNOWN + loading + sin remoto devuelve una respuesta temporal", async () => {
  const { calls, options } = dependencies({ localStatus: "loading", remoteAvailable: false });
  const response = await resolveChatResponse(options);
  assert.match(response, /preparando la IA local/i);
  assert.equal(calls.local, 0);
  assert.equal(calls.remote, 0);
});

test("UNKNOWN + error + sin remoto usa clarifyUtterance", async () => {
  const { calls, options } = dependencies({
    localStatus: "error",
    remoteAvailable: false,
    clarify: clarifyUtterance,
  });
  const response = await resolveChatResponse(options);
  assert.equal(response, clarifyUtterance(options.prompt));
  assert.equal(calls.local, 0);
  assert.equal(calls.remote, 0);
});

test("banner de instalación solo aparece en idle y sin recordatorio vigente", () => {
  assert.equal(shouldShowInstallBanner("idle", undefined, 100), true);
  assert.equal(shouldShowInstallBanner("idle", 200, 100), false);
  assert.equal(shouldShowInstallBanner("loading", undefined, 100), false);
  assert.equal(shouldShowInstallBanner("ready", undefined, 100), false);
});

test("getAIStatusLabel devuelve etiqueta para cada estado y disponibilidad remota", () => {
  assert.equal(getAIStatusLabel("ready", true, "gpt-model"), "IA HÍBRIDA (local + remoto)");
  assert.equal(getAIStatusLabel("ready", false), "IA LOCAL");
  assert.equal(getAIStatusLabel("idle", true, "gpt-model"), "IA REMOTA · gpt-model");
  assert.equal(getAIStatusLabel("loading", true, "gpt-model"), "IA REMOTA · gpt-model");
  assert.equal(getAIStatusLabel("idle", false), "SIN IA");
  assert.equal(getAIStatusLabel("loading", false), "SIN IA");
  assert.equal(getAIStatusLabel("error", true), "IA LOCAL ERROR · usa OpenAI si disponible");
  assert.equal(getAIStatusLabel("error", false), "IA LOCAL ERROR · usa OpenAI si disponible");
});
