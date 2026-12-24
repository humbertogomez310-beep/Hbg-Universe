const SW_VERSION = "hbg-pwa-v10";
const CACHE_NAME = `hbg-shell-${SW_VERSION}`;
const CORE_ASSETS = ["/", "/manifest.webmanifest", "/favicon.svg", "/icons/hbg.svg", "/icons/hbg-192.webp", "/icons/hbg-512.webp", "/apple-touch-icon.png"];

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    const shellResponse = await fetch("/");
    if (!shellResponse.ok) throw new Error("No se pudo precargar la aplicación.");
    await cache.put("/", shellResponse.clone());

    const assetManifestResponse = await fetch("/hbg-offline-assets.json", { cache: "no-store" });
    if (!assetManifestResponse.ok) {
      throw new Error("No se pudo cargar el listado de recursos offline.");
    }
    const assetManifest = await assetManifestResponse.json();
    if (!Array.isArray(assetManifest)) {
      throw new Error("El listado de recursos offline no es válido.");
    }

    const offlineAssets = assetManifest.filter((value) =>
      typeof value === "string" &&
      value.startsWith("/") &&
      !value.startsWith("//") &&
      !value.split("/").includes("..") &&
      !["/sw.js", "/version.json", "/hbg-offline-assets.json"].includes(value) &&
      !value.startsWith("/api/") &&
      !value.startsWith("/auth/")
    );

    await cache.addAll([
      ...new Set([...CORE_ASSETS, "/hbg-offline-assets.json", ...offlineAssets]),
    ]);
    await self.skipWaiting();
  })());
});

self.addEventListener("message", (event) => {
  if (event.data?.type === "SKIP_WAITING") void self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys
          .filter((key) => key.startsWith("hbg-shell-") && key !== CACHE_NAME)
          .map((key) => caches.delete(key)),
      ))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Never cache API, authentication, version manifests, or dynamic server responses.
  if (
    url.pathname.startsWith("/api/") ||
    url.pathname.startsWith("/auth/") ||
    url.pathname.startsWith("/health") ||
    url.pathname === "/version.json"
  ) {
    return;
  }

  if (request.mode === "navigate") {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      try {
        const response = await fetch(request);
        if (response.ok) await cache.put("/", response.clone());
        return response;
      } catch {
        return (await cache.match(request)) || (await cache.match("/")) ||
          new Response("UNIVERSO HBG no está disponible sin conexión.", {
            status: 503,
            headers: { "Content-Type": "text/plain; charset=utf-8" },
          });
      }
    })());
    return;
  }

  const isStaticAsset =
    request.destination === "script" ||
    request.destination === "style" ||
    request.destination === "image" ||
    request.destination === "font" ||
    url.pathname.startsWith("/assets/") ||
    url.pathname.startsWith("/icons/") ||
    url.pathname === "/favicon.svg" ||
    url.pathname === "/manifest.webmanifest";

  if (!isStaticAsset) return;

  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(request);
    if (cached) return cached;

    try {
      const response = await fetch(request);
      if (response.ok) await cache.put(request, response.clone());
      return response;
    } catch {
      return new Response("Recurso no disponible sin conexión.", {
        status: 503,
        headers: { "Content-Type": "text/plain; charset=utf-8" },
      });
    }
  })());
});
