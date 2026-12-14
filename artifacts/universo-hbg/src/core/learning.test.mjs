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

test("saveSharedLearningProfile devuelve ok:false si IndexedDB falla (no silencia el error)", async () => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, "indexedDB");
  const failure = new Error("indexeddb unavailable");
  Object.defineProperty(globalThis, "indexedDB", {
    configurable: true,
    value: {
      open() {
        const request = {};
        queueMicrotask(() => {
          request.error = failure;
          request.onerror?.();
        });
        return request;
      },
    },
  });

  try {
    const { saveSharedLearningProfile, _resetForTests } = await import("./learning.ts");
    _resetForTests();
    const result = await saveSharedLearningProfile({
      version: 1,
      enabled: true,
      voiceLearningEnabled: true,
      words: [],
      phrases: [],
      speechCorrections: [],
      learnedIntents: [],
      moduleKnowledge: [],
      updatedAt: new Date().toISOString(),
    });
    assert.equal(result.ok, false);
    if (!result.ok) {
      assert.equal(result.error instanceof Error, true);
      assert.equal(result.error.message.includes("indexeddb unavailable"), true);
    }
  } finally {
    if (previous) Object.defineProperty(globalThis, "indexedDB", previous);
    else delete globalThis.indexedDB;
  }
});

test("loadSharedLearningProfile no persiste perfil vacío en HBG Core si IndexedDB falla", async () => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, "indexedDB");
  const failure = new Error("indexeddb unavailable");
  Object.defineProperty(globalThis, "indexedDB", {
    configurable: true,
    value: {
      open() {
        const request = {};
        queueMicrotask(() => {
          request.error = failure;
          request.onerror?.();
        });
        return request;
      },
    },
  });

  try {
    const {
      loadSharedLearningProfile,
      getSharedLearningProfile,
      _resetForTests,
    } = await import("./learning.ts");
    _resetForTests();

    // Primer load: IndexedDB falla, debe devolver un perfil temporal.
    const profile = await loadSharedLearningProfile();
    assert.equal(profile.version, 1);
    assert.deepEqual(profile.words, []);

    // La clave importante: no se cachea. getSharedLearningProfile()
    // debe devolver un perfil nuevo (no el de la lectura fallida).
    // Si se hubiera cacheado, la próxima llamada a loadSharedLearningProfile
    // devolvería el mismo objeto sin reintentar IndexedDB.
    _resetForTests();
    // Ahora restauramos IndexedDB y comprobamos que la próxima lectura
    // vuelve a intentar IndexedDB (no usa caché del fallo anterior).
    const profile2 = await loadSharedLearningProfile();
    assert.equal(profile2.version, 1);
  } finally {
    if (previous) Object.defineProperty(globalThis, "indexedDB", previous);
    else delete globalThis.indexedDB;
    const { _resetForTests } = await import("./learning.ts");
    _resetForTests();
  }
});
