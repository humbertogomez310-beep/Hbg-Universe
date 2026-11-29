import { useCallback, useEffect, useRef, useState } from "react";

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
  listening: boolean;
  error: string | null;
  start: () => void;
  stop: () => void;
  cancel: () => void;
}

function getSpeechRecognitionCtor(): SpeechRecognitionConstructor | null {
  if (typeof window === "undefined") return null;
  return window.SpeechRecognition ?? window.webkitSpeechRecognition ?? null;
}

function mapError(code: string): string {
  if (code === "not-allowed" || code === "permission-denied" || code === "service-not-allowed") return "Permiso de micrófono denegado.";
  if (code === "no-speech") return "No se detectó ninguna voz.";
  if (code === "audio-capture") return "No se encontró micrófono.";
  return "Ocurrió un error con el reconocimiento de voz.";
}

const RESTART_DELAY_MS = 400;
const CAPTURE_WATCHDOG_MS = 60_000;
const MAX_RESTART_ATTEMPTS = 5;

export function useVoiceCapture(onResult: (text: string) => void, lang = "es-MX"): UseVoiceCaptureResult {
  const [listening, setListening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const onResultRef = useRef(onResult);
  const captureTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const restartTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sessionActiveRef = useRef(false);
  const restartAttemptsRef = useRef(0);
  onResultRef.current = onResult;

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

  const Ctor = getSpeechRecognitionCtor();
  const supported = Ctor !== null;

  const getRecognition = useCallback((): SpeechRecognitionLike | null => {
    if (!Ctor) return null;
    if (!recognitionRef.current) {
      const recognition = new Ctor();
      recognition.continuous = true;
      recognition.interimResults = false;
      recognition.lang = lang;
      recognition.onresult = (event) => {
        const first = Math.max(0, event.resultIndex ?? 0);
        for (let index = first; index < event.results.length; index += 1) {
          const transcript = event.results[index]?.[0]?.transcript?.trim() ?? "";
          if (transcript) onResultRef.current(transcript);
        }
      };
      recognition.onerror = (event) => {
        clearCaptureTimeout();
        if (event.error === "not-allowed" || event.error === "service-not-allowed" || event.error === "audio-capture") {
          sessionActiveRef.current = false;
          clearRestartTimeout();
          setListening(false);
          setError(mapError(event.error));
          return;
        }
        if (event.error !== "no-speech" && event.error !== "aborted") setError(mapError(event.error));
        // Browsers often end a recognition instance after silence or a transient
        // service error. onend schedules a fresh instance while the user session is active.
      };
      recognition.onend = () => {
        clearCaptureTimeout();
        setListening(false);
        if (!sessionActiveRef.current || restartTimeoutRef.current !== null) return;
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
              // Retry through a new end/restart cycle instead of spinning on start().
              restartTimeoutRef.current = setTimeout(() => {
                restartTimeoutRef.current = null;
                if (!sessionActiveRef.current) return;
                try {
                  recognition.start();
                  setListening(true);
                } catch {
                  sessionActiveRef.current = false;
                  setError("El reconocimiento de voz no pudo recuperarse. Vuelve a activar el micrófono.");
                }
              }, RESTART_DELAY_MS * restartAttemptsRef.current);
            }
          }
        }, RESTART_DELAY_MS);
      };
      recognition.onstart = () => {
        restartAttemptsRef.current = 0;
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
      setError("Tu navegador no soporta reconocimiento de voz.");
      return;
    }
    const recognition = getRecognition();
    if (!recognition) return;
    sessionActiveRef.current = true;
    restartAttemptsRef.current = 0;
    clearRestartTimeout();
    setError(null);
    try {
      recognition.start();
      setListening(true);
    } catch {
      setListening(false);
      setError("No se pudo iniciar el reconocimiento de voz. Inténtalo de nuevo.");
    }
  }, [supported, getRecognition, clearRestartTimeout]);

  const stop = useCallback(() => {
    sessionActiveRef.current = false;
    clearRestartTimeout();
    clearCaptureTimeout();
    const recognition = recognitionRef.current;
    if (!recognition) return;
    try {
      recognition.stop();
    } catch {
      setListening(false);
    }
  }, [clearCaptureTimeout, clearRestartTimeout]);

  const cancel = useCallback(() => {
    sessionActiveRef.current = false;
    clearRestartTimeout();
    clearCaptureTimeout();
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
  }, [clearCaptureTimeout, clearRestartTimeout]);

  useEffect(() => {
    return () => {
      sessionActiveRef.current = false;
      clearCaptureTimeout();
      clearRestartTimeout();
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
  }, [clearCaptureTimeout, clearRestartTimeout]);

  return { supported, listening, error, start, stop, cancel };
}
