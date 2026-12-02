import assert from "node:assert/strict";
import { createHash, createHmac, generateKeyPairSync } from "node:crypto";
import test from "node:test";
import { spawnSync } from "node:child_process";
import { mkdtemp, readFile, rm, stat, symlink } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  createHbgAuditCheckpoint,
  verifyHbgAuditCheckpoint,
} from "./hbg-audit-evidence.mjs";

function legacyCanonicalJson(value) {
  if (value === null || typeof value === "string" || typeof value === "boolean" || typeof value === "number") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) return `[${value.map(legacyCanonicalJson).join(",")}]`;
  return `{${Object.entries(value).sort(([a], [b]) => a.localeCompare(b)).map(([key, nested]) => `${JSON.stringify(key)}:${legacyCanonicalJson(nested)}`).join(",")}}`;
}

function createLegacyCheckpoint(events, key, createdAt) {
  const ordered = [...events].sort((left, right) =>
    Date.parse(left.createdAt) - Date.parse(right.createdAt) || left.id.localeCompare(right.id),
  );
  let headHash = "0".repeat(64);
  for (const event of ordered) {
    headHash = createHash("sha256")
      .update(headHash, "utf8")
      .update("\\n", "utf8")
      .update(legacyCanonicalJson(event), "utf8")
      .digest("hex");
  }
  const payload = {
    format: "HBG-AUDIT-CHECKPOINT/1",
    eventCount: ordered.length,
    headHash,
    createdAt,
  };
  const signature = createHmac("sha256", key)
    .update(legacyCanonicalJson(payload), "utf8")
    .digest("hex");
  return { ...payload, signature };
}

function createKeyPair() {
  const pair = generateKeyPairSync("ed25519", {
    privateKeyEncoding: { type: "pkcs8", format: "pem" },
    publicKeyEncoding: { type: "spki", format: "pem" },
  });
  return pair;
}

const ownerKeys = createKeyPair();
const otherKeys = createKeyPair();
const events = [
  {
    id: "event-b",
    actorUserId: "owner-1",
    action: "authority.permission.granted",
    resource: "src/example.ts",
    result: "success",
    metadata: { permission: "universe.code.modify" },
    createdAt: "2026-12-02T10:00:02.000Z",
  },
  {
    id: "event-a",
    actorUserId: null,
    action: "auth.login",
    resource: "hbg-auth",
    result: "success",
    metadata: {},
    createdAt: "2026-12-02T10:00:01.000Z",
  },
];

test("Ed25519 audit checkpoint is deterministic across export row and object key ordering", () => {
  const checkpoint = createHbgAuditCheckpoint(events, ownerKeys.privateKey, "2026-12-02T11:00:00.000Z");
  const reordered = [
    {
      createdAt: events[0].createdAt,
      metadata: { permission: "universe.code.modify" },
      result: "success",
      resource: "src/example.ts",
      action: "authority.permission.granted",
      actorUserId: "owner-1",
      id: "event-b",
    },
    events[1],
  ];
  assert.equal(
    verifyHbgAuditCheckpoint([...reordered].reverse(), checkpoint, ownerKeys.publicKey),
    true,
  );
});

test("previously created HMAC v1 checkpoints remain verifiable", () => {
  const legacyKey = "owner-held-offline-anchor-key-0123456789";
  const checkpoint = createLegacyCheckpoint(events, legacyKey, "2026-12-02T11:00:00.000Z");
  assert.equal(verifyHbgAuditCheckpoint(events, checkpoint, legacyKey), true);
  assert.equal(verifyHbgAuditCheckpoint(events, checkpoint, "wrong-key-that-is-long-enough-for-hmac"), false);
});

test("public key verifies the checkpoint without exposing the OWNER private key", () => {
  const checkpoint = createHbgAuditCheckpoint(events, ownerKeys.privateKey, "2026-12-02T11:00:00.000Z");
  assert.equal(verifyHbgAuditCheckpoint(events, checkpoint, ownerKeys.publicKey), true);
  assert.equal(verifyHbgAuditCheckpoint(events, checkpoint, otherKeys.publicKey), false);
});

test("offline audit checkpoint detects edits to an anchored event", () => {
  const checkpoint = createHbgAuditCheckpoint(events, ownerKeys.privateKey, "2026-12-02T11:00:00.000Z");
  const tampered = events.map((event) =>
    event.id === "event-a" ? { ...event, result: "denied" } : event,
  );
  assert.equal(verifyHbgAuditCheckpoint(tampered, checkpoint, ownerKeys.publicKey), false);
});

test("offline audit checkpoint allows new events appended after the anchored prefix", () => {
  const checkpoint = createHbgAuditCheckpoint(events, ownerKeys.privateKey, "2026-12-02T11:00:00.000Z");
  const appended = [
    ...events,
    {
      id: "event-c",
      actorUserId: "owner-1",
      action: "auth.logout",
      resource: "hbg-auth",
      result: "success",
      metadata: {},
      createdAt: "2026-12-02T11:01:00.000Z",
    },
  ];
  assert.equal(verifyHbgAuditCheckpoint(appended, checkpoint, ownerKeys.publicKey), true);
});

test("checkpoint rejects missing events, a changed signature, and malformed checkpoints", () => {
  const checkpoint = createHbgAuditCheckpoint(events, ownerKeys.privateKey, "2026-12-02T11:00:00.000Z");
  assert.equal(verifyHbgAuditCheckpoint(events.slice(0, 1), checkpoint, ownerKeys.publicKey), false);
  assert.equal(
    verifyHbgAuditCheckpoint(events, { ...checkpoint, signature: Buffer.alloc(64).toString("base64") }, ownerKeys.publicKey),
    false,
  );
  assert.equal(
    verifyHbgAuditCheckpoint(events, { ...checkpoint, createdAt: "not-a-date" }, ownerKeys.publicKey),
    false,
  );
});

test("keygen writes a protected private key outside the repository and refuses overwrite", async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), "hbg-audit-keygen-"));
  const privatePath = path.join(directory, "owner-private.pem");
  const publicPath = path.join(directory, "audit-public.pem");
  const scriptPath = fileURLToPath(new URL("./hbg-audit-evidence.mjs", import.meta.url));
  try {
    const generated = spawnSync(process.execPath, [scriptPath, "keygen", privatePath, publicPath], { encoding: "utf8" });
    assert.equal(generated.status, 0, generated.stderr);
    assert.equal((await stat(privatePath)).mode & 0o777, 0o600);
    assert.match(await readFile(privatePath, "utf8"), /BEGIN PRIVATE KEY/);
    assert.match(await readFile(publicPath, "utf8"), /BEGIN PUBLIC KEY/);

    const overwrite = spawnSync(process.execPath, [scriptPath, "keygen", privatePath, publicPath], { encoding: "utf8" });
    assert.notEqual(overwrite.status, 0);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("keygen also rejects an external symlink that resolves into the repository", async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), "hbg-audit-symlink-"));
  const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const repositoryLink = path.join(directory, "repository-link");
  const privatePath = path.join(repositoryLink, "unsafe-owner-key.pem");
  const publicPath = path.join(directory, "public-key.pem");
  const scriptPath = fileURLToPath(new URL("./hbg-audit-evidence.mjs", import.meta.url));
  try {
    await symlink(repositoryRoot, repositoryLink, "dir");
    const result = spawnSync(process.execPath, [scriptPath, "keygen", privatePath, publicPath], { encoding: "utf8" });
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /outside the repository/);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("keygen refuses to put the OWNER private key inside the repository", () => {
  const repositoryPrivatePath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "unsafe-owner-key.pem");
  const publicPath = path.join(os.tmpdir(), "hbg-audit-public-key-not-created.pem");
  const scriptPath = fileURLToPath(new URL("./hbg-audit-evidence.mjs", import.meta.url));
  const result = spawnSync(process.execPath, [scriptPath, "keygen", repositoryPrivatePath, publicPath], { encoding: "utf8" });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /outside the repository/);
});

test("checkpoint rejects malformed events, weak keys, and non-Ed25519 keys", () => {
  assert.throws(() => createHbgAuditCheckpoint([{ id: "missing-time" }], ownerKeys.privateKey), /createdAt/);
  assert.throws(() => createHbgAuditCheckpoint(events, "short"), /Invalid PEM|DECODER|private key/i);
  assert.throws(() => createHbgAuditCheckpoint(events, otherKeys.publicKey), /private key|DECODER|unsupported/i);
});
