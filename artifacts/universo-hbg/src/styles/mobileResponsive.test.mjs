import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const css = await readFile(new URL("./mobile.css", import.meta.url), "utf8");
const auditCss = await readFile(new URL("./hbg-button-layout-audit.css", import.meta.url), "utf8");
const appEntry = await readFile(new URL("../App.tsx", import.meta.url), "utf8");
const shell = await readFile(new URL("../ui/Shell.tsx", import.meta.url), "utf8");
const voice = await readFile(new URL("../voice/VoiceCommandBar.tsx", import.meta.url), "utf8");
const vibra = await readFile(new URL("../modules/vibra.tsx", import.meta.url), "utf8");
const ownerGate = await readFile(new URL("../ui/OwnerGate.tsx", import.meta.url), "utf8");
const pwaInstall = await readFile(new URL("../components/PWAInstallButton.tsx", import.meta.url), "utf8");
const androidActivity = await readFile(new URL("../../../../native/vibra-android/app/src/main/java/com/hbg/universe/MainActivity.kt", import.meta.url), "utf8");
const installUnified = await readFile(new URL("../components/InstallUnified.tsx", import.meta.url), "utf8");

test("mobile layout retains responsive breakpoints and prevents horizontal shell overflow", () => {
  assert.match(css, /@media\s*\(max-width:\s*800px\)/);
  assert.match(css, /\.hbg-shell[\s\S]{0,180}grid-template-columns:\s*minmax\(0,\s*1fr\)/);
  assert.match(css, /\.hbg-main[\s\S]{0,240}overflow-x:\s*hidden/);
  assert.match(css, /min-width:\s*0/);
});

test("mobile chat composer accounts for safe areas and keyboard viewport", () => {
  assert.match(css, /100dvh/);
  assert.match(css, /env\(safe-area-inset-bottom/);
  assert.match(css, /\.hbg-core-chat-messages[\s\S]{0,300}overflow-y:\s*auto/);
  assert.match(css, /\.hbg-core-chat-input[\s\S]{0,600}min-height:\s*44px|\.hbg-core-composer-field[\s\S]{0,600}min-height:\s*44px/);
});

test("mobile form controls avoid iOS zoom and support touch manipulation", () => {
  assert.match(css, /font-size:\s*16px/);
  assert.match(css, /touch-action:\s*manipulation/);
  assert.match(css, /min-height:\s*44px/);
});

test("mobile layout does not retain a fixed-right local AI toast overlay", () => {
  assert.doesNotMatch(css, /hbg-local-ai-toast/);
  assert.match(css, /@media\s*\(max-width:\s*800px\)/);
});


test("shared button audit stylesheet is loaded and wraps controls instead of clipping them", () => {
  assert.match(appEntry, /hbg-button-layout-audit\.css/);
  assert.match(auditCss, /\.hbg-app-experience button[\s\S]*?min-width:\s*0/);
  assert.match(auditCss, /flex-wrap:\s*wrap/);
  assert.match(auditCss, /overflow-wrap:\s*anywhere/);
  assert.match(auditCss, /@media\(max-width:720px\)/);
  assert.match(auditCss, /\.hbg-profile-share-actions button:disabled/);
});


test("global voice dock keeps Escucha, Manos Libres and HBG CORE separate and reachable", () => {
  assert.match(shell, /className="hbg-global-voice-dock"/);
  assert.match(shell, /data-active-module=\{activeModule\}/);
  assert.match(shell, /compact onOpenCore/);
  assert.match(voice, /className="hbg-voice-listen-control"/);
  assert.match(voice, /className="hbg-voice-handsfree-control"/);
  assert.match(voice, /className="hbg-voice-core-open"/);
  assert.match(voice, /className="hbg-voice-more-toggle"/);
  assert.match(voice, /listenAvailable/);
  assert.match(voice, /listenControlEnabled = isAndroidApp \|\| listenAvailable/);
  assert.match(voice, /Manos Libres no está disponible con el reconocedor local/);
  assert.match(voice, /disabled=\{!isAndroidApp\}/);
});

test("global voice dock reserves space and stays above VIBRA and AUTO DJ navigation", () => {
  assert.match(auditCss, /data-active-module="vibra"/);
  assert.doesNotMatch(auditCss, /data-active-module="autodj"/);
  assert.match(auditCss, /bottom: calc\(66px \+ env\(safe-area-inset-bottom/);
  assert.match(auditCss, /padding-bottom: calc\(136px \+ env\(safe-area-inset-bottom/);
  assert.match(auditCss, /hbg-vibra-pro\.hbg-auto-dj-standalone[\s\S]*padding-bottom: calc\(82px \+ env\(safe-area-inset-bottom/);
  assert.match(auditCss, /hbg-voice-console-compact:not\(\.is-expanded\)/);
  assert.match(auditCss, /hbg-voice-console-compact\.is-expanded/);
});

test("system dropdown opens below the complete top bar and HBG CORE leaves a lane for voice controls", () => {
  assert.match(auditCss, /\.hbg-topbar-status\.is-open[\s\S]*top: calc\(100% \+ 6px\)/);
  assert.match(auditCss, /\.hbg-global-core-overlay\.is-open[\s\S]*padding-top: max\(8px, env\(safe-area-inset-top/);
  assert.match(auditCss, /\.hbg-global-core-overlay\.is-open[\s\S]*padding-bottom/);
  assert.match(auditCss, /\.hbg-global-core-dialog/);
  assert.match(css, /padding-top: max\(8px, env\(safe-area-inset-top/);
  assert.match(auditCss, /max-height: calc\(100dvh - 110px\)/);
});


test("VIBRA's fixed bottom navigation is accounted for separately from standalone AUTO DJ", () => {
  assert.match(vibra, /position:"fixed",left:0,right:0,bottom:0/);
  assert.match(vibra, /aria-label="Navegación principal de VIBRA"/);
  assert.match(vibra, /hbg-vibra-pro hbg-auto-dj-standalone/);
  assert.match(vibra, /!standaloneAutoDj &&/);
  assert.match(auditCss, /hbg-shell:has\(> \.hbg-topbar\[data-active-module="vibra"\]\)[\s\S]*grid-template-rows: 0 minmax\(0, 1fr\)/);
  assert.match(auditCss, /hbg-vibra-pro\.hbg-auto-dj-standalone[\s\S]*height: calc\(100dvh - var\(--header-h\) - 8px\)/);
  assert.match(auditCss, /max\(var\(--header-h\), calc\(40px \+ env\(safe-area-inset-top/);
  assert.match(auditCss, /hbg-vibra-pro:not\(\.hbg-auto-dj-standalone\)[\s\S]*padding-top: max\(8px, env\(safe-area-inset-top/);
  assert.doesNotMatch(shell, /hbg-global-core-launcher/);
});


test("browser and Android Back navigate through HBG modules without bypassing the OWNER gate", () => {
  assert.ok(shell.includes("history.replaceState"));
  assert.ok(shell.includes("history.pushState"));
  assert.ok(shell.includes('addEventListener("popstate"'));
  assert.ok(shell.includes("setShowCoreAssistant(false)"));
  assert.ok(shell.includes('targetModule === "terminador" && (!isOwner || checking)'));
  assert.ok(androidActivity.includes("handleBackNavigation"));
  assert.ok(androidActivity.includes("webView.canGoBack()"));
});

test("Android hardware volume keys target the media playback stream", () => {
  assert.ok(androidActivity.includes("setVolumeControlStream(AudioManager.STREAM_MUSIC)"));
});

test("global voice dock yields to modal gates and installation flows", () => {
  assert.match(auditCss, /\.hbg-global-voice-dock[\s\S]*z-index: 80/);
  assert.match(auditCss, /\.hbg-global-voice-dock\[data-core-open="true"\][\s\S]*z-index: 1201/);
  assert.match(ownerGate, /position: "fixed"/);
  assert.match(ownerGate, /zIndex: 1000/);
  assert.match(installUnified, /zIndex: 20000/);
  assert.match(shell, /setShowCoreAssistant\(false\);\s*setShowOwnerGate\(true\)/);
});


test("mobile primary controls meet 44px touch-target sizing and QR forms remain usable", () => {
  assert.match(auditCss, /\.hbg-app-experience \.hbg-btn,[\s\S]*?min-height: 44px !important/);
  assert.match(auditCss, /\.hbg-global-voice-dock \.hbg-voice-core-open,[\s\S]*?width: 44px !important/);
  assert.match(auditCss, /\.hbg-qr-restaurant input:not\(\[type="checkbox"\]\):not\(\[type="radio"\]\)[\s\S]*?min-height: 44px/);
  assert.match(auditCss, /\.hbg-qr-restaurant textarea[\s\S]*?min-height: 88px/);
});

test("Android edge-to-edge system bars use light icons on the dark HBG bars", () => {
  assert.match(androidActivity, /WindowInsetsControllerCompat\(window, window\.decorView\)/);
  assert.match(androidActivity, /isAppearanceLightStatusBars = false/);
  assert.match(androidActivity, /isAppearanceLightNavigationBars = false/);
});


test("HBG CORE dialog traps keyboard focus, closes on Escape and closes on touch outside", () => {
  assert.match(shell, /coreDialogRef = useRef/);
  assert.match(shell, /tabIndex=\{-1\}[^>]*role="dialog"/);
  assert.match(shell, /event\.key === "Escape"/);
  assert.match(shell, /event\.key !== "Tab"/);
  assert.match(shell, /dialog\.querySelectorAll<HTMLElement>/);
  assert.match(shell, /onPointerDown=\{/);
});


test("system tools panel closes on outside pointer and Escape", () => {
  assert.match(shell, /headerToolsRef = useRef/);
  assert.match(shell, /document\.addEventListener\("pointerdown"/);
  assert.match(shell, /event\.key === "Escape"/);
  assert.match(shell, /aria-controls="hbg-header-tools"/);
  assert.match(shell, /id="hbg-header-tools" role="group"/);
});

test("OwnerGate confines keyboard focus and supports safe dismissal", () => {
  assert.match(ownerGate, /dialogRef = useRef/);
  assert.match(ownerGate, /aria-modal="true"/);
  assert.match(ownerGate, /event\.key === "Escape"/);
  assert.match(ownerGate, /event\.key !== "Tab"/);
  assert.match(ownerGate, /onPointerDown=\{/);
});

test("PWA installation instructions dismiss when tapping outside", () => {
  assert.match(pwaInstall, /instructionsRef = useRef/);
  assert.match(pwaInstall, /document\.addEventListener\("pointerdown"/);
  assert.match(pwaInstall, /aria-controls="hbg-pwa-install-instructions"/);
});


test("mobile text inputs and textareas meet accessible minimum control heights", () => {
  assert.match(auditCss, /\.hbg-app-experience \.hbg-input:not\(\[type="checkbox"\]\):not\(\[type="radio"\]\)[\s\S]*?min-height: 44px !important/);
  assert.match(auditCss, /\.hbg-app-experience textarea\.hbg-input,[\s\S]*?min-height: 88px !important/);
});
