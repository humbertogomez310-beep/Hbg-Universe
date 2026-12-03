import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { once } from "node:events";

test("HBG Authority grants, checks, expires and revokes VIBRA PRO entitlements using live sessions",
  { skip: !process.env.DATABASE_URL },
  async () => {
    const { and, eq } = await import("drizzle-orm");
    const { db, hbgDevelopmentSessions, hbgEntitlements, hbgSessions, hbgUsers, pool } = await import("@workspace/db");
    const { checkEntitlement, createEntitlement, EntitlementError, revokeEntitlement, VIBRA_PARTY_MODE_PRO } = await import("./entitlements.ts");
    const { hashSecret } = await import("./hbgAuth.ts");
    const app = (await import("../app.ts")).default;
    const suffix = randomUUID().replaceAll("-", "");
    const [owner] = await db.insert(hbgUsers).values({ username: "ent_owner_" + suffix, role: "owner", active: true }).returning();
    const [user] = await db.insert(hbgUsers).values({ username: "ent_user_" + suffix, role: "user", active: true }).returning();
    assert.ok(owner); assert.ok(user);
    const ownerSessionToken = "owner-" + randomUUID();
    const developmentToken = "dev-" + randomUUID();
    const ownerHash = hashSecret(ownerSessionToken);
    const devHash = hashSecret(developmentToken);
    const userSessionToken = "user-" + randomUUID();
    const userHash = hashSecret(userSessionToken);
    const expiredSessionHash = hashSecret("expired-" + randomUUID());
    const now = Date.now();
    await db.insert(hbgSessions).values([
      { tokenHash: ownerHash, userId: owner.id, expiresAt: new Date(now + 600000) },
      { tokenHash: userHash, userId: user.id, expiresAt: new Date(now + 600000) },
      { tokenHash: expiredSessionHash, userId: user.id, expiresAt: new Date(now - 1000) },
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
    const server = app.listen(0, "127.0.0.1");
    await once(server, "listening");
    const address = server.address();
    assert.ok(address && typeof address === "object");
    const authorizeUrl = "http://127.0.0.1:" + address.port + "/api/vibra/party-mode/authorize";
    const ownerCookie = "hbg_session=" + ownerSessionToken + "; hbg_development_session=" + developmentToken;
    try {
      const eligibleUsers = await fetch("http://127.0.0.1:" + address.port + "/api/authority/entitlements/users", {
        headers: { cookie: ownerCookie },
      });
      assert.equal(eligibleUsers.status, 200);
      const eligibleBody = await eligibleUsers.json();
      assert.ok(eligibleBody.users.some((entry) => entry.id === user.id));

      const adminGrant = await fetch("http://127.0.0.1:" + address.port + "/api/authority/entitlements", {
        method: "POST",
        headers: { cookie: ownerCookie, "content-type": "application/json" },
        body: JSON.stringify({
          userId: user.id,
          capability: VIBRA_PARTY_MODE_PRO,
          reason: "Prueba de endpoint OWNER",
          expiresAt: new Date(Date.now() + 60_000).toISOString(),
        }),
      });
      assert.equal(adminGrant.status, 201);
      const adminGrantBody = await adminGrant.json();
      const adminGrantId = adminGrantBody.entitlement.id;
      const adminRevoke = await fetch("http://127.0.0.1:" + address.port + "/api/authority/entitlements/" + adminGrantId, {
        method: "DELETE",
        headers: { cookie: ownerCookie },
      });
      assert.equal(adminRevoke.status, 200);
      const ownerList = await fetch("http://127.0.0.1:" + address.port + "/api/authority/entitlements", {
        headers: { cookie: ownerCookie },
      });
      assert.equal(ownerList.status, 200);
      assert.ok(Array.isArray((await ownerList.json()).entitlements));

      assert.deepEqual(await checkEntitlement(userContext, VIBRA_PARTY_MODE_PRO), { granted: false });
      const anonymous = await fetch(authorizeUrl, { method: "POST" });
      assert.equal(anonymous.status, 401);
      const forged = await fetch(authorizeUrl, {
        method: "POST",
        headers: { cookie: "hbg_session=" + userSessionToken, "content-type": "application/json" },
        body: JSON.stringify({ role: "owner", permissions: ["vibra.party_mode.pro"], authorized: true }),
      });
      assert.equal(forged.status, 400);
      const denied = await fetch(authorizeUrl, { method: "POST", headers: { cookie: "hbg_session=" + userSessionToken } });
      assert.equal(denied.status, 403);
      const grant = await createEntitlement(ownerContext, {
        userId: user.id, capability: VIBRA_PARTY_MODE_PRO,
        reason: "Prueba de concesión explícita",
        expiresAt: new Date(Date.now() + 2000).toISOString(),
      });
      assert.equal(grant.userId, user.id);
      assert.equal((await checkEntitlement(userContext, VIBRA_PARTY_MODE_PRO)).granted, true);
      const mine = await fetch("http://127.0.0.1:" + address.port + "/api/authority/entitlements/me", {
        headers: { cookie: "hbg_session=" + userSessionToken },
      });
      assert.equal(mine.status, 200);
      const mineBody = await mine.json();
      assert.ok(mineBody.entitlements.some((item) => item.capability === VIBRA_PARTY_MODE_PRO));
      const authorized = await fetch(authorizeUrl, { method: "POST", headers: { cookie: "hbg_session=" + userSessionToken } });
      assert.equal(authorized.status, 200);
      await new Promise((resolve) => setTimeout(resolve, 2100));
      assert.deepEqual(await checkEntitlement(userContext, VIBRA_PARTY_MODE_PRO), { granted: false });
      const expiredResponse = await fetch(authorizeUrl, { method: "POST", headers: { cookie: "hbg_session=" + userSessionToken } });
      assert.equal(expiredResponse.status, 403);
      const second = await createEntitlement(ownerContext, {
        userId: user.id, capability: VIBRA_PARTY_MODE_PRO,
        reason: "Prueba de revocación explícita",
        expiresAt: new Date(Date.now() + 300000).toISOString(),
      });
      assert.ok((await revokeEntitlement(ownerContext, second.id)).revokedAt);
      assert.deepEqual(await checkEntitlement(userContext, VIBRA_PARTY_MODE_PRO), { granted: false });
      const revokedResponse = await fetch(authorizeUrl, { method: "POST", headers: { cookie: "hbg_session=" + userSessionToken } });
      assert.equal(revokedResponse.status, 403);
      await assert.rejects(createEntitlement(userContext, {
        userId: user.id, capability: VIBRA_PARTY_MODE_PRO,
        reason: "Intento no autorizado",
        expiresAt: new Date(Date.now() + 300000).toISOString(),
      }), (error) => error instanceof EntitlementError && error.status === 403);
      await assert.rejects(checkEntitlement({ ...userContext, sessionTokenHash: "invalid-session-hash" }, VIBRA_PARTY_MODE_PRO),
        (error) => error instanceof EntitlementError && error.status === 401);
      await assert.rejects(checkEntitlement({ ...userContext, sessionTokenHash: expiredSessionHash }, VIBRA_PARTY_MODE_PRO),
        (error) => error instanceof EntitlementError && error.status === 401);
    } finally {
      await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
      await db.delete(hbgEntitlements).where(eq(hbgEntitlements.userId, user.id));
      await db.delete(hbgDevelopmentSessions).where(eq(hbgDevelopmentSessions.userId, owner.id));
      await db.delete(hbgSessions).where(eq(hbgSessions.userId, owner.id));
      await db.delete(hbgSessions).where(eq(hbgSessions.userId, user.id));
      await db.delete(hbgUsers).where(eq(hbgUsers.id, user.id));
      await db.delete(hbgUsers).where(and(eq(hbgUsers.id, owner.id)));
      await pool.end();
    }
  });
