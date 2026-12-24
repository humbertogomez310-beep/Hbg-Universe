import {
  deleteAudioBlob,
  getAllTrackMeta,
  getAudioBlob,
  parseFilename,
  saveAudioBlob,
  saveTrackMeta,
  type TrackMeta,
} from "../core/vibraDB";
import { normalizeMusicText } from "./musicDirector";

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

/**
 * Copies authorized MediaStore audio into VIBRA's existing local library.
 * Original device files are never moved, deleted, or uploaded.
 * Import is sequential to bound memory usage on large libraries.
 */
export interface AndroidAudioImportOptions {
  includeShortAudio?: boolean;
  includeVoiceNotes?: boolean;
}

export interface AndroidAudioImportResult {
  imported: TrackMeta[];
  alreadyRegistered: number;
  exactDuplicates: number;
  shortAudio: number;
  voiceNotes: number;
  failed: number;
}

const VOICE_NOTE_NAME_PATTERN = /(?:whatsapp[ _-]*audio|voice[ _-]*note|nota[ _-]*de[ _-]*voz|grabaci[oó]n|recording|voice[ _-]*memo|audio[ _-]*message|^ptt[ _-])/i;
const MAX_DUPLICATE_HASH_BYTES = 16 * 1024 * 1024;

async function hashAudioBlob(blob: Blob): Promise<string | null> {
  if (!globalThis.crypto?.subtle || blob.size > MAX_DUPLICATE_HASH_BYTES) return null;
  const digest = await globalThis.crypto.subtle.digest("SHA-256", await blob.arrayBuffer());
  return Array.from(new Uint8Array(digest), (value) => value.toString(16).padStart(2, "0")).join("");
}

export async function importAndroidAudioLibrary(
  onProgress?: (processed: number, total: number) => void,
  options: AndroidAudioImportOptions = {},
): Promise<AndroidAudioImportResult> {
  const bridge = getAndroidBridge();
  if (!bridge || !bridge.hasAudioPermission()) {
    return { imported: [], alreadyRegistered: 0, exactDuplicates: 0, shortAudio: 0, voiceNotes: 0, failed: 0 };
  }

  let items: AndroidAudioItem[];
  try {
    const parsed: unknown = JSON.parse(bridge.listAudioFiles());
    if (!Array.isArray(parsed)) throw new Error("La lista no es un arreglo.");
    items = parsed.filter((value): value is AndroidAudioItem =>
      typeof value === "object" &&
      value !== null &&
      typeof value.id === "string" &&
      typeof value.url === "string" &&
      typeof value.displayName === "string"
    );
  } catch {
    throw new Error("Android no devolvió una lista de audio válida.");
  }
  const existingTracks = await getAllTrackMeta();
  const existing = new Set(existingTracks.map((track) => track.id));
  const imported: TrackMeta[] = [];
  let alreadyRegistered = 0;
  let exactDuplicates = 0;
  let shortAudio = 0;
  let voiceNotes = 0;
  let failed = 0;
  let processed = 0;

  for (const item of items) {
    const id = `android-media-${item.id}`;
    if (existing.has(id)) {
      alreadyRegistered += 1;
      processed += 1;
      onProgress?.(processed, items.length);
      continue;
    }
    const duration = Math.max(0, Number(item.durationMs || 0) / 1000);
    if (!options.includeShortAudio && duration < 60) {
      shortAudio += 1;
      processed += 1;
      onProgress?.(processed, items.length);
      continue;
    }
    if (!options.includeVoiceNotes && VOICE_NOTE_NAME_PATTERN.test(item.displayName)) {
      voiceNotes += 1;
      processed += 1;
      onProgress?.(processed, items.length);
      continue;
    }
    let blobSaved = false;
    try {
      const sourceUrl = new URL(item.url);
      if (
        sourceUrl.protocol !== "https:" ||
        sourceUrl.hostname !== "appassets.androidplatform.net" ||
        !/^\d+$/.test(item.id) ||
        sourceUrl.pathname !== `/audio/${item.id}`
      ) {
        throw new Error("Android devolvió una ruta de audio no autorizada.");
      }
      const response = await fetch(sourceUrl.toString());
      if (!response.ok) throw new Error("No se pudo leer el archivo autorizado.");
      const blob = await response.blob();
      if (blob.size === 0) throw new Error("El archivo de audio está vacío.");
      const parsed = parseFilename(item.displayName);
      const title = typeof item.title === "string" && item.title.trim() && item.title.trim() !== "<unknown>" ? item.title.trim() : parsed.title;
      const artist = typeof item.artist === "string" && item.artist.trim() && item.artist.trim() !== "<unknown>" ? item.artist.trim() : parsed.artist;
      const candidates = existingTracks.filter((track) =>
        track.size === blob.size &&
        Math.abs(track.duration - duration) <= 1.25 &&
        normalizeMusicText(track.title) === normalizeMusicText(title) &&
        normalizeMusicText(track.artist) === normalizeMusicText(artist)
      );
      let contentHash: string | null = null;
      let exactDuplicate = false;
      if (candidates.length > 0) {
        contentHash = await hashAudioBlob(blob);
        if (contentHash) {
          for (const candidate of candidates) {
            let candidateHash = candidate.contentHash ?? null;
            if (!candidateHash) {
              const existingBlob = await getAudioBlob(candidate.id);
              if (existingBlob) candidateHash = await hashAudioBlob(existingBlob);
              if (candidateHash) {
                const enriched = { ...candidate, contentHash: candidateHash };
                await saveTrackMeta(enriched);
                const index = existingTracks.findIndex((track) => track.id === candidate.id);
                if (index >= 0) existingTracks[index] = enriched;
              }
            }
            if (candidateHash === contentHash) {
              exactDuplicate = true;
              break;
            }
          }
        }
      }
      if (exactDuplicate) {
        exactDuplicates += 1;
        continue;
      }
      const meta: TrackMeta = {
        id,
        title,
        artist,
        album: typeof item.album === "string" && item.album.trim() !== "<unknown>" ? item.album.trim() : "",
        duration,
        size: blob.size,
        type: typeof item.mimeType === "string" && item.mimeType ? item.mimeType : blob.type || "application/octet-stream",
        importedAt: Date.now(),
        ...(contentHash ? { contentHash } : {}),
      };
      await saveAudioBlob(id, blob);
      blobSaved = true;
      await saveTrackMeta(meta);
      imported.push(meta);
      existing.add(id);
      existingTracks.push(meta);
    } catch {
      failed += 1;
      if (blobSaved) await deleteAudioBlob(id).catch(() => undefined);
      // One unreadable file must not block the rest of the library.
    } finally {
      processed += 1;
      onProgress?.(processed, items.length);
    }
  }
  return { imported, alreadyRegistered, exactDuplicates, shortAudio, voiceNotes, failed };
}
