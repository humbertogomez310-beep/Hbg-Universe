import { useCallback, useEffect, useRef, useState } from "react";
import { useVoiceCapture } from "./useVoiceCapture";
import { detectVoiceAvailability } from "./voiceCompatibility";
import { getDeviceSpeechLocale, selectSpeechSynthesisVoice } from "./speechLocale";
import { interpretUtterance } from "./lingua";
import { readVoiceMode, type VoiceMode, shouldAcceptBrowserVoiceResult } from "./voiceMode";
import { executeVoiceAction } from "./actionExecutor";
import { beginVoiceDuckingSession, shouldDuckForVoiceInteraction } from "../core/audioManager";
import { hbgCore } from "../core/hbgCore";
import { getAndroidBridge } from "../modules/androidMediaStoreBridge";
import { VOICE_COMMAND_CATALOG } from "./voiceCommandCatalog";
import { applySpeechCorrections } from "../modules/instintoLearning";
import { loadSharedLearningProfile } from "../core/learning";
import { applyLearningIfEligible, getLearnableIntent } from "./learningDetection";
// TODO: test de integración real con @testing-library/react
// + jsdom. Pendiente de infraestructura de testing.
// Prioridad: alta. Sprint post P1-R.

const WAKE_FOLLOWUP_DELAY_MS = 120;

function getSpeechWatchdogMs(text: string): number {
  // Never let a lost native/browser completion event hold music ducking for a minute.
  // Budget roughly 15 characters/second plus startup slack, with hard bounds.
  return Math.min(45_000, Math.max(8_000, Math.ceil(text.trim().length / 15 * 1_000) + 5_000));
}
type NativeTtsStatus = {
  available: boolean;
  language: string | null;
  offline: boolean | null;
};

function readNativeTtsStatus(): NativeTtsStatus {
  const bridge = getAndroidBridge();
  if (!bridge?.getTtsStatus) return { available: false, language: null, offline: null };
  try {
    const parsed = JSON.parse(bridge.getTtsStatus()) as Record<string, unknown>;
    return {
      available: parsed.available === true,
      language: typeof parsed.language === "string" ? parsed.language : null,
      offline: typeof parsed.offline === "boolean" ? parsed.offline : null,
    };
  } catch {
    return { available: false, language: null, offline: null };
  }
}

export function VoiceCommandBar({ accentColor, compact = false, onOpenCore }: { accentColor: string; compact?: boolean; onOpenCore?: () => void }) {
  const [processing, setProcessing] = useState(false);
  const processingRef = useRef(false);
  const stopRequestedRef = useRef(false);
  const commandQueueRef = useRef<string[]>([]);
  const drainingQueueRef = useRef(false);
  const [lastResponseText, setLastResponseText] = useState<string | null>(null);
  const [recentInteraction, setRecentInteraction] = useState<{ recognizedText: string; responseText: string } | null>(null);
  const recentInteractionTimeoutRef = useRef<number | null>(null);
  const learningProfileRef = useRef<Awaited<ReturnType<typeof loadSharedLearningProfile>> | null>(null);
  const [persistentError, setPersistentError] = useState<string | null>(null);
  const [dismissedError, setDismissedError] = useState(false);
  const [speechEnabled, setSpeechEnabled] = useState(() => {
    try {
      return (localStorage.getItem("hbg_voice_speech_enabled") ?? localStorage.getItem("hbg_vibra_voice_speech_enabled")) !== "false";
    } catch {
      return true;
    }
  });
  const [commandsOpen, setCommandsOpen] = useState(false);
  const [compactExpanded, setCompactExpanded] = useState(false);
  const [handsFreeEnabled, setHandsFreeEnabled] = useState(() => getAndroidBridge()?.isVoiceWakeRequested?.() ?? false);
  const [commandCaptureActive, setCommandCaptureActive] = useState(false);
  const [nativeVoiceUserPaused, setNativeVoiceUserPaused] = useState(() => getAndroidBridge()?.isVoiceWakeUserPaused?.() ?? false);
  const [wakePending, setWakePending] = useState(false);
  const [nativeVoiceStatus, setNativeVoiceStatus] = useState(() => getAndroidBridge()?.isVoiceWakeTemporarilyPaused?.() ? "temporarily-paused" : "idle");
  const [nativeVoiceLanguage, setNativeVoiceLanguage] = useState<string | null>(null);
  const [nativeTtsStatus, setNativeTtsStatus] = useState<NativeTtsStatus>(() => readNativeTtsStatus());
  const [browserSpeechVoices, setBrowserSpeechVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [browserWakeArmed, setBrowserWakeArmed] = useState(false);
  const [wakeSessionActive, setWakeSessionActive] = useState(false);
  const wakeSessionActiveRef = useRef(false);
  const wakeSessionTimeoutRef = useRef<number | null>(null);
  const [voiceMode, setVoiceMode] = useState<VoiceMode>(() => readVoiceMode());
  const browserButtonCommandRef = useRef(false);
  const pttHoldTimeoutRef = useRef<number | null>(null);
  const pttAuthorizationTimeoutRef = useRef<number | null>(null);
  const pttActiveRef = useRef(false);
  const [pttActive, setPttActive] = useState(false);
  const browserDuckTimeoutRef = useRef<number | null>(null);
  const voiceSessionReleaseRef = useRef<(() => void) | null>(null);
  const browserCancelRef = useRef<() => void>(() => undefined);
  const browserVoicePauseForTtsRef = useRef<() => boolean>(() => false);
  const browserVoiceResumeAfterTtsRef = useRef<(echoDelayMs?: number) => void>(() => undefined);

  useEffect(() => { try { localStorage.setItem("hbg_voice_mode", voiceMode); } catch { /* storage unavailable */ } }, [voiceMode]);

  const showRecentInteraction = useCallback((recognizedText: string, responseText: string) => {
    setRecentInteraction({ recognizedText: recognizedText.trim(), responseText: responseText.trim() });
    if (recentInteractionTimeoutRef.current !== null) window.clearTimeout(recentInteractionTimeoutRef.current);
    recentInteractionTimeoutRef.current = window.setTimeout(() => {
      setRecentInteraction(null);
      recentInteractionTimeoutRef.current = null;
    }, 8_000);
  }, []);

  useEffect(() => {
    let active = true;
    // Load personal speech corrections once in the background. Voice execution
    // never waits for IndexedDB reads or writes before interpreting a command.
    void loadSharedLearningProfile()
      .then((profile) => { if (active) learningProfileRef.current = profile; })
      .catch(() => undefined);
    // Remove legacy persistent chat transcripts; the console now shows only a
    // short-lived recognition/response card on this device.
    try {
      localStorage.removeItem("hbg_voice_conversation_owner_v1");
      localStorage.removeItem("hbg_voice_conversation_user_v1");
    } catch { /* local storage may be unavailable */ }
    return () => {
      active = false;
      if (recentInteractionTimeoutRef.current !== null) window.clearTimeout(recentInteractionTimeoutRef.current);
    };
  }, []);

  useEffect(() => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    const synthesis = window.speechSynthesis;
    const refreshVoices = () => setBrowserSpeechVoices(synthesis.getVoices());
    refreshVoices();
    synthesis.addEventListener("voiceschanged", refreshVoices);
    return () => synthesis.removeEventListener("voiceschanged", refreshVoices);
  }, []);

  useEffect(() => {
    const refreshFromBridge = () => setNativeTtsStatus(readNativeTtsStatus());
    const onTtsStatus = (event: Event) => {
      const detail = (event as CustomEvent<{ available?: boolean; language?: string; offline?: boolean }>).detail ?? {};
      setNativeTtsStatus({
        available: detail.available === true,
        language: typeof detail.language === "string" ? detail.language : null,
        offline: typeof detail.offline === "boolean" ? detail.offline : null,
      });
    };
    refreshFromBridge();
    window.addEventListener("hbg:tts-status", onTtsStatus);
    return () => window.removeEventListener("hbg:tts-status", onTtsStatus);
  }, []);

  const speak = useCallback(
    (text: string): Promise<void> => {
      if (stopRequestedRef.current || !speechEnabled || typeof window === "undefined") return Promise.resolve();
      const releaseTtsDucking = beginVoiceDuckingSession();
      const bridge = getAndroidBridge();
      if (bridge) {
        let nativeStarted = false;
        let nativeSpeech: Promise<void> | null = null;
        // Subscribe before invoking the bridge: some native implementations can
        // finish or reject synchronously, and the old order lost that event.
        nativeSpeech = new Promise((resolve) => {
          let settled = false;
          let watchdog: number | null = null;
          const finish = () => {
            if (settled) return;
            settled = true;
            if (watchdog !== null) window.clearTimeout(watchdog);
            window.removeEventListener("hbg:tts-complete", finish);
            try { bridge.resumeVoiceWake?.(); } catch { /* older native bridge */ }
            resolve();
          };
          window.addEventListener("hbg:tts-complete", finish, { once: true });
          try {
            nativeStarted = bridge.speak(text);
          } catch {
            nativeStarted = false;
          }
          if (nativeStarted && !settled) {
            watchdog = window.setTimeout(() => {
              try { bridge.stopSpeaking(); } catch { /* native TTS may already be idle */ }
              finish();
            }, getSpeechWatchdogMs(text));
          } else {
            window.removeEventListener("hbg:tts-complete", finish);
            resolve();
          }
        });
        if (nativeStarted && nativeSpeech) return nativeSpeech.finally(releaseTtsDucking);
        try {
          bridge.pauseVoiceWake();
        } catch {
          // Browser speech can still be used if native listener controls are unavailable.
        }
      }
      if (!("speechSynthesis" in window) || typeof SpeechSynthesisUtterance === "undefined") {
        try { bridge?.resumeVoiceWake(); } catch { /* optional native bridge */ }
        releaseTtsDucking();
        return Promise.resolve();
      }
      const browserRecognitionPaused = browserVoicePauseForTtsRef.current();
      return new Promise((resolve) => {
        const utterance = new SpeechSynthesisUtterance(text);
        const preferredLocale = getDeviceSpeechLocale();
        utterance.lang = preferredLocale;
        try {
          const availableVoices = window.speechSynthesis.getVoices();
          const selectedVoice = selectSpeechSynthesisVoice(availableVoices, preferredLocale);
          if (selectedVoice) {
            utterance.voice = selectedVoice;
            utterance.lang = selectedVoice.lang || preferredLocale;
          }
        } catch {
          // Keep the device locale and let the platform choose its default voice.
        }
        let settled = false;
        let watchdog: number | null = null;
        const finish = () => {
          if (settled) return;
          settled = true;
          if (watchdog !== null) window.clearTimeout(watchdog);
          try { bridge?.resumeVoiceWake(); } catch { /* optional native bridge */ }
          if (browserRecognitionPaused) browserVoiceResumeAfterTtsRef.current(650);
          releaseTtsDucking();
          resolve();
        };
        utterance.onend = finish;
        utterance.onerror = finish;
        watchdog = window.setTimeout(() => {
          try { window.speechSynthesis.cancel(); } catch { /* synthesis may already be idle */ }
          finish();
        }, getSpeechWatchdogMs(text));
        try {
          window.speechSynthesis.speak(utterance);
        } catch {
          finish();
        }
      });
    },
    [speechEnabled]
  );

  const processVoiceResult = useCallback(
    async (text: string) => {
      processingRef.current = true;
      stopRequestedRef.current = false;
      const nativeBridge = getAndroidBridge();
      // Tell Android when a real command is running. Bare "cancela" is
      // accepted in wake standby only during this window, reducing music false positives.
      try { nativeBridge?.setVoiceTaskActive?.(true); } catch { /* optional bridge on older APKs */ }
      // Keep Android wake recognition available while an action is running so
      // the user can interrupt it by voice. TTS pauses the microphone itself.
      setLastResponseText(null);
      setPersistentError(null);
      setDismissedError(false);
      setProcessing(true);
      let recognizedText = text;
      try {
        const learningProfile = learningProfileRef.current;
        // Never let a learned personal correction rewrite a command that the
        // core interpreter already understands. Corrections are a fallback for
        // otherwise-unknown speech, not a replacement for HBG LINGUA.
        let interpretation = interpretUtterance(text, learningProfile ?? undefined);
        if (interpretation.action.type === "UNKNOWN" && learningProfile) {
          const correctedText = applySpeechCorrections(text, learningProfile);
          if (correctedText !== text) {
            recognizedText = correctedText;
            interpretation = interpretUtterance(correctedText, learningProfile);
          }
        }
        // Do not learn raw ASR output. A phrase becomes a reusable example only
        // after its closed-set action succeeds; failed/unknown commands teach nothing.
        showRecentInteraction(recognizedText, "Orden recibida…");

        const wakeOnlyActivation = interpretation.wakePhrasePresent && !interpretation.normalizedText;
        setBrowserWakeArmed(wakeOnlyActivation);
        if (interpretation.action.type === "DISABLE_VOICE_WAKE") {
          commandQueueRef.current.length = 0;
          setWakePending(false);
          setBrowserWakeArmed(false);
          setHandsFreeEnabled(false);
          setNativeVoiceUserPaused(false);
          if (nativeBridge) nativeBridge.stopVoiceWake();
          else browserCancelRef.current();
        }
        if (interpretation.action.type === "SHUTDOWN_VOICE") {
          commandQueueRef.current.length = 0;
          setWakePending(false);
          setBrowserWakeArmed(false);
          // On Android, "apágate" means return to local wake-word standby.
          // The native detector must remain alive so "Oye HBG" can wake it again.
          // In a browser there is no native standby detector, so stop browser capture.
          if (!nativeBridge) {
            setHandsFreeEnabled(false);
            browserCancelRef.current();
          }
        }
        if (interpretation.wakeTarget === "vibra") hbgCore.setModule("vibra");
        if (interpretation.wakeTarget === "instinto") hbgCore.setModule("instinto");
        if (interpretation.action.type === "CREATE_SONG") {
          hbgCore.setModule("instinto");
          setLastResponseText("Creando tu canción en INSTINTO…");
          await speak("Estoy creando tu canción en INSTINTO. Dame un momento.");
          // The microphone resumes after TTS so the owner can say "cancela"
          // while generation is still running.
        }
        let response: string;
        if (interpretation.wakePhrasePresent && !interpretation.normalizedText) {
          response = interpretation.wakeTarget === "vibra"
            ? "VIBRA está lista. Dime."
            : interpretation.wakeTarget === "instinto"
              ? "INSTINTO está listo. Dime qué necesitas."
              : (localStorage.getItem("hbg_voice_wake_ack")?.trim() || "¿Dime?");
        } else {
          const actionPromise = executeVoiceAction(interpretation.action);
          // Do not inject generic filler speech while an action is running.
          // It delays the useful answer, creates overlapping speech and makes
          // the assistant sound like it is talking over the user.
          response = await actionPromise;
        }
        // Command results (including an action failure) belong to the
        // short-lived interaction card. Only microphone/service failures remain
        // persistent because they require a device-level fix from the user.
        setLastResponseText(response);
        showRecentInteraction(recognizedText, response);
        const learnableIntent = getLearnableIntent(interpretation.action.type);
        if (learnableIntent) {
          const updated = applyLearningIfEligible({
            recognizedText,
            intent: learnableIntent,
            response,
            profile: learningProfile,
          });
          if (updated) learningProfileRef.current = updated;
        }
        await speak(response);
      } catch (cause) {
        const message = cause instanceof Error ? cause.message : "Falló la ejecución de la orden.";
        setLastResponseText(message);
        showRecentInteraction(recognizedText, message);
        await speak(message);
      } finally {
        processingRef.current = false;
        setProcessing(false);
        try { nativeBridge?.setVoiceTaskActive?.(false); } catch { /* optional bridge on older APKs */ }
        try { nativeBridge?.resumeVoiceWake?.(); } catch { /* optional native listener control */ }
      }
    },
    [speak, showRecentInteraction]
  );

  const closeWakeSession = useCallback(() => {
    wakeSessionActiveRef.current = false;
    setWakeSessionActive(false);
    if (wakeSessionTimeoutRef.current !== null) {
      window.clearTimeout(wakeSessionTimeoutRef.current);
      wakeSessionTimeoutRef.current = null;
    }
  }, []);
  const resetWakeSessionTimeout = useCallback(() => {
    if (wakeSessionTimeoutRef.current !== null) window.clearTimeout(wakeSessionTimeoutRef.current);
    wakeSessionTimeoutRef.current = window.setTimeout(closeWakeSession, 10_000);
  }, [closeWakeSession]);
  const handleResult = useCallback((text: string) => {
    const interpretation = interpretUtterance(text);
    const normalizedCommand = text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
    const explicitClose = /^(?:cancelar|cancela|olvidalo|adios hbg|adios ache be ge|adios hache be ge)$/.test(normalizedCommand);
    if (explicitClose) {
      closeWakeSession();
      setWakePending(false);
      setBrowserWakeArmed(false);
      return;
    }
    const isBrowserRoute = !getAndroidBridge();
    const buttonAuthorized = browserButtonCommandRef.current;
    if (isBrowserRoute) {
      browserButtonCommandRef.current = false;
      if (pttAuthorizationTimeoutRef.current !== null) {
        window.clearTimeout(pttAuthorizationTimeoutRef.current);
        pttAuthorizationTimeoutRef.current = null;
      }
      if (!shouldAcceptBrowserVoiceResult({ voiceMode, buttonAuthorized, wakePhrasePresent: interpretation.wakePhrasePresent, sessionActive: wakeSessionActiveRef.current })) {
        if (voiceMode === "push-to-talk") browserCancelRef.current();
        return;
      }
      if (voiceMode === "push-to-talk") browserCancelRef.current();
      if (voiceMode === "wake-word" && !buttonAuthorized && interpretation.wakePhrasePresent) {
        wakeSessionActiveRef.current = true;
        setWakeSessionActive(true);
        resetWakeSessionTimeout();
      } else if (voiceMode === "wake-word" && !buttonAuthorized && wakeSessionActiveRef.current) {
        resetWakeSessionTimeout();
      }
    }
    if (interpretation.action.type === "CANCEL") {
      const queuedCommands = commandQueueRef.current.length;
      commandQueueRef.current.length = 0;
      const coreCancellationRequests = hbgCore.cancelPending();
      const message = coreCancellationRequests > 0
        ? "Envié la solicitud de cancelación a HBG Core y vacié las órdenes de voz pendientes. Te confirmaré cuando la tarea responda si se detuvo."
        : queuedCommands > 0
          ? "Cancelé las órdenes de voz que estaban esperando. La tarea actual todavía no ha confirmado que pueda detenerse."
          : processingRef.current
            ? "La tarea sigue en curso y todavía no ha confirmado que pueda detenerse. No voy a marcarla como cancelada."
            : "No hay ninguna orden activa que cancelar.";
      setLastResponseText(message);
      showRecentInteraction(text, message);
      if (coreCancellationRequests === 0 && queuedCommands === 0 && !processingRef.current) void speak(message);
      return;
    }
    if (commandQueueRef.current.length >= 20) {
      const message = "La cola de voz alcanzó su límite. Espera a que termine una orden antes de enviar más.";
      setLastResponseText(message);
      showRecentInteraction(text, message);
      return;
    }
    commandQueueRef.current.push(text);
    if (drainingQueueRef.current) return;
    drainingQueueRef.current = true;
    void (async () => {
      try {
        while (commandQueueRef.current.length > 0) {
          const next = commandQueueRef.current.shift();
          if (next) await processVoiceResult(next);
        }
      } finally {
        drainingQueueRef.current = false;
      }
    })();
  }, [processVoiceResult, showRecentInteraction, speak, voiceMode, closeWakeSession, resetWakeSessionTimeout]);

  const androidBridge = getAndroidBridge();
  const isAndroidApp = Boolean(androidBridge);
  const nativeVoiceSupported = androidBridge?.isVoiceWakeAvailable() ?? false;
  const browserVoice = useVoiceCapture(handleResult);
  browserCancelRef.current = browserVoice.cancel;
  browserVoicePauseForTtsRef.current = browserVoice.pauseForTTS;
  browserVoiceResumeAfterTtsRef.current = browserVoice.resumeAfterTTS;
  const browserVoiceAvailability = detectVoiceAvailability(
    browserVoice.supported,
    typeof window !== "undefined" && "speechSynthesis" in window,
    browserSpeechVoices.length,
  );

  const supported = isAndroidApp ? nativeVoiceSupported : browserVoice.supported;
  const listenAvailable = isAndroidApp
    ? nativeVoiceSupported && Boolean(androidBridge?.startVoiceCommandOnce)
    : browserVoice.supported;
  // Keep the Android button actionable even when native recognition is unavailable,
  // so the user can receive the explicit device/voice-settings explanation.
  const listenControlEnabled = isAndroidApp || listenAvailable;
  const listening = isAndroidApp
    ? nativeVoiceSupported && (handsFreeEnabled || wakePending || commandCaptureActive)
    : browserVoice.listening;
  const error = isAndroidApp
    ? nativeVoiceSupported ? null : "Reconocimiento local Android no disponible. No se usará el motor del navegador como sustituto."
    : browserVoice.error;
  const voiceEngineLabel = isAndroidApp
    ? nativeVoiceSupported ? `Android local${nativeVoiceLanguage ? ` · ${nativeVoiceLanguage}` : ""} · ${nativeVoiceStatus}` : "Android · reconocimiento local no disponible"
    : browserVoice.supported ? `Web Speech del navegador · ${browserVoice.locale} · privacidad según el navegador` : "Reconocimiento de voz no compatible";
  const ttsEngineLabel = isAndroidApp
    ? nativeTtsStatus.available
      ? `${nativeTtsStatus.language ?? "voz del dispositivo"} · ${nativeTtsStatus.offline === true ? "sin conexión" : nativeTtsStatus.offline === false ? "puede requerir red" : "conexión no verificada"}`
      : "TTS nativo no disponible; se intentará el navegador"
    : browserVoiceAvailability.speechSynthesis
      ? browserVoiceAvailability.availableSynthesisVoices > 0
        ? `síntesis del navegador · ${browserVoiceAvailability.availableSynthesisVoices} voces detectadas`
        : "síntesis del navegador disponible · esperando voces del sistema"
      : "síntesis de voz no disponible";

  useEffect(() => {
    const onNativeCommand = (event: Event) => {
      const text = (event as CustomEvent<{ text?: string }>).detail?.text;
      if (text) {
        setWakePending(false);
        void handleResult(text);
      }
    };
    const onNativeStatus = (event: Event) => {
      const status = (event as CustomEvent<{ status?: string }>).detail?.status ?? "";
      setNativeVoiceStatus(status || "unknown");
      if (status.startsWith("offline-language-ready-")) {
        setNativeVoiceLanguage(status.slice("offline-language-ready-".length));
      }
      if (status === "listening-command-once") setCommandCaptureActive(true);
      if (status === "command-once-complete" || status === "command-once-empty" || status === "stopped" || status === "offline-recognition-unavailable" || status === "offline-language-unavailable" || status === "start-failed") setCommandCaptureActive(false);
      if (status === "command-once-empty") setLastResponseText("No detecté ninguna orden. Pulsa ESCUCHA e inténtalo de nuevo.");
      if (status === "user-paused") {
        setHandsFreeEnabled(true);
        setNativeVoiceUserPaused(true);
        setWakePending(false);
      }
      if (status === "temporarily-paused") {
        setHandsFreeEnabled(true);
        setNativeVoiceUserPaused(false);
        setWakePending(false);
      }
      if (status === "user-resumed") {
        setHandsFreeEnabled(true);
        setNativeVoiceUserPaused(false);
      }
      if (status === "listening-wake-word" || status === "listening-command") {
        setHandsFreeEnabled(true);
        setNativeVoiceUserPaused(false);
        setPersistentError((current) => current?.startsWith("El motor local Android reportó: recognition-error") ? null : current);
      }
      if (status === "stopped" || status === "offline-recognition-unavailable" || status === "offline-language-unavailable" || status.startsWith("offline-language-check-failed") || status.startsWith("recognition-failed") || status === "microphone-permission-denied" || status === "permission-denied" || status === "start-failed") {
        setHandsFreeEnabled(false);
        setNativeVoiceUserPaused(false);
        setWakePending(false);
      }
      if (status === "notification-permission-denied") {
        setDismissedError(false);
        setPersistentError("Manos Libres puede seguir activo, pero Android no mostrará sus controles en la pantalla bloqueada hasta que permitas las notificaciones de HBG.");
      }
      if (status === "wake-command-heard") setWakePending(true);
      if (status.startsWith("wake-ack-")) {
        setWakePending(true);
        const target = status.slice("wake-ack-".length);
        const response = target === "vibra" ? "Hola, aquí está VIBRA. Dime."
          : target === "instinto" ? "Hola, aquí está INSTINTO. Dime qué necesitas."
            : "Hola, aquí estoy. Dime.";
        showRecentInteraction(`Llamada a ${target.toUpperCase()}`, response);
        void speak(response).finally(() => setWakePending(false));
      }
      if (status === "wake-timeout" || status === "command-received") setWakePending(false);
      if (status === "offline-recognition-unavailable" || status === "offline-language-unavailable") {
        setDismissedError(false);
        setPersistentError("El reconocedor local de Android no tiene un modelo de idioma ya instalado. Esta versión no descargará paquetes ni enviará tu audio a servicios externos.");
      }
      if (status.startsWith("recognition-failed")) {
        setDismissedError(false);
        setPersistentError(`El reconocimiento local se detuvo después de varios errores (${status}). Revisa el servicio de voz del dispositivo.`);
      }
      if (status.startsWith("recognition-error")) {
        setDismissedError(false);
        setPersistentError(`El motor local Android reportó: ${status}. La captura seguirá siendo local; revisa permisos, micrófono y servicio de voz.`);
      }
      if (status.startsWith("offline-language-check-failed")) {
        setLastResponseText("Android no pudo enumerar los idiomas instalados; intentará utilizar el idioma principal del dispositivo de forma local.");
      }
      if (status === "wake-lock-unavailable") {
        setDismissedError(false);
        setPersistentError("El dispositivo no permitió mantener la CPU activa; la escucha puede interrumpirse con la pantalla apagada.");
      }
      if (status === "microphone-permission-denied" || status === "permission-denied" || status === "start-failed") {
        setDismissedError(false);
        setPersistentError("No se pudo iniciar Manos Libres. Revisa el permiso del micrófono y la compatibilidad de reconocimiento sin conexión.");
      }
    };
    window.addEventListener("hbg:voice-command", onNativeCommand);
    window.addEventListener("hbg:voice-status", onNativeStatus);
    return () => {
      window.removeEventListener("hbg:voice-command", onNativeCommand);
      window.removeEventListener("hbg:voice-status", onNativeStatus);
    };
  }, [handleResult, speak, showRecentInteraction]);

  // Acquire audio ducking synchronously in the microphone click handler, before
  // SpeechRecognition starts and the browser can take microphone/audio focus.
  const ensureVoiceAudioSession = useCallback(() => {
    if (!voiceSessionReleaseRef.current) {
      voiceSessionReleaseRef.current = beginVoiceDuckingSession();
    }
  }, []);
  const releaseVoiceAudioSession = useCallback(() => {
    const release = voiceSessionReleaseRef.current;
    voiceSessionReleaseRef.current = null;
    release?.();
  }, []);

  // In browser mode, a user-initiated capture can hear the wake word first,
  // then automatically open one short follow-up capture for the actual command.
  // This is not always-on listening: it only follows an explicit mic-button press.
  useEffect(() => {
    if (!browserWakeArmed || isAndroidApp || processing || browserVoice.listening) return;
    const timeout = window.setTimeout(() => {
      browserVoice.start();
      setBrowserWakeArmed(false);
    }, WAKE_FOLLOWUP_DELAY_MS);
    return () => window.clearTimeout(timeout);
  }, [browserWakeArmed, isAndroidApp, processing, browserVoice.listening, browserVoice.start, ensureVoiceAudioSession]);

  // Keep in-app music attenuated only during an actual interaction.
  // Always-on Android wake-word standby stays at the user's normal volume.
  // The session spans wake acknowledgement, command capture/execution and TTS;
  // it is released when that interaction finishes or its wake window times out.
  const voiceSessionActive = shouldDuckForVoiceInteraction({
    wakePending,
    browserWakeArmed: browserWakeArmed || wakeSessionActive,
    processing,
    isAndroidApp,
    browserListening: browserVoice.listening,
  });
  useEffect(() => {
    if (isAndroidApp && voiceSessionActive) ensureVoiceAudioSession();
    else releaseVoiceAudioSession();
  }, [isAndroidApp, voiceSessionActive, ensureVoiceAudioSession, releaseVoiceAudioSession]);

  useEffect(() => () => { releaseVoiceAudioSession(); closeWakeSession(); if (browserDuckTimeoutRef.current !== null) window.clearTimeout(browserDuckTimeoutRef.current); }, [releaseVoiceAudioSession, closeWakeSession]);

  useEffect(() => {
    try {
      localStorage.setItem("hbg_voice_speech_enabled", String(speechEnabled));
    } catch {
      /* unavailable */
    }
  }, [speechEnabled]);

  const handleListenClick = () => {
    if (processingRef.current) {
      try { androidBridge?.stopSpeaking(); } catch { /* native TTS may be idle */ }
      try { window.speechSynthesis?.cancel(); } catch { /* browser TTS may be idle */ }
      return;
    }
    setBrowserWakeArmed(false);
    setPersistentError(null);
    setDismissedError(false);
    if (isAndroidApp && androidBridge) {
      if (!nativeVoiceSupported || !androidBridge.startVoiceCommandOnce) {
        setPersistentError("La captura local de una orden no está disponible en este dispositivo.");
        return;
      }
      if (commandCaptureActive) {
        if (androidBridge.cancelVoiceCommandOnce?.()) setCommandCaptureActive(false);
        return;
      }
      const started = androidBridge.startVoiceCommandOnce();
      if (started) setCommandCaptureActive(true);
      else setLastResponseText("Solicité el permiso del micrófono o Android no pudo iniciar la captura local.");
      return;
    }
    if (!supported) return;
    if (browserVoice.listening) browserVoice.cancel();
    else {
      browserButtonCommandRef.current = true;
      browserVoice.start();
    }
  };

  const handleHandsFreeClick = () => {
    if (!isAndroidApp || !androidBridge) return;
    setPersistentError(null);
    setDismissedError(false);
    if (!nativeVoiceSupported) {
      setPersistentError("Manos Libres no está disponible con el reconocedor local de este dispositivo. Revisa los ajustes de voz de Android.");
      return;
    }
    if (handsFreeEnabled) {
      androidBridge.stopVoiceWake();
      setHandsFreeEnabled(false);
      setNativeVoiceUserPaused(false);
      setWakePending(false);
    } else {
      const started = androidBridge.startVoiceWake();
      if (!started) setLastResponseText("Solicité el permiso del micrófono. Cuando lo concedas, Manos Libres se activará.");
      else {
        setHandsFreeEnabled(true);
        setNativeVoiceUserPaused(false);
      }
    }
  };

  const endPushToTalk = useCallback(() => {
    if (pttHoldTimeoutRef.current !== null) {
      window.clearTimeout(pttHoldTimeoutRef.current);
      pttHoldTimeoutRef.current = null;
    }
    if (!pttActiveRef.current) return;
    pttActiveRef.current = false;
    setPttActive(false);
    browserVoice.stop();
    releaseVoiceAudioSession();
  }, [browserVoice.stop, releaseVoiceAudioSession]);

  const beginPushToTalk = useCallback(() => {
    if (voiceMode !== "push-to-talk" || isAndroidApp || !supported || pttHoldTimeoutRef.current !== null || pttActiveRef.current) return;
    pttHoldTimeoutRef.current = window.setTimeout(() => {
      pttHoldTimeoutRef.current = null;
      pttActiveRef.current = true;
      browserButtonCommandRef.current = true;
      if (pttAuthorizationTimeoutRef.current !== null) window.clearTimeout(pttAuthorizationTimeoutRef.current);
      pttAuthorizationTimeoutRef.current = window.setTimeout(() => {
        browserButtonCommandRef.current = false;
        pttAuthorizationTimeoutRef.current = null;
      }, 10_000);
      setPttActive(true);
      setPersistentError(null);
      setDismissedError(false);
      ensureVoiceAudioSession();
      browserVoice.start();
    }, 3_001);
  }, [voiceMode, isAndroidApp, supported, ensureVoiceAudioSession, browserVoice.start]);

  useEffect(() => () => {
    if (pttHoldTimeoutRef.current !== null) window.clearTimeout(pttHoldTimeoutRef.current);
    if (pttAuthorizationTimeoutRef.current !== null) window.clearTimeout(pttAuthorizationTimeoutRef.current);
    browserButtonCommandRef.current = false;
    if (pttActiveRef.current) browserVoice.cancel();
  }, [browserVoice.cancel]);

  const handleStop = useCallback(() => {
    stopRequestedRef.current = true;
    commandQueueRef.current.length = 0;
    try { hbgCore.cancelPending(); } catch { /* best-effort cancellation of active HBG Core actions */ }
    try { androidBridge?.stopSpeaking(); } catch { /* native TTS may already be idle */ }
    try { window.speechSynthesis?.cancel(); } catch { /* browser TTS may already be idle */ }
    setWakePending(false);
    setLastResponseText("STOP solicitado: cancelé la locución y envié la señal de cancelación a las acciones activas de HBG Core.");
  }, [androidBridge]);

  const visibleError = persistentError ?? error;
  const statusText = visibleError
    ? (dismissedError ? null : visibleError)
    : processing
      ? lastResponseText
      : null;

  return (
    <section className={"hbg-voice-console" + (compact ? " hbg-voice-console-compact" : "") + (compactExpanded ? " is-expanded" : "")} aria-label="Controles y mensajes de voz">
      <div className="hbg-voice-primary-row" style={{ display: "flex", gap: 8, alignItems: "center" }}>
        <button
          className="hbg-voice-advanced-control"
          onClick={() => setSpeechEnabled((v) => !v)}
          style={{ width: 32, height: 32, borderRadius: "50%", border: "1px solid var(--border-dim)", background: "var(--bg-card)", color: "var(--text-muted)", cursor: "pointer", fontSize: 12 }}
          aria-label="Alternar respuesta hablada"
        >
          {speechEnabled ? "🔊" : "🔇"}
        </button>
        <button
          type="button"
          className="hbg-voice-advanced-control"
          onClick={() => setCommandsOpen((open) => !open)}
          aria-label="Mostrar comandos de voz"
          aria-expanded={commandsOpen}
          aria-controls="hbg-voice-command-catalog"
          title="Comandos disponibles"
          style={{
            width: 36,
            height: 36,
            borderRadius: "50%",
            border: `1px solid ${commandsOpen ? accentColor : "var(--border-dim)"}`,
            background: "var(--bg-card)",
            color: commandsOpen ? accentColor : "var(--text-muted)",
            cursor: "pointer",
            fontSize: 17,
          }}
        >
          ☷
        </button>
        <button
          type="button"
          className="hbg-voice-advanced-control"
          onClick={handleStop}
          aria-label="Stop: detener respuesta y locución"
          title="Detener respuesta de HBG Core y locución"
          style={{ minHeight: 36, borderRadius: 18, border: "1px solid var(--neon-pink)", background: "rgba(255,64,129,0.12)", color: "var(--neon-pink)", cursor: "pointer", padding: "0 10px", fontSize: 10, fontWeight: 700 }}
        >
          ⏹️ Stop
        </button>
        <button
          type="button"
          className="hbg-voice-listen-control"
          onClick={handleListenClick}
          disabled={!listenControlEnabled}
          style={{ minHeight: 44, borderRadius: 22, padding: "0 14px", cursor: listenControlEnabled ? "pointer" : "not-allowed", border: `1px solid ${commandCaptureActive || (!isAndroidApp && listening) ? "var(--neon-pink)" : accentColor}`, background: commandCaptureActive || (!isAndroidApp && listening) ? "rgba(255,64,129,0.18)" : `${accentColor}18`, color: "var(--text-primary)", opacity: listenAvailable ? 1 : isAndroidApp ? 0.65 : 0.55, fontSize: 10, fontWeight: 800, whiteSpace: "nowrap" }}
          aria-label={commandCaptureActive ? "Cancelar escucha de una orden" : "Escuchar una orden"}
          aria-pressed={commandCaptureActive || (!isAndroidApp && listening)}
          title="Captura local de una sola orden; no activa la escucha continua"
        >
          {commandCaptureActive ? "⏹ DETENER ESCUCHA" : "🎙 ESCUCHA"}
        </button>
        <button
          type="button"
          className="hbg-voice-handsfree-control"
          onClick={handleHandsFreeClick}
          disabled={!isAndroidApp}
          style={{ minHeight: 44, borderRadius: 22, padding: "0 14px", cursor: isAndroidApp ? "pointer" : "not-allowed", border: `1px solid ${handsFreeEnabled ? "var(--neon-pink)" : "var(--border-dim)"}`, background: handsFreeEnabled ? "rgba(255,64,129,0.18)" : "var(--bg-card)", color: "var(--text-primary)", opacity: nativeVoiceSupported ? 1 : isAndroidApp ? 0.65 : 0.5, fontSize: 10, fontWeight: 800, whiteSpace: "nowrap" }}
          aria-label={handsFreeEnabled ? "Desactivar Manos Libres" : "Activar Manos Libres"}
          aria-pressed={handsFreeEnabled && !nativeVoiceUserPaused}
          title={isAndroidApp ? "Activa o desactiva la detección local de la palabra de activación" : "Manos Libres continuo requiere la aplicación Android"}
        >
          {handsFreeEnabled ? "⏹ MANOS LIBRES · APAGAR" : "🎙 MANOS LIBRES · ACTIVAR"}
        </button>
        {!isAndroidApp && voiceMode === "push-to-talk" && (
          <button
            type="button"
            className="hbg-voice-advanced-control"
            aria-label="Pulsar para hablar: mantener más de 3 segundos"
            aria-pressed={pttActive}
            title="Mantén pulsado más de 3 segundos para hablar; suelta para enviar"
            onPointerDown={(event) => { event.preventDefault(); beginPushToTalk(); }}
            onPointerUp={endPushToTalk}
            onPointerLeave={endPushToTalk}
            onPointerCancel={endPushToTalk}
            onKeyDown={(event) => {
              if ((event.key === " " || event.key === "Enter") && !event.repeat) {
                event.preventDefault();
                beginPushToTalk();
              }
            }}
            onKeyUp={(event) => {
              if (event.key === " " || event.key === "Enter") {
                event.preventDefault();
                endPushToTalk();
              }
            }}
            style={{ minHeight: 36, borderRadius: 18, border: `1px solid ${pttActive ? "var(--neon-pink)" : accentColor}`, background: pttActive ? "rgba(255,64,129,0.18)" : "var(--bg-card)", color: "var(--text-primary)", cursor: supported ? "pointer" : "default", opacity: supported ? 1 : 0.4, padding: "0 10px", fontSize: 10, fontWeight: 700 }}
          >
            {pttActive ? "🎙️ Habla ahora" : "🎙️ PTT · >3 s"}
          </button>
        )}
        {onOpenCore && (
          <button type="button" className="hbg-voice-core-open" onClick={() => { setCompactExpanded(false); setCommandsOpen(false); onOpenCore(); }} aria-label="Abrir HBG CORE" title="Abrir asistente HBG CORE">◈</button>
        )}
        {compact && (
          <button type="button" className="hbg-voice-more-toggle" onClick={() => setCompactExpanded((open) => !open)} aria-expanded={compactExpanded} aria-label={compactExpanded ? "Ocultar controles avanzados de voz" : "Mostrar controles avanzados de voz"} title={compactExpanded ? "Mostrar menos" : "Más controles"}>{compactExpanded ? "−" : "⋯"}</button>
        )}
      </div>
      {isAndroidApp && (
        <div className="hbg-voice-status-row" style={{ display: "flex", alignItems: "center", justifyContent: "flex-end", gap: 8, flexWrap: "wrap", width: "100%" }}>
          <span role="status" aria-live="polite" style={{ fontSize: 9, letterSpacing: ".06em", color: nativeVoiceUserPaused ? "var(--text-muted)" : handsFreeEnabled ? "var(--neon-pink)" : "var(--text-muted)" }}>
            {commandCaptureActive ? "ESCUCHA ACTIVA · ORDEN ÚNICA" : handsFreeEnabled ? nativeVoiceUserPaused ? "MANOS LIBRES EN PAUSA" : nativeVoiceStatus === "temporarily-paused" ? "MANOS LIBRES TEMPORALMENTE PAUSADO" : "MANOS LIBRES EN ESPERA" : "ESCUCHA DESACTIVADA"}
          </span>
          {handsFreeEnabled && (
            <button
              type="button"
              onClick={() => {
                const changed = nativeVoiceUserPaused
                  ? androidBridge?.resumeVoiceWakeByUser?.()
                  : androidBridge?.pauseVoiceWakeByUser?.();
                if (!changed) setLastResponseText("No se pudo cambiar el estado de escucha. Abre HBG CORE y vuelve a intentarlo.");
              }}
              style={{ border: "1px solid var(--border-dim)", borderRadius: 20, padding: "6px 10px", background: "var(--bg-card)", color: "var(--text-primary)", cursor: "pointer", fontSize: 9 }}
              aria-label={nativeVoiceUserPaused ? "Reanudar escucha de HBG CORE" : "Pausar escucha de HBG CORE"}
            >
              {nativeVoiceUserPaused ? "▶ Reanudar escucha" : "Ⅱ Pausar escucha"}
            </button>
          )}
        </div>
      )}
      {!isAndroidApp && <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 9, color: "var(--text-muted)" }}>
        MODO DE VOZ
        <select aria-label="Modo de voz" value={voiceMode} onChange={(event) => setVoiceMode(event.target.value as VoiceMode)}
          style={{ background: "var(--bg-card)", color: "var(--text-primary)", border: "1px solid var(--border-dim)", borderRadius: 4, padding: "4px 6px", fontSize: 10 }}>
          <option value="wake-word">Oye · Hey · Hola · OK HBG</option><option value="push-to-talk">Pulsar para hablar</option><option value="always">Always · legacy</option>
        </select>
      </label>}
      {recentInteraction && (
        <div
          className="hbg-voice-advanced-detail"
          aria-label="Última interacción de voz"
          aria-live="polite"
          style={{
            width: "100%",
            display: "flex",
            flexDirection: "column",
            gap: 5,
            padding: "8px 10px",
            background: "var(--bg-card)",
            border: "1px solid var(--border-dim)",
            borderRadius: 4,
            fontFamily: "var(--font-mono)",
            fontSize: 10,
          }}
        >
          <div style={{ color: "var(--text-muted)", fontSize: 8, letterSpacing: ".08em" }}>ÚLTIMA ORDEN · SE BORRA AUTOMÁTICAMENTE</div>
          <div style={{ minWidth: 0, overflowWrap: "anywhere", lineHeight: 1.5 }}>
            <strong style={{ color: "var(--text-muted)" }}>TE ESCUCHÉ:</strong>{" "}
            <span style={{ color: "var(--text-primary)", userSelect: "text" }}>{recentInteraction.recognizedText}</span>
          </div>
          <div style={{ minWidth: 0, overflowWrap: "anywhere", lineHeight: 1.5 }}>
            <strong style={{ color: accentColor }}>HBG:</strong>{" "}
            <span style={{ color: "var(--text-primary)", userSelect: "text" }}>{recentInteraction.responseText}</span>
          </div>
        </div>
      )}
      {statusText && (
        <div
          className="hbg-voice-feedback"
          role="status"
          aria-live="polite"
          aria-atomic="true"
          style={{
          width: "100%",
          maxWidth: "none",
          display: "flex",
          alignItems: "flex-start",
          gap: 8,
          background: "var(--bg-card)",
          border: `1px solid ${accentColor}40`,
          borderRadius: 4,
          padding: "8px 10px",
          fontFamily: "var(--font-mono)",
          fontSize: 10,
          boxShadow: "0 8px 24px rgba(0,0,0,0.28)",
        }}>
          <div style={{ flex: 1, minWidth: 0, overflowWrap: "anywhere" }}>
            <div style={{ color: visibleError ? "var(--neon-pink)" : "var(--text-primary)" }}>
              {statusText}
            </div>
            {isAndroidApp && visibleError?.includes("controles en la pantalla bloqueada") && (
              <button
                type="button"
                onClick={() => androidBridge?.openAppNotificationSettings?.()}
                style={{ marginTop: 8, border: `1px solid ${accentColor}`, borderRadius: 6, padding: "7px 10px", background: "var(--bg-card)", color: accentColor, fontFamily: "var(--font-mono)", fontSize: 10, cursor: "pointer" }}
              >
                ABRIR AJUSTES DE NOTIFICACIONES
              </button>
            )}
            {isAndroidApp && visibleError && (
              <button
                type="button"
                onClick={() => {
                  try {
                    androidBridge?.openVoiceInputSettings?.();
                  } catch {
                    setPersistentError("No se pudieron abrir los ajustes de voz de Android. Abre Ajustes del sistema y busca «Entrada de voz» o «Reconocimiento de voz».");
                  }
                }}
                style={{
                  marginTop: 8,
                  border: `1px solid ${accentColor}`,
                  borderRadius: 6,
                  padding: "7px 10px",
                  background: "var(--bg-card)",
                  color: accentColor,
                  fontFamily: "var(--font-mono)",
                  fontSize: 10,
                  cursor: "pointer",
                }}
              >
                ABRIR AJUSTES DE VOZ ANDROID
              </button>
            )}
          </div>
          {!handsFreeEnabled && !dismissedError && (
            <button
              type="button"
              onClick={() => {
                setDismissedError(true);
                setPersistentError(null);
                setLastResponseText(null);
              }}
              aria-label="Cerrar mensaje de voz"
              title="Cerrar mensaje"
              style={{ flex: "0 0 auto", border: 0, background: "transparent", color: "var(--text-muted)", cursor: "pointer", padding: "0 4px" }}
            >
              ✕
            </button>
          )}
        </div>
      )}
      {commandsOpen && (
        <div
          id="hbg-voice-command-catalog"
          role="dialog"
          aria-label="Catálogo de comandos de voz"
          style={{
            position: "absolute",
            right: 0,
            bottom: 64,
            width: "min(310px, calc(100vw - 24px))",
            maxHeight: "min(62vh, 480px)",
            overflowY: "auto",
            background: "var(--bg-card)",
            color: "var(--text-primary)",
            border: `1px solid ${accentColor}55`,
            borderRadius: 10,
            padding: 12,
            boxShadow: "0 12px 36px rgba(0,0,0,0.42)",
            fontFamily: "var(--font-mono)",
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
            <strong style={{ fontSize: 12 }}>COMANDOS DE VOZ</strong>
            <button
              type="button"
              onClick={() => setCommandsOpen(false)}
              aria-label="Cerrar catálogo de comandos"
              style={{ border: 0, background: "transparent", color: "var(--text-muted)", cursor: "pointer", fontSize: 16 }}
            >
              ×
            </button>
          </div>
          <div style={{ fontSize: 10, color: "var(--text-muted)", marginBottom: 12 }}>
            En Android activa Manos Libres para usar reconocimiento offline si el equipo lo soporta. En navegador, activa el micrófono; el motor de voz depende del navegador y no garantiza procesamiento local.
          </div>
          {VOICE_COMMAND_CATALOG.map((group) => (
            <section key={group.id} style={{ marginBottom: 14 }}>
              <div style={{ color: accentColor, fontSize: 11, fontWeight: 700, letterSpacing: 1 }}>
                {group.label}
              </div>
              <div style={{ color: "var(--text-muted)", fontSize: 9, margin: "3px 0 8px" }}>
                {group.description}
              </div>
              {group.commands.map((command) => (
                <div key={command.label} style={{ padding: "7px 0", borderTop: "1px solid var(--border-dim)" }}>
                  <div style={{ fontSize: 10, fontWeight: 700, marginBottom: 4 }}>{command.label}</div>
                  <div style={{ color: "var(--text-muted)", fontSize: 10, lineHeight: 1.6 }}>
                    {command.phrases.map((phrase, index) => (
                      <span key={phrase}>
                        {phrase}{index < command.phrases.length - 1 ? " · " : ""}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </section>
          ))}
          <div style={{ color: "var(--text-muted)", fontSize: 9 }}>
            El catálogo se ampliará cuando cada nueva acción esté implementada y probada.
          </div>
        </div>
      )}
      <div className="hbg-voice-advanced-detail" aria-live="polite" style={{ fontFamily: "var(--font-mono)", fontSize: 8, color: "var(--text-muted)", maxWidth: 230, textAlign: "right" }}>
        ENTRADA: {voiceEngineLabel}
      </div>
      <div className="hbg-voice-advanced-detail" aria-live="polite" style={{ fontFamily: "var(--font-mono)", fontSize: 8, color: "var(--text-muted)", maxWidth: 230, textAlign: "right" }}>
        SALIDA: {ttsEngineLabel}
      </div>
      {!supported && (
        <div className="hbg-voice-advanced-detail" style={{ fontFamily: "var(--font-mono)", fontSize: 9, color: "var(--text-muted)", maxWidth: "100%", overflowWrap: "anywhere" }}>
          {isAndroidApp ? "El motor local no está disponible en este dispositivo." : "Activa el micrófono para usar comandos de voz."}
        </div>
      )}

    </section>
  );
}
