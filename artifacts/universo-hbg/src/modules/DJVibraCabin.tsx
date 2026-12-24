import { useCallback, useEffect, useRef, useState } from "react";
import { getAudioBlob, formatDuration, type TrackMeta } from "../core/vibraDB";
import { selectNextTrack, type MusicDirection } from "./musicDirector";
import { VibraDjMixEngine } from "./djMixEngine";

interface DJVibraCabinProps {
  audioContext: AudioContext | null;
  outputNode: AudioNode | null;
  analyser: AnalyserNode | null;
  tracks: TrackMeta[];
  initialTrackId: string | null;
  initialStartTime: number;
  startPlayingOnEntry: boolean;
  autoDjEnabled: boolean;
  setAutoDjEnabled: (enabled: boolean) => void;
  partyMode: boolean;
  setPartyMode: (enabled: boolean) => void;
  volume: number;
  voiceCaptureActive: boolean;
  direction: MusicDirection;
  onTrackChange: (trackId: string) => void;
  onPlaybackChange: (playing: boolean) => void;
  onExit: (trackId: string | null, currentTime: number, resumePlayback: boolean) => void;
}

function DJSpectrum({ active, analyser, color }: { active: boolean; analyser: AnalyserNode | null; color: string }) {
  const [bars, setBars] = useState<number[]>(() => Array(32).fill(4));
  useEffect(() => {
    if (!active || !analyser) {
      setBars(Array(32).fill(4));
      return;
    }
    const values = new Uint8Array(analyser.frequencyBinCount);
    let frame = 0;
    const draw = () => {
      analyser.getByteFrequencyData(values);
      setBars(Array.from({ length: 32 }, (_, index) => {
        const bin = Math.min(values.length - 1, Math.floor((index / 32) * values.length));
        return 4 + ((values[bin] ?? 0) / 255) * 62;
      }));
      frame = window.requestAnimationFrame(draw);
    };
    frame = window.requestAnimationFrame(draw);
    return () => window.cancelAnimationFrame(frame);
  }, [active, analyser]);
  return (
    <div role="img" aria-label="Visualizador de audio real de DJ VIBRA" style={{ height: 76, display: "flex", alignItems: "flex-end", gap: 2, padding: "6px 4px", background: "var(--bg-deep)", borderRadius: 4 }}>
      {bars.map((height, index) => <span key={index} style={{ flex: 1, height, minWidth: 2, background: color, opacity: active ? 0.9 : 0.35, borderRadius: "2px 2px 0 0", boxShadow: active ? `0 0 5px ${color}` : "none" }} />)}
    </div>
  );
}

export function DJVibraCabin(props: DJVibraCabinProps) {
  const engineRef = useRef<VibraDjMixEngine | null>(null);
  const initialTrackIdRef = useRef(props.initialTrackId);
  const initialStartTimeRef = useRef(props.initialStartTime);
  const startPlayingRef = useRef(props.startPlayingOnEntry);
  const autoDjEnabledRef = useRef(props.autoDjEnabled);
  const partyModeRef = useRef(props.partyMode);
  autoDjEnabledRef.current = props.autoDjEnabled;
  partyModeRef.current = props.partyMode;
  const onTrackChangeRef = useRef(props.onTrackChange);
  const onPlaybackChangeRef = useRef(props.onPlaybackChange);
  const onExitRef = useRef(props.onExit);
  onTrackChangeRef.current = props.onTrackChange;
  onPlaybackChangeRef.current = props.onPlaybackChange;
  onExitRef.current = props.onExit;

  const [activeTrackId, setActiveTrackId] = useState<string | null>(props.initialTrackId);
  const [isPlaying, setIsPlaying] = useState(false);
  const [sessionTime, setSessionTime] = useState(0);
  const [sessionDuration, setSessionDuration] = useState(0);
  const [crossfadeMs, setCrossfadeMs] = useState(8000);
  const [error, setError] = useState<string | null>(null);
  const recentIdsRef = useRef<string[]>([]);
  const preparedTrackIdRef = useRef<string | null>(null);
  const preparingRef = useRef(false);
  const transitionRequestedRef = useRef(false);
  const activeTrackIdRef = useRef(activeTrackId);
  activeTrackIdRef.current = activeTrackId;

  const currentTrack = props.tracks.find((track) => track.id === activeTrackId) ?? null;
  const nextCandidate = selectNextTrack(props.tracks, activeTrackId, recentIdsRef.current, props.direction);

  useEffect(() => {
    if (!props.audioContext) {
      setError("El audio Web no está disponible en este dispositivo; la cabina DJ no puede iniciar.");
      return;
    }
    let disposed = false;
    const engine = new VibraDjMixEngine(props.audioContext, props.outputNode ?? undefined);
    engine.setMasterVolume(props.volume / 100);
    engine.setInteractionActive(props.voiceCaptureActive);
    engineRef.current = engine;

    const start = async () => {
      const id = initialTrackIdRef.current && props.tracks.some((track) => track.id === initialTrackIdRef.current)
        ? initialTrackIdRef.current
        : props.tracks[0]?.id ?? null;
      if (!id) {
        setError("La biblioteca está vacía. Importa música antes de activar DJ VIBRA.");
        return;
      }
      const blob = await getAudioBlob(id);
      if (disposed) return;
      if (!blob || !(await engine.loadInitial(blob, initialStartTimeRef.current))) {
        if (!disposed) setError("DJ VIBRA no pudo preparar la canción inicial.");
        return;
      }
      if (disposed) return;
      setActiveTrackId(id);
      onTrackChangeRef.current(id);
      setError(null);
      // Read the latest toggle values after async blob loading to avoid a race
      // where Auto DJ/Fiesta is enabled while the initial deck is still loading.
      if (startPlayingRef.current || autoDjEnabledRef.current || partyModeRef.current) {
        try {
          await props.audioContext!.resume();
          await engine.activeAudio.play();
          if (!disposed) {
            setIsPlaying(true);
            onPlaybackChangeRef.current(true);
          }
        } catch {
          if (!disposed) setError("El navegador bloqueó el audio. Pulsa INICIAR CABINA para permitir la reproducción.");
        }
      }
    };
    void start().catch((cause) => {
      if (!disposed) setError(cause instanceof Error ? cause.message : "No se pudo iniciar DJ VIBRA.");
    });

    return () => {
      disposed = true;
      engine.destroy();
      if (engineRef.current === engine) engineRef.current = null;
    };
  }, [props.audioContext]);

  useEffect(() => {
    engineRef.current?.setMasterVolume(props.volume / 100);
  }, [props.volume]);

  useEffect(() => {
    engineRef.current?.setInteractionActive(props.voiceCaptureActive);
  }, [props.voiceCaptureActive]);

  const autoStartStateRef = useRef({ autoDjEnabled: props.autoDjEnabled, partyMode: props.partyMode });
  useEffect(() => {
    const previous = autoStartStateRef.current;
    const newlyEnabled = (!previous.autoDjEnabled && props.autoDjEnabled) ||
      (!previous.partyMode && props.partyMode);
    autoStartStateRef.current = { autoDjEnabled: props.autoDjEnabled, partyMode: props.partyMode };
    if (!newlyEnabled) return;

    let cancelled = false;
    const engine = engineRef.current;
    const audio = engine?.activeAudio;
    if (!engine || !audio || !audio.src || !audio.paused) return;
    void (async () => {
      try {
        await props.audioContext?.resume();
        await audio.play();
        if (!cancelled) {
          setIsPlaying(true);
          onPlaybackChangeRef.current(true);
          setError(null);
        }
      } catch {
        if (!cancelled) setError("Auto DJ necesita permiso de reproducción. Pulsa INICIAR CABINA para continuar.");
      }
    })();
    return () => { cancelled = true; };
  }, [props.autoDjEnabled, props.partyMode, props.audioContext]);

  const playOrPause = useCallback(async () => {
    const engine = engineRef.current;
    if (!engine) return;
    const audio = engine.activeAudio;
    if (audio.paused) {
      try {
        await props.audioContext?.resume();
        await audio.play();
        setIsPlaying(true);
        onPlaybackChangeRef.current(true);
        setError(null);
      } catch {
        setError("No se pudo iniciar la reproducción de la cabina.");
      }
    } else {
      audio.pause();
      setIsPlaying(false);
      onPlaybackChangeRef.current(false);
    }
  }, [props.audioContext]);

  const prepareCandidate = useCallback(async (trackId: string): Promise<boolean> => {
    const engine = engineRef.current;
    if (!engine || preparingRef.current || engine.isTransitioning) return false;
    if (preparedTrackIdRef.current === trackId && engine.incomingAudio.src) return true;
    const track = props.tracks.find((item) => item.id === trackId);
    if (!track) return false;
    preparingRef.current = true;
    try {
      const blob = await getAudioBlob(trackId);
      if (!blob) throw new Error(`No se encontró el audio de ${track.title} en la biblioteca.`);
      const prepared = await engine.prepareNext(blob);
      if (!prepared) throw new Error(`No se pudo preparar el deck de entrada para ${track.title}.`);
      preparedTrackIdRef.current = trackId;
      setError(null);
      return true;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Falló la preparación del siguiente deck.");
      return false;
    } finally {
      preparingRef.current = false;
    }
  }, [props.tracks]);

  const startCrossfade = useCallback(async (trackId: string, immediate = false) => {
    const engine = engineRef.current;
    if (!engine || transitionRequestedRef.current) return false;
    const prepared = await prepareCandidate(trackId);
    if (!prepared || engine.isTransitioning) return false;
    transitionRequestedRef.current = true;
    const started = await engine.crossfadeToNext(immediate ? 1200 : crossfadeMs);
    if (!started) {
      transitionRequestedRef.current = false;
      setError("No se pudo iniciar la transición entre decks.");
      return false;
    }
    const incomingTrack = props.tracks.find((track) => track.id === trackId);
    setActiveTrackId(trackId);
    onTrackChangeRef.current(trackId);
    recentIdsRef.current = [trackId, ...recentIdsRef.current.filter((id) => id !== trackId)].slice(0, 20);
    preparedTrackIdRef.current = null;
    setIsPlaying(true);
    onPlaybackChangeRef.current(true);
    if (incomingTrack) setSessionDuration(incomingTrack.duration);
    window.setTimeout(() => {
      transitionRequestedRef.current = false;
    }, immediate ? 1200 : crossfadeMs);
    return true;
  }, [crossfadeMs, prepareCandidate, props.tracks]);

  const skipToNext = useCallback(async () => {
    const candidate = selectNextTrack(props.tracks, activeTrackIdRef.current, recentIdsRef.current, props.direction);
    if (!candidate) {
      setError("No hay otra canción que coincida con la dirección musical actual.");
      return;
    }
    await startCrossfade(candidate.id, true);
  }, [props.direction, props.tracks, startCrossfade]);

  useEffect(() => {
    const interval = window.setInterval(() => {
      const engine = engineRef.current;
      if (!engine) return;
      const audio = engine.activeAudio;
      if (audio.duration && Number.isFinite(audio.duration)) {
        setSessionTime(audio.currentTime);
        setSessionDuration(audio.duration);
      }
      setIsPlaying(!audio.paused);
      onPlaybackChangeRef.current(!audio.paused);
      if (!props.autoDjEnabled || audio.paused || engine.isTransitioning || transitionRequestedRef.current) return;
      const candidate = selectNextTrack(props.tracks, activeTrackIdRef.current, recentIdsRef.current, props.direction);
      if (!candidate) return;
      if (preparedTrackIdRef.current !== candidate.id && !preparingRef.current) {
        void prepareCandidate(candidate.id);
        return;
      }
      if (preparedTrackIdRef.current === candidate.id && audio.duration && audio.currentTime >= audio.duration - crossfadeMs / 1000) {
        void startCrossfade(candidate.id);
      }
    }, 650);
    return () => window.clearInterval(interval);
  }, [crossfadeMs, prepareCandidate, props.autoDjEnabled, props.direction, props.tracks, startCrossfade]);

  const exitCabin = () => {
    const engine = engineRef.current;
    const audio = engine?.activeAudio;
    onExitRef.current(activeTrackIdRef.current, audio?.currentTime ?? sessionTime, audio ? !audio.paused : isPlaying);
  };

  const accent = props.partyMode ? "var(--neon-pink)" : "var(--neon-cyan)";
  const currentDeckName = engineRef.current?.activeDeck ?? "A";

  return (
    <section className="hbg-card hbg-card-accent" aria-label="Cabina DJ VIBRA PRO" style={{ "--card-color": accent, background: "linear-gradient(145deg, var(--bg-card), var(--bg-deep))" } as React.CSSProperties}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 10, marginBottom: 14 }}>
        <div>
          <div className="section-title" style={{ color: accent, marginBottom: 4 }}>// DJ VIBRA PRO · AUTO DJ · CABINA ÚNICA</div>
          <div style={{ fontFamily: "var(--font-display)", fontSize: 19, fontWeight: 800, color: accent, textShadow: `0 0 12px ${accent}` }}>CONTROL INTELIGENTE DE SESIÓN</div>
        </div>
        <button className="hbg-btn hbg-btn-ghost" onClick={exitCabin}>VOLVER AL REPRODUCTOR</button>
      </div>

      <DJSpectrum active={isPlaying} analyser={props.analyser} color={accent} />

      <div className="hbg-grid hbg-grid-2" style={{ gap: 10, margin: "14px 0" }}>
        {(["A", "B"] as const).map((deck) => {
          const active = deck === currentDeckName;
          const deckTrack = active ? currentTrack : props.tracks.find((track) => track.id === preparedTrackIdRef.current) ?? nextCandidate;
          return (
            <div key={deck} className="hbg-card" style={{ borderColor: active ? accent : "var(--border-dim)", boxShadow: active ? `0 0 14px ${accent}20` : "none", minHeight: 96 }}>
              <div style={{ display: "flex", justifyContent: "space-between", fontFamily: "var(--font-mono)", fontSize: 10, color: active ? accent : "var(--text-muted)", marginBottom: 8 }}>
                <span>DECK {deck}</span><span>{active ? "● EN AIRE" : "◌ PREPARACIÓN"}</span>
              </div>
              <div style={{ fontFamily: "var(--font-display)", fontSize: 13, fontWeight: 700, color: active ? accent : "var(--text-primary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{deckTrack?.title ?? "Esperando candidata"}</div>
              <div style={{ fontFamily: "var(--font-mono)", fontSize: 10, color: "var(--text-muted)", marginTop: 4 }}>{deckTrack?.artist ?? "—"} · {active ? formatDuration(sessionTime) : "LISTO PARA MEZCLA"}</div>
            </div>
          );
        })}
      </div>

      <div style={{ textAlign: "center", margin: "10px 0 14px" }}>
        <div style={{ fontFamily: "var(--font-display)", fontSize: 16, fontWeight: 700, color: accent }}>{currentTrack?.title ?? "Biblioteca sin selección"}</div>
        <div style={{ fontFamily: "var(--font-mono)", fontSize: 11, color: "var(--text-secondary)" }}>{currentTrack?.artist ?? "—"} · {formatDuration(sessionDuration)}</div>
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 8 }}>
          <span style={{ fontFamily: "var(--font-mono)", fontSize: 9, color: "var(--text-muted)" }}>{formatDuration(sessionTime)}</span>
          <div style={{ flex: 1, height: 4, background: "var(--border-dim)", borderRadius: 4, overflow: "hidden" }}>
            <div style={{ width: sessionDuration > 0 ? `${Math.min(100, sessionTime / sessionDuration * 100)}%` : "0%", height: "100%", background: accent, transition: "width 0.2s linear" }} />
          </div>
          <span style={{ fontFamily: "var(--font-mono)", fontSize: 9, color: "var(--text-muted)" }}>{formatDuration(sessionDuration)}</span>
        </div>
      </div>

      {error && <div role="alert" style={{ marginBottom: 12, padding: "8px 10px", border: "1px solid rgba(255,64,129,.35)", color: "var(--neon-pink)", fontFamily: "var(--font-mono)", fontSize: 10 }}>{error}</div>}

      <div style={{ display: "flex", justifyContent: "center", gap: 8, flexWrap: "wrap", marginBottom: 12 }}>
        <button className="hbg-btn hbg-btn-primary" onClick={() => void playOrPause()} disabled={!currentTrack}>{isPlaying ? "⏸ PAUSAR CABINA" : "▶ INICIAR CABINA"}</button>
        <button className="hbg-btn hbg-btn-ghost" onClick={() => void skipToNext()} disabled={!nextCandidate || preparingRef.current}>⏭ TRANSICIÓN SIGUIENTE</button>
      </div>

      <div className="hbg-card" style={{ marginBottom: 10 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8, marginBottom: 10 }}>
          <span style={{ fontFamily: "var(--font-mono)", fontSize: 10, color: accent }}>AUTO DJ · MOTOR DE SESIÓN</span>
          <button className="hbg-btn hbg-btn-ghost" aria-pressed={props.autoDjEnabled} onClick={() => props.setAutoDjEnabled(!props.autoDjEnabled)} style={{ borderColor: props.autoDjEnabled ? accent : undefined, color: props.autoDjEnabled ? accent : undefined }}>{props.autoDjEnabled ? "AUTO DJ ACTIVO" : "ACTIVAR AUTO DJ"}</button>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <label style={{ fontFamily: "var(--font-mono)", fontSize: 10, color: "var(--text-muted)" }}>DURACIÓN DEL CROSSFADE: {Math.round(crossfadeMs / 1000)} s</label>
          <input aria-label="Duración del crossfade" type="range" min={3} max={12} step={1} value={crossfadeMs / 1000} onChange={(event) => setCrossfadeMs(Number(event.target.value) * 1000)} style={{ accentColor: accent, minWidth: 120, flex: 1, maxWidth: 220 }} />
        </div>
        <div style={{ marginTop: 8, fontFamily: "var(--font-mono)", fontSize: 10, color: "var(--text-secondary)" }}>Dirección musical fijada: {props.direction.goal || "biblioteca completa"} · siguiente candidata: {nextCandidate?.title ?? "sin coincidencia"}</div>
      </div>

      <div className="hbg-card" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 10 }}>
        <div>
          <div style={{ fontFamily: "var(--font-mono)", fontSize: 10, color: "var(--neon-pink)" }}>FIESTA PRO · PERFIL DE ESTA MISMA CABINA</div>
          <div style={{ fontFamily: "var(--font-mono)", fontSize: 9, color: "var(--text-muted)", marginTop: 4 }}>Ducking durante interacción de voz y recuperación gradual de volumen.</div>
        </div>
        <button className="hbg-btn hbg-btn-ghost" aria-pressed={props.partyMode} onClick={() => {
          const enabled = !props.partyMode;
          props.setPartyMode(enabled);
          if (enabled) props.setAutoDjEnabled(true);
        }} style={{ borderColor: props.partyMode ? "var(--neon-pink)" : undefined, color: props.partyMode ? "var(--neon-pink)" : undefined }}>{props.partyMode ? "FIESTA PRO ACTIVA" : "ACTIVAR FIESTA PRO"}</button>
      </div>
    </section>
  );
}
