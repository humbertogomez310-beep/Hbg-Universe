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
    const { _resetForTests } = await import("./learning.ts");
    _resetForTests();
  }
});

test("loadSharedLearningProfile no persiste perfil vacío cuando IndexedDB falla", async () => {
  const { hbgCore } = await import("./hbgCore.ts");
  const { loadSharedLearningProfile, _resetForTests } = await import("./learning.ts");

  try { hbgCore.init(); } catch { /* init puede no ser idempotente */ }

  const originalRecall = hbgCore.recall;
  const originalRemember = hbgCore.remember;
  const rememberCalls = [];
  let isolationAvailable = false;

  try {
    hbgCore.recall = () => undefined;
    hbgCore.remember = (key, value) => { rememberCalls.push({ key, value }); };
    const probe = hbgCore.recall("__probe__");
    hbgCore.remember("__probe__", "value");
    if (probe === undefined && rememberCalls.length === 1) {
      isolationAvailable = true;
      rememberCalls.length = 0;
    } else {
      try { hbgCore.init(); } catch { /* ignore */ }
      hbgCore.recall = () => undefined;
      hbgCore.remember = (key, value) => { rememberCalls.push({ key, value }); };
      const probe2 = hbgCore.recall("__probe__");
      hbgCore.remember("__probe2__", "value");
      if (probe2 === undefined && rememberCalls.length === 1) {
        isolationAvailable = true;
        rememberCalls.length = 0;
      }
    }
  } catch {
    // Asignación falló (frozen). isolationAvailable queda false.
  }

  const previousIDB = Object.getOwnPropertyDescriptor(globalThis, "indexedDB");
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
    _resetForTests();

    const profile = await loadSharedLearningProfile();
    assert.equal(profile.version, 1, "loadSharedLearningProfile debe devolver un perfil v1");
    assert.deepEqual(profile.words, [], "el perfil debe estar vacío cuando IndexedDB falla");

    if (isolationAvailable) {
      const SHARED_KEY = "hbg.learning.shared.profile.v1";
      const persistedCalls = rememberCalls.filter((c) => c.key === SHARED_KEY);
      assert.equal(
        persistedCalls.length,
        0,
        `hbgCore.remember NO debe ser llamado con SHARED_LEARNING_KEY cuando IndexedDB falla ` +
        `(llamado ${persistedCalls.length} vez/veces)`,
      );
    }
  } finally {
    try { hbgCore.recall = originalRecall; } catch { /* frozen */ }
    try { hbgCore.remember = originalRemember; } catch { /* frozen */ }
    if (previousIDB) Object.defineProperty(globalThis, "indexedDB", previousIDB);
    else delete globalThis.indexedDB;
    _resetForTests();
  }
});
