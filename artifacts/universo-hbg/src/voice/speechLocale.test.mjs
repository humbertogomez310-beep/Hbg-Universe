import assert from "node:assert/strict";
import test from "node:test";
import {
  normalizeSpeechLocale,
  resolveSpeechLocale,
  resolveSpeechLocaleCandidates,
  selectSpeechSynthesisVoice,
} from "./speechLocale.ts";

test("speech locale uses the exact device locale when available", () => {
  assert.equal(resolveSpeechLocale("es-MX", ["en-US"]), "es-MX");
});

test("speech locale falls back to the first valid device-preferred language", () => {
  assert.equal(resolveSpeechLocale("not a locale", ["fr-CA", "en-US"]), "fr-CA");
});

test("speech locale canonicalizes underscore tags and rejects undefined", () => {
  assert.equal(normalizeSpeechLocale("pt_BR"), "pt-BR");
  assert.equal(normalizeSpeechLocale("und"), null);
  assert.equal(normalizeSpeechLocale(""), null);
});

test("speech locale has a neutral fallback when the device exposes no locale", () => {
  assert.equal(resolveSpeechLocale(null, []), "en");
});

test("speech recognition fallback tries device preferences before base language tags", () => {
  assert.deepEqual(
    resolveSpeechLocaleCandidates("es-MX", ["en-US"]),
    ["es-MX", "en-US", "es", "en"],
  );
});

test("speech synthesis chooses exact locale, then same language, then device default", () => {
  const voices = [
    { lang: "en-US", default: false },
    { lang: "es-ES", default: false },
    { lang: "fr-FR", default: true },
  ];
  assert.equal(selectSpeechSynthesisVoice(voices, "es-ES"), voices[1]);
  assert.equal(selectSpeechSynthesisVoice(voices, "es-MX"), voices[1]);
  assert.equal(selectSpeechSynthesisVoice(voices, "de-DE"), voices[2]);
});

test("speech synthesis reports no voice when the device provides none", () => {
  assert.equal(selectSpeechSynthesisVoice([], "es-MX"), null);
});
