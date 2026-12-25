import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";

const source = readFileSync(new URL("./vibra.tsx", import.meta.url), "utf8");

test("DJ VIBRA has its own navigation view", () => {
  assert.match(source, /type ViewMode = [^;]*"dj"/);
  assert.match(source, /\{ id: "dj", label: "DJ VIBRA" \}/);
});

test("Auto DJ and Fiesta PRO share one DJ console", () => {
  const panelIndex = source.indexOf('aria-label="Consola DJ VIBRA"');
  const djGateIndex = source.lastIndexOf('{view === "dj" && (', panelIndex);
  const panelCloseIndex = source.indexOf("</section>", panelIndex);
  const gateCloseIndex = source.indexOf("      )}", panelCloseIndex);
  const playerIndex = source.indexOf('{/* PLAYER */}');
  assert.ok(panelIndex >= 0, "unified DJ console exists");
  assert.ok(djGateIndex >= 0 && djGateIndex < panelIndex, "console is gated by DJ view");
  assert.ok(panelCloseIndex > panelIndex && gateCloseIndex > panelCloseIndex, "console closes inside its conditional");
  assert.ok(gateCloseIndex < playerIndex, "console closes before player view");
  assert.match(source, /AUTO DJ/);
  assert.match(source, /FIESTA PRO/);
  assert.match(source, /<VisualizerBars active=\{isPlaying\}/);
});

test("voice and HBG Core activation open the shared DJ console", () => {
  assert.match(source, /registerCancellableAction\("music\.autoDj"[\s\S]*?if \(enabled\) setView\("dj"\)/);
  assert.match(source, /registerCancellableAction\("music\.party"[\s\S]*?setView\("dj"\)/);
});

test("other VIBRA screens retain compact playback controls", () => {
  assert.match(source, /view !== "player" && currentTrack/);
  assert.match(source, /aria-label="Reproductor compacto"/);
  assert.match(source, /onClick=\{togglePlay\}/);
});

test("Auto DJ has fixed 10-second back/play/forward controls above the visualizer", () => {
  const stageIndex = source.indexOf('<div className="vibra-dj-stage">');
  const stageTopEnd = source.indexOf('</div>', source.indexOf('<div className="vibra-dj-stage-top">', stageIndex)) + '</div>'.length;
  const controlsIndex = source.indexOf('aria-label="Controles de reproducción y navegación de Auto DJ"', stageTopEnd);
  const spectrumIndex = source.indexOf('<div className="vibra-dj-spectrum">', stageTopEnd);
  const controls = source.slice(controlsIndex, spectrumIndex);
  assert.ok(stageIndex >= 0, "DJ stage exists");
  assert.ok(stageTopEnd > stageIndex, "player header exists");
  assert.ok(controlsIndex > stageTopEnd && controlsIndex < spectrumIndex, "transport controls stay directly below the player header and before the visualizer");
  assert.match(controls, /aria-label="Retroceder 10 segundos"/);
  assert.match(controls, /aria-label=\{isPlaying \? "Pausar música" : "Reproducir música"\}/);
  assert.match(controls, /aria-label="Adelantar 10 segundos"/);
  assert.ok(controls.indexOf('aria-label="Retroceder 10 segundos"') < controls.indexOf('aria-label={isPlaying ? "Pausar música" : "Reproducir música"}'));
  assert.ok(controls.indexOf('aria-label={isPlaying ? "Pausar música" : "Reproducir música"}') < controls.indexOf('aria-label="Adelantar 10 segundos"'));
  assert.match(controls, /startAutoDjSeekHold\(-1\)/);
  assert.match(controls, /startAutoDjSeekHold\(1\)/);
  assert.match(controls, /Un toque salta 10 segundos; mantén presionado para repetir saltos de 10 segundos/);
  assert.doesNotMatch(controls, /PASO:|5 SEG|autoDjSeekStep/);
  assert.doesNotMatch(source.slice(source.indexOf('<div className="vibra-dj-controls">'), source.indexOf('</div>', source.indexOf('<div className="vibra-dj-controls">'))), /REPRODUCIR|PAUSAR/);
});


test("device scan metadata reads are muted, bounded and release their media resources", () => {
  const dbSource = readFileSync(new URL("../core/vibraDB.ts", import.meta.url), "utf8");
  assert.match(dbSource, /AUDIO_METADATA_TIMEOUT_MS = 12_000/);
  assert.match(dbSource, /audio\.muted = true/);
  assert.match(dbSource, /audio\.volume = 0/);
  assert.match(dbSource, /audio\.removeAttribute\("src"\)/);
  assert.match(dbSource, /URL\.revokeObjectURL\(url\)/);
  assert.match(dbSource, /reject\(new Error\("Tiempo de espera agotado al leer los metadatos del audio\."/);
});

test("library analysis uses an offline context and passes known track duration", () => {
  const analysisSource = readFileSync(new URL("./djAudioAnalysis.ts", import.meta.url), "utf8");
  assert.match(analysisSource, /new OfflineAudioContext\(1, 1, ANALYSIS_SAMPLE_RATE\)/);
  assert.match(analysisSource, /MAX_ANALYSIS_DURATION_SECONDS = 15 \* 60/);
  assert.match(source, /analyzeAudioBlob\(blob, meta\.duration\)/);
});


test("music import is offered once, only from Biblioteca, and starts on explicit user action", () => {
  assert.equal((source.match(/IMPORTAR MÚSICA/g) ?? []).length, 1, "only one music import action is rendered");
  assert.match(source, /\{view === "library" && \(/);
  assert.match(source, /onClick=\{\(\) => \{ void startLibraryImport\(\); \}\}/);
  assert.match(source, /pendingAndroidImportRef\.current = true/);
  assert.match(source, /bridge\.requestAudioPermission\(\)/);
  assert.match(source, /importAndroidAudioLibrary\(\(progress\)/);
  assert.match(source, /setLibraryImportProgress\(progress\)/);
  assert.doesNotMatch(source, /pickAudioDirectory|hasAudioDirectoryPicker|webkitdirectory|AUTORIZAR CARPETA Y ESCANEAR/);
  const permissionEffectStart = source.indexOf("// Ask for music access only after the user presses Importar música");
  const permissionEffectEnd = source.indexOf("// Restore an interrupted scan as PAUSED", permissionEffectStart);
  const permissionEffect = source.slice(permissionEffectStart, permissionEffectEnd);
  assert.ok(permissionEffectStart >= 0 && permissionEffectEnd > permissionEffectStart);
  assert.doesNotMatch(permissionEffect, /requestAudioPermission|importAndroidAudioLibrary/, "opening VIBRA does not request permission or scan");
});

test("VIBRA uses a large circular audio spectrum instead of tiny line bars", () => {
  assert.match(source, /const barCount = variant === "hero" \? 72 : 56/);
  assert.match(source, /vibra-audio-visualizer/);
  assert.match(source, /vibra-visualizer-orbit/);
  assert.match(source, /variant="hero"/);
  assert.match(source, /variant="compact"/);
  assert.doesNotMatch(source, /Array\(24\)\.fill\(4\)/);
});

test("Android MediaStore import reports progress, duplicates, and failed files", () => {
  const bridgeSource = readFileSync(new URL("./androidMediaStoreBridge.ts", import.meta.url), "utf8");
  assert.match(bridgeSource, /export interface AndroidAudioImportResult/);
  assert.match(bridgeSource, /alreadyRegistered: number/);
  assert.match(bridgeSource, /failed: number/);
  assert.match(bridgeSource, /onProgress\?\.\(\{ processed, total: items\.length, currentName: item\.displayName \}\)/);
  assert.match(bridgeSource, /failed \+= 1/);
  assert.match(bridgeSource, /deleteAudioBlob\(id\)\.catch/);
  assert.match(bridgeSource, /for \(const item of items\)/);
});


test("VIBRA stops on IndexedDB quota and cleans partial imports", () => {
  assert.match(source, /isStorageQuotaExceeded\(cause\)/);
  assert.match(source, /almacenamiento insuficiente; libera espacio y reintenta/i);
  assert.match(source, /await deleteAudioBlob\(pendingTrackId\)/);
  assert.match(source, /Almacenamiento del navegador insuficiente/);
});

test("VIBRA provides four primary tabs in a bottom navigation", () => {
  const itemsStart = source.indexOf("const PRIMARY_NAV_ITEMS:");
  const itemsEnd = source.indexOf("];", itemsStart);
  const items = source.slice(itemsStart, itemsEnd);
  assert.ok(itemsStart >= 0 && itemsEnd > itemsStart, "primary navigation items are defined");
  for (const id of ["player", "library", "playlists", "perfil"]) {
    assert.match(items, new RegExp(`id: "${id}"`), `tab ${id} exists`);
  }
  assert.equal((items.match(/id: "/g) ?? []).length, 4, "exactly four primary tabs exist");

  const navStart = source.indexOf('aria-label="Navegación principal de VIBRA"');
  const navEnd = source.indexOf("</nav>", navStart);
  const nav = source.slice(navStart, navEnd);
  assert.ok(navStart >= 0 && navEnd > navStart, "bottom navigation is rendered");
  assert.match(nav, /PRIMARY_NAV_ITEMS\.map/);
  assert.match(nav, /data-vibra-tab=\{item\.id\}/);
  assert.match(nav, /aria-current=\{active \? "page" : undefined\}/);
  assert.match(nav, /position: "sticky",\s*bottom: 0/);
});

test("VIBRA bottom navigation routes each tab to its primary screen", () => {
  const navStart = source.indexOf('aria-label="Navegación principal de VIBRA"');
  const navEnd = source.indexOf("</nav>", navStart);
  const nav = source.slice(navStart, navEnd);
  assert.match(nav, /onClick=\{\(\) => setView\(item\.id\)\}/);
  assert.match(source, /\{ id: "player", label: "Inicio"/);
  assert.match(source, /\{ id: "library", label: "Biblioteca"/);
  assert.match(source, /\{ id: "playlists", label: "Playlists"/);
  assert.match(source, /\{ id: "perfil", label: "Perfil"/);
});
