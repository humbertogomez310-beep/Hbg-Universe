import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { HBGCore, hbgCore } from "./hbgCore.ts";
import {
  _resetForTests,
  ensureLearningMemorySubscription,
  getSharedLearningProfile,
  learnConfirmedVoiceIntent,
  saveSharedLearningProfile,
} from "./learning.ts";
import {
  createInstintoLearningProfile,
  recordConfirmedIntent,
} from "../modules/instintoLearning.ts";

const SHARED_LEARNING_KEY = "hbg.learning.shared.profile.v1";

function profileWithPhrase(phrase) {
  return recordConfirmedIntent(
    createInstintoLearningProfile(),
    phrase,
    "PLAY",
    "vibra",
  );
}

afterEach(() => {
  _resetForTests();
  hbgCore.forgetMemory(SHARED_LEARNING_KEY);
});

test("un cambio de otra clave no modifica el perfil compartido en caché", () => {
  const original = profileWithPhrase("pon la rola");
  hbgCore.remember(SHARED_LEARNING_KEY, original);

  const cached = getSharedLearningProfile();
  hbgCore.remember("hbg.learning.unrelated.test", { value: true });

  assert.strictEqual(getSharedLearningProfile(), cached);
  assert.equal(getSharedLearningProfile().learnedIntents[0].phrase, "pon la rola");
  hbgCore.forgetMemory("hbg.learning.unrelated.test");
});

test("un cambio externo de SHARED_LEARNING_KEY actualiza cachedProfile", () => {
  hbgCore.remember(SHARED_LEARNING_KEY, profileWithPhrase("pon la rola"));
  const before = getSharedLearningProfile();
  const external = profileWithPhrase("enciende la música");

  hbgCore.remember(SHARED_LEARNING_KEY, external);

  const after = getSharedLearningProfile();
  assert.notStrictEqual(after, before);
  assert.equal(after.learnedIntents[0].phrase, "enciende la musica");
});

test("eliminar SHARED_LEARNING_KEY invalida cachedProfile", () => {
  hbgCore.remember(SHARED_LEARNING_KEY, profileWithPhrase("pon la rola"));
  assert.equal(getSharedLearningProfile().learnedIntents.length, 1);

  assert.equal(hbgCore.forgetMemory(SHARED_LEARNING_KEY), true);

  assert.equal(getSharedLearningProfile().learnedIntents.length, 0);
});

test("saveSharedLearningProfile protege su remember interno y conserva la caché", async () => {
  const initial = profileWithPhrase("pon la rola");
  hbgCore.remember(SHARED_LEARNING_KEY, initial);
  getSharedLearningProfile();

  const originalRecall = hbgCore.recall;
  let sharedKeyReads = 0;
  hbgCore.recall = function (key) {
    if (key === SHARED_LEARNING_KEY) sharedKeyReads += 1;
    return originalRecall.call(this, key);
  };

  try {
    const next = profileWithPhrase("enciende la música");
    const result = await saveSharedLearningProfile(next);

    assert.equal(typeof result.ok, "boolean");
    if (!result.ok) assert.equal(result.error instanceof Error, true);
    assert.equal(sharedKeyReads, 0, "el listener no debe releer memoria durante una escritura interna");
    assert.equal(getSharedLearningProfile().learnedIntents[0].phrase, "enciende la musica");
  } finally {
    hbgCore.recall = originalRecall;
  }
});

test("dos llamadas a ensureLearningMemorySubscription crean una sola suscripción", () => {
  const originalSubscribe = hbgCore.subscribeMemory;
  let subscriptions = 0;
  hbgCore.subscribeMemory = function (subscriber) {
    subscriptions += 1;
    return originalSubscribe.call(this, subscriber);
  };

  try {
    ensureLearningMemorySubscription();
    ensureLearningMemorySubscription();
    assert.equal(subscriptions, 1);
  } finally {
    hbgCore.subscribeMemory = originalSubscribe;
  }
});

test("_resetForTests limpia cachedProfile y cancela la suscripción", () => {
  const original = profileWithPhrase("pon la rola");
  const replacement = profileWithPhrase("enciende la música");
  hbgCore.remember(SHARED_LEARNING_KEY, original);

  const originalSubscribe = hbgCore.subscribeMemory;
  let unsubscribed = false;
  hbgCore.subscribeMemory = function (subscriber) {
    const unsubscribe = originalSubscribe.call(this, subscriber);
    return () => {
      unsubscribed = true;
      unsubscribe();
    };
  };

  try {
    assert.equal(getSharedLearningProfile().learnedIntents[0].phrase, "pon la rola");
    _resetForTests();
    assert.equal(unsubscribed, true);

    hbgCore.remember(SHARED_LEARNING_KEY, replacement);
    assert.equal(getSharedLearningProfile().learnedIntents[0].phrase, "enciende la musica");
  } finally {
    hbgCore.subscribeMemory = originalSubscribe;
  }
});

test("suscribirse antes de init no notifica la carga inicial de memoria", () => {
  const previousWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  const previousBroadcastChannel = Object.getOwnPropertyDescriptor(globalThis, "BroadcastChannel");
  const seededProfile = profileWithPhrase("pon la rola");
  const envelope = {
    version: 2,
    entries: {
      [SHARED_LEARNING_KEY]: {
        value: seededProfile,
        deleted: false,
        revision: 1,
        updatedAt: Date.now(),
        writerId: "seeded-before-init",
      },
    },
  };
  const serialized = JSON.stringify(envelope);
  const localStorage = {
    getItem(key) {
      return key === "hbg_core_memory" ? serialized : null;
    },
    setItem() {},
    removeItem() {},
  };
  const fakeWindow = {
    localStorage,
    addEventListener() {},
    removeEventListener() {},
  };
  const core = new HBGCore();
  let notifications = 0;

  try {
    Object.defineProperty(globalThis, "window", {
      configurable: true,
      value: fakeWindow,
    });
    Object.defineProperty(globalThis, "BroadcastChannel", {
      configurable: true,
      value: undefined,
    });

    core.subscribeMemory(() => { notifications += 1; });
    core.init();

    assert.equal(notifications, 0, "merge de carga inicial no debe simular un cambio externo");
    assert.equal(core.recall(SHARED_LEARNING_KEY).learnedIntents[0].phrase, "pon la rola");

    core.remember("hbg.learning.after-init.test", { value: true });
    assert.equal(notifications, 1);
  } finally {
    // La instancia es local al test; HBGCore no expone dispose().
    if (previousWindow) Object.defineProperty(globalThis, "window", previousWindow);
    else delete globalThis.window;
    if (previousBroadcastChannel) Object.defineProperty(globalThis, "BroadcastChannel", previousBroadcastChannel);
    else delete globalThis.BroadcastChannel;
  }
});

test("learnConfirmedVoiceIntent parte del perfil actualizado y no pierde datos externos", async () => {
  const originalWarn = console.warn;
  console.warn = () => undefined;
  try {
    hbgCore.remember(SHARED_LEARNING_KEY, profileWithPhrase("pon la rola"));
    getSharedLearningProfile();

    const external = profileWithPhrase("enciende la música");
    hbgCore.remember(SHARED_LEARNING_KEY, external);

    const learned = learnConfirmedVoiceIntent("otra rola", "PLAY", "vibra");

    assert.deepEqual(
      learned.learnedIntents.map((item) => item.phrase).sort(),
      ["enciende la musica", "otra rola"].sort(),
    );
    await new Promise((resolve) => setImmediate(resolve));
  } finally {
    console.warn = originalWarn;
  }
});
