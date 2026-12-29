// IndexedDB engine for persisting audio files between sessions

const DB_NAME = "hbg_vibra_db";
const DB_VERSION = 2;
const STORE_AUDIO = "audio_files";
const STORE_META = "track_meta";
const STORE_STATE = "app_state";

export interface TrackMeta {
  id: string;
  title: string;
  artist: string;
  album: string;
  duration: number; // seconds
  size: number; // bytes
  type: string;
  importedAt: number;
  /** Locally estimated tempo; omitted until analysis is available. */
  bpm?: number;
  bpmConfidence?: number;
  /** Strength of the detected rhythmic pulse (0–1), estimated locally. */
  beatStrength?: number;
  /** Relative RMS energy of the track (0–1), estimated locally. */
  energyLevel?: number;
  /** Transient impact/punch estimate (0–1), not a semantic drop detector. */
  impactStrength?: number;
  /** Locally estimated musical key, e.g. C major or A minor. */
  musicalKey?: string;
  keyConfidence?: number;
  analyzedAt?: number;
  /** SHA-256 of exact file bytes when safely available during duplicate review. */
  contentHash?: string;
  /** Local heuristic confidence scores for Mood Engine categories (0–1). */
  moodScores?: Record<string, number>;\n  /** Remote catalog track public stream metadata. */\n  source?: "local" | "audius" | "jamendo";\n  streamUrl?: string;\n  externalUrl?: string;\n  licenseUrl?: string;\n  artworkUrl?: string;
}

export function isStorageQuotaExceeded(error: unknown): boolean {
  return typeof error === "object" &&
    error !== null &&
    "name" in error &&
    error.name === "QuotaExceededError";
}

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    let blocked = false;
    req.onupgradeneeded = (e) => {
      const db = (e.target as IDBOpenDBRequest).result;
      if (!db.objectStoreNames.contains(STORE_AUDIO)) {
        db.createObjectStore(STORE_AUDIO); // key = track id
      }
      if (!db.objectStoreNames.contains(STORE_META)) {
        db.createObjectStore(STORE_META); // key = track id
      }
      if (!db.objectStoreNames.contains(STORE_STATE)) {
        db.createObjectStore(STORE_STATE); // key = application state name
      }
    };
    req.onsuccess = () => {
      const database = req.result;
      // A blocked request may still succeed after another tab closes its connection.
      // Do not leak that late connection after the caller has already been rejected.
      if (blocked) {
        database.close();
        return;
      }
      // Allow future schema upgrades to proceed when another tab still has this DB open.
      database.onversionchange = () => database.close();
      resolve(database);
    };
    req.onerror = () => reject(req.error);
    req.onblocked = () => {
      blocked = true;
      reject(new Error("La apertura de IndexedDB está bloqueada por otra pestaña."));
    };
  });
}

async function tx(
  storeName: string,
  mode: IDBTransactionMode,
  fn: (store: IDBObjectStore) => IDBRequest,
): Promise<unknown> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    let settled = false;
    let result: unknown;
    const close = () => db.close();
    const fail = (error: DOMException | Error | null) => {
      if (settled) return;
      settled = true;
      close();
      reject(error ?? new Error("La operación IndexedDB no pudo completarse."));
    };

    let transaction: IDBTransaction;
    try {
      transaction = db.transaction(storeName, mode);
      const request = fn(transaction.objectStore(storeName));
      request.onsuccess = () => {
        result = request.result;
      };
      request.onerror = () => fail(request.error);
      transaction.oncomplete = () => {
        if (settled) return;
        settled = true;
        close();
        resolve(result);
      };
      transaction.onerror = () => fail(transaction.error);
      transaction.onabort = () => fail(transaction.error);
    } catch (error) {
      fail(error instanceof Error ? error : new Error("No se pudo iniciar la transacción IndexedDB."));
    }
  });
}

export async function saveAudioBlob(id: string, blob: Blob): Promise<void> {
  await tx(STORE_AUDIO, "readwrite", (s) => s.put(blob, id));
}

export async function getAudioBlob(id: string): Promise<Blob | null> {
  const result = await tx(STORE_AUDIO, "readonly", (s) => s.get(id));
  return (result as Blob) ?? null;
}

export async function deleteAudioBlob(id: string): Promise<void> {
  await tx(STORE_AUDIO, "readwrite", (s) => s.delete(id));
}

export async function saveTrackMeta(meta: TrackMeta): Promise<void> {
  await tx(STORE_META, "readwrite", (s) => s.put(meta, meta.id));
}

export async function getAllTrackMeta(): Promise<TrackMeta[]> {
  return (await tx(STORE_META, "readonly", (store) => store.getAll())) as TrackMeta[];
}

export async function saveAppState<T>(key: string, value: T): Promise<void> {
  await tx(STORE_STATE, "readwrite", (store) => store.put(value, key));
}

export async function getAppState<T>(key: string): Promise<T | null> {
  const value = await tx(STORE_STATE, "readonly", (store) => store.get(key));
  return (value as T) ?? null;
}

export async function deleteAppState(key: string): Promise<void> {
  await tx(STORE_STATE, "readwrite", (store) => store.delete(key));
}

export async function deleteTrackMeta(id: string): Promise<void> {
  await tx(STORE_META, "readwrite", (s) => s.delete(id));
}

// Lyrics share the existing app_state store, so existing VIBRA v2 databases
// can use karaoke without an IndexedDB schema upgrade.
const TRACK_LYRICS_STATE_PREFIX = "hbg_vibra_track_lyrics_v1:";

export async function saveTrackLyrics(id: string, lyrics: string): Promise<void> {
  if (!id.trim()) throw new Error("A track ID is required to save local lyrics.");
  await saveAppState(`${TRACK_LYRICS_STATE_PREFIX}${id}`, lyrics);
}

export async function getTrackLyrics(id: string): Promise<string | null> {
  if (!id.trim()) return null;
  const value = await getAppState<unknown>(`${TRACK_LYRICS_STATE_PREFIX}${id}`);
  return typeof value === "string" ? value : null;
}

export async function deleteTrackLyrics(id: string): Promise<void> {
  if (!id.trim()) return;
  await deleteAppState(`${TRACK_LYRICS_STATE_PREFIX}${id}`);
}

// Utility: read audio duration from a Blob
const AUDIO_METADATA_TIMEOUT_MS = 12_000;

// Read metadata silently and with a hard deadline. A detached media element must
// avoid acquiring audio focus, retain a Blob URL, or leave a scan waiting forever.
export function getAudioDuration(blob: Blob, timeoutMs = AUDIO_METADATA_TIMEOUT_MS): Promise<number> {
  return new Promise((resolve, reject) => {
    const audio = new Audio();
    const url = URL.createObjectURL(blob);
    audio.preload = "metadata";
    audio.muted = true;
    audio.volume = 0;

    let settled = false;
    let timeout: ReturnType<typeof setTimeout> | undefined;
    const cleanup = () => {
      if (settled) return;
      settled = true;
      if (timeout !== undefined) clearTimeout(timeout);
      audio.removeEventListener("loadedmetadata", onLoadedMetadata);
      audio.removeEventListener("error", onError);
      try {
        audio.pause();
        audio.removeAttribute("src");
        audio.load();
      } catch {
        // Cleanup is best-effort on browsers that reject load() after detaching src.
      }
      URL.revokeObjectURL(url);
    };
    const onLoadedMetadata = () => {
      const duration = Number.isFinite(audio.duration) ? audio.duration : 0;
      cleanup();
      resolve(duration);
    };
    const onError = () => {
      cleanup();
      resolve(0);
    };

    audio.addEventListener("loadedmetadata", onLoadedMetadata);
    audio.addEventListener("error", onError);
    timeout = setTimeout(() => {
      cleanup();
      reject(new Error("Tiempo de espera agotado al leer los metadatos del audio."));
    }, Math.max(1, timeoutMs));

    try {
      audio.src = url;
    } catch (error) {
      cleanup();
      reject(error instanceof Error ? error : new Error("No se pudieron leer los metadatos del audio."));
    }
  });
}

// Parse filename into title/artist
export function parseFilename(filename: string): { title: string; artist: string } {
  const base = filename.replace(/\.[^/.]+$/, ""); // strip extension
  // Try "Artist - Title" pattern
  const parts = base.split(" - ");
  if (parts.length >= 2) {
    return { artist: parts[0].trim(), title: parts.slice(1).join(" - ").trim() };
  }
  return { artist: "Artista desconocido", title: base.trim() };
}

export function formatDuration(seconds: number): string {
  if (!seconds || !isFinite(seconds)) return "0:00";
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}
