// IndexedDB engine for persisting audio files between sessions

const DB_NAME = "hbg_vibra_db";
const DB_VERSION = 2;
const STORE_AUDIO = "audio_files";
const STORE_META = "track_meta";
const STORE_LYRICS = "track_lyrics";

export interface TrackMeta {
  id: string;
  title: string;
  artist: string;
  album: string;
  duration: number; // seconds
  size: number; // bytes
  type: string;
  importedAt: number;
}

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (e) => {
      const db = (e.target as IDBOpenDBRequest).result;
      if (!db.objectStoreNames.contains(STORE_AUDIO)) {
        db.createObjectStore(STORE_AUDIO); // key = track id
      }
      if (!db.objectStoreNames.contains(STORE_META)) {
        db.createObjectStore(STORE_META); // key = track id
      }
      if (!db.objectStoreNames.contains(STORE_LYRICS)) {
        db.createObjectStore(STORE_LYRICS); // key = track id; value = synchronized LRC text
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx(
  storeName: string,
  mode: IDBTransactionMode,
  fn: (store: IDBObjectStore) => IDBRequest
): Promise<unknown> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    let result: unknown;
    let settled = false;
    const finish = (error?: DOMException | Error) => {
      if (settled) return;
      settled = true;
      db.close();
      if (error) reject(error);
      else resolve(result);
    };

    try {
      const transaction = db.transaction(storeName, mode);
      const request = fn(transaction.objectStore(storeName));
      request.onsuccess = () => { result = request.result; };
      request.onerror = () => finish(request.error ?? new Error("IndexedDB request failed."));
      transaction.oncomplete = () => finish();
      transaction.onerror = () => finish(transaction.error ?? request.error ?? new Error("IndexedDB transaction failed."));
      transaction.onabort = () => finish(transaction.error ?? request.error ?? new Error("IndexedDB transaction aborted."));
    } catch (cause) {
      finish(cause instanceof Error ? cause : new Error("IndexedDB transaction could not start."));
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
  const db = await openDB();
  return new Promise((resolve, reject) => {
    let result: TrackMeta[] = [];
    let settled = false;
    const finish = (error?: DOMException | Error) => {
      if (settled) return;
      settled = true;
      db.close();
      if (error) reject(error);
      else resolve(result);
    };
    try {
      const transaction = db.transaction(STORE_META, "readonly");
      const request = transaction.objectStore(STORE_META).getAll();
      request.onsuccess = () => { result = request.result as TrackMeta[]; };
      request.onerror = () => finish(request.error ?? new Error("Could not read VIBRA track metadata."));
      transaction.oncomplete = () => finish();
      transaction.onerror = () => finish(transaction.error ?? request.error ?? new Error("Could not complete VIBRA metadata read."));
      transaction.onabort = () => finish(transaction.error ?? request.error ?? new Error("VIBRA metadata read was aborted."));
    } catch (cause) {
      finish(cause instanceof Error ? cause : new Error("VIBRA metadata read could not start."));
    }
  });
}

export async function deleteTrackMeta(id: string): Promise<void> {
  await tx(STORE_META, "readwrite", (s) => s.delete(id));
}

export async function saveTrackLyrics(id: string, lyrics: string): Promise<void> {
  await tx(STORE_LYRICS, "readwrite", (store) => store.put(lyrics, id));
}

export async function getTrackLyrics(id: string): Promise<string | null> {
  const result = await tx(STORE_LYRICS, "readonly", (store) => store.get(id));
  return typeof result === "string" ? result : null;
}

export async function deleteTrackLyrics(id: string): Promise<void> {
  await tx(STORE_LYRICS, "readwrite", (store) => store.delete(id));
}

const AUDIO_MIME_TYPES = new Set([
  "audio/mpeg", "audio/mp3", "audio/wav", "audio/ogg", "audio/flac",
  "audio/x-flac", "audio/aac", "audio/x-m4a", "audio/mp4",
]);

const AUDIO_EXTENSION_TYPES: Record<string, string> = {
  mp3: "audio/mpeg",
  wav: "audio/wav",
  ogg: "audio/ogg",
  flac: "audio/flac",
  aac: "audio/aac",
  m4a: "audio/x-m4a",
};

/** Resolve a safe audio MIME type. MP4 containers are probed as audio/mp4;
 * actual import is accepted only after getAudioDuration reaches canplay.
 */
export function resolveAudioImportMimeType(fileName: string, declaredType: string): string | null {
  const mime = declaredType.trim().toLowerCase();
  const extension = fileName.match(/\.([^.]+)$/)?.[1]?.toLowerCase() ?? "";
  if (mime === "audio/mp4" || mime === "video/mp4" || mime === "application/mp4" || extension === "mp4") {
    return "audio/mp4";
  }
  if (AUDIO_MIME_TYPES.has(mime)) return mime;
  return AUDIO_EXTENSION_TYPES[extension] ?? null;
}

export interface AudioDurationOptions {
  createAudio?: () => HTMLAudioElement;
  createObjectURL?: (blob: Blob) => string;
  revokeObjectURL?: (url: string) => void;
  setTimer?: (callback: () => void, delayMs: number) => ReturnType<typeof setTimeout>;
  clearTimer?: (timer: ReturnType<typeof setTimeout>) => void;
  timeoutMs?: number;
}

// Validate that the browser can actually prepare audio, and always release the
// temporary media element and object URL (including unsupported-codec timeouts).
export function getAudioDuration(blob: Blob, options: AudioDurationOptions = {}): Promise<number> {
  return new Promise((resolve) => {
    let audio: HTMLAudioElement | null = null;
    let url: string | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let settled = false;
    const revoke = options.revokeObjectURL ?? ((value) => URL.revokeObjectURL(value));
    const clear = options.clearTimer ?? ((value) => clearTimeout(value));
    const finish = (duration: number) => {
      if (settled) return;
      settled = true;
      if (timer !== null) clear(timer);
      if (audio) {
        audio.oncanplay = null;
        audio.onerror = null;
        try {
          audio.pause();
          audio.removeAttribute("src");
          audio.load();
        } catch {
          // Releasing the URL remains best-effort on partially initialized media elements.
        }
      }
      if (url) {
        try { revoke(url); } catch { /* object URL may already be released */ }
      }
      resolve(Number.isFinite(duration) && duration > 0 ? duration : 0);
    };

    try {
      url = (options.createObjectURL ?? ((value) => URL.createObjectURL(value)))(blob);
      audio = (options.createAudio ?? (() => new Audio()))();
      audio.preload = "auto";
      audio.oncanplay = () => finish(audio?.duration ?? 0);
      audio.onerror = () => finish(0);
      const timeout = Number.isFinite(options.timeoutMs) && (options.timeoutMs ?? 0) > 0
        ? options.timeoutMs!
        : 12_000;
      timer = (options.setTimer ?? ((callback, delayMs) => setTimeout(callback, delayMs)))(() => finish(0), timeout);
      audio.src = url;
      audio.load();
      if (audio.readyState >= 3 && Number.isFinite(audio.duration) && audio.duration > 0) {
        queueMicrotask(() => finish(audio?.duration ?? 0));
      }
    } catch {
      finish(0);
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
