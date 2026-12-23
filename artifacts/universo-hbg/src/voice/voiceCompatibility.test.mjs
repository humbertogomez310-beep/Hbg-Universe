import assert from "node:assert/strict";
import test from "node:test";
import {
  classifyVoiceError,
  detectVoiceAvailability,
  detectVoicePlatform,
  getVoiceErrorGuidance,
} from "./voiceCompatibility.ts";

test("classifies permission denied, missing microphone, unsupported browser, and blocked service distinctly", () => {
  assert.equal(classifyVoiceError("not-allowed"), "permission-denied");
  assert.equal(classifyVoiceError("audio-capture"), "microphone-unavailable");
  assert.equal(classifyVoiceError("unsupported"), "browser-unsupported");
  assert.equal(classifyVoiceError("service-not-allowed"), "recognition-service-blocked");
});

test("detects Android Chrome, iOS Safari, and desktop from user agent", () => {
  assert.equal(detectVoicePlatform("Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/130.0 Mobile Safari/537.36"), "android-chrome");
  assert.equal(detectVoicePlatform("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile Safari/604.1"), "ios-safari");
  assert.equal(detectVoicePlatform("Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130.0"), "desktop");
});

test("permission-denied guidance contains platform-specific re-enable instructions", () => {
  assert.match(getVoiceErrorGuidance("not-allowed", "android-chrome"), /Permisos → Micrófono → Permitir/);
  assert.match(getVoiceErrorGuidance("not-allowed", "ios-safari"), /Ajustes → Apps → Safari → Micrófono/);
  assert.match(getVoiceErrorGuidance("not-allowed", "desktop"), /candado\/controles/);
});

test("distinguishes microphone unavailable, unsupported browser, and blocked recognition service", () => {
  assert.match(getVoiceErrorGuidance("audio-capture", "desktop"), /Micrófono no disponible/);
  assert.match(getVoiceErrorGuidance("unsupported", "android-chrome"), /Actualiza Chrome/);
  assert.match(getVoiceErrorGuidance("service-not-allowed", "ios-safari"), /Servicio de reconocimiento bloqueado/);
});

test("detects speech recognition, synthesis, and installed synthesis voices", () => {
  assert.deepEqual(
    detectVoiceAvailability(true, true, 3),
    { speechRecognition: true, speechSynthesis: true, availableSynthesisVoices: 3 },
  );
  assert.deepEqual(
    detectVoiceAvailability(false, false, -1),
    { speechRecognition: false, speechSynthesis: false, availableSynthesisVoices: 0 },
  );
});
