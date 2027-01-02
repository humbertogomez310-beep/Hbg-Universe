import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { isPersistentVoiceError } from "./voiceCommandUi.ts";

test("voice errors are identified without misclassifying successful responses", () => {
  assert.equal(isPersistentVoiceError("Reproduciendo."), false);
  assert.equal(isPersistentVoiceError("Objetivo musical actualizado: romántica."), false);
  assert.equal(isPersistentVoiceError("No se pudo reproducir."), true);
  assert.equal(isPersistentVoiceError("No entendí el comando."), true);
  assert.equal(isPersistentVoiceError("Esa operación requiere una sesión autorizada."), true);
});

test("web wake filter, ten-second session ducking and voice mode are wired without replacing native Android", () => {
 const source=readFileSync(new URL("./VoiceCommandBar.tsx",import.meta.url),"utf8");
 assert.match(source,/shouldAcceptBrowserVoiceResult/); assert.match(source,/voiceMode/); assert.match(source,/browserButtonCommandRef\.current = true/); assert.match(source,/10_000/); assert.match(source,/wakeSessionActiveRef/); assert.doesNotMatch(source,/releaseDuck\(\); }, 2_000/); assert.match(source,/if \(voiceSessionActive\) ensureVoiceAudioSession\(\)/); assert.match(source,/startVoiceWake/);
});
test("voice console is integrated, persistent, and hands-free messages need no manual dismissal", () => {
  const source = readFileSync(new URL("./VoiceCommandBar.tsx", import.meta.url), "utf8");
  assert.match(source, /className=\{"hbg-voice-console"/);
  assert.doesNotMatch(source, /position:\s*"fixed"/);
  assert.doesNotMatch(source, /VOICE_RESPONSE_DISMISS_MS/);
  assert.match(source, /!handsFreeEnabled && !dismissedError/);
});

test("voice interaction shows the recognized command and response in a temporary card", () => {
  const source = readFileSync(new URL("./VoiceCommandBar.tsx", import.meta.url), "utf8");
  assert.match(source, /recentInteraction/);
  assert.match(source, /TE ESCUCHÉ:/);
  assert.match(source, /HBG:/);
  assert.match(source, /showRecentInteraction\(recognizedText, response\)/);
  assert.match(source, /userSelect: "text"/);
  assert.match(source, /8_000/);
  assert.doesNotMatch(source, /Historial de conversación por voz/);
});

test("ordinary command errors are temporary while device microphone errors remain persistent", () => {
  const source = readFileSync(new URL("./VoiceCommandBar.tsx", import.meta.url), "utf8");
  assert.match(source, /short-lived interaction card/);
  assert.doesNotMatch(source, /setPersistentError\(response\)/);
  assert.ok(source.includes("Reconocimiento local Android no disponible. No se usará el motor del navegador como sustituto."));
  assert.ok(source.includes("No se pudo iniciar Manos Libres. Revisa el permiso del micrófono y la compatibilidad de reconocimiento sin conexión."));
});

test("voice interaction history is not persisted and legacy chat data is cleared", () => {
  const source = readFileSync(new URL("./VoiceCommandBar.tsx", import.meta.url), "utf8");
  assert.match(source, /hbg_voice_conversation_owner_v1/);
  assert.match(source, /hbg_voice_conversation_user_v1/);
  assert.match(source, /localStorage\.removeItem/);
  assert.doesNotMatch(source, /loadVoiceConversation/);
  assert.doesNotMatch(source, /localStorage\.setItem\(conversationStorageKey/);
  assert.doesNotMatch(source, /fetch\([^)]*conversation/i);
});

test("voice cancellation bypasses the normal queue and requests HBG Core abort", () => {
  const source = readFileSync(new URL("./VoiceCommandBar.tsx", import.meta.url), "utf8");
  const cancelIndex = source.indexOf('if (interpretation.action.type === "CANCEL")');
  const queueIndex = source.indexOf("commandQueueRef.current.push(text)");
  assert.ok(cancelIndex >= 0 && queueIndex > cancelIndex, "cancellation is handled before queue insertion");
  assert.match(source, /commandQueueRef\.current\.length = 0/);
  assert.match(source, /hbgCore\.cancelPending\(\)/);
  assert.match(source, /La tarea sigue en curso y todavía no ha confirmado/);
});

test("native Android receives active-task boundaries for cancellation gating", () => {
  const source = readFileSync(new URL("./VoiceCommandBar.tsx", import.meta.url), "utf8");
  assert.match(source, /setVoiceTaskActive\?\.\(true\)/);
  assert.match(source, /setVoiceTaskActive\?\.\(false\)/);
});

test("Android hands-free standby restores VIBRA volume outside active voice interactions", () => {
  const source = readFileSync(new URL("./VoiceCommandBar.tsx", import.meta.url), "utf8");
  assert.match(source, /shouldDuckForVoiceInteraction\(\{/);
  assert.doesNotMatch(source, /const voiceSessionActive = handsFreeEnabled \|\|/);
  assert.match(source, /browserListening: browserVoice\.listening/);
});

test("voice commands retain browser capture and add native Android hands-free", () => {
  const source = readFileSync(new URL("./VoiceCommandBar.tsx", import.meta.url), "utf8");
  assert.match(source, /useVoiceCapture/);
  assert.match(source, /browserVoice\.start\(\)/);
  assert.match(source, /browserVoice\.cancel\(\)/);
  assert.match(source, /isVoiceWakeAvailable/);
  assert.match(source, /startVoiceWake/);
  assert.match(source, /window\.speechSynthesis\.speak/);
  assert.match(source, /no garantiza procesamiento local/);
});



test("Android hands-free exposes explicit standby state and user pause/resume controls", () => {
  const source = readFileSync(new URL("./VoiceCommandBar.tsx", import.meta.url), "utf8");
  assert.match(source, /MANOS LIBRES EN ESPERA/);
  assert.match(source, /MANOS LIBRES EN PAUSA/);
  assert.match(source, /pauseVoiceWakeByUser/);
  assert.match(source, /resumeVoiceWakeByUser/);
  assert.match(source, /DISABLE_VOICE_WAKE/);
});


test("Android listener offers lock-screen pause, resume, and explicit full shutdown", () => {
  const service = readFileSync(new URL("../../../../native/vibra-android/app/src/main/java/com/hbg/universe/VoiceWakeService.kt", import.meta.url), "utf8");
  const activity = readFileSync(new URL("../../../../native/vibra-android/app/src/main/java/com/hbg/universe/MainActivity.kt", import.meta.url), "utf8");
  assert.match(service, /ACTION_USER_PAUSE/);
  assert.match(service, /ACTION_USER_RESUME/);
  assert.match(service, /Pausar escucha/);
  assert.match(service, /Reanudar escucha/);
  assert.match(service, /VISIBILITY_PUBLIC/);
  assert.match(activity, /POST_NOTIFICATIONS/);
  assert.match(activity, /pauseVoiceWakeByUser/);
  assert.match(activity, /resumeVoiceWakeByUser/);
  assert.match(activity, /isVoiceWakeTemporarilyPaused/);
});


test("visible STOP control requests cancellation, stops native/browser TTS, and suppresses restarted speech", () => {
  const source = readFileSync(new URL("./VoiceCommandBar.tsx", import.meta.url), "utf8");
  assert.match(source, /⏹️ Stop/);
  assert.match(source, /hbgCore\.cancelPending\(\)/);
  assert.match(source, /androidBridge\?\.stopSpeaking\(\)/);
  assert.match(source, /window\.speechSynthesis\?\.cancel\(\)/);
  assert.match(source, /stopRequestedRef\.current/);
});

test("HBG Core composer requires a three-second hold and sends the final transcript on release", () => {
  const core = readFileSync(new URL("../modules/universo.tsx", import.meta.url), "utf8");
  assert.match(core, /pttHoldTimerRef/);
  assert.match(core, /}, 3000\)/);
  assert.match(core, /onPointerDown=\{\(event\) => \{ if \(event\.button === 0\) beginPttHold\(\); \}\}/);
  assert.match(core, /onPointerUp=\{finishPttHold\}/);
  assert.match(core, /pttVoice\.stop\(\)/);
  assert.match(core, /sendMessage\(transcript\)/);
});

test("TTS attenuates music without pausing the global player and exposes Stop", () => {
  const source = readFileSync(new URL("./VoiceCommandBar.tsx", import.meta.url), "utf8");
  const manager = readFileSync(new URL("../core/audioManager.ts", import.meta.url), "utf8");
  assert.match(source, /beginVoiceDuckingSession/);
  assert.match(source, /releaseTtsAudioSession\(\)/);
  assert.match(source, /beginVoiceAudioFocus\?\.\(\)/);
  assert.match(source, /endVoiceAudioFocus\?\.\(\)/);
  assert.match(manager, /VOICE_DUCK_FACTOR = 0\.5/);
  assert.match(manager, /beginVoiceDuckingSession/);
  assert.match(source, /⏹️ Stop/);
});

test("Shell unmounts inactive modules while shared audio runtime survives", () => {
  const shell = readFileSync(new URL("../ui/Shell.tsx", import.meta.url), "utf8");
  const vibra = readFileSync(new URL("../modules/vibra.tsx", import.meta.url), "utf8");
  assert.match(shell, /<ModulePanel\s+module=\{activeModule\}/);
  assert.doesNotMatch(shell, /vibraMounted|display:\s*activeModule === "vibra"/);
  assert.match(vibra, /let sharedVibraAudioRuntime: SharedVibraAudioRuntime \| null = null/);
});

test("HBG Core is a single global assistant mounted by Shell, not duplicated inside modules", () => {
   const shell = readFileSync(new URL("../ui/Shell.tsx", import.meta.url), "utf8");
   const instinto = readFileSync(new URL("../modules/instinto.tsx", import.meta.url), "utf8");
   const vibra = readFileSync(new URL("../modules/vibra.tsx", import.meta.url), "utf8");
   const voice = readFileSync(new URL("../voice/VoiceCommandBar.tsx", import.meta.url), "utf8");
   assert.match(shell, /LazyHBGCoreModule/);
   assert.match(voice, /hbg-voice-core-open/);
   assert.match(shell, /hbg-global-core-overlay is-open/);
   assert.match(shell, /<VoiceCommandBar accentColor="#9565ff" compact \/>/);
   assert.doesNotMatch(shell, /\{showCoreAssistant\s*&&/);
   assert.match(shell, /subscribeEvent\("hbg\.ui\.core\.open"/);
   assert.match(shell, /assistant\.activeModule/);
   assert.match(shell, /setActiveModule\(module\);[\s\S]*setShowCoreAssistant\(false\);[\s\S]*setShowMenu\(false\)/);
   assert.doesNotMatch(instinto, /VoiceCommandBar|instinto-core-voice/);
 });

test("Global HBG Core exposes one unified hands-free control independently of VIBRA", () => {
  const voice = readFileSync(new URL("./VoiceCommandBar.tsx", import.meta.url), "utf8");
  const vibra = readFileSync(new URL("../modules/vibra.tsx", import.meta.url), "utf8");
  assert.match(voice, /Mantiene HBG Core atento/);
  assert.match(voice, /MANOS LIBRES · APAGAR/);
  assert.match(voice, /MANOS LIBRES · ACTIVAR/);
  assert.doesNotMatch(voice, /🎙 ESCUCHA|hbg-voice-listen-control|handleListenClick/);
  assert.match(voice, /handleHandsFreeClick/);
  assert.match(voice, /browserVoice\.start\(\)/);
  assert.match(voice, /browserVoice\.cancel\(\)/);
  assert.match(voice, /startVoiceWake/);
  assert.match(voice, /setCompactExpanded\(\(open\) => !open\)/);
  assert.match(voice, /hbg-core-home\.webp/);
  assert.doesNotMatch(vibra, /Manos Libres · Voz ON\/OFF|VoiceCommandBar/);
});

test("microphone capture ducks in-app audio and requests optional Android focus without pausing playback", () => {
  const source = readFileSync(new URL("./VoiceCommandBar.tsx", import.meta.url), "utf8");
  assert.match(source, /voiceSessionReleaseRef\.current = \(\) => \{/);
  assert.match(source, /beginVoiceAudioFocus\?\.\(\)/);
  assert.match(source, /endVoiceAudioFocus\?\.\(\)/);
  assert.match(source, /const releaseDucking = beginVoiceDuckingSession\(\)/);
  assert.doesNotMatch(source, /beginVoiceAudioSession/);
});

test("browser wake follow-up keeps the confirmed wake state armed while listening", () => {
  const source = readFileSync(new URL("./VoiceCommandBar.tsx", import.meta.url), "utf8");
  const start = source.indexOf("if (!browserWakeArmed || isAndroidApp || processing || browserVoice.listening)");
  const end = source.indexOf("}, [browserWakeArmed", start);
  assert.ok(start >= 0 && end > start, "browser follow-up effect exists");
  const followup = source.slice(start, end);
  assert.match(followup, /browserVoice\.start\(\)/);
  assert.doesNotMatch(followup, /setBrowserWakeArmed\(false\)/);
  assert.match(followup, /Keep the confirmed wake state armed/);
});

test("voice ducking restores the previous music level without invoking playback pause", () => {
  const manager = readFileSync(new URL("../core/audioManager.ts", import.meta.url), "utf8");
  const tests = readFileSync(new URL("../core/audioManager.test.mjs", import.meta.url), "utf8");
  assert.match(manager, /beginVoiceDuckingSession/);
  assert.match(tests, /browser ducking changes volume without firing playback pause or restore lifecycle/);
  assert.match(tests, /assert\.deepEqual\(events, \[\]\)/);
  assert.match(tests, /assert\.deepEqual\(factors, \[1, VOICE_DUCK_FACTOR, 1\]\)/);
});

test("Android legacy recognizer fails closed and never downloads or schedules language models", () => {
  const service = readFileSync(new URL("../../../../native/vibra-android/app/src/main/java/com/hbg/universe/VoiceWakeService.kt", import.meta.url), "utf8");
  assert.doesNotMatch(service, /triggerModelDownload|requestOnDeviceModelDownload|ModelDownloadListener/);
  assert.match(service, /offline-language-unavailable/);
  assert.match(service, /ArrayList\(VoiceCommandVocabulary\.biasingPhrases\)/);
  const vocabulary = readFileSync(new URL("../../../../native/vibra-android/app/src/main/java/com/hbg/universe/VoiceCommandVocabulary.kt", import.meta.url), "utf8");
  assert.match(vocabulary, /Small, domain-specific phrase bias/);
  assert.doesNotMatch(vocabulary, /Terminador|modifica código|desarrollo/i);
  assert.doesNotMatch(readFileSync(new URL("./VoiceCommandBar.tsx", import.meta.url), "utf8"), /offline-language-download|CANCELAR DESCARGA/);
});


test("the global voice console is mounted once by Shell and survives module navigation", () => {
  const shell = readFileSync(new URL("../ui/Shell.tsx", import.meta.url), "utf8");
  const core = readFileSync(new URL("../modules/universo.tsx", import.meta.url), "utf8");
  assert.ok(shell.includes('import { VoiceCommandBar } from "../voice/VoiceCommandBar";'));
  assert.ok(shell.includes('<section ref={coreDialogRef} tabIndex={-1} className="hbg-global-core-dialog"'));
  assert.ok(shell.includes('className="hbg-global-voice-dock"'));
  assert.ok(shell.includes('<VoiceCommandBar accentColor="#9565ff" compact />'));
  assert.equal((shell.match(/<VoiceCommandBar /g) ?? []).length, 1);
  const dialogClassIndex = shell.indexOf('className="hbg-global-core-dialog"');
  const overlayStart = shell.lastIndexOf("<section", dialogClassIndex);
  const overlayEnd = shell.indexOf('</section>', overlayStart);
  assert.ok(overlayStart >= 0 && overlayEnd > overlayStart);
  assert.doesNotMatch(shell.slice(overlayStart, overlayEnd), /VoiceCommandBar/);
  assert.doesNotMatch(core, /VoiceCommandBar/);
  const voice = readFileSync(new URL("./VoiceCommandBar.tsx", import.meta.url), "utf8");
  assert.ok(voice.includes('localStorage.setItem("hbg_voice_speech_enabled", String(speechEnabled))'));
  assert.ok(voice.includes('localStorage.getItem("hbg_vibra_voice_speech_enabled")'));
});


test("HBG Core uses one unified hands-free control and removes the separate one-shot Escucha button", () => {
  const voice = readFileSync(new URL("./VoiceCommandBar.tsx", import.meta.url), "utf8");
  const bridge = readFileSync(new URL("../modules/androidMediaStoreBridge.ts", import.meta.url), "utf8");
  const service = readFileSync(new URL("../../../../native/vibra-android/app/src/main/java/com/hbg/universe/VoiceWakeService.kt", import.meta.url), "utf8");
  const activity = readFileSync(new URL("../../../../native/vibra-android/app/src/main/java/com/hbg/universe/MainActivity.kt", import.meta.url), "utf8");
  assert.doesNotMatch(voice, /🎙 ESCUCHA|hbg-voice-listen-control|handleListenClick/);
  assert.match(voice, /MANOS LIBRES · ACTIVAR/);
  assert.match(voice, /setVoiceMode\("always"\)/);
  assert.match(bridge, /startVoiceWake/);
  assert.match(service, /ACTION_START/);
  assert.match(activity, /startVoiceWake/);
});

test("Android ducks music for a combined wake phrase and command before final recognition", () => {
  const service = readFileSync(new URL("../../../../native/vibra-android/app/src/main/java/com/hbg/universe/VoiceWakeService.kt", import.meta.url), "utf8");
  const partialStart = service.indexOf("override fun onPartialResults");
  const partialEnd = service.indexOf("override fun onEvent", partialStart);
  const partial = service.slice(partialStart, partialEnd);
  const wakeBranchStart = partial.indexOf("if (wakeCandidate != null)");
  const wakeBranchEnd = partial.indexOf("return", wakeBranchStart);
  const wakeBranch = partial.slice(wakeBranchStart, wakeBranchEnd);
  assert.match(wakeBranch, /hasWakeCommand\(wakeCandidate\)/);
  assert.match(wakeBranch, /sendStatus\("wake-command-heard"\)/);
  assert.match(service, /sendStatus\("wake-command-capture-ended"\)/);
  const voice = readFileSync(new URL("./VoiceCommandBar.tsx", import.meta.url), "utf8");
  assert.match(voice, /wake-command-capture-ended/);
  assert.match(voice, /setWakePending\(true\)/);
  assert.match(voice, /beginVoiceDuckingSession/);
});


test("browser wake phrase ducks music from interim recognition before the final command transcript", () => {
  const capture = readFileSync(new URL("./useVoiceCapture.ts", import.meta.url), "utf8");
  const voice = readFileSync(new URL("./VoiceCommandBar.tsx", import.meta.url), "utf8");
  assert.match(capture, /recognition\.interimResults = true/);
  assert.match(capture, /onInterimRef\.current\?\.\(transcript\)/);
  assert.match(voice, /inspectUtterance\(text\)\.wakePhrasePresent/);
  assert.match(voice, /useVoiceCapture\(handleResult, undefined, handleBrowserInterimResult\)/);
  assert.match(voice, /browserListening: browserVoice\.listening/);
});
