import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "path";
import { readFileSync } from "node:fs";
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

// Include every built chunk, including lazy-loaded modules, in the offline shell.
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
    const assets = Object.values(bundle)
      .filter((item) => item.type === "chunk" || item.type === "asset")
      .map((item) => `/${item.fileName}`)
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
