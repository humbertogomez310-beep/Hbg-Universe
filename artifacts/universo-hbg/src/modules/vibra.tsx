import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { UniversoScreen } from "../components/UniversoScreen";
// VIBRA visual styles are loaded by App.tsx so lazy module CSS is present in the initial bundle.
import { hbgCore, HBG_CORE_EVENTS, type HBGActionResult, type HBGPartyAmbientContext } from "../core/hbgCore";
import { learnFromModuleInteraction } from "../core/learning";
import { calculateEffectiveAudioVolume, getCurrentAudioDuckingFactor, registerAudioOutput, registerAudioSessionLifecycle, preventVoiceSessionPlaybackRestore } from "../core/audioManager";
import {
  saveAudioBlob,
  getAudioBlob,
  saveTrackMeta,
  getAllTrackMeta,
  saveAppState,
  getAppState,
  deleteAppState,
  deleteAudioBlob,
  deleteTrackMeta,
  saveTrackLyrics,
  getTrackLyrics,
  deleteTrackLyrics,
  getAudioDuration,
  parseFilename,
  formatDuration,
  type TrackMeta,
  isStorageQuotaExceeded,
} from "../core/vibraDB";
import {
  interpretMusicDirection,
  normalizeMusicText,
  readMusicDirection,
  selectTracksForDirection,
  selectNextAutoDjTrack,
  explainAutoDjSelection,
  type MusicDirection,
} from "./musicDirector";
import { hasAudioDirectoryPicker, pickAudioDirectory } from "./deviceAudioScanner";
import { buildAutoDjAnalysisQueue } from "./autoDjAnalysisScheduler";
import { getAndroidBridge, importAndroidAudioLibrary } from "./androidMediaStoreBridge";
import { VibraDjMixEngine } from "./djMixEngine";
import { PartyAmbientAnalyzer, resolveAmbientEnergyDirection } from "./partyAmbientAnalyzer";
import { findActiveLyricIndex, parseLyricsFile, type KaraokeLyricLine } from "./karaokeLyrics";
import { normalizeMusicDiscoveryQuery, searchFreeMusicCatalog, type VIBRASourceTrack } from "./musicSources";
import { buildDjAnnouncementPrompt, canStartDjAnnouncement, cleanGeneratedDjAnnouncement, createDjAnnouncement } from "./djVoice";
import { getLocalWebLLMRuntimeStatus } from "../core/localAIStatus";
import { VoiceCommandBar } from "../voice/VoiceCommandBar";
// Los motores locales se importan bajo demanda, nunca al abrir el reproductor.
import { getDeviceSpeechLocale, selectSpeechSynthesisVoice } from "../voice/speechLocale";
import {
  selectNextPlaybackId,
  selectPreviousPlaybackId,
  shouldRestorePlaybackAfterInterruption,
  recoverPlaybackPosition,
  resolveAutoDjSessionQueueIds,
  resolveNormalPlaybackQueueIds,
  shouldUseDjTransitions,
  normalizeVibraVolumePercent,
  type RepeatMode,
} from "./vibraPlayback";

type MoodMode = "party" | "focus" | "creative" | "chill" | "nostalgia" | "sad" | "happy" | "romantic" | "dance" | "sing" | "ambient" | "normal" | "sleep" | "workout";

interface SharedVibraAudioRuntime {
  context: AudioContext | null;
  engine: VibraDjMixEngine | null;
  fallbackAudio: HTMLAudioElement | null;
  filters: BiquadFilterNode[];
  bassFilter: BiquadFilterNode | null;
  reverbConvolver: ConvolverNode | null;
  analyser: AnalyserNode | null;
  outputGain: GainNode | null;
}

let sharedVibraAudioRuntime: SharedVibraAudioRuntime | null = null;
let removeSharedVibraAudioListeners: (() => void) | null = null;

const CORE_MOOD_TO_VIBRA_MODE: Record<string, MoodMode> = {
  relajado: "chill",
  feliz: "happy",
  nostalgico: "nostalgia",
  triste: "sad",
  energia: "dance",
  enfocado: "focus",
  creativo: "creative",
  neutral: "normal",
};
type ViewMode = "player" | "dj" | "library" | "playlists" | "modes" | "eq" | "perfil" | "universo" | "scan" | "upload" | "focus" | "relax" | "queue" | "history" | "karaoke" | "lyrics" | "sources";

interface Playlist {
  id: string;
  name: string;
  trackIds: string[];
  color: string;
}

interface LibraryScanCheckpoint {
  queueIds: string[];
  processed: number;
  total: number;
  failed: number;
  updatedAt: number;
}

interface AutoDjSessionCheckpoint {
  version: 1;
  currentTrackId: string;
  currentTime: number;
  queueIds: string[];
  recentTrackIds: string[];
  direction: MusicDirection;
  savedAt: number;
  wasPlaying: boolean;
}

interface AndroidDeviceScanSummary {
  status: "completed" | "permission-denied" | "unsupported" | "busy" | "failed";
  imported: number;
  alreadyRegistered: number;
  exactDuplicates: number;
  failed: number;
  total: number;
}

interface DuplicateGroup {
  id: string;
  trackIds: string[];
  kind: "exact" | "probable";
  reason: string;
}

const LIBRARY_SCAN_CHECKPOINT_KEY = "library_scan_checkpoint";
const AUTO_DJ_SESSION_CHECKPOINT_KEY = "auto_dj_session_checkpoint";

const STORAGE_KEYS = {
  volume: "hbg_vibra_volume",
  mood: "hbg_vibra_mood",
  trackId: "hbg_vibra_track_id",
  trackTime: "hbg_vibra_track_time",
  playlists: "hbg_vibra_playlists",
  favorites: "hbg_vibra_favorites",
  recentTrackIds: "hbg_vibra_recent_tracks",
  autoDj: "hbg_vibra_auto_dj",
  partyMode: "hbg_vibra_party_mode",
  equalizer: "hbg_vibra_equalizer_v1",
  shuffle: "hbg_vibra_shuffle",
  repeat: "hbg_vibra_repeat",
  normalQueue: "hbg_vibra_normal_queue",
  resumeAfterInterruption: "hbg_vibra_resume_after_interruption",
};

function browserStorage(): Storage | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function readStoredValue(key: string): string | null {
  try {
    return browserStorage()?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

function writeStoredValue(key: string, value: string): boolean {
  try {
    const storage = browserStorage();
    if (!storage) return false;
    storage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

function readStoredMode(): MoodMode {
  const value = readStoredValue(STORAGE_KEYS.mood);
  return MOODS.some((mood) => mood.mode === value) ? value as MoodMode : "focus";
}

function readStoredVolume(): number {
  const raw = readStoredValue(STORAGE_KEYS.volume);
  if (raw === null) return 80;
  const value = Number(raw);
  return Number.isFinite(value) ? Math.max(0, Math.min(100, value)) : 80;
}

function readStoredFavorites(): Set<string> {
  try {
    const parsed: unknown = JSON.parse(readStoredValue(STORAGE_KEYS.favorites) ?? "[]");
    return new Set(Array.isArray(parsed) ? parsed.filter((value): value is string => typeof value === "string") : []);
  } catch {
    return new Set();
  }
}

function readStoredPlaylists(): Playlist[] {
  try {
    const parsed: unknown = JSON.parse(readStoredValue(STORAGE_KEYS.playlists) ?? "[]");
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((value): value is Playlist =>
      typeof value === "object" &&
      value !== null &&
      typeof value.id === "string" &&
      typeof value.name === "string" &&
      Array.isArray(value.trackIds) &&
      value.trackIds.every((id: unknown) => typeof id === "string") &&
      typeof value.color === "string"
    );
  } catch {
    return [];
  }
}

function readStoredRecentTracks(): string[] {
  try {
    const parsed: unknown = JSON.parse(readStoredValue(STORAGE_KEYS.recentTrackIds) ?? "[]");
    return Array.isArray(parsed) ? parsed.filter((value): value is string => typeof value === "string").slice(0, 5000) : [];
  } catch {
    return [];
  }
}

function readStoredDirection(): MusicDirection {
  const storage = browserStorage();
  return storage ? readMusicDirection(storage) : { goal: "", energy: "steady" };
}

function readStoredTrackId(): string | null {
  const value = readStoredValue(STORAGE_KEYS.trackId);
  return value && value.length <= 200 ? value : null;
}

const MOODS: { mode: MoodMode; label: string; color: string; bpm: [number, number]; icon: string }[] = [
  { mode: "party", label: "Fiesta", color: "var(--neon-pink)", bpm: [120, 160], icon: "⚡" },
  { mode: "focus", label: "Enfocado", color: "var(--neon-cyan)", bpm: [60, 90], icon: "◎" },
  { mode: "creative", label: "Creativo", color: "#ff9100", bpm: [80, 110], icon: "◈" },
  { mode: "chill", label: "Relax", color: "var(--neon-green)", bpm: [50, 75], icon: "◉" },
  { mode: "nostalgia", label: "Nostalgia", color: "#b388ff", bpm: [70, 100], icon: "◇" },
  { mode: "sad", label: "Triste", color: "#42a5f5", bpm: [45, 70], icon: "◑" },
  { mode: "happy", label: "Feliz", color: "#ffd740", bpm: [100, 140], icon: "◐" },
  { mode: "romantic", label: "Romántico", color: "#f06292", bpm: [65, 110], icon: "♡" },
  { mode: "dance", label: "Energía", color: "#ff4081", bpm: [110, 165], icon: "♫" },
  { mode: "sing", label: "Cantar", color: "#ffc107", bpm: [70, 140], icon: "♪" },
  { mode: "ambient", label: "Ambiente", color: "#80cbc4", bpm: [40, 100], icon: "◌" },
  { mode: "normal", label: "Normal", color: "var(--neon-purple)", bpm: [90, 120], icon: "◆" },
  { mode: "sleep", label: "Dormir", color: "#8298ff", bpm: [35, 60], icon: "☾" },
  { mode: "workout", label: "Workout", color: "#ff6b35", bpm: [120, 170], icon: "🏃" },
];

const EQ_BANDS = ["31Hz", "62Hz", "125Hz", "250Hz", "500Hz", "1kHz", "2kHz", "4kHz", "8kHz", "16kHz"];
const EQ_FREQUENCIES = [31,62,125,250,500,1000,2000,4000,8000,16000];
const EQ_PRESETS: Record<string, number[]> = {
 Custom:[50,50,50,50,50,50,50,50,50,50], Normal:[50,50,50,50,50,50,50,50,50,50],
 "Clásico":[63,60,53,50,53,57,60,57,53,53], Dance:[67,63,57,50,47,57,63,67,63,60],
 Rock:[63,60,53,50,43,57,63,60,57,57], Pop:[50,57,60,63,57,50,47,47,53,57],
 Jazz:[60,57,50,53,47,53,57,60,57,53], Bass:[73,67,60,53,50,47,43,43,47,50],
 Vocal:[43,47,50,60,67,63,57,53,50,47], Flat:[50,50,50,50,50,50,50,50,50,50],
};
type VibraReverb="none"|"small"|"medium"|"large";
function createVibraReverbImpulse(context:AudioContext,mode:VibraReverb):AudioBuffer {
 const seconds=mode==="small"?.55:mode==="medium"?1.25:mode==="large"?2.2:.08;
 const length=Math.max(1,Math.floor(context.sampleRate*seconds));const buffer=context.createBuffer(2,length,context.sampleRate);
 for(let channel=0;channel<buffer.numberOfChannels;channel++){const data=buffer.getChannelData(channel);if(mode==="none"){data[0]=1;continue;}for(let i=0;i<length;i++)data[i]=(Math.random()*2-1)*Math.pow(1-i/length,mode==="large"?2.1:mode==="medium"?2.8:3.6)*.28;}
 return buffer;
}

function formatDjAnalysis(track: TrackMeta | null): string {
  if (!track) return "El análisis estará disponible al reproducir una canción";
  const facts: string[] = [];
  if (track.bpm && (track.bpmConfidence ?? 0) >= 0.25) facts.push(`${Math.round(track.bpm)} BPM`);
  if (track.musicalKey && (track.keyConfidence ?? 0) >= 0.25) facts.push(track.musicalKey.toUpperCase());
  if ((track.beatStrength ?? 0) >= 0.05) facts.push(`PULSO ${Math.round(track.beatStrength! * 100)}%`);
  if (track.energyLevel !== undefined) facts.push(`ENERGÍA ${Math.round(track.energyLevel * 100)}%`);
  if (track.impactStrength !== undefined) facts.push(`IMPACTO ${Math.round(track.impactStrength * 100)}%`);
  return facts.length ? facts.join(" · ") : "Sin métricas todavía · inicia análisis local";
}

async function acquireAmbientWakePause(): Promise<boolean> {
  const bridge = getAndroidBridge();
  if (!bridge?.pauseVoiceWakeForAmbient) return false;
  const alreadyPaused = bridge.isVoiceWakeUserPaused?.() === true ||
    bridge.isVoiceWakeTemporarilyPaused?.() === true;
  if (alreadyPaused) return bridge.pauseVoiceWakeForAmbient();

  return new Promise<boolean>((resolve, reject) => {
    let held = false;
    let acknowledged = false;
    let settled = false;
    let timeoutId: number | null = null;
    const cleanup = () => {
      window.removeEventListener("hbg:voice-status", onStatus as EventListener);
      if (timeoutId !== null) window.clearTimeout(timeoutId);
    };
    const finish = (success: boolean, cause?: Error) => {
      if (settled) return;
      settled = true;
      cleanup();
      if (success) resolve(held);
      else {
        if (held) bridge.resumeVoiceWakeAfterAmbient?.();
        reject(cause ?? new Error("No se pudo liberar el micrófono de Manos Libres para analizar el ambiente."));
      }
    };
    const onStatus = (event: Event) => {
      const status = (event as CustomEvent<{ status?: string }>).detail?.status;
      if (
        status === "temporarily-paused" ||
        status === "user-paused" ||
        status === "stopped" ||
        status === "offline-recognition-unavailable" ||
        status === "offline-language-unavailable" ||
        status === "microphone-permission-denied" ||
        status === "start-failed" ||
        status?.startsWith("recognition-failed")
      ) {
        acknowledged = true;
        if (held) finish(true);
      }
    };

    window.addEventListener("hbg:voice-status", onStatus as EventListener);
    try {
      held = bridge.pauseVoiceWakeForAmbient?.() ?? false;
    } catch (cause) {
      finish(false, cause instanceof Error ? cause : new Error("No se pudo pausar la escucha de HBG CORE."));
      return;
    }
    if (!held) {
      finish(true);
      return;
    }
    if (acknowledged) {
      finish(true);
      return;
    }
    timeoutId = window.setTimeout(() => {
      finish(false, new Error("HBG CORE no confirmó la liberación del micrófono. No inicié el análisis para evitar conflictos entre capturas."));
    }, 3000);
  });
}

function VibraEnergyCore({ active, color }: { active: boolean; color: string }) { return <div className={"vibra-energy-core " + (active ? "is-active" : "is-paused")} style={{ "--vibra-core-color": color } as React.CSSProperties} role="img" aria-label="Portada circular musical de VIBRA"><div className="vibra-clean-disc" aria-hidden="true"><span>♫</span></div></div>; }

export function VibraModule({ initialView, standaloneAutoDj = false }: { initialView?: ViewMode; standaloneAutoDj?: boolean } = {}) {
  // Restore persisted values without allowing blocked/corrupt browser storage to crash VIBRA.
  const [activeMode, setActiveMode] = useState<MoodMode>(readStoredMode);
  const [volume, setVolume] = useState<number>(readStoredVolume);
  const [favorites, setFavorites] = useState<Set<string>>(readStoredFavorites);
  const [playlists, setPlaylists] = useState<Playlist[]>(readStoredPlaylists);
  const [musicDirection, setMusicDirection] = useState<MusicDirection>(readStoredDirection);
  const musicDirectionExplicitRef = useRef(readStoredValue("hbg_vibra_music_direction_explicit") === "true" || Boolean(musicDirection.goal.trim() || musicDirection.vocalFocus));

  // HBG CORE owns the user's emotional context. VIBRA consumes it as a soft
  // selection signal, but never lets it replace an explicit musical request.
  useEffect(() => {
    const applyCoreMood = (payload: {
      mood?: unknown;
      confidence?: number;
      source?: string;
      musicIntentExplicit?: boolean;
      updatedAt?: number;
    }) => {
      const mode = typeof payload?.mood === "string" ? CORE_MOOD_TO_VIBRA_MODE[payload.mood] : undefined;
      if (!mode) return;
      hbgCore.setContext("vibra.userMoodContext", payload);
      const isRecent = typeof payload.updatedAt === "number" && Date.now() - payload.updatedAt < 10 * 60 * 1000;
      if (!isRecent || payload.musicIntentExplicit || musicDirectionExplicitRef.current) return;
      setMusicDirection((current) => current.goal.trim() ? current : { ...current, mood: mode });
      setActiveMode((current) => current === "normal" ? mode : current);
    };
    const savedMood = hbgCore.recall<{
      mood?: unknown;
      confidence?: number;
      source?: string;
      musicIntentExplicit?: boolean;
      updatedAt?: number;
    }>("core.moodContext");
    if (savedMood) applyCoreMood(savedMood);
    return hbgCore.subscribeEvent<{
      mood?: unknown;
      confidence?: number;
      source?: string;
      musicIntentExplicit?: boolean;
      updatedAt?: number;
    }>(HBG_CORE_EVENTS.MOOD_CHANGED, (event) => applyCoreMood(event.payload));
  }, []);
  const [autoDjEnabled, setAutoDjEnabled] = useState(() => readStoredValue(STORAGE_KEYS.autoDj) === "true");
  const [partyMode, setPartyMode] = useState(() => readStoredValue(STORAGE_KEYS.partyMode) === "true");
  const [djCrossfaderPosition, setDjCrossfaderPosition] = useState(0);
  const [djPitchPercent, setDjPitchPercent] = useState(0);
  const [djCueTime, setDjCueTime] = useState<number | null>(null);
  const [manualBlendStarted, setManualBlendStarted] = useState(false);
  const [shuffleEnabled, setShuffleEnabled] = useState(() => readStoredValue(STORAGE_KEYS.shuffle) === "true");
  const [repeatMode, setRepeatMode] = useState<RepeatMode>(() => {
    const stored = readStoredValue(STORAGE_KEYS.repeat);
    return stored === "all" || stored === "one" ? stored : "off";
  });
  const [recentTrackIds, setRecentTrackIds] = useState<string[]>(readStoredRecentTracks);

  const [view, setView] = useState<ViewMode>(() => initialView ?? (hbgCore.recall("vibra.initialView") === "library" ? "library" : "player"));
  useEffect(() => {
    if (!initialView && hbgCore.recall("vibra.initialView") === "library") hbgCore.setContext("vibra.initialView", null);
  }, [initialView]);
  const [visualizerVisible, setVisualizerVisible] = useState(() => typeof document === "undefined" || document.visibilityState === "visible");
  const [vibraModuleActive, setVibraModuleActive] = useState(() => ["vibra", "autodj"].includes(hbgCore.getModule()));
  useEffect(() => {
    const syncVisibility = () => setVisualizerVisible(document.visibilityState === "visible");
    syncVisibility();
    document.addEventListener("visibilitychange", syncVisibility);
    const unsubscribe = hbgCore.subscribe((module) => setVibraModuleActive(module === "vibra" || module === "autodj"));
    return () => { document.removeEventListener("visibilitychange", syncVisibility); unsubscribe(); };
  }, []);
  const [tracks, setTracks] = useState<TrackMeta[]>([]);
  const [normalQueueIds, setNormalQueueIds] = useState<string[]>(() => {
    try {
      const saved: unknown = JSON.parse(readStoredValue(STORAGE_KEYS.normalQueue) ?? "[]");
      return Array.isArray(saved) ? saved.filter((id): id is string => typeof id === "string") : [];
    } catch {
      return [];
    }
  });
  const [currentId, setCurrentId] = useState<string | null>(readStoredTrackId);
  const [savedAutoDjSession, setSavedAutoDjSession] = useState<AutoDjSessionCheckpoint | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [djMixStatus, setDjMixStatus] = useState<"standby" | "preloading" | "ready" | "mixing">("standby");
  const [progress, setProgress] = useState(0); // 0–1
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [importMsg, setImportMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [searchQ, setSearchQ] = useState("");
  const [eqValues, setEqValues] = useState<Record<string, number>>(() => {
    try {
      const parsed: unknown = JSON.parse(readStoredValue(STORAGE_KEYS.equalizer) ?? "null");
      if (typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)) {
        return Object.fromEntries(EQ_BANDS.map((band) => {
          const value = (parsed as Record<string, unknown>)[band];
          return [band, typeof value === "number" && Number.isFinite(value) ? Math.max(0, Math.min(100, value)) : 50];
        }));
      }
    } catch {
      // Corrupt EQ preferences fall back to a flat response.
    }
    return Object.fromEntries(EQ_BANDS.map((band) => [band, 50]));
  });
  const [eqPreset,setEqPreset]=useState(()=>readStoredValue("hbg_vibra_eq_preset")??"Custom");
  const [eqEnabled,setEqEnabled]=useState(()=>readStoredValue("hbg_vibra_eq_enabled")!=="false");
  const [eqReverb,setEqReverb]=useState<VibraReverb>(()=>{const x=readStoredValue("hbg_vibra_eq_reverb");return x==="small"||x==="medium"||x==="large"?x:"none";});
  const [eqBass,setEqBass]=useState(()=>Number(readStoredValue("hbg_vibra_eq_bass")??50));
  const [eqVirtualizer,setEqVirtualizer]=useState(()=>Number(readStoredValue("hbg_vibra_eq_virtualizer")??50));
  const [handsFreePanelOpen,setHandsFreePanelOpen]=useState(false);
  const [radioMode,setRadioMode]=useState(()=>readStoredValue("hbg_vibra_radio_mode")==="true");
  const [sleepTimerMinutes,setSleepTimerMinutes]=useState(0);
  const sleepTimerRef=useRef<number|null>(null);
  const [visualizerEnabled,setVisualizerEnabled]=useState(true);
  const [newPlaylistName, setNewPlaylistName] = useState("");
  const [newPlaylistQuery, setNewPlaylistQuery] = useState("");
  const [libraryFilter, setLibraryFilter] = useState<"all" | "favorites" | "history">("all");
  const [directionInput, setDirectionInput] = useState(() => musicDirection.goal);
  const [focusSeconds, setFocusSeconds] = useState(25 * 60);
  const [focusRunning, setFocusRunning] = useState(false);
  const [relaxScene, setRelaxScene] = useState("OCÉANO");
  const [lyricLines, setLyricLines] = useState<KaraokeLyricLine[]>([]);
  const [lyricsStatus, setLyricsStatus] = useState("Importa una letra .LRC para activar el karaoke local.");
  const [sourceQuery, setSourceQuery] = useState("");
  const [sourceResults, setSourceResults] = useState<VIBRASourceTrack[]>([]);
  const [smartSearchLocalResults, setSmartSearchLocalResults] = useState<TrackMeta[]>([]);
  const [sourceLoading, setSourceLoading] = useState(false);
  const [sourceStatus, setSourceStatus] = useState("Busca una canción, artista o estilo. HBG consultará tu biblioteca y los catálogos gratuitos disponibles.");
  const [jamendoClientId] = useState(() => readStoredValue("hbg_vibra_jamendo_client_id") ?? import.meta.env.VITE_JAMENDO_CLIENT_ID ?? "");
  const [karaokePlaybackRate, setKaraokePlaybackRate] = useState(1);
  const [karaokeRepeatEnabled, setKaraokeRepeatEnabled] = useState(false);
  const [karaokeDuet, setKaraokeDuet] = useState(false);
  const [karaokeCountdown, setKaraokeCountdown] = useState<number | null>(null);
  const [djVoiceEnabled, setDjVoiceEnabled] = useState(() => readStoredValue("hbg_vibra_dj_voice") !== "false");
  const [ambientAnalysisStatus, setAmbientAnalysisStatus] = useState<"idle" | "starting" | "active" | "error">("idle");
  const [ambientSnapshot, setAmbientSnapshot] = useState<HBGPartyAmbientContext | null>(null);
  const [karaokeEnabled, setKaraokeEnabled] = useState(() => readStoredValue("hbg_vibra_karaoke_enabled") === "true");
  const [voiceSessionActive, setVoiceSessionActive] = useState(false);
  const [analysisRevision, setAnalysisRevision] = useState(0);
  const [libraryScanStatus, setLibraryScanStatus] = useState<"idle" | "running" | "pausing" | "paused" | "completed">("idle");
  const [deviceScanStatus, setDeviceScanStatus] = useState<string | null>(null);
  const [duplicateScanStatus, setDuplicateScanStatus] = useState<"idle" | "running" | "completed">("idle");
  const [duplicateGroups, setDuplicateGroups] = useState<DuplicateGroup[]>([]);
  const [duplicateKeepIds, setDuplicateKeepIds] = useState<Record<string, string>>({});
  const [libraryScanProgress, setLibraryScanProgress] = useState({ processed: 0, total: 0, failed: 0, currentTitle: "" });
  const libraryScanQueueRef = useRef<string[]>([]);
  const libraryScanCheckpointRef = useRef<LibraryScanCheckpoint | null>(null);
  const libraryScanWorkerRef = useRef(false);
  const libraryScanPauseRequestedRef = useRef(false);

  useEffect(() => {
    if (!focusRunning) return;
    const timer = window.setInterval(() => {
      setFocusSeconds((remaining) => Math.max(0, remaining - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [focusRunning]);

  useEffect(() => {
    if (focusSeconds === 0) setFocusRunning(false);
  }, [focusSeconds]);


  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const djMixEngineRef = useRef<VibraDjMixEngine | null>(null);
  const djPreparedTrackIdRef = useRef<string | null>(null);
  const djPreparingTrackIdRef = useRef<string | null>(null);
  const djCrossfadeStartedRef = useRef(false);
  const plannedNextTrackRef = useRef<TrackMeta | null>(null);
  const djTransitionEnabledRef = useRef(autoDjEnabled || partyMode);
  const djTransitionCheckRef = useRef<(audio: HTMLAudioElement) => void>(() => undefined);
  const playbackGainRef = useRef<GainNode | null>(null);
  const volumeRef = useRef(volume);
  const playbackPositionRef = useRef(0);
  const voicePlaybackSnapshotRef = useRef<{ wasPlaying: boolean; currentTime: number; audio: HTMLAudioElement | null } | null>(null);
  const lyricsInputRef = useRef<HTMLInputElement>(null);
  const voiceSessionActiveRef = useRef(false);
  const djSpeechActiveRef = useRef(false);
  const activeDjUtteranceRef = useRef<SpeechSynthesisUtterance | null>(null);
  const djSpeechGenerationRef = useRef(0);
  const lastAnnouncedTrackRef = useRef<string | null>(null);
  const djAnnouncementPendingTrackRef = useRef<string | null>(null);
  const djVoiceGenerationPromiseRef = useRef<Promise<string | null> | null>(null);
  const [djSpeechRetryTick, setDjSpeechRetryTick] = useState(0);
  const djAnnouncementSequenceRef = useRef(0);
  const backgroundPlaybackSnapshotRef = useRef<{ trackId: string | null; wasPlaying: boolean; currentTime: number; audio: HTMLAudioElement | null } | null>(null);
  const updatePlaybackSnapshotRef = useRef<{ trackId: string | null; wasPlaying: boolean; currentTime: number; audio: HTMLAudioElement; djTransitionEnabled: boolean } | null>(null);
  const backgroundResumeSuppressedRef = useRef(false);
  const backgroundRestoreInFlightRef = useRef(false);
  const autoDjSeekHoldDelayRef = useRef<number | null>(null);
  const autoDjSeekHoldIntervalRef = useRef<number | null>(null);
  const lastKnownPlayingRef = useRef(false);
  const lastPlaybackCheckpointAtRef = useRef(0);
  const autoDjSessionSaveInFlightRef = useRef(false);
  const pendingAutoDjSessionCheckpointRef = useRef<AutoDjSessionCheckpoint | null>(null);
  const autoDjSessionWritePromiseRef = useRef<Promise<void> | null>(null);
  const autoDjQueueIdsRef = useRef<string[] | null>(null);
  const equalizerFiltersRef = useRef<BiquadFilterNode[]>([]);
  const bassFilterRef=useRef<BiquadFilterNode|null>(null);
  const reverbConvolverRef=useRef<ConvolverNode|null>(null);
  const [audioAnalyser, setAudioAnalyser] = useState<AnalyserNode | null>(null);
  const ambientAnalyzerRef = useRef<PartyAmbientAnalyzer | null>(null);
  const ambientVoiceWakePauseHeldRef = useRef(false);
  const musicDirectionRef = useRef(musicDirection);
  musicDirectionRef.current = musicDirection;
  const currentUrlRef = useRef<string | null>(null);
  const deviceScanDirectoryInputRef = useRef<HTMLInputElement>(null);
  const pendingAndroidScanRef = useRef(false);
  const pendingAndroidScanResolveRef = useRef<((summary: AndroidDeviceScanSummary) => void) | null>(null);
  const androidScanInProgressRef = useRef(false);
  const startAndroidDeviceScanRef = useRef<(() => void) | null>(null);
  const progressRafRef = useRef<number | null>(null);
  const loadGenerationRef = useRef(0);
  const manualSelectionGenerationRef = useRef(0);
  const voiceActionGenerationRef = useRef(0);
  const cancelPendingLoadRef = useRef<(() => void) | null>(null);
  const autoAdvanceInProgressRef = useRef(false);
  const activeSequenceRef = useRef<string[] | null>(null);
  const tracksRef = useRef(tracks);
  const currentIdRef = useRef(currentId);
  const loadTrackRef = useRef<(id: string, autoPlay?: boolean, startTime?: number) => Promise<boolean>>(async () => false);
  const autoAdvanceRef = useRef<() => void>(() => undefined);
  const mediaSessionActionsRef = useRef({
    play: () => undefined,
    pause: () => undefined,
    next: () => undefined,
    previous: () => undefined,
  });
  tracksRef.current = tracks;
  currentIdRef.current = currentId;
  volumeRef.current = volume;

  const queueAutoDjSessionCheckpoint = (checkpoint: AutoDjSessionCheckpoint) => {
    pendingAutoDjSessionCheckpointRef.current = checkpoint;
    if (autoDjSessionSaveInFlightRef.current) return;
    autoDjSessionSaveInFlightRef.current = true;
    const writePromise = (async () => {
      try {
        while (pendingAutoDjSessionCheckpointRef.current) {
          const next = pendingAutoDjSessionCheckpointRef.current;
          pendingAutoDjSessionCheckpointRef.current = null;
          try {
            await saveAppState(AUTO_DJ_SESSION_CHECKPOINT_KEY, next);
            setSavedAutoDjSession({ ...next, wasPlaying: false });
          } catch {
            // Keep playback uninterrupted if local session storage is unavailable.
          }
        }
      } finally {
        autoDjSessionSaveInFlightRef.current = false;
        autoDjSessionWritePromiseRef.current = null;
        if (pendingAutoDjSessionCheckpointRef.current) {
          queueAutoDjSessionCheckpoint(pendingAutoDjSessionCheckpointRef.current);
        }
      }
    })();
    autoDjSessionWritePromiseRef.current = writePromise;
  };

  const persistPlaybackCheckpoint = (audio: HTMLAudioElement, wasPlaying: boolean) => {
    const trackId = currentIdRef.current;
    const currentTime = Number.isFinite(audio.currentTime)
      ? Math.max(0, audio.currentTime)
      : Math.max(0, playbackPositionRef.current);
    playbackPositionRef.current = currentTime;
    if (trackId) writeStoredValue(STORAGE_KEYS.trackId, trackId);
    writeStoredValue(STORAGE_KEYS.trackTime, String(currentTime));
    if (wasPlaying) writeStoredValue(STORAGE_KEYS.resumeAfterInterruption, "true");

    if (!djTransitionEnabledRef.current || !trackId) return;
    const availableIds = tracksRef.current.map((track) => track.id);
    const queueIds = resolveAutoDjSessionQueueIds(autoDjQueueIdsRef.current, availableIds);
    const checkpoint: AutoDjSessionCheckpoint = {
      version: 1,
      currentTrackId: trackId,
      currentTime,
      queueIds,
      recentTrackIds: readStoredRecentTracks(),
      direction: readStoredDirection(),
      savedAt: Date.now(),
      wasPlaying,
    };
    queueAutoDjSessionCheckpoint(checkpoint);
  };

  // Apply user volume and temporary voice ducking at the final Web Audio output.
  // HTMLMediaElement.volume remains the fallback when Web Audio is unavailable.
  const applyVibraVolume = (factor: number) => {
    const effectiveVolume = calculateEffectiveAudioVolume(normalizeVibraVolumePercent(volumeRef.current), factor);
    const gain = playbackGainRef.current;
    const context = audioContextRef.current;
    const engine = djMixEngineRef.current;
    if (gain && context && context.state !== "closed") {
      const now = context.currentTime;
      // Duck only the music branch; the master fader controls music, DJ voice and FX.
      gain.gain.cancelScheduledValues(now);
      gain.gain.setTargetAtTime(factor, now, 0.04);
      engine?.setMasterVolume(normalizeVibraVolumePercent(volumeRef.current));
      if (audioRef.current) audioRef.current.volume = 1;
      return;
    }
    if (audioRef.current) audioRef.current.volume = effectiveVolume;
  };

  const mood = MOODS.find((m) => m.mode === activeMode)!;
  const stopPartyAmbientAnalysis = useCallback(async () => {
    const analyzer = ambientAnalyzerRef.current;
    ambientAnalyzerRef.current = null;
    if (analyzer) await analyzer.stop();
    if (ambientVoiceWakePauseHeldRef.current) {
      getAndroidBridge()?.resumeVoiceWakeAfterAmbient?.();
      ambientVoiceWakePauseHeldRef.current = false;
    }
    setAmbientAnalysisStatus("idle");
    setAmbientSnapshot(null);
    hbgCore.clearAmbientContext();
  }, []);

  const startPartyAmbientAnalysis = useCallback(async () => {
    if (!partyMode || view !== "dj") {
      setError("Activa Modo Fiesta para iniciar el análisis del ambiente.");
      return;
    }
    if (ambientAnalyzerRef.current?.active || ambientAnalysisStatus === "starting") return;
    const analyzer = new PartyAmbientAnalyzer();
    ambientAnalyzerRef.current = analyzer;
    setAmbientAnalysisStatus("starting");
    setError(null);
    try {
      ambientVoiceWakePauseHeldRef.current = await acquireAmbientWakePause();
      if (ambientAnalyzerRef.current !== analyzer || !partyMode || view !== "dj") {
        if (ambientVoiceWakePauseHeldRef.current) {
          getAndroidBridge()?.resumeVoiceWakeAfterAmbient?.();
          ambientVoiceWakePauseHeldRef.current = false;
        }
        setAmbientAnalysisStatus("idle");
        return;
      }
      await analyzer.start((snapshot) => {
        setAmbientSnapshot(snapshot);
        hbgCore.setAmbientContext(snapshot);
      });
      if (!analyzer.active) {
        ambientAnalyzerRef.current = null;
        if (ambientVoiceWakePauseHeldRef.current) {
          getAndroidBridge()?.resumeVoiceWakeAfterAmbient?.();
          ambientVoiceWakePauseHeldRef.current = false;
        }
        setAmbientAnalysisStatus("idle");
        return;
      }
      setAmbientAnalysisStatus("active");
    } catch (cause) {
      ambientAnalyzerRef.current = null;
      if (ambientVoiceWakePauseHeldRef.current) {
        getAndroidBridge()?.resumeVoiceWakeAfterAmbient?.();
        ambientVoiceWakePauseHeldRef.current = false;
      }
      setAmbientAnalysisStatus("error");
      setError(cause instanceof Error ? cause.message : "No se pudo activar el micrófono para analizar el ambiente.");
    }
  }, [partyMode, view, ambientAnalysisStatus]);

  useEffect(() => {
    if (!partyMode || view !== "dj") void stopPartyAmbientAnalysis();
  }, [partyMode, view, stopPartyAmbientAnalysis]);

  useEffect(() => {
    return () => {
      const analyzer = ambientAnalyzerRef.current;
      ambientAnalyzerRef.current = null;
      if (analyzer) void analyzer.stop();
      if (ambientVoiceWakePauseHeldRef.current) {
        getAndroidBridge()?.resumeVoiceWakeAfterAmbient?.();
        ambientVoiceWakePauseHeldRef.current = false;
      }
      hbgCore.clearAmbientContext();
    };
  }, []);

  useEffect(() => hbgCore.subscribeEvent<HBGPartyAmbientContext>(
    HBG_CORE_EVENTS.AMBIENT_CHANGED,
    (event) => {
      if (!partyMode || view !== "dj") return;
      const snapshot = event.payload;
      setAmbientSnapshot(snapshot);
      // Room energy may steer the DJ only while no explicit musical direction is fixed.
      const energy = resolveAmbientEnergyDirection(snapshot.level, musicDirectionExplicitRef.current);
      if (!energy) return;
      setMusicDirection((current) => musicDirectionExplicitRef.current ? current : { ...current, energy });
    },
  ), [partyMode, view]);

  const currentTrack = tracks.find((t) => t.id === currentId) ?? null;

  useEffect(() => {
    let cancelled = false;
    const trackId = currentTrack?.id;
    if (!trackId) {
      setLyricLines([]);
      setLyricsStatus("Selecciona una canción para cargar su letra local.");
      return;
    }
    void getTrackLyrics(trackId).then((source) => {
      if (cancelled) return;
      let storedSource = source ?? "";
      let storedFilename = "lyrics.lrc";
      try {
        const record = JSON.parse(storedSource) as { format?: unknown; source?: unknown };
        if (record && typeof record.format === "string" && typeof record.source === "string") {
          storedFilename = `lyrics.${record.format}`;
          storedSource = record.source;
        }
      } catch { /* Legacy LRC entries remain raw text. */ }
      const parsed = storedSource ? parseLyricsFile(storedSource, storedFilename, currentTrack?.duration ?? 0) : [];
      setLyricLines(parsed);
      setLyricsStatus(parsed.length ? `Letra local cargada · ${parsed.length} líneas` : "No hay letra local para esta canción.");
    }).catch(() => {
      if (cancelled) return;
      setLyricLines([]);
      setLyricsStatus("No se pudo cargar la letra local.");
    });
    return () => { cancelled = true; };
  }, [currentTrack?.id]);

  useEffect(() => {
    writeStoredValue("hbg_vibra_dj_voice", String(djVoiceEnabled));
  }, [djVoiceEnabled]);

  useEffect(() => {
    if (!partyMode) {
      lastAnnouncedTrackRef.current = null;
      return;
    }
    if (!djVoiceEnabled || !isPlaying || !currentTrack || voiceSessionActive) return;
    if (
      lastAnnouncedTrackRef.current === currentTrack.id ||
      djAnnouncementPendingTrackRef.current === currentTrack.id
    ) return;
    if (typeof window === "undefined" || typeof window.speechSynthesis === "undefined" ||
        typeof SpeechSynthesisUtterance === "undefined") return;

    const speech = window.speechSynthesis;
    if (!canStartDjAnnouncement(speech.speaking, speech.pending)) {
      const retryTimer = window.setTimeout(() => setDjSpeechRetryTick((tick) => tick + 1), 1_000);
      return () => window.clearTimeout(retryTimer);
    }

    const trackId = currentTrack.id;
    const generation = ++djSpeechGenerationRef.current;
    const sequence = djAnnouncementSequenceRef.current++;
    djAnnouncementPendingTrackRef.current = trackId;
    let message = createDjAnnouncement(
      { title: currentTrack.title, artist: currentTrack.artist },
      musicDirection.energy,
      sequence,
    );

    void (async () => {
      try {
        const remembered = hbgCore.recall<unknown>("vibra.autodj.voice.history");
        const recentAnnouncements = Array.isArray(remembered)
          ? remembered.filter((line): line is string => typeof line === "string").slice(-4)
          : [];
        if (message && !djVoiceGenerationPromiseRef.current) {
          // VIBRA consulta primero una señal ligera; no descarga el selector ni el motor.
          // El módulo WebLLM solo se importa si ya está inicializado y disponible.
          const runtimeStatus = getLocalWebLLMRuntimeStatus();
          if (runtimeStatus.state === "ready" && !runtimeStatus.busy && !djVoiceGenerationPromiseRef.current) {
            const localEngineModule = await import("../core/aiLocalEngine.ts");
            if (!localEngineModule.isLocalAIInferenceBusy() && localEngineModule.getAIStatus().state === "ready") {
              const sessionIds = autoDjQueueIdsRef.current;
              const candidatePool = sessionIds ? tracks.filter((track) => sessionIds.includes(track.id)) : tracks;
              const nextTrack = selectNextAutoDjTrack(
                candidatePool,
                currentId,
                recentTrackIds,
                { ...musicDirection, mood: undefined },
              );
              const prompt = buildDjAnnouncementPrompt({
                track: { title: currentTrack.title, artist: currentTrack.artist },
                nextTrack: nextTrack ? { title: nextTrack.title, artist: nextTrack.artist } : null,
                energy: musicDirection.energy,
                directionGoal: musicDirection.goal,
                mood: activeMode,
                sequence,
                recentAnnouncements,
              });
              if (prompt) {
                const generationTask = localEngineModule.askLocal(prompt, { maxTokens: 64, temperature: 0.72 })
                  .then(cleanGeneratedDjAnnouncement)
                  .catch(() => null);
                djVoiceGenerationPromiseRef.current = generationTask;
                void generationTask.then(() => {
                  if (djVoiceGenerationPromiseRef.current === generationTask) {
                    djVoiceGenerationPromiseRef.current = null;
                  }
                });
                let timeoutId: number | null = null;
                const timeout = new Promise<null>((resolve) => {
                  timeoutId = window.setTimeout(() => resolve(null), 2_200);
                });
                const generated = await Promise.race([generationTask, timeout]);
                if (timeoutId !== null) window.clearTimeout(timeoutId);
                if (generated) message = generated;
              }
            }
          }
        }

        if (
          generation !== djSpeechGenerationRef.current ||
          !partyMode ||
          !djVoiceEnabled ||
          !isPlaying ||
          voiceSessionActiveRef.current
        ) {
          if (djAnnouncementPendingTrackRef.current === trackId) {
            djAnnouncementPendingTrackRef.current = null;
          }
          return;
        }
        if (!message) {
          djAnnouncementPendingTrackRef.current = null;
          return;
        }

        lastAnnouncedTrackRef.current = trackId;
        djAnnouncementPendingTrackRef.current = null;
        const utterance = new SpeechSynthesisUtterance(message);
        const preferredLocale = getDeviceSpeechLocale();
        utterance.lang = preferredLocale;
        utterance.rate = musicDirection.energy === "up" ? 1.07 : 0.99;
        utterance.pitch = musicDirection.energy === "up" ? 1.07 : 1.02;
        try {
          const selectedVoice = selectSpeechSynthesisVoice(speech.getVoices(), preferredLocale);
          if (selectedVoice) {
            utterance.voice = selectedVoice;
            utterance.lang = selectedVoice.lang || preferredLocale;
          }
        } catch {
          // Keep the resolved device locale and let the speech engine choose.
        }

        const start = () => {
          if (generation !== djSpeechGenerationRef.current) return;
          const mutedForVoice = voiceSessionActiveRef.current;
          utterance.volume = mutedForVoice ? 0 : 1;
          djSpeechActiveRef.current = !mutedForVoice;
          djMixEngineRef.current?.setInteractionActive(mutedForVoice || djSpeechActiveRef.current);
        };
        const finish = () => {
          if (generation !== djSpeechGenerationRef.current) return;
          djSpeechActiveRef.current = false;
          activeDjUtteranceRef.current = null;
          djMixEngineRef.current?.setInteractionActive(voiceSessionActiveRef.current);
        };
        utterance.onstart = start;
        utterance.onend = finish;
        utterance.onerror = finish;
        utterance.onpause = finish;
        utterance.onresume = start;
        activeDjUtteranceRef.current = utterance;
        speech.speak(utterance);
        const history = [
          ...recentAnnouncements,
          message,
        ].slice(-8);
        hbgCore.remember("vibra.autodj.voice.history", history);
      } catch {
        if (generation === djSpeechGenerationRef.current) {
          djSpeechActiveRef.current = false;
          activeDjUtteranceRef.current = null;
          djAnnouncementPendingTrackRef.current = null;
          djMixEngineRef.current?.setInteractionActive(voiceSessionActiveRef.current);
        }
      }
    })();

    return () => {
      if (generation === djSpeechGenerationRef.current) {
        djSpeechGenerationRef.current += 1;
        if (djAnnouncementPendingTrackRef.current === trackId) {
          djAnnouncementPendingTrackRef.current = null;
        }
        const activeUtterance = activeDjUtteranceRef.current;
        if (activeUtterance) activeUtterance.volume = 0;
        djSpeechActiveRef.current = false;
        djMixEngineRef.current?.setInteractionActive(voiceSessionActiveRef.current);
      }
    };
  }, [
    partyMode,
    djVoiceEnabled,
    isPlaying,
    currentTrack?.id,
    currentTrack?.title,
    currentTrack?.artist,
    musicDirection.energy,
    musicDirection.goal,
    activeMode,
    voiceSessionActive,
    djSpeechRetryTick,
  ]);

  const handleLyricsImport = async (file: File) => {
    const trackId = currentIdRef.current;
    if (!trackId) {
      setLyricsStatus("Selecciona una canción antes de importar la letra.");
      return;
    }
    if (file.size > 512 * 1024) {
      setLyricsStatus("La letra supera el límite local de 512 KB.");
      return;
    }
    try {
      const source = await file.text();
      const format = file.name.toLowerCase().split(".").pop() ?? "txt";
      const parsed = parseLyricsFile(source, file.name, currentTrack?.duration ?? 0);
      if (!parsed.length) throw new Error("El archivo no contiene líneas de letra reconocibles (.lrc, .txt o .srt).");
      await saveTrackLyrics(trackId, JSON.stringify({ format, source }));
      if (currentIdRef.current === trackId) {
        setLyricLines(parsed);
        setLyricsStatus(format === "txt"
          ? `Letra TXT guardada localmente · sincronización estimada · ${parsed.length} líneas`
          : format === "srt"
            ? `SRT convertido y guardado localmente · ${parsed.length} líneas`
            : `Letra LRC guardada sin conexión · ${parsed.length} líneas`);
      }
    } catch (cause) {
      setLyricsStatus(cause instanceof Error ? cause.message : "No se pudo importar la letra.");
    }
  };
  const searchMusicSource = async () => {
    const query = sourceQuery.trim();
    if (!query) { setSourceStatus("Dime el nombre de una canción, artista o estilo musical."); return; }
    setSourceLoading(true);
    setSourceStatus("Buscando en tu biblioteca y en los catálogos gratuitos disponibles…");
    try {
      const normalizedQuery = normalizeMusicText(query);
      const catalogQuery = normalizeMusicText(normalizeMusicDiscoveryQuery(query));
      const local = tracksRef.current.filter((track) => {
        const metadata = normalizeMusicText(`${track.title} ${track.artist} ${track.album}`);
        const queryTokens = catalogQuery.split(" ").filter((token) => token.length > 1);
        return metadata.includes(normalizedQuery) || (queryTokens.length > 0 && queryTokens.every((token) => metadata.includes(token)));
      });
      const catalog = await searchFreeMusicCatalog(query, jamendoClientId);
      const remoteOnly = catalog.tracks.filter((track) =>
        !local.some((item) => normalizeMusicText(item.title + "|" + item.artist) === normalizeMusicText(track.title + "|" + track.artist))
      );
      setSmartSearchLocalResults(local);
      setSourceResults(remoteOnly);
      const notices = [
        catalog.unavailableSources.length ? "Algunas fuentes todavía no están configuradas." : "",
        catalog.errors.length ? "Una fuente no respondió; conservé los resultados de las demás." : "",
      ].filter(Boolean);
      const count = local.length + remoteOnly.length;
      setSourceStatus(count
        ? `${count} resultados encontrados${notices.length ? ". " + notices.join(" ") : "."} Elige una canción para reproducir.`
        : `No encontré coincidencias. Prueba otro título, artista o estilo.${notices.length ? " " + notices.join(" ") : ""}`);
    } catch (cause) {
      setSmartSearchLocalResults([]);
      setSourceResults([]);
      setSourceStatus(cause instanceof Error ? cause.message : "No se pudo completar la búsqueda musical.");
    } finally { setSourceLoading(false); }
  };

  const addAndPlaySourceTrack = async (result: VIBRASourceTrack) => {
    const id = "source:" + result.source + ":" + result.id;
    const meta: TrackMeta = {
      id, title: result.title, artist: result.artist, album: "Música online",
      duration: result.duration, size: 0, type: "audio/mpeg", importedAt: Date.now(),
      source: result.source, streamUrl: result.streamUrl, externalUrl: result.externalUrl,
      licenseUrl: result.licenseUrl, artworkUrl: result.artworkUrl,
    };
    try {
      await saveTrackMeta(meta);
      const next = [...tracksRef.current.filter((track) => track.id !== id), meta];
      tracksRef.current = next; setTracks(next);
      setSourceStatus("Añadida a Biblioteca · " + meta.title + ". Preparando reproducción real.");
      const started = await playTrack(id);
      if (!started) setSourceStatus("La fuente respondió, pero el navegador no pudo iniciar el audio. Revisa CORS/conexión y vuelve a intentar.");
    } catch (cause) { setSourceStatus(cause instanceof Error ? cause.message : "No se pudo añadir la pista a Biblioteca."); }
  };

  const applyKaraokePlaybackRate = (rate: number) => {
    const safeRate = Math.max(0.75, Math.min(1.25, Number.isFinite(rate) ? rate : 1));
    setKaraokePlaybackRate(safeRate);
    const engine = djMixEngineRef.current;
    const audios = engine ? [...engine.allAudios] : audioRef.current ? [audioRef.current] : [];
    for (const audio of audios) { audio.playbackRate = safeRate; try { audio.preservesPitch = false; } catch { /* browser-specific pitch control */ } }
  };

  useEffect(() => {
    if (karaokeCountdown === null) return;
    const timeout = window.setTimeout(() => {
      if (karaokeCountdown <= 1) {
        setKaraokeCountdown(null);
        if ("speechSynthesis" in window) {
          const utterance = new SpeechSynthesisUtterance("Entra en");
          utterance.lang = getDeviceSpeechLocale();
          window.speechSynthesis.speak(utterance);
        }
      } else setKaraokeCountdown((value) => value === null ? null : value - 1);
    }, 1000);
    return () => window.clearTimeout(timeout);
  }, [karaokeCountdown]);

  useEffect(() => {
    if (!karaokeRepeatEnabled || lyricLines.length === 0) return;
    const engine = djMixEngineRef.current;
    const audios = engine ? [...engine.allAudios] : audioRef.current ? [audioRef.current] : [];
    const onTimeUpdate = (event: Event) => {
      const audio = event.currentTarget as HTMLAudioElement;
      if (audio !== audioRef.current) return;
      const index = findActiveLyricIndex(lyricLines, audio.currentTime);
      if (index < 0) return;
      const start = lyricLines[index].timeMs / 1000;
      const end = lyricLines[index + 1] ? lyricLines[index + 1].timeMs / 1000 : audio.duration;
      if (Number.isFinite(end) && end > start && audio.currentTime >= end - 0.05) audio.currentTime = start;
    };
    audios.forEach((audio) => audio.addEventListener("timeupdate", onTimeUpdate));
    return () => audios.forEach((audio) => audio.removeEventListener("timeupdate", onTimeUpdate));
  }, [karaokeRepeatEnabled, lyricLines, currentId]);

  const plannedNextTrack = useMemo(() => {
    if (autoDjEnabled || partyMode) {
      const sessionIds = autoDjQueueIdsRef.current;
      const candidatePool = sessionIds ? tracks.filter((track) => sessionIds.includes(track.id)) : tracks;
      return selectNextAutoDjTrack(candidatePool, currentId, recentTrackIds, { ...musicDirection, mood: partyMode ? undefined : activeMode });
    }
    const normalQueue = resolveNormalPlaybackQueueIds(normalQueueIds, tracks.map((track) => track.id));
    const nextId = selectNextPlaybackId(normalQueue, currentId, shuffleEnabled, repeatMode, recentTrackIds);
    return nextId ? tracks.find((track) => track.id === nextId) ?? null : null;
  }, [tracks, currentId, recentTrackIds, musicDirection, analysisRevision, autoDjEnabled, partyMode, activeMode, normalQueueIds, shuffleEnabled, repeatMode]);
  plannedNextTrackRef.current = plannedNextTrack;
  // DJ transitions belong exclusively to the single DJ VIBRA / Modo Fiesta console.
  // The ordinary player uses a single active deck and advances only on ended.
  djTransitionEnabledRef.current = shouldUseDjTransitions(autoDjEnabled, partyMode);

  djTransitionCheckRef.current = (audio) => {
    const engine = djMixEngineRef.current;
    const candidate = plannedNextTrackRef.current;
    if (!engine || !djTransitionEnabledRef.current || activeSequenceRef.current || audio !== engine.activeAudio || !Number.isFinite(audio.duration) || audio.duration <= 0) return;

    if (!engine.isTransitioning && djCrossfadeStartedRef.current) {
      djCrossfadeStartedRef.current = false;
      djPreparedTrackIdRef.current = null;
    }
    if (!candidate || candidate.id === currentIdRef.current) {
      if (djPreparedTrackIdRef.current) {
        engine.clearPreparedNext();
        djPreparedTrackIdRef.current = null;
      }
      setDjMixStatus("standby");
      return;
    }

    if (djPreparedTrackIdRef.current && djPreparedTrackIdRef.current !== candidate.id) {
      engine.clearPreparedNext();
      djPreparedTrackIdRef.current = null;
    }
    const fadeSeconds = Math.min(8, Math.max(1.5, audio.duration * 0.15));
    const remaining = audio.duration - audio.currentTime;

    if (
      remaining <= fadeSeconds &&
      djPreparedTrackIdRef.current === candidate.id &&
      !djCrossfadeStartedRef.current
    ) {
      djCrossfadeStartedRef.current = true;
      setDjMixStatus("mixing");
      const outgoingId = currentIdRef.current;
      const transitionSeconds = Math.max(0.5, Math.min(fadeSeconds, remaining));
      void engine.crossfadeToNext(transitionSeconds * 1000).then((started) => {
        if (!started) {
          djCrossfadeStartedRef.current = false;
          engine.clearPreparedNext();
          djPreparedTrackIdRef.current = null;
          setDjMixStatus("standby");
          return;
        }
        audioRef.current = engine.activeAudio;
        currentIdRef.current = candidate.id;
        setCurrentId(candidate.id);
        setRecentTrackIds((previous) => [candidate.id, ...previous.filter((id) => id !== candidate.id)].slice(0, 5000));
        hbgCore.setContext("music.currentTrack", candidate);
        hbgCore.setContext("music.currentTrackReason", autoDjEnabled || partyMode
          ? explainAutoDjSelection(tracksRef.current.find((track) => track.id === outgoingId) ?? null, candidate, musicDirection)
          : "Siguiente canción de la cola normal, preparada antes de terminar la pista actual.");
        playbackPositionRef.current = engine.activeAudio.currentTime || 0;
        setCurrentTime(engine.activeAudio.currentTime || 0);
        setDuration(engine.activeAudio.duration || candidate.duration || 0);
        setProgress(0);
        djPreparedTrackIdRef.current = null;
        if (outgoingId !== currentIdRef.current) setIsPlaying(true);
        window.setTimeout(() => {
          if (!engine.isTransitioning && djTransitionEnabledRef.current) setDjMixStatus("standby");
        }, transitionSeconds * 1000 + 120);
      });
      return;
    }

    if (
      remaining <= fadeSeconds + 18 &&
      !djPreparedTrackIdRef.current &&
      djPreparingTrackIdRef.current !== candidate.id
    ) {
      djPreparingTrackIdRef.current = candidate.id;
      setDjMixStatus("preloading");
      void (async () => {
        try {
          const blob = await getAudioBlob(candidate.id);
          const source = blob ?? candidate.streamUrl;
          if (
            !source ||
            !djTransitionEnabledRef.current ||
            plannedNextTrackRef.current?.id !== candidate.id ||
            currentIdRef.current === candidate.id
          ) return;
          const ready = await engine.prepareNext(source);
          if (ready) {
            const currentBpm = (currentTrack?.bpmConfidence ?? 0) >= 0.4 && currentTrack?.bpm
              ? currentTrack.bpm * (engine.activeAudio.playbackRate || 1)
              : null;
            const nextBpm = (candidate.bpmConfidence ?? 0) >= 0.4 ? candidate.bpm : null;
            engine.setIncomingTempoMatch(currentBpm, nextBpm);
          }
          if (ready && plannedNextTrackRef.current?.id === candidate.id && djTransitionEnabledRef.current) {
            djPreparedTrackIdRef.current = candidate.id;
            setDjMixStatus("ready");
          } else if (ready) {
            engine.clearPreparedNext();
            setDjMixStatus("standby");
          }
        } catch {
          // A failed preload leaves the current deck playing; ended() uses normal auto-advance.
        } finally {
          if (djPreparingTrackIdRef.current === candidate.id) {
            djPreparingTrackIdRef.current = null;
            if (djPreparedTrackIdRef.current !== candidate.id) setDjMixStatus("standby");
          }
        }
      })();
    }
  };

  useEffect(() => {
    if (autoDjEnabled || partyMode) return;
    djMixEngineRef.current?.clearPreparedNext();
    djPreparedTrackIdRef.current = null;
    djPreparingTrackIdRef.current = null;
  }, [autoDjEnabled, partyMode]);

  useEffect(() => {
    // Publish one validated player snapshot; VIBRA still owns playback and audio state.
    hbgCore.setPlayerState({
      trackId: currentId,
      isPlaying,
      volume,
    });
    hbgCore.setContext("music.currentTrack", currentTrack);
    hbgCore.setContext("music.isPlaying", isPlaying);
  }, [currentId, currentTrack, isPlaying, volume]);
  useEffect(() => setDirectionInput(musicDirection.goal), [musicDirection.goal]);

  // Load all tracks from IndexedDB on mount
  useEffect(() => {
    getAllTrackMeta()
      .then((metas) => {
        const sorted = [...metas].sort((a, b) => a.importedAt - b.importedAt);
        setTracks(sorted);
      })
    .catch((cause) => {
      setTracks([]);
      setError(cause instanceof Error ? `No se pudo leer la biblioteca local: ${cause.message}` : "No se pudo leer la biblioteca local.");
    });
  }, []);

  // The full-device scan is explicit: VIBRA never starts importing audio just because the screen opened.
  useEffect(() => {
    if (!getAndroidBridge()) return;
    const onPermission = (event: Event) => {
      const detail = (event as CustomEvent<{ granted?: boolean }>).detail;
      if (detail?.granted && pendingAndroidScanRef.current) {
        pendingAndroidScanRef.current = false;
        startAndroidDeviceScanRef.current?.();
      } else if (detail?.granted) {
        setDeviceScanStatus("PERMISO CONCEDIDO · PULSA ESCANEAR DISPOSITIVO CUANDO QUIERAS.");
      } else {
        pendingAndroidScanRef.current = false;
        setDeviceScanStatus("PERMISO DE AUDIO NO CONCEDIDO · LA BIBLIOTECA NO SE MODIFICÓ.");
        pendingAndroidScanResolveRef.current?.({
          status: "permission-denied", imported: 0, alreadyRegistered: 0, exactDuplicates: 0, failed: 0, total: tracksRef.current.length,
        });
        pendingAndroidScanResolveRef.current = null;
      }
    };
    window.addEventListener("hbg:audio-permission", onPermission);
    return () => window.removeEventListener("hbg:audio-permission", onPermission);
  }, []);

  // Restore an interrupted scan as PAUSED. Never resume analysis automatically on app launch.
  useEffect(() => {
    let cancelled = false;
    getAppState<LibraryScanCheckpoint>(LIBRARY_SCAN_CHECKPOINT_KEY)
      .then((checkpoint) => {
        if (cancelled || !checkpoint || checkpoint.queueIds.length === 0) return;
        libraryScanCheckpointRef.current = checkpoint;
        libraryScanQueueRef.current = [...checkpoint.queueIds];
        setLibraryScanProgress({
          processed: checkpoint.processed,
          total: checkpoint.total,
          failed: checkpoint.failed,
          currentTitle: "",
        });
        setLibraryScanStatus("paused");
      })
      .catch(() => {
        if (!cancelled) setError("No se pudo recuperar el progreso del escaneo anterior.");
      });
    return () => { cancelled = true; };
  }, []);

  // Auto DJ inicia el análisis local progresivo cuando se activa; nunca bloquea la reproducción.

  // Recover Auto DJ metadata without autoplay. The user must explicitly resume the session.
  useEffect(() => {
    let cancelled = false;
    void getAppState(AUTO_DJ_SESSION_CHECKPOINT_KEY).then((savedValue) => {
      const saved = savedValue as AutoDjSessionCheckpoint | null;
      if (cancelled || !saved || saved.version !== 1) return;
      if (
        typeof saved.currentTrackId !== "string" ||
        !Number.isFinite(saved.currentTime) ||
        !Array.isArray(saved.queueIds) ||
        !Array.isArray(saved.recentTrackIds) ||
        !saved.direction ||
        typeof saved.direction.goal !== "string"
      ) return;
      setSavedAutoDjSession({
        ...saved,
        currentTime: Math.max(0, saved.currentTime),
        queueIds: saved.queueIds.filter((id) => typeof id === "string") as string[],
        recentTrackIds: saved.recentTrackIds.filter((id) => typeof id === "string").slice(0, 5000) as string[],
        wasPlaying: false,
      });
    }).catch(() => undefined);
    return () => { cancelled = true; };
  }, []);

  // Persist config; playback remains usable even when browser storage is unavailable.
  useEffect(() => {
    if (!writeStoredValue(STORAGE_KEYS.mood, activeMode)) setError("No se pudo guardar el modo musical en este dispositivo.");
  }, [activeMode]);
  useEffect(() => {
    hbgCore.setContext("music.volume", volume);
    applyVibraVolume(getCurrentAudioDuckingFactor());
    if (!writeStoredValue(STORAGE_KEYS.volume, String(volume))) setError("No se pudo guardar el volumen en este dispositivo.");
  }, [volume]);
  useEffect(() => {
    if (!writeStoredValue(STORAGE_KEYS.favorites, JSON.stringify([...favorites]))) setError("No se pudieron guardar los favoritos.");
  }, [favorites]);
  useEffect(() => {
    if (!writeStoredValue(STORAGE_KEYS.playlists, JSON.stringify(playlists))) setError("No se pudieron guardar las playlists.");
  }, [playlists]);
  useEffect(() => {
    if (currentId && !writeStoredValue(STORAGE_KEYS.trackId, currentId)) setError("No se pudo guardar la canción seleccionada.");
  }, [currentId]);

  useEffect(() => {
    if (tracks.length === 0) return;
    setNormalQueueIds((current) => {
      const available = new Set(tracks.map((track) => track.id));
      const retained = current.filter((id) => available.has(id));
      const additions = tracks.map((track) => track.id).filter((id) => !retained.includes(id));
      return [...retained, ...additions];
    });
  }, [tracks]);

  useEffect(() => {
    if (!writeStoredValue(STORAGE_KEYS.normalQueue, JSON.stringify(normalQueueIds))) {
      setError("No se pudo guardar el orden de la cola del reproductor.");
    }
  }, [normalQueueIds]);
  useEffect(() => {
    const saved =
      writeStoredValue("hbg_vibra_music_direction", JSON.stringify(musicDirection)) &&
      writeStoredValue(STORAGE_KEYS.autoDj, String(autoDjEnabled)) &&
      writeStoredValue(STORAGE_KEYS.partyMode, String(partyMode)) &&
      writeStoredValue(STORAGE_KEYS.shuffle, String(shuffleEnabled)) &&
      writeStoredValue(STORAGE_KEYS.repeat, repeatMode) &&
      writeStoredValue(STORAGE_KEYS.recentTrackIds, JSON.stringify(recentTrackIds));
    if (!saved) setError("No se pudieron guardar las preferencias de sesión musical.");
  }, [autoDjEnabled, musicDirection, partyMode, recentTrackIds, repeatMode, shuffleEnabled]);

  useEffect(()=>{if(!writeStoredValue(STORAGE_KEYS.equalizer,JSON.stringify(eqValues)))setError("No se pudo guardar la configuración del ecualizador.");equalizerFiltersRef.current.forEach((filter,index)=>{const value=eqValues[EQ_BANDS[index]]??50;filter.gain.value=eqEnabled?((value-50)/50)*15:0;});if(bassFilterRef.current)bassFilterRef.current.gain.value=eqEnabled?((eqBass-50)/50)*12:0;},[eqValues,eqEnabled,eqBass]);
  useEffect(()=>{writeStoredValue("hbg_vibra_eq_preset",eqPreset);writeStoredValue("hbg_vibra_eq_enabled",String(eqEnabled));writeStoredValue("hbg_vibra_eq_reverb",eqReverb);writeStoredValue("hbg_vibra_eq_bass",String(eqBass));writeStoredValue("hbg_vibra_eq_virtualizer",String(eqVirtualizer));},[eqPreset,eqEnabled,eqReverb,eqBass,eqVirtualizer]);
  useEffect(()=>{const context=audioContextRef.current;const node=reverbConvolverRef.current;if(context&&node)node.buffer=createVibraReverbImpulse(context,eqReverb);},[eqReverb]);
  useEffect(()=>{if(sleepTimerRef.current!==null)window.clearTimeout(sleepTimerRef.current);sleepTimerRef.current=null;if(sleepTimerMinutes<=0)return;sleepTimerRef.current=window.setTimeout(()=>{djMixEngineRef.current?.pauseAll();if(!djMixEngineRef.current)audioRef.current?.pause();setIsPlaying(false);setSleepTimerMinutes(0);},sleepTimerMinutes*60*1000);return()=>{if(sleepTimerRef.current!==null)window.clearTimeout(sleepTimerRef.current);sleepTimerRef.current=null;};},[sleepTimerMinutes]);

  // Load audio from IndexedDB and play
  const loadTrack = useCallback(async (id: string, autoPlay = false, startTime = 0): Promise<boolean> => {
    const requestId = ++loadGenerationRef.current;
    if (id) writeStoredValue(STORAGE_KEYS.trackId, id);
    writeStoredValue(STORAGE_KEYS.trackTime, String(Number.isFinite(startTime) ? Math.max(0, startTime) : 0));
    cancelPendingLoadRef.current?.();
    setError(null);
    setLoading(true);
    setProgress(0);
    setCurrentTime(0);
    setDuration(0);

    try {
      const blob = await getAudioBlob(id);
      const trackMeta = tracksRef.current.find((track) => track.id === id);
      const remoteUrl = !blob ? trackMeta?.streamUrl : undefined;
      if (requestId !== loadGenerationRef.current) return false;
      if (!blob && !remoteUrl) throw new Error("Archivo no encontrado en la biblioteca");

      const engine = djMixEngineRef.current;
      let audio = audioRef.current;
      if (!audio) throw new Error("El reproductor de audio no está disponible");

      if (engine) {
        engine.clearPreparedNext();
        djPreparedTrackIdRef.current = null;
        djPreparingTrackIdRef.current = null;
        djCrossfadeStartedRef.current = false;
        const loadedAudio = await engine.loadActive(blob ?? remoteUrl!, startTime, autoPlay);
        if (requestId !== loadGenerationRef.current) return false;
        if (!loadedAudio) throw new Error("No se pudo preparar la canción en el deck activo");
        audio = loadedAudio;
        audioRef.current = loadedAudio;
        currentUrlRef.current = null;
      } else {
        if (currentUrlRef.current) URL.revokeObjectURL(currentUrlRef.current);
        if (blob) {
          const url = URL.createObjectURL(blob);
          currentUrlRef.current = url;
          audio.crossOrigin = "anonymous";
          audio.src = url;
        } else {
          currentUrlRef.current = null;
          audio.crossOrigin = "anonymous";
          audio.src = remoteUrl!;
        }
        applyVibraVolume(getCurrentAudioDuckingFactor());

        await new Promise<void>((resolve, reject) => {
          let settled = false;
          const cleanup = () => {
            if (settled) return;
            settled = true;
            clearTimeout(timeout);
            audio!.removeEventListener("canplay", onReady);
            audio!.removeEventListener("error", onErr);
            if (cancelPendingLoadRef.current === cancelLoad) cancelPendingLoadRef.current = null;
          };
          const timeout = setTimeout(() => {
            cleanup();
            reject(new Error("La canción tardó demasiado en cargar"));
          }, 12000);
          const onReady = () => { cleanup(); resolve(); };
          const onErr = () => { cleanup(); reject(new Error("Error al cargar el audio")); };
          const cancelLoad = () => { cleanup(); resolve(); };
          cancelPendingLoadRef.current = cancelLoad;
          audio!.addEventListener("canplay", onReady);
          audio!.addEventListener("error", onErr);
          audio!.load();
          if (audio!.readyState >= 3) onReady();
        });
        if (requestId !== loadGenerationRef.current) return false;
        if (startTime > 0 && isFinite(startTime)) audio.currentTime = startTime;
        if (autoPlay) {
          await audioContextRef.current?.resume();
          if (djMixEngineRef.current) await djMixEngineRef.current.resumeActive();
          else await audio.play();
          if (requestId !== loadGenerationRef.current) return false;
          setIsPlaying(true);
        }
      }

      setDuration(audio.duration || 0);
      return true;
    } catch (e) {
      if (requestId !== loadGenerationRef.current) return false;
      const msg = e instanceof Error ? e.message : "Error desconocido";
      console.error("[VIBRA] No se pudo preparar o iniciar la pista seleccionada.", {
        trackId: id,
        source: audioRef.current?.currentSrc || audioRef.current?.src || "(sin src)",
        error: e,
      });
      setError(msg);
      setIsPlaying(audioRef.current?.paused === false);
      return false;
    } finally {
      if (requestId === loadGenerationRef.current) setLoading(false);
    }
  }, []);
  loadTrackRef.current = loadTrack;

  // Two-deck playback graph: both decks share EQ/analyser/master processing.
  // If Web Audio is unavailable, VIBRA keeps the single-element compatibility path.
  useEffect(() => {
    let context: AudioContext | null = null;
    let engine: VibraDjMixEngine | null = null;
    let audio: HTMLAudioElement;
    let filters: BiquadFilterNode[] = [];
    let bassFilter: BiquadFilterNode | null = null;
    let reverbConvolver: ConvolverNode | null = null;
    let analyser: AnalyserNode | null = null;
    let outputGain: GainNode | null = null;

    removeSharedVibraAudioListeners?.();
    removeSharedVibraAudioListeners = null;

    if (sharedVibraAudioRuntime) {
      ({ context, engine, filters, bassFilter, reverbConvolver, analyser, outputGain } = sharedVibraAudioRuntime);
      audio = engine?.activeAudio ?? sharedVibraAudioRuntime.fallbackAudio ?? new Audio();
    } else try {
      // Long-form music favors stable playback buffers over minimum interaction latency.
      context = new AudioContext({ latencyHint: "playback" });
      filters=EQ_BANDS.map((band,index)=>{const filter=context!.createBiquadFilter();filter.frequency.value=EQ_FREQUENCIES[index];filter.type=index===0?"lowshelf":index===EQ_BANDS.length-1?"highshelf":"peaking";filter.Q.value=filter.type==="peaking"?1:.7;filter.gain.value=eqEnabled?((eqValues[band]-50)/50)*15:0;return filter;});
      bassFilter=context.createBiquadFilter();bassFilter.type="lowshelf";bassFilter.frequency.value=120;bassFilter.gain.value=eqEnabled?((eqBass-50)/50)*12:0;
      reverbConvolver=context.createConvolver();reverbConvolver.buffer=createVibraReverbImpulse(context,eqReverb);
      analyser = context.createAnalyser();
      analyser.fftSize = 64;
      outputGain = context.createGain();
      outputGain.gain.value = getCurrentAudioDuckingFactor();

      if (!bassFilter || !reverbConvolver || !analyser || !outputGain) {
        throw new Error("No se pudo completar la cadena de procesamiento de audio.");
      }
      engine = new VibraDjMixEngine(context);
      engine.setMasterVolume(normalizeVibraVolumePercent(volumeRef.current));
      engine.connectMusicChain([...filters, bassFilter, reverbConvolver, analyser, outputGain]);
      djMixEngineRef.current = engine;
      audio = engine.activeAudio;
      audio.volume = 1;
      playbackGainRef.current = outputGain;
      audioContextRef.current = context;
      equalizerFiltersRef.current = filters;
      bassFilterRef.current=bassFilter;reverbConvolverRef.current=reverbConvolver;
      setAudioAnalyser(analyser);
    } catch {
      engine?.destroy();
      engine = null;
      djMixEngineRef.current = null;
      filters = [];
      playbackGainRef.current = null;
      equalizerFiltersRef.current = [];
      bassFilterRef.current=null;reverbConvolverRef.current=null;
      setAudioAnalyser(null);
      audio = new Audio();
      audio.preload = "auto";
      audio.volume = calculateEffectiveAudioVolume(normalizeVibraVolumePercent(volumeRef.current), getCurrentAudioDuckingFactor());
      audioContextRef.current = null;
      if (context) void context.close().catch(() => undefined);
    }

    sharedVibraAudioRuntime = {
      context,
      engine,
      fallbackAudio: engine ? null : audio,
      filters,
      bassFilter,
      reverbConvolver,
      analyser,
      outputGain,
    };
    audioRef.current = audio;
    djMixEngineRef.current = engine;
    audioContextRef.current = context;
    playbackGainRef.current = outputGain;
    equalizerFiltersRef.current = filters;
    bassFilterRef.current = bassFilter;
    reverbConvolverRef.current = reverbConvolver;
    setAudioAnalyser(analyser);
    const managedAudios = engine ? [...engine.allAudios] : [audio];
    const onTimeUpdate = (target: HTMLAudioElement) => {
      if (target !== audioRef.current) return;
      if (target.duration && isFinite(target.duration)) {
        playbackPositionRef.current = target.currentTime;
        setCurrentTime(target.currentTime);
        setProgress(target.currentTime / target.duration);
      }
      djTransitionCheckRef.current(target);
      const now = Date.now();
      if (!target.paused && now - lastPlaybackCheckpointAtRef.current >= 4000) {
        lastPlaybackCheckpointAtRef.current = now;
        persistPlaybackCheckpoint(target, true);
      }
    };
    const onDurationChange = (target: HTMLAudioElement) => {
      if (target === audioRef.current && isFinite(target.duration)) setDuration(target.duration);
    };
    const onEnded = (target: HTMLAudioElement) => {
      if (target !== audioRef.current) return;
      lastKnownPlayingRef.current = false;
      setIsPlaying(false);
      playbackPositionRef.current = 0;
      setProgress(0);
      setCurrentTime(0);
      writeStoredValue(STORAGE_KEYS.trackTime, "0");
      writeStoredValue(STORAGE_KEYS.resumeAfterInterruption, "false");
      autoAdvanceInProgressRef.current = false;
      const endedTrackId = currentIdRef.current;
      window.setTimeout(() => {
        if (audioRef.current !== target || currentIdRef.current !== endedTrackId) return;
        if (!target.ended) return;
        autoAdvanceRef.current();
      }, 0);
    };
    const onError = (target: HTMLAudioElement) => {
      if (target !== audioRef.current) return;
      console.error("[VIBRA] Falló la fuente de audio HTMLAudioElement.", {
        source: target.currentSrc || target.src,
        mediaErrorCode: target.error?.code,
        mediaErrorMessage: target.error?.message,
      });
      setError("Error de reproducción — intenta reimportar el archivo");
      setIsPlaying(false);
    };
    const onPlay = (target: HTMLAudioElement) => {
      if (target !== audioRef.current) return;
      lastKnownPlayingRef.current = true;
      setIsPlaying(true);
    };
    const onPause = (target: HTMLAudioElement) => {
      if (target !== audioRef.current) return;
      playbackPositionRef.current = target.currentTime || playbackPositionRef.current;
      if (backgroundResumeSuppressedRef.current) lastKnownPlayingRef.current = false;
      setIsPlaying(false);
    };
    const listeners = managedAudios.map((target) => {
      const time = () => onTimeUpdate(target);
      const duration = () => onDurationChange(target);
      const ended = () => onEnded(target);
      const error = () => onError(target);
      const play = () => onPlay(target);
      const pause = () => onPause(target);
      target.addEventListener("timeupdate", time);
      target.addEventListener("durationchange", duration);
      target.addEventListener("ended", ended);
      target.addEventListener("error", error);
      target.addEventListener("play", play);
      target.addEventListener("pause", pause);
      return { target, time, duration, ended, error, play, pause };
    });

    const removeListeners = () => {
      for (const listener of listeners) {
        listener.target.removeEventListener("timeupdate", listener.time);
        listener.target.removeEventListener("durationchange", listener.duration);
        listener.target.removeEventListener("ended", listener.ended);
        listener.target.removeEventListener("error", listener.error);
        listener.target.removeEventListener("play", listener.play);
        listener.target.removeEventListener("pause", listener.pause);
      }
    };
    removeSharedVibraAudioListeners = removeListeners;
    if (!audio.paused) {
      setIsPlaying(true);
      setCurrentTime(audio.currentTime);
      if (Number.isFinite(audio.duration)) setDuration(audio.duration);
      playbackPositionRef.current = audio.currentTime;
    }

    return () => {
      if (audioRef.current) persistPlaybackCheckpoint(audioRef.current, true);
    };

  }, []);

  // Register VIBRA once. The callback reads the latest user volume through volumeRef.
  useEffect(() => registerAudioOutput("vibra.playback", applyVibraVolume), []);

  // Mobile speech capture can interrupt browser media focus. Remember whether VIBRA
  // was playing and restore that same media position when the complete voice session ends.
  useEffect(() => registerAudioSessionLifecycle("vibra.playback", {
    onStart: () => {
      voiceSessionActiveRef.current = true;
      setVoiceSessionActive(true);
      if (activeDjUtteranceRef.current) {
        activeDjUtteranceRef.current.volume = 0;
        djSpeechActiveRef.current = false;
      }
      djMixEngineRef.current?.setInteractionActive(true);
      const audio = audioRef.current;
      voicePlaybackSnapshotRef.current = audio
        ? { wasPlaying: !audio.paused && !audio.ended, currentTime: audio.currentTime || 0, audio }
        : null;
      void audioContextRef.current?.resume().catch(() => undefined);
    },
    onEnd: (shouldRestorePlayback) => {
      voiceSessionActiveRef.current = false;
      setVoiceSessionActive(false);
      djMixEngineRef.current?.setInteractionActive(djSpeechActiveRef.current);
      const snapshot = voicePlaybackSnapshotRef.current;
      voicePlaybackSnapshotRef.current = null;
      const audio = audioRef.current;
      if (!shouldRestorePlayback || !snapshot?.wasPlaying || !audio || !audio.paused || audio.ended) return;

      // If no deck transition occurred, recover a mobile browser's reset position.
      if (snapshot.audio === audio && audio.currentTime + 1 < snapshot.currentTime) {
        try {
          audio.currentTime = snapshot.currentTime;
          playbackPositionRef.current = snapshot.currentTime;
        } catch {
          // The media may no longer be seekable; still attempt an in-place resume.
        }
      }
      void (async () => {
        try {
          await audioContextRef.current?.resume();
          if (djMixEngineRef.current) await djMixEngineRef.current.resumeActive();
          else await audio.play();
        } catch {
          // The browser may retain audio focus until its capture pipeline fully closes.
          // The next explicit play command will retry without reloading the track.
        }
      })();
    },
    // Preserve the current song and position, fade out, then pause before the PWA reloads.
    onBeforeUpdate: async () => {
      const audio = audioRef.current;
      if (!audio) return;
      const snapshot = {
        trackId: currentIdRef.current,
        wasPlaying: !audio.paused && !audio.ended,
        currentTime: Number.isFinite(audio.currentTime) ? audio.currentTime : playbackPositionRef.current,
        audio,
        djTransitionEnabled: djTransitionEnabledRef.current,
      };
      updatePlaybackSnapshotRef.current = snapshot;
      if (snapshot.trackId) writeStoredValue(STORAGE_KEYS.trackId, snapshot.trackId);
      writeStoredValue(STORAGE_KEYS.trackTime, String(snapshot.currentTime));
      writeStoredValue(STORAGE_KEYS.resumeAfterInterruption, snapshot.wasPlaying ? "true" : "false");
      if (snapshot.wasPlaying) {
        // Flush the exact update-time position and Auto DJ queue before the PWA reloads.
        persistPlaybackCheckpoint(audio, true);
        await autoDjSessionWritePromiseRef.current?.catch(() => undefined);
      }
      if (!snapshot.wasPlaying) return;

      djTransitionEnabledRef.current = false;
      const engine = djMixEngineRef.current;
      engine?.clearPreparedNext();
      djPreparedTrackIdRef.current = null;
      djPreparingTrackIdRef.current = null;
      if (engine) engine.setMasterVolume(0);
      else audio.volume = 0;

      await new Promise<void>((resolve) => window.setTimeout(resolve, 350));
      const activeAudio = audioRef.current ?? audio;
      const finalPosition = Number.isFinite(activeAudio.currentTime) ? activeAudio.currentTime : snapshot.currentTime;
      snapshot.currentTime = finalPosition;
      writeStoredValue(STORAGE_KEYS.trackTime, String(finalPosition));
      if (snapshot.djTransitionEnabled) {
        // Refresh Auto DJ with the post-fade position, not the earlier pre-fade snapshot.
        djTransitionEnabledRef.current = true;
        persistPlaybackCheckpoint(activeAudio, true);
        djTransitionEnabledRef.current = false;
        await autoDjSessionWritePromiseRef.current?.catch(() => undefined);
      }
      if (engine) engine.allAudios.forEach((deckAudio) => deckAudio.pause());
      else activeAudio.pause();
      setIsPlaying(false);
      await audioContextRef.current?.suspend().catch(() => undefined);
    },
    // If the update is cancelled before reload, restore the same playback session.
    onUpdateCancelled: async () => {
      const snapshot = updatePlaybackSnapshotRef.current;
      if (!snapshot) return;
      updatePlaybackSnapshotRef.current = null;
      djTransitionEnabledRef.current = snapshot.djTransitionEnabled;
      const audio = audioRef.current ?? snapshot.audio;
      const engine = djMixEngineRef.current;
      if (engine) engine.setMasterVolume(normalizeVibraVolumePercent(volumeRef.current));
      else audio.volume = calculateEffectiveAudioVolume(normalizeVibraVolumePercent(volumeRef.current), getCurrentAudioDuckingFactor());
      if (!snapshot.wasPlaying) return;

      await audioContextRef.current?.resume();
      if (engine) {
        const resumed = await engine.resumeActive();
        if (!resumed) throw new Error("No se pudo reanudar el audio después de cancelar la actualización.");
      } else {
        await audio.play();
      }
      setIsPlaying(!audio.paused);
    },
  }), []);

  const captureBackgroundPlayback = useCallback(() => {
    if (backgroundPlaybackSnapshotRef.current) return;
    const audio = audioRef.current;
    if (!audio) return;
    const snapshot = {
      trackId: currentIdRef.current,
      wasPlaying: (!audio.paused && !audio.ended) || (lastKnownPlayingRef.current && !audio.ended && !backgroundResumeSuppressedRef.current),
      currentTime: Number.isFinite(audio.currentTime) ? audio.currentTime : playbackPositionRef.current,
      audio,
    };
    backgroundPlaybackSnapshotRef.current = snapshot;
    if (snapshot.wasPlaying && !backgroundResumeSuppressedRef.current) {
      if (snapshot.trackId) writeStoredValue(STORAGE_KEYS.trackId, snapshot.trackId);
      writeStoredValue(STORAGE_KEYS.trackTime, String(snapshot.currentTime));
      writeStoredValue(STORAGE_KEYS.resumeAfterInterruption, "true");
      // Also refresh the Auto DJ recovery checkpoint when the browser backgrounds the PWA.
      persistPlaybackCheckpoint(audio, true);
    }
  }, []);

  const restoreBackgroundPlayback = useCallback(() => {
    const snapshot = backgroundPlaybackSnapshotRef.current;
    if (!snapshot || backgroundRestoreInFlightRef.current) return;
    // Do not consume the saved session while the PWA is still in the background.
    if (document.visibilityState === "hidden") return;
    if (!shouldRestorePlaybackAfterInterruption(
      snapshot,
      currentIdRef.current,
      backgroundResumeSuppressedRef.current,
    )) {
      backgroundPlaybackSnapshotRef.current = null;
      writeStoredValue(STORAGE_KEYS.resumeAfterInterruption, "false");
      return;
    }

    backgroundRestoreInFlightRef.current = true;
    void (async () => {
      try {
        // Android and iOS can release audio focus a moment after the page becomes visible.
        await new Promise<void>((resolve) => window.setTimeout(resolve, 250));
        if (document.visibilityState === "hidden") return;

        const engine = djMixEngineRef.current;
        const activeAudio = engine?.activeAudio ?? audioRef.current;
        if (!activeAudio || activeAudio.ended) {
          backgroundPlaybackSnapshotRef.current = null;
          writeStoredValue(STORAGE_KEYS.resumeAfterInterruption, "false");
          return;
        }
        if (activeAudio === snapshot.audio) {
          const recoveredTime = recoverPlaybackPosition(activeAudio.currentTime, snapshot.currentTime);
          if (recoveredTime > activeAudio.currentTime + 1) {
            try { activeAudio.currentTime = recoveredTime; } catch { /* Keep the current decoder position. */ }
          }
        }

        const context = audioContextRef.current;
        if (context?.state === "closed") throw new Error("El contexto de audio está cerrado.");
        await context?.resume();
        if (context && context.state !== "running") {
          throw new Error("El navegador todavía mantiene suspendido el contexto de audio.");
        }

        if (activeAudio.paused) {
          if (engine) {
            const resumed = await engine.resumeActive();
            if (!resumed) throw new Error("No se pudo recuperar el deck activo.");
          } else await activeAudio.play();
        }
        if (activeAudio.paused) throw new Error("El navegador no reanudó la reproducción.");

        // Consume the snapshot only after playback has really resumed. If the
        // browser rejects resume/play, focus and visibility events can retry it.
        if (backgroundPlaybackSnapshotRef.current === snapshot) {
          backgroundPlaybackSnapshotRef.current = null;
        }
        backgroundResumeSuppressedRef.current = false;
        lastKnownPlayingRef.current = true;
        writeStoredValue(STORAGE_KEYS.resumeAfterInterruption, "false");
        setIsPlaying(true);
      } catch {
        // Keep the in-memory snapshot: Android may grant audio focus on a later
        // focus/statechange event, even after the first resume attempt was rejected.
        writeStoredValue(STORAGE_KEYS.resumeAfterInterruption, "true");
        setError("VIBRA conservó tu canción, pero el sistema aún no liberó el audio. Se intentará recuperar al volver a primer plano; si no reanuda, toca REPRODUCIR.");
      } finally {
        backgroundRestoreInFlightRef.current = false;
      }
    })();
  }, []);

  // External apps (WhatsApp voice notes, calls, camera) can hide the installed PWA
  // and suspend Web Audio without going through HBG's in-app microphone session.
  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.visibilityState === "hidden") captureBackgroundPlayback();
      else restoreBackgroundPlayback();
    };
    const onPageHide = () => captureBackgroundPlayback();
    const onPageShow = () => {
      if (document.visibilityState !== "hidden") restoreBackgroundPlayback();
    };
    const onFocus = () => restoreBackgroundPlayback();
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("pagehide", onPageHide);
    window.addEventListener("pageshow", onPageShow);
    window.addEventListener("focus", onFocus);
    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("pagehide", onPageHide);
      window.removeEventListener("pageshow", onPageShow);
      window.removeEventListener("focus", onFocus);
    };
  }, [captureBackgroundPlayback, restoreBackgroundPlayback]);

  // Some mobile browsers report audio-focus recovery asynchronously. Retry the
  // preserved snapshot when the same AudioContext returns to the running state.
  useEffect(() => {
    const context = audioContextRef.current;
    if (!context) return;
    const onStateChange = () => {
      if (context.state === "running" && document.visibilityState !== "hidden") {
        restoreBackgroundPlayback();
      }
    };
    context.addEventListener("statechange", onStateChange);
    return () => context.removeEventListener("statechange", onStateChange);
  }, [restoreBackgroundPlayback]);

  // Restore the last track and its saved position if Android discarded the PWA process.
  const restoredRef = useRef(false);
  useEffect(() => {
    if (restoredRef.current || tracks.length === 0) return;
    const savedId = readStoredTrackId();
    const savedTime = Number(readStoredValue(STORAGE_KEYS.trackTime) ?? 0);
    const restoreTime = Number.isFinite(savedTime) && savedTime > 0 ? savedTime : 0;
    const trackToRestore = savedId && tracks.some((track) => track.id === savedId) ? savedId : tracks[0].id;
    const shouldResume = readStoredValue(STORAGE_KEYS.resumeAfterInterruption) === "true" && savedId === trackToRestore;
    setCurrentId(trackToRestore);
    restoredRef.current = true;
    void loadTrack(trackToRestore, false, trackToRestore === savedId ? restoreTime : 0).then(async (loaded) => {
      if (!loaded || !shouldResume) return;
      try {
        await audioContextRef.current?.resume();
        const engine = djMixEngineRef.current;
        if (engine) {
          const resumed = await engine.resumeActive();
          if (!resumed) throw new Error("El navegador no permitió reanudar el audio.");
        } else if (audioRef.current) await audioRef.current.play();
        if (audioRef.current && !audioRef.current.paused) {
          lastKnownPlayingRef.current = true;
          writeStoredValue(STORAGE_KEYS.resumeAfterInterruption, "false");
          setIsPlaying(true);
        }
      } catch {
        // Autoplay can be blocked after a process restart; the position remains ready for a tap.
        setError("Tu sesión anterior se recuperó. Toca REPRODUCIR para continuar desde donde quedó.");
      }
    });
  }, [tracks, loadTrack]);

  const resumeSavedAutoDjSession = async (): Promise<boolean> => {
    const checkpoint = savedAutoDjSession;
    if (!checkpoint) return false;
    const availableIds = new Set(tracksRef.current.map((track) => track.id));
    if (!availableIds.has(checkpoint.currentTrackId)) {
      setError("La canción guardada en la sesión Auto DJ ya no está disponible. Revisa tu biblioteca.");
      return false;
    }
    const sessionTracks = resolveAutoDjSessionQueueIds(checkpoint.queueIds, [...availableIds]);
    if (sessionTracks.length === 0) {
      setError("La biblioteca ya no contiene canciones de la sesión Auto DJ guardada.");
      return false;
    }
    autoDjQueueIdsRef.current = sessionTracks;
    setMusicDirection(checkpoint.direction);
    setRecentTrackIds(checkpoint.recentTrackIds.filter((id) => availableIds.has(id)));
    setAutoDjEnabled(true);
    setPartyMode(true);
    activeSequenceRef.current = null;
    const restored = await loadTrackRef.current(
      checkpoint.currentTrackId,
      true,
      checkpoint.currentTime,
    );
    if (!restored) return false;
    setCurrentId(checkpoint.currentTrackId);
    setView("dj");
    hbgCore.setContext("music.currentTrack", tracksRef.current.find((track) => track.id === checkpoint.currentTrackId) ?? null);
    setSavedAutoDjSession({ ...checkpoint, wasPlaying: false, savedAt: Date.now() });
    return true;
  };

  const finishAutoDjSession = async () => {
    backgroundResumeSuppressedRef.current = true;
    // Prevent the pause event from writing a fresh checkpoint after this session is deleted.
    djTransitionEnabledRef.current = false;
    autoDjQueueIdsRef.current = null;
    writeStoredValue(STORAGE_KEYS.resumeAfterInterruption, "false");
    djMixEngineRef.current?.pauseAll();
    if (!djMixEngineRef.current) audioRef.current?.pause();
    djMixEngineRef.current?.clearPreparedNext();
    setIsPlaying(false);
    setAutoDjEnabled(false);
    setPartyMode(false);
    autoDjQueueIdsRef.current = null;
    setDjMixStatus("standby");
    // Wait for any in-flight IndexedDB write so it cannot recreate the session after deletion.
    pendingAutoDjSessionCheckpointRef.current = null;
    await autoDjSessionWritePromiseRef.current?.catch(() => undefined);
    await deleteAppState(AUTO_DJ_SESSION_CHECKPOINT_KEY).catch(() => undefined);
    setSavedAutoDjSession(null);
  };

  const resumePlayback = async (): Promise<boolean> => {
    const audio = audioRef.current;
    if (!audio) return false;

    if (audio.src && audio.src !== window.location.href) {
      try {
        await audioContextRef.current?.resume();
        if (djMixEngineRef.current) {
          const resumed = await djMixEngineRef.current.resumeActive();
          if (!resumed) throw new Error("resume failed");
        } else await audio.play();
        backgroundResumeSuppressedRef.current = false;
        writeStoredValue(STORAGE_KEYS.resumeAfterInterruption, "false");
        setIsPlaying(true);
        return true;
      } catch {
        setError("No se pudo reanudar la canción desde su posición actual.");
        return false;
      }
    }

    const id = currentIdRef.current;
    if (!id) return false;
    return loadTrackRef.current(id, true, playbackPositionRef.current);
  };

  const togglePlay = async () => {
    const context = audioContextRef.current;
    if (context?.state === "suspended") {
      void context.resume().catch((cause) => console.warn("[VIBRA] No se pudo reanudar AudioContext desde el control de reproducción.", cause));
    }
    manualSelectionGenerationRef.current += 1;
    loadGenerationRef.current += 1;
    cancelPendingLoadRef.current?.();
    const audio = audioRef.current;
    if (!audio) return;
    if (!currentId && tracks.length > 0) {
      const id = tracks[0].id;
      if (await loadTrack(id, true)) {
        setCurrentId(id);
        setRecentTrackIds((prev) => [id, ...prev.filter((trackId) => trackId !== id)].slice(0, 5000));
      }
      return;
    }
    if (audio.src && audio.src !== window.location.href) {
      if (isPlaying) {
        backgroundResumeSuppressedRef.current = true;
        lastKnownPlayingRef.current = false;
        writeStoredValue(STORAGE_KEYS.resumeAfterInterruption, "false");
        // Persist synchronously for an intentional user pause; generic pause events
        // also fire during track replacement and must not overwrite the new selection.
        persistPlaybackCheckpoint(audio, false);
        if (djMixEngineRef.current) {
          djMixEngineRef.current.pauseAll();
          djPreparedTrackIdRef.current = null;
          djPreparingTrackIdRef.current = null;
          djCrossfadeStartedRef.current = false;
          setDjMixStatus("standby");
        } else audio.pause();
      } else {
        await resumePlayback();
      }
    } else if (currentId) {
      await loadTrack(currentId, true);
    }
  };

  const playTrack = async (id: string, preserveSequence = false, automatic = false) => {
    // Resume the long-lived AudioContext synchronously within the track-selection gesture.
    // Awaiting IndexedDB first can outlive mobile browsers' transient user activation.
    const context = audioContextRef.current;
    if (context?.state === "suspended") {
      void context.resume().catch((cause) => console.warn("[VIBRA] No se pudo desbloquear AudioContext desde la interacción del usuario.", cause));
    }
    if (!automatic) manualSelectionGenerationRef.current += 1;
    if (!preserveSequence) activeSequenceRef.current = null;
    if (!tracksRef.current.some((track) => track.id === id)) {
      setError("La canción ya no está disponible en la biblioteca.");
      return false;
    }
    const previousTrack = tracksRef.current.find((track) => track.id === currentIdRef.current) ?? null;
    const playing = await loadTrackRef.current(id, true);
    if (!playing) return false;
    setCurrentId(id);
    setRecentTrackIds((prev) => [id, ...prev.filter((trackId) => trackId !== id)].slice(0, 5000));
    const selectedTrack = tracksRef.current.find((track) => track.id === id) ?? null;
    hbgCore.setContext("music.currentTrack", selectedTrack);
    if (!automatic) {
      hbgCore.setContext("music.currentTrackReason", "La canción fue seleccionada directamente desde la biblioteca o por una orden del usuario.");
    } else if (autoDjEnabled && selectedTrack) {
      hbgCore.setContext("music.currentTrackReason", explainAutoDjSelection(previousTrack, selectedTrack, musicDirection));
    }
    return true;
  };

  const playSequenceFrom = async (sequence: string[], startIndex: number, automatic = false) => {
    activeSequenceRef.current = null;
    const selectionGeneration = manualSelectionGenerationRef.current;
    const voiceActionGeneration = voiceActionGenerationRef.current;
    for (let index = startIndex; index < sequence.length; index += 1) {
      if (voiceActionGeneration !== voiceActionGenerationRef.current) return false;
      if (automatic && selectionGeneration !== manualSelectionGenerationRef.current) return false;
      const id = sequence[index];
      if (!tracksRef.current.some((track) => track.id === id)) continue;
      const started = await playTrack(id, true, automatic);
      if (voiceActionGeneration !== voiceActionGenerationRef.current) return false;
      if (started) {
        if (automatic && selectionGeneration !== manualSelectionGenerationRef.current) return false;
        activeSequenceRef.current = sequence;
        return true;
      }
    }
    setError("No se pudieron cargar las canciones restantes de esta playlist.");
    return false;
  };

  const applyMusicDirection = () => {
    const nextDirection = interpretMusicDirection(directionInput, musicDirection);
    if (!nextDirection) {
      setError("Indica un objetivo musical para la sesión.");
      return;
    }
    musicDirectionExplicitRef.current = true;
    writeStoredValue("hbg_vibra_music_direction_explicit", "true");
    setMusicDirection(nextDirection);
    void learnFromModuleInteraction("vibra", directionInput).catch(() => undefined);
    setError(null);
  };

  autoAdvanceRef.current = () => {
    if (autoAdvanceInProgressRef.current) return;
    const sessionIds = autoDjQueueIdsRef.current;
    const availableTracks = sessionIds
      ? tracksRef.current.filter((track) => sessionIds.includes(track.id))
      : tracksRef.current;
    const currentTrackId = currentIdRef.current;
    const activeSequence = activeSequenceRef.current;

    if (repeatMode === "one" && currentTrackId && !autoDjEnabled) {
      autoAdvanceInProgressRef.current = true;
      void playTrack(currentTrackId, true, true).finally(() => {
        autoAdvanceInProgressRef.current = false;
      });
      return;
    }

    if (activeSequence) {
      const nextId = selectNextPlaybackId(
        activeSequence,
        currentTrackId,
        shuffleEnabled,
        autoDjEnabled ? "off" : repeatMode,
        recentTrackIds,
      );
      if (nextId) {
        autoAdvanceInProgressRef.current = true;
        void (async () => {
          let started = false;
          try {
            started = await playSequenceFrom(activeSequence, activeSequence.indexOf(nextId), true);
          } catch (cause) {
            setError(cause instanceof Error ? cause.message : "No se pudo continuar la playlist.");
          }
          autoAdvanceInProgressRef.current = false;
          if (!started && autoDjEnabled) {
            activeSequenceRef.current = null;
            autoAdvanceRef.current();
          }
        })();
        return;
      }
      if (!autoDjEnabled) {
        activeSequenceRef.current = null;
        return;
      }
      activeSequenceRef.current = null;
    }

    if (!autoDjEnabled) {
      const nextId = selectNextPlaybackId(
        resolveNormalPlaybackQueueIds(normalQueueIds, availableTracks.map((track) => track.id)),
        currentTrackId,
        shuffleEnabled,
        repeatMode,
        recentTrackIds,
      );
      if (nextId) {
        autoAdvanceInProgressRef.current = true;
        void playTrack(nextId, false, true).finally(() => {
          autoAdvanceInProgressRef.current = false;
        });
      }
      return;
    }

    autoAdvanceInProgressRef.current = true;
    const selectionGeneration = manualSelectionGenerationRef.current;
    const failedIds = new Set<string>();
    const attemptNext = async () => {
      try {
        while (true) {
          if (selectionGeneration !== manualSelectionGenerationRef.current) return;
          const candidates = availableTracks.filter((track) => !failedIds.has(track.id));
          // Auto DJ ranks rhythm first and randomizes among close matches.
          // A text mismatch is only a soft preference, never a reason to stop.
          const next = selectNextAutoDjTrack(candidates, currentTrackId, recentTrackIds, musicDirection);
          if (!next) {
            setError(
              availableTracks.length <= 1
                ? "Auto DJ necesita al menos dos canciones en la biblioteca para evitar repetir la misma pista."
                : "Auto DJ no pudo cargar una pista alternativa reproducible de la biblioteca."
            );
            return;
          }
          if (await loadTrackRef.current(next.id, true)) {
            if (selectionGeneration !== manualSelectionGenerationRef.current) return;
            setCurrentId(next.id);
            setRecentTrackIds((prev) => [
              next.id,
              ...prev.filter((id) => id !== next.id),
            ].slice(0, 5000));
            hbgCore.setContext("music.currentTrack", next);
            hbgCore.setContext("music.currentTrackReason", explainAutoDjSelection(
              availableTracks.find((track) => track.id === currentTrackId) ?? null,
              next,
              musicDirection,
            ));
            return;
          }
          failedIds.add(next.id);
        }
      } finally {
        autoAdvanceInProgressRef.current = false;
      }
    };
    void attemptNext();
  };

  const nextTrack = async (): Promise<boolean> => {
    if (autoDjEnabled && !activeSequenceRef.current) {
      const previousTrack = tracksRef.current.find((track) => track.id === currentIdRef.current) ?? null;
      const sessionIds = autoDjQueueIdsRef.current;
      const candidatePool = sessionIds
        ? tracksRef.current.filter((track) => sessionIds.includes(track.id))
        : tracksRef.current;
      const next = selectNextAutoDjTrack(candidatePool, currentIdRef.current, recentTrackIds, musicDirection);
      if (!next) return false;
      const playing = await playTrack(next.id);
      if (playing) hbgCore.setContext("music.currentTrackReason", explainAutoDjSelection(previousTrack, next, musicDirection));
      return playing;
    }
    const activeSequence = activeSequenceRef.current;
    const queue = activeSequence ?? resolveNormalPlaybackQueueIds(normalQueueIds, tracksRef.current.map((track) => track.id));
    const nextId = selectNextPlaybackId(
      queue,
      currentId,
      shuffleEnabled,
      repeatMode === "all" ? "all" : "off",
      recentTrackIds,
    );
    if (!nextId) return false;
    if (activeSequence) return playSequenceFrom(activeSequence, activeSequence.indexOf(nextId));
    return playTrack(nextId);
  };

  const prevTrack = async (): Promise<boolean> => {
    const audio = audioRef.current;
    if (audio && audio.currentTime > 3) {
      audio.currentTime = 0;
      return true;
    }
    const activeSequence = activeSequenceRef.current;
    const queue = activeSequence ?? resolveNormalPlaybackQueueIds(normalQueueIds, tracksRef.current.map((track) => track.id));
    const previousFromHistory = shuffleEnabled
      ? recentTrackIds.find((id, index) => index > 0 && id !== currentId && queue.includes(id))
      : undefined;
    const previousId = previousFromHistory ?? selectPreviousPlaybackId(
      queue,
      currentId,
      shuffleEnabled,
      repeatMode === "all" ? "all" : "off",
      recentTrackIds,
    );
    if (!previousId) return false;
    if (activeSequence) return playSequenceFrom(activeSequence, activeSequence.indexOf(previousId));
    return playTrack(previousId);
  };

  // Expose the active VIBRA track and four supported transport actions to
  // the operating system media controls (Android lock screen / notification).
  // The browser Media Session API has no standard repeat action; repeat remains
  // controlled in the in-app player until a native Android bridge exists.
  mediaSessionActionsRef.current = {
    play: () => { void resumePlayback(); },
    pause: () => {
      backgroundResumeSuppressedRef.current = true;
      lastKnownPlayingRef.current = false;
      writeStoredValue(STORAGE_KEYS.resumeAfterInterruption, "false");
      preventVoiceSessionPlaybackRestore();
      const audio = audioRef.current;
      if (audio) persistPlaybackCheckpoint(audio, false);
      if (djMixEngineRef.current) {
        djMixEngineRef.current.pauseAll();
        djPreparedTrackIdRef.current = null;
        djPreparingTrackIdRef.current = null;
        djCrossfadeStartedRef.current = false;
        setDjMixStatus("standby");
      } else audioRef.current?.pause();
    },
    next: () => { void nextTrack(); },
    previous: () => { void prevTrack(); },
  };

  useEffect(() => {
    if (typeof navigator === "undefined" || !("mediaSession" in navigator)) return;
    const mediaSession = navigator.mediaSession;
    const handlers: Array<[MediaSessionAction, () => void]> = [
      ["play", () => mediaSessionActionsRef.current.play()],
      ["pause", () => mediaSessionActionsRef.current.pause()],
      ["nexttrack", () => mediaSessionActionsRef.current.next()],
      ["previoustrack", () => mediaSessionActionsRef.current.previous()],
    ];
    for (const [action, handler] of handlers) {
      try { mediaSession.setActionHandler(action, handler); } catch {
        // Some browsers expose Media Session but omit individual actions.
      }
    }
    return () => {
      for (const [action] of handlers) {
        try { mediaSession.setActionHandler(action, null); } catch { /* unsupported */ }
      }
      mediaSession.metadata = null;
      mediaSession.playbackState = "none";
    };
  }, []);

  useEffect(() => {
    if (typeof navigator === "undefined" || !("mediaSession" in navigator)) return;
    const mediaSession = navigator.mediaSession;
    if (currentTrack && typeof MediaMetadata !== "undefined") {
      mediaSession.metadata = new MediaMetadata({
        title: currentTrack.title,
        artist: currentTrack.artist || "Artista desconocido",
        album: currentTrack.album || "VIBRA PRO",
      });
    } else {
      mediaSession.metadata = null;
    }
    mediaSession.playbackState = isPlaying ? "playing" : currentTrack ? "paused" : "none";
    if (duration > 0 && Number.isFinite(currentTime)) {
      try {
        mediaSession.setPositionState({
          duration,
          playbackRate: audioRef.current?.playbackRate || 1,
          position: Math.max(0, Math.min(currentTime, duration)),
        });
      } catch {
        // Position reporting is optional and varies across browsers.
      }
    }
  }, [currentTrack, isPlaying, currentTime, duration]);

  const playTrackSequence = async (trackIds: string[]) => {
    const sequence = trackIds.map((id) => tracks.find((track) => track.id === id)).filter((track): track is TrackMeta => Boolean(track));
    if (!sequence.length) {
      return { success: false, error: "La playlist no tiene canciones disponibles en la biblioteca." };
    }
    if (sequence.length !== trackIds.length) {
      return { success: false, error: "La playlist contiene canciones que ya no existen en la biblioteca." };
    }
    const playing = await playSequenceFrom(sequence.map((track) => track.id), 0);
    return playing
      ? { success: true, data: { playlist: sequence, track: sequence[0], isPlaying: true } }
      : { success: false, error: "La playlist fue encontrada, pero no se pudo iniciar el audio." };
  };

  const activateMood = async (mode: MoodMode, explicit = true) => {
    if (explicit) {
      musicDirectionExplicitRef.current = true;
      writeStoredValue("hbg_vibra_music_direction_explicit", "true");
    }
    setActiveMode(mode);
    setMusicDirection((previous) => ({ ...previous, mood: mode }));
    if (mode === "normal") return { success: true, data: { mode, trackCount: tracksRef.current.length } };
    startLibraryScan();

    // Mood Engine is a real local selection, not just a visual focus change.
    const matches = tracksRef.current
      .filter((track) => (track.moodScores?.[mode] ?? 0) >= 0.3)
      .sort((left, right) => (right.moodScores?.[mode] ?? 0) - (left.moodScores?.[mode] ?? 0));
    if (matches.length === 0) {
      startLibraryScan();
      return {
        success: false,
        error: "Todavía no hay canciones clasificadas para este ambiente. Auto DJ está preparando el análisis local de tu biblioteca; vuelve a pedirlo en un momento.",
      };
    }
    const selectedTracks = matches.slice(0, 50);
    const selected = selectedTracks.map((track) => track.id);
    if (autoDjEnabled || partyMode) {
      autoDjQueueIdsRef.current = selected;
      const nextTrack = selectNextAutoDjTrack(
        selectedTracks,
        currentIdRef.current,
        recentTrackIds,
        { ...musicDirection, mood: mode },
      );
      if (!nextTrack) {
        return { success: false, error: "No hay otra canción disponible en este Mood Engine sin repetir la actual." };
      }
      const started = await playTrack(nextTrack.id);
      return started
        ? { success: true, data: { mode, trackCount: selected.length, track: nextTrack } }
        : { success: false, error: "Auto DJ no pudo iniciar la canción seleccionada." };
    }
    const playback = await playTrackSequence(selected);
    return playback.success
      ? { success: true, data: { mode, trackCount: selected.length, playlist: playback.data } }
      : { success: false, error: playback.error ?? "No se pudo iniciar la selección de este Mood Engine." };
  };

  // VIBRA exposes its real capabilities through HBG CORE. The handler is
  // registered only while this independent app is mounted; queued commands
  // are flushed by CORE when the user opens VIBRA.
  useEffect(() => {
    const result = (success: boolean, data?: unknown, error?: string): HBGActionResult => ({
      success,
      ...(data === undefined ? {} : { data }),
      ...(error ? { error } : {}),
    });

    const registerCancellableAction = (
      name: Parameters<typeof hbgCore.registerAction>[0],
      actionHandler: Parameters<typeof hbgCore.registerAction>[1],
    ) => hbgCore.registerAction(name, (payload, context) => {
      let cancellationRequested = false;
      const onAbort = () => {
        cancellationRequested = true;
        // Invalidate an in-flight local audio load and stop any remaining
        // sequence items. Do not pause or rewind a track that already finished
        // loading before the cancellation arrived.
        voiceActionGenerationRef.current += 1;
        manualSelectionGenerationRef.current += 1;
        loadGenerationRef.current += 1;
        activeSequenceRef.current = null;
        cancelPendingLoadRef.current?.();
        djMixEngineRef.current?.cancelPendingActiveLoad();
      };
      context?.signal.addEventListener("abort", onAbort, { once: true });
      const cleanup = () => context?.signal.removeEventListener("abort", onAbort);
      try {
        return Promise.resolve(actionHandler(payload, context))
          .then((outcome) => cancellationRequested && !outcome.success
            ? {
                success: false,
                error: "La tarea musical se detuvo antes de completar la operación.",
                code: "ACTION_CANCELLED",
              }
            : outcome)
          .finally(cleanup);
      } catch (error) {
        cleanup();
        throw error;
      }
    });

    const unregister = [
      registerCancellableAction("music.play", async () => {
        const alreadyPlaying = audioRef.current?.paused === false;
        const moodContext = hbgCore.recall<{
          mood?: unknown;
          updatedAt?: number;
          musicIntentExplicit?: boolean;
        }>("core.moodContext");
        const moodMode = typeof moodContext?.mood === "string"
          ? CORE_MOOD_TO_VIBRA_MODE[moodContext.mood]
          : undefined;
        const moodIsRecent = typeof moodContext?.updatedAt === "number" &&
          Date.now() - moodContext.updatedAt < 10 * 60 * 1000;
        if (
          moodMode && moodIsRecent && !moodContext?.musicIntentExplicit &&
          !musicDirection.goal.trim()
        ) {
          const moodPlayback = await activateMood(moodMode, false);
          if (moodPlayback.success) {
            return result(true, { ...((moodPlayback.data && typeof moodPlayback.data === "object") ? moodPlayback.data : {}), selectedFromUserMood: true });
          }
          // If the library has not finished its local mood analysis, preserve
          // the normal Play fallback instead of blocking music playback.
        }
        let started = alreadyPlaying;
        if (!started) {
          const selectedTrackId = currentIdRef.current;
          if (selectedTrackId && tracksRef.current.some((track) => track.id === selectedTrackId)) {
            started = await resumePlayback();
          } else {
            // The lazy-mounted VIBRA screen may receive the voice action before
            // its initial IndexedDB library read has completed. Re-read locally
            // on demand, then behave like the visible Play button.
            let availableTracks = tracksRef.current;
            if (availableTracks.length === 0) {
              try {
                availableTracks = (await getAllTrackMeta()).sort((a, b) => a.importedAt - b.importedAt);
                tracksRef.current = availableTracks;
                setTracks(availableTracks);
              } catch {
                availableTracks = [];
              }
            }
            const firstTrack = availableTracks[0];
            started = firstTrack ? await playTrack(firstTrack.id) : false;
          }
        }
        const playing = audioRef.current?.paused === false;
        const failure = tracksRef.current.length === 0
          ? "Todavía no hay canciones en la biblioteca local de VIBRA. Importa música en VIBRA y vuelve a pedírmelo."
          : "No pude iniciar la reproducción. Comprueba que la canción esté disponible.";
        return result(started && playing, { isPlaying: playing }, started && playing ? undefined : failure);
      }),
      hbgCore.registerAction("music.pause", () => {
        backgroundResumeSuppressedRef.current = true;
        lastKnownPlayingRef.current = false;
        writeStoredValue(STORAGE_KEYS.resumeAfterInterruption, "false");
        preventVoiceSessionPlaybackRestore();
        const audio = audioRef.current;
        if (audio) persistPlaybackCheckpoint(audio, false);
        manualSelectionGenerationRef.current += 1;
        loadGenerationRef.current += 1;
        cancelPendingLoadRef.current?.();
        setLoading(false);
        audioRef.current?.pause();
        const paused = audioRef.current?.paused !== false;
        return result(paused, { isPlaying: !paused }, paused ? undefined : "No se pudo pausar");
      }),
      registerCancellableAction("music.next", async () => {
        const started = await nextTrack();
        return started
          ? result(true)
          : result(false, undefined, "No hay una siguiente canción disponible");
      }),
      registerCancellableAction("music.previous", async () => {
        const started = await prevTrack();
        return started
          ? result(true)
          : result(false, undefined, "No hay una canción anterior disponible");
      }),
      hbgCore.registerAction("music.shuffle", (payload) => {
        if (typeof payload?.enabled !== "boolean") {
          return result(false, undefined, "El estado de reproducción aleatoria no es válido.");
        }
        setShuffleEnabled(payload.enabled);
        return result(true, { enabled: payload.enabled });
      }),
      hbgCore.registerAction("music.repeat", (payload) => {
        const mode = payload?.mode;
        if (mode !== "off" && mode !== "all" && mode !== "one") {
          return result(false, undefined, "El modo de repetición no es válido.");
        }
        setRepeatMode(mode);
        return result(true, { mode });
      }),
      registerCancellableAction("music.mood", async (payload) => {
        const mood = MOODS.find(({ mode }) => mode === payload?.mode);
        if (!mood) return result(false, undefined, "El modo de ánimo no es válido");
        const activated = await activateMood(mood.mode);
        if (activated.success) void learnFromModuleInteraction("vibra", `modo ${mood.mode}`).catch(() => undefined);
        return result(activated.success, activated.data, activated.error);
      }),
      registerCancellableAction("music.direct", async (payload) => {
        const text = String(payload?.text ?? payload?.goal ?? "").trim();
        const nextDirection = interpretMusicDirection(text, musicDirection);
        if (!nextDirection) return result(false, undefined, "No entendí el objetivo musical solicitado.");
        musicDirectionExplicitRef.current = true;
        writeStoredValue("hbg_vibra_music_direction_explicit", "true");
        setMusicDirection(nextDirection);
        void learnFromModuleInteraction("vibra", text).catch(() => undefined);

        const normalizedRequest = normalizeMusicText(text);
        const bareStyleRequest = /^(?:musica\s+)?(?:para\s+)?(?:bailar|bailable|baile|romantica|romantico|relajarse|relajarte|relajado|relajada|tranquilo|tranquila|trabajar|concentrarse|concentracion|estudiar|entrenar|correr|rock|pop|jazz|blues|salsa|bachata|merengue|cumbia|reggaeton|electronica|tropical|fiesta|karaoke|latin|latina|noventa|noventas|ochenta|ochentas|setenta|setentas|sesenta|sesentas|90s|80s|70s|60s)(?:\s+.*)?$/.test(normalizedRequest);
        const explicitStart = /^(?:pon|ponme|quiero|reproduce|inicia|iniciame|empieza|arranca|quiero que pongas)\b/.test(normalizedRequest) || bareStyleRequest;
        const scenarioRequest = /\b(cumpleanos|birthday|ninos|ninas|infantil|kids|children|tomar|cantina|bebidas|brindis|festejar|festejo|celebrar|celebracion)\b/i.test(nextDirection.goal);
        if (!explicitStart && !scenarioRequest) return result(true, { ...nextDirection });

        const localMatches = selectTracksForDirection(tracksRef.current, nextDirection, 50);
        if (localMatches.length > 0) {
          setRepeatMode("all");
          writeStoredValue(STORAGE_KEYS.repeat, "all");
          const started = await playSequenceFrom(localMatches.map((track) => track.id), 0);
          if (started) setView("player");
          return result(started, { ...nextDirection, trackCount: localMatches.length, source: "local-library" }, started ? undefined : "No se pudo iniciar la selección local.");
        }

        const catalogQuery = normalizeMusicDiscoveryQuery(nextDirection.goal || text);
        const catalog = await searchFreeMusicCatalog(catalogQuery, jamendoClientId);
        if (catalog.tracks.length === 0) {
          setSourceQuery(catalogQuery);
          setSmartSearchLocalResults([]);
          setSourceResults([]);
          setSourceStatus("No encontré una selección disponible para ese estilo. Prueba otro género o una canción.");
          setView("sources");
          return result(false, undefined, "No encontré música local ni resultados disponibles en los catálogos gratuitos para " + (nextDirection.goal || text) + ".");
        }

        const remoteMeta: TrackMeta[] = catalog.tracks.map((track) => ({
          id: "source:" + track.source + ":" + track.id,
          title: track.title,
          artist: track.artist,
          album: "Música online",
          duration: track.duration,
          size: 0,
          type: "audio/mpeg",
          importedAt: Date.now(),
          source: track.source,
          streamUrl: track.streamUrl,
          externalUrl: track.externalUrl,
          licenseUrl: track.licenseUrl,
          artworkUrl: track.artworkUrl,
        }));
        const currentTracks = tracksRef.current;
        const newTracks = remoteMeta.filter((track) => !currentTracks.some((existing) => existing.id === track.id));
        for (const track of newTracks) await saveTrackMeta(track);
        const nextTracks = [...currentTracks, ...newTracks];
        tracksRef.current = nextTracks;
        setTracks(nextTracks);
        setSourceQuery(catalogQuery);
        setSmartSearchLocalResults([]);
        setSourceResults(catalog.tracks);
        setSourceStatus("Encontré " + remoteMeta.length + " canciones compatibles. Preparando reproducción continua.");

        setRepeatMode("all");
        writeStoredValue(STORAGE_KEYS.repeat, "all");
        const started = await playSequenceFrom(remoteMeta.map((track) => track.id), 0);
        if (started) {
          setView("player");
          return result(true, { ...nextDirection, trackCount: remoteMeta.length, source: "free-catalog" });
        }
        setView("sources");
        setSourceStatus("Encontré canciones, pero no pude iniciar el audio. Puedes elegir una desde los resultados.");
        return result(false, { ...nextDirection, trackCount: remoteMeta.length, source: "free-catalog" }, "No se pudo iniciar la reproducción.");
      }),
      registerCancellableAction("music.autoDj", async (payload) => {
        if (typeof payload?.enabled !== "boolean") {
          return result(false, undefined, "Indica si Auto DJ debe activarse o desactivarse.");
        }
        const enabled = payload.enabled;
        if (enabled && !autoDjQueueIdsRef.current) autoDjQueueIdsRef.current = tracks.map((track) => track.id);
        setAutoDjEnabled(enabled);
        setPartyMode(enabled);
        if (enabled) setView("dj");
        else setView((current) => current === "dj" ? "player" : current);
        if (enabled && audioRef.current?.paused !== false && tracks.length > 0) {
          if (audioRef.current?.src) {
            await togglePlay();
            if (audioRef.current && !audioRef.current.paused) return result(true, { enabled, isPlaying: true });
          }
          const next = selectNextAutoDjTrack(tracks, currentId, recentTrackIds, { ...musicDirection, mood: undefined });
          if (!next) return result(false, undefined, tracks.length <= 1
            ? "Auto DJ necesita al menos dos canciones en la biblioteca para evitar repetir la misma pista."
            : "No se pudo encontrar una pista alternativa reproducible en la biblioteca.");
          const previousTrack = tracks.find((track) => track.id === currentId) ?? null;
          const playing = await playTrack(next.id);
          if (!playing) return result(false, undefined, "Auto DJ no pudo cargar la canción seleccionada.");
          hbgCore.setContext("music.currentTrackReason", explainAutoDjSelection(previousTrack, next, musicDirection));
        }
        return result(true, { enabled });
      }),
      registerCancellableAction("music.party", async (payload) => {
        if (typeof payload?.enabled !== "boolean") {
          return result(false, undefined, "Indica si Modo Fiesta debe activarse o desactivarse.");
        }
        const enabled = payload.enabled;
        setPartyMode(enabled);
        void learnFromModuleInteraction("vibra", enabled ? "modo fiesta activado" : "modo fiesta desactivado").catch(() => undefined);
        if (enabled) {
          setView("dj");
          setAutoDjEnabled(true);
          setMusicDirection((current) => ({ ...current, energy: "up" }));
          const autoDjResult = await hbgCore.dispatchAction("music.autoDj", { enabled: true });
          if (!autoDjResult.success) {
            return result(false, undefined, autoDjResult.error ?? "No se pudo iniciar el motor de mezcla de Modo Fiesta.");
          }
        } else {
          setAutoDjEnabled(false);
          setView("player");
        }
        return result(true, { enabled, autoDj: enabled, view: enabled ? "dj" : "player" });
      }),
      hbgCore.registerAction("music.scanLibrary", async () => {
        setView("library");
        const summary = await startAndroidDeviceScan();
        if (summary.status === "completed") return result(true, summary);
        if (summary.status === "busy") return result(true, summary);
        if (summary.status === "permission-denied") return result(false, summary, "No concediste el permiso de audio. No se accedió a tu música.");
        if (summary.status === "unsupported") return result(false, summary, "El escaneo completo del dispositivo requiere la aplicación Android. En navegador puedes importar archivos manualmente.");
        return result(false, summary, "No se pudo completar el escaneo de música. Revisa el permiso y vuelve a intentarlo.");
      }),
      hbgCore.registerAction("music.search", async (payload) => {
        const rawQuery = String(payload?.query ?? "").trim();
        const query = normalizeMusicText(rawQuery);
        setView("sources");
        setSourceQuery(rawQuery);
        if (!query) {
          setSmartSearchLocalResults([]);
          setSourceResults([]);
          setSourceStatus("¿Qué tipo de música quieres encontrar? Dime una canción, artista, género o ambiente.");
          hbgCore.setContext("music.searchResults", []);
          return result(true, { query: "", count: 0, results: [] });
        }

        const catalogQuery = normalizeMusicText(normalizeMusicDiscoveryQuery(rawQuery));
        const localMatches = tracksRef.current.filter((track) => {
          const metadata = normalizeMusicText(`${track.title} ${track.artist} ${track.album}`);
          const queryTokens = catalogQuery.split(" ").filter((token) => token.length > 1);
          return metadata.includes(query) || (queryTokens.length > 0 && queryTokens.every((token) => metadata.includes(token)));
        });
        const catalog = await searchFreeMusicCatalog(rawQuery, jamendoClientId);
        const remoteMatches: TrackMeta[] = catalog.tracks.map((track) => ({
          id: `source:${track.source}:${track.id}`,
          title: track.title,
          artist: track.artist,
          album: "Música online",
          duration: track.duration,
          size: 0,
          type: "audio/mpeg",
          importedAt: Date.now(),
          source: track.source,
          streamUrl: track.streamUrl,
          externalUrl: track.externalUrl,
          licenseUrl: track.licenseUrl,
          artworkUrl: track.artworkUrl,
        }));
        const combined = [...localMatches];
        const seen = new Set(localMatches.map((track) => normalizeMusicText(track.title + "|" + track.artist)));
        for (const track of remoteMatches) {
          const key = normalizeMusicText(track.title + "|" + track.artist);
          if (!seen.has(key)) { combined.push(track); seen.add(key); }
        }
        setSmartSearchLocalResults(localMatches);
        setSourceResults(catalog.tracks.filter((track) =>
          !localMatches.some((local) => normalizeMusicText(local.title + "|" + local.artist) === normalizeMusicText(track.title + "|" + track.artist))
        ));
        const notice = catalog.errors.length
          ? " Una fuente no respondió; mantuve los resultados de las demás."
          : catalog.unavailableSources.length
            ? " Algunos catálogos no están configurados todavía."
            : "";
        setSourceStatus(combined.length
          ? `${combined.length} coincidencias encontradas. Elige una canción o dime el título y el artista.${notice}`
          : `No encontré coincidencias en tu biblioteca ni en los catálogos gratuitos disponibles.${notice}`);
        hbgCore.setContext("music.searchResults", combined);
        return result(true, { query: rawQuery, count: combined.length, results: combined, partial: catalog.errors.length > 0 });
      }),
      registerCancellableAction("music.playTrack", async (payload) => {
        const requested = String(payload?.id ?? "");
        const index = Number(payload?.index);
        const context = hbgCore.getContext<TrackMeta[]>("music.searchResults") ?? [];
        let track = requested
          ? tracksRef.current.find((t) => t.id === requested) ?? context.find((t) => t.id === requested)
          : Number.isInteger(index) ? context[index - 1] : undefined;
        if (!track) return result(false, undefined, "No encontré esa canción en los resultados.");
        if (!tracksRef.current.some((item) => item.id === track!.id)) {
          await saveTrackMeta(track);
          const next = [...tracksRef.current.filter((item) => item.id !== track!.id), track];
          tracksRef.current = next;
          setTracks(next);
        }
        const playing = await playTrack(track.id);
        return playing
          ? result(true, { track, isPlaying: true })
          : result(false, undefined, "No se pudo iniciar la canción. Comprueba la conexión o disponibilidad de la fuente.");
      }),
      hbgCore.registerAction("music.volume", (payload) => {
        // An empty payload is a read-only query used by global voice controls.
        if (payload?.volume === undefined || payload?.volume === null) {
          return result(true, { volume });
        }
        const requested = Number(payload.volume);
        if (!Number.isFinite(requested) || requested < 0 || requested > 100) {
          return result(false, undefined, "El volumen debe estar entre 0 y 100");
        }
        setVolume(requested);
        return result(true, { volume: requested });
      }),
      hbgCore.registerAction("music.favorite", (payload) => {
        const id = String(payload?.id ?? currentId ?? "");
        if (!tracks.some((t) => t.id === id)) return result(false, undefined, "No encontré esa canción");
        const mode = String(payload?.mode ?? "toggle");
        const currentlyFavorite = favorites.has(id);
        const nextFavorite = mode === "add" ? true : mode === "remove" ? false : !currentlyFavorite;
        if (nextFavorite !== currentlyFavorite) toggleFav(id);
        return result(true, { id, favorite: nextFavorite });
      }),
      registerCancellableAction("music.playlist", async (payload) => {
        const mode = String(payload?.mode ?? "play");
        const requestedName = String(payload?.name ?? "").trim();

        if (mode === "create") {
          if (!requestedName) return result(false, undefined, "Debes indicar un nombre para la playlist");
          if (playlists.some((playlist) => playlist.name.toLowerCase() === requestedName.toLowerCase())) {
            return result(false, undefined, `La playlist "${requestedName}" ya existe`);
          }
          const query = String(payload?.query ?? "").trim();
          const direction = query
            ? interpretMusicDirection(query, { goal: "", energy: "steady" }) ?? { goal: normalizeMusicText(query), energy: "steady" as const }
            : null;
          const matchedTrackIds = direction
            ? selectTracksForDirection(tracks, direction, 50).map((track) => track.id)
            : [];
          if (query && matchedTrackIds.length === 0) {
            return result(false, undefined, `No encontré canciones de "${query}" en la biblioteca; no creé una playlist vacía.`);
          }
          const colors = ["var(--neon-pink)", "var(--neon-cyan)", "var(--neon-green)", "#ff9100", "var(--neon-purple)"];
          const playlist: Playlist = {
            id: `playlist_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
            name: requestedName,
            trackIds: matchedTrackIds,
            color: colors[playlists.length % colors.length],
          };
          setPlaylists((prev) => [...prev, playlist]);
          return result(true, { playlist, matchedTracks: matchedTrackIds.length });
        }

        if (mode === "add") {
          const id = String(payload?.id ?? currentId ?? "");
          const playlist = playlists.find((candidate) => candidate.name.toLowerCase() === requestedName.toLowerCase() || candidate.id === requestedName);
          if (!playlist) return result(false, undefined, `No existe la playlist "${requestedName}"`);
          if (!tracks.some((track) => track.id === id)) return result(false, undefined, "No encontré la canción para agregar");
          if (playlist.trackIds.includes(id)) return result(true, { playlist, added: false });
          const updated = { ...playlist, trackIds: [...playlist.trackIds, id] };
          setPlaylists((prev) => prev.map((candidate) => candidate.id === playlist.id ? updated : candidate));
          return result(true, { playlist: updated, added: true });
        }

        if (mode === "remove") {
          const id = String(payload?.id ?? currentId ?? "");
          const playlist = playlists.find((candidate) => candidate.name.toLowerCase() === requestedName.toLowerCase() || candidate.id === requestedName);
          if (!playlist) return result(false, undefined, `No existe la playlist "${requestedName}"`);
          if (!playlist.trackIds.includes(id)) return result(false, undefined, "La canción actual no está en esa playlist");
          const updated = { ...playlist, trackIds: playlist.trackIds.filter((trackId) => trackId !== id) };
          setPlaylists((prev) => prev.map((candidate) => candidate.id === playlist.id ? updated : candidate));
          return result(true, { playlist: updated, removed: true });
        }

        if (mode === "move") {
          const id = String(payload?.id ?? "");
          const targetIndex = Number(payload?.index);
          const playlist = playlists.find((candidate) => candidate.name.toLowerCase() === requestedName.toLowerCase() || candidate.id === requestedName);
          if (!playlist) return result(false, undefined, `No existe la playlist "${requestedName}"`);
          if (!playlist.trackIds.includes(id) || !Number.isInteger(targetIndex) || targetIndex < 0 || targetIndex >= playlist.trackIds.length) {
            return result(false, undefined, "La canción o posición solicitada no es válida.");
          }
          const trackIds = playlist.trackIds.filter((trackId) => trackId !== id);
          trackIds.splice(targetIndex, 0, id);
          const updated = { ...playlist, trackIds };
          setPlaylists((prev) => prev.map((candidate) => candidate.id === playlist.id ? updated : candidate));
          return result(true, { playlist: updated });
        }

        if (mode === "replace") {
          const id = String(payload?.id ?? currentId ?? "");
          const replaceId = String(payload?.replaceId ?? "");
          const playlist = playlists.find((candidate) => candidate.name.toLowerCase() === requestedName.toLowerCase() || candidate.id === requestedName);
          if (!playlist) return result(false, undefined, `No existe la playlist "${requestedName}"`);
          if (!tracks.some((track) => track.id === id) || !playlist.trackIds.includes(replaceId)) {
            return result(false, undefined, "La canción que se va a reemplazar o la nueva canción no está disponible.");
          }
          if (playlist.trackIds.includes(id)) return result(false, undefined, "La canción nueva ya está en esa playlist.");
          const updated = { ...playlist, trackIds: playlist.trackIds.map((trackId) => trackId === replaceId ? id : trackId) };
          setPlaylists((prev) => prev.map((candidate) => candidate.id === playlist.id ? updated : candidate));
          return result(true, { playlist: updated, replaced: true });
        }

        const isFavorites = payload?.favorites === true || requestedName.toLowerCase() === "mis favoritos" || requestedName.toLowerCase() === "favoritos";
        if (isFavorites) {
          const favoriteIds = tracks.filter((track) => favorites.has(track.id)).map((track) => track.id);
          const favoriteResult = await playTrackSequence(favoriteIds);
          return result(favoriteResult.success, favoriteResult.data, favoriteResult.error);
        }

        const playlist = playlists.find((candidate) => candidate.name.toLowerCase() === requestedName.toLowerCase() || candidate.id === requestedName);
        if (!playlist) return result(false, undefined, `No existe la playlist "${requestedName}"`);
        const playlistResult = await playTrackSequence(playlist.trackIds);
        return result(playlistResult.success, { ...playlistResult.data as object, playlist }, playlistResult.error);
      }),
    ];
    return () => unregister.forEach((off) => off());
  }, [autoDjEnabled, currentId, favorites, isPlaying, musicDirection, nextTrack, normalQueueIds, playSequenceFrom, playTrack, playTrackSequence, prevTrack, recentTrackIds, tracks, togglePlay, volume]);

  const seek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const audio = audioRef.current;
    if (!audio || !duration) return;
    const t = Number(e.target.value) / 100 * duration;
    audio.currentTime = t;
    playbackPositionRef.current = t;
    setCurrentTime(t);
    setProgress(t / duration);
  };

  const seekAutoDjBy = (direction: -1 | 1) => {
    if (!autoDjEnabled) return;
    const audio = djMixEngineRef.current?.activeAudio ?? audioRef.current;
    const total = audio?.duration || duration;
    if (!audio || !Number.isFinite(total) || total <= 0) return;
    const nextTime = Math.max(0, Math.min(Math.max(0, total - 0.25), audio.currentTime + direction * 10));
    audio.currentTime = nextTime;
    playbackPositionRef.current = nextTime;
    setCurrentTime(nextTime);
    setProgress(total > 0 ? nextTime / total : 0);
    writeStoredValue(STORAGE_KEYS.trackTime, String(nextTime));
  };

  const stopAutoDjSeekHold = () => {
    if (autoDjSeekHoldDelayRef.current !== null) window.clearTimeout(autoDjSeekHoldDelayRef.current);
    if (autoDjSeekHoldIntervalRef.current !== null) window.clearInterval(autoDjSeekHoldIntervalRef.current);
    autoDjSeekHoldDelayRef.current = null;
    autoDjSeekHoldIntervalRef.current = null;
  };

  const startAutoDjSeekHold = (direction: -1 | 1) => {
    stopAutoDjSeekHold();
    seekAutoDjBy(direction);
    autoDjSeekHoldDelayRef.current = window.setTimeout(() => {
      autoDjSeekHoldIntervalRef.current = window.setInterval(() => seekAutoDjBy(direction), 300);
    }, 450);
  };

  useEffect(() => () => {
    if (autoDjSeekHoldDelayRef.current !== null) window.clearTimeout(autoDjSeekHoldDelayRef.current);
    if (autoDjSeekHoldIntervalRef.current !== null) window.clearInterval(autoDjSeekHoldIntervalRef.current);
  }, []);

  const persistLibraryScanCheckpoint = async (checkpoint: LibraryScanCheckpoint) => {
    libraryScanCheckpointRef.current = checkpoint;
    try {
      await saveAppState(LIBRARY_SCAN_CHECKPOINT_KEY, checkpoint);
    } catch {
      setError("No se pudo guardar el progreso del escaneo. Mantén VIBRA abierta hasta terminar.");
    }
  };

  const runLibraryScan = async () => {
    if (libraryScanWorkerRef.current) return;
    libraryScanWorkerRef.current = true;
    libraryScanPauseRequestedRef.current = false;
    setLibraryScanStatus("running");

    try {
      // Audio analysis is a secondary workflow: keep its DSP code out of the player chunk.
      const [audioAnalysisModule, moodModule] = await Promise.all([
        import("./djAudioAnalysis"),
        import("../core/moodEngine"),
      ]);
      const waitForIdleWindow = () => new Promise<void>((resolve) => {
        const idleWindow = window as Window & {
          requestIdleCallback?: (callback: () => void, options?: { timeout: number }) => number;
        };
        if (typeof idleWindow.requestIdleCallback === "function") {
          idleWindow.requestIdleCallback(() => resolve(), { timeout: 750 });
        } else {
          window.setTimeout(resolve, 32);
        }
      });
      while (libraryScanQueueRef.current.length > 0 && !libraryScanPauseRequestedRef.current) {
        // Process one track per idle window so a large library cannot monopolize the UI thread.
        await waitForIdleWindow();
        if (libraryScanPauseRequestedRef.current) break;
        // Keep the current ID in the persisted queue until it finishes. If the app closes,
        // this song is safely retried on the next manual resume.
        const id = libraryScanQueueRef.current[0];
        const meta = tracksRef.current.find((track) => track.id === id);
        let failed = false;

        if (meta) {
          setLibraryScanProgress((previous) => ({ ...previous, currentTitle: meta.title }));
          try {
            const blob = await getAudioBlob(id);
            if (!blob) throw new Error("El archivo ya no está disponible en la biblioteca.");
            const needsAudioAnalysis = meta.beatStrength === undefined || meta.energyLevel === undefined || meta.impactStrength === undefined || meta.analyzedAt === undefined;
            const analysis = needsAudioAnalysis ? await audioAnalysisModule.analyzeAudioBlob(blob, meta.duration) : {};
            const analyzedTrack = { ...meta, ...analysis };
            const enriched = { ...analyzedTrack, moodScores: moodModule.classifyTrackMoods(analyzedTrack) };
            await saveTrackMeta(enriched);
            setTracks((previous) => previous.map((track) => track.id === id ? enriched : track));
            setAnalysisRevision((previous) => previous + 1);
          } catch {
            failed = true;
          }
        }

        libraryScanQueueRef.current.shift();
        const previous = libraryScanCheckpointRef.current ?? {
          queueIds: [], processed: 0, total: libraryScanProgress.total, failed: 0, updatedAt: Date.now(),
        };
        const checkpoint: LibraryScanCheckpoint = {
          queueIds: [...libraryScanQueueRef.current],
          processed: Math.min(previous.total, previous.processed + 1),
          total: previous.total,
          failed: previous.failed + (failed ? 1 : 0),
          updatedAt: Date.now(),
        };
        setLibraryScanProgress({
          processed: checkpoint.processed,
          total: checkpoint.total,
          failed: checkpoint.failed,
          currentTitle: "",
        });
        await persistLibraryScanCheckpoint(checkpoint);
      }
    } finally {
      libraryScanWorkerRef.current = false;
      setLibraryScanProgress((previous) => ({ ...previous, currentTitle: "" }));
      if (libraryScanPauseRequestedRef.current && libraryScanQueueRef.current.length > 0) {
        setLibraryScanStatus("paused");
      } else {
        libraryScanQueueRef.current = [];
        libraryScanCheckpointRef.current = null;
        await deleteAppState(LIBRARY_SCAN_CHECKPOINT_KEY).catch(() => undefined);
        setLibraryScanStatus("completed");
      }
    }
  };

  const startLibraryScan = () => {
    if (libraryScanWorkerRef.current) return;
    if (libraryScanStatus === "paused" && libraryScanQueueRef.current.length > 0) {
      void runLibraryScan();
      return;
    }

    const pendingIds = buildAutoDjAnalysisQueue(
      tracksRef.current,
      plannedNextTrackRef.current ? [plannedNextTrackRef.current.id] : [],
    );
    const pendingIdSet = new Set(pendingIds);
    const pending = tracksRef.current.filter((track) => pendingIdSet.has(track.id));
    if (pending.length === 0) {
      setLibraryScanProgress({ processed: tracksRef.current.length, total: tracksRef.current.length, failed: 0, currentTitle: "" });
      setLibraryScanStatus("completed");
      return;
    }

    libraryScanQueueRef.current = pending.map((track) => track.id);
    const checkpoint: LibraryScanCheckpoint = {
      queueIds: [...libraryScanQueueRef.current],
      processed: 0,
      total: pending.length,
      failed: 0,
      updatedAt: Date.now(),
    };
    libraryScanCheckpointRef.current = checkpoint;
    setLibraryScanProgress({ processed: 0, total: pending.length, failed: 0, currentTitle: "" });
    libraryScanPauseRequestedRef.current = false;
    void persistLibraryScanCheckpoint(checkpoint).then(() => runLibraryScan());
  };

  useEffect(() => {
    if ((!autoDjEnabled && !partyMode) || tracks.length === 0) return;
    if (libraryScanWorkerRef.current) return;

    let cancelled = false;
    const startWhenIdle = () => {
      if (!cancelled) startLibraryScan();
    };
    const idleWindow = window as Window & {
      requestIdleCallback?: (callback: () => void, options?: { timeout: number }) => number;
      cancelIdleCallback?: (handle: number) => void;
    };
    if (typeof idleWindow.requestIdleCallback === "function") {
      const handle = idleWindow.requestIdleCallback(startWhenIdle, { timeout: 2500 });
      return () => {
        cancelled = true;
        idleWindow.cancelIdleCallback?.(handle);
      };
    }
    const handle = window.setTimeout(startWhenIdle, 1200);
    return () => {
      cancelled = true;
      window.clearTimeout(handle);
    };
  }, [autoDjEnabled, partyMode, tracks.length, libraryScanStatus]);

  const pauseLibraryScan = () => {
    if (!libraryScanWorkerRef.current) return;
    libraryScanPauseRequestedRef.current = true;
    setLibraryScanStatus("pausing");
  };
  const scanLibraryDuplicates = async () => {
    if (duplicateScanStatus === "running") return;
    setDuplicateScanStatus("running");
    setDuplicateGroups([]);
    const snapshot = [...tracksRef.current];
    const exactGroups = new Map<string, string[]>();
    const probableGroups = new Map<string, string[]>();
    const maxHashBytes = 16 * 1024 * 1024;

    const hashBlob = async (blob: Blob): Promise<string | null> => {
      if (!globalThis.crypto?.subtle || blob.size > maxHashBytes) return null;
      const bytes = await blob.arrayBuffer();
      const digest = await globalThis.crypto.subtle.digest("SHA-256", bytes);
      return Array.from(new Uint8Array(digest), (value) => value.toString(16).padStart(2, "0")).join("");
    };

    try {
      for (const track of snapshot) {
        const title = normalizeMusicText(track.title);
        const artist = normalizeMusicText(track.artist);
        const durationBucket = Math.round(track.duration / 3);
        const probableKey = [title, artist, durationBucket].join("|");
        const probable = probableGroups.get(probableKey) ?? [];
        probable.push(track.id);
        probableGroups.set(probableKey, probable);

        let contentHash = track.contentHash ?? null;
        if (!contentHash && track.size <= maxHashBytes) {
          const blob = await getAudioBlob(track.id);
          if (blob) contentHash = await hashBlob(blob);
          if (contentHash) {
            const enriched = { ...track, contentHash };
            await saveTrackMeta(enriched);
            setTracks((previous) => previous.map((item) => item.id === track.id ? enriched : item));
          }
        }
        if (contentHash) {
          const exact = exactGroups.get(contentHash) ?? [];
          exact.push(track.id);
          exactGroups.set(contentHash, exact);
        }
      }

      const byIds = new Map<string, DuplicateGroup>();
      const addGroup = (ids: string[], kind: "exact" | "probable", reason: string) => {
        if (ids.length < 2) return;
        const ordered = [...ids].sort((a, b) => {
          const left = snapshot.find((track) => track.id === a)?.importedAt ?? 0;
          const right = snapshot.find((track) => track.id === b)?.importedAt ?? 0;
          return left - right;
        });
        const key = [...ordered].sort().join("|");
        const previous = byIds.get(key);
        if (!previous || kind === "exact") {
          byIds.set(key, { id: key, trackIds: ordered, kind, reason });
        }
      };

      for (const ids of exactGroups.values()) addGroup(ids, "exact", "SHA-256 idéntico: los bytes de audio son iguales.");
      for (const ids of probableGroups.values()) addGroup(ids, "probable", "Coinciden título, artista y duración aproximada; requiere revisión humana.");

      const groups = [...byIds.values()];
      setDuplicateGroups(groups);
      setDuplicateKeepIds(Object.fromEntries(groups.map((group) => [group.id, group.trackIds[0]])));
      setDuplicateScanStatus("completed");
    } catch (cause) {
      setError(cause instanceof Error ? "Falló el escaneo de duplicados: " + cause.message : "Falló el escaneo de duplicados.");
      setDuplicateScanStatus("idle");
    }
  };

  const handleDeviceScan = async (files: FileList | File[] | null) => {
    if (!files || files.length === 0 || deviceScanStatus === "ESCANEANDO") return;
    setDeviceScanStatus("ESCANEANDO");
    let imported = 0;
    let duplicates = 0;
    let failed = 0;
    let unsupported = 0;
    let quotaExceeded = false;
    const knownTracks = [...tracksRef.current];
    const maxHashBytes = 16 * 1024 * 1024;

    const hashBlob = async (blob: Blob): Promise<string | null> => {
      if (!globalThis.crypto?.subtle || blob.size > maxHashBytes) return null;
      const bytes = await blob.arrayBuffer();
      const digest = await globalThis.crypto.subtle.digest("SHA-256", bytes);
      return Array.from(new Uint8Array(digest), (value) => value.toString(16).padStart(2, "0")).join("");
    };

    try {
      for (const file of Array.from(files)) {
        let pendingTrackId: string | null = null;
        try {
          if (!/\.(mp3|wav|ogg|flac|aac|m4a)$/i.test(file.name)) {
            unsupported++;
            continue;
          }

          let duration = 0;
          try {
            duration = await getAudioDuration(file);
          } catch {
            // Keep the authorized audio file; unknown duration only limits duplicate matching.
          }

          const parsed = parseFilename(file.name);
          const normalizedTitle = normalizeMusicText(parsed.title);
          const normalizedArtist = normalizeMusicText(parsed.artist);
          const candidates = knownTracks.filter((track) =>
            track.size === file.size &&
            Math.abs(track.duration - duration) <= 1.25 &&
            normalizeMusicText(track.title) === normalizedTitle &&
            normalizeMusicText(track.artist) === normalizedArtist
          );

          let contentHash: string | null = null;
          if (candidates.length > 0) {
            contentHash = await hashBlob(file);
            if (contentHash) {
              let exactDuplicate = false;
              for (const candidate of candidates) {
                let existingHash = candidate.contentHash ?? null;
                if (!existingHash) {
                  const existingBlob = await getAudioBlob(candidate.id);
                  if (existingBlob) existingHash = await hashBlob(existingBlob);
                  if (existingHash) {
                    const enriched = { ...candidate, contentHash: existingHash };
                    await saveTrackMeta(enriched);
                    const knownIndex = knownTracks.findIndex((track) => track.id === candidate.id);
                    if (knownIndex >= 0) knownTracks[knownIndex] = enriched;
                    setTracks((previous) => previous.map((track) => track.id === candidate.id ? enriched : track));
                  }
                }
                if (existingHash && existingHash === contentHash) {
                  exactDuplicate = true;
                  break;
                }
              }
              if (exactDuplicate) {
                duplicates++;
                continue;
              }
            }
          } else {
            contentHash = await hashBlob(file);
          }

          const id = "track_" + Date.now() + "_" + Math.random().toString(36).slice(2, 7);
          pendingTrackId = id;
          const meta: TrackMeta = {
            id,
            title: parsed.title,
            artist: parsed.artist,
            album: "",
            duration,
            size: file.size,
            type: file.type || "audio/mpeg",
            importedAt: Date.now(),
            ...(contentHash ? { contentHash } : {}),
          };
          await saveAudioBlob(id, file);
          await saveTrackMeta(meta);
          knownTracks.push(meta);
          setTracks((previous) => [...previous, meta]);
          imported++;
          if (!currentIdRef.current) {
            setCurrentId(id);
            void loadTrackRef.current(id, false);
          }
        } catch (cause) {
          if (isStorageQuotaExceeded(cause)) {
            quotaExceeded = true;
            if (pendingTrackId) {
              try { await deleteAudioBlob(pendingTrackId); } catch {}
              try { await deleteTrackMeta(pendingTrackId); } catch {}
            }
            failed++;
            break;
          }
          failed++;
        }
      }
    } finally {
      setDeviceScanStatus(
        quotaExceeded
          ? "ESCANEO PARCIAL · " + imported + " NUEVAS · " + duplicates + " DUPLICADAS · " +
            unsupported + " NO COMPATIBLES · " + failed + " ERRORES · " +
            "ALMACENAMIENTO INSUFICIENTE; LIBERA ESPACIO Y REINTENTA."
          : "ESCANEO TERMINADO · " + imported + " NUEVAS · " + duplicates + " DUPLICADAS · " +
            unsupported + " NO COMPATIBLES · " + failed + " ERRORES · LOS ORIGINALES SIGUEN INTACTOS."
      );
    }
  };

  const startAndroidDeviceScan = async (): Promise<AndroidDeviceScanSummary> => {
    const finish = (summary: AndroidDeviceScanSummary) => {
      hbgCore.setContext("music.libraryScanSummary", summary);
      pendingAndroidScanResolveRef.current?.(summary);
      pendingAndroidScanResolveRef.current = null;
      return summary;
    };
    if (androidScanInProgressRef.current || deviceScanStatus?.startsWith("ESCANEANDO") || deviceScanStatus?.startsWith("PREPARANDO")) {
      return { status: "busy", imported: 0, alreadyRegistered: 0, exactDuplicates: 0, failed: 0, total: tracksRef.current.length };
    }
    const bridge = getAndroidBridge();
    if (!bridge) {
      setDeviceScanStatus("ESCANEO COMPLETO DEL DISPOSITIVO NO DISPONIBLE EN PWA. INSTALA LA APP ANDROID PARA USAR MEDIASTORE.");
      return { status: "unsupported", imported: 0, alreadyRegistered: 0, exactDuplicates: 0, failed: 0, total: tracksRef.current.length };
    }
    if (!bridge.hasAudioPermission()) {
      pendingAndroidScanRef.current = true;
      setDeviceScanStatus("ESPERANDO AUTORIZACIÓN DE AUDIO DEL SISTEMA…");
      const permissionResult = new Promise<AndroidDeviceScanSummary>((resolve) => {
        pendingAndroidScanResolveRef.current = resolve;
      });
      try {
        bridge.requestAudioPermission();
      } catch {
        pendingAndroidScanRef.current = false;
        return finish({ status: "failed", imported: 0, alreadyRegistered: 0, exactDuplicates: 0, failed: 0, total: tracksRef.current.length });
      }
      return permissionResult;
    }

    androidScanInProgressRef.current = true;
    setDeviceScanStatus("PREPARANDO ESCANEO DEL DISPOSITIVO…");
    try {
      const importResult = await importAndroidAudioLibrary((processed, total) => {
        setDeviceScanStatus(`ESCANEANDO DISPOSITIVO · ${processed}/${total} ARCHIVOS`);
      });
      const refreshed = (await getAllTrackMeta()).sort((left, right) => left.importedAt - right.importedAt);
      tracksRef.current = refreshed;
      setTracks(refreshed);
      setImportMsg(importResult.imported.length
        ? `✓ ${importResult.imported.length} canciones nuevas incorporadas desde el dispositivo.`
        : "✓ Biblioteca del dispositivo revisada; no hay canciones nuevas para importar.");
      setDeviceScanStatus(
        "ESCANEO TERMINADO · " + importResult.imported.length + " NUEVAS · " +
        importResult.exactDuplicates + " DUPLICADAS · " + importResult.alreadyRegistered + " YA REGISTRADAS · " +
        importResult.failed + " ERRORES · LOS ORIGINALES SIGUEN INTACTOS."
      );
      return finish({
        status: "completed",
        imported: importResult.imported.length,
        alreadyRegistered: importResult.alreadyRegistered,
        exactDuplicates: importResult.exactDuplicates,
        failed: importResult.failed,
        total: refreshed.length,
      });
    } catch (cause) {
      setDeviceScanStatus("ESCANEO INTERRUMPIDO · REVISA EL PERMISO O EL ESPACIO DISPONIBLE.");
      setError(cause instanceof Error ? cause.message : "No se pudo escanear el audio del dispositivo.");
      return finish({ status: "failed", imported: 0, alreadyRegistered: 0, exactDuplicates: 0, failed: 1, total: tracksRef.current.length });
    } finally {
      androidScanInProgressRef.current = false;
    }
  };
  startAndroidDeviceScanRef.current = () => { void startAndroidDeviceScan(); };

  const importFromLibrary = () => {
    setError(null);
    setImportMsg(null);
    if (getAndroidBridge()) {
      void startAndroidDeviceScan();
      return;
    }
    void startDeviceDirectoryScan();
  };

  const startDeviceDirectoryScan = async () => {
    if (deviceScanStatus === "ESCANEANDO") return;

    if (!hasAudioDirectoryPicker()) {
      // Folder input is a bulk-selection fallback for browsers without the
      // File System Access directory picker. It never opens the image gallery.
      deviceScanDirectoryInputRef.current?.click();
      return;
    }

    try {
      const files = await pickAudioDirectory();
      if (files === null) return; // User cancelled the system folder picker.
      if (files.length === 0) {
        setDeviceScanStatus("NO SE ENCONTRARON ARCHIVOS DE AUDIO COMPATIBLES EN ESA CARPETA.");
        return;
      }
      await handleDeviceScan(files);
    } catch (cause) {
      setDeviceScanStatus("NO SE PUDO ACCEDER A LA CARPETA. REVISA EL PERMISO Y VUELVE A INTENTAR.");
      setError(cause instanceof Error ? cause.message : "No se pudo leer la carpeta seleccionada.");
    }
  };

  const deleteTrack = async (id: string) => {
    try {
      if (id === currentId) {
        audioRef.current?.pause();
        setIsPlaying(false);
        setCurrentId(null);
        setProgress(0);
        setCurrentTime(0);
      }
      await deleteAudioBlob(id);
      await deleteTrackMeta(id);
      await deleteTrackLyrics(id);
      setTracks((prev) => prev.filter((t) => t.id !== id));
      setFavorites((prev) => { const n = new Set(prev); n.delete(id); return n; });
      setPlaylists((prev) => prev.map((playlist) => ({
        ...playlist,
        trackIds: playlist.trackIds.filter((trackId) => trackId !== id),
      })));
      activeSequenceRef.current = activeSequenceRef.current?.filter((trackId) => trackId !== id) ?? null;
      if (id === currentId) hbgCore.setContext("music.currentTrack", null);
    } catch (cause) {
      setError(cause instanceof Error ? `No se pudo eliminar la canción: ${cause.message}` : "No se pudo eliminar la canción.");
    }
  };

  const removeDuplicateCopies = async (group: DuplicateGroup) => {
    const keepId = duplicateKeepIds[group.id] ?? group.trackIds[0];
    if (!group.trackIds.includes(keepId)) return;
    const removeIds = group.trackIds.filter((id) => id !== keepId);
    if (removeIds.length === 0) return;
    const keepTrack = tracksRef.current.find((track) => track.id === keepId);
    if (!keepTrack) {
      setError("No se encontró la canción elegida para conservar.");
      return;
    }
    const confirmed = window.confirm(
      "Se conservará: " + keepTrack.title + "\nSe eliminarán " + removeIds.length +
      " copia(s). Las playlists y colas que apunten a esas copias se redirigirán a la canción conservada. ¿Continuar?"
    );
    if (!confirmed) return;

    const wasCurrentRemoved = currentIdRef.current !== null && removeIds.includes(currentIdRef.current);
    const wasPlaying = isPlaying;
    try {
      for (const id of removeIds) {
        await deleteAudioBlob(id);
        await deleteTrackMeta(id);
        await deleteTrackLyrics(id);
      }
      setTracks((previous) => previous.filter((track) => !removeIds.includes(track.id)));
      setFavorites((previous) => {
        const next = new Set(previous);
        const keepFavorite = next.has(keepId) || removeIds.some((id) => next.has(id));
        removeIds.forEach((id) => next.delete(id));
        if (keepFavorite) next.add(keepId);
        return next;
      });
      const remap = (ids: string[]) => {
        const mapped = ids.map((id) => removeIds.includes(id) ? keepId : id);
        return mapped.filter((id, index) => mapped.indexOf(id) === index);
      };
      setPlaylists((previous) => previous.map((playlist) => ({ ...playlist, trackIds: remap(playlist.trackIds) })));
      setNormalQueueIds((previous) => remap(previous));
      activeSequenceRef.current = activeSequenceRef.current ? remap(activeSequenceRef.current) : null;
      setRecentTrackIds((previous) => remap(previous));
      setDuplicateGroups((previous) => previous.filter((item) => item.id !== group.id));
      if (wasCurrentRemoved) {
        setCurrentId(keepId);
        await loadTrackRef.current(keepId, wasPlaying);
      }
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? "No se pudieron retirar todas las copias: " + cause.message : "No se pudieron retirar todas las copias.");
    }
  };

  const toggleFav = (id: string) => setFavorites((prev) => { const n = new Set(prev); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const toggleRadioMode=()=>{const next=!radioMode;setRadioMode(next);writeStoredValue("hbg_vibra_radio_mode",String(next));setShuffleEnabled(next);setRepeatMode(next?"all":"off");setAutoDjEnabled(next);writeStoredValue(STORAGE_KEYS.autoDj,String(next));};
  const enqueueCurrentTrack=()=>{if(!currentId)return;setNormalQueueIds((previous)=>[currentId,...previous.filter((id)=>id!==currentId)]);};

  const addPlaylist = () => {
    const name = newPlaylistName.trim();
    if (!name) return;
    if (playlists.some((playlist) => playlist.name.toLocaleLowerCase() === name.toLocaleLowerCase())) {
      setError(`La playlist "${name}" ya existe.`);
      return;
    }
    const query = newPlaylistQuery.trim();
    const direction = query
      ? interpretMusicDirection(query, { goal: "", energy: "steady" }) ?? { goal: query, energy: "steady" as const }
      : null;
    const selectedTracks = direction ? selectTracksForDirection(tracks, direction, 50) : [];
    if (query && selectedTracks.length === 0) {
      setError("No encontré canciones que coincidan en tu biblioteca. No creé una playlist vacía.");
      return;
    }
    const colors = ["var(--neon-pink)", "var(--neon-cyan)", "var(--neon-green)", "#ff9100", "var(--neon-purple)"];
    setPlaylists((prev) => [...prev, {
      id: `playlist_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      name,
      trackIds: selectedTracks.map((track) => track.id),
      color: colors[prev.length % colors.length],
    }]);
    setNewPlaylistName("");
    setNewPlaylistQuery("");
    setError(null);
  };

  const movePlaylistTrack = (playlistId: string, trackId: string, offset: -1 | 1) => {
    setPlaylists((prev) => prev.map((playlist) => {
      if (playlist.id !== playlistId) return playlist;
      const currentIndex = playlist.trackIds.indexOf(trackId);
      const targetIndex = currentIndex + offset;
      if (currentIndex < 0 || targetIndex < 0 || targetIndex >= playlist.trackIds.length) return playlist;
      const trackIds = [...playlist.trackIds];
      [trackIds[currentIndex], trackIds[targetIndex]] = [trackIds[targetIndex], trackIds[currentIndex]];
      return { ...playlist, trackIds };
    }));
  };

  const replacePlaylistTrack = (playlistId: string, previousId: string) => {
    if (!currentId || currentId === previousId) return;
    setPlaylists((prev) => prev.map((playlist) => {
      if (playlist.id !== playlistId) return playlist;
      if (!playlist.trackIds.includes(previousId) || playlist.trackIds.includes(currentId)) return playlist;
      return { ...playlist, trackIds: playlist.trackIds.map((id) => id === previousId ? currentId : id) };
    }));
  };

  const filteredTracks = tracks
    .filter((t) => libraryFilter !== "favorites" || favorites.has(t.id))
    .filter((t) => libraryFilter !== "history" || recentTrackIds.includes(t.id))
    .filter((t) => !searchQ || t.title.toLowerCase().includes(searchQ.toLowerCase()) || t.artist.toLowerCase().includes(searchQ.toLowerCase()));
  if (libraryFilter === "history") {
    filteredTracks.sort((left, right) => recentTrackIds.indexOf(left.id) - recentTrackIds.indexOf(right.id));
  }

  const normalQueueTracks = useMemo(
    () => normalQueueIds.map((id) => tracks.find((track) => track.id === id)).filter((track): track is TrackMeta => Boolean(track)),
    [normalQueueIds, tracks],
  );

  const moveNormalQueueTrack = (trackId: string, direction: -1 | 1) => {
    setNormalQueueIds((current) => {
      const index = current.indexOf(trackId);
      const target = index + direction;
      if (index < 0 || target < 0 || target >= current.length) return current;
      const reordered = [...current];
      [reordered[index], reordered[target]] = [reordered[target], reordered[index]];
      return reordered;
    });
  };

  const progressPct = Math.round(progress * 100);
  const horasEscuchadas = Math.round(tracks.reduce((a, t) => a + t.duration, 0) / 60);

  // Contextual listening suggestion recovered from the standalone VIBRA PRO insights.
  // It is advisory and uses only the device's local clock and the user's local library.
  const profileTimeMoodSuggestion = (() => {
    const hour = new Date().getHours();
    if (hour >= 6 && hour < 12) return { mode: "happy" as MoodMode, label: "MAÑANA ACTIVA", note: "Un impulso luminoso para empezar el día." };
    if (hour >= 12 && hour < 15) return { mode: "dance" as MoodMode, label: "ENERGÍA DE MEDIODÍA", note: "Ritmo y movimiento para recargar." };
    if (hour >= 15 && hour < 19) return { mode: "chill" as MoodMode, label: "TARDE TRANQUILA", note: "Baja el ritmo y deja fluir la tarde." };
    if (hour >= 19 && hour < 23) return { mode: "party" as MoodMode, label: "NOCHE VIBRA", note: "Activa la sesión y eleva la energía." };
    return { mode: "ambient" as MoodMode, label: "MADRUGADA AMBIENT", note: "Una atmósfera suave para cerrar el día." };
  })();
  const profileRecentTracks = recentTrackIds
    .slice(0, 4)
    .map((id) => tracks.find((track) => track.id === id))
    .filter((track): track is TrackMeta => Boolean(track));
  const profileAnalyzedTrackCount = tracks.filter(
    (track) => (track.bpmConfidence ?? 0) >= 0.25 || (track.keyConfidence ?? 0) >= 0.25,
  ).length;
  const djCurrentBpm = (currentTrack?.bpmConfidence ?? 0) >= 0.4 && currentTrack?.bpm
    ? Math.round(currentTrack.bpm * (djMixEngineRef.current?.activeAudio.playbackRate || 1))
    : null;
  const djIncomingBpm = (plannedNextTrack?.bpmConfidence ?? 0) >= 0.4 && plannedNextTrack?.bpm
    ? Math.round(plannedNextTrack.bpm)
    : null;

  useEffect(() => { setDjCueTime(null); setDjPitchPercent(0); setManualBlendStarted(false); setDjCrossfaderPosition(0); }, [currentId]);
  const PRIMARY_NAV_ITEMS: { id: ViewMode; label: string; icon: string }[] = [
    { id: "player", label: "Reproductor", icon: "⌂" },
    { id: "library", label: "Biblioteca", icon: "♫" },
    { id: "playlists", label: "Playlists", icon: "▤" },
    { id: "modes", label: "Moods", icon: "✦" },
    { id: "karaoke", label: "Karaoke", icon: "♫" },
  ];

  return (
    <div className={standaloneAutoDj ? "hbg-vibra-pro hbg-auto-dj-standalone" : "hbg-vibra-pro"}>
      {view!=="eq"&&<div className="mod-header" style={{"--mod-color":mood.color} as React.CSSProperties}>
        <button type="button" className="vibra-header-back" aria-label="Volver a Universo HBG" title="Volver a Universo HBG" onClick={()=>hbgCore.setModule("universo")}>←</button>
        <span className="mod-icon" aria-hidden="true" style={{color:mood.color,filter:`drop-shadow(0 0 8px ${mood.color})`}}>≋</span>
        <div className="mod-title-group"><div className="mod-title">{standaloneAutoDj ? "AUTO DJ" : "VIBRA HBG"}</div></div>
        <div style={{marginLeft:"auto",display:"flex",gap:6,alignItems:"center"}}>{importMsg&&<span style={{fontFamily:"var(--font-mono)",fontSize:9,color:importMsg.startsWith("✓")?"var(--neon-green)":"var(--neon-pink)"}}>{importMsg}</span>}<button type="button" className="vibra-header-icon" aria-label="Abrir ajustes de VIBRA" title="Ajustes de VIBRA" onClick={()=>setView("perfil")}>⚙</button></div>
      </div>}

      {!(["player", "library", "playlists", "modes", "dj", "eq"] as ViewMode[]).includes(view) && (
        <header className="vibra-subscreen-header">
          <button type="button" className="vibra-back-button" onClick={() => setView("player")}>← Volver</button>
          <h1>{({ karaoke: "Karaoke", lyrics: "Letra y detalles", queue: "Cola", history: "Favoritos e historial", eq: "EQ Pro", scan: "Análisis DJ", upload: "Subir música", sources: "Fuentes musicales", focus: "Focus", relax: "Relax", perfil: "Ajustes", universo: "Universo HBG" } as Record<ViewMode, string>)[view]}</h1>
        </header>
      )}

      {view === "dj" && (
        <section className={`hbg-card vibra-dj-console ${partyMode ? "is-party" : ""}`} aria-label="Cabina única DJ VIBRA · Modo Fiesta">
          <header className="vibra-dj-header">
            <div>
              <div className="vibra-dj-eyebrow">VIBRA PRO / MODO FIESTA</div>
              <h2 className="vibra-dj-title">DJ VIBRA</h2>
              <p className="vibra-dj-subtitle">Una sola cabina y un solo DJ. Auto DJ es el motor de mezcla que trabaja dentro de esta sesión.</p>
            </div>
            <div className={`vibra-dj-live ${isPlaying ? "is-live" : ""}`} aria-live="polite">
              <span className="vibra-dj-live-dot" />
              {isPlaying ? "EN VIVO" : "EN ESPERA"}
            </div>
          </header>

          <div className="vibra-dj-tools" aria-label="Herramientas de DJ VIBRA">
            <button type="button" onClick={() => setView("eq")}>≋ EQ Pro</button>
            <button type="button" onClick={() => setView("scan")}>◌ Análisis DJ</button>
            <button type="button" onClick={() => hbgCore.publishEvent("hbg.ui.core.open", {})}>◉ HBG CORE</button>
            <button type="button" onClick={() => setView("sources")}>♫ Fuentes</button>
            <button type="button" onClick={() => setView("upload")}>↑ Música local</button>
            <button type="button" onClick={() => setView("focus")}>◎ Focus</button>
            <button type="button" onClick={() => setView("relax")}>☾ Relax</button>
            <button type="button" aria-expanded={handsFreePanelOpen} onClick={() => setHandsFreePanelOpen((open) => !open)}>🎙️ Manos Libres · Voz ON/OFF</button>
          </div>
          {handsFreePanelOpen && <div className="vibra-player-handsfree-panel" aria-label="HBG Core, escucha y manos libres"><VoiceCommandBar accentColor={mood.color}/></div>}

          {savedAutoDjSession && (
            <div className="hbg-card" style={{ marginTop: 12, border: "1px solid var(--border-dim)" }}>
              <div style={{ fontFamily: "var(--font-display)", fontSize: 11, fontWeight: 700 }}>SESIÓN AUTO DJ GUARDADA</div>
              <div style={{ fontFamily: "var(--font-mono)", fontSize: 9, color: "var(--text-muted)", marginTop: 5 }}>
                {tracks.find((track) => track.id === savedAutoDjSession.currentTrackId)?.title ?? "Pista no disponible"} · posición {formatDuration(savedAutoDjSession.currentTime)} · guardada {new Date(savedAutoDjSession.savedAt).toLocaleString()}
              </div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 9 }}>
                <button type="button" className="hbg-btn hbg-btn-primary" onClick={() => void resumeSavedAutoDjSession().then((ok) => { if (!ok) setError("No se pudo reanudar la sesión Auto DJ guardada."); })}>
                  ▶ CONTINUAR SESIÓN
                </button>
                <button type="button" className="hbg-btn hbg-btn-ghost" onClick={() => void finishAutoDjSession()}>
                  FINALIZAR Y BORRAR SESIÓN
                </button>
              </div>
              <div style={{ fontFamily: "var(--font-mono)", fontSize: 9, color: "var(--text-muted)", marginTop: 7 }}>
                La sesión se guarda sin reproducirse automáticamente al abrir VIBRA. La reanudación requiere que pulses CONTINUAR.
              </div>
            </div>
          )}

          <div className="hbg-card" style={{ margin: "12px 0", padding: 12, border: `1px solid ${ambientAnalysisStatus === "active" ? "var(--neon-pink)" : "var(--border-dim)"}` }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
              <div>
                <div className="vibra-dj-section-label">LECTURA DEL AMBIENTE</div>
                <strong style={{ display: "block", marginTop: 4, fontSize: 12 }}>
                  {ambientAnalysisStatus === "active"
                    ? ({ quiet: "AMBIENTE TRANQUILO", normal: "AMBIENTE MODERADO", lively: "AMBIENTE ACTIVO", loud: "AMBIENTE MUY ACTIVO" }[ambientSnapshot?.level ?? "normal"])
                    : ambientAnalysisStatus === "starting" ? "SOLICITANDO MICRÓFONO…" : "ANÁLISIS AMBIENTAL DESACTIVADO"}
                </strong>
                <small style={{ display: "block", marginTop: 4, color: "var(--text-muted)", fontSize: 10 }}>
                  {ambientAnalysisStatus === "active"
                    ? "Medición local de intensidad sonora; Auto DJ adapta la energía si no fijaste otra dirección musical."
                    : "Actívalo cuando quieras. El audio no se graba ni se envía."}
                </small>
              </div>
              <button
                type="button"
                className={ambientAnalysisStatus === "active" ? "hbg-btn hbg-btn-ghost" : "hbg-btn hbg-btn-primary"}
                aria-pressed={ambientAnalysisStatus === "active"}
                disabled={ambientAnalysisStatus === "starting" || !partyMode}
                onClick={() => ambientAnalysisStatus === "active"
                  ? void stopPartyAmbientAnalysis()
                  : void startPartyAmbientAnalysis()}
              >
                {ambientAnalysisStatus === "starting" ? "CONECTANDO…" : ambientAnalysisStatus === "active" ? "DETENER ESCUCHA" : "ANALIZAR AMBIENTE"}
              </button>
            </div>
            {ambientAnalysisStatus === "active" && ambientSnapshot && (
              <div role="status" aria-live="polite" style={{ marginTop: 9, fontFamily: "var(--font-mono)", fontSize: 9, color: "var(--text-secondary)" }}>
                NIVEL {Math.round(ambientSnapshot.energy * 100)}% · ACTUALIZADO {new Date(ambientSnapshot.sampledAt).toLocaleTimeString()}
              </div>
            )}
          </div>

          <div className="vibra-dj-stage">
            <div className="vibra-dj-stage-top">
              <span>{partyMode ? "MODO FIESTA / ENERGÍA ALTA" : "MODO FIESTA / CONTROL MANUAL"}</span>
              <span>{tracks.length} PISTAS EN BIBLIOTECA</span>
            </div>

            {autoDjEnabled && (
              <div className="vibra-dj-direction-panel" aria-label="Controles de reproducción y navegación de Auto DJ" style={{ margin: "12px 0" }}>
                <div className="vibra-dj-section-label">CONTROLES DE PISTA</div>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 10, flexWrap: "nowrap" }}>
                  <button
                    type="button"
                    className="hbg-btn hbg-btn-ghost"
                    aria-label="Retroceder 10 segundos"
                    title="Retroceder 10 segundos"
                    disabled={!currentTrack || loading}
                    onPointerDown={(event) => { event.preventDefault(); startAutoDjSeekHold(-1); }}
                    onPointerUp={stopAutoDjSeekHold}
                    onPointerLeave={stopAutoDjSeekHold}
                    onPointerCancel={stopAutoDjSeekHold}
                    onLostPointerCapture={stopAutoDjSeekHold}
                    style={{ minWidth: 58, minHeight: 44, touchAction: "none" }}
                  >−10s</button>
                  <button
                    type="button"
                    className="hbg-btn hbg-btn-primary"
                    aria-label={isPlaying ? "Pausar música" : "Reproducir música"}
                    onClick={togglePlay}
                    disabled={!currentTrack || loading}
                    style={{ minWidth: 76, minHeight: 48, fontSize: 17 }}
                  >{loading ? "◎" : isPlaying ? "Ⅱ" : "▶"}</button>
                  <button
                    type="button"
                    className="hbg-btn hbg-btn-ghost"
                    aria-label="Adelantar 10 segundos"
                    title="Adelantar 10 segundos"
                    disabled={!currentTrack || loading}
                    onPointerDown={(event) => { event.preventDefault(); startAutoDjSeekHold(1); }}
                    onPointerUp={stopAutoDjSeekHold}
                    onPointerLeave={stopAutoDjSeekHold}
                    onPointerCancel={stopAutoDjSeekHold}
                    onLostPointerCapture={stopAutoDjSeekHold}
                    style={{ minWidth: 58, minHeight: 44, touchAction: "none" }}
                  >+10s</button>
                </div>
                <small style={{ display: "block", marginTop: 6, textAlign: "center", fontFamily: "var(--font-mono)", fontSize: 9, color: "var(--text-muted)" }}>Un toque salta 10 segundos; mantén presionado para repetir saltos de 10 segundos. Solo afecta la canción actual de Auto DJ.</small>
              </div>
            )}

            <div className="vibra-dj-stage-foot">
              <span>{isPlaying ? "Audio en reproducción" : "Audio pausado"}</span>
              <span>{audioAnalyser ? "Visualizador activo" : "Visualizador no disponible"}</span>
              <span>{djMixEngineRef.current && Math.abs(djMixEngineRef.current.incomingAudio.playbackRate - 1) > 0.001
                ? `AJUSTE TEMPO ${Math.round((djMixEngineRef.current.incomingAudio.playbackRate - 1) * 100)}%`
                : "TEMPO BASE"}</span>
              <span>
                {djMixStatus === "mixing" ? "CROSSFADE EN CURSO" :
                  djMixStatus === "ready" ? "SIGUIENTE DECK LISTO" :
                    djMixStatus === "preloading" ? "PREPARANDO SIGUIENTE" :
                      djMixEngineRef.current ? "Mezcla inteligente preparada" : "Reproducción continua"}
              </span>
            </div>
          </div>

          <div className="vibra-dj-deck-grid" aria-label="Decks A y B de DJ VIBRA">
            {([
              { deck: djMixEngineRef.current?.activeDeck ?? "A", role: "EN AIRE", track: currentTrack, active: true },
              { deck: djMixEngineRef.current?.incomingDeck ?? "B", role: "ENTRANTE", track: plannedNextTrack, active: false },
            ] as const).map((deck) => (
              <article
                key={deck.deck}
                className={`vibra-dj-deck ${deck.active ? "is-active" : "is-next"} ${!deck.active && (djMixStatus === "ready" || djMixStatus === "mixing") ? "is-prepared" : ""}`}
                aria-label={`Deck ${deck.deck} ${deck.role}`}
              >
                <div className="vibra-dj-deck-art">
                  {deck.track?.artworkUrl
                    ? <img src={deck.track.artworkUrl} alt={`Portada de ${deck.track.title}`} loading="lazy" />
                    : <span aria-hidden="true">{deck.deck === "A" ? "◉" : "✦"}</span>}
                </div>
                <div className="vibra-dj-deck-top">
                  <span>DECK {deck.deck}</span>
                  <span className="vibra-dj-deck-state">
                    {deck.active ? "● EN AIRE" :
                      djMixStatus === "mixing" ? "↔ MEZCLANDO" :
                        djMixStatus === "ready" ? "● PREPARADO" :
                          djMixStatus === "preloading" ? "◌ CARGANDO" : "◌ EN ESPERA"}
                  </span>
                </div>
                <strong title={deck.track?.title ?? (deck.active ? "Elige una pista" : "Añade una pista")}>
                  {deck.track?.title ?? (deck.active ? "Selecciona música para iniciar" : "Añade otra pista para mezclar")}
                </strong>
                <small>{deck.track?.artist || (deck.track ? "Artista desconocido" : "Carga música desde Biblioteca o Fuentes")}</small>
                <small>{formatDjAnalysis(deck.track)}</small>
                <small className="vibra-dj-deck-bpm">BPM {deck.track?.bpm && (deck.track.bpmConfidence ?? 0) >= 0.4 ? Math.round(deck.track.bpm) : "—"}</small>
              </article>
            ))}
          </div>

          <section className="vibra-dj-mixer-panel" aria-label="Mezclador de dos decks">
            <div className="vibra-dj-mixer-heading"><h3>Mezclador dual</h3><span>Deck A · Deck B</span></div>
            <div className="vibra-dj-bpm-readout">
              <div><small>Deck A · BPM</small><strong>{djCurrentBpm ?? "—"}</strong></div>
              <div><small>Deck B · BPM</small><strong>{djIncomingBpm ?? "—"}</strong></div>
            </div>
            <label className="vibra-dj-crossfader">
              <span>Crossfader</span>
              <input type="range" min={0} max={100} step={1} value={djCrossfaderPosition}
                disabled={!djMixEngineRef.current || !djMixEngineRef.current.incomingAudio.src || djMixEngineRef.current.incomingAudio.paused || djMixEngineRef.current.isTransitioning}
                onChange={(event) => {
                  const next = Number(event.target.value);
                  const applied = djMixEngineRef.current?.setManualCrossfader(next / 100) ?? false;
                  if (applied) setDjCrossfaderPosition(next);
                  else setError("El crossfader manual necesita la cabina activa y no puede cambiar durante un crossfade automático.");
                }}
                aria-label="Crossfader entre Deck A y Deck B" />
              <small><span>Deck A</span><span>Centro</span><span>Deck B</span></small>
            </label>
            <label className="vibra-dj-pitch">
              <span>Pitch · {djPitchPercent > 0 ? "+" : ""}{djPitchPercent}%</span>
              <input type="range" min={-6} max={6} step={0.5} value={djPitchPercent}
                onChange={(event) => {
                  const next = Number(event.target.value);
                  const audio = djMixEngineRef.current?.activeAudio ?? audioRef.current;
                  if (audio) {
                    audio.playbackRate = 1 + next / 100;
                    try { audio.preservesPitch = true; } catch { /* WebView-dependent support. */ }
                    setDjPitchPercent(next);
                  }
                }}
                aria-label="Pitch del deck activo" />
            </label>
            <div className="vibra-dj-manual-blend">
              <button type="button" onClick={() => {
                const engine = djMixEngineRef.current;
                void engine?.startIncomingForManualBlend().then((started) => {
                  if (started) { setManualBlendStarted(true); setError(null); }
                  else setError("Deck B necesita una pista preparada por Auto DJ antes de iniciar la mezcla manual.");
                });
              }} disabled={!plannedNextTrack || !djMixEngineRef.current?.incomingAudio.src || manualBlendStarted || djMixEngineRef.current?.isTransitioning}>
                ▶ Iniciar Deck B
              </button>
              <button type="button" onClick={() => {
                const engine = djMixEngineRef.current;
                const nextTrack = plannedNextTrack;
                if (!engine || !nextTrack || !engine.promoteIncomingDeck()) {
                  setError("No se puede cambiar a Deck B: inicia la pista entrante y termina el crossfader.");
                  return;
                }
                audioRef.current = engine.activeAudio;
                currentIdRef.current = nextTrack.id;
                playbackPositionRef.current = engine.activeAudio.currentTime;
                setCurrentId(nextTrack.id);
                setCurrentTime(engine.activeAudio.currentTime);
                setDuration(engine.activeAudio.duration || nextTrack.duration);
                setProgress(engine.activeAudio.duration > 0 ? engine.activeAudio.currentTime / engine.activeAudio.duration : 0);
                setIsPlaying(!engine.activeAudio.paused);
                djPreparedTrackIdRef.current = null;
                djPreparingTrackIdRef.current = null;
                plannedNextTrackRef.current = null;
                setDjMixStatus("standby");
                setManualBlendStarted(false);
                setDjCrossfaderPosition(0);
                setError(null);
              }} disabled={!manualBlendStarted || djCrossfaderPosition < 95 || !plannedNextTrack || djMixEngineRef.current?.isTransitioning}>
                Cambiar a Deck B
              </button>
            </div>
            <div className="vibra-dj-transport">
              <button type="button" aria-label={isPlaying ? "Pausar deck activo" : "Reproducir deck activo"} onClick={togglePlay} disabled={!currentTrack || loading}>{isPlaying ? "Ⅱ Pausa" : "▶ Play"}</button>
              <button type="button" aria-label={djCueTime === null ? "Marcar punto Cue" : "Volver al punto Cue"} onClick={() => {
                const audio = djMixEngineRef.current?.activeAudio ?? audioRef.current;
                if (!audio) return;
                if (djCueTime === null) setDjCueTime(audio.currentTime);
                else {
                  audio.currentTime = Math.max(0, Math.min(audio.duration || duration, djCueTime));
                  setCurrentTime(audio.currentTime);
                  setProgress(audio.duration > 0 ? audio.currentTime / audio.duration : 0);
                }
              }} disabled={!currentTrack}>{djCueTime === null ? "● Marcar Cue" : "↩ Volver a Cue"}</button>
              <button type="button" aria-label="Sincronizar BPM del deck entrante" onClick={() => {
                const rate = djMixEngineRef.current?.setIncomingTempoMatch(djCurrentBpm, djIncomingBpm) ?? null;
                if (rate === null) setError("Sync BPM no disponible: analiza ambas pistas y prepara el Deck B.");
                else setError(`Sync BPM aplicado al Deck B: ${Math.round(rate * 1000) / 10}%`);
              }} disabled={!djCurrentBpm || !djIncomingBpm || !plannedNextTrack}>{ "↔ Sync" }</button>
            </div>
          </section>

          <div className="vibra-dj-energy" aria-label="Energía estimada de la pista actual">
            <div className="vibra-dj-energy-top">
              <span>Energía de la pista · análisis local</span>
              <strong>{currentTrack?.energyLevel !== undefined
                ? `${Math.round(Math.max(0, Math.min(1, currentTrack.energyLevel)) * 100)}%`
                : "Disponible tras análisis local"}</strong>
            </div>
            <div className="vibra-dj-energy-meter" role="img" aria-label={currentTrack?.energyLevel !== undefined
              ? `Energía estimada ${Math.round(Math.max(0, Math.min(1, currentTrack.energyLevel)) * 100)} por ciento`
              : "Energía de pista aún no analizada"}>
              <span style={{ width: currentTrack?.energyLevel !== undefined
                ? `${Math.max(0, Math.min(1, currentTrack.energyLevel)) * 100}%`
                : "0%" }} />
            </div>
            <small>{musicDirection.energy === "up" ? "DIRECCIÓN DE SESIÓN: SUBIR ENERGÍA" : "DIRECCIÓN DE SESIÓN: ESTABLE"} · {currentTrack?.energyLevel !== undefined
              ? "Energía estimada de la pista actual."
              : "No se ha estimado la energía de esta pista."}</small>
          </div>

          <div className="vibra-dj-mode-grid">
            <button
              type="button"
              className={`vibra-dj-mode vibra-dj-party ${partyMode ? "is-active" : ""}`}
              aria-pressed={partyMode}
              onClick={() => {
                const enabled = !partyMode;
                void hbgCore.dispatchAction("music.party", { enabled }).then((actionResult) => {
                  if (!actionResult.success) setError(actionResult.error ?? "No se pudo cambiar Modo Fiesta.");
                });
              }}
            >
              <span className="vibra-dj-mode-icon">✦</span>
              <span className="vibra-dj-mode-copy">
                <strong>MODO FIESTA</strong>
                <small>{partyMode ? "SESIÓN DJ ACTIVA · AUTO DJ CONDUCE LA MEZCLA" : "ACTIVA LA ÚNICA CABINA DJ VIBRA"}</small>
              </span>
              <span className="vibra-dj-mode-state">{partyMode ? "ACTIVO" : "INICIAR"}</span>
            </button>
          </div>
          <button type="button" className={radioMode ? "vibra-player-chip is-active" : "vibra-player-chip"} aria-pressed={radioMode} onClick={toggleRadioMode}>
            {radioMode ? "∞ Modo Radio activo" : "∞ Activar Modo Radio"}
          </button>

          <div className="hbg-card" style={{ marginTop: 12, marginBottom: 12, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
            <div>
              <div className="section-title" style={{ marginBottom: 4 }}>DJ VIBRA · Voz y Karaoke</div>
              <small style={{ color: "var(--text-muted)", fontFamily: "var(--font-mono)", fontSize: 9 }}>Anuncios hablados locales durante Modo Fiesta. La música baja temporalmente y continúa sonando.</small>
            </div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <button type="button" className="hbg-btn hbg-btn-ghost" aria-pressed={djVoiceEnabled} onClick={() => {
                setDjVoiceEnabled((enabled) => {
                  const next = !enabled;
                  writeStoredValue("hbg_vibra_dj_voice", String(next));
                  return next;
                });
              }}>
                VOZ {djVoiceEnabled ? "ACTIVA" : "INACTIVA"}
              </button>
              <button type="button" className="hbg-btn hbg-btn-ghost" aria-pressed={karaokeEnabled} onClick={() => {
                setKaraokeEnabled((enabled) => {
                  const next = !enabled;
                  writeStoredValue("hbg_vibra_karaoke_enabled", String(next));
                  return next;
                });
              }}>
                KARAOKE {karaokeEnabled ? "ACTIVO" : "INACTIVO"}
              </button>
            </div>
          </div>

          <div className="vibra-dj-direction-panel">
            <div className="vibra-dj-section-label">Dirección musical</div>
            <div className="vibra-dj-direction">
              <input
                className="hbg-input"
                aria-label="Objetivo musical"
                placeholder="Ej.: cantar, música bailable…"
                value={directionInput}
                onChange={(event) => setDirectionInput(event.target.value)}
                onKeyDown={(event) => { if (event.key === "Enter") applyMusicDirection(); }}
              />
              <button className="hbg-btn hbg-btn-primary" onClick={applyMusicDirection}>APLICAR</button>
            </div>
            <div className="vibra-dj-direction-meta">
              <span>OBJETIVO: <strong>{musicDirection.goal || "LIBRE"}</strong></span>
              <span>ENERGÍA: <strong>{musicDirection.energy === "up" ? "ALTA" : "ESTABLE"}</strong></span>
              {musicDirection.vocalFocus && <span>PRIORIDAD VOCAL</span>}
            </div>
          </div>

          {partyMode && karaokeEnabled && (
            <section className="hbg-card" aria-label="Karaoke local sincronizado" style={{ marginBottom: 12 }}>
              <div className="section-title">Karaoke · Modo Fiesta</div>
              <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", marginBottom: 10 }}>
                <button type="button" className="hbg-btn hbg-btn-primary" onClick={() => lyricsInputRef.current?.click()} disabled={!currentTrack}>IMPORTAR LETRA .LRC</button>
                <button type="button" className="hbg-btn hbg-btn-ghost" onClick={() => {
                  if (!currentTrack) return;
                  void deleteTrackLyrics(currentTrack.id).then(() => {
                    setLyricLines([]);
                    setLyricsStatus("Letra local eliminada para esta canción.");
                  }).catch(() => setLyricsStatus("No se pudo eliminar la letra local."));
                }} disabled={!currentTrack || lyricLines.length === 0}>QUITAR LETRA</button>
                <input ref={lyricsInputRef} type="file" accept=".lrc,.txt,.srt,text/plain,application/x-subrip" style={{ display: "none" }}
                  onClick={(event) => { (event.target as HTMLInputElement).value = ""; }}
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (file) void handleLyricsImport(file);
                    if (lyricsInputRef.current) lyricsInputRef.current.value = "";
                  }}
                />
              </div>
              <div style={{ minHeight: 116, borderRadius: 8, padding: "18px 12px", background: "rgba(0,0,0,0.18)", textAlign: "center" }} aria-live="off">
                {lyricLines.length ? (() => {
                  const activeIndex = findActiveLyricIndex(lyricLines, currentTime);
                  const startIndex = activeIndex < 0 ? 0 : activeIndex;
                  return lyricLines.slice(startIndex, startIndex + 4).map((line, index) => (
                    <p key={`${line.timeMs}-${index}`} style={{
                      margin: "7px 0", fontFamily: "var(--font-display)",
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
                {currentTrack?.title ?? "Sin canción seleccionada"} · {lyricsStatus} · Las letras se guardan solo en este dispositivo.
              </div>
            </section>
          )}

          <div className="vibra-dj-track-grid">
            <div className="vibra-dj-track">
              <span className="vibra-dj-section-label">Ahora suena</span>
              <strong title={currentTrack?.title ?? "Sin canción"}>{currentTrack?.title ?? "Sin canción seleccionada"}</strong>
              <small>{currentTrack?.artist || (currentTrack ? "Artista desconocido" : "Importa música para iniciar")}</small>
              <small>{formatDjAnalysis(currentTrack)}</small>
            </div>
            <div className="vibra-dj-track vibra-dj-track-next">
              <span className="vibra-dj-section-label">Siguiente pista</span>
              <strong title={plannedNextTrack?.title ?? "Buscando alternativa"}>{plannedNextTrack?.title ?? (tracks.length <= 1 ? "Agrega otra canción" : "Buscando alternativa")}</strong>
              <small>{plannedNextTrack?.artist || (plannedNextTrack ? "Artista desconocido" : tracks.length <= 1 ? "Se necesitan dos pistas para evitar repetir" : "Auto DJ amplía la búsqueda dentro de tu biblioteca")}</small>
              <small>{formatDjAnalysis(plannedNextTrack)}</small>
            </div>
          </div>

          <div className="vibra-dj-controls">
            <button type="button" className="hbg-btn hbg-btn-ghost" onClick={() => plannedNextTrack && void playTrack(plannedNextTrack.id, false, true)} disabled={!plannedNextTrack || loading}>
              CARGAR SIGUIENTE
            </button>
            <button type="button" className="hbg-btn hbg-btn-ghost" onClick={() => setView("player")}>
              ABRIR REPRODUCTOR
            </button>
          </div>

        </section>
      )}

      {/* Bulk folder selection for browsers without the native Android MediaStore bridge. */}
      <input
        ref={deviceScanDirectoryInputRef}
        type="file"
        accept=".mp3,.wav,.ogg,.flac,.aac,.m4a,audio/*"
        multiple
        style={{ display: "none" }}
        {...({ webkitdirectory: "", directory: "" } as Record<string, string>)}
        onChange={(event) => { void handleDeviceScan(event.target.files); }}
        onClick={(event) => { (event.target as HTMLInputElement).value = ""; }}
      />
      {/* SUBIR MÚSICA — pantalla dedicada de importación local */}
      {view === "upload" && (
        <section className="hbg-card vibra-library-upload" aria-label="Subir música a VIBRA">
          <div className="vibra-screen-kicker">VIBRA PRO / BIBLIOTECA LOCAL</div>
          <div className="vibra-upload-orbit" aria-hidden="true">↑</div>
          <h2 className="vibra-screen-title">SUBIR MÚSICA</h2>
          <p className="vibra-screen-copy">Añade audio desde tu dispositivo. VIBRA lo organiza en tu biblioteca local; tus archivos originales no se modifican.</p>
          <div className="vibra-upload-formats" aria-label="Formatos compatibles">
            {["MP3","WAV","OGG","FLAC","AAC","M4A"].map((format) => <span key={format}>{format}</span>)}
          </div>
          <button type="button" className="hbg-btn hbg-btn-primary vibra-screen-action" onClick={importFromLibrary} disabled={androidScanInProgressRef.current || deviceScanStatus?.startsWith("ESCANEANDO") || deviceScanStatus?.startsWith("PREPARANDO")}>
            {deviceScanStatus?.startsWith("ESCANEANDO") || deviceScanStatus?.startsWith("PREPARANDO") ? "◎ ESCANEANDO…" : "↑ SELECCIONAR MÚSICA"}
          </button>
          <button type="button" className="hbg-btn hbg-btn-ghost vibra-screen-action" onClick={() => setView("library")}>ABRIR BIBLIOTECA · {tracks.length} PISTAS</button>
          {(deviceScanStatus || importMsg) && <div role="status" aria-live="polite" className="vibra-screen-status">{deviceScanStatus || importMsg}</div>}
        </section>
      )}

      {/* FOCUS — pantalla dedicada, intención aplicada a la reproducción existente */}
      {view === "focus" && (
        <section className="hbg-card vibra-mode-screen vibra-focus-screen" aria-label="Modo Focus">
          <div className="vibra-screen-kicker">VIBRA PRO / CONCENTRACIÓN</div>
          <div className="vibra-focus-orb" aria-hidden="true"><span>◎</span></div>
          <h2 className="vibra-screen-title">FOCUS</h2>
          <div className="vibra-focus-duration">{String(Math.floor(focusSeconds / 60)).padStart(2, "0") + ":" + String(focusSeconds % 60).padStart(2, "0")} <span>{focusRunning ? "SESIÓN EN CURSO" : focusSeconds === 0 ? "SESIÓN COMPLETADA" : "SESIÓN · 25 MIN"}</span></div>
          <p className="vibra-screen-copy">Un entorno sonoro estable para trabajar, estudiar o crear. Activa la intención Focus y continúa desde el reproductor compacto.</p>
          <div className="vibra-mode-chips"><span>AMBIENTE CONTROLADO</span><span>BAJA DISTRACCIÓN</span><span>SESIÓN 25 MIN</span></div>
          <div className="vibra-focus-actions"><button type="button" className="hbg-btn hbg-btn-primary vibra-screen-action" disabled={focusSeconds === 0} onClick={() => { if (!focusRunning) { void activateMood("focus").then((result) => { if (!result.success && result.error) setError(result.error); else setFocusRunning(true); }); } else setFocusRunning(false); }}>{focusRunning ? "Ⅱ PAUSAR FOCUS" : "▶ " + (focusSeconds === 0 ? "SESIÓN FINALIZADA" : "INICIAR FOCUS")}</button><button type="button" className="hbg-btn hbg-btn-ghost vibra-screen-action" onClick={() => { setFocusRunning(false); setFocusSeconds(25 * 60); }}>↻ REINICIAR · 25 MIN</button></div>
        </section>
      )}

      {/* RELAX — paisaje lunar y soundscapes para la intención chill */}
      {view === "relax" && (
        <section className="hbg-card vibra-mode-screen vibra-relax-screen" aria-label="Modo Relax">
          <div className="vibra-screen-kicker">VIBRA PRO / PAUSA Y RECUPERACIÓN</div>
          <div className="vibra-relax-landscape" aria-hidden="true"><div className="vibra-relax-moon" /><div className="vibra-relax-horizon" /></div>
          <h2 className="vibra-screen-title">RELAX</h2>
          <p className="vibra-screen-copy">Baja la intensidad y deja espacio para respirar. Elige una atmósfera visual y activa la intención Chill; el audio continúa bajo el control del reproductor.</p>
          <div className="vibra-relax-soundscapes" aria-label="Paisajes sonoros sugeridos">
            {["LLUVIA","OCÉANO","BOSQUE","VIENTO"].map((scene,index) => <button type="button" key={scene} data-scene={index} aria-pressed={relaxScene === scene} onClick={() => setRelaxScene(scene)}>{scene}</button>)}
          </div>
          <div className="vibra-mode-chips"><span>ATMÓSFERA SUAVE</span><span>ENERGÍA BAJA</span><span>PAUSA CONSCIENTE</span></div>
          <button type="button" className="hbg-btn hbg-btn-primary vibra-screen-action" onClick={() => { void activateMood("chill").then((result) => { if (!result.success && result.error) setError(result.error); else setView("player"); }); }}>☾ ACTIVAR RELAX · {relaxScene}</button>
        </section>
      )}

      {view === "sources" && (
        <section className="hbg-card vibra-source-screen" aria-label="Búsqueda musical inteligente">
          <header className="vibra-screen-header"><div><small>HBG SMART MUSIC DISCOVERY</small><h2>Descubrir música</h2><p>HBG busca en tu biblioteca y consulta automáticamente los catálogos gratuitos compatibles. No necesitas elegir sitios ni proveedores.</p></div></header>
          <div className="vibra-source-search">
            <label>¿Qué quieres escuchar?<input className="hbg-input" value={sourceQuery} onChange={(event)=>setSourceQuery(event.target.value)} onKeyDown={(event)=>{if(event.key==="Enter")void searchMusicSource();}} placeholder="Canción, artista, género o ambiente…" aria-label="Buscar música"/></label>
            <button type="button" className="hbg-btn hbg-btn-primary" onClick={()=>void searchMusicSource()} disabled={sourceLoading||!sourceQuery.trim()}>{sourceLoading?"BUSCANDO…":"BUSCAR MÚSICA"}</button>
          </div>
          <p className="vibra-source-status" role="status" aria-live="polite">{sourceStatus}</p>
          {smartSearchLocalResults.length>0 && <div className="vibra-source-results" aria-label="Coincidencias en tu biblioteca">
            <strong>Tu biblioteca</strong>
            {smartSearchLocalResults.map((track)=><article className="vibra-source-result" key={"local:"+track.id}>
              <span className="vibra-source-cover" aria-hidden="true">♫</span>
              <div className="vibra-source-result-info"><strong>{track.title}</strong><small>{track.artist} · {formatDuration(track.duration)}</small></div>
              <button type="button" className="hbg-btn hbg-btn-primary" onClick={()=>void playTrack(track.id)}>REPRODUCIR</button>
            </article>)}
          </div>}
          {sourceResults.length>0 && <div className="vibra-source-results" aria-label="Resultados de catálogos gratuitos">
            <strong>Más resultados</strong>
            {sourceResults.map((track)=><article className="vibra-source-result" key={track.source+":"+track.id}>
              {track.artworkUrl?<img src={track.artworkUrl} alt={"Portada de "+track.title} loading="lazy"/>:<span className="vibra-source-cover" aria-hidden="true">♫</span>}
              <div className="vibra-source-result-info"><strong>{track.title}</strong><small>{track.artist} · {formatDuration(track.duration)}</small>{track.licenseUrl&&<a href={track.licenseUrl} target="_blank" rel="noreferrer">Licencia y atribución</a>}</div>
              <button type="button" className="hbg-btn hbg-btn-primary" onClick={()=>void addAndPlaySourceTrack(track)}>REPRODUCIR</button>
            </article>)}
          </div>}          {!sourceLoading && sourceQuery.trim() && smartSearchLocalResults.length===0 && sourceResults.length===0 && <div className="vibra-source-results" aria-label="Alternativas de música online">
            <strong>¿Quieres continuar en otro servicio?</strong>
            <div className="vibra-library-source-chips">
              <a className="vibra-library-source-link" href={"https://open.spotify.com/search/"+encodeURIComponent(sourceQuery)} target="_blank" rel="noreferrer">Spotify</a>
              <a className="vibra-library-source-link" href={"https://music.youtube.com/search?q="+encodeURIComponent(sourceQuery)} target="_blank" rel="noreferrer">YouTube Music</a>
            </div>
          </div>}

        </section>
      )}

      {view === "karaoke" && (
        <section className="hbg-card vibra-karaoke-screen" aria-label="Karaoke local">
          <header className="vibra-screen-header"><div><small>KARAOKE · LETRA LOCAL SIN SUBIDA</small><h2>{currentTrack?.title ?? "Karaoke"}</h2><p>{currentTrack?.artist ?? "Selecciona una pista en Biblioteca"} · {lyricsStatus}</p></div></header>
          <VibraEnergyCore active={isPlaying} color={mood.color}/>

          <div className={"vibra-karaoke-lyrics "+(karaokeDuet?"is-duet":"")} aria-live="polite">
            {lyricLines.length ? (()=>{const active=findActiveLyricIndex(lyricLines,currentTime);const start=active<0?0:Math.max(0,active-1);return lyricLines.slice(start,start+5).map((line,index)=><p key={line.timeMs+"-"+index} className={start+index===active?"is-current":""} style={{"--karaoke-line-color":start+index===active?mood.color:(karaokeDuet&&index%2===1?"#e879ff":"#77eaff")} as React.CSSProperties}>{line.text}</p>);})() :
            <div className="vibra-karaoke-empty"><strong>Letra no disponible</strong><p>Sube una letra local (.lrc, .txt o .srt) o créala manualmente. Se guarda solo en este dispositivo.</p></div>}
          </div>
          <input ref={lyricsInputRef} type="file" accept=".lrc,.txt,.srt,text/plain,application/x-subrip" hidden aria-label="Seleccionar archivo de letra local" onChange={(event)=>{const file=event.target.files?.[0];if(file)void handleLyricsImport(file);event.currentTarget.value="";}}/>
          <div className="vibra-karaoke-controls">
            <button type="button" className="hbg-btn hbg-btn-primary" onClick={()=>lyricsInputRef.current?.click()} disabled={!currentTrack}>SUBIR LETRA</button>
            <button type="button" className="hbg-btn hbg-btn-ghost" onClick={()=>void prevTrack()} disabled={!currentTrack||tracks.length<2} aria-label="Pista anterior">⏮</button>
            <button type="button" className="hbg-btn hbg-btn-primary" onClick={togglePlay} disabled={!currentTrack||loading} aria-label={isPlaying?"Pausar karaoke":"Reproducir karaoke"}>{isPlaying?"⏸ PAUSAR":"▶ REPRODUCIR"}</button>
            <button type="button" className="hbg-btn hbg-btn-ghost" onClick={()=>void nextTrack()} disabled={!currentTrack||tracks.length<2} aria-label="Pista siguiente">⏭</button>
            <button type="button" className="hbg-btn hbg-btn-ghost" aria-pressed={karaokeRepeatEnabled} onClick={()=>setKaraokeRepeatEnabled((enabled)=>!enabled)}>REPETIR SECCIÓN {karaokeRepeatEnabled?"ON":"OFF"}</button>
            <button type="button" className="hbg-btn hbg-btn-ghost" aria-pressed={karaokeDuet} onClick={()=>setKaraokeDuet((enabled)=>!enabled)}>DUETO {karaokeDuet?"ON":"OFF"}</button>
            <button type="button" className="hbg-btn hbg-btn-ghost" onClick={()=>setKaraokeCountdown((value)=>value===null?3:null)}>{karaokeCountdown===null?"GUÍA DE VOZ · 3, 2, 1":"ENTRA EN "+karaokeCountdown}</button>
            <label className="vibra-karaoke-rate">Tempo / tono básico<input type="range" min={0.75} max={1.25} step={0.05} value={karaokePlaybackRate} onChange={(event)=>applyKaraokePlaybackRate(Number(event.target.value))} aria-label="Ajuste básico de tempo y tono"/></label>
            <button type="button" className="hbg-btn hbg-btn-ghost" onClick={()=>setView("lyrics")}>LETRA / DETALLES</button>
          </div>
          <p className="vibra-source-status">La velocidad y tono básicos están acoplados en el control nativo del navegador; no se promete separación vocal/instrumental sin stems disponibles.</p>
        </section>
      )}

      {view === "lyrics" && (
        <section className="hbg-card vibra-lyrics-details" aria-label="Letra y detalles de pista">
          <header className="vibra-screen-header"><div><small>DETALLES DE PISTA</small><h2>{currentTrack?.title ?? "Sin pista seleccionada"}</h2><p>{currentTrack?.artist ?? "Elige una canción en Biblioteca"} · {formatDuration(currentTime)} / {formatDuration(duration||currentTrack?.duration||0)}</p></div></header>
          <VibraEnergyCore active={isPlaying} color={mood.color}/>
          <dl className="vibra-track-detail-list"><div><dt>Fuente</dt><dd>{currentTrack?.source?.toUpperCase() ?? "LOCAL"}</dd></div><div><dt>Álbum</dt><dd>{currentTrack?.album||"No disponible"}</dd></div><div><dt>BPM</dt><dd>{currentTrack?.bpm?Math.round(currentTrack.bpm):"Análisis local disponible"}</dd></div><div><dt>Mood</dt><dd>{mood.label}</dd></div><div><dt>Duración</dt><dd>{formatDuration(currentTrack?.duration??0)}</dd></div></dl>
          <button type="button" className="hbg-btn hbg-btn-primary" onClick={()=>setView("karaoke")}>ABRIR KARAOKE / SUBIR LETRA</button>
          <div className="vibra-karaoke-lyrics">{lyricLines.length?lyricLines.map((line,index)=><p key={line.timeMs+"-"+index}>{line.text}</p>):<p>Letra no disponible. Sube .lrc/.txt/.srt en Karaoke para guardarla localmente.</p>}</div>
        </section>
      )}

      {/* PLAYER · standard full screen */}
      {view==="player"&&<div className="vibra-player-layout" data-playing={isPlaying?"true":"false"}>
        <div key={currentId??"empty-art"} className="vibra-visualizer-stage vibra-energy-stage" data-visualizer-active={isPlaying&&visualizerVisible&&vibraModuleActive&&visualizerEnabled?"true":"false"}><VibraEnergyCore active={isPlaying&&visualizerEnabled&&visualizerVisible&&vibraModuleActive} color={mood.color}/></div>
        <div key={currentId??"empty-track"} className="vibra-player-track-info"><div className="vibra-player-track-title" title={currentTrack?.title??"Sin música importada"}>{currentTrack?.title??"Sin música importada"}</div><div className="vibra-player-track-artist">{currentTrack?.artist||(currentTrack?"Artista desconocido":"Importa música a Biblioteca")}</div></div>
        {error&&<div className="vibra-player-error" role="alert">⚠ {error}</div>}
        <div className="vibra-player-progress" aria-label="Progreso de reproducción"><span>{formatDuration(currentTime)}</span><input type="range" min={0} max={100} value={progressPct} className="vibra-progress-range" data-playing={isPlaying?"true":"false"} aria-label="Progreso de reproducción" onChange={seek} disabled={!currentTrack||loading}/><span>{formatDuration(duration>0?duration:(currentTrack?.duration??0))}</span></div>
        <div className="vibra-player-controls" aria-label="Controles principales de reproducción">
          <button type="button" className={`vibra-icon-control vibra-state-control ${shuffleEnabled?"is-active":""}`} aria-label={shuffleEnabled?"Desactivar reproducción aleatoria":"Activar reproducción aleatoria"} title={shuffleEnabled?"Desactivar reproducción aleatoria":"Activar reproducción aleatoria"} aria-pressed={shuffleEnabled} onClick={()=>setShuffleEnabled((enabled)=>!enabled)} disabled={!currentTrack}>⤨</button>
          <button type="button" className="vibra-icon-control" aria-label="Reproducir pista anterior" title="Reproducir pista anterior" onClick={()=>void prevTrack()} disabled={!currentTrack||tracks.length<2}>⏮</button>
          <button type="button" className={`vibra-icon-control vibra-play-control ${isPlaying&&visualizerVisible&&vibraModuleActive?"is-playing":""}`} aria-label={isPlaying?"Pausar música":"Reproducir música"} title={isPlaying?"Pausar música":"Reproducir música"} onClick={togglePlay} disabled={!currentTrack||loading}>{loading?"◎":isPlaying?"⏸":"▶"}</button>
          <button type="button" className="vibra-icon-control" aria-label="Reproducir pista siguiente" title="Reproducir pista siguiente" onClick={()=>void nextTrack()} disabled={!currentTrack||tracks.length<2}>⏭</button>
          <button type="button" className={`vibra-icon-control vibra-state-control ${repeatMode!=="off"?"is-active":""}`} aria-label={repeatMode==="off"?"Activar repetición":repeatMode==="all"?"Cambiar a repetir una canción":"Desactivar repetición"} title={repeatMode==="off"?"Activar repetición":repeatMode==="all"?"Cambiar a repetir una canción":"Desactivar repetición"} aria-pressed={repeatMode!=="off"} onClick={()=>setRepeatMode((mode)=>mode==="off"?"all":mode==="all"?"one":"off")} disabled={!currentTrack}>⟳</button>
        </div>
        <div className="vibra-player-actions" aria-label="Acciones rápidas de pista">
          <button type="button" className={favorites.has(currentId??"")?"is-active":""} aria-label={favorites.has(currentId??"")?"Quitar pista de Favoritos":"Añadir pista a Favoritos"} title={favorites.has(currentId??"")?"Quitar de Favoritos":"Añadir a Favoritos"} aria-pressed={favorites.has(currentId??"")} onClick={()=>{if(currentId){toggleFav(currentId);setView("history");}}} disabled={!currentId}>♥</button>
          <button type="button" aria-label="Añadir pista a la Cola" title="Añadir pista a la Cola" onClick={()=>{enqueueCurrentTrack();setView("queue");}} disabled={!currentId}>＋</button>
          <button type="button" className={visualizerEnabled?"is-active":""} aria-label={visualizerEnabled?"Desactivar visualizador":"Activar visualizador"} title={visualizerEnabled?"Desactivar visualizador":"Activar visualizador"} aria-pressed={visualizerEnabled} onClick={()=>setVisualizerEnabled((enabled)=>!enabled)}>▥</button>
          <button type="button" className={sleepTimerMinutes>0?"is-active":""} aria-label={sleepTimerMinutes>0?"Desactivar temporizador de apagado":"Activar temporizador de apagado de 30 minutos"} title={sleepTimerMinutes>0?"Desactivar temporizador":"Temporizador · 30 minutos"} aria-pressed={sleepTimerMinutes>0} onClick={()=>setSleepTimerMinutes((minutes)=>minutes>0?0:30)}>◷</button>
          <button type="button" aria-label="Abrir Karaoke y letras" title="Abrir Karaoke y letras" onClick={()=>setView("karaoke")} disabled={!currentTrack}>🎤</button>
        </div>
        <div className="vibra-player-volume" aria-label="Volumen"><span aria-hidden="true">🔉</span><input type="range" min={0} max={100} value={volume} aria-label="Volumen de reproducción" onChange={(event)=>setVolume(Number(event.target.value))}/><span>{volume}%</span></div>
        <div className="vibra-player-shortcuts" aria-label="Accesos del reproductor">
          <button type="button" className={handsFreePanelOpen?"vibra-player-chip is-active":"vibra-player-chip"} aria-label={handsFreePanelOpen?"Cerrar panel Manos libres":"Abrir Manos libres"} title="Manos libres" aria-pressed={handsFreePanelOpen} onClick={()=>setHandsFreePanelOpen((open)=>!open)}>🎙️ Manos libres</button>
          <button type="button" className={radioMode?"vibra-player-chip is-active":"vibra-player-chip"} aria-label={radioMode?"Desactivar Modo Radio":"Activar Modo Radio"} title={radioMode?"Modo Radio · desactivar":"Modo Radio · shuffle + repetir todo"} aria-pressed={radioMode} onClick={toggleRadioMode}>∞ Modo Radio</button>
          <button type="button" className="vibra-player-chip" aria-label="Abrir Ecualizador de 10 bandas" title="Ecualizador de 10 bandas" onClick={()=>setView("eq")}>≋ EQ 10 bandas</button>
          <button type="button" className="vibra-player-chip" aria-label={`Abrir Biblioteca, ${tracks.length} canciones`} title="Abrir Biblioteca" onClick={()=>setView("library")}>♫ Biblioteca · {tracks.length}</button>
          <button type="button" className="vibra-player-chip" aria-label={`Abrir Moods, mood actual ${mood.label}`} title="Abrir Moods" onClick={()=>setView("modes")}>◈ Mood · {mood.label}</button>
        </div>
        {handsFreePanelOpen&&<div className="vibra-player-handsfree-panel" aria-label="Controles de voz HBG CORE"><VoiceCommandBar accentColor={mood.color}/></div>}
        <button type="button" className="vibra-party-entry" aria-label="Abrir Modo Fiesta Pro y Auto DJ" onClick={()=>{void hbgCore.dispatchAction("music.party",{enabled:true}).then((r)=>{if(!r.success)setError(r.error??"No se pudo iniciar Modo Fiesta.");});}}><span className="vibra-party-entry-crown" aria-hidden="true">♛</span><span className="vibra-party-entry-copy"><strong>MODO FIESTA PRO</strong><small>Auto DJ · mezcla continua en una sola cabina</small></span><b aria-hidden="true">→</b></button>
      </div>}
      {/* DUPLICADOS — herramienta independiente; no forma parte del análisis musical de Auto DJ. */}
      {view === "scan" && (
        <>
          <div className="hbg-card" style={{ marginTop: 10 }}>
            <div style={{ fontFamily: "var(--font-display)", fontSize: 12, fontWeight: 700 }}>ANÁLISIS DE BIBLIOTECA PARA AUTO DJ</div>
            <p style={{ fontFamily: "var(--font-mono)", fontSize: 10, color: "var(--text-muted)", marginTop: 5, lineHeight: 1.6 }}>
              Analiza las canciones guardadas localmente para estimar BPM, energía, ritmo y tonalidad. Auto DJ reutiliza los resultados y prepara sus siguientes candidatas.
            </p>
            <div style={{ display: "flex", gap: 8, marginTop: 9, flexWrap: "wrap" }}>
              <button type="button" className="hbg-btn hbg-btn-primary" onClick={startLibraryScan} disabled={libraryScanStatus === "running" || libraryScanStatus === "pausing" || tracks.length === 0}>
                {libraryScanStatus === "paused" ? "▶ REANUDAR ANÁLISIS" : libraryScanStatus === "running" ? "◎ ANALIZANDO…" : "▶ ANALIZAR BIBLIOTECA"}
              </button>
              <button type="button" className="hbg-btn hbg-btn-ghost" onClick={pauseLibraryScan} disabled={libraryScanStatus !== "running"}>PAUSAR</button>
            </div>
            <div role="status" aria-live="polite" style={{ marginTop: 9, fontFamily: "var(--font-mono)", fontSize: 9, color: "var(--text-secondary)" }}>
              {libraryScanStatus === "idle" ? "ANÁLISIS LOCAL DISPONIBLE" : libraryScanStatus === "completed" ? "ANÁLISIS COMPLETADO" : libraryScanStatus === "paused" ? "ANÁLISIS EN PAUSA" : libraryScanStatus === "pausing" ? "PAUSANDO…" : "ANALIZANDO " + libraryScanProgress.processed + "/" + libraryScanProgress.total}
              {libraryScanProgress.currentTitle ? " · " + libraryScanProgress.currentTitle : ""}
              {libraryScanProgress.total > 0 ? " · " + Math.round(libraryScanProgress.processed / libraryScanProgress.total * 100) + "%" : ""}
            </div>
          </div>
          <section className="hbg-card" aria-label="Revisión independiente de duplicados">
          <div className="section-title">Revisión de duplicados</div>
          <p style={{ fontFamily: "var(--font-mono)", fontSize: 10, color: "var(--text-muted)", lineHeight: 1.6 }}>
            Esta revisión es independiente de Auto DJ. Compara canciones de la biblioteca local y nunca elimina archivos sin tu confirmación.
          </p>
          <button type="button" className="hbg-btn hbg-btn-primary" style={{ marginTop: 10 }} onClick={() => void scanLibraryDuplicates()} disabled={duplicateScanStatus === "running" || tracks.length < 2}>
            {duplicateScanStatus === "running" ? "◎ REVISANDO BIBLIOTECA..." : "⌕ REVISAR DUPLICADOS"}
          </button>
          {duplicateScanStatus === "completed" && (
            <div style={{ marginTop: 8, fontFamily: "var(--font-mono)", fontSize: 9, color: "var(--text-secondary)" }}>
              {duplicateGroups.length === 0 ? "NO SE ENCONTRARON GRUPOS DUPLICADOS" : duplicateGroups.length + " GRUPO(S) PARA REVISAR"}
            </div>
          )}
          {duplicateGroups.map((group) => (
            <div key={group.id} style={{ marginTop: 12, padding: 9, border: "1px solid var(--border-dim)", borderRadius: 3 }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "center" }}>
                <strong style={{ fontFamily: "var(--font-display)", fontSize: 10 }}>{group.kind === "exact" ? "DUPLICADO EXACTO" : "POSIBLE DUPLICADO"}</strong>
                <span style={{ fontFamily: "var(--font-mono)", fontSize: 9, color: "var(--text-muted)" }}>{group.trackIds.length} ARCHIVOS</span>
              </div>
              <div style={{ fontFamily: "var(--font-mono)", fontSize: 9, color: "var(--text-muted)", marginTop: 4 }}>{group.reason}</div>
              {group.trackIds.map((id) => {
                const track = tracks.find((item) => item.id === id);
                if (!track) return null;
                const keep = duplicateKeepIds[group.id] === id;
                return (
                  <div key={id} style={{ display: "flex", alignItems: "center", gap: 7, marginTop: 7, padding: 6, background: keep ? "rgba(0, 220, 255, 0.08)" : "transparent", border: "1px solid var(--border-dim)", borderRadius: 3 }}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontFamily: "var(--font-mono)", fontSize: 10, color: "var(--text-primary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{track.title}</div>
                      <div style={{ fontFamily: "var(--font-mono)", fontSize: 9, color: "var(--text-muted)" }}>{track.artist} · {formatDuration(track.duration)} · {(track.size / (1024 * 1024)).toFixed(1)} MB</div>
                    </div>
                    <button type="button" className={keep ? "hbg-btn hbg-btn-primary" : "hbg-btn hbg-btn-ghost"} style={{ padding: "4px 7px", fontSize: 9 }} aria-pressed={keep} onClick={() => setDuplicateKeepIds((previous) => ({ ...previous, [group.id]: id }))}>{keep ? "CONSERVAR" : "ELEGIR"}</button>
                  </div>
                );
              })}
              <button type="button" className="hbg-btn hbg-btn-ghost" style={{ marginTop: 8, width: "100%", justifyContent: "center" }} onClick={() => void removeDuplicateCopies(group)}>ELIMINAR COPIAS NO CONSERVADAS</button>
            </div>
          ))}
          <div style={{ fontFamily: "var(--font-mono)", fontSize: 9, color: "var(--text-muted)", marginTop: 9 }}>
            Las coincidencias probables requieren revisión humana. Eliminar siempre pide confirmación y redirige las referencias de playlists y colas.
          </div>
        </section>
        </>
      )}
      {/* QUEUE — cola real de reproducción, reordenable */}
      {view === "queue" && (
        <section className="hbg-card vibra-library-upload" aria-label="Cola de reproducción">
          <div className="vibra-screen-kicker">TU SIGUIENTE SESIÓN</div>
          <h2 className="vibra-screen-title">Cola de reproducción</h2>
          <p className="vibra-screen-copy">{normalQueueIds.length} canciones en la cola. Puedes cambiar el orden o quitar pistas sin detener la reproducción actual.</p>
          <div className="vibra-queue-list">
            {normalQueueIds.map((id, index) => {
              const track = tracks.find((candidate) => candidate.id === id);
              if (!track) return null;
              return <div className="vibra-queue-row" key={id}>
                <span className="vibra-queue-grip" aria-hidden="true">⠿</span>
                <button type="button" className="vibra-queue-track" onClick={() => { void loadTrack(id, true); setView("player"); }}>
                  <span className="vibra-queue-art" aria-hidden="true">♫</span><span><strong>{track.title}</strong><small>{track.artist || "VIBRA"} · {formatDuration(track.duration)}</small></span>
                </button>
                <button type="button" className="vibra-queue-icon" aria-label={`Mover ${track.title} arriba`} disabled={index===0} onClick={() => setNormalQueueIds((ids) => { const next=[...ids]; [next[index-1],next[index]]=[next[index],next[index-1]]; return next; })}>↑</button>
                <button type="button" className="vibra-queue-icon" aria-label={`Quitar ${track.title} de la cola`} onClick={() => setNormalQueueIds((ids) => ids.filter((item) => item!==id))}>×</button>
              </div>;
            })}
            {normalQueueIds.length===0 && <div className="vibra-profile-empty">Tu cola está vacía. Añade canciones desde Biblioteca para preparar tu próxima sesión.</div>}
          </div>
          <div className="vibra-queue-actions"><button type="button" className="hbg-btn hbg-btn-ghost" onClick={() => setView("library")}>Añadir música</button><button type="button" className="hbg-btn hbg-btn-ghost" onClick={() => setNormalQueueIds([])} disabled={!normalQueueIds.length}>Limpiar cola</button></div>
        </section>
      )}

      {/* FAVORITES AND HISTORY — vistas dedicadas con datos reales */}
      {view === "history" && (
        <section className="hbg-card vibra-library-upload" aria-label="Favoritos e historial">
          <div className="vibra-screen-kicker">TU MÚSICA GUARDADA</div>
          <h2 className="vibra-screen-title">Favoritos e historial</h2>
          <div className="vibra-history-section"><h3>♡ Favoritos</h3>
            {tracks.filter((track) => favorites.has(track.id)).map((track) => <button type="button" className="vibra-queue-row vibra-history-row" key={track.id} onClick={() => { void loadTrack(track.id,true); setView("player"); }}><span className="vibra-queue-art">♫</span><span><strong>{track.title}</strong><small>{track.artist || "VIBRA"} · {formatDuration(track.duration)}</small></span><b>♥</b></button>)}
            {!tracks.some((track) => favorites.has(track.id)) && <p className="vibra-profile-empty">Tus canciones favoritas aparecerán aquí. Marca el corazón en Biblioteca.</p>}
          </div>
          <div className="vibra-history-section"><h3>◷ Recientes</h3>
            {recentTrackIds.slice(0,12).map((id) => tracks.find((track) => track.id===id)).filter((track): track is TrackMeta => Boolean(track)).map((track) => <button type="button" className="vibra-queue-row vibra-history-row" key={track.id} onClick={() => { void loadTrack(track.id,true); setView("player"); }}><span className="vibra-queue-art">♫</span><span><strong>{track.title}</strong><small>{track.artist || "VIBRA"} · {formatDuration(track.duration)}</small></span><span>▶</span></button>)}
            {recentTrackIds.length===0 && <p className="vibra-profile-empty">Las canciones que reproduzcas aparecerán aquí.</p>}
          </div>
        </section>
      )}

      {/* LIBRARY */}
      {view === "library" && (
        <div>
          <div className="vibra-library-source-chips" aria-label="Opciones de música">
            <button type="button" className="is-active" onClick={() => setView("library")}>Mi biblioteca</button>
            <button type="button" onClick={() => { setSourceQuery(""); setView("sources"); setSourceStatus("Dime qué canción, artista o estilo quieres encontrar."); }}>Buscar música gratuita</button>
            <a className="vibra-library-source-link" href={"https://open.spotify.com/search/"+encodeURIComponent(searchQ)} target="_blank" rel="noreferrer">Spotify</a>
            <a className="vibra-library-source-link" href={"https://music.youtube.com/search?q="+encodeURIComponent(searchQ)} target="_blank" rel="noreferrer">YouTube Music</a>
          </div>
          <p className="vibra-library-source-note">HBG busca automáticamente en los catálogos gratuitos compatibles. Los servicios externos se abren en su aplicación oficial; su reproducción no se simula dentro de HBG.</p>
          <div style={{ display: "flex", gap: 8, marginBottom: 10 }}>
            <input className="hbg-input" style={{ flex: 1 }} placeholder="Buscar canciones, artistas, playlists…" value={searchQ} onChange={(e) => setSearchQ(e.target.value)} />
            <button type="button" className="hbg-btn hbg-btn-primary" onClick={importFromLibrary} disabled={androidScanInProgressRef.current || deviceScanStatus?.startsWith("ESCANEANDO") || deviceScanStatus?.startsWith("PREPARANDO")} style={{ whiteSpace: "nowrap" }}>
              {deviceScanStatus?.startsWith("ESCANEANDO") || deviceScanStatus?.startsWith("PREPARANDO") ? "Preparando…" : "↑ Subir música local"}
            </button>
          </div>
          {(deviceScanStatus || importMsg) && (
            <div role="status" aria-live="polite" style={{ marginBottom: 10, padding: "8px 10px", border: "1px solid var(--border-dim)", borderRadius: 4, fontFamily: "var(--font-mono)", fontSize: 10, color: "var(--text-secondary)" }}>
              {deviceScanStatus || importMsg}
            </div>
          )}

          <div style={{ display: "flex", gap: 6, marginBottom: 12, flexWrap: "wrap" }}>
            {([
              { id: "all", label: "TODAS" },
              { id: "favorites", label: "★ FAVORITAS" },
              { id: "history", label: "◷ HISTORIAL" },
            ] as const).map((tab) => (
              <button key={tab.id} className="hbg-badge" aria-pressed={libraryFilter === tab.id}
                style={{ cursor: "pointer", background: libraryFilter === tab.id ? `${mood.color}18` : undefined, borderColor: libraryFilter === tab.id ? mood.color : "var(--border-dim)", color: libraryFilter === tab.id ? mood.color : "var(--text-muted)" }}
                onClick={() => setLibraryFilter(tab.id)}>{tab.label}</button>
            ))}
            <span style={{ fontFamily: "var(--font-mono)", fontSize: 10, color: "var(--text-muted)", marginLeft: "auto", alignSelf: "center" }}>{filteredTracks.length} canciones · {tracks.length} en biblioteca</span>
          </div>

          {tracks.length === 0 ? (
            <div className="hbg-card" style={{ textAlign: "center", padding: "30px 20px" }}>
              <div style={{ fontSize: 36, marginBottom: 12 }}>◉</div>
              <div style={{ fontFamily: "var(--font-display)", fontSize: 13, color: "var(--text-muted)", marginBottom: 12 }}>BIBLIOTECA VACÍA</div>
              <div style={{ fontFamily: "var(--font-mono)", fontSize: 10, color: "var(--text-muted)", marginBottom: 16 }}>Importa archivos MP3, WAV, OGG o FLAC</div>
            </div>
          ) : (
            <div className="hbg-list">
              {filteredTracks.map((t, idx) => (
                <div key={t.id} className="hbg-list-item"
                  style={{ cursor: "pointer", borderColor: t.id === currentId ? mood.color : undefined, background: t.id === currentId ? `${mood.color}08` : undefined }}
                  onClick={() => playTrack(t.id)}>
                  <div style={{ color: t.id === currentId ? mood.color : "var(--text-muted)", fontFamily: "var(--font-mono)", fontSize: 10, minWidth: 20 }}>
                    {t.id === currentId && isPlaying ? "♪" : (idx + 1)}
                  </div>
                  <div style={{ flex: 1, overflow: "hidden" }}>
                    <div style={{ fontFamily: "var(--font-ui)", fontSize: 13, color: t.id === currentId ? mood.color : "var(--text-primary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{t.title}</div>
                    <div style={{ fontFamily: "var(--font-mono)", fontSize: 10, color: "var(--text-muted)", marginTop: 2 }}>
                      {t.artist} · {t.type.replace("audio/", "").toUpperCase()} · {(t.size / 1024 / 1024).toFixed(1)} MB
                    </div>
                  </div>
                  <button onClick={(e) => { e.stopPropagation(); toggleFav(t.id); }} style={{ background: "none", border: "none", cursor: "pointer", fontSize: 14, color: favorites.has(t.id) ? "#ffd740" : "var(--text-muted)", flexShrink: 0 }}>
                    {favorites.has(t.id) ? "★" : "☆"}
                  </button>
                  <span style={{ fontFamily: "var(--font-mono)", fontSize: 11, color: "var(--text-muted)", flexShrink: 0 }}>{formatDuration(t.duration)}</span>
                  <button onClick={(e) => { e.stopPropagation(); deleteTrack(t.id); }} style={{ background: "none", border: "none", cursor: "pointer", fontSize: 11, color: "var(--text-muted)", flexShrink: 0, padding: "0 4px" }} title="Eliminar">✕</button>
                </div>
              ))}
            </div>
          )}

          {importMsg && (
            <div style={{ marginTop: 12, padding: "8px 12px", background: "rgba(0,229,255,0.06)", border: "1px solid rgba(0,229,255,0.2)", borderRadius: 3, fontFamily: "var(--font-mono)", fontSize: 10, color: "var(--neon-cyan)" }}>
              {importMsg}
            </div>
          )}
        </div>
      )}

      {/* PLAYLISTS */}
      {view === "playlists" && (
        <div>
          <section className="vibra-playlists-banner">
            <strong>Tus playlists, tu mundo musical</strong>
            <span>Organiza tus canciones en colecciones que reflejan tu energía.</span>
          </section>
          {playlists.length === 0 ? (
            <section className="vibra-playlist-starters" aria-label="Ideas para tus playlists">
              {[
                { name: "Mi Mix", note: "Tu selección personal", icon: "✦" },
                { name: "Fiesta PRO", note: "Ritmos para celebrar", icon: "♛" },
                { name: "Relax Time", note: "Pausa y calma", icon: "☾" },
                { name: "Workout", note: "Energía en movimiento", icon: "⚡" },
              ].map((preset) => (
                <button type="button" key={preset.name} className="vibra-playlist-starter" onClick={() => {
                    if (playlists.some((playlist) => playlist.name.toLocaleLowerCase() === preset.name.toLocaleLowerCase())) {
                      setError(`La playlist "${preset.name}" ya existe.`);
                      return;
                    }
                    const colors = ["var(--neon-pink)", "var(--neon-cyan)", "var(--neon-green)", "#ff9100", "var(--neon-purple)"];
                    setPlaylists((prev) => [...prev, { id: `playlist_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`, name: preset.name, trackIds: [], color: colors[prev.length % colors.length] }]);
                    setError(null);
                  }}>
                  <span aria-hidden="true">{preset.icon}</span><strong>{preset.name}</strong><small>{preset.note}</small><em>0 canciones · Crear</em>
                </button>
              ))}
            </section>
          ) : (
            <div className="hbg-grid hbg-grid-2" style={{ gap: 10 }}>
              {playlists.map((pl) => (
                <div key={pl.id} className="hbg-card hbg-card-accent" style={{ "--card-color": pl.color } as React.CSSProperties}>
                  <div style={{ fontFamily: "var(--font-display)", fontSize: 12, fontWeight: 700, color: pl.color, marginBottom: 6, letterSpacing: "0.08em" }}>{pl.name}</div>
                  <div style={{ fontFamily: "var(--font-mono)", fontSize: 10, color: "var(--text-muted)" }}>{pl.trackIds.length} canciones</div>
                  {pl.trackIds.map((id, trackIndex) => {
                    const track = tracks.find((candidate) => candidate.id === id);
                    return (
                      <div key={id} style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 6, fontFamily: "var(--font-mono)", fontSize: 9 }}>
                        <span style={{ flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", color: "var(--text-secondary)" }}>
                          {track ? `${track.title} · ${track.artist}` : "Canción no disponible"}
                        </span>
                        <button
                          className="hbg-btn hbg-btn-ghost"
                          aria-label={`Quitar ${track?.title ?? "canción"} de ${pl.name}`}
                          style={{ fontSize: 8, padding: "2px 5px" }}
                          onClick={() => setPlaylists((prev) => prev.map((candidate) =>
                            candidate.id === pl.id
                              ? { ...candidate, trackIds: candidate.trackIds.filter((trackId) => trackId !== id) }
                              : candidate
                          ))}
                        >
                          QUITAR
                        </button>
                        <button
                          className="hbg-btn hbg-btn-ghost"
                          aria-label={`Subir ${track?.title ?? "canción"} en ${pl.name}`}
                          style={{ fontSize: 8, padding: "2px 5px" }}
                          onClick={() => movePlaylistTrack(pl.id, id, -1)}
                          disabled={trackIndex === 0}
                        >
                          ↑
                        </button>
                        <button
                          className="hbg-btn hbg-btn-ghost"
                          aria-label={`Bajar ${track?.title ?? "canción"} en ${pl.name}`}
                          style={{ fontSize: 8, padding: "2px 5px" }}
                          onClick={() => movePlaylistTrack(pl.id, id, 1)}
                          disabled={trackIndex === pl.trackIds.length - 1}
                        >
                          ↓
                        </button>
                        <button
                          className="hbg-btn hbg-btn-ghost"
                          aria-label={`Sustituir canción por la actual en ${pl.name}`}
                          style={{ fontSize: 8, padding: "2px 5px" }}
                          onClick={() => replacePlaylistTrack(pl.id, id)}
                          disabled={!currentId || currentId === id || pl.trackIds.includes(currentId)}
                        >
                          SUSTITUIR
                        </button>
                      </div>
                    );
                  })}
                  <div style={{ display: "flex", gap: 6, marginTop: 10 }}>
                    <button
                      className="hbg-btn hbg-btn-ghost"
                      style={{ fontSize: 9, padding: "4px 8px" }}
                      onClick={() => {
                        if (!currentId) return;
                        if (pl.trackIds.includes(currentId)) {
                          setError("La canción actual ya está en esta playlist.");
                          return;
                        }
                        setPlaylists((prev) => prev.map((candidate) => candidate.id === pl.id
                          ? { ...candidate, trackIds: [...candidate.trackIds, currentId] }
                          : candidate
                        ));
                      }}
                      disabled={!currentId}
                    >
                      + ACTUAL
                    </button>
                    <button
                      className="hbg-btn hbg-btn-ghost"
                      style={{ fontSize: 9, padding: "4px 8px" }}
                      onClick={() => {
                        void playTrackSequence(pl.trackIds).then((result) => {
                          if (!result.success) setError(result.error ?? "No se pudo reproducir la playlist.");
                        });
                        setView("player");
                      }}
                      disabled={pl.trackIds.length === 0}
                    >
                      ▶ PLAY
                    </button>
                    <button className="hbg-btn hbg-btn-danger" style={{ fontSize: 9, padding: "4px 8px" }} onClick={() => setPlaylists(p => p.filter(x => x.id !== pl.id))}>✕</button>
                  </div>
                </div>
              ))}
            </div>
          )}
          <details className="vibra-playlist-create">
            <summary>+ Crear playlist personalizada</summary>
            <div className="vibra-playlist-create-form">
              <input className="hbg-input" aria-label="Nombre de la playlist" placeholder="Nombre de la playlist…" value={newPlaylistName} onChange={(e) => setNewPlaylistName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && addPlaylist()} />
              <input className="hbg-input" aria-label="Estilo o intención musical de la playlist" placeholder="Estilo o intención (opcional)…" value={newPlaylistQuery} onChange={(e) => setNewPlaylistQuery(e.target.value)} onKeyDown={(e) => e.key === "Enter" && addPlaylist()} />
              <button className="hbg-btn hbg-btn-primary" onClick={addPlaylist} disabled={!newPlaylistName.trim()}>Crear playlist</button>
            </div>
            <small>Si indicas un estilo, VIBRA selecciona hasta 50 canciones de tu biblioteca local.</small>
          </details>
        </div>
      )}

      {/* MODES */}
      {view === "modes" && (
        <div>
          <div className="section-title">Elige cómo quieres sentir la música</div>
          <div className="hbg-grid" style={{ gridTemplateColumns: "repeat(4, 1fr)", gap: 8 }}>
            {MOODS.filter((m) => ["party", "focus", "chill", "nostalgia", "sad", "happy", "romantic", "dance", "sleep", "workout"].includes(m.mode)).map((m) => (
              <button
                key={m.mode}
                className={`hbg-card vibra-mood-card ${activeMode === m.mode ? "is-selected" : ""}`}
                aria-pressed={activeMode === m.mode}
                style={{
                  "--mood-color": m.color,
                  cursor: "pointer",
                  textAlign: "left",
                  padding: "12px 14px",
                  border: `1px solid ${activeMode === m.mode ? m.color : "var(--border-dim)"}`,
                  background: activeMode === m.mode ? `${m.color}10` : "var(--bg-card)",
                  boxShadow: activeMode === m.mode ? `0 0 16px ${m.color}25` : "none",
                } as React.CSSProperties}
                onClick={() => {
                  void activateMood(m.mode).then((result) => {
                    if (!result.success && result.error) setError(result.error);
                  });
                }}
              >
                <div style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 4 }}>
                  <span style={{ fontSize: 16, color: m.color, filter: activeMode === m.mode ? `drop-shadow(0 0 6px ${m.color})` : "none" }}>{m.icon}</span>
                  <span style={{ fontFamily: "var(--font-display)", fontSize: 9, fontWeight: 700, letterSpacing: "0.1em", color: activeMode === m.mode ? m.color : "var(--text-primary)" }}>{m.label}</span>
                </div>
                <div style={{ fontFamily: "var(--font-mono)", fontSize: 9, color: "var(--text-muted)" }}>{m.bpm[0]}–{m.bpm[1]} BPM</div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* EQ PRO 10 BANDAS */}
      {view==="eq"&&<section className="vibra-eq-screen" aria-label="Ecualizador de audio EQ Pro">
        <header className="vibra-eq-header"><button type="button" aria-label="Volver al Reproductor" title="Volver al Reproductor" onClick={()=>setView("player")}>←</button><h1>Ecualizador</h1><button type="button" className={eqEnabled?"is-active":""} aria-label={eqEnabled?"Apagar ecualizador":"Encender ecualizador"} title={eqEnabled?"Ecualizador ON":"Ecualizador OFF"} aria-pressed={eqEnabled} onClick={()=>setEqEnabled((enabled)=>!enabled)}>{eqEnabled?"ON":"OFF"}</button></header>
        <div className="vibra-eq-presets" aria-label="Presets de ecualizador">{Object.keys(EQ_PRESETS).map((preset)=><button type="button" key={preset} className={eqPreset===preset?"is-active":""} aria-pressed={eqPreset===preset} onClick={()=>{setEqPreset(preset);setEqValues(Object.fromEntries(EQ_BANDS.map((band,index)=>[band,EQ_PRESETS[preset][index]??50])));}}>{preset}</button>)}</div>
        <p className="vibra-eq-engine-status" role="status">{audioAnalyser?"EQ aplicado al audio local mediante Web Audio y guardado en este dispositivo.":"Web Audio no está disponible: preferencias se guardan localmente; procesamiento real queda limitado."}</p>
        <div className="vibra-eq-bands" aria-label="Diez bandas verticales">{EQ_BANDS.map((band)=>{const val=eqValues[band]??50;const db=((val-50)/50*15).toFixed(1);return <div className="vibra-eq-band" key={band}><span className={val!==50?"vibra-eq-value is-adjusted":"vibra-eq-value"}>{Number(db)>0?"+":""}{db} dB</span><div className="vibra-eq-slider-track"><span className="vibra-eq-zero-line" aria-hidden="true"/><input type="range" min={0} max={100} value={val} aria-label={`Ganancia ${band}`} title={`Banda ${band}`} onChange={(event)=>{setEqPreset("Custom");setEqValues((prev)=>({...prev,[band]:Number(event.target.value)}));}}/></div><span className="vibra-eq-frequency">{band}</span></div>;})}</div>
        <div className="vibra-eq-effects"><label className="vibra-eq-reverb">Reverb<select aria-label="Reverb" value={eqReverb} onChange={(event)=>setEqReverb(event.target.value as VibraReverb)}><option value="none">Ninguna</option><option value="small">Pequeña</option><option value="medium">Media</option><option value="large">Grande</option></select></label>
          <div className="vibra-eq-knob-panel">
            <label>BASS <span>{Math.round((eqBass-50)/50*12)} dB</span><div className="vibra-eq-knob-wrap"><button type="button" className="vibra-eq-knob" aria-label="Incrementar BASS" title="Incrementar BASS" onClick={()=>setEqBass((x)=>Math.min(100,x+5))}>◉</button><input type="range" min={0} max={100} value={eqBass} aria-label="BASS de mínimo a máximo" onChange={(e)=>setEqBass(Number(e.target.value))}/></div></label>
            <label>VIRTUALIZER <span>{eqVirtualizer}%</span><div className="vibra-eq-knob-wrap"><button type="button" className="vibra-eq-knob" aria-label="Incrementar Virtualizer" title="Incrementar Virtualizer" onClick={()=>setEqVirtualizer((x)=>Math.min(100,x+5))}>◉</button><input type="range" min={0} max={100} value={eqVirtualizer} aria-label="Virtualizer de mínimo a máximo" onChange={(e)=>setEqVirtualizer(Number(e.target.value))}/></div></label>
          </div><p className="vibra-eq-limitation">BASS aplica filtro shelf Web Audio. Virtualizer se guarda localmente; no hay efecto espacial dedicado en el motor actual.</p>
        </div>
      </section>}
      {/* PERFIL */}
      {view === "perfil" && (
        <div>
          <div className="hbg-grid hbg-grid-3" style={{ gap: 10, marginBottom: 16 }}>
            {[
              { label: "CANCIONES EN BIBLIOTECA", value: tracks.length, color: "var(--neon-pink)" },
              { label: "FAVORITAS", value: favorites.size, color: "#ffd740" },
              { label: "DURACIÓN TOTAL (MIN)", value: horasEscuchadas, color: "var(--neon-cyan)" },
            ].map((stat) => (
              <div key={stat.label} className="hbg-card hbg-card-accent" style={{ "--card-color": stat.color } as React.CSSProperties}>
                <div className="card-label">{stat.label}</div>
                <div className="card-value" style={{ color: stat.color, textShadow: `0 0 12px ${stat.color}`, fontSize: 22 }}>{stat.value}</div>
              </div>
            ))}
          </div>

          <div className="hbg-grid hbg-grid-2" style={{ gap: 10 }}>
            <div className="hbg-card">
              <div className="section-title">Modo activo</div>
              <div style={{ fontFamily: "var(--font-display)", fontSize: 22, fontWeight: 700, color: mood.color, textShadow: `0 0 14px ${mood.color}`, marginBottom: 8 }}>{mood.label}</div>
              <div style={{ fontFamily: "var(--font-mono)", fontSize: 10, color: "var(--text-muted)" }}>BPM sugerido: {mood.bpm[0]}–{mood.bpm[1]}</div>
              <div style={{ fontFamily: "var(--font-mono)", fontSize: 10, color: "var(--text-muted)", marginTop: 4 }}>Playlists: {playlists.length}</div>
            </div>
            <div className="hbg-card">
              <div className="section-title">Formatos compatibles</div>
              {["MP3", "WAV", "OGG", "FLAC", "AAC", "M4A"].map((fmt) => (
                <div key={fmt} style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
                  <span style={{ width: 6, height: 6, borderRadius: "50%", background: "var(--neon-green)", display: "inline-block" }} />
                  <span style={{ fontFamily: "var(--font-mono)", fontSize: 11, color: "var(--text-secondary)" }}>{fmt}</span>
                </div>
              ))}
            </div>
          </div>
          <section className="vibra-profile-insights" aria-label="Insights musicales VIBRA">
            <div className="vibra-profile-insight-card vibra-profile-recommendation">
              <div className="vibra-profile-insight-kicker">HBG MUSIC INTELLIGENCE · SUGERENCIA LOCAL</div>
              <div className="vibra-profile-recommendation-title">{profileTimeMoodSuggestion.label}</div>
              <p>{profileTimeMoodSuggestion.note}</p>
              <div className="vibra-profile-recommendation-meta">
                <span>{profileTimeMoodSuggestion.mode.toUpperCase()}</span>
                <span>{MOODS.find((candidate) => candidate.mode === profileTimeMoodSuggestion.mode)?.bpm.join("–") ?? "—"} BPM</span>
              </div>
              <button
                type="button"
                className="hbg-btn hbg-btn-primary vibra-profile-recommendation-action"
                onClick={() => {
                  void activateMood(profileTimeMoodSuggestion.mode).then((result) => {
                    if (!result.success && result.error) setError(result.error);
                  });
                }}
              >
                ▶ REPRODUCIR SUGERENCIA
              </button>
            </div>
            <div className="vibra-profile-insight-card vibra-profile-recent">
              <div className="vibra-profile-insight-heading">
                <div>
                  <div className="vibra-profile-insight-kicker">TU SESIÓN RECIENTE</div>
                  <h3>Últimas escuchas</h3>
                </div>
                <span className="vibra-profile-count">{profileRecentTracks.length} pistas</span>
              </div>
              {profileRecentTracks.length ? (
                <div className="vibra-profile-recent-list">
                  {profileRecentTracks.map((track, index) => (
                    <button
                      key={track.id}
                      type="button"
                      className="vibra-profile-recent-track"
                      onClick={() => { void playTrack(track.id); }}
                      aria-label={`Reproducir ${track.title}`}
                    >
                      <span className="vibra-profile-track-index">{String(index + 1).padStart(2, "0")}</span>
                      <span className="vibra-profile-track-copy">
                        <strong>{track.title}</strong>
                        <small>{track.artist || "Artista desconocido"}</small>
                      </span>
                      <span className="vibra-profile-track-play" aria-hidden="true">▶</span>
                    </button>
                  ))}
                </div>
              ) : (
                <div className="vibra-profile-empty">Tus escuchas recientes aparecerán aquí cuando reproduzcas música local.</div>
              )}
              <div className="vibra-profile-analysis-footer">
                <span>ANÁLISIS MUSICAL LOCAL</span>
                <strong>{profileAnalyzedTrackCount} / {tracks.length} pistas analizadas</strong>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* UNIVERSO HBG */}
      {view === "universo" && (
        <UniversoScreen currentApp="vibra" appColor={mood.color} mood={activeMode} />
      )}

      {!standaloneAutoDj && (["player", "library", "playlists", "modes", "dj", "karaoke"] as ViewMode[]).includes(view) && (
        <nav
          aria-label="Navegación principal de VIBRA"
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(5, minmax(0, 1fr))",
            gap: 6,
            position:"fixed",left:0,right:0,bottom:0,width:"100%",zIndex:40,marginTop:0,
            padding:"6px 8px calc(6px + env(safe-area-inset-bottom))",background:"rgba(4,6,19,.96)",
            borderTop:"1px solid rgba(125,157,255,.18)",boxShadow:"0 -8px 24px rgba(0,0,0,.22)",
          }}
        >
          {PRIMARY_NAV_ITEMS.map((item) => {
            const active = view === item.id || (
              item.id === "player" && ["eq", "universo", "scan", "upload", "focus", "relax", "queue", "history", "karaoke", "lyrics", "sources"].includes(view)
            );
            return (
              <button
                key={item.id}
                type="button"
                data-vibra-tab={item.id}
                aria-current={active ? "page" : undefined}
                onClick={() => setView(item.id)}
                style={{
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  justifyContent: "center",
                  gap:2,minWidth:0,minHeight:54,padding:"5px 2px",
                  border: `1px solid ${active ? mood.color : "transparent"}`,
                  borderRadius: 6,
                  background: active ? `${mood.color}18` : "transparent",
                  color: active ? mood.color : "var(--text-muted)",
                  fontFamily: "var(--font-mono)",
                  fontSize: 10,
                  cursor: "pointer",
                }}
              >
                <span aria-hidden="true" style={{ fontSize: 20, lineHeight: 1 }}>{item.icon}</span>
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      )}
    </div>
  );
}
