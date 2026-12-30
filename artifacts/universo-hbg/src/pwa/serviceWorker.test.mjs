import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { runInNewContext } from "node:vm";
import test from "node:test";

const workerSource = await readFile(new URL("../../public/sw.js", import.meta.url), "utf8");

function createWorkerHarness(fetchImpl) {
  const listeners = new Map();
  const stored = new Map();
  const deleted = [];
  let skippedWaiting = false;
  let claimed = false;

  const cacheKey = (request) => {
    const value = typeof request === "string" ? request : request.url;
    return new URL(value, "https://hbg.test").href;
  };
  const cache = {
    async put(request, response) {
      stored.set(cacheKey(request), response.clone());
    },
    async addAll(requests) {
      for (const request of requests) {
        const response = await fetchImpl(request);
        if (!response.ok) throw new Error("Precaching failed");
        await this.put(request, response);
      }
    },
    async match(request) {
      return stored.get(cacheKey(request))?.clone();
    },
  };

  const self = {
    location: { origin: "https://hbg.test" },
    addEventListener(name, handler) { listeners.set(name, handler); },
    async skipWaiting() { skippedWaiting = true; },
    clients: { async claim() { claimed = true; } },
  };

  runInNewContext(workerSource, {
    self,
    caches: {
      async open() { return cache; },
      async keys() { return ["hbg-shell-old", "unrelated-cache"]; },
      async delete(key) { deleted.push(key); return true; },
    },
    fetch: fetchImpl,
    URL,
    Response,
  });

  return {
    listeners,
    stored,
    deleted,
    get skippedWaiting() { return skippedWaiting; },
    get claimed() { return claimed; },
  };
}

test("offline cache version advances when the precache contract changes", () => {
  assert.match(workerSource, /const SW_VERSION = "hbg-pwa-v20";/);
});

test("PWA installation precaches the shell and initial chunks without downloading lazy modules", async () => {
  const requested = [];
  const harness = createWorkerHarness(async (request) => {
    requested.push(String(request));
    const url = String(request);
    if (url === "/hbg-offline-assets.json") {
      return new Response(JSON.stringify([
        "/assets/app-123.js",
        "/assets/app-123.css",
      ]), { status: 200, headers: { "Content-Type": "application/json" } });
    }
    if (url === "/") {
      return new Response(
        '<script type="module" src="/assets/app-123.js"></script><link rel="stylesheet" href="/assets/app-123.css">',
        { status: 200 },
      );
    }
    return new Response("asset", { status: 200 });
  });

  let installPromise;
  harness.listeners.get("install")({ waitUntil(promise) { installPromise = promise; } });
  await installPromise;

  assert.equal(harness.skippedWaiting, true);
  assert.ok(harness.stored.has("https://hbg.test/"));
  assert.ok(harness.stored.has("https://hbg.test/manifest.webmanifest"));
  assert.ok(harness.stored.has("https://hbg.test/icons/hbg.svg"));
  assert.ok(harness.stored.has("https://hbg.test/icons/hbg-192.png"));
  assert.ok(harness.stored.has("https://hbg.test/icons/hbg-512.png"));
  assert.ok(harness.stored.has("https://hbg.test/favicon.svg"));
  assert.ok(harness.stored.has("https://hbg.test/apple-touch-icon.png"));
  assert.ok(harness.stored.has("https://hbg.test/assets/app-123.js"));
  assert.ok(harness.stored.has("https://hbg.test/assets/app-123.css"));
  assert.ok(!harness.stored.has("https://hbg.test/assets/lazy-vibra-456.js"));
  assert.ok(!harness.stored.has("https://hbg.test/assets/lazy-instinto-789.js"));
  assert.ok(requested.includes("/hbg-offline-assets.json"));
  assert.ok(requested.includes("/"));
  assert.ok(!requested.includes("/assets/lazy-vibra-456.js"));
  assert.ok(!requested.includes("/assets/lazy-instinto-789.js"));
  assert.ok(requested.includes("/icons/hbg.svg"));
  assert.ok(requested.includes("/icons/hbg-192.png"));
  assert.ok(requested.includes("/icons/hbg-512.png"));
  assert.ok(requested.includes("/favicon.svg"));
  assert.ok(requested.includes("/apple-touch-icon.png"));
});

test("PWA activation removes only old HBG shell caches", async () => {
  const harness = createWorkerHarness(async () => new Response("ok"));
  let activatePromise;
  harness.listeners.get("activate")({ waitUntil(promise) { activatePromise = promise; } });
  await activatePromise;

  assert.deepEqual(harness.deleted, ["hbg-shell-old"]);
  assert.equal(harness.claimed, true);
});

test("PWA serves the cached app shell for offline navigation but never intercepts API requests", async () => {
  let online = true;
  const harness = createWorkerHarness(async (request) => {
    if (String(request) === "/hbg-offline-assets.json") {
      return new Response(JSON.stringify([]), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }
    if (String(request) === "/") {
      return new Response("<main>HBG shell</main>", { status: 200 });
    }
    if (!online) throw new Error("offline");
    return new Response("asset", { status: 200 });
  });

  let installPromise;
  harness.listeners.get("install")({ waitUntil(promise) { installPromise = promise; } });
  await installPromise;
  assert.ok(!harness.stored.has("https://hbg.test/assets/lazy-module.js"));

  let lazyResponse;
  harness.listeners.get("fetch")({
    request: {
      method: "GET",
      url: "https://hbg.test/assets/lazy-module.js",
      mode: "cors",
      destination: "script",
    },
    respondWith(promise) { lazyResponse = promise; },
  });
  assert.equal((await lazyResponse).status, 200);
  assert.ok(harness.stored.has("https://hbg.test/assets/lazy-module.js"));
  online = false;

  let offlineLazyResponse;
  harness.listeners.get("fetch")({
    request: {
      method: "GET",
      url: "https://hbg.test/assets/lazy-module.js",
      mode: "cors",
      destination: "script",
    },
    respondWith(promise) { offlineLazyResponse = promise; },
  });
  assert.equal((await offlineLazyResponse).status, 200);

  let navigationResponse;
  const navigationRequest = {
    method: "GET",
    url: "https://hbg.test/instinto",
    mode: "navigate",
    destination: "document",
  };
  harness.listeners.get("fetch")({
    request: navigationRequest,
    respondWith(promise) { navigationResponse = promise; },
  });

  const response = await navigationResponse;
  assert.equal(response.status, 200);
  assert.match(await response.text(), /HBG shell/);

  let apiIntercepted = false;
  harness.listeners.get("fetch")({
    request: {
      method: "GET",
      url: "https://hbg.test/api/core/chat",
      mode: "cors",
      destination: "",
    },
    respondWith() { apiIntercepted = true; },
  });
  assert.equal(apiIntercepted, false);

  let versionManifestIntercepted = false;
  harness.listeners.get("fetch")({
    request: {
      method: "GET",
      url: "https://hbg.test/version.json",
      mode: "cors",
      destination: "",
    },
    respondWith() { versionManifestIntercepted = true; },
  });
  assert.equal(versionManifestIntercepted, false);
});

test("PWA installation tolerates failed optional assets", async () => {
  const harness = createWorkerHarness(async (request) => {
    const url = String(request);
    if (url === "/") return new Response("<main>HBG shell</main>", { status: 200 });
    if (url === "/hbg-offline-assets.json") {
      return new Response(JSON.stringify(["/assets/initial.js", "/assets/optional.css"]), { status: 200 });
    }
    if (url === "/assets/optional.css" || url === "/icons/hbg-512.png") throw new Error("network interrupted");
    return new Response("asset", { status: 200 });
  });
  let installPromise;
  harness.listeners.get("install")({ waitUntil(promise) { installPromise = promise; } });
  await installPromise;
  assert.equal(harness.skippedWaiting, true);
  assert.ok(harness.stored.has("https://hbg.test/"));
  assert.ok(harness.stored.has("https://hbg.test/assets/initial.js"));
  assert.ok(!harness.stored.has("https://hbg.test/assets/optional.css"));
});

test("PWA installation still fails when the minimum document shell is unavailable", async () => {
  const harness = createWorkerHarness(async (request) => {
    if (String(request) === "/") return new Response("unavailable", { status: 503 });
    return new Response("asset", { status: 200 });
  });
  let installPromise;
  harness.listeners.get("install")({ waitUntil(promise) { installPromise = promise; } });
  await assert.rejects(installPromise, /No se pudo precargar la aplicación/);
});

test("PWA refreshes the manifest from network instead of serving stale cached metadata", async () => {
  let requestedWithNoStore = false;
  const harness = createWorkerHarness(async (_request, options) => {
    requestedWithNoStore = options?.cache === "no-store";
    return new Response('{"short_name":"HBG"}', {
      status: 200,
      headers: { "Content-Type": "application/manifest+json" },
    });
  });
  harness.stored.set(
    "https://hbg.test/manifest.webmanifest",
    new Response('{"short_name":"OLD"}', { status: 200 }),
  );

  let manifestResponse;
  harness.listeners.get("fetch")({
    request: {
      method: "GET",
      url: "https://hbg.test/manifest.webmanifest",
      mode: "cors",
      destination: "",
    },
    respondWith(promise) { manifestResponse = promise; },
  });

  const response = await manifestResponse;
  assert.equal(requestedWithNoStore, true);
  assert.match(await response.text(), /"HBG"/);
  assert.match(
    await harness.stored.get("https://hbg.test/manifest.webmanifest").text(),
    /"HBG"/,
  );
});
