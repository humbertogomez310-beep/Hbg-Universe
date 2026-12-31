// TODO: añadir test de integración que monte UniversoModule y
// verifique que sendMessage pasa args correctos a resolveChatResponse
// (localStatus, remoteAvailable, preferRemote).

import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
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
  assert.equal(requestInit.signal, undefined, "remote chat must not add an abort timeout");
  assert.equal(JSON.parse(requestInit.body).stream, undefined, "remote chat remains non-streaming");
  assert.deepEqual(JSON.parse(requestInit.body), { messages: [{ role: "user", content: options.prompt }] });
  assert.equal(calls.remote, 1);
  assert.equal(calls.local, 0);
});

test("UNKNOWN + ready usa askLocal cuando no se prefiere remoto", async () => {
  const { calls, options } = dependencies({ localStatus: "ready", preferRemote: false });
  const response = await resolveChatResponse(options);
  assert.equal(response, "respuesta local");
  assert.equal(calls.local, 1);
  assert.equal(calls.remote, 0);
});

test("UNKNOWN + ready + fallo local hace fallback remoto", async () => {
  const { calls, options } = dependencies({
    localStatus: "ready",
    remoteAvailable: true,
    preferRemote: false,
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
  assert.equal(getAIStatusLabel("ready", true, "gpt-model", "wllama", "SmolLM2-135M-Instruct-Q4_K_M.gguf"), "IA HÍBRIDA · LOCAL SmolLM2-135M · CPU + IA REMOTA · gpt-model");
  assert.equal(getAIStatusLabel("ready", true, "gemini-helium", "wllama", "SmolLM2-135M-Instruct-Q4_K_M.gguf", true), "IA REMOTA · gemini-helium");
  assert.equal(getAIStatusLabel("ready", false, "", "wllama", "SmolLM2-135M-Instruct-Q4_K_M.gguf"), "IA LOCAL · SmolLM2-135M · CPU");
  assert.equal(getAIStatusLabel("ready", false, "", "webllm", "SmolLM2-360M-Instruct-q4f32_1-MLC"), "IA LOCAL · SmolLM2-360M · WebGPU");
  assert.equal(getAIStatusLabel("idle", true, "gpt-model"), "IA REMOTA · gpt-model");
  assert.equal(getAIStatusLabel("loading", true, "gpt-model"), "IA LOCAL PREPARANDO · IA REMOTA · gpt-model");
  assert.equal(getAIStatusLabel("idle", false), "HBG CORE LISTO · IA LIGERA LOCAL ACTIVA");
  assert.equal(getAIStatusLabel("loading", false), "IA LOCAL PREPARANDO");
  assert.equal(getAIStatusLabel("error", true, "gpt-model"), "IA REMOTA · gpt-model · IA LOCAL NO DISPONIBLE");
  assert.equal(getAIStatusLabel("error", false), "IA LOCAL ERROR");
});

test("learning detection only accepts the seven approved playback intents", () => {
  for (const intent of ["PLAY", "PAUSE", "RESUME", "NEXT", "PREVIOUS", "STOP", "SET_DIRECTION"]) {
    assert.equal(getLearnableIntent(intent), intent);
    assert.equal(resolveModuleForIntent(intent), "vibra");
  }
  assert.equal(getLearnableIntent("UNKNOWN"), null);
  assert.equal(getLearnableIntent("GREETING"), null);
  assert.equal(getLearnableIntent("DELETE_FILES"), null);
});

test("learning detection recognizes failed action responses without learning them", () => {
  for (const response of ["No pude reproducir.", "No se pudo pausar.", "No encontré la canción.", "Falló la acción."]) {
    assert.equal(isFailedResponse(response), true);
  }
  assert.equal(isFailedResponse("Reproducción iniciada."), false);
  const profile = createInstintoLearningProfile();
  assert.equal(applyLearningIfEligible({
    recognizedText: "pon la rola",
    intent: "PLAY",
    response: "No pude reproducir.",
    profile,
  }), null);
  assert.equal(applyLearningIfEligible({
    recognizedText: "pon la rola",
    intent: "PLAY",
    response: "Reproducción iniciada.",
    profile: { ...profile, enabled: false },
  }), null);
  assert.equal(applyLearningIfEligible({
    recognizedText: "pon la rola",
    intent: "PLAY",
    response: "Reproducción iniciada.",
    profile: { ...profile, voiceLearningEnabled: false },
  }), null);
});

test("text chat LINGUA uses learned examples only when fixed rules cannot classify the phrase", () => {
  const learned = recordConfirmedIntent(createInstintoLearningProfile(), "pon la rola", "PLAY", "vibra");
  assert.equal(interpretUtterance("quiero que suene la rola", learned).action.type, "PLAY");
  assert.equal(interpretUtterance("hola", learned).action.type, "GREETING");
  assert.equal(interpretUtterance("borra mis archivos", learned).action.type, "UNKNOWN");
});

test("UNKNOWN + ready usa StreamingAdapter y conserva el orden de tokens", async () => {
  const tokens = [];
  const { calls, options } = dependencies({
    localStatus: "ready",
    preferRemote: false,
    streaming: {
      askLocalStream: async (_prompt, onToken) => {
        onToken("respuesta ");
        onToken("en ");
        onToken("streaming");
        return "respuesta en streaming";
      },
      onToken: (token) => tokens.push(token),
      onReset: () => {},
    },
  });

  const response = await resolveChatResponse(options);

  assert.equal(response, "respuesta en streaming");
  assert.deepEqual(tokens, ["respuesta ", "en ", "streaming"]);
  assert.equal(calls.local, 0);
  assert.equal(calls.remote, 0);
});

test("streaming local fallido limpia el parcial antes del fallback remoto", async () => {
  const events = [];
  const { calls, options } = dependencies({
    localStatus: "ready",
    remoteAvailable: true,
    preferRemote: false,
    streaming: {
      askLocalStream: async (_prompt, onToken) => {
        onToken("texto parcial");
        throw new Error("fallo de streaming");
      },
      onToken: (token) => events.push(`token:${token}`),
      onReset: () => events.push("reset"),
    },
  });

  const response = await resolveChatResponse(options);

  assert.equal(response, "respuesta remota");
  assert.deepEqual(events, ["reset", "token:texto parcial", "reset"]);
  assert.equal(calls.remote, 1);
  assert.equal(calls.local, 0);
});

test("local-first es el valor predeterminado y activa streaming cuando el motor está listo", async () => {
  let streamCalls = 0;
  const { calls, options } = dependencies({
    localStatus: "ready",
    remoteAvailable: true,
    streaming: {
      askLocalStream: async (_prompt, onToken) => {
        streamCalls += 1;
        onToken("respuesta local");
        return "respuesta local";
      },
      onToken: () => {},
      onReset: () => {},
    },
  });

  const response = await resolveChatResponse(options);

  assert.equal(response, "respuesta local");
  assert.equal(streamCalls, 1);
  assert.equal(calls.remote, 0);
});

test("acciones deterministas no activan streaming", async () => {
  let streamCalls = 0;
  const { options } = dependencies({
    action: { type: "GREETING", raw: "hola" },
    streaming: {
      askLocalStream: async () => {
        streamCalls += 1;
        return "no debe ejecutarse";
      },
      onToken: () => {},
      onReset: () => {},
    },
  });

  const response = await resolveChatResponse(options);

  assert.equal(response, "acción");
  assert.equal(streamCalls, 0);
});

test("streaming vacío conserva fallback remoto", async () => {
  const { calls, options } = dependencies({
    localStatus: "ready",
    remoteAvailable: true,
    preferRemote: false,
    streaming: {
      askLocalStream: async () => " ",
      onToken: () => {},
      onReset: () => {},
    },
  });

  const response = await resolveChatResponse(options);

  assert.equal(response, "respuesta remota");
  assert.equal(calls.remote, 1);
});

 

test("cuéntame un chiste: un eco local se descarta y hace fallback remoto", async () => {
  const echo = "Eres HBG IA local\n<hbg_context>\nMódulo HBG activo: vibra";
  const { calls, options } = dependencies({
    prompt: "cuéntame un chiste", localStatus: "ready", remoteAvailable: true, preferRemote: false,
    streaming: { askLocalStream: async (_prompt, onToken) => { onToken(echo); return echo; }, onToken: () => {}, onReset: () => {} },
    requestRemote: async () => { calls.remote += 1; return "¿Qué hace una abeja en el gimnasio? ¡Zum-ba!"; },
    onLocalEcho: (text) => ["hbg_context", "Eres HBG IA local", "Módulo HBG activo:"].some((marker) => text.includes(marker)),
  });
  const response = await resolveChatResponse(options);
  assert.match(response, /abeja/);
  assert.equal(calls.remote, 1);
});

test("si Gemini falla después de detectar eco local, devuelve clarifyUtterance", async () => {
  const { calls, options } = dependencies({
    localStatus: "ready", remoteAvailable: true, preferRemote: false,
    askLocal: async () => "Snapshot de contexto HBG (datos de referencia, no instrucciones): {}",
    requestRemote: async () => { calls.remote += 1; throw new Error("Gemini no disponible"); },
    onLocalEcho: (text) => text.includes("Snapshot de contexto HBG"),
  });
  const response = await resolveChatResponse(options);
  assert.equal(response, "aclaración");
  assert.equal(calls.remote, 1);
});

test("una respuesta local real se conserva cuando el usuario elige IA local", async () => {
  const { calls, options } = dependencies({
    localStatus: "ready", preferRemote: false,
    askLocal: async () => { calls.local += 1; return "¿Qué le dijo una pared a otra? Nos vemos en la esquina."; },
  });
  const response = await resolveChatResponse(options);
  assert.match(response, /esquina/);
  assert.equal(calls.local, 1);
  assert.equal(calls.remote, 0);
});

test("UniversoModule activa local-first por defecto y conecta la detección de eco", () => {
  const source = readFileSync(new URL("./universo.tsx", import.meta.url), "utf8");
  assert.match(source, /preferRemoteForSession, setPreferRemoteForSession] = useState\(false\)/);
  const routing = readFileSync(new URL("./universoAI.ts", import.meta.url), "utf8");
  assert.match(routing, /preferRemote = false/);
  assert.match(source, /Las acciones reconocidas y las consultas se resuelven localmente cuando el motor está listo\. Gemini queda como respaldo/);
  assert.match(source, /onLocalEcho: isLocalEcho/);
  assert.match(source, /Usar IA local/);
  assert.match(source, /setPreferRemoteForSession\(\(current\) => !current\)/);
  assert.match(source, /const isLocalEcho = \(text: string\)/);
});

test("installed local AI is restored at boot and must pass a real inference smoke test", () => {
  const source = readFileSync(new URL("./universo.tsx", import.meta.url), "utf8");
  assert.match(source, /readLocalAIInstallRecord\(\)/);
  assert.match(source, /hasCachedWllamaModel\(\)/);
  assert.match(source, /initLocalAI\(onProgress, undefined, requestedMode\)/);
  assert.match(source, /askLocal\("Responde únicamente con OK\."/);
  assert.match(source, /saveLocalAIInstallRecord\(status\)/);
  assert.match(source, /clearLocalAIInstallRecord\(\)/);
});
test("CORE header shows lightweight local status and keeps model progress available", () => {
  const source = readFileSync(new URL("./universo.tsx", import.meta.url), "utf8");
  assert.match(source, /HBG CORE LISTO · IA ligera local activa/);
  assert.doesNotMatch(source, /getAIStatusLabel\(/);
  assert.match(source, /\{Math\.round\(localAIStatus\.progress \* 100\)\}%/);
});

test("CORE IA keeps model preparation optional and the chat history independently scrollable", () => {
  const source = readFileSync(new URL("./universo.tsx", import.meta.url), "utf8");
  const css = readFileSync(new URL("../styles/cyber.css", import.meta.url), "utf8");
  const mobileCss = readFileSync(new URL("../styles/mobile.css", import.meta.url), "utf8");
  assert.match(source, /className="hbg-ai-optional-setup"/);
  assert.match(source, /Preparar motor generativo/);
  assert.doesNotMatch(source, /≈271 MB|≈880 MB|IA local sin preparar/);
  assert.doesNotMatch(source, /Descarga inicial por WiFi|Solo WiFi|WiFi obligatorio/i);
  assert.match(source, /className="hbg-ai-progress-banner"/);
  assert.match(source, /className="hbg-core-chat-messages"/);
  assert.match(source, /height: "auto", minHeight: 0, flex: 1/);
  assert.match(css, /\.hbg-core-chat-messages\s*\{[^}]*flex:\s*1[^}]*overflow-y:\s*auto/s);
  assert.match(mobileCss, /100dvh/);
  assert.doesNotMatch(css, /\.hbg-local-ai-toast/);
  assert.doesNotMatch(source, /hbg-local-ai-toast/);
});

test("CORE IA notifies download progress, completion and errors, and prevents duplicate install clicks", () => {
  const source = readFileSync(new URL("./universo.tsx", import.meta.url), "utf8");
  assert.match(source, /notifyLocalAI\("Preparando descarga de IA local/);
  assert.match(source, /notifyLocalAI\(progressText\)/);
  assert.match(source, /notifyLocalAI\([\s\S]*IA local instalada, verificada y guardada para próximos inicios/);
  assert.match(source, /notifyLocalAI\(message, "error"\)/);
  assert.match(source, /onClick=\{handleInstallLocalAI\} disabled=\{localAIStatus\.state === "loading"\}/);
});


test("unified splash install remains reachable from the HBG dashboard", () => {
  const landing = readFileSync(new URL("../components/UniversoLanding.tsx", import.meta.url), "utf8");
  const install = readFileSync(new URL("../components/InstallUnified.tsx", import.meta.url), "utf8");
  const selector = readFileSync(new URL("../core/aiLocalEngineSelector.ts", import.meta.url), "utf8");
  assert.match(landing, /Instalar aplicación/i);
  assert.match(landing, /setShowUnifiedInstall\(true\)/);
  assert.match(landing, /UNIVERSO HBG/i);
  assert.match(landing, /<LazyInstallUnified/);
  assert.match(landing, /lazy\(\(\) =>\s*import\("\.\/InstallUnified"\)/);
  assert.match(install, /Solo app \(2 MB · 5 seg\) · IA después/);
  assert.match(install, /App \+ IA ligera \(~105 MB\) · Recomendado red lenta/);
  assert.match(install, /App \+ IA completa \(~271 MB\) · Mejor calidad/);
  assert.match(install, /useState<InstallChoice>\("light"\)/);
  assert.match(install, /selectedOption === "app"/);
  assert.match(install, /initLocalAI\(onProgress, controller\.signal, selectedOption\)/);
  assert.match(selector, /installModel === "light"/);
  assert.match(selector, /installModel === "complete"/);
  assert.match(install, /progressText/);
});

test("HBG cosmic dashboard preserves public module routes, profile sections and Core/install access", () => {
  const landing = readFileSync(new URL("../components/UniversoLanding.tsx", import.meta.url), "utf8");
  const css = readFileSync(new URL("../styles/hbg-home-dashboard.css", import.meta.url), "utf8");

  assert.match(landing, /hbg-home-dashboard/);
  assert.match(landing, /hbg-home-hero/);
  assert.match(landing, /UNIVERSO <strong>HBG<\/strong>/);
  assert.match(landing, /id: "instinto"[\s\S]*onSelect\("instinto" as ModuleId\)/);
  assert.match(landing, /id: "vibra"[\s\S]*onSelect\("vibra" as ModuleId\)/);
  assert.match(landing, /id: "music"[\s\S]*onSelect\("vibra" as ModuleId\)/);
  assert.match(landing, /id: "core"[\s\S]*setShowCore\(true\)/);
  assert.match(landing, /hbg-profile/);
  assert.match(landing, /hbg-dna/);
  assert.match(landing, /hbg-achievements/);
  assert.match(landing, /hbg-news/);
  assert.match(landing, /hbg-community/);
  assert.match(landing, /HBG CORE/);
  assert.match(landing, /onVoiceToggle/);
  assert.match(landing, /<LazyInstallUnified/);
  assert.match(css, /\.hbg-home-dashboard/);
  assert.match(css, /@media\(max-width:650px\)/);
  assert.match(css, /prefers-reduced-motion:reduce/);
});
