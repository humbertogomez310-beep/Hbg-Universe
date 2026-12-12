import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { isPersistentVoiceError } from "./voiceCommandUi.ts";

test("voice errors are identified without misclassifying successful responses", () => {
  assert.equal(isPersistentVoiceError("Reproduciendo."), false);
  assert.equal(isPersistentVoiceError("Objetivo musical actualizado: romántica."), false);
  assert.equal(isPersistentVoiceError("No se pudo reproducir."), true);
  assert.equal(isPersistentVoiceError("No entendí el comando."), true);
  assert.equal(isPersistentVoiceError("Esa operación requiere una sesión autorizada."), true);
});

test("voice console is integrated, persistent, and hands-free messages need no manual dismissal", () => {
  const source = readFileSync(new URL("./VoiceCommandBar.tsx", import.meta.url), "utf8");
  assert.match(source, /className="hbg-voice-console"/);
  assert.doesNotMatch(source, /position:\s*"fixed"/);
  assert.doesNotMatch(source, /VOICE_RESPONSE_DISMISS_MS/);
  assert.match(source, /!handsFreeEnabled && !dismissedError/);
});

test("voice interaction shows the recognized command and response in a temporary card", () => {
  const source = readFileSync(new URL("./VoiceCommandBar.tsx", import.meta.url), "utf8");
  assert.match(source, /recentInteraction/);
  assert.match(source, /TE ESCUCHÉ:/);
  assert.match(source, /HBG:/);
  assert.match(source, /showRecentInteraction\(recognizedText, response\)/);
  assert.match(source, /userSelect: "text"/);
  assert.match(source, /8_000/);
  assert.doesNotMatch(source, /Historial de conversación por voz/);
});

test("ordinary command errors are temporary while device microphone errors remain persistent", () => {
  const source = readFileSync(new URL("./VoiceCommandBar.tsx", import.meta.url), "utf8");
  assert.match(source, /short-lived interaction card/);
  assert.doesNotMatch(source, /setPersistentError\(response\)/);
  assert.match(source, /setPersistentError\("Este dispositivo no ofrece reconocimiento/);
});

test("voice interaction history is not persisted and legacy chat data is cleared", () => {
  const source = readFileSync(new URL("./VoiceCommandBar.tsx", import.meta.url), "utf8");
  assert.match(source, /hbg_voice_conversation_owner_v1/);
  assert.match(source, /hbg_voice_conversation_user_v1/);
  assert.match(source, /localStorage\.removeItem/);
  assert.doesNotMatch(source, /loadVoiceConversation/);
  assert.doesNotMatch(source, /localStorage\.setItem\(conversationStorageKey/);
  assert.doesNotMatch(source, /fetch\([^)]*conversation/i);
});

test("voice cancellation bypasses the normal queue and requests HBG Core abort", () => {
  const source = readFileSync(new URL("./VoiceCommandBar.tsx", import.meta.url), "utf8");
  const cancelIndex = source.indexOf('if (interpretation.action.type === "CANCEL")');
  const queueIndex = source.indexOf("commandQueueRef.current.push(text)");
  assert.ok(cancelIndex >= 0 && queueIndex > cancelIndex, "cancellation is handled before queue insertion");
  assert.match(source, /commandQueueRef\.current\.length = 0/);
  assert.match(source, /hbgCore\.cancelPending\(\)/);
  assert.match(source, /La tarea sigue en curso y todavía no ha confirmado/);
});

test("native Android receives active-task boundaries for cancellation gating", () => {
  const source = readFileSync(new URL("./VoiceCommandBar.tsx", import.meta.url), "utf8");
  assert.match(source, /setVoiceTaskActive\?\.\(true\)/);
  assert.match(source, /setVoiceTaskActive\?\.\(false\)/);
});

test("Android hands-free standby restores VIBRA volume outside active voice interactions", () => {
  const source = readFileSync(new URL("./VoiceCommandBar.tsx", import.meta.url), "utf8");
  assert.match(source, /shouldDuckForVoiceInteraction\(\{/);
  assert.doesNotMatch(source, /const voiceSessionActive = handsFreeEnabled \|\|/);
  assert.match(source, /browserListening: browserVoice\.listening/);
});

test("voice commands retain browser capture and add native Android hands-free", () => {
  const source = readFileSync(new URL("./VoiceCommandBar.tsx", import.meta.url), "utf8");
  assert.match(source, /useVoiceCapture/);
  assert.match(source, /browserVoice\.start\(\)/);
  assert.match(source, /browserVoice\.cancel\(\)/);
  assert.match(source, /isVoiceWakeAvailable/);
  assert.match(source, /startVoiceWake/);
  assert.match(source, /window\.speechSynthesis\.speak/);
  assert.match(source, /no garantiza procesamiento local/);
});


test("Android requests the preferred offline speech model instead of failing when Spanish is missing", () => {
  const nativeService = readFileSync(new URL("../../../../native/vibra-android/app/src/main/java/com/hbg/universe/VoiceWakeService.kt", import.meta.url), "utf8");
  const localeSelector = readFileSync(new URL("../../../../native/vibra-android/app/src/main/java/com/hbg/universe/SpeechLocaleSelector.kt", import.meta.url), "utf8");
  assert.match(nativeService, /supportedOnDeviceLanguages/);
  assert.match(nativeService, /triggerModelDownload/);
  assert.match(nativeService, /ModelDownloadListener/);
  assert.match(nativeService, /offline-language-download-progress/);
  assert.match(nativeService, /offline-language-ready-/);
  assert.match(localeSelector, /selectPreferredLanguage/);
  assert.match(nativeService, /createOnDeviceSpeechRecognizer/);
  assert.match(nativeService, /primaryDeviceLanguage.equals\("es"/);
  assert.doesNotMatch(nativeService, /createSpeechRecognizer\(this\)/);
});

test("HBG Core chat keeps a reachable text composer and can request the voice console", () => {
  const core = readFileSync(new URL("../modules/universo.tsx", import.meta.url), "utf8");
  const voice = readFileSync(new URL("./VoiceCommandBar.tsx", import.meta.url), "utf8");
  assert.match(core, /className="hbg-core-chat-history"/);
  assert.match(core, /className="hbg-core-chat-composer"/);
  assert.match(core, /enterKeyHint="send"/);
  assert.match(core, /Hablar con HBG Core/);
  assert.match(core, /hbg:voice-toggle/);
  assert.match(voice, /addEventListener\("hbg:voice-toggle"/);
  assert.match(core, /onSubmit=\{\(event\) =>/);
});

test("Android Back closes the voice command catalog and HBG Core panel before leaving the app", () => {
  const voice = readFileSync(new URL("./VoiceCommandBar.tsx", import.meta.url), "utf8");
  const shell = readFileSync(new URL("../ui/Shell.tsx", import.meta.url), "utf8");
  const landing = readFileSync(new URL("../components/UniversoLanding.tsx", import.meta.url), "utf8");
  assert.match(voice, /hbgVoiceCommands: true/);
  assert.match(voice, /data-hbg-back-layer="voice-commands"/);
  assert.match(voice, /const closeCommands = \(\) =>/);
  assert.match(shell, /data-hbg-back-layer="voice-commands"/);
  assert.match(shell, /data-hbg-back-layer="core-panel"/);
  assert.match(landing, /data-hbg-back-layer="core-panel"/);
  assert.match(landing, /hbgCorePanel: true/);
  assert.match(landing, /const closeCore = \(\) =>/);
});

test("Android keyboard resize and IME insets are applied to the WebView", () => {
  const activity = readFileSync(new URL("../../../../native/vibra-android/app/src/main/java/com/hbg/universe/MainActivity.kt", import.meta.url), "utf8");
  const manifest = readFileSync(new URL("../../../../native/vibra-android/app/src/main/AndroidManifest.xml", import.meta.url), "utf8");
  const mobile = readFileSync(new URL("../styles/mobile.css", import.meta.url), "utf8");
  assert.match(activity, /SOFT_INPUT_ADJUST_RESIZE/);
  assert.match(activity, /WindowInsetsCompat\.Type\.ime\(\)/);
  assert.match(manifest, /windowSoftInputMode="adjustResize"/);
  assert.match(mobile, /hbg-core-chat-composer/);
  assert.match(mobile, /safe-area-inset-bottom/);
});
