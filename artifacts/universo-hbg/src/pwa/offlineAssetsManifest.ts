export type OfflineBundleChunk = {
  type: "chunk";
  fileName: string;
  isEntry: boolean;
  imports: string[];
  viteMetadata?: { importedCss?: Set<string>; importedAssets?: Set<string> };
};
export type OfflineBundleAsset = { type: "asset"; fileName: string };
export type OfflineBundleItem = OfflineBundleChunk | OfflineBundleAsset;

/** Collect the initial static dependency graph for PWA installation. */
export function collectOfflineAssets(bundle: Record<string, OfflineBundleItem>): string[] {
  const chunks = new Map(
    Object.values(bundle)
      .filter((item): item is OfflineBundleChunk => item.type === "chunk")
      .map((item) => [item.fileName, item]),
  );
  const initialFiles = new Set<string>();
  const visit = (fileName: string) => {
    const chunk = chunks.get(fileName);
    if (!chunk || initialFiles.has(fileName)) return;
    initialFiles.add(fileName);
    for (const imported of chunk.imports) visit(imported);
    for (const css of chunk.viteMetadata?.importedCss ?? []) initialFiles.add(css);
    for (const asset of chunk.viteMetadata?.importedAssets ?? []) initialFiles.add(asset);
  };
  for (const chunk of chunks.values()) if (chunk.isEntry) visit(chunk.fileName);

  return [...initialFiles]
    .filter((fileName) => {
      const item = bundle[fileName];
      return Boolean(item) &&
        (item.type === "chunk" || item.type === "asset") &&
        !["version.json", "hbg-offline-assets.json", "sw.js", "assets/wllama.wasm"].includes(fileName);
    })
    .map((fileName) => "/" + fileName)
    .sort();
}
