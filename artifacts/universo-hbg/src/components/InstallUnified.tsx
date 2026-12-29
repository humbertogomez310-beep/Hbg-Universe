import { useRef, useState } from "react";
import { getAIStatus, initLocalAI, type LocalAISelectorStatus } from "../core/aiLocalEngineSelector";
import { cancelWllamaDownload, pauseWllamaDownload, resumeWllamaDownload } from "../core/aiLocalEngineWllama";

type InstallChoice = "app" | "light" | "complete";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

declare global {
  interface Window {
    __hbgDeferredInstallPrompt?: BeforeInstallPromptEvent | null;
  }
}

interface InstallUnifiedProps {
  onClose: () => void;
}

function isStandalone(): boolean {
  return typeof window !== "undefined" && (
    window.matchMedia?.("(display-mode: standalone)").matches === true ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function formatEta(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return "calculando…";
  const rounded = Math.ceil(seconds);
  return rounded >= 60 ? `${Math.floor(rounded / 60)}m ${rounded % 60}s` : `${rounded}s`;
}

export function InstallUnified({ onClose }: InstallUnifiedProps) {
  const [selectedOption, setSelectedOption] = useState<InstallChoice>("light");
  const [status, setStatus] = useState<LocalAISelectorStatus>(() => getAIStatus());
  const [busy, setBusy] = useState(false);
  const [finished, setFinished] = useState(false);
  const [appInstalled, setAppInstalled] = useState(isStandalone());
  const [message, setMessage] = useState("");
  const controllerRef = useRef<AbortController | null>(null);
  const metricsRef = useRef({ startedAt: 0, lastAt: 0, lastProgress: 0 });

  const onProgress = (progress: number, progressText: string) => {
    const now = Date.now();
    const totalMB = selectedOption === "complete" ? 271 : 105;
    const metrics = metricsRef.current;
    if (!metrics.startedAt) {
      metrics.startedAt = now;
      metrics.lastAt = now;
      metrics.lastProgress = progress;
    }
    const elapsed = Math.max(0.001, (now - metrics.lastAt) / 1_000);
    const deltaMB = Math.max(0, (progress - metrics.lastProgress) * totalMB);
    const speed = deltaMB > 0 ? deltaMB / elapsed : 0;
    const totalElapsed = Math.max(0.001, (now - metrics.startedAt) / 1_000);
    const averageSpeed = progress > 0 ? (progress * totalMB) / totalElapsed : 0;
    metrics.lastAt = now;
    metrics.lastProgress = progress;
    const detail = selectedOption === "light" && /MB\/s|ETA/i.test(progressText)
      ? progressText
      : `${(progress * totalMB).toFixed(1)} / ${totalMB} MB · ${(speed || averageSpeed).toFixed(1)} MB/s · ETA ${formatEta((1 - progress) * totalMB / (speed || averageSpeed))}`;
    setStatus((previous) => ({ ...previous, state: "loading", progress, progressText: detail }));
  };

  const handleContinue = async () => {
    if (busy || finished) return;
    setBusy(true);
    setMessage("");
    if (!isStandalone()) {
      const promptEvent = window.__hbgDeferredInstallPrompt;
      if (promptEvent) {
        try {
          await promptEvent.prompt();
          const choice = await promptEvent.userChoice;
          window.__hbgDeferredInstallPrompt = null;
          if (choice.outcome !== "accepted") {
            setMessage("La instalación de la app no fue confirmada. Puedes volver a intentarlo.");
            setBusy(false);
            return;
          }
          setAppInstalled(true);
        } catch {
          setMessage("No se pudo abrir el instalador automático. Si el navegador lo permite, instala desde su menú y continúa.");
        }
      } else {
        setMessage("Este navegador requiere instalación manual desde su menú o desde Compartir → Añadir a pantalla de inicio.");
      }
    }

    if (selectedOption === "app") {
      setStatus({ state: "idle", modelId: getAIStatus().modelId, progress: 0, progressText: "IA disponible para instalar después desde HBG CORE." });
      setFinished(true);
      setBusy(false);
      return;
    }

    metricsRef.current = { startedAt: 0, lastAt: 0, lastProgress: 0 };
    const controller = new AbortController();
    controllerRef.current = controller;
    setStatus({ state: "loading", modelId: selectedOption === "light" ? "SmolLM2-135M-Instruct-Q4_K_M.gguf" : "SmolLM2-360M-Instruct-q4f32_1-MLC", progress: 0, progressText: "Preparando instalación de IA…" });
    try {
      const result = await initLocalAI(onProgress, controller.signal, selectedOption);
      setStatus(result);
      setMessage(result.state === "ready" ? "✓ Todo listo. IA local activa." : result.progressText);
      setFinished(result.state === "ready");
    } catch (error) {
      const current = getAIStatus();
      setStatus({ ...current, state: "error", error: error instanceof Error ? error.message : "No se pudo instalar la IA local." });
      setMessage(error instanceof Error ? error.message : "No se pudo instalar la IA local.");
    } finally {
      controllerRef.current = null;
      setBusy(false);
    }
  };

  const handlePause = () => {
    if (pauseWllamaDownload()) setStatus((previous) => ({ ...previous, progressText: "Descarga pausada. Reanudar reiniciará desde cero." }));
  };
  const handleResume = () => {
    if (resumeWllamaDownload()) setStatus((previous) => ({ ...previous, progress: 0, progressText: "Reanudando descarga desde cero…" }));
  };
  const handleCancel = async () => {
    if (!window.confirm("¿Cancelar la descarga de IA local?")) return;
    await cancelWllamaDownload();
    controllerRef.current?.abort();
    setStatus({ state: "idle", modelId: getAIStatus().modelId, progress: 0, progressText: "Descarga cancelada." });
    setMessage("Descarga cancelada.");
    setBusy(false);
  };

  const isLoading = status.state === "loading";
  const shellStyle: React.CSSProperties = {
    position: "fixed", inset: 0, zIndex: 20000, display: "grid", placeItems: "center",
    padding: 16, background: "rgba(2, 6, 18, .82)", backdropFilter: "blur(10px)",
  };
  const panelStyle: React.CSSProperties = {
    width: "min(620px, 100%)", maxHeight: "min(88vh, 760px)", overflowY: "auto",
    padding: 22, border: "1px solid rgba(0, 220, 255, .38)", borderRadius: 14,
    background: "linear-gradient(155deg, #0b1730, #080d1c)", color: "#eaf6ff",
    boxShadow: "0 24px 80px rgba(0,0,0,.55), 0 0 35px rgba(0,220,255,.1)",
  };

  return (
    <div style={shellStyle} role="presentation">
      <section style={panelStyle} role="dialog" aria-modal="true" aria-labelledby="hbg-install-title">
        <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "center" }}>
          <div>
            <small style={{ color: "#7cdff2", letterSpacing: ".16em" }}>INSTALACIÓN UNIFICADA</small>
            <h2 id="hbg-install-title" style={{ margin: "6px 0 0", fontSize: 22 }}>Instalar UNIVERSO HBG</h2>
          </div>
          <button type="button" onClick={onClose} aria-label="Cerrar y continuar la descarga de IA en segundo plano" title={isLoading ? "Cerrar; la descarga continuará en segundo plano" : "Cerrar"} style={{ border: "1px solid #36516d", borderRadius: 8, padding: "7px 11px", background: "transparent", color: "white" }}>✕</button>
        </div>
        <p style={{ color: "#b6c9df", lineHeight: 1.55, fontSize: 13 }}>La aplicación se instala primero. La IA se descarga después en segundo plano y puedes seguir viendo su progreso aquí.</p>
        <div style={{ display: "grid", gap: 10, margin: "18px 0" }}>
          {([
            { value: "app", title: "Solo app (2 MB · 5 seg) · IA después", description: "Instala UNIVERSO HBG y deja la IA para más tarde." },
            { value: "light", title: "App + IA ligera (~105 MB) · Recomendado red lenta", description: "SmolLM2-135M por CPU. Menor descarga y compatible con más dispositivos." },
            { value: "complete", title: "App + IA completa (~271 MB) · Mejor calidad", description: "SmolLM2-360M por WebGPU. Requiere GPU compatible." },
          ] as const).map((option) => (
            <label key={option.value} style={{ display: "flex", gap: 11, alignItems: "flex-start", padding: 13, borderRadius: 10, border: selectedOption === option.value ? "1px solid #20dfff" : "1px solid #34455e", background: selectedOption === option.value ? "rgba(0,220,255,.09)" : "rgba(255,255,255,.025)", cursor: isLoading ? "default" : "pointer" }}>
              <input type="radio" name="hbg-install-choice" value={option.value} checked={selectedOption === option.value} disabled={isLoading || finished} onChange={() => setSelectedOption(option.value)} style={{ marginTop: 4 }} />
              <span><strong style={{ display: "block", fontSize: 13 }}>{option.title}</strong><small style={{ display: "block", marginTop: 5, color: "#a9bfd7", lineHeight: 1.5 }}>{option.description}</small></span>
            </label>
          ))}
        </div>
        {isLoading && (
          <div role="status" aria-live="polite" style={{ margin: "16px 0", padding: 14, borderRadius: 10, background: "rgba(0,220,255,.07)", border: "1px solid rgba(0,220,255,.22)" }}>
            <strong>{appInstalled ? "Instalado ✓" : "Instalación manual pendiente"} · Descargando IA {Math.round(status.progress * 100)}%</strong>
            <progress value={status.progress} max={1} style={{ display: "block", width: "100%", margin: "10px 0" }} aria-label="Progreso de descarga de IA" />
            <small>{status.progressText}</small>
            {selectedOption === "light" ? (
              <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
                {status.progressText.startsWith("Descarga pausada")
                  ? <button type="button" onClick={handleResume}>Reanudar</button>
                  : <button type="button" onClick={handlePause}>Pausar</button>}
                <button type="button" onClick={() => void handleCancel()}>Cancelar</button>
              </div>
            ) : <small style={{ display: "block", marginTop: 10 }}>El motor WebGPU no expone pausa/reanudación durante esta descarga.</small>}
          </div>
        )}
        {message && <p role="status" style={{ color: status.state === "error" ? "#ff9d9d" : "#a7e9ff", fontSize: 13, lineHeight: 1.5 }}>{message}</p>}
        <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 18 }}>
          {!finished && <button type="button" onClick={onClose} style={{ padding: "10px 14px", borderRadius: 8, border: "1px solid #40536c", background: "transparent", color: "#d6e8fa" }}>{isLoading ? "Cerrar · continuar en segundo plano" : "Ahora no"}</button>}
          <button type="button" onClick={() => void handleContinue()} disabled={busy || isLoading || finished} style={{ padding: "10px 16px", borderRadius: 8, border: 0, background: busy || isLoading || finished ? "#35506a" : "linear-gradient(100deg, #00bddd, #8d5bff)", color: "#06101f", fontWeight: 800, cursor: busy || isLoading || finished ? "default" : "pointer" }}>
            {busy ? "PREPARANDO…" : finished ? "LISTO" : "INSTALAR Y CONTINUAR"}
          </button>
          {finished && <button type="button" onClick={onClose} style={{ padding: "10px 14px", borderRadius: 8, border: "1px solid #20dfff", background: "transparent", color: "#d6f8ff" }}>Cerrar</button>}
        </div>
      </section>
    </div>
  );
}
