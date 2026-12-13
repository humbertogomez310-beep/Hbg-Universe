import { db, hbgAuditEvents } from "@workspace/db";

export interface AuditInput {
  actorUserId?: string;
  action: string;
  resource: string;
  result: "success" | "failure" | "denied";
  errorCode?: string;
  metadata?: Record<string, unknown>;
}

type AuditWriter = Pick<typeof db, "insert">;

const SECRET_METADATA_KEY_PATTERN =
  /(secret|token|password|passwd|credential|authorization|cookie|private.?key|api.?key|access.?key|bearer|session.?id)/i;
const SENSITIVE_VALUE_MARKER_PATTERN =
  /(secret|token|password|passwd|credential|authorization|cookie|private.?key|api.?key|access.?key|bearer)/i;
const MAX_AUDIT_DEPTH = 8;
const MAX_AUDIT_NODES = 256;
const MAX_AUDIT_COLLECTION_ITEMS = 64;
const MAX_AUDIT_STRING_LENGTH = 1_024;
const MAX_AUDIT_METADATA_BYTES = 16 * 1024;

interface AuditSanitizationBudget {
  remaining: number;
}

function sanitizeAuditValue(
  value: unknown,
  seen: WeakSet<object>,
  depth = 0,
  budget: AuditSanitizationBudget = { remaining: MAX_AUDIT_NODES },
): unknown {
  if (budget.remaining <= 0) return "[TRUNCATED]";
  budget.remaining -= 1;

  if (typeof value === "string") {
    if (SENSITIVE_VALUE_MARKER_PATTERN.test(value)) return "[REDACTED]";
    return value.length > MAX_AUDIT_STRING_LENGTH
      ? `${value.slice(0, MAX_AUDIT_STRING_LENGTH)}[TRUNCATED]`
      : value;
  }
  if (
    value === null ||
    typeof value === "boolean"
  ) {
    return value;
  }
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : null;
  }
  if (typeof value === "bigint") {
    return value.toString();
  }
  if (typeof value !== "object") {
    return undefined;
  }
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value.toISOString();
  }
  if (Buffer.isBuffer(value)) {
    return "[REDACTED_BINARY]";
  }
  if (seen.has(value)) {
    return "[CIRCULAR]";
  }
  if (depth >= MAX_AUDIT_DEPTH) return "[TRUNCATED]";

  seen.add(value);
  if (Array.isArray(value)) {
    const result = value
      .slice(0, MAX_AUDIT_COLLECTION_ITEMS)
      .map((item) => {
        const sanitized = sanitizeAuditValue(item, seen, depth + 1, budget);
        return sanitized === undefined ? null : sanitized;
      });
    if (value.length > MAX_AUDIT_COLLECTION_ITEMS) result.push("[TRUNCATED]");
    seen.delete(value);
    return result;
  }

  const result = Object.create(null) as Record<string, unknown>;
  let included = 0;
  for (const [key, nestedValue] of Object.entries(value)) {
    if (SECRET_METADATA_KEY_PATTERN.test(key)) continue;
    if (included >= MAX_AUDIT_COLLECTION_ITEMS || budget.remaining <= 0) {
      result.__hbg_truncated__ = true;
      break;
    }
    if (key.length > 128) {
      result.__hbg_truncated__ = true;
      continue;
    }
    const sanitized = sanitizeAuditValue(nestedValue, seen, depth + 1, budget);
    if (sanitized !== undefined) {
      result[key] = sanitized;
      included += 1;
    }
  }
  seen.delete(value);
  return result;
}

function safeMetadata(
  metadata: Record<string, unknown> | undefined,
): Record<string, unknown> {
  if (!metadata) return {};
  const sanitized = sanitizeAuditValue(metadata, new WeakSet());
  if (typeof sanitized !== "object" || sanitized === null || Array.isArray(sanitized)) {
    return {};
  }
  const plain = toPlainJsonValue(sanitized) as Record<string, unknown>;
  const serialized = JSON.stringify(plain);
  if (Buffer.byteLength(serialized, "utf8") <= MAX_AUDIT_METADATA_BYTES) return plain;
  return {
    __hbg_truncated__: true,
    preview: serialized.slice(0, MAX_AUDIT_METADATA_BYTES - 128),
  };
}

function toPlainJsonValue(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(toPlainJsonValue);
  }
  if (typeof value === "object" && value !== null) {
    return Object.fromEntries(
      Object.entries(value).map(([key, nestedValue]) => [
        key,
        toPlainJsonValue(nestedValue),
      ]),
    );
  }
  return value;
}

export async function recordAudit(
  input: AuditInput,
  writer: AuditWriter = db,
): Promise<void> {
  await writer.insert(hbgAuditEvents).values({
    actorUserId: input.actorUserId,
    action: input.action,
    resource: input.resource,
    result: input.result,
    errorCode: input.errorCode,
    metadata: safeMetadata(input.metadata),
  });
}