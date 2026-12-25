const SW_VERSION = "hbg-pwa-v17";
const CACHE_NAME = `hbg-shell-${SW_VERSION}`;
const CORE_ASSETS = ["/", "/manifest.webmanifest", "/favicon.svg", "/icons/hbg.svg", "/icons/hbg-192.png", "/icons/hbg-512.png", "/apple-touch-icon.png"];

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);

    // Only the document shell is a hard install requirement. All other
    // resources are best-effort so one failed request cannot block PWA setup.
    const shellResponse = await fetch("/");
    if (!shellResponse.ok) throw new Error("No se pudo precargar la aplicación.");
    await cache.put("/", shellResponse.clone());

    const optionalAssets = new Set(CORE_ASSETS.filter((asset) => asset !== "/"));
    optionalAssets.add("/hbg-offline-assets.json");
    try {
      const manifestResponse = await fetch("/hbg-offline-assets.json", { cache: "no-store" });
      if (manifestResponse.ok) {
        const manifest = await manifestResponse.json();
        if (Array.isArray(manifest)) {
          for (const value of manifest) {
            if (
              typeof value === "string" &&
              value.startsWith("/") &&
              !value.startsWith("//") &&
              !value.split("/").includes("..") &&
              !["/sw.js", "/version.json", "/hbg-offline-assets.json"].includes(value) &&
              !value.startsWith("/api/") &&
              !value.startsWith("/auth/")
            ) optionalAssets.add(value);
          }
        }
      }
    } catch {
      // Keep installing with the shell and known core resources.
    }

    await Promise.allSettled([...optionalAssets].map(async (asset) => {
      const response = await fetch(asset);
      if (response.ok) await cache.put(asset, response.clone());
    }));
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

  // The manifest must be refreshed from the network so Android/Chrome can
  // discover updated app names and launcher icons; keep the cached copy offline.
  if (url.pathname === "/manifest.webmanifest") {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      try {
        const response = await fetch(request, { cache: "no-store" });
        if (response.ok) await cache.put(request, response.clone());
        return response;
      } catch {
        return (await cache.match(request)) || new Response("Manifest no disponible.", {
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
    url.pathname === "/favicon.svg";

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
