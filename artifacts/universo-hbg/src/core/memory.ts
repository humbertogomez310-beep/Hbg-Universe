import { HBGError } from "./errors.ts";
import { deviceSyncBuildEnabled, hbgApiUrl } from "./apiConfig.ts";
import type { HBGMemorySubscriber } from "./types";

const MEMORY_KEY = "hbg_core_memory";
const MEMORY_VERSION = 2;
const MAX_KEY_LENGTH = 100;
const MAX_ENTRIES = 500;
const MAX_SERIALIZED_BYTES = 256 * 1024;
const CHANNEL_NAME = "hbg-core-memory";
const DEVICE_SYNC_CONSENT_KEY = "hbg_device_sync_consent_v1";
const SENSITIVE_MEMORY_KEY = /(password|secret|token|credential|authorization|cookie|api[-_.]?key|private[-_.]?key)/i;

interface StorageLike { getItem(key: string): string | null; setItem(key: string, value: string): void; removeItem(key: string): void; }
interface EntryRecord { value?: unknown; deleted: boolean; revision: number; updatedAt: number; writerId: string; }
interface MemoryEnvelope { version: number; entries: Record<string, EntryRecord>; }
export type HBGDeviceSyncStatus =
  | "unavailable" | "disabled" | "idle" | "syncing" | "synced"
  | "authentication-required" | "offline" | "blocked-sensitive-data" | "error";
export interface HBGDeviceSyncState {
  available: boolean;
  enabled: boolean;
  status: HBGDeviceSyncStatus;
  lastSyncedAt: number | null;
}
export type HBGDeviceSyncSubscriber = (state: HBGDeviceSyncState) => void;
export interface HBGMemoryStoreOptions {
  isDeviceSyncBuildEnabled?: () => boolean;
  fetcher?: typeof fetch;
  apiUrl?: (path: string) => string;
}
interface StorageEventLike { key: string | null; newValue: string | null; }
interface WindowLike {
  localStorage: StorageLike;
  addEventListener?: (type: string, listener: (event: StorageEventLike) => void) => void;
  removeEventListener?: (type: string, listener: (event: StorageEventLike) => void) => void;
}
interface BroadcastChannelLike {
  postMessage(message: unknown): void; close(): void;
  addEventListener(type: string, listener: (event: { data: unknown }) => void): void;
  removeEventListener(type: string, listener: (event: { data: unknown }) => void): void;
}

function browserWindow(): WindowLike | null {
  if (typeof window === "undefined") return null;
  return window as unknown as WindowLike;
}
function browserStorage(): StorageLike | null {
  try { return browserWindow()?.localStorage ?? null; } catch { return null; }
}
function createWriterId(): string {
  try { if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID(); } catch { /* fallback */ }
  return `hbg-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}
function serializedBytes(value: string): number { return new TextEncoder().encode(value).length; }
function isEntryRecord(value: unknown): value is EntryRecord {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const record = value as Record<string, unknown>;
  return typeof record.deleted === "boolean" &&
    (record.deleted || Object.prototype.hasOwnProperty.call(record, "value")) &&
    Number.isSafeInteger(record.revision) &&
    Number(record.revision) >= 1 && Number.isFinite(record.updatedAt) &&
    Number(record.updatedAt) >= 0 &&
    typeof record.writerId === "string" && record.writerId.length > 0 &&
    record.writerId.length <= 128;
}
function compareRecords(left: EntryRecord, right: EntryRecord): number {
  if (left.revision !== right.revision) return left.revision - right.revision;
  if (left.updatedAt !== right.updatedAt) return left.updatedAt - right.updatedAt;
  return left.writerId.localeCompare(right.writerId);
}
function parseEnvelope(serialized: string): { envelope: MemoryEnvelope; migrated: boolean } | null {
  const parsed: unknown = JSON.parse(serialized);
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return null;
  const candidate = parsed as Record<string, unknown>;
  if (candidate.version === MEMORY_VERSION && typeof candidate.entries === "object" &&
      candidate.entries !== null && !Array.isArray(candidate.entries)) {
    const entries = Object.entries(candidate.entries as Record<string, unknown>);
    if (entries.length > MAX_ENTRIES || entries.some(([key, value]) =>
      !key.trim() || key.length > MAX_KEY_LENGTH || !isEntryRecord(value))) return null;
    return { envelope: { version: MEMORY_VERSION, entries: Object.fromEntries(entries) as Record<string, EntryRecord> }, migrated: false };
  }
  const legacyEntries = Object.entries(candidate);
  if (legacyEntries.length > MAX_ENTRIES || legacyEntries.some(([key]) => !key.trim() || key.length > MAX_KEY_LENGTH)) return null;
  const now = Date.now();
  const entries: Record<string, EntryRecord> = {};
  for (const [key, value] of legacyEntries) entries[key] = { value, deleted: false, revision: 1, updatedAt: now, writerId: "legacy" };
  return { envelope: { version: MEMORY_VERSION, entries }, migrated: true };
}

export class HBGMemoryStore {
  private readonly remoteSyncOptions: HBGMemoryStoreOptions;

  constructor(remoteSyncOptions: HBGMemoryStoreOptions = {}) {
    this.remoteSyncOptions = remoteSyncOptions;
  }

  private remoteSyncBuildEnabled(): boolean {
    return this.remoteSyncOptions.isDeviceSyncBuildEnabled?.() ?? deviceSyncBuildEnabled();
  }

  private readonly values = new Map<string, unknown>();
  private readonly records = new Map<string, EntryRecord>();
  private readonly subscribers = new Set<HBGMemorySubscriber>();
  private readonly writerId = createWriterId();
  private initialized = false;
  private persistenceAvailable = false;
  private channel: BroadcastChannelLike | null = null;
  private storageListener: ((event: StorageEventLike) => void) | null = null;
  private channelListener: ((event: { data: unknown }) => void) | null = null;
  private readonly remoteSyncSubscribers = new Set<HBGDeviceSyncSubscriber>();
  private remoteSyncStatus: HBGDeviceSyncStatus = "disabled";
  private remoteSyncLastSyncedAt: number | null = null;
  private remoteSyncTimer: ReturnType<typeof setTimeout> | null = null;
  private remoteSyncInFlight = false;
  private remoteSyncPending = false;
  private remoteSyncAbortController: AbortController | null = null;

  init(): void {
    if (this.initialized) return;
    this.initialized = true;
    const storage = browserStorage();
    if (!storage) { this.persistenceAvailable = false; return; }
    try {
      const serialized = storage.getItem(MEMORY_KEY);
      if (serialized) {
        if (serializedBytes(serialized) > MAX_SERIALIZED_BYTES) this.persistenceAvailable = false;
        else {
          const parsed = parseEnvelope(serialized);
          if (!parsed) this.persistenceAvailable = false;
          else {
            this.mergeRecords(parsed.envelope.entries, false);
            if (parsed.migrated) this.persistenceAvailable = this.persist();
            else this.persistenceAvailable = true;
          }
        }
      } else this.persistenceAvailable = true;
    } catch { this.persistenceAvailable = false; }
    // Register even after corrupt data: a later successful write can repair storage.
    this.startSynchronization();
    this.scheduleRemoteSync(1_000);
  }

  remember(key: string, value: unknown): void {
    this.validateKey(key);
    const safeValue = this.cloneValue(value, key);
    this.ensureInitialized();
    if (!this.records.has(key) && this.records.size >= MAX_ENTRIES) {
      throw new HBGError("MEMORY_LIMIT_EXCEEDED", "La memoria alcanzó el máximo de 500 claves conocidas.");
    }
    this.applyLocalRecord(key, { value: safeValue, deleted: false });
  }
  recall<T>(key: string): T | undefined { return this.values.get(key) as T | undefined; }
  forget(key: string): boolean {
    this.ensureInitialized();
    if (!this.values.has(key)) return false;
    this.applyLocalRecord(key, { deleted: true });
    return true;
  }
  clear(): void {
    this.ensureInitialized();
    const keys = [...this.values.keys()];
    if (!keys.length) return;
    const now = Date.now();
    for (const key of keys) {
      const current = this.records.get(key);
      const record: EntryRecord = { deleted: true, revision: (current?.revision ?? 0) + 1, updatedAt: now, writerId: this.writerId };
      this.records.set(key, record);
      this.values.delete(key);
    }
    this.persistenceAvailable = this.persist();
    this.broadcast();
    this.scheduleRemoteSync();
    for (const key of keys) this.notify(key, undefined);
  }
  snapshot(): Record<string, unknown> { return Object.fromEntries(this.values.entries()); }
  subscribe(subscriber: HBGMemorySubscriber): () => void {
    this.subscribers.add(subscriber);
    return () => this.subscribers.delete(subscriber);
  }
  isPersistenceAvailable(): boolean { return this.persistenceAvailable; }

  getDeviceSyncState(): HBGDeviceSyncState {
    const available = this.remoteSyncBuildEnabled();
    let consent = false;
    try { consent = browserStorage()?.getItem(DEVICE_SYNC_CONSENT_KEY) === "enabled"; } catch { consent = false; }
    const enabled = available && consent;
    const status = !available ? "unavailable" : !enabled
      ? "disabled"
      : this.remoteSyncStatus === "disabled" ? "idle" : this.remoteSyncStatus;
    return { available, enabled, status, lastSyncedAt: this.remoteSyncLastSyncedAt };
  }

  subscribeDeviceSync(subscriber: HBGDeviceSyncSubscriber): () => void {
    this.remoteSyncSubscribers.add(subscriber);
    try { subscriber(this.getDeviceSyncState()); } catch { /* Status listeners are isolated. */ }
    return () => this.remoteSyncSubscribers.delete(subscriber);
  }

  setDeviceSyncEnabled(enabled: boolean): { ok: boolean; reason?: "not-configured" | "storage-unavailable" } {
    if (!this.remoteSyncBuildEnabled()) return { ok: false, reason: "not-configured" };
    const storage = browserStorage();
    if (!storage) return { ok: false, reason: "storage-unavailable" };
    try {
      storage.setItem(DEVICE_SYNC_CONSENT_KEY, enabled ? "enabled" : "disabled");
    } catch {
      return { ok: false, reason: "storage-unavailable" };
    }

    if (!enabled) {
      if (this.remoteSyncTimer !== null) clearTimeout(this.remoteSyncTimer);
      this.remoteSyncTimer = null;
      this.remoteSyncPending = false;
      this.remoteSyncAbortController?.abort();
      this.setRemoteSyncStatus("disabled");
      return { ok: true };
    }
    this.ensureInitialized();
    this.setRemoteSyncStatus("idle");
    this.scheduleRemoteSync(0);
    return { ok: true };
  }

  async syncRemoteNow(): Promise<{ ok: boolean; status: HBGDeviceSyncStatus }> {
    const state = this.getDeviceSyncState();
    if (!state.available) return { ok: false, status: "unavailable" };
    if (!state.enabled) return { ok: false, status: "disabled" };
    this.ensureInitialized();
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      this.setRemoteSyncStatus("offline");
      return { ok: false, status: "offline" };
    }
    if (this.remoteSyncInFlight) {
      this.remoteSyncPending = true;
      return { ok: true, status: "syncing" };
    }
    const fetcher = this.remoteSyncOptions.fetcher ?? (typeof fetch === "undefined" ? undefined : fetch);
    if (!fetcher) {
      this.setRemoteSyncStatus("error");
      return { ok: false, status: "error" };
    }

    this.remoteSyncInFlight = true;
    const controller = new AbortController();
    this.remoteSyncAbortController = controller;
    this.setRemoteSyncStatus("syncing");
    let retryAfterSuccess = false;
    try {
      const parsed = parseEnvelope(this.exportBackup());
      if (!parsed) throw new Error("La memoria local no superó la validación de sincronización.");
      if (Object.keys(parsed.envelope.entries).some((key) => SENSITIVE_MEMORY_KEY.test(key))) {
        this.setRemoteSyncStatus("blocked-sensitive-data");
        return { ok: false, status: "blocked-sensitive-data" };
      }

      const response = await fetcher(
        this.remoteSyncOptions.apiUrl?.("/api/sync/core-memory") ?? hbgApiUrl("/api/sync/core-memory"),
        {
        method: "PUT",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ payload: parsed.envelope }),
        signal: controller.signal,
        },
      );
      if (response.status === 401 || response.status === 403) {
        this.setRemoteSyncStatus("authentication-required");
        return { ok: false, status: "authentication-required" };
      }
      if (response.status === 503 || response.status === 429) {
        this.setRemoteSyncStatus("error");
        return { ok: false, status: "error" };
      }
      if (!response.ok) throw new Error("El servidor rechazó la sincronización.");

      const result = await response.json() as {
        success?: boolean;
        record?: { payload?: unknown; revision?: number };
      };
      if (result.success !== true || !result.record?.payload) {
        throw new Error("La respuesta de sincronización no contiene un registro válido.");
      }
      const remoteParsed = parseEnvelope(JSON.stringify(result.record.payload));
      if (!remoteParsed || remoteParsed.migrated) {
        throw new Error("La memoria remota no superó la validación de sincronización.");
      }

      const remoteEntries = remoteParsed.envelope.entries;
      if (this.mergeRecords(remoteEntries, true)) {
        this.persistenceAvailable = this.persist();
        this.broadcast();
      }
      const currentEntries = Object.fromEntries(this.records);
      retryAfterSuccess = Object.entries(currentEntries).some(([key, record]) => {
        const remote = remoteEntries[key];
        return !remote || compareRecords(record, remote) > 0;
      });
      this.remoteSyncLastSyncedAt = Date.now();
      this.setRemoteSyncStatus("synced");
      return { ok: true, status: "synced" };
    } catch (error) {
      if (controller.signal.aborted || (error instanceof Error && error.name === "AbortError")) {
        const next = this.getDeviceSyncState().enabled ? "idle" : "disabled";
        this.setRemoteSyncStatus(next);
        return { ok: false, status: next };
      }
      this.setRemoteSyncStatus("error");
      return { ok: false, status: "error" };
    } finally {
      this.remoteSyncInFlight = false;
      this.remoteSyncAbortController = null;
      const shouldRetry = retryAfterSuccess || this.remoteSyncPending;
      this.remoteSyncPending = false;
      if (shouldRetry && this.getDeviceSyncState().enabled) this.scheduleRemoteSync(750);
    }
  }

  /** Export the versioned memory envelope, including tombstones needed for safe sync. */
  exportBackup(): string {
    this.ensureInitialized();
    const serialized = JSON.stringify({
      version: MEMORY_VERSION,
      entries: Object.fromEntries(this.records),
    } satisfies MemoryEnvelope);
    if (serializedBytes(serialized) > MAX_SERIALIZED_BYTES) {
      throw new HBGError(
        "MEMORY_SERIALIZATION_FAILED",
        "El respaldo de memoria supera el límite permitido.",
      );
    }
    return serialized;
  }

  /** Merge a validated backup without replacing newer local revisions. */
  restoreBackup(serialized: string): {
    mergedEntries: number;
    persistenceAvailable: boolean;
  } {
    if (typeof serialized !== "string" || serializedBytes(serialized) > MAX_SERIALIZED_BYTES) {
      throw new HBGError(
        "MEMORY_SERIALIZATION_FAILED",
        "El respaldo de memoria no es válido o supera el límite permitido.",
      );
    }
    let parsed: ReturnType<typeof parseEnvelope> = null;
    try {
      const decoded: unknown = JSON.parse(serialized);
      const isVersionedEnvelope =
        typeof decoded === "object" &&
        decoded !== null &&
        !Array.isArray(decoded) &&
        Object.prototype.hasOwnProperty.call(decoded, "version") &&
        Object.prototype.hasOwnProperty.call(decoded, "entries");
      if (
        isVersionedEnvelope &&
        (decoded as Record<string, unknown>).version !== MEMORY_VERSION
      ) {
        parsed = null;
      } else {
        parsed = parseEnvelope(serialized);
      }
    } catch {
      parsed = null;
    }
    if (!parsed) {
      throw new HBGError(
        "MEMORY_SERIALIZATION_FAILED",
        "No se pudo validar el contenido del respaldo de memoria.",
      );
    }

    this.ensureInitialized();
    const incomingEntries = Object.entries(parsed.envelope.entries);
    const newKeys = incomingEntries.filter(([key]) => !this.records.has(key)).length;
    if (this.records.size + newKeys > MAX_ENTRIES) {
      throw new HBGError(
        "MEMORY_LIMIT_EXCEEDED",
        "El respaldo supera el máximo de 500 claves conocidas.",
      );
    }
    const mergedEntries = incomingEntries.filter(([key, candidate]) => {
      const current = this.records.get(key);
      return !current || compareRecords(candidate, current) > 0;
    }).length;
    if (mergedEntries > 0 && this.mergeRecords(parsed.envelope.entries, true)) {
      this.persistenceAvailable = this.persist();
      this.broadcast();
      this.scheduleRemoteSync();
    }
    return {
      mergedEntries,
      persistenceAvailable: this.persistenceAvailable,
    };
  }

  dispose(): void {
    const win = browserWindow();
    if (win && this.storageListener) win.removeEventListener?.("storage", this.storageListener);
    if (this.channel && this.channelListener) {
      this.channel.removeEventListener("message", this.channelListener);
      this.channel.close();
    }
    if (this.remoteSyncTimer !== null) clearTimeout(this.remoteSyncTimer);
    this.remoteSyncTimer = null;
    this.remoteSyncAbortController?.abort();
    this.remoteSyncAbortController = null;
    this.remoteSyncPending = false;
    this.remoteSyncSubscribers.clear();
    this.storageListener = null; this.channelListener = null; this.channel = null;
    this.subscribers.clear(); this.initialized = false;
  }


  private setRemoteSyncStatus(status: HBGDeviceSyncStatus): void {
    this.remoteSyncStatus = status;
    const state = this.getDeviceSyncState();
    for (const subscriber of [...this.remoteSyncSubscribers]) {
      if (!this.remoteSyncSubscribers.has(subscriber)) continue;
      try { subscriber(state); } catch { /* A status subscriber cannot break local memory. */ }
    }
  }

  private scheduleRemoteSync(delayMs = 500): void {
    const state = this.getDeviceSyncState();
    if (!this.initialized || !state.available || !state.enabled) return;
    if (this.remoteSyncInFlight) {
      this.remoteSyncPending = true;
      return;
    }
    if (this.remoteSyncTimer !== null) clearTimeout(this.remoteSyncTimer);
    this.remoteSyncTimer = setTimeout(() => {
      this.remoteSyncTimer = null;
      void this.syncRemoteNow();
    }, delayMs);
  }

  private validateKey(key: string): void {
    if (typeof key !== "string" || !key.trim() || key.length > MAX_KEY_LENGTH) {
      throw new HBGError("MEMORY_SERIALIZATION_FAILED", "La clave de memoria debe tener entre 1 y 100 caracteres.");
    }
  }
  private cloneValue(value: unknown, key: string): unknown {
    try {
      const serialized = JSON.stringify(value);
      if (serialized === undefined) throw new Error("El valor no se puede serializar como JSON.");
      if (serializedBytes(serialized) > MAX_SERIALIZED_BYTES) throw new Error("El valor supera el límite de tamaño de memoria.");
      return JSON.parse(serialized) as unknown;
    } catch (error) {
      throw new HBGError("MEMORY_SERIALIZATION_FAILED", `No se pudo guardar memoria para "${key}".`, { cause: error });
    }
  }
  private ensureInitialized(): void { if (!this.initialized) this.init(); }
  private applyLocalRecord(key: string, input: { value?: unknown; deleted: boolean }): void {
    const current = this.records.get(key);
    const record: EntryRecord = { ...input, revision: (current?.revision ?? 0) + 1, updatedAt: Date.now(), writerId: this.writerId };
    this.records.set(key, record);
    this.applyVisibleValue(key, record);
    this.persistenceAvailable = this.persist();
    this.broadcast();
    this.notify(key, record.deleted ? undefined : record.value);
    this.scheduleRemoteSync();
  }
  private applyVisibleValue(key: string, record: EntryRecord): void {
    if (record.deleted) this.values.delete(key); else this.values.set(key, record.value);
  }
  private mergeRecords(incoming: Record<string, EntryRecord>, notify: boolean): boolean {
    let changed = false;
    for (const [key, candidate] of Object.entries(incoming)) {
      if (!isEntryRecord(candidate)) continue;
      const current = this.records.get(key);
      if (!current && this.records.size >= MAX_ENTRIES) continue;
      if (current && compareRecords(candidate, current) <= 0) continue;
      this.records.set(key, candidate);
      this.applyVisibleValue(key, candidate);
      changed = true;
      if (notify) this.notify(key, candidate.deleted ? undefined : candidate.value);
    }
    return changed;
  }
  private startSynchronization(): void {
    const win = browserWindow();
    if (win?.addEventListener && !this.storageListener) {
      this.storageListener = (event) => {
        if (event.key === MEMORY_KEY && event.newValue) this.receiveSerialized(event.newValue);
        if (event.key === DEVICE_SYNC_CONSENT_KEY) {
          if (event.newValue === "enabled") {
            this.setRemoteSyncStatus("idle");
            this.scheduleRemoteSync(0);
          } else {
            if (this.remoteSyncTimer !== null) clearTimeout(this.remoteSyncTimer);
            this.remoteSyncTimer = null;
            this.remoteSyncPending = false;
            this.remoteSyncAbortController?.abort();
            this.setRemoteSyncStatus("disabled");
          }
        }
      };
      win.addEventListener("storage", this.storageListener);
    }
    try {
      if (typeof BroadcastChannel !== "undefined" && !this.channel) {
        this.channel = new BroadcastChannel(CHANNEL_NAME) as unknown as BroadcastChannelLike;
        this.channelListener = (event) => {
          const data = event.data as { serialized?: unknown } | null;
          if (typeof data?.serialized === "string") this.receiveSerialized(data.serialized);
        };
        this.channel.addEventListener("message", this.channelListener);
      }
    } catch { this.channel = null; this.channelListener = null; }
  }
  private receiveSerialized(serialized: string): void {
    if (serializedBytes(serialized) > MAX_SERIALIZED_BYTES) return;
    try {
      const parsed = parseEnvelope(serialized);
      if (!parsed) return;
      if (this.mergeRecords(parsed.envelope.entries, true)) {
        this.persistenceAvailable = this.persist();
        this.broadcast();
        this.scheduleRemoteSync();
      }
    } catch { /* Ignore malformed cross-tab messages without damaging local state. */ }
  }
  private persist(): boolean {
    const storage = browserStorage();
    if (!storage) return false;
    try {
      const serialized = JSON.stringify({ version: MEMORY_VERSION, entries: Object.fromEntries(this.records) } satisfies MemoryEnvelope);
      if (serializedBytes(serialized) > MAX_SERIALIZED_BYTES) return false;
      storage.setItem(MEMORY_KEY, serialized);
      return true;
    } catch { return false; }
  }
  private broadcast(): void {
    if (!this.channel) return;
    try {
      const serialized = JSON.stringify({ version: MEMORY_VERSION, entries: Object.fromEntries(this.records) } satisfies MemoryEnvelope);
      if (serializedBytes(serialized) <= MAX_SERIALIZED_BYTES) this.channel.postMessage({ serialized });
    } catch { /* Best effort; local state remains usable. */ }
  }
  private notify(key: string, value: unknown | undefined): void {
    for (const subscriber of [...this.subscribers]) {
      if (!this.subscribers.has(subscriber)) continue;
      try { subscriber(key, value); }
      catch (error) { console.error("[HBGMemoryStore] Subscriber failed:", error); }
    }
  }
}
