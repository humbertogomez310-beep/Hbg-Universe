import { createInstintoBackup, parseInstintoBackup } from "./instintoBackup.ts";
import assert from "node:assert/strict";
import test from "node:test";
import {
  addSpeechCorrection,
  applySpeechCorrections,
  createInstintoLearningProfile,
  definePersonalWord,
  learnFromText,
  parseInstintoLearningProfile,
  removePersonalWord,
  setLearningEnabled,
  setVoiceLearningEnabled,
} from "./instintoLearning.ts";

test("learns recurring personal vocabulary without retaining raw source text", () => {
  const profile = learnFromText(createInstintoLearningProfile(), "Chispear mi chispear y confianza", "typed", "2026-11-28T12:00:00.000Z");
  assert.equal(profile.words.find((word) => word.term === "chispear")?.count, 2);
  assert.equal(profile.words.find((word) => word.term === "confianza")?.count, 1);
  assert.equal("text" in profile, false);
});
test("learns recurring two- and three-word expressions without keeping the original sentence", () => {
  const profile = learnFromText(createInstintoLearningProfile(), "mi propia manera de crear mi propia manera", "typed");
  assert.equal(profile.phrases.find((item) => item.phrase === "mi propia manera")?.count, 2);
  assert.equal(profile.phrases.find((item) => item.phrase === "mi propia manera de")?.count, undefined);
  assert.equal("text" in profile, false);
});
test("keeps manual meanings when later learning observes the same word", () => {
  const defined = definePersonalWord(createInstintoLearningProfile(), "Chispear", "Comenzar una idea musical", "2026-11-28T12:00:00.000Z");
  const learned = learnFromText(defined, "Hoy quiero chispear", "creative", "2026-11-29T12:00:00.000Z");
  assert.equal(learned.words.find((word) => word.term === "chispear")?.meaning, "Comenzar una idea musical");
  assert.equal(learned.words.find((word) => word.term === "chispear")?.count, 2);
});
test("normalizes and bounds imported profiles", () => {
  const profile = parseInstintoLearningProfile({ enabled: false, words: [{ term: "  ÁRBOL! ", count: 4, sources: ["voice", "bad"], manual: true }], speechCorrections: [] });
  assert.equal(profile.enabled, false);
  assert.equal(profile.words[0].term, "árbol");
  assert.deepEqual(profile.words[0].sources, ["voice"]);
});
test("voice corrections apply whole phrases without corrupting substrings", () => {
  const profile = addSpeechCorrection(createInstintoLearningProfile(), "instino", "INSTINTO");
  assert.equal(applySpeechCorrections("oye instino, abre instino ahora", profile), "oye INSTINTO, abre INSTINTO ahora");
  assert.equal(applySpeechCorrections("destino", profile), "destino");
});
test("voice corrections are disabled independently from general learning", () => {
  const profile = setVoiceLearningEnabled(addSpeechCorrection(createInstintoLearningProfile(), "vibra", "VIBRA PRO"), false);
  assert.equal(applySpeechCorrections("abre vibra", profile), "abre vibra");
});
test("disabled learning does not learn from new text", () => {
  const profile = setLearningEnabled(createInstintoLearningProfile(), false);
  assert.equal(learnFromText(profile, "palabra nueva", "voice").words.length, 0);
});
test("user can remove personal dictionary entries", () => {
  const profile = definePersonalWord(createInstintoLearningProfile(), "Chispear", "Significado");
  assert.equal(removePersonalWord(profile, "chispear").words.length, 0);
});

test("full INSTINTO backups preserve the personal learning profile and old backups remain compatible", () => {
  const profile = definePersonalWord(createInstintoLearningProfile(), "chispear", "Comenzar una idea musical");
  const backup = createInstintoBackup([], [], [], { title: "", content: "", category: "notas", tags: [] }, undefined, profile);
  assert.equal(parseInstintoBackup(backup).learningProfile?.words[0].meaning, "Comenzar una idea musical");
  const legacy = createInstintoBackup([], [], [], { title: "", content: "", category: "notas", tags: [] });
  assert.equal(parseInstintoBackup(legacy).learningProfile, undefined);
});
