import assert from "node:assert/strict";
import test from "node:test";
import { HBGMemoryStore } from "./memory.ts";
import { HBGCore } from "./hbgCore.ts";

function withWindow(value, run) {
  const previous = globalThis.window;
  globalThis.window = value;
  try { run(); } finally { if (previous === undefined) delete globalThis.window; else globalThis.window = previous; }
}

async function withWindowAsync(value, run) {
  const previous = globalThis.window;
  globalThis.window = value;
  try { await run(); } finally { if (previous === undefined) delete globalThis.window; else globalThis.window = previous; }
}

function createStorage(initial = new Map()) {
  const values = initial;
  return { values, getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, value), removeItem: (key) => values.delete(key) };
}

test("persists values and migrates legacy object storage", () => {
  const storage = createStorage(new Map([["hbg_core_memory", JSON.stringify({ "preference.theme": "dark" })]]));
  withWindow({ localStorage: storage }, () => {
    const memory = new HBGMemoryStore(); memory.init();
    assert.equal(memory.isPersistenceAvailable(), true);
    assert.equal(memory.recall("preference.theme"), "dark");
    assert.equal(JSON.parse(storage.getItem("hbg_core_memory")).version, 2);
    memory.remember("new.value", 7);
    const second = new HBGMemoryStore(); second.init();
    assert.equal(second.recall("new.value"), 7);
    assert.equal(second.forget("new.value"), true);
    memory.dispose(); second.dispose();
  });
});
test("remains session usable when storage is blocked", () => {
  withWindow({ get localStorage() { throw new Error("blocked"); } }, () => {
    const memory = new HBGMemoryStore(); memory.init();
    assert.equal(memory.isPersistenceAvailable(), false);
    memory.remember("session.note", "available");
    assert.equal(memory.recall("session.note"), "available");
    assert.equal(memory.isPersistenceAvailable(), false);
    assert.throws(() => memory.remember("invalid", undefined));
    memory.dispose();
  });
});
test("rejects malformed and oversized persisted JSON without crashing", () => {
  for (const value of ["{broken", "x".repeat(300 * 1024)]) {
    const storage = createStorage(new Map([["hbg_core_memory", value]]));
    withWindow({ localStorage: storage }, () => {
      const memory = new HBGMemoryStore(); memory.init();
      assert.equal(memory.isPersistenceAvailable(), false);
      memory.remember("recovered", true);
      assert.equal(memory.isPersistenceAvailable(), true);
      memory.dispose();
    });
  }
});
test("enforces key, serialization and payload limits before changing state", () => {
  withWindow({ localStorage: createStorage() }, () => {
    const memory = new HBGMemoryStore(); memory.init();
    assert.throws(() => memory.remember(" ", 1));
    assert.throws(() => memory.remember("k".repeat(101), 1));
    assert.throws(() => memory.remember("undefined", undefined));
    assert.throws(() => memory.remember("large", "x".repeat(270 * 1024)));
    assert.equal(memory.recall("large"), undefined);
    memory.dispose();
  });
});
test("enforces a 500-key limit before mutation", () => {
  withWindow({ localStorage: createStorage() }, () => {
    const memory = new HBGMemoryStore(); memory.init();
    for (let index = 0; index < 500; index += 1) memory.remember(`key.${index}`, index);
    assert.throws(() => memory.remember("key.500", 500), /500 claves/);
    assert.equal(memory.recall("key.500"), undefined);
    memory.dispose();
  });
});
test("storage quota failure preserves session memory and reports persistence unavailable", () => {
  const storage = createStorage(); storage.setItem = () => { throw new Error("quota"); };
  withWindow({ localStorage: storage }, () => {
    const memory = new HBGMemoryStore(); memory.init(); memory.remember("session.only", true);
    assert.equal(memory.recall("session.only"), true);
    assert.equal(memory.isPersistenceAvailable(), false);
    memory.dispose();
  });
});
test("failing subscribers cannot interrupt writes or later subscribers", () => {
  withWindow({ localStorage: createStorage() }, () => {
    const memory = new HBGMemoryStore(); const errors = []; const original = console.error;
    console.error = (...args) => errors.push(args);
    try {
      const received = [];
      memory.subscribe(() => { throw new Error("observer failure"); });
      memory.subscribe((key, value) => received.push([key, value]));
      memory.remember("session.note", "saved"); memory.forget("session.note");
      assert.deepEqual(received, [["session.note", "saved"], ["session.note", undefined]]);
      assert.equal(errors.length, 2);
    } finally { console.error = original; memory.dispose(); }
  });
});
test("unsubscribe is effective immediately during notification", () => {
  const memory = new HBGMemoryStore(); const received = []; let unsubscribeSecond;
  memory.subscribe(() => { received.push("first"); unsubscribeSecond(); });
  unsubscribeSecond = memory.subscribe(() => received.push("second"));
  memory.subscribe(() => received.push("third"));
  memory.remember("lifecycle", 1); memory.remember("lifecycle", 2);
  assert.deepEqual(received, ["first", "third", "first", "third"]);
  memory.dispose();
});
test("storage events merge newer entries and reject stale records", () => {
  let listener;
  const storage = createStorage();
  withWindow({ localStorage: storage, addEventListener: (_type, callback) => { listener = callback; }, removeEventListener: () => { listener = undefined; } }, () => {
    const memory = new HBGMemoryStore(); memory.init(); memory.remember("local", "kept");
    const remote = { version: 2, entries: {
      remote: { value: "received", deleted: false, revision: 1, updatedAt: 10, writerId: "remote" },
      local: { value: "stale", deleted: false, revision: 1, updatedAt: 1, writerId: "remote" },
    } };
    listener({ key: "hbg_core_memory", newValue: JSON.stringify(remote) });
    assert.equal(memory.recall("remote"), "received");
    assert.equal(memory.recall("local"), "kept");
    assert.equal(JSON.parse(storage.getItem("hbg_core_memory")).entries.remote.value, "received");
    memory.dispose(); assert.equal(listener, undefined);
  });
});
test("same-revision conflicts converge deterministically by timestamp then writer id", () => {
  let listener;
  withWindow({ localStorage: createStorage(), addEventListener: (_type, callback) => { listener = callback; }, removeEventListener: () => { listener = undefined; } }, () => {
    const memory = new HBGMemoryStore(); memory.init();
    const record = (value, updatedAt, writerId) => JSON.stringify({ version: 2, entries: { shared: { value, deleted: false, revision: 2, updatedAt, writerId } } });
    listener({ key: "hbg_core_memory", newValue: record("newer", 11, "a") });
    listener({ key: "hbg_core_memory", newValue: record("older", 10, "z") });
    assert.equal(memory.recall("shared"), "newer");
    memory.dispose();
  });
});
test("clear uses tombstones so older replicated values cannot be restored", () => {
  let listener;
  const storage = createStorage();
  withWindow({ localStorage: storage, addEventListener: (_type, callback) => { listener = callback; }, removeEventListener: () => { listener = undefined; } }, () => {
    const memory = new HBGMemoryStore(); memory.init(); memory.remember("remove.me", true);
    const stale = storage.getItem("hbg_core_memory"); memory.clear();
    assert.equal(memory.recall("remove.me"), undefined);
    assert.equal(JSON.parse(storage.getItem("hbg_core_memory")).entries["remove.me"].deleted, true);
    listener({ key: "hbg_core_memory", newValue: stale });
    assert.equal(memory.recall("remove.me"), undefined);
    memory.dispose();
  });
});


test("BroadcastChannel replicates memory changes between tabs and closes on dispose", () => {
  const previousChannel = globalThis.BroadcastChannel;
  const channels = new Map();
  class FakeBroadcastChannel {
    constructor(name) {
      this.name = name;
      this.listeners = new Set();
      this.closed = false;
      const group = channels.get(name) ?? new Set();
      group.add(this);
      channels.set(name, group);
    }
    addEventListener(_type, listener) { this.listeners.add(listener); }
    removeEventListener(_type, listener) { this.listeners.delete(listener); }
    postMessage(data) {
      for (const peer of channels.get(this.name) ?? []) {
        if (peer === this || peer.closed) continue;
        for (const listener of [...peer.listeners]) listener({ data });
      }
    }
    close() {
      this.closed = true;
      channels.get(this.name)?.delete(this);
    }
  }
  globalThis.BroadcastChannel = FakeBroadcastChannel;
  const storage = createStorage();
  const listeners = new Set();
  withWindow({
    localStorage: storage,
    addEventListener: (_type, listener) => listeners.add(listener),
    removeEventListener: (_type, listener) => listeners.delete(listener),
  }, () => {
    const first = new HBGMemoryStore();
    const second = new HBGMemoryStore();
    first.init();
    second.init();
    first.remember("shared.preference", "dark");
    assert.equal(second.recall("shared.preference"), "dark");
    first.dispose();
    second.dispose();
    assert.equal(channels.get("hbg-core-memory").size, 0);
    assert.equal(listeners.size, 0);
  });
  if (previousChannel === undefined) delete globalThis.BroadcastChannel;
  else globalThis.BroadcastChannel = previousChannel;
});


test("memory backup round-trips values and tombstones into a fresh store", () => {
  let backup;
  withWindow({ localStorage: createStorage() }, () => {
    const source = new HBGMemoryStore();
    source.init();
    source.remember("profile.theme", "dark");
    source.remember("temporary.flag", true);
    source.forget("temporary.flag");
    backup = source.exportBackup();
    assert.equal(JSON.parse(backup).version, 2);
    source.dispose();
  });

  withWindow({ localStorage: createStorage() }, () => {
    const restored = new HBGMemoryStore();
    restored.init();
    const result = restored.restoreBackup(backup);
    assert.equal(result.mergedEntries, 2);
    assert.equal(result.persistenceAvailable, true);
    assert.equal(restored.recall("profile.theme"), "dark");
    assert.equal(restored.recall("temporary.flag"), undefined);
    assert.equal(JSON.parse(restored.exportBackup()).entries["temporary.flag"].deleted, true);
    restored.dispose();
  });
});

test("memory backup restore rejects malformed and oversized input without mutating state", () => {
  withWindow({ localStorage: createStorage() }, () => {
    const memory = new HBGMemoryStore();
    memory.init();
    memory.remember("local.value", "keep");
    const before = memory.exportBackup();
    assert.throws(() => memory.restoreBackup("{broken"));
    assert.throws(() => memory.restoreBackup("x".repeat(300 * 1024)));
    assert.equal(memory.recall("local.value"), "keep");
    assert.equal(memory.exportBackup(), before);
    memory.dispose();
  });
});

test("memory backup restore merges only newer records and preserves newer local values", () => {
  withWindow({ localStorage: createStorage() }, () => {
    const memory = new HBGMemoryStore();
    memory.init();
    memory.remember("shared.value", "local-newer");
    const backup = JSON.stringify({
      version: 2,
      entries: {
        "shared.value": {
          value: "stale-backup",
          deleted: false,
          revision: 1,
          updatedAt: 1,
          writerId: "backup",
        },
        "remote.value": {
          value: "imported",
          deleted: false,
          revision: 1,
          updatedAt: 10,
          writerId: "backup",
        },
      },
    });
    const result = memory.restoreBackup(backup);
    assert.equal(result.mergedEntries, 1);
    assert.equal(memory.recall("shared.value"), "local-newer");
    assert.equal(memory.recall("remote.value"), "imported");
    memory.dispose();
  });
});


test("memory backup restore enforces the 500-key limit before merging", () => {
  let backup;
  withWindow({ localStorage: createStorage() }, () => {
    const source = new HBGMemoryStore();
    source.init();
    source.remember("remote.only", true);
    backup = source.exportBackup();
    source.dispose();
  });
  withWindow({ localStorage: createStorage() }, () => {
    const target = new HBGMemoryStore();
    target.init();
    for (let index = 0; index < 500; index += 1) target.remember(`local.${index}`, index);
    const before = target.exportBackup();
    assert.throws(() => target.restoreBackup(backup), /500 claves/);
    assert.equal(target.exportBackup(), before);
    assert.equal(Object.keys(JSON.parse(target.exportBackup()).entries).length, 500);
    target.dispose();
  });
});


test("HBG Core exposes additive memory backup and restore methods", () => {
  const previousChannel = globalThis.BroadcastChannel;
  globalThis.BroadcastChannel = undefined;
  try {
    const source = new HBGCore();
    source.remember("shared.preference", "dark");
    const backup = source.exportMemoryBackup();

    const target = new HBGCore();
    target.remember("local.preference", "keep");
    const result = target.restoreMemoryBackup(backup);

    assert.equal(result.mergedEntries, 1);
    assert.equal(target.recall("shared.preference"), "dark");
    assert.equal(target.recall("local.preference"), "keep");
    assert.equal(JSON.parse(target.exportMemoryBackup()).version, 2);
  } finally {
    if (previousChannel === undefined) delete globalThis.BroadcastChannel;
    else globalThis.BroadcastChannel = previousChannel;
  }
});


test("memory backup restore rejects unsupported versioned envelopes", () => {
  withWindow({ localStorage: createStorage() }, () => {
    const memory = new HBGMemoryStore();
    memory.init();
    memory.remember("local.value", "keep");
    const before = memory.exportBackup();
    const unsupported = JSON.stringify({
      version: 99,
      entries: {
        "remote.value": {
          value: "must-not-import",
          deleted: false,
          revision: 1,
          updatedAt: 10,
          writerId: "future-version",
        },
      },
    });
    assert.throws(() => memory.restoreBackup(unsupported));
    assert.equal(memory.recall("local.value"), "keep");
    assert.equal(memory.recall("remote.value"), undefined);
    assert.equal(memory.exportBackup(), before);
    memory.dispose();
  });
});

test("remote device sync stays unavailable by default and requires explicit build flags", () => {
  withWindow({ localStorage: createStorage() }, () => {
    const memory = new HBGMemoryStore();
    memory.init();
    assert.equal(memory.getDeviceSyncState().available, false);
    assert.equal(memory.getDeviceSyncState().enabled, false);
    assert.equal(memory.setDeviceSyncEnabled(true).reason, "not-configured");
    assert.equal(memory.getDeviceSyncState().enabled, false);
    memory.dispose();
  });
});

test("backend outage leaves HBG Core memory local and usable", async () => {
  const storage = createStorage();
  await withWindowAsync({ localStorage: storage }, async () => {
    const memory = new HBGMemoryStore({
      isDeviceSyncBuildEnabled: () => true,
      apiUrl: () => "http://api-unavailable.invalid/api/sync/core-memory",
      fetcher: async () => { throw new TypeError("simulated backend unreachable"); },
    });
    memory.init();
    memory.remember("local.offline.value", "kept-local");
    storage.setItem("hbg_device_sync_consent_v1", "enabled");

    const result = await memory.syncRemoteNow();
    assert.deepEqual(result, { ok: false, status: "error" });
    assert.equal(memory.recall("local.offline.value"), "kept-local");
    assert.equal(memory.isPersistenceAvailable(), true);
    assert.equal(JSON.parse(memory.exportBackup()).entries["local.offline.value"].value, "kept-local");
    assert.equal(memory.getDeviceSyncState().status, "error");
    memory.dispose();
  });
});
