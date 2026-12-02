import assert from "node:assert/strict";
import test from "node:test";
import {
  createHbgAuditCheckpoint,
  verifyHbgAuditCheckpoint,
} from "./hbg-audit-evidence.mjs";

const key = "owner-held-offline-anchor-key-0123456789";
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

test("offline audit checkpoint is deterministic across export row ordering", () => {
  const checkpoint = createHbgAuditCheckpoint(events, key, "2026-12-02T11:00:00.000Z");
  assert.equal(
    verifyHbgAuditCheckpoint([...events].reverse(), checkpoint, key),
    true,
  );
});

test("offline audit checkpoint detects edits to an anchored event", () => {
  const checkpoint = createHbgAuditCheckpoint(events, key, "2026-12-02T11:00:00.000Z");
  const tampered = events.map((event) =>
    event.id === "event-a" ? { ...event, result: "denied" } : event,
  );
  assert.equal(verifyHbgAuditCheckpoint(tampered, checkpoint, key), false);
});

test("offline audit checkpoint allows new events appended after the anchored prefix", () => {
  const checkpoint = createHbgAuditCheckpoint(events, key, "2026-12-02T11:00:00.000Z");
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
  assert.equal(verifyHbgAuditCheckpoint(appended, checkpoint, key), true);
});

test("offline audit checkpoint rejects missing events, a wrong key, and a changed signature", () => {
  const checkpoint = createHbgAuditCheckpoint(events, key, "2026-12-02T11:00:00.000Z");
  assert.equal(verifyHbgAuditCheckpoint(events.slice(0, 1), checkpoint, key), false);
  assert.equal(verifyHbgAuditCheckpoint(events, checkpoint, "another-owner-key-0123456789-with-extra-length"), false);
  assert.equal(
    verifyHbgAuditCheckpoint(events, { ...checkpoint, signature: "0".repeat(64) }, key),
    false,
  );
});

test("offline audit checkpoint rejects malformed events and weak anchor keys", () => {
  assert.throws(() => createHbgAuditCheckpoint([{ id: "missing-time" }], key), /createdAt/);
  assert.throws(() => createHbgAuditCheckpoint(events, "short"), /at least 32 bytes/);
});
