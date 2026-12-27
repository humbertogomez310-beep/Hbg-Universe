import assert from "node:assert/strict";
import test from "node:test";
import { collectOfflineAssets } from "./offlineAssetsManifest.ts";

test("offline manifest includes entry JS, static JS dependencies, CSS and imported assets", () => {
  const bundle = {
    "assets/main.js": {
      type: "chunk", fileName: "assets/main.js", isEntry: true,
      imports: ["assets/vendor.js"], viteMetadata: {
        importedCss: new Set(["assets/main.css"]),
        importedAssets: new Set(["assets/logo.svg"]),
      },
    },
    "assets/vendor.js": {
      type: "chunk", fileName: "assets/vendor.js", isEntry: false,
      imports: [], viteMetadata: { importedCss: new Set(), importedAssets: new Set() },
    },
    "assets/lazy-vibra.js": {
      type: "chunk", fileName: "assets/lazy-vibra.js", isEntry: false,
      imports: [], viteMetadata: { importedCss: new Set(), importedAssets: new Set() },
    },
    "assets/main.css": { type: "asset", fileName: "assets/main.css" },
    "assets/logo.svg": { type: "asset", fileName: "assets/logo.svg" },
    "assets/wllama.wasm": { type: "asset", fileName: "assets/wllama.wasm" },
    "sw.js": { type: "asset", fileName: "sw.js" },
  };
  assert.deepEqual(collectOfflineAssets(bundle), [
    "/assets/logo.svg", "/assets/main.css", "/assets/main.js", "/assets/vendor.js",
  ]);
});

test("offline manifest excludes lazy chunks and runtime resources", () => {
  const bundle = {
    "main.js": { type: "chunk", fileName: "main.js", isEntry: true, imports: [],
      viteMetadata: { importedCss: new Set(), importedAssets: new Set() } },
    "lazy.js": { type: "chunk", fileName: "lazy.js", isEntry: false, imports: [],
      viteMetadata: { importedCss: new Set(), importedAssets: new Set() } },
    "version.json": { type: "asset", fileName: "version.json" },
    "hbg-offline-assets.json": { type: "asset", fileName: "hbg-offline-assets.json" },
    "assets/wllama.wasm": { type: "asset", fileName: "assets/wllama.wasm" },
  };
  assert.deepEqual(collectOfflineAssets(bundle), ["/main.js"]);
});
