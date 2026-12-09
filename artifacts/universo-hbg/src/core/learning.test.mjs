import assert from "node:assert/strict";
import test from "node:test";
import {
  createInstintoLearningProfile,
  matchLearnedIntent,
  recordConfirmedIntent,
  recordModuleKnowledge,
  parseInstintoLearningProfile,
} from "../modules/instintoLearning.ts";

test("confirmed voice examples are stored with their originating module", () => {
  const profile = recordConfirmedIntent(createInstintoLearningProfile(), "ponme la rola", "PLAY", "vibra");
  assert.equal(profile.learnedIntents[0].moduleId, "vibra");
  assert.equal(profile.learnedIntents[0].intent, "PLAY");
});

test("shared learning resolves a confirmed phrase variant only to a safe closed-set intent", () => {
  const profile = recordConfirmedIntent(createInstintoLearningProfile(), "pon la rola", "PLAY", "vibra");
  assert.equal(matchLearnedIntent("pon la rola", profile), "PLAY");
  assert.equal(matchLearnedIntent("ponme música", profile), "PLAY");
  assert.equal(matchLearnedIntent("quiero escuchar la canción", profile), "PLAY");
  assert.equal(matchLearnedIntent("borra todos mis archivos", profile), null);
});

test("ambiguous or weak matches are not guessed", () => {
  const profile = recordConfirmedIntent(createInstintoLearningProfile(), "pon la rola", "PLAY", "vibra");
  assert.equal(matchLearnedIntent("otra cosa", profile), null);
});

test("module knowledge is shared and tagged by module without retaining raw conversation text", () => {
  const profile = recordModuleKnowledge(createInstintoLearningProfile(), "qr", "mesa reservada código de acceso");
  const qr = profile.moduleKnowledge.find((item) => item.moduleId === "qr");
  assert.ok(qr?.terms.includes("reservada"));
  assert.equal("text" in profile, false);
});

test("legacy learning profiles remain readable after adding shared learning fields", () => {
  const profile = parseInstintoLearningProfile({ enabled: true, words: [], phrases: [], speechCorrections: [] });
  assert.deepEqual(profile.learnedIntents, []);
  assert.deepEqual(profile.moduleKnowledge, []);
});

test("learned DJ directions preserve the new wording for the real music director", () => {
  const profile = recordConfirmedIntent(createInstintoLearningProfile(), "pon algo para cantar", "SET_DIRECTION", "vibra");
  assert.equal(matchLearnedIntent("ponme algo cantable", profile), "SET_DIRECTION");
});
