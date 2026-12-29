import { Router, type IRouter, type Request, type Response } from "express";
import { and, eq, sql } from "drizzle-orm";
import { db, hbgSyncRecords } from "@workspace/db";
import { requireAuth } from "../lib/hbgAuth.ts";
import {
  HBG_MEMORY_SYNC_MAX_BYTES,
  mergeHBGMemorySyncEnvelopes,
  parseHBGMemorySyncEnvelope,
  sameHBGMemorySyncEnvelope,
} from "./syncMemory.ts";

const router: IRouter = Router();
const requestsByUser = new Map<string, number[]>();
const MAX_REQUESTS_PER_MINUTE = 30;

function allowRequest(userId: string, now = Date.now()): boolean {
  const recent = (requestsByUser.get(userId) ?? []).filter((timestamp) => timestamp > now - 60_000);
  if (recent.length >= MAX_REQUESTS_PER_MINUTE) {
    requestsByUser.set(userId, recent);
    return false;
  }
  recent.push(now);
  requestsByUser.set(userId, recent);
  if (requestsByUser.size > 1_000) {
    for (const [key, values] of requestsByUser) {
      if (!values.length || values[values.length - 1] <= now - 60_000) requestsByUser.delete(key);
    }
  }
  return true;
}

function unavailable(res: Response, req: Request, error: unknown): void {
  req.log.error({ err: error, event: "hbg.sync.failed", namespace: "core-memory" }, "HBG device sync failed");
  res.status(503).json({ success: false, code: "SYNC_UNAVAILABLE" });
}

router.get("/sync/core-memory", requireAuth, async (req, res) => {
  const userId = req.hbgAuth?.user.id;
  if (!userId) {
    res.status(401).json({ success: false, code: "AUTH_REQUIRED" });
    return;
  }
  if (!allowRequest(userId)) {
    res.status(429).json({ success: false, code: "SYNC_RATE_LIMITED" });
    return;
  }
  try {
    const rows = await db.select({
      payload: hbgSyncRecords.payload,
      revision: hbgSyncRecords.revision,
      updatedAt: hbgSyncRecords.updatedAt,
    }).from(hbgSyncRecords).where(and(
      eq(hbgSyncRecords.userId, userId),
      eq(hbgSyncRecords.namespace, "core-memory"),
    )).limit(1);
    const row = rows[0];
    if (!row) {
      res.json({ success: true, namespace: "core-memory", record: null });
      return;
    }
    const payload = parseHBGMemorySyncEnvelope(row.payload);
    if (!payload) {
      res.status(503).json({ success: false, code: "SYNC_STORED_PAYLOAD_INVALID" });
      return;
    }
    res.json({
      success: true,
      namespace: "core-memory",
      record: { payload, revision: row.revision, updatedAt: row.updatedAt.toISOString() },
    });
  } catch (error) {
    unavailable(res, req, error);
  }
});

router.put("/sync/core-memory", requireAuth, async (req, res) => {
  const userId = req.hbgAuth?.user.id;
  if (!userId) {
    res.status(401).json({ success: false, code: "AUTH_REQUIRED" });
    return;
  }
  if (!allowRequest(userId)) {
    res.status(429).json({ success: false, code: "SYNC_RATE_LIMITED" });
    return;
  }
  const body = req.body as Record<string, unknown> | null;
  if (!body || typeof body !== "object" || Array.isArray(body) ||
      Object.keys(body).length !== 1 || !Object.prototype.hasOwnProperty.call(body, "payload")) {
    res.status(400).json({ success: false, code: "SYNC_PAYLOAD_INVALID" });
    return;
  }
  let payloadSize = 0;
  try { payloadSize = Buffer.byteLength(JSON.stringify(body.payload), "utf8"); }
  catch { payloadSize = HBG_MEMORY_SYNC_MAX_BYTES + 1; }
  if (payloadSize > HBG_MEMORY_SYNC_MAX_BYTES) {
    res.status(413).json({ success: false, code: "SYNC_PAYLOAD_TOO_LARGE" });
    return;
  }
  const incoming = parseHBGMemorySyncEnvelope(body.payload);
  if (!incoming) {
    res.status(400).json({ success: false, code: "SYNC_PAYLOAD_INVALID" });
    return;
  }

  try {
    const record = await db.transaction(async (tx) => {
      // Serialize first writes as well as updates for one user/namespace.
      await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${userId}), hashtext('hbg-sync-core-memory'))`);
      const rows = await tx.select().from(hbgSyncRecords).where(and(
        eq(hbgSyncRecords.userId, userId),
        eq(hbgSyncRecords.namespace, "core-memory"),
      )).for("update").limit(1);
      const existing = rows[0];

      if (!existing) {
        const [created] = await tx.insert(hbgSyncRecords).values({
          userId,
          namespace: "core-memory",
          payload: incoming as unknown as Record<string, unknown>,
          revision: 1,
        }).returning();
        return created;
      }

      const current = parseHBGMemorySyncEnvelope(existing.payload);
      if (!current) throw new Error("Stored HBG memory sync payload is invalid.");
      const merged = mergeHBGMemorySyncEnvelopes(current, incoming);
      if (sameHBGMemorySyncEnvelope(current, merged)) return existing;

      const [updated] = await tx.update(hbgSyncRecords).set({
        payload: merged as unknown as Record<string, unknown>,
        revision: existing.revision + 1,
        updatedAt: new Date(),
      }).where(and(
        eq(hbgSyncRecords.userId, userId),
        eq(hbgSyncRecords.namespace, "core-memory"),
      )).returning();
      return updated;
    });

    const payload = parseHBGMemorySyncEnvelope(record.payload);
    if (!payload) throw new Error("Merged HBG memory sync payload failed validation.");
    res.json({
      success: true,
      namespace: "core-memory",
      record: { payload, revision: record.revision, updatedAt: record.updatedAt.toISOString() },
    });
  } catch (error) {
    unavailable(res, req, error);
  }
});

export default router;
