import assert from "node:assert/strict";
import { generateKeyPairSync } from "node:crypto";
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
