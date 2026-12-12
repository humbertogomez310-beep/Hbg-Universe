import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";

const source = readFileSync(new URL("./vibra.tsx", import.meta.url), "utf8");
const djSource = readFileSync(new URL("./VibraDjModule.tsx", import.meta.url), "utf8");
const djEngineSource = readFileSync(new URL("./vibraDjIndependentEngine.ts", import.meta.url), "utf8");

test("DJ VIBRA has its own navigation view", () => {
  assert.match(source, /type ViewMode = [^;]*"dj"/);
  assert.match(source, /\{ id: "dj", label: "DJ VIBRA" \}/);
});

test("Auto DJ and Fiesta PRO render from the independent DJ module", () => {
  assert.match(source, /import \{ VibraDjModule \} from "\.\/VibraDjModule"/);
  assert.match(source, /<VibraDjModule tracks=\{tracks\} active=\{view === "dj"\} \/>/);
  assert.match(djSource, /display: active \? "block" : "none"/);
  assert.match(djSource, /DECK A · ACTIVO/);
  assert.match(djSource, /DECK B · ENTRANTE/);
  assert.match(djSource, /CROSSFADE/);
  assert.match(djSource, /AUTO DJ/);
  assert.match(djSource, /FIESTA PRO/);
  assert.match(djSource, /EQ PRO · SOLO DECKS DJ/);
  assert.match(djSource, /DIRECCIÓN MUSICAL · SOLO AUTO DJ/);
});

test("voice and HBG Core activation route Auto DJ and Fiesta to the independent module", () => {
  assert.match(source, /registerCancellableAction\("music\.autoDj"[\s\S]*?dispatchAction\("music\.dj\.autoDj"/);
  assert.match(source, /registerCancellableAction\("music\.party"[\s\S]*?dispatchAction\("music\.dj\.party"/);
  assert.match(djSource, /registerAction\("music\.dj\.autoDj"/);
  assert.match(djSource, /registerAction\("music\.dj\.party"/);
  assert.match(djSource, /registerAction\("music\.dj\.direct"/);
});

test("normal and DJ playback engines hand off ownership without sharing audio elements", () => {
  assert.match(source, /registerAction\("music\.normal\.pause"/);
  assert.match(source, /dispatchAction\("music\.dj\.pause"/);
  assert.match(djSource, /dispatchAction\("music\.normal\.pause"/);
  assert.match(djSource, /from "\.\/vibraDjIndependentEngine"/);
  assert.match(djEngineSource, /creates and owns both audio elements/);
  assert.match(djEngineSource, /options\.audioFactory\?\.\(\) \?\? new Audio\(\)/);
  assert.doesNotMatch(source, /<VibraDjModule[^>]*audioRef=/);
});

test("voice capture ducks both playback engines without pausing either", () => {
  assert.match(source, /dispatchAction\("music\.dj\.voiceCapture", \{ active: true \}\)/);
  assert.match(source, /dispatchAction\("music\.dj\.voiceCapture", \{ active: false \}\)/);
  assert.match(djSource, /engineRef\.current\?\.setInteractionActive\(payload\.active\)/);
  assert.match(djEngineSource, /setInteractionActive\(active: boolean\)/);
  assert.match(djEngineSource, /active \? 0\.25 : 1/);
});

test("other VIBRA screens retain compact playback controls", () => {
  assert.match(source, /view !== "player" && currentTrack/);
  assert.match(source, /aria-label="Reproductor compacto"/);
  assert.match(source, /onClick=\{togglePlay\}/);
});

test("independent DJ console exposes manual deck, crossfade and Auto DJ controls", () => {
  assert.match(djSource, /CARGAR A/);
  assert.match(djSource, /▶ PLAY/);
  assert.match(djSource, /Ⅱ PAUSA/);
  assert.match(djSource, /■ STOP/);
  assert.match(djSource, /PREPARAR B/);
  assert.match(djSource, /CROSSFADE/);
  assert.match(djSource, /SIGUIENTE/);
  assert.match(djSource, /ALEATORIO/);
  assert.match(djSource, /REPETIR COLA/);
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

test("VIBRA keeps browser folder scanning and Android MediaStore import available", () => {
  assert.match(source, /hasAudioDirectoryPicker, pickAudioDirectory/);
  assert.match(source, /startDeviceDirectoryScan/);
  assert.match(source, /AUTORIZAR CARPETA Y ESCANEAR/);
  assert.match(source, /webkitdirectory/);
  assert.match(source, /importAndroidAudioLibrary/);
  assert.match(source, /hbg:audio-permission/);
});

test("device folder scan remains sequential and requires confirmation for duplicate removal", () => {
  assert.match(source, /for \(const file of Array\.from\(files\)\)/);
  assert.match(source, /crypto\.subtle\.digest\("SHA-256"/);
  assert.match(source, /maxHashBytes = 32 \* 1024 \* 1024/);
  assert.match(source, /window\.confirm\(/);
});
