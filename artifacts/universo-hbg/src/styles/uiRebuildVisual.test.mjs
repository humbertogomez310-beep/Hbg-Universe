import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const styles = await readFile(new URL("./ui-rebuild-visual.css", import.meta.url), "utf8");
const vibraStyles = await readFile(new URL("./vibra-pro-polish.css", import.meta.url), "utf8");
const vibra = await readFile(new URL("../modules/vibra.tsx", import.meta.url), "utf8");
const instinto = await readFile(new URL("../modules/instinto.tsx", import.meta.url), "utf8");
const instintoStyles = await readFile(new URL("./instinto-cosmic.css", import.meta.url), "utf8");

test("visual rebuild provides mobile-first sans typography, glass surfaces and fixed primary navigation", () => {
  assert.match(styles, /Inter, ui-sans-serif, system-ui/);
  assert.match(styles, /backdrop-filter:\s*blur/);
  assert.match(styles, /@media\s*\(max-width:\s*600px\)/);
  assert.match(vibraStyles, /nav\[aria-label="Navegación principal de VIBRA"\][\s\S]*?position:fixed/);
  assert.match(vibraStyles, /nav\[aria-label="Navegación principal de VIBRA"\]/);
  assert.match(styles, /vibra-subscreen-header/);
});

test("VIBRA keeps the five primary tabs only on primary screens and uses a return header on sub-screens", () => {
  assert.match(vibra, /\["player", "library", "playlists", "modes", "dj", "karaoke"\] as ViewMode\[\]/);
  assert.match(vibra, /className="vibra-back-button" onClick=\{\(\) => setView\("player"\)\}/);
  assert.doesNotMatch(vibra, /className="vibra-subnav"/);
});

test("VIBRA moods are localized and library source chips are visible in their owning screen", () => {
  for (const label of ["Fiesta", "Enfocado", "Relax", "Nostalgia", "Triste", "Feliz", "Romántico", "Energía", "Dormir", "Workout"]) {
    assert.match(vibra, new RegExp(label));
  }
  assert.match(vibra, /vibra-library-source-chips/);
  assert.match(vibra, /searchFreeMusicCatalog/);
  assert.match(vibra, /Los servicios externos se abren en su aplicación oficial; su reproducción no se simula dentro de HBG/);
});

test("DJ-only tool launchers and player quick links are not a repeated global menu", () => {
  assert.match(vibra, /className="vibra-dj-tools"/);
  assert.match(vibra, /className="vibra-player-shortcuts"/);
});

test("INSTINTO keeps all eight sections reachable from a collapsible Home picker and subpages return Home", () => {
  assert.match(instinto, /className="instinto-section-picker-toggle"/);
  assert.match(instinto, /className="instinto-section-picker-list"/);
  assert.match(instinto, /className="instinto-back-button" onClick=\{\(\) => setView\("inicio"\)\}/);
  assert.doesNotMatch(instinto, /className="instinto-cosmic-nav"/);
  for (const label of ["Inicio", "Notas", "Creativo", "Inteligencia", "Ideas", "Proyectos", "Exportar", "Universo HBG"]) {
    assert.match(instinto, new RegExp(label));
  }
});

test("DJ VIBRA exposes connected dual-deck controls and Instinto Home summary cards", () => {
  assert.match(vibra, /className="vibra-dj-mixer-panel"/);
  assert.match(vibra, /setManualCrossfader\(next \/ 100\)/);
  assert.match(vibra, /aria-label="Pitch del deck activo"/);
  assert.match(vibra, /Marcar punto Cue/);
  assert.match(vibra, /Sincronizar BPM del deck entrante/);
  assert.match(instinto, /className="instinto-home-summary"/);
  assert.match(instinto, /Notas recientes/);
  assert.match(instinto, /Idea del día/);
  assert.match(instinto, /Nuevo proyecto/);
  assert.match(styles, /vibra-dj-mixer-panel/);
  assert.match(instintoStyles, /instinto-home-summary/);
});

test("manual DJ blend has explicit start and deck-promotion actions", () => {
  assert.match(vibra, /startIncomingForManualBlend\(\)/);
  assert.match(vibra, /promoteIncomingDeck\(\)/);
  assert.match(vibra, /Cambiar a Deck B/);
  assert.match(styles, /vibra-dj-manual-blend/);
});


test("reference Home shell avoids duplicate navigation and uses the clean cosmic HBG monogram", async () => {
  const shell = await readFile(new URL("../ui/Shell.tsx", import.meta.url), "utf8");
  const landing = await readFile(new URL("../components/UniversoLanding.tsx", import.meta.url), "utf8");
  assert.match(shell, /isLandingVisible && !isMobile/);
  assert.match(shell, /!isMobile && !isLandingVisible/);
  assert.match(landing, /aria-label="Monograma HBG"/);
  assert.doesNotMatch(landing, /Trazo manuscrito abstracto/);
});

test("VIBRA removes waveform bars and numbered console copy while retaining the energy core", () => {
  assert.match(vibra, /function VibraEnergyCore/);
  assert.doesNotMatch(vibra, /function VisualizerBars|VisualizerBars|vibra-energy-wave|01 \/ DIRECCIÓN MUSICAL|02 \/ SONANDO AHORA|03 \/ SIGUIENTE CANDIDATA|Auto DJ usa la biblioteca/);
  assert.match(vibra, /Dirección musical/);
  assert.match(vibra, /className="vibra-dj-mixer-panel"/);
});


test("Home reference keeps navigation honest and never displays invented profile, achievement or usage totals", async () => {
  const landing = await readFile(new URL("../components/UniversoLanding.tsx", import.meta.url), "utf8");
  const profile = await readFile(new URL("../modules/profile.tsx", import.meta.url), "utf8");
  const profileState = await readFile(new URL("../modules/profileState.ts", import.meta.url), "utf8");
  assert.match(landing, /Buscar módulos/);
  assert.match(landing, /Lobo Nocturno/);
  assert.match(landing, /onSelect\("profile"\)/);
  assert.doesNotMatch(landing, /onSelect\("dna"\)/);
  assert.doesNotMatch(landing, /Perfil sin configurar|Humberto Gómez Pedro|gatito/i);
  assert.match(profile, /Nivel \{level\.level\} · Explorador/);
  assert.match(profileState, /xp:\s*0/);
  assert.match(profile, /Medallas y logros/);
  assert.match(landing, /Sin novedades aún/);
  assert.match(landing, /Sin datos/);
  for (const invented of ["1,250 / 2,000 XP", "342", "Desbloqueaste tu primer instinto", "Usaste VIBRA por 7 días seguidos"]) {
    assert.doesNotMatch(landing, new RegExp(invented.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  }
});

test("Home and application modules share the owner reference glass palette and keep mobile cards in a two-column grid", async () => {
  const reference = await readFile(new URL("./hbg-reference-surgery.css", import.meta.url), "utf8");
  assert.match(reference, /hbg-home-info-grid \{ grid-template-columns:repeat\(2,minmax\(0,1fr\)\)!important/);
  assert.match(reference, /hbg-app-experience \.mod-header/);
  assert.match(reference, /hbg-app-experience \.hbg-card/);
  assert.match(reference, /focus-visible/);
});


test("Home does not present Logs HBG as a destination when no logs screen is implemented there", async () => {
  const landing = await readFile(new URL("../components/UniversoLanding.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(landing, /Logs HBG|Laboratorio HBG/);
  assert.match(landing, /NOVEDADES/);
});


test("Home shows persisted profile XP and remains the initial application screen", async () => {
  const landing = await readFile(new URL("../components/UniversoLanding.tsx", import.meta.url), "utf8");
  const shell = await readFile(new URL("../ui/Shell.tsx", import.meta.url), "utf8");
  const css = await readFile(new URL("./hbg-reference-surgery.css", import.meta.url), "utf8");
  assert.match(landing, /readProfileProgress/);
  assert.match(landing, /profileProgress\.xp\.toLocaleString\("es-MX"\)/);
  assert.match(landing, /role="progressbar"/);
  assert.match(landing, /aria-valuenow=\{profileProgress\.xp\}/);
  assert.doesNotMatch(landing, /width:\s*62%|1,250\s*\/\s*2,000 XP/);
  assert.match(shell, /hbgCore\.setModule\("universo"\);\s*return "universo";/);
  assert.match(css, /\.hbg-shell:has\(\.hbg-home-dashboard\) > \.hbg-topbar \{ display:none/);
  assert.match(css, /overflow:visible!important; padding:0!important/);
  assert.match(css, /\.hbg-home-core-bar \{\s*position:relative!important/);
  assert.match(css, /\.hbg-home-moon,\.hbg-home-mountains,\.hbg-home-lake \{ display:none/);
});

test("Home restores the desktop sidebar and uses compact horizontal navigation through tablet widths", async () => {
  const clean = await readFile(new URL("./owner-clean-ui.css", import.meta.url), "utf8");
  assert.match(clean, /grid-template-columns:clamp\(190px,20vw,240px\) minmax\(0,1fr\)!important/);
  assert.match(clean, /\.hbg-home-sidebar \{ display:flex!important; \}/);
  assert.match(clean, /@media \(max-width:800px\)[\s\S]*?\.hbg-home-sidebar \{[\s\S]*?flex-direction:row!important/);
  assert.match(clean, /\.hbg-home-topbar \{[\s\S]*?flex-wrap:wrap!important/);
  assert.match(clean, /\.hbg-home-search \{ order:3!important; flex:1 0 100%!important/);
});


test("document and shell provide natural vertical scrolling on mobile and desktop", async () => {
  const cyber = await readFile(new URL("./cyber.css", import.meta.url), "utf8");
  const reference = await readFile(new URL("./hbg-reference-surgery.css", import.meta.url), "utf8");
  assert.match(cyber, /html,[\s\S]*?overflow-y:\s*auto/);
  assert.match(cyber, /\.hbg-shell[\s\S]*?height:\s*auto/);
  assert.match(reference, /STRUCTURAL SCROLL CONTRACT/);
  assert.match(reference, /\.hbg-main \{[\s\S]*?overflow:visible!important/);
  assert.match(reference, /\.hbg-app-experience:not\(\.hbg-app-experience-core\)[\s\S]*?overflow:visible!important/);
});

test("Home topbar exposes a functional compact settings menu", async () => {
  const landing = await readFile(new URL("../components/UniversoLanding.tsx", import.meta.url), "utf8");
  const styles = await readFile(new URL("./owner-clean-ui.css", import.meta.url), "utf8");
  assert.match(landing, /hbg-home-settings-trigger/);
  assert.match(landing, /Ajustes rápidos de Universo HBG/);
  assert.match(landing, /setShowUnifiedInstall\(true\)/);
  assert.match(landing, /onCoreOpen/);
  assert.match(landing, /onCoreOpen/);
  assert.match(styles, /\.hbg-home-settings-menu/);
});


test("Home cards use dedicated app imagery and no duplicated static Core footer", async () => {
  const landing = await readFile(new URL("../components/UniversoLanding.tsx", import.meta.url), "utf8");
  const dashboard = await readFile(new URL("./hbg-home-dashboard.css", import.meta.url), "utf8");
  assert.match(landing, /hbg-home-app-image/);
  assert.match(landing, /hbg-apps/);
  assert.doesNotMatch(landing, /hbg-home-core-bar|Habla con HBG CORE/);
  assert.match(dashboard, /grid-template-columns:repeat\(3,minmax\(0,1fr\)\)/);
  assert.match(landing, /Sin datos aún/);
});


test("mobile Home keeps the welcome panel compact and exposes module cards in the first dashboard flow", async () => {
  const clean = await readFile(new URL("./owner-clean-ui.css", import.meta.url), "utf8");
  assert.match(clean, /OWNER MOBILE HOME COMPOSITION 2026-12/);
  assert.match(clean, /grid-template-areas:"brand actions" "search search"/);
  assert.match(clean, /height:164px!important;\s*min-height:164px!important;\s*max-height:164px!important/);
  assert.match(clean, /grid-template-rows:auto 56px auto!important/);
  assert.match(clean, /min-height:142px!important/);
  assert.match(clean, /hbg-home-info-grid[\s\S]*?repeat\(2,minmax\(0,1fr\)\)/);
});


test("Home keeps ADN Digital exclusively inside Perfil and removes its duplicate dashboard card", async () => {
  const landing = await readFile(new URL("../components/UniversoLanding.tsx", import.meta.url), "utf8");
  const profile = await readFile(new URL("../modules/profile.tsx", import.meta.url), "utf8");
  assert.match(landing, /hbg-home-adn/);
  assert.match(landing, /onSelect\("profile"\)/);
  assert.match(profile, /Abrir ADN Digital/);
  assert.match(profile, /aria-label="ADN Digital"/);
});

test("Home, Perfil and ADN Digital display the level derived from cumulative profile XP", async () => {
  const landing = await readFile(new URL("../components/UniversoLanding.tsx", import.meta.url), "utf8");
  const profile = await readFile(new URL("../modules/profile.tsx", import.meta.url), "utf8");
  const state = await readFile(new URL("../modules/profileState.ts", import.meta.url), "utf8");
  assert.match(state, /Math\.floor\(safeXp \/ XP_PER_LEVEL\) \+ 1/);
  assert.match(landing, /getProfileLevel\(profileProgress\.xp\)/);
  assert.match(profile, /getProfileLevel\(progress\.xp\)/);
  assert.doesNotMatch(landing + profile, /Nivel 12/);
});


test("Home VIBRA and AUTO DJ use distinct product-led artwork instead of rejected generic images", async () => {
  const landing = await readFile(new URL("../components/UniversoLanding.tsx", import.meta.url), "utf8");
  const dashboard = await readFile(new URL("./hbg-home-dashboard.css", import.meta.url), "utf8");
  assert.match(landing, /hbg-home-app-art-vibra/);
  assert.match(landing, /hbg-home-app-art-autodj/);
  assert.match(landing, /hbg-dj-metal/);
  assert.match(landing, /const artworkPrefix = `hbg-\${id}`;/);
  assert.match(landing, /stroke=\{`url\(#\$\{artworkPrefix\}-glow\)`\}/);
  assert.match(dashboard, /\.hbg-home-app-art-vibra/);
  assert.match(dashboard, /\.hbg-home-app-art-autodj/);
  assert.doesNotMatch(landing, /auto-dj-home\.webp|vibra-home\.webp/);
});
