import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";

test("HBG Authority grants, checks, expires and revokes VIBRA PRO entitlements using live sessions",
  { skip: !process.env.DATABASE_URL },
  async () => {
    const { and, eq } = await import("drizzle-orm");
    const { db, hbgDevelopmentSessions, hbgEntitlements, hbgSessions, hbgUsers, pool } = await import("@workspace/db");
    const { checkEntitlement, createEntitlement, EntitlementError, revokeEntitlement, VIBRA_PARTY_MODE_PRO } = await import("./entitlements.ts");
    const { hashSecret } = await import("./hbgAuth.ts");
    const suffix = randomUUID().replaceAll("-", "");
    const [owner] = await db.insert(hbgUsers).values({ username: "ent_owner_" + suffix, role: "owner", active: true }).returning();
    const [user] = await db.insert(hbgUsers).values({ username: "ent_user_" + suffix, role: "user", active: true }).returning();
    assert.ok(owner); assert.ok(user);
    const ownerHash = hashSecret("owner-" + randomUUID());
    const devHash = hashSecret("dev-" + randomUUID());
    const userHash = hashSecret("user-" + randomUUID());
    const now = Date.now();
    await db.insert(hbgSessions).values([
      { tokenHash: ownerHash, userId: owner.id, expiresAt: new Date(now + 600000) },
      { tokenHash: userHash, userId: user.id, expiresAt: new Date(now + 600000) },
    ]);
    await db.insert(hbgDevelopmentSessions).values({
      tokenHash: devHash, userId: owner.id, purpose: "entitlement lifecycle test",
      expiresAt: new Date(now + 600000),
    });
    const ownerContext = {
      user: owner, role: "owner", permissions: new Set(["terminador.manage"]),
      isDevelopment: true, sessionTokenHash: ownerHash, sessionExpiresAt: new Date(now + 600000),
      developmentSessionTokenHash: devHash, developmentSessionExpiresAt: new Date(now + 600000),
    };
    const userContext = {
      user, role: "user", permissions: new Set(["universe.read"]),
      isDevelopment: false, sessionTokenHash: userHash, sessionExpiresAt: new Date(now + 600000),
    };
    try {
      assert.deepEqual(await checkEntitlement(userContext, VIBRA_PARTY_MODE_PRO), { granted: false });
      const grant = await createEntitlement(ownerContext, {
        userId: user.id, capability: VIBRA_PARTY_MODE_PRO,
        reason: "Prueba de concesión explícita",
        expiresAt: new Date(Date.now() + 300000).toISOString(),
      });
      assert.equal(grant.userId, user.id);
      assert.equal((await checkEntitlement(userContext, VIBRA_PARTY_MODE_PRO)).granted, true);
      await db.update(hbgEntitlements).set({ expiresAt: new Date(Date.now() - 1000) }).where(eq(hbgEntitlements.id, grant.id));
      assert.deepEqual(await checkEntitlement(userContext, VIBRA_PARTY_MODE_PRO), { granted: false });
      const second = await createEntitlement(ownerContext, {
        userId: user.id, capability: VIBRA_PARTY_MODE_PRO,
        reason: "Prueba de revocación explícita",
        expiresAt: new Date(Date.now() + 300000).toISOString(),
      });
      assert.ok((await revokeEntitlement(ownerContext, second.id)).revokedAt);
      assert.deepEqual(await checkEntitlement(userContext, VIBRA_PARTY_MODE_PRO), { granted: false });
      await assert.rejects(createEntitlement(userContext, {
        userId: user.id, capability: VIBRA_PARTY_MODE_PRO,
        reason: "Intento no autorizado",
        expiresAt: new Date(Date.now() + 300000).toISOString(),
      }), (error) => error instanceof EntitlementError && error.status === 403);
      await assert.rejects(checkEntitlement({ ...userContext, sessionTokenHash: "invalid-session-hash" }, VIBRA_PARTY_MODE_PRO),
        (error) => error instanceof EntitlementError && error.status === 401);
    } finally {
      await db.delete(hbgEntitlements).where(eq(hbgEntitlements.userId, user.id));
      await db.delete(hbgDevelopmentSessions).where(eq(hbgDevelopmentSessions.userId, owner.id));
      await db.delete(hbgSessions).where(eq(hbgSessions.userId, owner.id));
      await db.delete(hbgSessions).where(eq(hbgSessions.userId, user.id));
      await db.delete(hbgUsers).where(eq(hbgUsers.id, user.id));
      await db.delete(hbgUsers).where(and(eq(hbgUsers.id, owner.id)));
      await pool.end();
    }
  });
