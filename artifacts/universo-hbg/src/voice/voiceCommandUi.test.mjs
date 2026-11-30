import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";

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
});

test("conversation history is local to the mounted app and never written to remote services", () => {
  const source = readFileSync(new URL("./VoiceCommandBar.tsx", import.meta.url), "utf8");
  assert.match(source, /Conversación efímera y local/);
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
