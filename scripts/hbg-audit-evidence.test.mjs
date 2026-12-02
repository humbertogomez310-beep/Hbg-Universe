import assert from "node:assert/strict";
import { generateKeyPairSync } from "node:crypto";
import test from "node:test";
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

test("checkpoint rejects malformed events, weak keys, and non-Ed25519 keys", () => {
  assert.throws(() => createHbgAuditCheckpoint([{ id: "missing-time" }], ownerKeys.privateKey), /createdAt/);
  assert.throws(() => createHbgAuditCheckpoint(events, "short"), /Invalid PEM|DECODER|private key/i);
  assert.throws(() => createHbgAuditCheckpoint(events, otherKeys.publicKey), /private key/i);
});
