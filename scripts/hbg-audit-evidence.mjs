#!/usr/bin/env node
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const FORMAT = "HBG-AUDIT-CHECKPOINT/1";
const ZERO_HASH = "0".repeat(64);

function canonicalJson(value) {
  if (value === null || typeof value === "string" || typeof value === "boolean") {
    return JSON.stringify(value);
  }
  if (typeof value === "number") {
    if (!Number.isFinite(value)) throw new TypeError("Audit values must contain finite numbers.");
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map(canonicalJson).join(",")}]`;
  }
  if (typeof value === "object") {
    const entries = Object.entries(value)
      .sort(([left], [right]) => left.localeCompare(right));
    return `{${entries.map(([key, nested]) => `${JSON.stringify(key)}:${canonicalJson(nested)}`).join(",")}}`;
  }
  throw new TypeError("Audit snapshot contains a value that cannot be canonicalized as JSON.");
}

function orderedEvents(events) {
  if (!Array.isArray(events)) throw new TypeError("Audit snapshot must be an array of events.");
  return events.map((event) => {
    if (
      typeof event !== "object" || event === null || Array.isArray(event) ||
      typeof event.id !== "string" || !event.id ||
      typeof event.createdAt !== "string" || !Number.isFinite(Date.parse(event.createdAt))
    ) {
      throw new TypeError("Each audit event must have a string id and valid createdAt timestamp.");
    }
    // Validate that the complete event can be represented without silently dropping values.
    canonicalJson(event);
    return event;
  }).sort((left, right) => {
    const timeDifference = Date.parse(left.createdAt) - Date.parse(right.createdAt);
    return timeDifference || left.id.localeCompare(right.id);
  });
}

function chainHead(events) {
  let previous = ZERO_HASH;
  for (const event of events) {
    previous = createHash("sha256")
      .update(previous, "utf8")
      .update("\n", "utf8")
      .update(canonicalJson(event), "utf8")
      .digest("hex");
  }
  return previous;
}

function requireAnchorKey(key) {
  if (typeof key !== "string" || Buffer.byteLength(key, "utf8") < 32) {
    throw new Error("HBG_AUDIT_ANCHOR_KEY must contain at least 32 bytes and remain outside the database.");
  }
  return key;
}

function checkpointPayload(checkpoint) {
  return {
    format: checkpoint.format,
    eventCount: checkpoint.eventCount,
    headHash: checkpoint.headHash,
    createdAt: checkpoint.createdAt,
  };
}

export function createHbgAuditCheckpoint(events, key, createdAt = new Date().toISOString()) {
  const anchorKey = requireAnchorKey(key);
  const ordered = orderedEvents(events);
  const payload = {
    format: FORMAT,
    eventCount: ordered.length,
    headHash: chainHead(ordered),
    createdAt,
  };
  const signature = createHmac("sha256", anchorKey)
    .update(canonicalJson(payload), "utf8")
    .digest("hex");
  return { ...payload, signature };
}

export function verifyHbgAuditCheckpoint(events, checkpoint, key) {
  try {
    const anchorKey = requireAnchorKey(key);
    if (
      typeof checkpoint !== "object" || checkpoint === null ||
      checkpoint.format !== FORMAT ||
      !Number.isSafeInteger(checkpoint.eventCount) || checkpoint.eventCount < 0 ||
      !/^[a-f0-9]{64}$/.test(checkpoint.headHash) ||
      typeof checkpoint.createdAt !== "string" ||
      !/^[a-f0-9]{64}$/.test(checkpoint.signature)
    ) return false;

    const ordered = orderedEvents(events);
    if (ordered.length < checkpoint.eventCount) return false;
    const prefix = ordered.slice(0, checkpoint.eventCount);
    if (chainHead(prefix) !== checkpoint.headHash) return false;

    const expected = createHmac("sha256", anchorKey)
      .update(canonicalJson(checkpointPayload(checkpoint)), "utf8")
      .digest();
    const actual = Buffer.from(checkpoint.signature, "hex");
    return actual.length === expected.length && timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

async function readSnapshot(filename) {
  const parsed = JSON.parse(await readFile(filename, "utf8"));
  return Array.isArray(parsed) ? parsed : parsed?.events;
}

async function main() {
  const [mode, snapshotPath, checkpointPath] = process.argv.slice(2);
  if (!["create", "verify"].includes(mode) || !snapshotPath || !checkpointPath) {
    throw new Error(
      "Usage: node scripts/hbg-audit-evidence.mjs <create|verify> <snapshot.json> <checkpoint.json>",
    );
  }
  const key = requireAnchorKey(process.env.HBG_AUDIT_ANCHOR_KEY);
  const events = await readSnapshot(snapshotPath);
  if (!Array.isArray(events)) throw new Error("Snapshot JSON must be an event array or an object with an events array.");

  if (mode === "create") {
    const checkpoint = createHbgAuditCheckpoint(events, key);
    await writeFile(checkpointPath, `${JSON.stringify(checkpoint, null, 2)}\n`, { flag: "wx", mode: 0o600 });
    process.stdout.write(`Checkpoint created: ${checkpoint.eventCount} events; head ${checkpoint.headHash}\n`);
    return;
  }

  const checkpoint = JSON.parse(await readFile(checkpointPath, "utf8"));
  if (!verifyHbgAuditCheckpoint(events, checkpoint, key)) {
    process.stderr.write("AUDIT CHECKPOINT INVALID: the signature, event history, or checkpoint prefix does not match.\n");
    process.exitCode = 1;
    return;
  }
  process.stdout.write(`AUDIT CHECKPOINT VERIFIED: ${checkpoint.eventCount} anchored events; later appended events are allowed.\n`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  main().catch((error) => {
    process.stderr.write(`Audit evidence error: ${error.message}\n`);
    process.exitCode = 1;
  });
}
