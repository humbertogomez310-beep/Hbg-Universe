import assert from "node:assert/strict";
import test from "node:test";
import { HBGConnectivityManager } from "./connectivity.ts";

function createManager(overrides = {}) {
  const calls = [];
  const manager = new HBGConnectivityManager({
    isBrowserOnline: () => true,
    isRemoteApiEnabled: () => true,
    fetcher: async (url, init) => {
      calls.push({ url, init });
      return new Response("{}", { status: 200 });
    },
    apiUrl: (path) => `https://hbg.example${path}`,
    now: () => 1_800_000_000_000,
    ...overrides,
  });
  return { manager, calls };
}

test("stays local-only and does not probe when remote API is disabled", async () => {
  const { manager, calls } = createManager({
    isRemoteApiEnabled: () => false,
  });

  await manager.refresh();

  assert.equal(manager.getSnapshot().status, "local-only");
  assert.equal(manager.getSnapshot().remoteApiAvailable, null);
  assert.equal(calls.length, 0);
});

test("reports offline without attempting a remote health request", async () => {
  const { manager, calls } = createManager({
    isBrowserOnline: () => false,
  });

  await manager.refresh();

  assert.equal(manager.getSnapshot().status, "offline");
  assert.equal(manager.getSnapshot().browserOnline, false);
  assert.equal(manager.getSnapshot().remoteApiAvailable, false);
  assert.equal(calls.length, 0);
});

test("confirms online only after the HBG health endpoint responds successfully", async () => {
  const { manager, calls } = createManager();

  await manager.refresh();

  assert.equal(manager.getSnapshot().status, "online");
  assert.equal(manager.getSnapshot().remoteApiAvailable, true);
  assert.equal(manager.getSnapshot().checkedAt, 1_800_000_000_000);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "https://hbg.example/api/healthz");
  assert.equal(calls[0].init.cache, "no-store");
  assert.equal(calls[0].init.credentials, "omit");
});

test("reports degraded remote service when health endpoint is not ready", async () => {
  const { manager } = createManager({
    fetcher: async () => new Response("unavailable", { status: 503 }),
  });

  await manager.refresh();

  assert.equal(manager.getSnapshot().status, "degraded");
  assert.equal(manager.getSnapshot().remoteApiAvailable, false);
  assert.equal(manager.getSnapshot().errorCode, "HTTP_503");
});

test("keeps local functionality available when the remote health request fails", async () => {
  const { manager } = createManager({
    fetcher: async () => { throw new TypeError("network unavailable"); },
  });

  await manager.refresh();

  assert.equal(manager.getSnapshot().status, "degraded");
  assert.equal(manager.getSnapshot().browserOnline, true);
  assert.equal(manager.getSnapshot().remoteApiAvailable, false);
  assert.equal(manager.getSnapshot().errorCode, "NETWORK_ERROR");
});

test("ignores a stale health response after the browser goes offline", async () => {
  let online = true;
  let resolveFetch;
  const { manager } = createManager({
    isBrowserOnline: () => online,
    fetcher: () => new Promise((resolve) => { resolveFetch = resolve; }),
  });

  const pending = manager.refresh();
  online = false;
  await manager.refresh();
  resolveFetch(new Response("{}", { status: 200 }));
  await pending;

  assert.equal(manager.getSnapshot().status, "offline");
  assert.equal(manager.getSnapshot().remoteApiAvailable, false);
});


test("aborts an in-flight health probe when a newer refresh supersedes it", async () => {
  let firstSignal;
  let firstAborted = false;
  let callCount = 0;
  const { manager } = createManager({
    fetcher: (_url, init) => {
      callCount += 1;
      if (callCount === 1) {
        firstSignal = init.signal;
        return new Promise((_resolve, reject) => {
          init.signal.addEventListener("abort", () => {
            firstAborted = true;
            reject(new DOMException("Aborted", "AbortError"));
          }, { once: true });
        });
      }
      return Promise.resolve(new Response("{}", { status: 200 }));
    },
  });
  const first = manager.refresh();
  await Promise.resolve();
  await manager.refresh();
  await first;
  assert.equal(firstAborted, true);
  assert.equal(firstSignal.aborted, true);
  assert.equal(callCount, 2);
  assert.equal(manager.getSnapshot().status, "online");
});
