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

test("voice conversation retains both sides, is bounded, readable, and copyable", () => {
  const source = readFileSync(new URL("./VoiceCommandBar.tsx", import.meta.url), "utf8");
  assert.match(source, /MAX_CONVERSATION_MESSAGES = 50/);
  assert.match(source, /appendConversationMessage\("user", recognizedText\)/);
  assert.match(source, /appendConversationMessage\("assistant", response\)/);
  assert.match(source, /Historial de conversación por voz/);
  assert.match(source, /copyConversation/);
  assert.match(source, /navigator\.clipboard\?\.writeText/);
  assert.match(source, /document\.execCommand\("copy"\)/);
  assert.match(source, /userSelect: "text"/);
  assert.match(source, /whiteSpace: "pre-wrap"/);
});

test("conversation history is saved locally on device and never sent to remote services", () => {
  const source = readFileSync(new URL("./VoiceCommandBar.tsx", import.meta.url), "utf8");
  assert.match(source, /hbg_voice_conversation_owner_v1/);
  assert.match(source, /hbg_voice_conversation_user_v1/);
  assert.match(source, /loadVoiceConversation/);
  assert.match(source, /localStorage[.]setItem/);
  assert.doesNotMatch(source, /fetch\([^)]*conversation/i);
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
