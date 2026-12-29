export const HBG_MEMORY_SYNC_VERSION = 2;
export const HBG_MEMORY_SYNC_MAX_ENTRIES = 500;
export const HBG_MEMORY_SYNC_MAX_BYTES = 256 * 1024;

export interface HBGMemorySyncEntry {
  value?: unknown;
  deleted: boolean;
  revision: number;
  updatedAt: number;
  writerId: string;
}
export interface HBGMemorySyncEnvelope {
  version: 2;
  entries: Record<string, HBGMemorySyncEntry>;
}
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function compareEntries(left: HBGMemorySyncEntry, right: HBGMemorySyncEntry): number {
  if (left.revision !== right.revision) return left.revision - right.revision;
  if (left.updatedAt !== right.updatedAt) return left.updatedAt - right.updatedAt;
  return left.writerId.localeCompare(right.writerId);
}
function stableStringify(value: unknown): string {
  if (Array.isArray(value)) return "[" + value.map(stableStringify).join(",") + "]";
  if (isRecord(value)) return "{" + Object.keys(value).sort().map((key) =>
    JSON.stringify(key) + ":" + stableStringify(value[key])).join(",") + "}";
  return JSON.stringify(value) ?? "null";
}
export function parseHBGMemorySyncEnvelope(value: unknown): HBGMemorySyncEnvelope | null {
  if (!isRecord(value) || value.version !== HBG_MEMORY_SYNC_VERSION || !isRecord(value.entries)) return null;
  const entries = Object.entries(value.entries);
  if (entries.length > HBG_MEMORY_SYNC_MAX_ENTRIES) return null;
  const normalized: Record<string, HBGMemorySyncEntry> = {};
  for (const [key, raw] of entries) {
    if (!key.trim() || key.length > 100 || ["__proto__", "prototype", "constructor"].includes(key) || !isRecord(raw)) return null;
    if (typeof raw.deleted !== "boolean") return null;
    if (!raw.deleted && !Object.prototype.hasOwnProperty.call(raw, "value")) return null;
    if (!Number.isSafeInteger(raw.revision) || Number(raw.revision) < 1) return null;
    if (typeof raw.updatedAt !== "number" || !Number.isFinite(raw.updatedAt) || raw.updatedAt < 0) return null;
    if (typeof raw.writerId !== "string" || !raw.writerId.length || raw.writerId.length > 128) return null;
    normalized[key] = {
      ...(Object.prototype.hasOwnProperty.call(raw, "value") ? { value: raw.value } : {}),
      deleted: raw.deleted,
      revision: Number(raw.revision),
      updatedAt: raw.updatedAt,
      writerId: raw.writerId,
    };
  }
  const envelope: HBGMemorySyncEnvelope = { version: HBG_MEMORY_SYNC_VERSION, entries: normalized };
  try {
    if (Buffer.byteLength(JSON.stringify(envelope), "utf8") > HBG_MEMORY_SYNC_MAX_BYTES) return null;
  } catch { return null; }
  return envelope;
}
export function mergeHBGMemorySyncEnvelopes(existing: HBGMemorySyncEnvelope, incoming: HBGMemorySyncEnvelope): HBGMemorySyncEnvelope {
  const merged: Record<string, HBGMemorySyncEntry> = { ...existing.entries };
  for (const [key, candidate] of Object.entries(incoming.entries)) {
    const current = merged[key];
    if (!current || compareEntries(candidate, current) > 0) merged[key] = candidate;
  }
  return { version: HBG_MEMORY_SYNC_VERSION, entries: merged };
}
export function sameHBGMemorySyncEnvelope(left: HBGMemorySyncEnvelope, right: HBGMemorySyncEnvelope): boolean {
  return stableStringify(left) === stableStringify(right);
}
