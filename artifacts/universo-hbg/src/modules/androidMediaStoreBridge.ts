import {
  deleteAudioBlob,
  getAllTrackMeta,
  parseFilename,
  saveAudioBlob,
  saveTrackMeta,
  type TrackMeta,
} from "../core/vibraDB";

export interface AndroidAudioItem {
  id: string;
  displayName: string;
  title: string;
  artist: string;
  album: string;
  durationMs: number;
  size: number;
  mimeType: string;
  url: string;
}

export interface HBGAndroidBridge {
  hasAudioPermission(): boolean;
  requestAudioPermission(): void;
  listAudioFiles(): string;
  isVoiceWakeAvailable(): boolean;
  openVoiceInputSettings?(): void;
  getTtsStatus?(): string;
  startVoiceWake(): boolean;
  stopVoiceWake(): void;
  pauseVoiceWake(): void;
  resumeVoiceWake(): void;
  setVoiceTaskActive?(active: boolean): void;
  speak(text: string): boolean;
  stopSpeaking(): void;
}

declare global {
  interface Window {
    HBGAndroidBridge?: HBGAndroidBridge;
  }
}

export function getAndroidBridge(): HBGAndroidBridge | null {
  if (typeof window === "undefined") return null;
  return window.HBGAndroidBridge ?? null;
}

export interface AndroidAudioImportProgress {
  processed: number;
  total: number;
  currentName: string;
}

export interface AndroidAudioImportResult {
  imported: TrackMeta[];
  total: number;
  alreadyRegistered: number;
  failed: number;
}

/**
 * Imports the audio collection exposed by Android MediaStore into VIBRA's
 * IndexedDB library. It never moves, deletes, or uploads original device files.
 * Files are processed sequentially so large libraries do not spike memory use.
 */
export async function importAndroidAudioLibrary(
  onProgress?: (progress: AndroidAudioImportProgress) => void,
): Promise<AndroidAudioImportResult> {
  const bridge = getAndroidBridge();
  if (!bridge || !bridge.hasAudioPermission()) {
    return { imported: [], total: 0, alreadyRegistered: 0, failed: 0 };
  }

  let items: AndroidAudioItem[];
  try {
    const parsed: unknown = JSON.parse(bridge.listAudioFiles());
    if (!Array.isArray(parsed)) throw new Error("La lista de audio no es válida.");
    items = parsed.filter((value): value is AndroidAudioItem =>
      typeof value === "object" &&
      value !== null &&
      typeof value.id === "string" &&
      /^\d+$/.test(value.id) &&
      typeof value.url === "string" &&
      typeof value.displayName === "string"
    );
  } catch {
    throw new Error("Android no devolvió una lista de música válida.");
  }

  const existing = new Set((await getAllTrackMeta()).map((track) => track.id));
  const imported: TrackMeta[] = [];
  let alreadyRegistered = 0;
  let failed = 0;
  let processed = 0;

  for (const item of items) {
    const id = `android-media-${item.id}`;
    if (existing.has(id)) {
      alreadyRegistered += 1;
      processed += 1;
      onProgress?.({ processed, total: items.length, currentName: item.displayName });
      continue;
    }

    let blobSaved = false;
    try {
      const sourceUrl = new URL(item.url);
      if (
        sourceUrl.protocol !== "https:" ||
        sourceUrl.hostname !== "appassets.androidplatform.net" ||
        sourceUrl.pathname !== `/audio/${item.id}`
      ) {
        throw new Error("Android devolvió una ruta de audio no autorizada.");
      }

      const response = await fetch(sourceUrl.toString());
      if (!response.ok) throw new Error(`No se pudo leer ${item.displayName}.`);
      const blob = await response.blob();
      if (blob.size === 0) throw new Error(`El archivo ${item.displayName} está vacío.`);

      const parsed = parseFilename(item.displayName);
      const meta: TrackMeta = {
        id,
        title: typeof item.title === "string" && item.title.trim() && item.title.trim() !== "<unknown>"
          ? item.title.trim()
          : parsed.title,
        artist: typeof item.artist === "string" && item.artist.trim() && item.artist.trim() !== "<unknown>"
          ? item.artist.trim()
          : parsed.artist,
        album: typeof item.album === "string" && item.album.trim() !== "<unknown>" ? item.album.trim() : "",
        duration: Math.max(0, Number(item.durationMs || 0) / 1000),
        size: blob.size,
        type: typeof item.mimeType === "string" && item.mimeType
          ? item.mimeType
          : blob.type || "application/octet-stream",
        importedAt: Date.now(),
      };

      await saveAudioBlob(id, blob);
      blobSaved = true;
      await saveTrackMeta(meta);
      imported.push(meta);
      existing.add(id);
    } catch {
      failed += 1;
      if (blobSaved) await deleteAudioBlob(id).catch(() => undefined);
      // Continue scanning: one damaged or inaccessible item must not stop the library.
    } finally {
      processed += 1;
      onProgress?.({ processed, total: items.length, currentName: item.displayName });
    }
  }

  return { imported, total: items.length, alreadyRegistered, failed };
}
