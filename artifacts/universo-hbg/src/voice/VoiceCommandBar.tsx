import { useCallback, useEffect, useRef, useState } from "react";
import { useVoiceCapture } from "./useVoiceCapture";
import { getDeviceSpeechLocale, selectSpeechSynthesisVoice } from "./speechLocale";
import { interpretUtterance } from "./lingua";
import { executeVoiceAction } from "./actionExecutor";
import { beginVoiceAudioSession } from "../core/audioManager";
import { hbgCore } from "../core/hbgCore";
import { getAndroidBridge } from "../modules/androidMediaStoreBridge";
import { VOICE_COMMAND_CATALOG } from "./voiceCommandCatalog";
import { applySpeechCorrections, learnFromText } from "../modules/instintoLearning";
import { loadInstintoLearningProfile, saveInstintoLearningProfile } from "../modules/instintoDB";
import { isPersistentVoiceError } from "./voiceCommandUi";
import { useOwnerSession } from "../core/ownerSession";

const SPEECH_WATCHDOG_MS = 60_000;
const WAKE_FOLLOWUP_DELAY_MS = 350;
const MAX_CONVERSATION_MESSAGES = 50;

type VoiceConversationMessage = {
  id: number;
  role: "user" | "assistant";
  text: string;
};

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

function loadVoiceConversation(storageKey: string): VoiceConversationMessage[] {
  try {
    const stored = localStorage.getItem(storageKey);
    if (!stored) return [];
    const parsed: unknown = JSON.parse(stored);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((message): message is VoiceConversationMessage =>
        typeof message === "object" &&
        message !== null &&
        typeof message.id === "number" &&
        (message.role === "user" || message.role === "assistant") &&
        typeof message.text === "string"
      )
      .slice(-MAX_CONVERSATION_MESSAGES);
  } catch {
    return [];
  }
}

export function VoiceCommandBar({ accentColor }: { accentColor: string }) {
  const { isOwner } = useOwnerSession();
  const conversationStorageKey = isOwner ? "hbg_voice_conversation_owner_v1" : "hbg_voice_conversation_user_v1";
  const [processing, setProcessing] = useState(false);
  const processingRef = useRef(false);
  const commandQueueRef = useRef<string[]>([]);
  const drainingQueueRef = useRef(false);
  const [lastResponseText, setLastResponseText] = useState<string | null>(null);
  const [conversation, setConversation] = useState<VoiceConversationMessage[]>(() => loadVoiceConversation(conversationStorageKey));
  const activeConversationStorageKeyRef = useRef(conversationStorageKey);
  const messageSequenceRef = useRef(conversation.reduce((max, message) => Math.max(max, message.id), 0));
  const conversationEndRef = useRef<HTMLDivElement | null>(null);
  const [copyFeedback, setCopyFeedback] = useState<string | null>(null);
  const [persistentError, setPersistentError] = useState<string | null>(null);
  const [dismissedError, setDismissedError] = useState(false);
  const [speechEnabled, setSpeechEnabled] = useState(() => {
    try {
      return localStorage.getItem("hbg_vibra_voice_speech_enabled") !== "false";
    } catch {
      return true;
    }
  });
  const [commandsOpen, setCommandsOpen] = useState(false);
  const [handsFreeEnabled, setHandsFreeEnabled] = useState(false);
  const [wakePending, setWakePending] = useState(false);
  const [nativeVoiceStatus, setNativeVoiceStatus] = useState("idle");
  const [nativeVoiceLanguage, setNativeVoiceLanguage] = useState<string | null>(null);
  const [nativeTtsStatus, setNativeTtsStatus] = useState<NativeTtsStatus>(() => readNativeTtsStatus());
  const [browserWakeArmed, setBrowserWakeArmed] = useState(false);
  const voiceSessionReleaseRef = useRef<(() => void) | null>(null);
  const browserCancelRef = useRef<() => void>(() => undefined);
  const stopVoiceAfterResponseRef = useRef(false);

  const appendConversationMessage = useCallback((role: VoiceConversationMessage["role"], text: string) => {
    const normalized = text.trim();
    if (!normalized) return;
    const id = ++messageSequenceRef.current;
    setConversation((current) => [...current, { id, role, text: normalized }].slice(-MAX_CONVERSATION_MESSAGES));
    setCopyFeedback(null);
  }, []);

  useEffect(() => {
    conversationEndRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [conversation]);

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

  useEffect(() => {
    if (activeConversationStorageKeyRef.current !== conversationStorageKey) {
      activeConversationStorageKeyRef.current = conversationStorageKey;
      const restored = loadVoiceConversation(conversationStorageKey);
      messageSequenceRef.current = restored.reduce((max, message) => Math.max(max, message.id), 0);
      setConversation(restored);
      setCopyFeedback(null);
      return;
    }
    try {
      localStorage.setItem(conversationStorageKey, JSON.stringify(conversation));
    } catch {
      // The in-memory conversation remains available if local storage is full or unavailable.
    }
  }, [conversation, conversationStorageKey]);

  const copyConversation = async () => {
    const transcript = conversation.map((message) => (message.role === "user" ? "TÚ: " : "HBG: ") + message.text).join("\n\n");
    if (!transcript) return;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(transcript);
      } else {
        const textarea = document.createElement("textarea");
        textarea.value = transcript;
        textarea.setAttribute("readonly", "");
        textarea.style.position = "fixed";
        textarea.style.opacity = "0";
        document.body.appendChild(textarea);
        textarea.select();
        const copied = document.execCommand("copy");
        textarea.remove();
        if (!copied) throw new Error("El dispositivo no permitió copiar el texto.");
      }
      setCopyFeedback("Conversación copiada.");
    } catch {
      setCopyFeedback("No se pudo copiar. Mantén pulsado el texto para seleccionarlo.");
    }
  };

  const speak = useCallback(
    (text: string): Promise<void> => {
      if (!speechEnabled || typeof window === "undefined") return Promise.resolve();
      const bridge = getAndroidBridge();
      if (bridge) {
        try {
          if (bridge.speak(text)) {
            return new Promise((resolve) => {
              let settled = false;
              let watchdog: number | null = null;
              const finish = () => {
                if (settled) return;
                settled = true;
                if (watchdog !== null) window.clearTimeout(watchdog);
                window.removeEventListener("hbg:tts-complete", finish);
                // Native TTS also resumes on its completion callback; this is a
                // watchdog-safe idempotent resume in case the event was missed.
                try { bridge.resumeVoiceWake?.(); } catch { /* bridge may be from an older installed APK */ }
                resolve();
              };
              watchdog = window.setTimeout(finish, SPEECH_WATCHDOG_MS);
              window.addEventListener("hbg:tts-complete", finish, { once: true });
            });
          }
        } catch {
          // Fall through to browser speech while retaining explicit listener control.
        }
        try {
          bridge.pauseVoiceWake();
        } catch {
          // Browser speech can still be used if native listener controls are unavailable.
        }
      }
      if (!("speechSynthesis" in window) || typeof SpeechSynthesisUtterance === "undefined") {
        try { bridge?.resumeVoiceWake(); } catch { /* optional native bridge */ }
        return Promise.resolve();
      }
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
          resolve();
        };
        utterance.onend = finish;
        utterance.onerror = finish;
        watchdog = window.setTimeout(finish, SPEECH_WATCHDOG_MS);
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
      const nativeBridge = getAndroidBridge();
      try { nativeBridge?.pauseVoiceWake?.(); } catch { /* optional native listener control */ }
      setLastResponseText(null);
      setPersistentError(null);
      setDismissedError(false);
      setProcessing(true);
      let recognizedText = text;
      try {
        try {
          const learningProfile = await loadInstintoLearningProfile();
          recognizedText = applySpeechCorrections(text, learningProfile);
          if (learningProfile.enabled && learningProfile.voiceLearningEnabled) {
            const updatedProfile = learnFromText(learningProfile, recognizedText, "voice");
            await saveInstintoLearningProfile(updatedProfile);
          }
        } catch {
          // Voice commands remain available if local learning storage is unavailable.
        }
        appendConversationMessage("user", recognizedText);
        const interpretation = interpretUtterance(recognizedText);
        const wakeOnlyActivation = interpretation.wakePhrasePresent && !interpretation.normalizedText;
        setBrowserWakeArmed(wakeOnlyActivation);
        if (interpretation.action.type === "SHUTDOWN_VOICE") {
          commandQueueRef.current.length = 0;
          stopVoiceAfterResponseRef.current = true;
          setHandsFreeEnabled(false);
          setWakePending(false);
          setBrowserWakeArmed(false);
          try { nativeBridge?.stopVoiceWake?.(); } catch { /* optional native bridge */ }
          browserCancelRef.current();
        }
        if (interpretation.wakeTarget === "vibra") hbgCore.setModule("vibra");
        if (interpretation.wakeTarget === "instinto") hbgCore.setModule("instinto");
        if (interpretation.action.type === "CREATE_SONG") {
          hbgCore.setModule("instinto");
          setLastResponseText("Creando tu canción en INSTINTO…");
          await speak("Estoy creando tu canción en INSTINTO. Dame un momento.");
          // Keep the native listener paused for the actual generation work too.
          try { nativeBridge?.pauseVoiceWake?.(); } catch { /* optional native listener control */ }
        }
        const response = interpretation.wakePhrasePresent && !interpretation.normalizedText
          ? interpretation.wakeTarget === "vibra"
            ? "VIBRA está lista. ¿Qué música quieres escuchar?"
            : interpretation.wakeTarget === "instinto"
              ? "INSTINTO está listo. ¿Qué quieres crear?"
              : "HBG está listo. ¿En qué te ayudo?"
          : await executeVoiceAction(interpretation.action);
        if (isPersistentVoiceError(response)) {
          setPersistentError(response);
        } else {
          setLastResponseText(response);
        }
        appendConversationMessage("assistant", response);
        await speak(response);
      } catch (cause) {
        const message = cause instanceof Error ? cause.message : "Falló la ejecución de la orden.";
        setPersistentError(message);
        appendConversationMessage("assistant", message);
      } finally {
        processingRef.current = false;
        setProcessing(false);
        if (stopVoiceAfterResponseRef.current) {
          stopVoiceAfterResponseRef.current = false;
        } else {
          try { nativeBridge?.resumeVoiceWake?.(); } catch { /* optional native listener control */ }
        }
      }
    },
    [speak, appendConversationMessage]
  );

  const handleResult = useCallback((text: string) => {
    if (stopVoiceAfterResponseRef.current) return;
    if (commandQueueRef.current.length >= 20) {
      const message = "La cola de voz alcanzó su límite. Espera a que termine una orden antes de enviar más.";
      setLastResponseText(message);
      appendConversationMessage("assistant", message);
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
  }, [processVoiceResult, appendConversationMessage]);

  const androidBridge = getAndroidBridge();
  const isAndroidApp = Boolean(androidBridge);
  const nativeVoiceSupported = androidBridge?.isVoiceWakeAvailable() ?? false;
  const browserVoice = useVoiceCapture(handleResult);
  browserCancelRef.current = browserVoice.cancel;
  const useNativeVoice = Boolean(androidBridge && nativeVoiceSupported);
  const supported = isAndroidApp ? nativeVoiceSupported : browserVoice.supported;
  const listening = isAndroidApp
    ? nativeVoiceSupported && (handsFreeEnabled || wakePending)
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
    : typeof window !== "undefined" && "speechSynthesis" in window
      ? "síntesis del navegador"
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
      if (status === "listening-wake-word" || status === "listening-command") setHandsFreeEnabled(true);
      if (status === "stopped" || status === "offline-recognition-unavailable" || status === "offline-language-unavailable" || status.startsWith("offline-language-check-failed") || status.startsWith("recognition-failed") || status === "microphone-permission-denied" || status === "permission-denied" || status === "start-failed") {
        setHandsFreeEnabled(false);
        setWakePending(false);
      }
      if (status.startsWith("wake-") && status !== "wake-timeout") setWakePending(true);
      if (status === "wake-timeout" || status === "command-received") setWakePending(false);
      if (status === "offline-recognition-unavailable" || status === "offline-language-unavailable") {
        setDismissedError(false);
        setPersistentError("Este dispositivo no ofrece reconocimiento de voz local disponible o no tiene un modelo de idioma instalado. Revisa los servicios e idiomas de voz del sistema. HBG no enviará tu audio a servicios externos.");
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
  }, [handleResult]);

  // Acquire audio ducking synchronously in the microphone click handler, before
  // SpeechRecognition starts and the browser can take microphone/audio focus.
  const ensureVoiceAudioSession = useCallback(() => {
    if (!voiceSessionReleaseRef.current) {
      voiceSessionReleaseRef.current = beginVoiceAudioSession();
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
      ensureVoiceAudioSession();
      browserVoice.start();
      setBrowserWakeArmed(false);
    }, WAKE_FOLLOWUP_DELAY_MS);
    return () => window.clearTimeout(timeout);
  }, [browserWakeArmed, isAndroidApp, processing, browserVoice.listening, browserVoice.start, ensureVoiceAudioSession]);

  // Keep the same session alive across capture, command execution and spoken response.
  const voiceSessionActive = wakePending || browserWakeArmed || processing || (!isAndroidApp && browserVoice.listening);
  useEffect(() => {
    if (voiceSessionActive) ensureVoiceAudioSession();
    else releaseVoiceAudioSession();
  }, [voiceSessionActive, ensureVoiceAudioSession, releaseVoiceAudioSession]);

  useEffect(() => () => releaseVoiceAudioSession(), [releaseVoiceAudioSession]);

  useEffect(() => {
    try {
      localStorage.setItem("hbg_vibra_voice_speech_enabled", String(speechEnabled));
    } catch {
      /* unavailable */
    }
  }, [speechEnabled]);

  // Historial local y separado por contexto OWNER/usuario; nunca se envía a servicios remotos.

  const handleMicClick = () => {
    if (!supported || processingRef.current) return;
    setBrowserWakeArmed(false);
    setPersistentError(null);
    setDismissedError(false);
    if (isAndroidApp && androidBridge) {
      if (!nativeVoiceSupported) {
        setPersistentError("El reconocimiento de voz local no está disponible o no hay un modelo de idioma instalado. Revisa los idiomas de voz del dispositivo. HBG no enviará el audio a un servicio externo.");
        return;
      }
      if (handsFreeEnabled) {
        androidBridge.stopVoiceWake();
        setHandsFreeEnabled(false);
        setWakePending(false);
      } else {
        const started = androidBridge.startVoiceWake();
        if (!started) setLastResponseText("Solicité el permiso de micrófono. Cuando lo concedas, Manos Libres se activará.");
        else setHandsFreeEnabled(true);
      }
      return;
    }
    if (browserVoice.listening) browserVoice.cancel();
    else {
      ensureVoiceAudioSession();
      browserVoice.start();
    }
  };

  const visibleError = persistentError ?? error;
  const statusText = visibleError
    ? (dismissedError ? null : visibleError)
    : processing ? lastResponseText : null;

  return (
    <section className="hbg-voice-console" aria-label="Controles y mensajes de voz">
      <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
        <button
          onClick={() => setSpeechEnabled((v) => !v)}
          style={{ width: 32, height: 32, borderRadius: "50%", border: "1px solid var(--border-dim)", background: "var(--bg-card)", color: "var(--text-muted)", cursor: "pointer", fontSize: 12 }}
          aria-label="Alternar respuesta hablada"
        >
          {speechEnabled ? "🔊" : "🔇"}
        </button>
        <button
          type="button"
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
          onClick={handleMicClick}
          disabled={!supported || processing}
          style={{
            width: 52,
            height: 52,
            borderRadius: "50%",
            cursor: supported ? "pointer" : "default",
            border: `1px solid ${listening ? "var(--neon-pink)" : accentColor}`,
            background: listening ? "rgba(255,64,129,0.18)" : processing ? "rgba(255,209,64,0.18)" : `${accentColor}18`,
            boxShadow: listening ? `0 0 18px ${accentColor}50` : "none",
            opacity: supported ? 1 : 0.4,
            fontSize: 20,
          }}
          aria-label={useNativeVoice ? (handsFreeEnabled ? "Desactivar Manos Libres" : "Activar Manos Libres local") : (listening ? "Detener escucha" : "Activar comando de voz")}
        >
          {useNativeVoice && handsFreeEnabled ? "●" : "🎙"}
        </button>
      </div>
      {conversation.length > 0 && (
        <div
          aria-label="Historial de conversación por voz"
          aria-live="polite"
          style={{
            width: "100%",
            maxHeight: 190,
            overflowY: "auto",
            overscrollBehavior: "contain",
            display: "flex",
            flexDirection: "column",
            gap: 7,
            padding: "8px 10px",
            background: "var(--bg-card)",
            border: "1px solid var(--border-dim)",
            borderRadius: 4,
            fontFamily: "var(--font-mono)",
            fontSize: 10,
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
            <div style={{ display: "flex", flexDirection: "column", gap: 2 }}><strong style={{ color: "var(--text-muted)", fontSize: 8, letterSpacing: ".08em" }}>CONVERSACIÓN · {conversation.length} MENSAJES</strong><span style={{ color: "var(--text-muted)", fontSize: 8 }}>Guardada solo en este dispositivo.</span></div>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <button type="button" onClick={() => void copyConversation()} style={{ border: 0, background: "transparent", color: accentColor, cursor: "pointer", font: "inherit", fontSize: 9 }}>COPIAR</button>
              <button type="button" onClick={() => { setConversation([]); setCopyFeedback(null); }} style={{ border: 0, background: "transparent", color: "var(--text-muted)", cursor: "pointer", font: "inherit", fontSize: 9 }}>BORRAR</button>
            </div>
          </div>
          {conversation.map((message) => (
            <div key={message.id} style={{ minWidth: 0, overflowWrap: "anywhere", lineHeight: 1.55 }}>
              <strong style={{ color: message.role === "user" ? "var(--text-muted)" : accentColor }}>{message.role === "user" ? "TÚ" : "HBG"}:</strong>{" "}
              <span style={{ color: "var(--text-primary)", userSelect: "text", whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{message.text}</span>
            </div>
          ))}
          <div ref={conversationEndRef} />
          {copyFeedback && <div role="status" style={{ color: "var(--text-muted)", fontSize: 9 }}>{copyFeedback}</div>}
        </div>
      )}
      {statusText && (
        <div style={{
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
      <div aria-live="polite" style={{ fontFamily: "var(--font-mono)", fontSize: 8, color: "var(--text-muted)", maxWidth: 230, textAlign: "right" }}>
        ENTRADA: {voiceEngineLabel}
      </div>
      <div aria-live="polite" style={{ fontFamily: "var(--font-mono)", fontSize: 8, color: "var(--text-muted)", maxWidth: 230, textAlign: "right" }}>
        SALIDA: {ttsEngineLabel}
      </div>
      {!supported && (
        <div style={{ fontFamily: "var(--font-mono)", fontSize: 9, color: "var(--text-muted)", maxWidth: "100%", overflowWrap: "anywhere" }}>
          {isAndroidApp ? "El motor local no está disponible en este dispositivo." : "Activa el micrófono para usar comandos de voz."}
        </div>
      )}

    </section>
  );
}
