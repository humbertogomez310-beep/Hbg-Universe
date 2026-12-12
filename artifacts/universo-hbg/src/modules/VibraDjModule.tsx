import { useCallback, useEffect, useRef, useState } from "react";
import { hbgCore } from "../core/hbgCore";
import { deleteTrackLyrics, formatDuration, getAudioBlob, getTrackLyrics, saveTrackLyrics, type TrackMeta } from "../core/vibraDB";
import { findActiveLyricIndex, parseLrcLyrics, type KaraokeLyricLine } from "./karaokeLyrics";
import {
  interpretMusicDirection,
  readMusicDirection,
  selectNextTrack,
  type MusicDirection,
} from "./musicDirector";
import { selectNextPlaybackId, selectPreviousPlaybackId } from "./vibraPlayback";
import { DJ_EQ_BANDS, shouldRecoverDjPlaybackError, VibraDjMixEngine } from "./vibraDjIndependentEngine";
import { canStartDjAnnouncement, createDjAnnouncement } from "./djVoice";

type DjRepeatMode = "off" | "all";

function readDjFlag(key: string): boolean {
  try { return localStorage.getItem(key) === "true"; } catch { return false; }
}

function readDjVolume(): number {
  try {
    const value = Number(localStorage.getItem("hbg_vibra_dj_volume"));
    return Number.isFinite(value) ? Math.max(0, Math.min(100, value)) : 80;
  } catch {
    return 80;
  }
}

function readDjEqualizer(): Record<string, number> {
  const defaults = Object.fromEntries(DJ_EQ_BANDS.map((band) => [band, 50]));
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem("hbg_vibra_equalizer_v1") ?? "null");
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return defaults;
    return Object.fromEntries(DJ_EQ_BANDS.map((band) => {
      const value = (parsed as Record<string, unknown>)[band];
      return [band, typeof value === "number" && Number.isFinite(value) ? Math.max(0, Math.min(100, value)) : 50];
    }));
  } catch {
    return defaults;
  }
}

function readDirection(): MusicDirection {
  try {
    return readMusicDirection(localStorage);
  } catch {
    return { goal: "", energy: "steady" };
  }
}

export function VibraDjModule({ tracks, active }: { tracks: TrackMeta[]; active: boolean }) {
  const [activeTrackId, setActiveTrackId] = useState<string | null>(null);
  const [preparedTrackId, setPreparedTrackId] = useState<string | null>(null);
  const [selectedNextId, setSelectedNextId] = useState("");
  const [queueIds, setQueueIds] = useState<string[]>([]);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(readDjVolume);
  const [fadeDurationMs, setFadeDurationMs] = useState(4_000);
  const [autoDjEnabled, setAutoDjEnabled] = useState(() => readDjFlag("hbg_vibra_auto_dj"));
  const [partyMode, setPartyMode] = useState(() => readDjFlag("hbg_vibra_party_mode"));
  const [partyModeEntitled, setPartyModeEntitled] = useState(false);
  const [djVoiceEnabled, setDjVoiceEnabled] = useState(() => readDjFlag("hbg_vibra_dj_voice"));
  const [shuffleEnabled, setShuffleEnabled] = useState(false);
  const [repeatMode, setRepeatMode] = useState<DjRepeatMode>("off");
  const [direction, setDirection] = useState<MusicDirection>(readDirection);
  const [eqValues, setEqValues] = useState<Record<string, number>>(readDjEqualizer);
  const [directionInput, setDirectionInput] = useState(() => readDirection().goal);
  const [status, setStatus] = useState("Motor DJ independiente sin inicializar");
  const [error, setError] = useState<string | null>(null);
  const [engineReady, setEngineReady] = useState(false);
  const [lyricLines, setLyricLines] = useState<KaraokeLyricLine[]>([]);
  const [lyricsStatus, setLyricsStatus] = useState("Importa una letra .LRC para activar el karaoke local.");
  const lyricsInputRef = useRef<HTMLInputElement>(null);
  const djVoiceEnabledRef = useRef(djVoiceEnabled);
  const speechGenerationRef = useRef(0);
  const speechActiveRef = useRef(false);
  const lastAnnouncedTrackRef = useRef<string | null>(null);
  const announcementSequenceRef = useRef(0);

  const engineRef = useRef<VibraDjMixEngine | null>(null);
  const contextRef = useRef<AudioContext | null>(null);
  const listenerCleanupRef = useRef<(() => void) | null>(null);
  const activeTrackRef = useRef<string | null>(null);
  const preparedTrackRef = useRef<string | null>(null);
  const queueIdsRef = useRef<string[]>([]);
  const tracksRef = useRef(tracks);
  const recentIdsRef = useRef<string[]>([]);
  const autoDjRef = useRef(false);
  const shuffleRef = useRef(false);
  const repeatRef = useRef<DjRepeatMode>("off");
  const directionRef = useRef(direction);
  const eqValuesRef = useRef(eqValues);
  const volumeRef = useRef(volume);
  const fadeDurationRef = useRef(fadeDurationMs);
  const voiceCaptureRef = useRef(false);
  const djPlaybackStartedRef = useRef(false);
  const djRecoveryInProgressRef = useRef(false);
  const djRecoveryGenerationRef = useRef(0);
  const preparingRef = useRef(false);
  const prepareGenerationRef = useRef(0);
  const transitionFromIdRef = useRef<string | null>(null);
  const transitionToIdRef = useRef<string | null>(null);
  const prepareNextRef = useRef<(id: string) => Promise<boolean>>(async () => false);
  const transitionRef = useRef<(id: string, durationMs: number) => Promise<boolean>>(async () => false);
  const loadTrackRef = useRef<(id: string, autoplay: boolean, recoveryGeneration?: number) => Promise<boolean>>(async () => false);
  const autoTickRef = useRef<(audio: HTMLAudioElement) => void>(() => undefined);
  const autoEndRef = useRef<() => void>(() => undefined);

  tracksRef.current = tracks;
  queueIdsRef.current = queueIds;
  activeTrackRef.current = activeTrackId;
  preparedTrackRef.current = preparedTrackId;
  autoDjRef.current = autoDjEnabled;
  shuffleRef.current = shuffleEnabled;
  repeatRef.current = repeatMode;
  directionRef.current = direction;
  eqValuesRef.current = eqValues;
  volumeRef.current = volume;
  fadeDurationRef.current = fadeDurationMs;
  djVoiceEnabledRef.current = djVoiceEnabled;

  const activeTrack = tracks.find((track) => track.id === activeTrackId) ?? null;
  const refreshPartyModeEntitlement = useCallback(async (): Promise<boolean> => {
    try {
      const response = await fetch("/api/authority/entitlements/me", {
        credentials: "include",
        cache: "no-store",
      });
      const body = await response.json().catch(() => null) as {
        entitlements?: Array<{ capability?: string }>;
      } | null;
      const granted = response.ok && Array.isArray(body?.entitlements) &&
        body.entitlements.some((item) => item.capability === "vibra.party_mode.pro");
      setPartyModeEntitled(granted);
      return granted;
    } catch {
      setPartyModeEntitled(false);
      return false;
    }
  }, []);

  const authorizePartyMode = useCallback(async (): Promise<void> => {
    let response: Response;
    try {
      response = await fetch("/api/vibra/party-mode/authorize", {
        method: "POST",
        credentials: "include",
        cache: "no-store",
      });
    } catch {
      setPartyModeEntitled(false);
      throw new Error("HBG Authority no está disponible. Modo Fiesta PRO requiere conexión y autorización en línea.");
    }
    const body = await response.json().catch(() => null) as {
      success?: boolean;
      error?: string;
    } | null;
    if (!response.ok || body?.success !== true) {
      setPartyModeEntitled(false);
      throw new Error(body?.error ?? "HBG Authority denegó Modo Fiesta PRO.");
    }
    setPartyModeEntitled(true);
  }, []);

  const preparedTrack = tracks.find((track) => track.id === preparedTrackId) ?? null;

  const applyMasterVolume = useCallback(() => {
    engineRef.current?.setMasterVolume(
      (volumeRef.current / 100) * (speechActiveRef.current ? 0.3 : 1),
    );
  }, []);

  const cancelDjRecovery = useCallback(() => {
    djRecoveryGenerationRef.current += 1;
    djRecoveryInProgressRef.current = false;
  }, []);

  const cancelDjVoice = useCallback(() => {
    // Speech Synthesis is shared with HBG VoiceCommandBar; never cancel its global queue.
    if (speechActiveRef.current) return;
    speechGenerationRef.current += 1;
    applyMasterVolume();
  }, [applyMasterVolume]);

  const speakDjAnnouncement = useCallback((track: TrackMeta): boolean => {
    if (
      !djVoiceEnabledRef.current ||
      typeof window === "undefined" ||
      !("speechSynthesis" in window) ||
      typeof SpeechSynthesisUtterance === "undefined" ||
      speechActiveRef.current ||
      !canStartDjAnnouncement(window.speechSynthesis.speaking, window.speechSynthesis.pending)
    ) {
      return false;
    }

    const message = createDjAnnouncement(
      { title: track.title, artist: track.artist },
      directionRef.current.energy,
      announcementSequenceRef.current++,
    );
    if (!message) return false;

    const generation = ++speechGenerationRef.current;
    try {
      const utterance = new SpeechSynthesisUtterance(message);
      utterance.lang = "es-MX";
      utterance.rate = 1.04;
      utterance.pitch = 1.06;
      const restoreMusic = () => {
        if (generation !== speechGenerationRef.current) return;
        speechActiveRef.current = false;
        applyMasterVolume();
      };
      utterance.onend = restoreMusic;
      utterance.onerror = restoreMusic;
      utterance.onpause = restoreMusic;
      utterance.onresume = () => {
        if (generation !== speechGenerationRef.current) return;
        speechActiveRef.current = true;
        applyMasterVolume();
      };
      speechActiveRef.current = true;
      applyMasterVolume();
      window.speechSynthesis.speak(utterance);
      return true;
    } catch {
      if (generation === speechGenerationRef.current) {
        speechActiveRef.current = false;
        applyMasterVolume();
      }
      return false;
    }
  }, [applyMasterVolume]);

  useEffect(() => {
    setQueueIds((current) => {
      const valid = current.filter((id) => tracks.some((track) => track.id === id));
      const added = tracks.map((track) => track.id).filter((id) => !valid.includes(id));
      return [...valid, ...added];
    });
    if (
      (!selectedNextId || selectedNextId === activeTrackId || !tracks.some((track) => track.id === selectedNextId)) &&
      tracks.length > 1
    ) {
      setSelectedNextId(tracks.find((track) => track.id !== activeTrackId)?.id ?? "");
    }
  }, [tracks, selectedNextId, activeTrackId]);

  useEffect(() => {
    let cancelled = false;
    setLyricLines([]);
    setLyricsStatus(activeTrackId ? "Buscando letra guardada…" : "Carga una canción para asociar su letra.");
    if (activeTrackId) {
      void getTrackLyrics(activeTrackId).then((source) => {
        if (cancelled) return;
        const parsed = source ? parseLrcLyrics(source) : [];
        setLyricLines(parsed);
        setLyricsStatus(parsed.length ? `Letra local lista · ${parsed.length} líneas` : "No hay letra guardada para esta canción.");
      }).catch(() => {
        if (!cancelled) setLyricsStatus("No se pudo leer la letra guardada en este dispositivo.");
      });
    }
    return () => { cancelled = true; };
  }, [activeTrackId]);

  useEffect(() => {
    try {
      localStorage.setItem("hbg_vibra_auto_dj", String(autoDjEnabled));
      localStorage.setItem("hbg_vibra_party_mode", String(partyMode));
      localStorage.setItem("hbg_vibra_dj_voice", String(djVoiceEnabled));
      localStorage.setItem("hbg_vibra_music_direction", JSON.stringify(direction));
      localStorage.setItem("hbg_vibra_dj_shuffle", String(shuffleEnabled));
      localStorage.setItem("hbg_vibra_dj_repeat", repeatMode);
      localStorage.setItem("hbg_vibra_equalizer_v1", JSON.stringify(eqValues));
    } catch {
      setStatus("Preferencias DJ solo disponibles durante esta sesión");
    }
  }, [autoDjEnabled, direction, djVoiceEnabled, eqValues, partyMode, repeatMode, shuffleEnabled]);

  useEffect(() => {
    if (!partyMode || !djVoiceEnabled || !activeTrack) {
      cancelDjVoice();
      lastAnnouncedTrackRef.current = null;
      return;
    }
    if (lastAnnouncedTrackRef.current === activeTrack.id) return;
    lastAnnouncedTrackRef.current = activeTrack.id;
    speakDjAnnouncement(activeTrack);
  }, [activeTrackId, partyMode, djVoiceEnabled, speakDjAnnouncement, cancelDjVoice]);

  const nextTrackId = useCallback((): string | null => {
    const available = tracksRef.current;
    if (autoDjRef.current) {
      return selectNextTrack(
        available,
        activeTrackRef.current,
        recentIdsRef.current,
        directionRef.current,
      )?.id ?? null;
    }
    return selectNextPlaybackId(
      queueIdsRef.current,
      activeTrackRef.current,
      shuffleRef.current,
      repeatRef.current,
      recentIdsRef.current,
    );
  }, []);

  const pauseNormalPlayer = useCallback(async (): Promise<boolean> => {
    const result = await hbgCore.dispatchAction("music.normal.pause");
    if (!result.success) {
      setError(result.error ?? "No se pudo pausar el reproductor normal.");
      return false;
    }
    return true;
  }, []);

  const ensureEngine = useCallback(async (): Promise<VibraDjMixEngine> => {
    if (engineRef.current) return engineRef.current;
    if (typeof window === "undefined" || typeof window.AudioContext !== "function") {
      throw new Error("Este navegador no ofrece Web Audio para ejecutar los dos decks de DJ.");
    }

    const context = new window.AudioContext();
    try {
      const engine = new VibraDjMixEngine(context);
      engine.setMasterVolume((volumeRef.current / 100) * (speechActiveRef.current ? 0.3 : 1));
      engine.setEqualizer(DJ_EQ_BANDS.map((band) => eqValuesRef.current[band] ?? 50));
      engine.setInteractionActive(voiceCaptureRef.current);

      const cleanups: Array<() => void> = [];
      for (const audio of engine.audioElements) {
        const onTimeUpdate = () => {
          if (audio !== engine.activeAudio) return;
          setCurrentTime(Number.isFinite(audio.currentTime) ? audio.currentTime : 0);
          setDuration(Number.isFinite(audio.duration) ? audio.duration : 0);
          autoTickRef.current(audio);
        };
        const onLoadedMetadata = () => {
          if (audio === engine.activeAudio) {
            setDuration(Number.isFinite(audio.duration) ? audio.duration : 0);
          }
        };
        const onPlay = () => {
          if (audio === engine.activeAudio) {
            djPlaybackStartedRef.current = true;
            setIsPlaying(true);
          }
        };
        const onPause = () => {
          if (audio === engine.activeAudio && !engine.isTransitioning) {
            djPlaybackStartedRef.current = false;
            setIsPlaying(false);
          }
        };
        const onEnded = () => {
          if (audio === engine.activeAudio && !engine.isTransitioning) {
            djPlaybackStartedRef.current = false;
            autoEndRef.current();
          }
        };
        const onError = () => {
          if (audio !== engine.activeAudio) return;
          const shouldRecover = shouldRecoverDjPlaybackError(
            djPlaybackStartedRef.current,
            audio.currentTime,
          );
          djPlaybackStartedRef.current = false;
          setIsPlaying(false);
          setError("El archivo no se pudo decodificar en el deck DJ. Comprueba el formato y el códec.");
          if (autoDjRef.current && shouldRecover) {
            setStatus("Auto DJ intenta recuperar la sesión tras un error de audio…");
            autoEndRef.current();
          }
        };
        audio.addEventListener("timeupdate", onTimeUpdate);
        audio.addEventListener("loadedmetadata", onLoadedMetadata);
        audio.addEventListener("play", onPlay);
        audio.addEventListener("pause", onPause);
        audio.addEventListener("ended", onEnded);
        audio.addEventListener("error", onError);
        cleanups.push(() => {
          audio.removeEventListener("timeupdate", onTimeUpdate);
          audio.removeEventListener("loadedmetadata", onLoadedMetadata);
          audio.removeEventListener("play", onPlay);
          audio.removeEventListener("pause", onPause);
          audio.removeEventListener("ended", onEnded);
          audio.removeEventListener("error", onError);
        });
      }

      contextRef.current = context;
      engineRef.current = engine;
      listenerCleanupRef.current = () => cleanups.forEach((cleanup) => cleanup());
      setEngineReady(true);
      setStatus("Deck A y Deck B listos · salida DJ independiente");
      return engine;
    } catch (cause) {
      await context.close().catch(() => undefined);
      throw cause;
    }
  }, []);

  const prepareNext = useCallback(async (id: string): Promise<boolean> => {
    const engine = engineRef.current;
    if (!engine || !id || engine.isTransitioning) return false;
    if (preparedTrackRef.current === id) return true;
    if (preparingRef.current) return false;

    const generation = ++prepareGenerationRef.current;
    const sourceTrackId = activeTrackRef.current;
    preparingRef.current = true;
    setError(null);
    setStatus("Preparando Deck " + engine.incomingDeck + "…");
    try {
      const blob = await getAudioBlob(id);
      if (!blob) throw new Error("El archivo no existe en la biblioteca local.");
      if (generation !== prepareGenerationRef.current || sourceTrackId !== activeTrackRef.current) return false;
      const loaded = await engine.prepareNext(blob);
      if (!loaded) throw new Error("El segundo deck no pudo leer o decodificar el archivo.");
      if (generation !== prepareGenerationRef.current || sourceTrackId !== activeTrackRef.current) {
        engine.clearPreparedNext();
        return false;
      }
      preparedTrackRef.current = id;
      setPreparedTrackId(id);
      const track = tracksRef.current.find((item) => item.id === id);
      setStatus("Deck " + engine.incomingDeck + " preparado · " + (track?.title ?? "siguiente canción"));
      return true;
    } catch (cause) {
      if (generation === prepareGenerationRef.current) {
        preparedTrackRef.current = null;
        setPreparedTrackId(null);
        setError(cause instanceof Error ? cause.message : "No se pudo preparar el deck entrante.");
        setStatus("El deck activo continúa sin cambios");
      }
      return false;
    } finally {
      if (generation === prepareGenerationRef.current) preparingRef.current = false;
    }
  }, []);

  const transitionTo = useCallback(async (id: string, requestedDurationMs: number): Promise<boolean> => {
    const engine = engineRef.current;
    if (!engine || !id || engine.isTransitioning) return false;
    if (preparedTrackRef.current !== id) {
      const ready = await prepareNextRef.current(id);
      if (!ready) return false;
    }
    transitionFromIdRef.current = activeTrackRef.current;
    transitionToIdRef.current = id;
    const started = await engine.crossfadeToNext(requestedDurationMs);
    if (!started) {
      transitionFromIdRef.current = null;
      transitionToIdRef.current = null;
      setError("No se pudo iniciar el fundido. El deck activo conserva la reproducción.");
      return false;
    }
    activeTrackRef.current = id;
    djPlaybackStartedRef.current = true;
    preparedTrackRef.current = null;
    hbgCore.setContext("music.playbackOwner", "dj");
    setActiveTrackId(id);
    setPreparedTrackId(null);
    recentIdsRef.current = [id, ...recentIdsRef.current.filter((item) => item !== id)].slice(0, 30);
    setCurrentTime(engine.activeAudio.currentTime || 0);
    setDuration(Number.isFinite(engine.activeAudio.duration) ? engine.activeAudio.duration : 0);
    setIsPlaying(true);
    setStatus("Transición en curso · " + (tracksRef.current.find((track) => track.id === id)?.title ?? "siguiente pista"));
    return true;
  }, [prepareNext]);

  const loadTrack = useCallback(async (id: string, autoplay: boolean, recoveryGeneration?: number): Promise<boolean> => {
    const recoveryIsCurrent = () => recoveryGeneration === undefined || recoveryGeneration === djRecoveryGenerationRef.current;
    if (recoveryGeneration === undefined) cancelDjRecovery();
    if (!recoveryIsCurrent()) return false;
    const track = tracksRef.current.find((item) => item.id === id);
    if (!track) {
      setError("La canción seleccionada ya no está en la biblioteca.");
      return false;
    }
    const generation = ++prepareGenerationRef.current;
    preparingRef.current = false;
    preparedTrackRef.current = null;
    setPreparedTrackId(null);
    setError(null);
    setStatus("Preparando motor DJ · " + track.title);
    let engine: VibraDjMixEngine | null = null;
    try {
      engine = await ensureEngine();
      if (generation !== prepareGenerationRef.current || !recoveryIsCurrent()) return false;
      engine.cancelTransition(false);
      engine.clearPreparedNext();
      setStatus("Cargando Deck " + engine.activeDeck + " · " + track.title);
      const blob = await getAudioBlob(id);
      if (!blob) throw new Error("No se encontró el archivo de audio en IndexedDB.");
      if (generation !== prepareGenerationRef.current || !recoveryIsCurrent()) return false;
      const loaded = await engine.loadActive(blob);
      if (!loaded) throw new Error("No se pudo preparar el archivo en el deck DJ. El deck anterior se conserva si ya había una pista cargada.");
      if (generation !== prepareGenerationRef.current || !recoveryIsCurrent()) return false;
      activeTrackRef.current = id;
      djPlaybackStartedRef.current = false;
      setActiveTrackId(id);
      setCurrentTime(0);
      setDuration(Number.isFinite(engine.activeAudio.duration) ? engine.activeAudio.duration : track.duration);
      recentIdsRef.current = [id, ...recentIdsRef.current.filter((item) => item !== id)].slice(0, 30);
      if (autoplay) {
        const paused = await pauseNormalPlayer();
        if (!paused || !recoveryIsCurrent()) return false;
        await contextRef.current?.resume();
        if (!recoveryIsCurrent()) return false;
        await engine.activeAudio.play();
        if (!recoveryIsCurrent()) {
          if (generation === prepareGenerationRef.current) engine.activeAudio.pause();
          return false;
        }
        djPlaybackStartedRef.current = true;
        setIsPlaying(true);
        hbgCore.setContext("music.playbackOwner", "dj");
        setStatus("Reproduciendo en Deck " + engine.activeDeck);
      } else {
        setIsPlaying(false);
        setStatus("Canción cargada en Deck " + engine.activeDeck);
      }
      return true;
    } catch (cause) {
      if (generation === prepareGenerationRef.current) {
        setIsPlaying(engine?.activeAudio.paused === false);
        setError(cause instanceof Error ? cause.message : "Error al cargar la canción en el deck.");
        setStatus("La reproducción DJ no pudo preparar el archivo");
      }
      return false;
    }
  }, [cancelDjRecovery, ensureEngine, pauseNormalPlayer]);

  prepareNextRef.current = prepareNext;
  transitionRef.current = transitionTo;
  loadTrackRef.current = loadTrack;

  const autoTick = useCallback((audio: HTMLAudioElement) => {
    const engine = engineRef.current;
    if (!engine || !autoDjRef.current || engine.isTransitioning || audio !== engine.activeAudio) return;
    if (!Number.isFinite(audio.duration) || audio.duration <= 0) return;
    const remainingMs = Math.max(0, (audio.duration - audio.currentTime) * 1000);
    const nextId = nextTrackId();
    if (!nextId) return;

    if (remainingMs <= 20_000 && preparedTrackRef.current !== nextId && !preparingRef.current) {
      void prepareNextRef.current(nextId);
    }
    if (
      remainingMs <= fadeDurationRef.current &&
      preparedTrackRef.current === nextId &&
      !engine.isTransitioning
    ) {
      void transitionRef.current(nextId, Math.min(fadeDurationRef.current, Math.max(500, Math.floor(remainingMs))));
    }
  }, [nextTrackId]);
  autoTickRef.current = autoTick;

  const autoEnd = useCallback(() => {
    if (djRecoveryInProgressRef.current) return;
    const recoveryGeneration = ++djRecoveryGenerationRef.current;
    djRecoveryInProgressRef.current = true;
    if (!autoDjRef.current) {
      if (recoveryGeneration === djRecoveryGenerationRef.current) djRecoveryInProgressRef.current = false;
      setIsPlaying(false);
      if (hbgCore.getContext<string>("music.playbackOwner") === "dj") hbgCore.setContext("music.playbackOwner", null);
      setStatus("Deck terminado · prepara otra canción para continuar");
      return;
    }
    const nextId = nextTrackId();
    if (!nextId) {
      if (recoveryGeneration === djRecoveryGenerationRef.current) djRecoveryInProgressRef.current = false;
      setIsPlaying(false);
      if (hbgCore.getContext<string>("music.playbackOwner") === "dj") hbgCore.setContext("music.playbackOwner", null);
      setStatus("Auto DJ terminó: no hay más canciones disponibles");
      return;
    }
    void (async () => {
      try {
        const ready = await prepareNextRef.current(nextId);
        if (recoveryGeneration !== djRecoveryGenerationRef.current) return;
        if (ready) {
          const started = await transitionRef.current(nextId, 500);
          if (recoveryGeneration !== djRecoveryGenerationRef.current) return;
          if (started) return;
        }
        const recovered = await loadTrackRef.current(nextId, true, recoveryGeneration);
        if (recoveryGeneration !== djRecoveryGenerationRef.current) return;
        if (recovered) setStatus("Continuidad recuperada sin fundido");
      } finally {
        if (recoveryGeneration === djRecoveryGenerationRef.current) djRecoveryInProgressRef.current = false;
      }
    })();
  }, [nextTrackId]);
  autoEndRef.current = autoEnd;

  const play = useCallback(async (): Promise<boolean> => {
    cancelDjRecovery();
    prepareGenerationRef.current += 1;
    preparingRef.current = false;
    try {
      let engine = engineRef.current;
      if (!activeTrackRef.current) {
        const first = tracksRef.current[0];
        if (!first) {
          setError("La biblioteca está vacía. Importa música desde el reproductor normal.");
          return false;
        }
        if (!(await loadTrack(first.id, false))) return false;
        engine = engineRef.current;
      }
      if (!engine) return false;
      if (!(await pauseNormalPlayer())) return false;
      await contextRef.current?.resume();
      await engine.activeAudio.play();
      djPlaybackStartedRef.current = true;
      setIsPlaying(true);
      hbgCore.setContext("music.playbackOwner", "dj");
      setError(null);
      setStatus("Reproduciendo en Deck " + engine.activeDeck);
      return true;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo iniciar el deck DJ.");
      return false;
    }
  }, [cancelDjRecovery, loadTrack, pauseNormalPlayer]);

  const pause = useCallback(() => {
    cancelDjRecovery();
    const engine = engineRef.current;
    if (!engine) return;
    if (engine.isTransitioning) {
      engine.cancelTransition(false);
      const restoredId = transitionFromIdRef.current;
      if (restoredId) {
        activeTrackRef.current = restoredId;
        setActiveTrackId(restoredId);
      }
      transitionFromIdRef.current = null;
      transitionToIdRef.current = null;
      preparedTrackRef.current = null;
      setPreparedTrackId(null);
    }
    cancelDjVoice();
    djPlaybackStartedRef.current = false;
    engine.pauseAll();
    setIsPlaying(false);
    // Keep DJ as the selected owner while paused so global voice "play" resumes DJ, not the normal player.
    setStatus("Reproducción DJ pausada");
  }, [cancelDjRecovery, cancelDjVoice]);

  const stop = useCallback(() => {
    cancelDjRecovery();
    const engine = engineRef.current;
    if (!engine) return;
    if (engine.isTransitioning) engine.cancelTransition(false);
    cancelDjVoice();
    djPlaybackStartedRef.current = false;
    engine.pauseAll();
    try { engine.activeAudio.currentTime = 0; } catch { /* metadata may not be ready */ }
    setCurrentTime(0);
    setIsPlaying(false);
    if (hbgCore.getContext<string>("music.playbackOwner") === "dj") hbgCore.setContext("music.playbackOwner", null);
    transitionFromIdRef.current = null;
    transitionToIdRef.current = null;
    setStatus("Deck DJ detenido");
  }, [cancelDjRecovery, cancelDjVoice]);

  const prepareSelectedNext = useCallback(async () => {
    cancelDjRecovery();
    const id = selectedNextId || nextTrackId();
    if (!id) {
      setError("Selecciona una canción para preparar el Deck B.");
      return;
    }
    if (!engineRef.current && activeTrackRef.current) await ensureEngine();
    if (!engineRef.current) {
      setError("Carga primero una canción en Deck A.");
      return;
    }
    if (id === activeTrackRef.current) {
      setError("Deck A y Deck B no pueden preparar la misma canción.");
      return;
    }
    await prepareNextRef.current(id);
  }, [cancelDjRecovery, ensureEngine, nextTrackId, selectedNextId]);

  const crossfade = useCallback(async () => {
    cancelDjRecovery();
    const id = preparedTrackRef.current ?? selectedNextId ?? nextTrackId();
    if (!id) {
      setError("No hay una siguiente canción para mezclar.");
      return;
    }
    if (!engineRef.current?.activeAudio.src) {
      setError("Carga primero una canción en Deck A.");
      return;
    }
    if (!(await pauseNormalPlayer())) return;
    const started = await transitionRef.current(id, fadeDurationRef.current);
    if (started) setError(null);
  }, [cancelDjRecovery, nextTrackId, pauseNormalPlayer, selectedNextId]);

  const next = useCallback(async (): Promise<boolean> => {
    cancelDjRecovery();
    const id = selectedNextId || nextTrackId();
    if (!id) {
      setError("No hay una siguiente canción en la cola DJ.");
      return false;
    }
    if (!(await pauseNormalPlayer())) return false;
    if (preparedTrackRef.current !== id) {
      const ready = await prepareNextRef.current(id);
      if (!ready) return false;
    }
    return transitionRef.current(id, 1_500);
  }, [cancelDjRecovery, nextTrackId, pauseNormalPlayer, selectedNextId]);

  const toggleAutoDj = useCallback(async (): Promise<boolean> => {
    const enabled = !autoDjRef.current;
    if (!enabled) {
      cancelDjRecovery();
      autoDjRef.current = false;
      setAutoDjEnabled(false);
      if (partyMode) setPartyMode(false);
      setStatus("Auto DJ desactivado · los decks siguen bajo control manual");
      return true;
    }

    autoDjRef.current = true;
    setAutoDjEnabled(true);
    setStatus("Auto DJ activado · preparando la siguiente pista");
    let started = true;
    if (!activeTrackRef.current && tracksRef.current[0]) {
      started = await loadTrackRef.current(tracksRef.current[0].id, true);
    } else if (engineRef.current?.activeAudio.paused) {
      started = await play();
    }

    if (!started) {
      autoDjRef.current = false;
      setAutoDjEnabled(false);
      if (partyMode) setPartyMode(false);
      setStatus("Auto DJ no pudo iniciar · revisa el estado del motor DJ");
      return false;
    }
    return true;
  }, [cancelDjRecovery, partyMode, play]);

  const setPartyModeEnabled = useCallback(async (enabled: boolean): Promise<boolean> => {
    if (!enabled) {
      cancelDjRecovery();
      setPartyMode(false);
      cancelDjVoice();
      lastAnnouncedTrackRef.current = null;
      autoDjRef.current = false;
      setAutoDjEnabled(false);
      setStatus("Modo Fiesta desactivado · DJ manual disponible");
      return true;
    }

    const firstTrack = tracksRef.current[0];
    if (!activeTrackRef.current && !firstTrack) {
      setError("Importa música antes de activar Modo Fiesta.");
      return false;
    }

    const nextDirection = { ...directionRef.current, energy: "up" as const };
    directionRef.current = nextDirection;
    setDirection(nextDirection);
    setDirectionInput(nextDirection.goal);
    setPartyMode(true);
    autoDjRef.current = true;
    setAutoDjEnabled(true);
    setStatus("Modo Fiesta PRO activado · iniciando DJ VIBRA");

    const started = !activeTrackRef.current && firstTrack
      ? await loadTrackRef.current(firstTrack.id, true)
      : engineRef.current?.activeAudio.paused
        ? await play()
        : true;

    if (!started) {
      setPartyMode(false);
      autoDjRef.current = false;
      setAutoDjEnabled(false);
      return false;
    }
    return true;
  }, [cancelDjRecovery, cancelDjVoice, play]);


  const dispatchPartyModeToggle = useCallback(async () => {
    const result = await hbgCore.dispatchAction("music.dj.party", { enabled: !partyMode });
    if (!result.success) {
      setError(result.error ?? "HBG Core no pudo ejecutar Modo Fiesta PRO.");
      setStatus(result.code === "CAPABILITY_NOT_AUTHORIZED"
        ? "Modo Fiesta bloqueado por HBG Authority"
        : "No se pudo ejecutar Modo Fiesta");
    }
  }, [partyMode]);

  useEffect(() => {
    let cancelled = false;
    const verifyEntitlement = async () => {
      if (partyMode) {
        try {
          await authorizePartyMode();
        } catch (cause) {
          if (cancelled) return;
          setError(cause instanceof Error ? cause.message : "La concesión PRO dejó de estar vigente.");
          setStatus("Modo Fiesta detenido · autorización no vigente");
          await setPartyModeEnabled(false);
        }
      } else {
        await refreshPartyModeEntitlement();
      }
    };
    void verifyEntitlement();
    const interval = window.setInterval(() => { void verifyEntitlement(); }, 60_000);
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") void verifyEntitlement();
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [authorizePartyMode, partyMode, refreshPartyModeEntitlement, setPartyModeEnabled]);

  const applyDirection = useCallback(() => {
    const nextDirection = interpretMusicDirection(directionInput, directionRef.current);
    if (!nextDirection) {
      setError("Indica un artista, canción o estilo para orientar Auto DJ.");
      return;
    }
    directionRef.current = nextDirection;
    setDirection(nextDirection);
    setError(null);
    setStatus("Dirección musical actualizada");
  }, [directionInput]);

  const setDjVolume = (value: number) => {
    const safe = Math.max(0, Math.min(100, value));
    volumeRef.current = safe;
    setVolume(safe);
    applyMasterVolume();
    try { localStorage.setItem("hbg_vibra_dj_volume", String(safe)); } catch { /* storage is optional */ }
  };

  useEffect(() => {
    const unregister = [
      hbgCore.registerAction("music.dj.pause", () => {
        pause();
        return { success: true, data: { isPlaying: false, owner: "dj" } };
      }),
      hbgCore.registerAction("music.dj.stop", () => {
        stop();
        return { success: true, data: { stopped: true, owner: null } };
      }),
      hbgCore.registerAction("music.dj.play", async () => {
        const started = await play();
        return started ? { success: true, data: { isPlaying: true, owner: "dj" } } : { success: false, error: "No se pudo iniciar Auto DJ." };
      }),
      hbgCore.registerAction("music.dj.playTrack", async (payload) => {
        const id = typeof payload?.id === "string" ? payload.id : "";
        if (!id || !tracksRef.current.some((track) => track.id === id)) {
          return { success: false, error: "La canción solicitada no existe en la biblioteca DJ." };
        }
        const started = await loadTrackRef.current(id, true);
        return started ? { success: true, data: { trackId: id, owner: "dj" } } : { success: false, error: "No se pudo cargar la canción en el motor DJ." };
      }),
      hbgCore.registerAction("music.dj.next", async () => {
        const started = await next();
        return started ? { success: true } : { success: false, error: "No se pudo iniciar la siguiente pista DJ." };
      }),
      hbgCore.registerAction("music.dj.previous", async () => {
        const previousId = selectPreviousPlaybackId(
          queueIdsRef.current,
          activeTrackRef.current,
          shuffleRef.current,
          repeatRef.current,
          recentIdsRef.current,
        );
        if (!previousId) return { success: false, error: "No hay una pista anterior en la cola DJ." };
        const started = await loadTrackRef.current(previousId, true);
        return started ? { success: true, data: { trackId: previousId } } : { success: false, error: "No se pudo cargar la pista anterior." };
      }),
      hbgCore.registerAction("music.dj.volume", (payload) => {
        if (payload?.volume === undefined || payload?.volume === null) {
          return { success: true, data: { volume: volumeRef.current } };
        }
        const requested = Number(payload.volume);
        if (!Number.isFinite(requested) || requested < 0 || requested > 100) {
          return { success: false, error: "El volumen DJ debe estar entre 0 y 100." };
        }
        const safe = Math.round(requested);
        volumeRef.current = safe;
        setVolume(safe);
        applyMasterVolume();
        return { success: true, data: { volume: safe } };
      }),
      hbgCore.registerAction("music.dj.shuffle", (payload) => {
        if (typeof payload?.enabled !== "boolean") return { success: false, error: "El estado aleatorio DJ no es válido." };
        shuffleRef.current = payload.enabled;
        setShuffleEnabled(payload.enabled);
        return { success: true, data: { enabled: payload.enabled } };
      }),
      hbgCore.registerAction("music.dj.repeat", (payload) => {
        if (payload?.mode !== "off" && payload?.mode !== "all") return { success: false, error: "El modo de repetición DJ no es válido." };
        repeatRef.current = payload.mode;
        setRepeatMode(payload.mode);
        return { success: true, data: { mode: payload.mode } };
      }),
      hbgCore.registerAction("music.dj.voiceCapture", (payload) => {
        if (typeof payload?.active !== "boolean") {
          return { success: false, error: "El estado de captura de voz DJ no es válido." };
        }
        voiceCaptureRef.current = payload.active;
        engineRef.current?.setInteractionActive(payload.active);
        return { success: true, data: { active: payload.active, duckingApplied: Boolean(engineRef.current) } };
      }),
      hbgCore.registerAction("music.dj.autoDj", async (payload) => {
        if (typeof payload?.enabled !== "boolean") {
          return { success: false, error: "Indica si Auto DJ debe activarse o desactivarse." };
        }
        if (payload.enabled !== autoDjRef.current) {
          const changed = await toggleAutoDj();
          if (!changed) {
            return { success: false, error: "No se pudo cambiar Auto DJ porque el motor no pudo iniciar la reproducción." };
          }
        } else if (payload.enabled && (!engineRef.current || engineRef.current.activeAudio.paused)) {
          const started = await play();
          if (!started) return { success: false, error: "Auto DJ está habilitado, pero no pudo reanudar el motor independiente." };
        } else if (!payload.enabled && partyMode) {
          setPartyMode(false);
        }
        return { success: true, data: { enabled: autoDjRef.current, isolatedEngine: true, owner: "dj" } };
      }),
      hbgCore.registerAction("music.dj.party", async (payload) => {
        if (typeof payload?.enabled !== "boolean") {
          return { success: false, error: "Indica si Modo Fiesta PRO debe activarse o desactivarse." };
        }
        const success = await setPartyModeEnabled(payload.enabled);
        return success
          ? { success: true, data: { enabled: payload.enabled, autoDj: payload.enabled } }
          : { success: false, error: "No se pudo iniciar Modo Fiesta. Revisa la biblioteca y el estado del motor DJ." };
      }),
      hbgCore.registerAction("music.dj.direct", async (payload) => {
        const text = String(payload?.text ?? payload?.goal ?? "").trim();
        const nextDirection = interpretMusicDirection(text, directionRef.current);
        if (!nextDirection) return { success: false, error: "No entendí la dirección musical solicitada." };
        directionRef.current = nextDirection;
        setDirection(nextDirection);
        setDirectionInput(nextDirection.goal);
        const started = autoDjRef.current
          ? (!engineRef.current || engineRef.current.activeAudio.paused ? await play() : true)
          : await toggleAutoDj();
        if (!started) return { success: false, error: "La dirección se guardó, pero Auto DJ no pudo iniciar la sesión." };
        hbgCore.setContext("music.playbackOwner", "dj");
        hbgCore.setContext("music.session", { active: true, goal: nextDirection.goal, startedAt: Date.now(), owner: "dj" });
        return { success: true, data: { ...nextDirection, autoDj: true, owner: "dj" } };
      }),
    ];
    return () => unregister.forEach((unregisterAction) => unregisterAction());
  }, [pause, setPartyModeEnabled, toggleAutoDj, partyMode]);

  useEffect(() => {
    return () => {
      listenerCleanupRef.current?.();
      listenerCleanupRef.current = null;
      cancelDjVoice();
      engineRef.current?.destroy();
      engineRef.current = null;
      const context = contextRef.current;
      contextRef.current = null;
      if (context && context.state !== "closed") void context.close().catch(() => undefined);
    };
  }, [cancelDjVoice]);

  useEffect(() => {
    engineRef.current?.setEqualizer(DJ_EQ_BANDS.map((band) => eqValues[band] ?? 50));
  }, [eqValues]);

  const resetEqualizer = () => {
    const flat = Object.fromEntries(DJ_EQ_BANDS.map((band) => [band, 50]));
    setEqValues(flat);
  };

  const progress = duration > 0 ? Math.max(0, Math.min(100, (currentTime / duration) * 100)) : 0;

  return (
    <div style={{ display: active ? "block" : "none" }} aria-hidden={!active}>
      <div className="section-title">// AUTO DJ · MOTOR Y REPRODUCTORES INDEPENDIENTES</div>
      <div className="hbg-grid hbg-grid-2" style={{ gap: 10, marginBottom: 12 }}>
        <div className="hbg-card hbg-card-accent" style={{ "--card-color": "var(--neon-cyan)" } as React.CSSProperties}>
          <div className="card-label">DECK A · ACTIVO</div>
          <div style={{ fontFamily: "var(--font-display)", fontSize: 13, color: "var(--neon-cyan)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            {activeTrack?.title ?? "Sin canción cargada"}
          </div>
          <div style={{ fontFamily: "var(--font-mono)", fontSize: 10, color: "var(--text-muted)", marginTop: 4 }}>
            {activeTrack?.artist ?? "Selecciona una canción para iniciar"} · {engineReady ? (isPlaying ? "REPRODUCIENDO" : "PREPARADO") : "MOTOR INACTIVO"}
          </div>
        </div>
        <div className="hbg-card hbg-card-accent" style={{ "--card-color": "var(--neon-purple)" } as React.CSSProperties}>
          <div className="card-label">DECK B · ENTRANTE</div>
          <div style={{ fontFamily: "var(--font-display)", fontSize: 13, color: "var(--neon-purple)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            {preparedTrack?.title ?? "Sin preparar"}
          </div>
          <div style={{ fontFamily: "var(--font-mono)", fontSize: 10, color: "var(--text-muted)", marginTop: 4 }}>
            {preparedTrack?.artist ?? "Elige la siguiente canción"} · {preparedTrack ? "LISTO PARA FUNDIR" : "EN ESPERA"}
          </div>
        </div>
      </div>

      <div className="hbg-card" style={{ marginBottom: 12 }}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "center", flexWrap: "wrap", marginBottom: 10 }}>
          <strong style={{ fontFamily: "var(--font-display)", fontSize: 12 }}>CONSOLA DJ</strong>
          <span style={{ fontFamily: "var(--font-mono)", fontSize: 10, color: "var(--text-muted)" }}>
            {formatDuration(currentTime)} / {formatDuration(duration)}
          </span>
        </div>
        <input aria-label="Progreso del Deck activo" type="range" min={0} max={100} value={progress} readOnly style={{ width: "100%", accentColor: "var(--neon-cyan)" }} />
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 12 }}>
          <button className="hbg-btn hbg-btn-primary" onClick={() => { const id = activeTrackId ?? tracks[0]?.id; if (id) void loadTrack(id, false); }} disabled={!tracks.length}>CARGAR A</button>
          <button className="hbg-btn hbg-btn-primary" onClick={() => void play()} disabled={!tracks.length}>▶ PLAY</button>
          <button className="hbg-btn hbg-btn-ghost" onClick={pause} disabled={!engineReady}>Ⅱ PAUSA</button>
          <button className="hbg-btn hbg-btn-ghost" onClick={stop} disabled={!engineReady}>■ STOP</button>
          <button className="hbg-btn hbg-btn-ghost" onClick={() => void prepareSelectedNext()} disabled={!tracks.length || !activeTrackId}>PREPARAR B</button>
          <button className="hbg-btn hbg-btn-ghost" onClick={() => void crossfade()} disabled={!preparedTrackId && !selectedNextId}>CROSSFADE</button>
          <button className="hbg-btn hbg-btn-ghost" onClick={() => void next()} disabled={!tracks.length}>SIGUIENTE</button>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 12, marginTop: 14 }}>
          <label style={{ display: "grid", gap: 5, fontFamily: "var(--font-mono)", fontSize: 10, color: "var(--text-muted)" }}>
            PREPARAR SIGUIENTE
            <select className="hbg-input" value={selectedNextId} onChange={(event) => setSelectedNextId(event.target.value)}>
              <option value="">Selección automática de cola</option>
              {tracks.filter((track) => track.id !== activeTrackId).map((track) => (
                <option key={track.id} value={track.id}>{track.title} · {track.artist}</option>
              ))}
            </select>
          </label>
          <label style={{ display: "grid", gap: 5, fontFamily: "var(--font-mono)", fontSize: 10, color: "var(--text-muted)" }}>
            DURACIÓN DEL CROSSFADE · {fadeDurationMs / 1000}s
            <input type="range" min={500} max={8000} step={500} value={fadeDurationMs} onChange={(event) => setFadeDurationMs(Number(event.target.value))} />
          </label>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 12, marginTop: 10 }}>
          <label style={{ display: "grid", gap: 5, fontFamily: "var(--font-mono)", fontSize: 10, color: "var(--text-muted)" }}>
            VOLUMEN DJ · {volume}%
            <input aria-label="Volumen del motor DJ" type="range" min={0} max={100} value={volume} onChange={(event) => setDjVolume(Number(event.target.value))} />
          </label>
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
            <button className="hbg-btn hbg-btn-ghost" aria-pressed={shuffleEnabled} onClick={() => setShuffleEnabled((value) => !value)}>ALEATORIO {shuffleEnabled ? "ON" : "OFF"}</button>
            <button className="hbg-btn hbg-btn-ghost" aria-pressed={repeatMode === "all"} onClick={() => setRepeatMode((value) => value === "all" ? "off" : "all")}>REPETIR COLA {repeatMode === "all" ? "ON" : "OFF"}</button>
            <button className="hbg-btn hbg-btn-primary" aria-pressed={autoDjEnabled} onClick={() => void toggleAutoDj()}>AUTO DJ {autoDjEnabled ? "ACTIVO" : "INACTIVO"}</button>
            <button className="hbg-btn hbg-btn-ghost" aria-pressed={partyMode} disabled={!partyMode && !partyModeEntitled} onClick={() => void dispatchPartyModeToggle()}>FIESTA PRO {partyMode ? "ACTIVA" : "INACTIVA"}</button>
            <span role="status" aria-live="polite" style={{ fontFamily: "var(--font-mono)", fontSize: 9, color: partyModeEntitled ? "var(--neon-cyan)" : "var(--text-muted)" }}>{partyMode ? "AUTORIZACIÓN VIGILADA" : partyModeEntitled ? "PRO CONCEDIDO" : "PRO SIN CONCESIÓN"}</span>
            <button
              className="hbg-btn hbg-btn-ghost"
              aria-pressed={djVoiceEnabled}
              disabled={!(typeof window !== "undefined" && "speechSynthesis" in window && typeof SpeechSynthesisUtterance !== "undefined")}
              onClick={() => {
                const enabled = !djVoiceEnabledRef.current;
                djVoiceEnabledRef.current = enabled;
                setDjVoiceEnabled(enabled);
                if (!enabled) cancelDjVoice();
              }}
            >
              VOZ DJ {typeof window !== "undefined" && "speechSynthesis" in window ? (djVoiceEnabled ? "ON" : "OFF") : "NO DISPONIBLE"}
            </button>
          </div>
        </div>
      </div>

      <div className="hbg-card" style={{ marginBottom: 12 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, marginBottom: 10 }}>
          <div className="section-title" style={{ marginBottom: 0 }}>// EQ PRO · SOLO DECKS DJ</div>
          <button className="hbg-btn hbg-btn-ghost" style={{ fontSize: 9 }} onClick={resetEqualizer}>RESET FLAT</button>
        </div>
        <div className="hbg-grid hbg-grid-2" style={{ gap: 10 }}>
          {DJ_EQ_BANDS.map((band) => {
            const value = eqValues[band] ?? 50;
            const decibels = ((value - 50) / 50 * 12).toFixed(1);
            return (
              <label key={band} style={{ display: "grid", gridTemplateColumns: "42px 1fr 48px", gap: 8, alignItems: "center", fontFamily: "var(--font-mono)", fontSize: 9, color: "var(--text-muted)" }}>
                <span>{band}</span>
                <input aria-label={`EQ DJ ${band}`} type="range" min={0} max={100} value={value} onChange={(event) => setEqValues((current) => ({ ...current, [band]: Number(event.target.value) }))} />
                <span style={{ textAlign: "right", color: value === 50 ? "var(--text-muted)" : "var(--neon-cyan)" }}>{Number(decibels) > 0 ? "+" : ""}{decibels} dB</span>
              </label>
            );
          })}
        </div>
      </div>

      <div className="hbg-card" style={{ marginBottom: 12 }}>
        <div className="section-title">// DIRECCIÓN MUSICAL · SOLO AUTO DJ</div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <input className="hbg-input" aria-label="Dirección musical Auto DJ" style={{ flex: "1 1 220px" }} value={directionInput} onChange={(event) => setDirectionInput(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") applyDirection(); }} placeholder="Artista, canción o estilo…" />
          <button className="hbg-btn hbg-btn-ghost" onClick={applyDirection}>APLICAR</button>
        </div>
        <div style={{ fontFamily: "var(--font-mono)", fontSize: 10, color: "var(--text-muted)", marginTop: 7 }}>
          {direction.goal ? "Objetivo: " + direction.goal : "Sin filtro musical"} · {direction.energy === "up" ? "energía alta" : "energía estable"}
        </div>
      </div>

      {partyMode && (
        <section className="hbg-card" aria-label="Karaoke local sincronizado" style={{ marginBottom: 12 }}>
          <div className="section-title">// KARAOKE · MODO FIESTA PRO</div>
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", marginBottom: 10 }}>
            <button className="hbg-btn hbg-btn-primary" onClick={() => lyricsInputRef.current?.click()} disabled={!activeTrackId}>
              IMPORTAR LETRA .LRC
            </button>
            <button className="hbg-btn hbg-btn-ghost" onClick={() => {
              if (!activeTrackId) return;
              void deleteTrackLyrics(activeTrackId).then(() => {
                setLyricLines([]);
                setLyricsStatus("Letra local eliminada para esta canción.");
              }).catch(() => setLyricsStatus("No se pudo eliminar la letra local."));
            }} disabled={!activeTrackId || lyricLines.length === 0}>
              QUITAR LETRA
            </button>
            <input
              ref={lyricsInputRef}
              type="file"
              accept=".lrc,text/plain"
              style={{ display: "none" }}
              onClick={(event) => { (event.target as HTMLInputElement).value = ""; }}
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (!file || !activeTrackId) return;
                void (async () => {
                  try {
                    const source = await file.text();
                    const parsed = parseLrcLyrics(source);
                    if (!parsed.length) throw new Error("El archivo no contiene líneas LRC con marcas de tiempo válidas.");
                    await saveTrackLyrics(activeTrackId, source);
                    setLyricLines(parsed);
                    setLyricsStatus(`Letra guardada sin conexión · ${parsed.length} líneas`);
                  } catch (cause) {
                    setLyricsStatus(cause instanceof Error ? cause.message : "No se pudo importar la letra.");
                  } finally {
                    if (lyricsInputRef.current) lyricsInputRef.current.value = "";
                  }
                })();
              }}
            />
          </div>
          <div style={{ minHeight: 116, borderRadius: 8, padding: "18px 12px", background: "rgba(0,0,0,0.18)", textAlign: "center" }} aria-live="off">
            {lyricLines.length ? (() => {
              const activeIndex = findActiveLyricIndex(lyricLines, currentTime);
              const startIndex = activeIndex < 0 ? 0 : activeIndex;
              return lyricLines.slice(startIndex, startIndex + 4).map((line, index) => (
                <p key={`${line.timeMs}-${index}`} style={{
                  margin: "7px 0",
                  fontFamily: "var(--font-display)",
                  fontSize: index === 0 && activeIndex >= 0 ? 18 : 13,
                  fontWeight: index === 0 && activeIndex >= 0 ? 800 : 500,
                  color: index === 0 && activeIndex >= 0 ? "var(--neon-cyan)" : "var(--text-muted)",
                  opacity: index === 0 && activeIndex >= 0 ? 1 : 0.62,
                }}>{line.text}</p>
              ));
            })() : (
              <div style={{ fontFamily: "var(--font-mono)", fontSize: 11, color: "var(--text-muted)", padding: 16 }}>
                Importa una letra LRC con tiempos para mostrar las líneas sincronizadas con la canción local.
              </div>
            )}
          </div>
          <div style={{ marginTop: 8, fontFamily: "var(--font-mono)", fontSize: 9, color: "var(--text-muted)" }}>
            {activeTrack?.title ?? "Sin canción seleccionada"} · {lyricsStatus} · Las letras se guardan solo en este dispositivo.
          </div>
        </section>
      )}

      <div role={error ? "alert" : "status"} aria-live={error ? "assertive" : "polite"} aria-atomic="true" className="hbg-card" style={{ borderColor: error ? "rgba(255,64,129,0.45)" : "var(--border-dim)", color: error ? "var(--neon-pink)" : "var(--text-secondary)", fontFamily: "var(--font-mono)", fontSize: 10 }}>
        {error ?? status}
      </div>

      <div className="section-title" style={{ marginTop: 16 }}>// BIBLIOTECA COMPARTIDA · CONTROL DJ INDEPENDIENTE</div>
      {tracks.length === 0 ? (
        <div className="hbg-card" style={{ color: "var(--text-muted)", fontFamily: "var(--font-mono)", fontSize: 11, textAlign: "center" }}>
          La biblioteca está vacía. Importa canciones desde la pantalla del reproductor normal.
        </div>
      ) : (
        <div className="hbg-list">
          {tracks.map((track, index) => (
            <div key={track.id} className="hbg-list-item" style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <span style={{ minWidth: 20, color: track.id === activeTrackId ? "var(--neon-cyan)" : "var(--text-muted)", fontFamily: "var(--font-mono)", fontSize: 10 }}>{index + 1}</span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ color: "var(--text-primary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontSize: 12 }}>{track.title}</div>
                <div style={{ color: "var(--text-muted)", fontFamily: "var(--font-mono)", fontSize: 9 }}>{track.artist} · {formatDuration(track.duration)}</div>
              </div>
              <button className="hbg-btn hbg-btn-ghost" style={{ fontSize: 8, padding: "4px 6px" }} onClick={() => void loadTrack(track.id, false)}>CARGAR A</button>
              <button className="hbg-btn hbg-btn-ghost" style={{ fontSize: 8, padding: "4px 6px" }} onClick={() => { setSelectedNextId(track.id); void prepareNextRef.current(track.id); }} disabled={track.id === activeTrackId}>PREPARAR B</button>
            </div>
          ))}
        </div>
      )}
      <div style={{ fontFamily: "var(--font-mono)", fontSize: 9, color: "var(--text-muted)", marginTop: 10 }}>
        Motor DJ separado: sus dos decks y su salida de audio no reutilizan el reproductor normal. La sincronización BPM, beatmatching, pitch y efectos avanzados no se anuncian como disponibles hasta implementarlos y probarlos.
      </div>
    </div>
  );
}
