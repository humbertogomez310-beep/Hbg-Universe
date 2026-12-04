import { useCallback, useEffect, useRef, useState } from "react";
import { useVoiceCapture } from "./useVoiceCapture";
import { parseIntent } from "./intentParser";
import { executeVoiceAction } from "./actionExecutor";
import { hbgCore } from "../core/hbgCore";
import type { HBGActionResult } from "../core/types";

export function VoiceCommandBar({ accentColor }: { accentColor: string }) {
  const [processing, setProcessing] = useState(false);
  const processingRef = useRef(false);
  const [lastRecognizedText, setLastRecognizedText] = useState<string | null>(null);
  const [lastResponseText, setLastResponseText] = useState<string | null>(null);
  const [speechEnabled, setSpeechEnabled] = useState(() => {
    try {
      return localStorage.getItem("hbg_vibra_voice_speech_enabled") !== "false";
    } catch {
      return true;
    }
  });

  const speak = useCallback(
    (text: string) => {
      if (!speechEnabled) return;
      if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
      try {
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = "es-ES";
        window.speechSynthesis.speak(utterance);
      } catch {
        /* unavailable */
      }
    },
    [speechEnabled]
  );

  const handleResult = useCallback(
    async (text: string) => {
      if (processingRef.current) {
        setLastResponseText("Estoy procesando la orden anterior; espera un momento.");
        return;
      }
      processingRef.current = true;
      setLastRecognizedText(text);
      setLastResponseText("Orden recibida. Estoy ejecutándola...");
      setProcessing(true);
      try {
        const action = parseIntent(text);
        const response = await executeVoiceAction(action);
        setLastResponseText(response);
        speak(response);
      } catch (cause) {
        const message = cause instanceof Error ? cause.message : "Falló la ejecución de la orden.";
        setLastResponseText(message);
      } finally {
        processingRef.current = false;
        setProcessing(false);
      }
    },
    [speak]
  );

  const { supported, listening, interimTranscript, error, start, cancel } = useVoiceCapture(handleResult);

  const setVoiceDucking = useCallback((active: boolean): Promise<HBGActionResult> => {
    // Do not enqueue microphone-volume work when no music module owns playback.
    // This keeps the global microphone independent from VIBRA initialization.
    const owner = hbgCore.getContext<string>("music.playbackOwner");
    if (owner !== "normal" && owner !== "dj") {
      return Promise.resolve<HBGActionResult>({
        success: true,
        data: { active, duckingApplied: false, reason: "no-active-playback" },
      });
    }
    return hbgCore.dispatchAction("music.voiceCapture", { active }, { timeoutMs: 3_000 });
  }, []);

  useEffect(() => {
    let active = true;
    void setVoiceDucking(listening).then((result) => {
      if (active && !result.success) {
        setLastResponseText(
          result.error ?? "No se pudo ajustar temporalmente el volumen para la captura de voz."
        );
      }
    });
    return () => { active = false; };
  }, [listening, setVoiceDucking]);

  useEffect(() => {
    try {
      localStorage.setItem("hbg_vibra_voice_speech_enabled", String(speechEnabled));
    } catch {
      /* unavailable */
    }
  }, [speechEnabled]);

  const handleMicClick = () => {
    if (!supported || processingRef.current) return;
    if (listening) cancel();
    else {
      setLastResponseText(null);
      setLastRecognizedText(null);
      start();
    }
  };

  const statusText = error
    ?? (processing
      ? "Orden recibida. Procesando..."
      : listening
        ? (interimTranscript ? `Te escucho: ${interimTranscript}` : "Escuchando... di tu orden.")
        : lastResponseText ?? lastRecognizedText);

  return (
    <div style={{ position: "fixed", right: 16, bottom: 90, zIndex: 50, display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 8 }}>
      {statusText && (
        <div role={error ? "alert" : "status"} aria-live={error ? "assertive" : "polite"} aria-atomic="true" style={{ maxWidth: 220, background: "var(--bg-card)", border: `1px solid ${accentColor}40`, borderRadius: 4, padding: "8px 10px", fontFamily: "var(--font-mono)", fontSize: 10 }}>
          {lastRecognizedText && processing && <div style={{ color: "var(--text-muted)", marginBottom: 4 }}>&ldquo;{lastRecognizedText}&rdquo;</div>}
          <div style={{ color: error ? "var(--neon-pink)" : "var(--text-primary)" }}>{statusText}</div>
        </div>
      )}
      {!supported && (
        <div style={{ fontFamily: "var(--font-mono)", fontSize: 9, color: "var(--text-muted)", maxWidth: 150, textAlign: "right" }}>
          Voz no disponible en este navegador.
        </div>
      )}
      <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
        <button
          onClick={() => setSpeechEnabled((v) => !v)}
          style={{ width: 32, height: 32, borderRadius: "50%", border: "1px solid var(--border-dim)", background: "var(--bg-card)", color: "var(--text-muted)", cursor: "pointer", fontSize: 12 }}
          aria-label="Alternar respuesta hablada"
        >
          {speechEnabled ? "🔊" : "🔇"}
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
          aria-label={listening ? "Detener escucha" : "Activar comando de voz"}
          aria-pressed={listening}
          aria-busy={processing}
        >
          🎙
        </button>
      </div>
    </div>
  );
}