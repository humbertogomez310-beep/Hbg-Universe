import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";

const source = readFileSync(new URL("./vibra.tsx", import.meta.url), "utf8");
const djStyles = readFileSync(new URL("../styles/cyber.css", import.meta.url), "utf8");
const vibraStyles = readFileSync(new URL("../styles/vibra-pro-polish.css", import.meta.url), "utf8");
const rebuildStyles = readFileSync(new URL("../styles/ui-rebuild-visual.css", import.meta.url), "utf8");

test("Auto DJ is an independent shell module while its mixer view remains available", () => {
  assert.match(source, /type ViewMode = [^;]*"dj"/);
  assert.match(source, /standaloneAutoDj = false/);
  const autoDj = readFileSync(new URL("./autoDj.tsx", import.meta.url), "utf8");
  assert.match(autoDj, /VibraModule initialView="dj" standaloneAutoDj/);
  assert.match(source, /<h2 className="vibra-dj-title">DJ VIBRA<\/h2>/);
});

test("one Modo Fiesta control contains the single DJ console; Auto DJ is an internal engine", () => {
  const panelIndex = source.indexOf('aria-label="Cabina única DJ VIBRA · Modo Fiesta"');
  const djGateIndex = source.lastIndexOf('{view === "dj" && (', panelIndex);
  const gateCloseIndex = source.indexOf("\n      )}", panelIndex);
  const playerIndex = source.indexOf('{view==="player"');
  assert.ok(panelIndex >= 0, "unified DJ console exists");
  assert.ok(djGateIndex >= 0 && djGateIndex < panelIndex, "console is gated by DJ view");
  assert.ok(gateCloseIndex > panelIndex, "console closes inside its conditional");
  assert.ok(gateCloseIndex < playerIndex, "console closes before player view");
  const modeGridStart = source.indexOf('<div className="vibra-dj-mode-grid">', panelIndex);
  const modeGridEnd = source.indexOf('</div>', source.indexOf('</button>', modeGridStart)) + '</div>'.length;
  const modeGrid = source.slice(modeGridStart, modeGridEnd);
  assert.equal((modeGrid.match(/vibra-dj-mode vibra-dj-party/g) ?? []).length, 1, "exactly one visible mode control exists");
  assert.match(modeGrid, /<strong>MODO FIESTA<\/strong>/);
  assert.doesNotMatch(modeGrid, /<strong>AUTO DJ<\/strong>/);
  assert.match(source, /AUTO DJ CONDUCE LA MEZCLA/);
  assert.match(source, /MODO FIESTA PRO/);
  assert.match(source, /className="vibra-dj-stage-foot"/);
  assert.doesNotMatch(source, /VisualizerBars|vibra-dj-spectrum|vibra-energy-wave/);
});

test("Auto DJ applies bounded tempo matching only after the next deck is prepared", () => {
  assert.match(source, /engine\.setIncomingTempoMatch\(currentBpm, nextBpm\)/);
  assert.match(source, /bpmConfidence \?\? 0\) >= 0\.4/);
  assert.match(source, /AJUSTE TEMPO/);
  assert.doesNotMatch(source, /alineación de fase\/beat-grid.*no están implementados/);
});
test("DJ stage telemetry wraps on mobile instead of overflowing", () => {
  assert.match(djStyles, /\.vibra-dj-stage-foot\s*\{[^}]*flex-wrap:\s*wrap/s);
  assert.match(djStyles, /\.vibra-dj-stage-foot\s*>\s*span\s*\{[^}]*white-space:\s*nowrap/s);
});

test("voice and HBG Core activation open the shared DJ console", () => {
  assert.match(source, /registerCancellableAction\("music\.autoDj"[\s\S]*?setPartyMode\(enabled\)[\s\S]*?if \(enabled\) setView\("dj"\)/);
  assert.match(source, /registerCancellableAction\("music\.party"[\s\S]*?setView\("dj"\)/);
});

test("VIBRA sub-screens stay isolated and return to Player instead of repeating a compact player", () => {
  assert.match(source, /className="vibra-subscreen-header"/);
  assert.match(source, /className="vibra-back-button" onClick=\{\(\) => setView\("player"\)\}/);
  assert.doesNotMatch(source, /view !== "player" && currentTrack/);
  assert.doesNotMatch(source, /aria-label="Reproductor compacto"/);
});

test("Auto DJ has accessible 10-second back/play/forward controls inside the stage before its status footer", () => {
  const stageIndex = source.indexOf('<div className="vibra-dj-stage">');
  const controlsIndex = source.indexOf('aria-label="Controles de reproducción y navegación de Auto DJ"', stageIndex);
  const stageFootIndex = source.indexOf('<div className="vibra-dj-stage-foot">', stageIndex);
  const controls = source.slice(controlsIndex, stageFootIndex);
  assert.ok(stageIndex >= 0, "DJ stage exists");
  assert.ok(controlsIndex > stageIndex && controlsIndex < stageFootIndex, "transport controls stay inside the stage before status telemetry");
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


test("VIBRA exposes exactly one library import action and routes it to device scanning", () => {
  assert.equal((source.match(/Subir música local/g) ?? []).length, 1, "only the Library screen has the local upload button");
  assert.match(source, /onClick=\{importFromLibrary\}/);
  assert.match(source, /const importFromLibrary = \(\) =>/);
  assert.match(source, /hasAudioDirectoryPicker, pickAudioDirectory/);
  assert.match(source, /startDeviceDirectoryScan/);
  assert.match(source, /webkitdirectory/);
  assert.match(source, /importAndroidAudioLibrary/);
  assert.match(source, /hbg:audio-permission/);
  assert.doesNotMatch(source, /fileInputRef|handleImport/);
});

test("device scans preserve short tracks and voice recordings regardless of duration or filename", () => {
  const bridgeSource = readFileSync(new URL("./androidMediaStoreBridge.ts", import.meta.url), "utf8");
  assert.doesNotMatch(source, /voiceNoteName|duration < 60|shortFiles|voiceNotes/);
  assert.doesNotMatch(bridgeSource, /VOICE_NOTE_NAME_PATTERN|duration < 60|shortAudio|voiceNotes|includeVoiceNotes/);
  assert.match(source, /let duration = 0;[\s\S]*?duration = await getAudioDuration\(file\)/);
  assert.match(bridgeSource, /const duration = Number\.isFinite\(rawDuration\) \? Math\.max\(0, rawDuration\) : 0/);
});
test("device folder scan remains sequential and requires confirmation for duplicate removal", () => {
  assert.match(source, /for \(const file of Array\.from\(files\)\)/);
  assert.match(source, /crypto\.subtle\.digest\("SHA-256"/);
  assert.equal((source.match(/maxHashBytes = 16 \* 1024 \* 1024/g) ?? []).length, 2);
  assert.doesNotMatch(source, /maxHashBytes = 32 \* 1024 \* 1024/);
  assert.match(source, /window\.confirm\(/);
});


test("VIBRA stops on IndexedDB quota and cleans partial imports", () => {
  assert.match(source, /isStorageQuotaExceeded\(cause\)/);
  assert.match(source, /ALMACENAMIENTO INSUFICIENTE; LIBERA ESPACIO Y REINTENTA/);
  assert.match(source, /await deleteAudioBlob\(pendingTrackId\)/);
  assert.match(source, /ALMACENAMIENTO INSUFICIENTE; LIBERA ESPACIO Y REINTENTA/);
});

test("VIBRA provides five primary tabs in a bottom navigation", () => {
  const itemsStart = source.indexOf("const PRIMARY_NAV_ITEMS:");
  const itemsEnd = source.indexOf("];", itemsStart);
  const items = source.slice(itemsStart, itemsEnd);
  assert.ok(itemsStart >= 0 && itemsEnd > itemsStart, "primary navigation items are defined");
  for (const id of ["player", "library", "playlists", "modes", "karaoke"]) {
    assert.match(items, new RegExp(`id: "${id}"`), `tab ${id} exists`);
  }
  assert.equal((items.match(/id: "/g) ?? []).length, 5, "exactly five primary tabs exist");

  const navStart = source.indexOf('aria-label="Navegación principal de VIBRA"');
  const navEnd = source.indexOf("</nav>", navStart);
  const nav = source.slice(navStart, navEnd);
  assert.ok(navStart >= 0 && navEnd > navStart, "bottom navigation is rendered");
  assert.match(nav, /PRIMARY_NAV_ITEMS\.map/);
  assert.match(nav, /data-vibra-tab=\{item\.id\}/);
  assert.match(nav, /aria-current=\{active \? "page" : undefined\}/);
  assert.match(nav, /position:"fixed",left:0,right:0,bottom:0/);
});

test("VIBRA bottom navigation routes each tab to its primary screen", () => {
  const navStart = source.indexOf('aria-label="Navegación principal de VIBRA"');
  const navEnd = source.indexOf("</nav>", navStart);
  const nav = source.slice(navStart, navEnd);
  assert.match(nav, /onClick=\{\(\) => setView\(item\.id\)\}/);
  assert.match(source, /\{ id: "player", label: "Reproductor"/);
  assert.match(source, /\{ id: "library", label: "Biblioteca"/);
  assert.match(source, /\{ id: "playlists", label: "Playlists"/);
  assert.match(source, /\{ id: "modes", label: "Moods"/);
  assert.match(source, /\{ id: "karaoke", label: "Karaoke"/);
});

test("VIBRA wrapper frame is removed and the player tabs are fixed to five items", () => {
  const cleanStyles = readFileSync(new URL("../styles/owner-clean-ui.css", import.meta.url), "utf8");
  assert.match(cleanStyles, /\.hbg-vibra-pro\s*\{\s*border:0!important;\s*outline:0!important;\s*box-shadow:none!important;/);
  assert.doesNotMatch(rebuildStyles, /\.hbg-vibra-pro\s*\{[^}]*border:1px solid rgba\(100,154,255/);
  assert.ok(cleanStyles.includes("grid-template-columns:repeat(5,minmax(0,1fr))!important; overflow:hidden"));
});

test("shell renders only its selected module and has independent Profile and ADN routes", () => {
  const shell = readFileSync(new URL("../ui/Shell.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(shell, /vibraMounted|display:\s*["']none["']/);
  assert.match(shell, /profile:\s*\(/);
  assert.match(shell, /dna:\s*\(/);
  assert.match(shell, /autodj:\s*\(/);
});



test("VIBRA actions open the existing Cola and Favoritos screens without duplicate chips", () => {
  const actionStart = source.indexOf('<div className="vibra-player-actions"');
  const actionEnd = source.indexOf("</div>", actionStart);
  const shortcutStart = source.indexOf('<div className="vibra-player-shortcuts"');
  const shortcutEnd = source.indexOf("</div>", shortcutStart);
  const actions = source.slice(actionStart, actionEnd);
  const shortcuts = source.slice(shortcutStart, shortcutEnd);
  assert.equal((actions.match(/aria-label="Añadir pista a la Cola"/g) ?? []).length, 1);
  assert.equal((actions.match(/aria-label=\{favorites\.has\(currentId/g) ?? []).length, 1);
  assert.match(actions, /setView\("queue"\)/);
  assert.match(actions, /setView\("history"\)/);
  assert.doesNotMatch(shortcuts, /Cola|Favoritos/);
  assert.equal((shortcuts.match(/<button/g) ?? []).length, 4);
  assert.doesNotMatch(shortcuts, /Manos libres/);
  assert.match(shortcuts, /Modo Radio/);
  assert.match(shortcuts, /EQ 10 bandas/);
  assert.match(shortcuts, /Biblioteca/);
  assert.match(shortcuts, /Mood/);
});

test("Auto DJ shares VIBRA audio runtime while HBG Core remains globally available", () => {
  assert.match(source, /let sharedVibraAudioRuntime: SharedVibraAudioRuntime \| null = null/);
  assert.match(source, /removeSharedVibraAudioListeners\?\.\(\)/);
  assert.match(source, /if \(audioRef\.current\) persistPlaybackCheckpoint\(audioRef\.current, true\)/);
  const autoDj = readFileSync(new URL("./autoDj.tsx", import.meta.url), "utf8");
  assert.match(autoDj, /VibraModule initialView="dj" standaloneAutoDj/);
  assert.doesNotMatch(source, /VoiceCommandBar|Manos Libres · Voz ON\/OFF/);
  const voice = readFileSync(new URL("../voice/VoiceCommandBar.tsx", import.meta.url), "utf8");
  assert.match(voice, /⏹️ Stop/);
  assert.match(voice, /🎙️ Escucha/);
  assert.match(voice, /!isAndroidApp && voiceMode === "push-to-talk"/);
  assert.match(voice, /setTimeout\([\s\S]*?3_001/);
  assert.match(voice, /onPointerDown=\{\(event\) => \{ event\.preventDefault\(\); beginPushToTalk\(\); \}\}/);
  assert.match(voice, /onPointerUp=\{endPushToTalk\}/);
});


test("VIBRA profile adds time-based mood recommendation and real recent local tracks", () => {
  assert.match(source, /profileTimeMoodSuggestion/);
  assert.match(source, /REPRODUCIR SUGERENCIA/);
  assert.match(source, /activateMood\(profileTimeMoodSuggestion\.mode\)/);
  assert.match(source, /profileRecentTracks/);
  assert.match(source, /Últimas escuchas/);
  assert.match(source, /profileAnalyzedTrackCount/);
  assert.match(source, /vibra-profile-insights/);
});


test("Karaoke is controlled by its own persistent toggle inside the single party booth", () => {
  assert.match(source, /const \[karaokeEnabled, setKaraokeEnabled\] = useState\(\(\) => readStoredValue\("hbg_vibra_karaoke_enabled"\) === "true"\)/);
  assert.match(source, /KARAOKE \{karaokeEnabled \? "ACTIVO" : "INACTIVO"\}/);
  assert.match(source, /writeStoredValue\("hbg_vibra_karaoke_enabled", String\(next\)\)/);
  assert.match(source, /\{partyMode && karaokeEnabled && \(/);
});

test("player exposes the single integrated Party Pro entry without creating a second DJ screen", () => {
  assert.equal((source.match(/className="vibra-party-entry"/g) ?? []).length, 1);
  assert.match(source, /dispatchAction\("music\.party",\{enabled:true\}\)/);
  assert.match(source, /<strong>MODO FIESTA PRO<\/strong>/);
  assert.match(source, /Auto DJ · mezcla continua en una sola cabina/);
  assert.equal((source.match(/aria-label="Cabina única DJ VIBRA · Modo Fiesta"/g) ?? []).length, 1);
});

test("VIBRA reference screens exist for music upload, Focus and Relax with scoped responsive styling", () => {
  assert.match(source, /type ViewMode = [^;]*"upload"[^;]*"focus"[^;]*"relax"/);
  assert.match(source, /aria-label="Subir música a VIBRA"/);
  assert.match(source, /vibra-upload-orbit/);
  assert.match(source, /onClick=\{importFromLibrary\}/);
  assert.match(source, /aria-label="Modo Focus"/);
  assert.match(source, /vibra-focus-duration/);
  assert.match(source, /activateMood\("focus"\)/);
  assert.match(source, /setFocusSeconds\(\(remaining\) => Math\.max\(0, remaining - 1\)\)/);
  assert.match(source, /focusRunning \? "Ⅱ PAUSAR FOCUS" :/);
  assert.match(source, /REINICIAR · 25 MIN/);
  assert.match(source, /aria-label="Modo Relax"/);
  assert.match(source, /vibra-relax-landscape/);
  assert.match(source, /LLUVIA.*OCÉANO.*BOSQUE.*VIENTO/s);
  assert.match(source, /aria-pressed=\{relaxScene === scene\}/);
  assert.match(source, /setRelaxScene\(scene\)/);
  assert.match(source, /activateMood\("chill"\)/);
  for (const selector of ["vibra-screen-title", "vibra-library-upload", "vibra-focus-orb", "vibra-relax-landscape"]) {
    assert.match(vibraStyles, new RegExp("\\." + selector));
  }
});

test("secondary VIBRA screens are reached through screen-local player and DJ links", () => {
  assert.match(source, /className="vibra-player-actions"/);
  for (const view of ["karaoke", "lyrics", "queue", "history"]) assert.ok(source.includes(`setView("${view}")`));
  assert.match(source, /className="vibra-dj-tools"/);
  for (const view of ["eq", "scan", "sources", "upload", "focus", "relax"]) assert.ok(source.includes(`setView("${view}")`));
  assert.match(vibraStyles, /vibra-player-actions/);
  assert.match(rebuildStyles, /vibra-dj-tools/);
  const app = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.match(app, /import "\.\/styles\/ui-rebuild-visual\.css";/);
});

test("VIBRA includes legal source search and official deep links without pretending provider access",()=>{
  assert.match(source,/searchFreeMusicCatalog\(query, jamendoClientId\)/);
  assert.match(source,/normalizeMusicDiscoveryQuery/);
  const catalog = readFileSync(new URL("./musicSources.ts", import.meta.url), "utf8");
  assert.match(catalog,/searchAudiusTracks/);
  assert.match(catalog,/searchJamendoTracks/);
 assert.match(source,/https:\/\/open\.spotify\.com\/search/);
 assert.match(source,/https:\/\/music\.youtube\.com\/search/);
  assert.match(source, /Los servicios externos se abren en su aplicación oficial; su reproducción no se simula dentro de HBG/);
});
test("VIBRA karaoke supports local LRC TXT and SRT with explicit local persistence",()=>{
 assert.match(source,/accept="\.lrc,\.txt,\.srt,text\/plain,application\/x-subrip"/);
 assert.match(source,/parseLyricsFile\(source, file\.name/);
 assert.match(source,/saveTrackLyrics\(trackId, JSON\.stringify\(\{ format, source \}\)\)/);
 assert.match(source,/Sincronización estimada|sincronización estimada/);
 assert.match(source,/view === "karaoke"/);
 assert.match(source,/REPETIR SECCIÓN/);
 assert.match(source,/GUÍA DE VOZ · 3, 2, 1/);
});
test("VIBRA uses cosmic Energy Core artwork and avoids empty console placeholder labels",()=>{
 assert.match(source,/function VibraEnergyCore/);
 assert.match(source, /vibra-clean-disc/);
 assert.doesNotMatch(source,/Sin pista activa/);
 assert.doesNotMatch(source,/PENDIENTE/);
 assert.doesNotMatch(source,/0 PISTAS LOCALES/);
});

test("VIBRA standard full-screen player exposes aligned accessible icon controls without nested card", () => {
 assert.match(source,/vibra-player-controls/);
 assert.match(source,/aria-label=\{shuffleEnabled\s*\?\s*"Desactivar reproducción aleatoria"/);
 assert.match(source,/aria-label="Reproducir pista anterior"/);
 assert.match(source,/aria-label=\{isPlaying \? "Pausar música" : "Reproducir música"\}/);
 assert.match(source,/aria-label="Reproducir pista siguiente"/);
 assert.match(source,/aria-label=\{repeatMode==="off"\?"Activar repetición"/);
 assert.match(source,/aria-label="Abrir Karaoke y letras"/);
 assert.match(source,/aria-label=\{favorites\.has\(currentId\?\?"".*Añadir pista a Favoritos/);
 assert.match(source,/aria-label="Añadir pista a la Cola"/);
 assert.match(source,/className="vibra-player-layout" data-playing/);
 assert.doesNotMatch(source,/className="vibra-player-card"/);
 assert.doesNotMatch(source,/COLA DEL REPRODUCTOR/);
 assert.match(source,/data-visualizer-active=\{isPlaying&&visualizerVisible&&vibraModuleActive/);
});
test("VIBRA motion honors visibility and reduced motion with clean circular cover", () => {
 assert.match(vibraStyles,/vibra-cover-soft-pulse/);
 assert.match(vibraStyles,/vibra-play-pulse/);
 assert.doesNotMatch(vibraStyles,/\.vibra-visualizer-stage::after\s*\{/);
 assert.match(vibraStyles,/prefers-reduced-motion:reduce/);
 assert.match(vibraStyles,/max-width:560px/);
 assert.match(vibraStyles,/nav\[aria-label="Navegación principal de VIBRA"\]\{[^}]*width:100%/s);
 assert.match(vibraStyles,/border-left:0!important;border-right:0!important/);
});
test("Home v4 QR card and label remove the footer chip", () => {
 const landing=readFileSync(new URL("../components/UniversoLanding.tsx",import.meta.url),"utf8");
 const homeStyles=readFileSync(new URL("../styles/owner-clean-ui.css",import.meta.url),"utf8");
  const dashboardStyles=readFileSync(new URL("../styles/hbg-home-dashboard.css",import.meta.url),"utf8");
 assert.match(landing,/id: "restaurant", title: "QR RESTAURANT"/);
  assert.match(landing,/hbg-home-app-image/);
  assert.match(landing,/hbg-apps/);
 assert.match(landing,/Lobo Nocturno/);
 assert.match(landing,/Explorador HBG/);
 assert.doesNotMatch(landing,/hbg-home-restaurant-link/);
  assert.match(dashboardStyles,/grid-template-columns:repeat\(3,minmax\(0,1fr\)\)/);
 assert.match(homeStyles,/hbg-home-app-restaurant/);
 assert.match(homeStyles,/min-width:44px!important;min-height:44px!important/);
});
test("QR Cocina tab is complete and mobile tab grid is two by two", () => {
 const qrSource=readFileSync(new URL("./qrRestaurant.tsx",import.meta.url),"utf8");
 const qrStyles=readFileSync(new URL("../styles/qr-restaurant.css",import.meta.url),"utf8");
 assert.match(qrSource,/\["kitchen","Cocina"\]/);
 assert.match(qrStyles,/@media\(max-width:720px\)[\s\S]*?grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
});

test("VIBRA EQ Pro includes the ten requested bands, vertical sliders, presets and saved effects", () => {
 for (const band of ["31Hz","62Hz","125Hz","250Hz","500Hz","1kHz","2kHz","4kHz","8kHz","16kHz"]) assert.ok(source.includes(band), "band " + band);
 for (const preset of ["Custom","Normal","Clásico","Dance","Rock","Pop","Jazz","Bass","Vocal","Flat"]) assert.ok(source.includes(preset), "preset " + preset);
 assert.match(vibraStyles,/writing-mode:vertical-lr/);assert.match(source,/aria-label="Reverb"/);assert.match(source,/createVibraReverbImpulse/);assert.match(source,/hbg_vibra_eq_virtualizer/);
});
test("VIBRA delegates voice to global HBG Core and retains sleep timer and Radio shuffle/repeat", () => {
  assert.doesNotMatch(source,/VoiceCommandBar|Manos Libres · Voz ON\/OFF/);
 assert.match(source,/aria-label=\{radioMode\?"Desactivar Modo Radio":"Activar Modo Radio"\}/);
 assert.match(source,/setAutoDjEnabled\(next\)/);
 assert.match(source,/setShuffleEnabled\(next\)/);assert.match(source,/setRepeatMode\(next\?"all":"off"\)/);assert.match(source,/sleepTimerMinutes\*60\*1000/);
});
test("Home topbar gear precedes a grouped avatar and explorer label", () => {
 const landing=readFileSync(new URL("../components/UniversoLanding.tsx",import.meta.url),"utf8");
 const head=landing.slice(landing.indexOf("hbg-home-top-actions"),landing.indexOf("</header>"));
 assert.ok(head.indexOf("hbg-home-settings-trigger") < head.indexOf("hbg-home-user"));
 assert.ok(head.indexOf("hbg-home-avatar") < head.indexOf("Lobo Nocturno"));
 assert.match(head,/Explorador HBG/);
});


test("HBG Smart Music Discovery searches providers without exposing provider selectors", () => {
  assert.match(source, /searchFreeMusicCatalog\(query, jamendoClientId\)/);
  assert.match(source, /HBG SMART MUSIC DISCOVERY/);
  assert.match(source, /Buscar música gratuita/);
  assert.match(source, /smartSearchLocalResults/);
  assert.match(source, /setSourceResults\(catalog\.tracks\)/);
  const discoveryStart = source.indexOf('view === "sources"');
  const discoveryEnd = source.indexOf('view === "karaoke"', discoveryStart);
  const discovery = source.slice(discoveryStart, discoveryEnd);
  assert.doesNotMatch(source, /setSourceProvider|aria-label="Seleccionar fuente musical"/);
  assert.doesNotMatch(discovery, /AUDIUS|JAMENDO|SOUNDCLOUD/);
  assert.match(source, /hbgCore\.registerAction\("music\.search", async/);
  assert.match(source, /registerCancellableAction\("music\.playTrack", async/);
});


test("voice mood requests fall back to free catalogs and keep the queue continuous", () => {
  const directStart = source.indexOf('registerCancellableAction("music.direct"');
  const directEnd = source.indexOf('registerCancellableAction("music.autoDj"', directStart);
  const direct = source.slice(directStart, directEnd);
  assert.match(direct, /searchFreeMusicCatalog\(catalogQuery, jamendoClientId\)/);
  assert.match(direct, /source: "free-catalog"/);
  assert.match(direct, /setRepeatMode\("all"\)/);
  assert.match(direct, /playSequenceFrom\(remoteMeta\.map/);
});


test("bare music-style responses trigger catalog playback", () => {
  const directStart = source.indexOf('registerCancellableAction("music.direct"');
  const directEnd = source.indexOf('registerCancellableAction("music.autoDj"', directStart);
  const direct = source.slice(directStart, directEnd);
  assert.match(direct, /bareStyleRequest|\|\| \/\^\(\?:musica/);
});


test("offers official external services only when free search is empty", () => {
  const discoveryStart = source.indexOf('view === "sources"');
  const discoveryEnd = source.indexOf('view === "karaoke"', discoveryStart);
  const discovery = source.slice(discoveryStart, discoveryEnd);
  assert.match(discovery, /Alternativas de música online/);
  assert.match(discovery, /open\.spotify\.com\/search/);
  assert.match(discovery, /music\.youtube\.com\/search/);
  assert.match(discovery, /!sourceLoading && sourceQuery\.trim\(\)/);
});


test("voice can start a permission-aware full-device scan", () => {
  assert.match(source, /pendingAndroidScanResolveRef/);
  assert.match(source, /hbgCore\.registerAction\("music\.scanLibrary"/);
  assert.match(source, /await startAndroidDeviceScan\(\)/);
  assert.match(source, /bridge\.requestAudioPermission\(\)/);
  assert.match(source, /tracksRef\.current = refreshed/);
});
test("bare music-style responses trigger catalog playback", () => {
  const directStart = source.indexOf('registerCancellableAction("music.direct"');
  const directEnd = source.indexOf('registerCancellableAction("music.autoDj"', directStart);
  const direct = source.slice(directStart, directEnd);
  assert.match(direct, /bareStyleRequest|\\|\\| \/\^\(\?:musica/);
});

test("bare corridos and corridos tumbados requests automatically reach the free catalog fallback", () => {
  assert.match(source, /corridos\(\?:\\\\s\+tumbados\)\?/);
  const directStart = source.indexOf('registerCancellableAction("music.direct"');
  const directEnd = source.indexOf('registerCancellableAction("music.autoDj"', directStart);
  const direct = source.slice(directStart, directEnd);
  assert.match(direct, /searchFreeMusicCatalog\(catalogQuery, jamendoClientId\)/);
  assert.match(direct, /playSequenceFrom\(remoteMeta\.map/);
});