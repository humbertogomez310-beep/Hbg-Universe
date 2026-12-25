import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "path";
import { readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import runtimeErrorOverlay from "@replit/vite-plugin-runtime-error-modal";
import { HBG_RELEASE_VERSION } from "./src/pwa/versioning";

const rawPort = process.env.PORT ?? "5173";
const port = Number(rawPort);

if (!Number.isInteger(port) || port <= 0 || port > 65535) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

const rawBasePath = process.env.BASE_PATH ?? "/";
const basePath = rawBasePath === "" ? "/" : rawBasePath.startsWith("/") ? rawBasePath : `/${rawBasePath}`;
const buildId =
  process.env.RENDER_GIT_COMMIT ||
  process.env.GITHUB_SHA ||
  process.env.BUILD_ID ||
  `local-${Date.now()}`;

const hbgBuildManifest: Plugin = {
  name: "hbg-build-manifest",
  generateBundle() {
    this.emitFile({
      type: "asset",
      fileName: "version.json",
      source: JSON.stringify({
        releaseVersion: HBG_RELEASE_VERSION,
        buildId,
        generatedAt: new Date().toISOString(),
      }, null, 2),
    });
  },
};

// Precache only assets statically imported by the initial entry-point graph.
const wllamaWasmAsset: Plugin = {
  name: "hbg-wllama-wasm-asset",
  buildStart() {
    const wasmPath = path.resolve(import.meta.dirname, "node_modules/@wllama/wllama/esm/wasm/wllama.wasm");
    this.emitFile({
      type: "asset",
      fileName: "assets/wllama.wasm",
      source: readFileSync(wasmPath),
    });
  },
  configureServer(server) {
    const wasmPath = path.resolve(import.meta.dirname, "node_modules/@wllama/wllama/esm/wasm/wllama.wasm");
    server.middlewares.use("/assets/wllama.wasm", (request, response, next) => {
      if (request.method !== "GET" && request.method !== "HEAD") { next(); return; }
      try {
        const wasm = readFileSync(wasmPath);
        response.statusCode = 200;
        response.setHeader("Content-Type", "application/wasm");
        response.setHeader("Content-Length", String(wasm.byteLength));
        response.end(request.method === "HEAD" ? undefined : wasm);
      } catch {
        next();
      }
    });
  },
};

const hbgOfflineAssetsManifest: Plugin = {
  name: "hbg-offline-assets-manifest",
  generateBundle(_options, bundle) {
    // Precache only the entry-point dependency graph. Dynamic imports are
    // cached by the service worker on first use, not during PWA installation.
    const chunks = new Map(
      Object.values(bundle)
        .filter((item) => item.type === "chunk")
        .map((item) => [item.fileName, item]),
    );
    const initialFiles = new Set<string>();
    const visit = (fileName: string) => {
      const chunk = chunks.get(fileName);
      if (!chunk || initialFiles.has(fileName)) return;
      initialFiles.add(fileName);
      for (const imported of chunk.imports) visit(imported);
      const metadata = (chunk as unknown as {
        viteMetadata?: { importedCss?: Set<string>; importedAssets?: Set<string> };
      }).viteMetadata;
      for (const css of metadata?.importedCss ?? []) initialFiles.add(css);
      for (const asset of metadata?.importedAssets ?? []) initialFiles.add(asset);
    };
    for (const chunk of chunks.values()) if (chunk.isEntry) visit(chunk.fileName);

    const assets = [...initialFiles]
      .filter((fileName) => bundle[fileName]?.type === "asset")
      .map((fileName) => "/" + fileName)
      .filter((fileName) => ![
        "/version.json",
        "/hbg-offline-assets.json",
        "/sw.js",
        "/assets/wllama.wasm",
      ].includes(fileName));

    this.emitFile({
      type: "asset",
      fileName: "hbg-offline-assets.json",
      source: JSON.stringify([...new Set(assets)].sort(), null, 2),
    });
  },
};


const hbgInitialBundleBudget: Plugin = {
  name: "hbg-initial-bundle-budget",
  generateBundle(_options, bundle) {
    const chunks = new Map(
      Object.values(bundle)
        .filter((item) => item.type === "chunk")
        .map((item) => [item.fileName, item]),
    );
    const initialFiles = new Set<string>();
    const visit = (fileName: string) => {
      const chunk = chunks.get(fileName);
      if (!chunk || initialFiles.has(fileName)) return;
      initialFiles.add(fileName);
      for (const imported of chunk.imports) visit(imported);
      const metadata = (chunk as unknown as { viteMetadata?: { importedCss?: Set<string> } }).viteMetadata;
      for (const css of metadata?.importedCss ?? []) initialFiles.add(css);
    };
    for (const chunk of chunks.values()) if (chunk.isEntry) visit(chunk.fileName);

    let initialJsGzip = 0;
    let initialCssGzip = 0;
    for (const fileName of initialFiles) {
      const chunk = chunks.get(fileName);
      if (chunk) {
        initialJsGzip += gzipSync(Buffer.from(chunk.code)).byteLength;
        continue;
      }
      const asset = bundle[fileName];
      if (asset?.type === "asset" && fileName.endsWith(".css")) {
        initialCssGzip += gzipSync(Buffer.from(asset.source)).byteLength;
      }
    }
    const totalInitialGzipKb = (initialJsGzip + initialCssGzip) / 1000;

    const wllamaChunks = [...chunks.values()].filter((chunk) =>
      Object.keys(chunk.modules).some((id) => id.includes("/node_modules/@wllama/wllama/")),
    );
    if (wllamaChunks.length === 0) this.error("No se encontró un chunk JS para @wllama/wllama.");
    if (wllamaChunks.some((chunk) => chunk.isEntry || initialFiles.has(chunk.fileName))) {
      this.error("El módulo @wllama/wllama entró en el bundle inicial; debe permanecer bajo demanda.");
    }
    const wllamaDynamicGzip = wllamaChunks.reduce(
      (sum, chunk) => sum + gzipSync(Buffer.from(chunk.code)).byteLength,
      0,
    );
    const wasm = bundle["assets/wllama.wasm"];
    if (!wasm || wasm.type !== "asset") this.error("Falta dist/public/assets/wllama.wasm.");
    const wasmBytes = Buffer.from(wasm.source).byteLength;

    console.log("[HBG_BUNDLE] initial_js_gzip_kb=" + (initialJsGzip / 1000).toFixed(2));
    console.log("[HBG_BUNDLE] initial_css_gzip_kb=" + (initialCssGzip / 1000).toFixed(2));
    console.log("[HBG_BUNDLE] initial_js_css_total_gzip_kb=" + totalInitialGzipKb.toFixed(2));
    console.log("[HBG_BUNDLE] wllama_dynamic_js_gzip_kb=" + (wllamaDynamicGzip / 1000).toFixed(2));
    console.log("[HBG_BUNDLE] wasm_asset=dist/public/assets/wllama.wasm bytes=" + wasmBytes);
    if (initialJsGzip + initialCssGzip > 2_409_080) {
      this.error("El bundle inicial supera el límite OWNER: 2359.08 kB + 50 kB gzip.");
    }
  },
};


export default defineConfig({
  base: basePath,
  define: {
    __HBG_BUILD_ID__: JSON.stringify(buildId),
  },
  plugins: [
    react(),
    tailwindcss(),
    runtimeErrorOverlay(),
    wllamaWasmAsset,
    hbgBuildManifest,
    hbgOfflineAssetsManifest,
    hbgInitialBundleBudget,
    ...(process.env.NODE_ENV !== "production" &&
    process.env.REPL_ID !== undefined
      ? [
          await import("@replit/vite-plugin-cartographer").then((m) =>
            m.cartographer({
              root: path.resolve(import.meta.dirname, ".."),
            }),
          ),
          await import("@replit/vite-plugin-dev-banner").then((m) =>
            m.devBanner(),
          ),
        ]
      : []),
  ],
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "src"),
      "@assets": path.resolve(import.meta.dirname, "..", "..", "attached_assets"),
    },
    dedupe: ["react", "react-dom"],
  },
  root: path.resolve(import.meta.dirname),
  build: {
    outDir: path.resolve(import.meta.dirname, "dist/public"),
    emptyOutDir: true,
  },
  server: {
    port,
    strictPort: true,
    host: "0.0.0.0",
    allowedHosts: true,
    fs: {
      strict: true,
    },
  },
  preview: {
    port,
    host: "0.0.0.0",
    allowedHosts: true,
  },
});
