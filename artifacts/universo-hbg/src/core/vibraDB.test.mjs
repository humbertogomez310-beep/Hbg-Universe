import assert from "node:assert/strict";
import test from "node:test";
import { deleteTrackLyrics, getAudioDuration, getTrackLyrics, isStorageQuotaExceeded, saveAudioBlob, saveTrackLyrics } from "./vibraDB.ts";

function installAudioMock({ emitMetadata = true, duration = 123 } = {}) {
  const originalAudio = globalThis.Audio;
  const hadAudio = Object.hasOwn(globalThis, "Audio");
  const originalCreate = URL.createObjectURL;
  const originalRevoke = URL.revokeObjectURL;
  const revoked = [];
  let instance;
  class MockAudio {
    constructor() {
      instance = this;
      this.duration = duration;
      this.listeners = new Map();
      this.muted = false;
      this.volume = 1;
      this.paused = false;
      this.currentSrc = "";
    }
    addEventListener(name, listener) { this.listeners.set(name, listener); }
    removeEventListener(name, listener) {
      if (this.listeners.get(name) === listener) this.listeners.delete(name);
    }
    set src(value) {
      this.currentSrc = value;
      if (emitMetadata) queueMicrotask(() => this.listeners.get("loadedmetadata")?.());
    }
    get src() { return this.currentSrc; }
    pause() { this.paused = true; }
    removeAttribute(name) { if (name === "src") this.currentSrc = ""; }
    load() {}
  }
  globalThis.Audio = MockAudio;
  URL.createObjectURL = () => "blob:vibra-scan-test";
  URL.revokeObjectURL = (url) => revoked.push(url);
  return {
    instance: () => instance,
    revoked,
    restore() {
      if (hadAudio) globalThis.Audio = originalAudio;
      else delete globalThis.Audio;
      URL.createObjectURL = originalCreate;
      URL.revokeObjectURL = originalRevoke;
    },
  };
}

function replaceIndexedDB(value) {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, "indexedDB");
  Object.defineProperty(globalThis, "indexedDB", {
    configurable: true,
    value,
  });
  return () => {
    if (descriptor) Object.defineProperty(globalThis, "indexedDB", descriptor);
    else delete globalThis.indexedDB;
  };
}

test("VIBRA identifies IndexedDB quota errors across browser error shapes", () => {
  assert.equal(isStorageQuotaExceeded(new DOMException("quota", "QuotaExceededError")), true);
  assert.equal(isStorageQuotaExceeded({ name: "QuotaExceededError" }), true);
  assert.equal(isStorageQuotaExceeded(new Error("unrelated failure")), false);
  assert.equal(isStorageQuotaExceeded(null), false);
});

test("audio metadata probe is muted and releases the media element and Blob URL", async () => {
  const mock = installAudioMock();
  try {
    assert.equal(await getAudioDuration(new Blob(["audio"])), 123);
    assert.equal(mock.instance().muted, true);
    assert.equal(mock.instance().volume, 0);
    assert.equal(mock.instance().paused, true);
    assert.equal(mock.instance().src, "");
    assert.deepEqual(mock.revoked, ["blob:vibra-scan-test"]);
  } finally {
    mock.restore();
  }
});

test("audio metadata probe rejects after its deadline and still cleans up", async () => {
  const mock = installAudioMock({ emitMetadata: false });
  try {
    await assert.rejects(
      getAudioDuration(new Blob(["audio"]), 5),
      /Tiempo de espera agotado/,
    );
    assert.equal(mock.instance().paused, true);
    assert.equal(mock.instance().src, "");
    assert.deepEqual(mock.revoked, ["blob:vibra-scan-test"]);
  } finally {
    mock.restore();
  }
});

test("VIBRA IndexedDB rejects a blocked upgrade and closes a late connection", async () => {
  let openRequest;
  let closed = false;
  const restore = replaceIndexedDB({
    open() {
      openRequest = {};
      return openRequest;
    },
  });
  try {
    const pending = saveAudioBlob("track-1", new Blob(["audio"]));
    openRequest.onblocked?.();
    openRequest.result = { close() { closed = true; } };
    openRequest.onsuccess?.();
    await assert.rejects(pending, /bloqueada por otra pestaña/i);
    assert.equal(closed, true);
  } finally {
    restore();
  }
});

test("VIBRA IndexedDB closes its connection on versionchange", async () => {
  let openRequest;
  let operationRequest;
  let transaction;
  let closeCount = 0;
  const database = {
    close() { closeCount += 1; },
    transaction() {
      operationRequest = {};
      transaction = {
        objectStore() {
          return { put() { return operationRequest; } };
        },
      };
      return transaction;
    },
  };
  const restore = replaceIndexedDB({
    open() {
      openRequest = {};
      return openRequest;
    },
  });
  try {
    const pending = saveAudioBlob("track-2", new Blob(["audio"]));
    openRequest.result = database;
    openRequest.onsuccess?.();
    await Promise.resolve();
    operationRequest.onsuccess?.();
    transaction.oncomplete?.();
    await pending;

    assert.equal(closeCount, 1);
    database.onversionchange?.();
    assert.equal(closeCount, 2);
  } finally {
    restore();
  }
});


test("VIBRA track lyrics persist in the existing app_state store without a schema upgrade", async () => {
  const stores = new Map();
  const versions = [];
  const database = {
    objectStoreNames: { contains(name) { return stores.has(name); } },
    createObjectStore(name) { stores.set(name, new Map()); },
    close() {},
    transaction(storeName) {
      const transaction = {};
      transaction.objectStore = (name) => {
        const store = stores.get(name);
        if (!store) throw new Error("Missing object store: " + name);
        return {
          put(value, key) {
            const request = {};
            queueMicrotask(() => {
              store.set(key, value);
              request.result = key;
              request.onsuccess?.();
              transaction.oncomplete?.();
            });
            return request;
          },
          get(key) {
            const request = {};
            queueMicrotask(() => {
              request.result = store.get(key);
              request.onsuccess?.();
              transaction.oncomplete?.();
            });
            return request;
          },
          delete(key) {
            const request = {};
            queueMicrotask(() => {
              store.delete(key);
              request.onsuccess?.();
              transaction.oncomplete?.();
            });
            return request;
          },
        };
      };
      return transaction;
    },
  };
  const restore = replaceIndexedDB({
    open(_name, version) {
      versions.push(version);
      const request = { result: database };
      queueMicrotask(() => {
        request.onupgradeneeded?.({ target: { result: database } });
        request.onsuccess?.();
      });
      return request;
    },
  });
  try {
    await saveTrackLyrics("track-lyrics-1", "[00:01.00]Primera línea");
    assert.equal(await getTrackLyrics("track-lyrics-1"), "[00:01.00]Primera línea");
    await deleteTrackLyrics("track-lyrics-1");
    assert.equal(await getTrackLyrics("track-lyrics-1"), null);
    assert.ok(versions.every((version) => version === 2));
    assert.deepEqual([...stores.keys()].sort(), ["app_state", "audio_files", "track_meta"]);
  } finally {
    restore();
  }
});
