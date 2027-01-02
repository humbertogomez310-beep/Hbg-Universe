import { useCallback, useEffect, useRef, useState } from "react";
import { getDeviceSpeechLocale, getDeviceSpeechLocaleCandidates } from "./speechLocale";
import { VoiceTtsSttCoordinator } from "./voiceTtsSttCoordinator";
import { detectVoicePlatform, getVoiceErrorGuidance } from "./voiceCompatibility";

interface SpeechRecognitionResultLike {
  transcript: string;
  isFinal?: boolean;
}
interface SpeechRecognitionAlternativeList {
  [index: number]: SpeechRecognitionResultLike;
  length: number;
}
interface SpeechRecognitionResultList {
  [index: number]: SpeechRecognitionAlternativeList;
  length: number;
}
interface SpeechRecognitionEventLike {
  results: SpeechRecognitionResultList;
  resultIndex?: number;
}
interface SpeechRecognitionErrorEventLike {
  error: string;
  message?: string;
}
interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  onstart: (() => void) | null;
}
type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

declare global {
  interface Window {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  }
}

export interface UseVoiceCaptureResult {
  supported: boolean;
  engine: "web-speech" | "unsupported";
  locale: string;
  listening: boolean;
  error: string | null;
  errorCode: string | null;
  start: () => void;
  stop: () => void;
  cancel: () => void;
  pauseForTTS: () => boolean;
  resumeAfterTTS: (echoDelayMs?: number) => void;
}

function getSpeechRecognitionCtor(): SpeechRecognitionConstructor | null {
  if (typeof window === "undefined") return null;
  return window.SpeechRecognition ?? window.webkitSpeechRecognition ?? null;
}

function mapError(code: string, message?: string): string {
  const details: Record<string, string> = {
    "not-allowed": "permiso de micrófono denegado",
    "permission-denied": "permiso de micrófono denegado",
    "service-not-allowed": "servicio de reconocimiento bloqueado",
    "no-speech": "no se detectó voz",
    "audio-capture": "no se pudo acceder al micrófono",
    "network": "el motor del navegador reportó un error de red",
    "language-not-supported": "el motor no admite el idioma solicitado",
    "bad-grammar": "el motor rechazó la configuración de gramática",
    "aborted": "la captura fue interrumpida",
  };
  const description = details[code] ?? "error no clasificado del motor del navegador";
  const extra = message?.trim() ? ` Detalle: ${message.trim().slice(0, 120)}.` : "";
  const platform = detectVoicePlatform(typeof navigator !== "undefined" ? navigator.userAgent : "");
  const actionable = ["not-allowed", "permission-denied", "service-not-allowed", "audio-capture", "unsupported"].includes(code)
    ? ` ${getVoiceErrorGuidance(code, platform)}`
    : "";
  return `Reconocimiento del navegador [${code || "unknown"}]: ${description}.${extra}${actionable}`;
}

const RESTART_DELAY_MS = 400;
const CAPTURE_WATCHDOG_MS = 60_000;
const MAX_RESTART_ATTEMPTS = 5;

export function useVoiceCapture(
  onResult: (text: string) => void,
  lang = getDeviceSpeechLocale(),
  onInterimResult?: (text: string) => void,
): UseVoiceCaptureResult {
  const [listening, setListening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const localeCandidatesRef = useRef<string[]>(getDeviceSpeechLocaleCandidates(lang));
  const localeIndexRef = useRef(0);
  const activeLocaleRef = useRef(localeCandidatesRef.current[0] ?? lang);
  const [activeLocale, setActiveLocale] = useState(activeLocaleRef.current);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const onResultRef = useRef(onResult);
  const onInterimRef = useRef(onInterimResult);
  const captureTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const restartTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const ttsResumeTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const ttsCoordinatorRef = useRef(new VoiceTtsSttCoordinator());
  const ttsPausedRef = useRef(false);
  const sessionActiveRef = useRef(false);
  const restartAttemptsRef = useRef(0);
  onResultRef.current = onResult;
  onInterimRef.current = onInterimResult;

  const clearCaptureTimeout = useCallback(() => {
    if (captureTimeoutRef.current !== null) {
      clearTimeout(captureTimeoutRef.current);
      captureTimeoutRef.current = null;
    }
  }, []);

  const clearRestartTimeout = useCallback(() => {
    if (restartTimeoutRef.current !== null) {
      clearTimeout(restartTimeoutRef.current);
      restartTimeoutRef.current = null;
    }
  }, []);

  const clearTtsResumeTimeout = useCallback(() => {
    if (ttsResumeTimeoutRef.current !== null) {
      clearTimeout(ttsResumeTimeoutRef.current);
      ttsResumeTimeoutRef.current = null;
    }
  }, []);

  const Ctor = getSpeechRecognitionCtor();
  const supported = Ctor !== null;

  const getRecognition = useCallback((): SpeechRecognitionLike | null => {
    if (!Ctor) return null;
    if (!recognitionRef.current) {
      const recognition = new Ctor();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = activeLocaleRef.current;
      const scheduleRestart = () => {
        if (!sessionActiveRef.current || restartTimeoutRef.current !== null) return;
        const delay = RESTART_DELAY_MS * Math.max(1, restartAttemptsRef.current + 1);
        restartTimeoutRef.current = setTimeout(() => {
          restartTimeoutRef.current = null;
          if (!sessionActiveRef.current) return;
          try {
            recognition.start();
            setListening(true);
          } catch {
            restartAttemptsRef.current += 1;
            if (restartAttemptsRef.current >= MAX_RESTART_ATTEMPTS) {
              sessionActiveRef.current = false;
              setError("El reconocimiento de voz no pudo recuperarse. Vuelve a activar el micrófono.");
              setListening(false);
            } else {
              scheduleRestart();
            }
          }
        }, delay);
      };
      recognition.onresult = (event) => {
        if (ttsPausedRef.current || !ttsCoordinatorRef.current.acceptsRecognitionResult()) return;
        const first = Math.max(0, event.resultIndex ?? 0);
        for (let index = first; index < event.results.length; index += 1) {
          const result = event.results[index]?.[0];
          const transcript = result?.transcript?.trim() ?? "";
          if (!transcript) continue;
          if (result?.isFinal === false) {
            onInterimRef.current?.(transcript);
            continue;
          }
          onResultRef.current(transcript);
        }
      };
      recognition.onerror = (event) => {
        clearCaptureTimeout();
        if (event.error === "not-allowed" || event.error === "service-not-allowed" || event.error === "audio-capture") {
          sessionActiveRef.current = false;
          ttsCoordinatorRef.current.setSessionActive(false);
          ttsPausedRef.current = false;
          clearRestartTimeout();
          clearTtsResumeTimeout();
          setListening(false);
          setErrorCode(event.error);
          setError(mapError(event.error, event.message));
          return;
        }
        if (event.error === "language-not-supported") {
          const nextIndex = localeIndexRef.current + 1;
          if (nextIndex < localeCandidatesRef.current.length) {
            const previousLocale = activeLocaleRef.current;
            const nextLocale = localeCandidatesRef.current[nextIndex];
            localeIndexRef.current = nextIndex;
            activeLocaleRef.current = nextLocale;
            recognition.lang = nextLocale;
            setActiveLocale(nextLocale);
            setErrorCode(event.error);
            setError(`El idioma ${previousLocale} no está disponible; probando ${nextLocale}.`);
            return;
          }
          sessionActiveRef.current = false;
          ttsCoordinatorRef.current.setSessionActive(false);
          ttsPausedRef.current = false;
          clearRestartTimeout();
          clearTtsResumeTimeout();
          setListening(false);
          setErrorCode(event.error);
          setError(mapError(event.error, event.message));
          return;
        }
        if (event.error !== "no-speech" && event.error !== "aborted") {
          setErrorCode(event.error);
          setError(mapError(event.error, event.message));
        }
        // Browsers often end a recognition instance after silence or a transient
        // service error. onend schedules a fresh instance while the user session is active.
      };
      recognition.onend = () => {
        clearCaptureTimeout();
        if (!sessionActiveRef.current || ttsPausedRef.current || ttsCoordinatorRef.current.isTtsActive()) {
          setListening(false);
          return;
        }
        // Keep the UI/session active during the short automatic restart gap.
        scheduleRestart();
      };
      recognition.onstart = () => {
        restartAttemptsRef.current = 0;
        setError(null);
        setErrorCode(null);
        setListening(true);
        clearCaptureTimeout();
        captureTimeoutRef.current = setTimeout(() => {
          captureTimeoutRef.current = null;
          try {
            recognition.stop();
          } catch {
            setListening(false);
          }
        }, CAPTURE_WATCHDOG_MS);
      };
      recognitionRef.current = recognition;
    }
    return recognitionRef.current;
  }, [Ctor, lang, clearCaptureTimeout, clearRestartTimeout]);

  const start = useCallback(() => {
    if (!supported) {
      setErrorCode("unsupported");
      setError(mapError("unsupported"));
      return;
    }
    // This query only reads the current permission state. The browser's actual
    // microphone prompt is initiated by recognition.start() in this user action.
    if (typeof navigator !== "undefined" && navigator.permissions?.query) {
      void navigator.permissions.query({ name: "microphone" as PermissionName })
        .then((permission) => {
          if (permission.state === "denied") {
            setErrorCode("not-allowed");
            setError(mapError("not-allowed"));
          }
        })
        .catch(() => undefined);
    }
    localeIndexRef.current = 0;
    activeLocaleRef.current = localeCandidatesRef.current[0] ?? lang;
    setActiveLocale(activeLocaleRef.current);
    const recognition = getRecognition();
    if (!recognition) return;
    recognition.lang = activeLocaleRef.current;
    sessionActiveRef.current = true;
    ttsCoordinatorRef.current.setSessionActive(true);
    ttsPausedRef.current = false;
    clearTtsResumeTimeout();
    restartAttemptsRef.current = 0;
    clearRestartTimeout();
    setError(null);
    setErrorCode(null);
    try {
      recognition.start();
      setListening(true);
    } catch {
      setListening(false);
      setError("No se pudo iniciar el reconocimiento de voz. Inténtalo de nuevo.");
    }
  }, [supported, getRecognition, clearRestartTimeout, lang]);

  const pauseForTTS = useCallback((): boolean => {
    if (!ttsCoordinatorRef.current.beginTts(true)) return false;
    ttsPausedRef.current = true;
    clearRestartTimeout();
    clearCaptureTimeout();
    clearTtsResumeTimeout();
    const recognition = recognitionRef.current;
    if (recognition) {
      try { recognition.stop(); } catch { /* recognition may already be idle */ }
    }
    setListening(false);
    return true;
  }, [clearCaptureTimeout, clearRestartTimeout, clearTtsResumeTimeout]);

  const resumeAfterTTS = useCallback((echoDelayMs = 650): void => {
    if (!ttsCoordinatorRef.current.finishTts()) return;
    clearTtsResumeTimeout();
    const delay = Math.max(500, Math.min(800, echoDelayMs));
    ttsResumeTimeoutRef.current = setTimeout(() => {
      ttsResumeTimeoutRef.current = null;
      if (!sessionActiveRef.current || !ttsCoordinatorRef.current.isSessionActive()) return;
      ttsPausedRef.current = false;
      const recognition = recognitionRef.current;
      if (!recognition) return;
      try {
        recognition.start();
        setListening(true);
      } catch {
        setListening(false);
        setError("No se pudo reanudar el reconocimiento después de la respuesta hablada. Vuelve a activar el micrófono.");
      }
    }, delay);
  }, [clearTtsResumeTimeout]);

  const stop = useCallback(() => {
    sessionActiveRef.current = false;
    ttsCoordinatorRef.current.setSessionActive(false);
    ttsPausedRef.current = false;
    clearRestartTimeout();
    clearCaptureTimeout();
    clearTtsResumeTimeout();
    const recognition = recognitionRef.current;
    if (!recognition) return;
    try {
      recognition.stop();
    } catch {
      setListening(false);
    }
  }, [clearCaptureTimeout, clearRestartTimeout, clearTtsResumeTimeout]);

  const cancel = useCallback(() => {
    sessionActiveRef.current = false;
    ttsCoordinatorRef.current.setSessionActive(false);
    ttsPausedRef.current = false;
    clearRestartTimeout();
    clearCaptureTimeout();
    clearTtsResumeTimeout();
    const recognition = recognitionRef.current;
    if (!recognition) {
      setListening(false);
      return;
    }
    try {
      recognition.abort();
    } catch {
      /* already stopped */
    }
    setListening(false);
  }, [clearCaptureTimeout, clearRestartTimeout, clearTtsResumeTimeout]);

  useEffect(() => {
    return () => {
      sessionActiveRef.current = false;
      ttsCoordinatorRef.current.setSessionActive(false);
      ttsPausedRef.current = false;
      clearCaptureTimeout();
      clearRestartTimeout();
      clearTtsResumeTimeout();
      const recognition = recognitionRef.current;
      if (recognition) {
        try {
          recognition.abort();
        } catch {
          /* already stopped */
        }
        recognition.onresult = null;
        recognition.onerror = null;
        recognition.onend = null;
      }
    };
  }, [clearCaptureTimeout, clearRestartTimeout, clearTtsResumeTimeout]);

  return {
    supported,
    engine: supported ? "web-speech" : "unsupported",
    locale: activeLocale,
    listening,
    error,
    errorCode,
    start,
    stop,
    cancel,
    pauseForTTS,
    resumeAfterTTS,
  };
}
