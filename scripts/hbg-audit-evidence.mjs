#!/usr/bin/env node
import {
  createHash,
  createPrivateKey,
  createPublicKey,
  generateKeyPairSync,
  sign,
  verify,
} from "node:crypto";
import { readFile, realpath, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const FORMAT = "HBG-AUDIT-CHECKPOINT/2";
const ZERO_HASH = "0".repeat(64);
const REPOSITORY_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

async function assertPrivateKeyOutsideRepository(filename) {
  const repositoryRoot = await realpath(REPOSITORY_ROOT);
  const resolved = path.resolve(filename);
  const resolvedParent = await realpath(path.dirname(resolved));
  let canonicalPath = path.join(resolvedParent, path.basename(resolved));
  try {
    canonicalPath = await realpath(resolved);
  } catch (error) {
    if (error?.code !== "ENOENT") throw error;
  }
  const relative = path.relative(repositoryRoot, canonicalPath);
  const isInsideRepository =
    relative === "" ||
    (!path.isAbsolute(relative) && relative !== ".." && !relative.startsWith(`..${path.sep}`));
  if (isInsideRepository) {
    throw new Error("OWNER private key must be stored outside the repository.");
  }
}

function compareText(left, right) {
  return left < right ? -1 : left > right ? 1 : 0;
}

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
    const entries = Object.entries(value).sort(([left], [right]) => compareText(left, right));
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
    canonicalJson(event);
    return event;
  }).sort((left, right) => {
    const timeDifference = Date.parse(left.createdAt) - Date.parse(right.createdAt);
    return timeDifference || compareText(left.id, right.id);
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

function privateEd25519Key(pem) {
  const key = createPrivateKey(pem);
  if (key.asymmetricKeyType !== "ed25519") {
    throw new Error("HBG audit checkpoint signing key must be an Ed25519 private key.");
  }
  return key;
}

function publicEd25519Key(pem) {
  const key = createPublicKey(pem);
  if (key.asymmetricKeyType !== "ed25519") {
    throw new Error("HBG audit checkpoint verification key must be an Ed25519 public key.");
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

export function createHbgAuditCheckpoint(events, privateKeyPem, createdAt = new Date().toISOString()) {
  const key = privateEd25519Key(privateKeyPem);
  if (typeof createdAt !== "string" || !Number.isFinite(Date.parse(createdAt))) {
    throw new TypeError("Checkpoint createdAt must be a valid ISO timestamp.");
  }
  const ordered = orderedEvents(events);
  const payload = {
    format: FORMAT,
    eventCount: ordered.length,
    headHash: chainHead(ordered),
    createdAt,
  };
  const signature = sign(null, Buffer.from(canonicalJson(payload), "utf8"), key).toString("base64");
  return { ...payload, signature };
}

export function verifyHbgAuditCheckpoint(events, checkpoint, publicKeyPem) {
  try {
    const key = publicEd25519Key(publicKeyPem);
    if (
      typeof checkpoint !== "object" || checkpoint === null ||
      checkpoint.format !== FORMAT ||
      !Number.isSafeInteger(checkpoint.eventCount) || checkpoint.eventCount < 0 ||
      !/^[a-f0-9]{64}$/.test(checkpoint.headHash) ||
      typeof checkpoint.createdAt !== "string" ||
      !Number.isFinite(Date.parse(checkpoint.createdAt)) ||
      typeof checkpoint.signature !== "string"
    ) return false;

    const signature = Buffer.from(checkpoint.signature, "base64");
    if (signature.length !== 64 || signature.toString("base64") !== checkpoint.signature) return false;
    const ordered = orderedEvents(events);
    if (ordered.length < checkpoint.eventCount) return false;
    const prefix = ordered.slice(0, checkpoint.eventCount);
    if (chainHead(prefix) !== checkpoint.headHash) return false;

    return verify(
      null,
      Buffer.from(canonicalJson(checkpointPayload(checkpoint)), "utf8"),
      key,
      signature,
    );
  } catch {
    return false;
  }
}

async function readSnapshot(filename) {
  const parsed = JSON.parse(await readFile(filename, "utf8"));
  return Array.isArray(parsed) ? parsed : parsed?.events;
}

async function createKeyPair(privatePath, publicPath) {
  await assertPrivateKeyOutsideRepository(privatePath);
  if (path.resolve(privatePath) === path.resolve(publicPath)) {
    throw new Error("Private and public key paths must be different.");
  }
  const { privateKey, publicKey } = generateKeyPairSync("ed25519", {
    privateKeyEncoding: { type: "pkcs8", format: "pem" },
    publicKeyEncoding: { type: "spki", format: "pem" },
  });
  await writeFile(privatePath, privateKey, { flag: "wx", mode: 0o600 });
  try {
    await writeFile(publicPath, publicKey, { flag: "wx", mode: 0o644 });
  } catch (error) {
    await unlink(privatePath).catch(() => undefined);
    throw error;
  }
  process.stdout.write("Ed25519 audit key pair created. Keep the private key offline and share only the public key.\n");
}

async function main() {
  const [mode, snapshotPath, checkpointPath] = process.argv.slice(2);
  if (mode === "keygen") {
    if (!snapshotPath || !checkpointPath) {
      throw new Error("Usage: node scripts/hbg-audit-evidence.mjs keygen <private.pem> <public.pem>");
    }
    await createKeyPair(snapshotPath, checkpointPath);
    return;
  }
  if (![ "create", "verify" ].includes(mode) || !snapshotPath || !checkpointPath) {
    throw new Error(
      "Usage: node scripts/hbg-audit-evidence.mjs <create|verify> <snapshot.json> <checkpoint.json>",
    );
  }
  const keyPath = mode === "create"
    ? process.env.HBG_AUDIT_PRIVATE_KEY_FILE
    : process.env.HBG_AUDIT_PUBLIC_KEY_FILE;
  if (!keyPath) {
    throw new Error(
      mode === "create"
        ? "Set HBG_AUDIT_PRIVATE_KEY_FILE to the OWNER-held offline Ed25519 private key path."
        : "Set HBG_AUDIT_PUBLIC_KEY_FILE to the Ed25519 public key path.",
    );
  }
  if (mode === "create") await assertPrivateKeyOutsideRepository(keyPath);
  const keyPem = await readFile(keyPath, "utf8");
  const events = await readSnapshot(snapshotPath);
  if (!Array.isArray(events)) throw new Error("Snapshot JSON must be an event array or an object with an events array.");

  if (mode === "create") {
    const checkpoint = createHbgAuditCheckpoint(events, keyPem);
    await writeFile(checkpointPath, `${JSON.stringify(checkpoint, null, 2)}\n`, { flag: "wx", mode: 0o600 });
    process.stdout.write(`Checkpoint created: ${checkpoint.eventCount} events; head ${checkpoint.headHash}\n`);
    return;
  }

  const checkpoint = JSON.parse(await readFile(checkpointPath, "utf8"));
  if (!verifyHbgAuditCheckpoint(events, checkpoint, keyPem)) {
    process.stderr.write("AUDIT CHECKPOINT INVALID: signature or anchored event history does not match.\n");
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
