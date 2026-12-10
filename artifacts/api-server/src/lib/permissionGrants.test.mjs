import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";

test(
  "OWNER permission grants are temporary, revocable, session-bound, audited and exact-path scoped",
  { skip: !process.env.DATABASE_URL },
  async () => {
    const {
      db,
      hbgAuditEvents,
      hbgDevelopmentSessions,
      hbgPermissionGrants,
      hbgSessions,
      hbgUsers,
      pool,
    } = await import("@workspace/db");
    const { eq, and } = await import("drizzle-orm");
    const {
      hashSecret,
      permissionsFor,
      revokeSession,
      revokeDevelopmentSession,
    } = await import("./hbgAuth.ts");
    const {
      assertPermissionGrant,
      createPermissionGrant,
      PermissionGrantError,
      revokePermissionGrant,
    } = await import("./permissionGrants.ts");

    const username = \`permission_grant_test_\${randomUUID().replaceAll("-", "")}\`;
    const [owner] = await db
      .insert(hbgUsers)
      .values({ username, role: "owner" })
      .returning();
    assert.ok(owner);

    const sessionToken = \`session-\${randomUUID()}\`;
    const developmentToken = \`development-\${randomUUID()}\`;
    const sessionTokenHash = hashSecret(sessionToken);
    const developmentSessionTokenHash = hashSecret(developmentToken);
    const sessionExpiresAt = new Date(Date.now() + 60 * 60 * 1000);
    const context = {
      user: owner,
      role: "owner",
      permissions: permissionsFor(owner),
      isDevelopment: true,
      sessionTokenHash,
      sessionExpiresAt,
      developmentSessionTokenHash,
      developmentSessionExpiresAt: sessionExpiresAt,
    };

    try {
      await db.insert(hbgSessions).values({
        tokenHash: sessionTokenHash,
        userId: owner.id,
        expiresAt: sessionExpiresAt,
      });
      await db.insert(hbgDevelopmentSessions).values({
        tokenHash: developmentSessionTokenHash,
        userId: owner.id,
        purpose: "permission grant integration test",
        expiresAt: sessionExpiresAt,
      });

      assert.equal(context.permissions.has("universe.code.modify"), false);
      assert.equal(context.permissions.has("terminador.manage"), true);

      const resourcePath = "artifacts/universo-hbg/src/modules/vibra.tsx";
      const grant = await createPermissionGrant(context, {
        permission: "universe.code.modify",
        resourcePath,
        reason: "OWNER-approved exact-path integration test",
        ttlMs: 60_000,
      });
      assert.equal(grant.permission, "universe.code.modify");
      assert.equal(grant.resourcePath, resourcePath);
      assert.equal(grant.revokedAt, null);
      assert.ok(Date.parse(grant.expiresAt) > Date.now());

      await assertPermissionGrant(context, resourcePath);
      await assert.rejects(
        assertPermissionGrant(context, "artifacts/universo-hbg/src/modules/vibra.tsx/child"),
        (error) => error instanceof PermissionGrantError && error.code === "PERMISSION_GRANT_REQUIRED",
      );
      await assert.rejects(
        assertPermissionGrant(context, "artifacts/universo-hbg/src/modules/vibra.ts"),
        (error) => error instanceof PermissionGrantError && error.code === "PERMISSION_GRANT_REQUIRED",
      );

      await assert.rejects(
        createPermissionGrant(context, {
          permission: "universe.code.modify",
          resourcePath: "../secrets.env",
          reason: "Must reject traversal path",
        }),
        (error) => error instanceof PermissionGrantError && error.code === "INVALID_RESOURCE_PATH",
      );
      await assert.rejects(
        createPermissionGrant(context, {
          permission: "universe.code.modify",
          resourcePath,
          reason: "bad",
        }),
        (error) => error instanceof PermissionGrantError && error.code === "INVALID_REASON",
      );
      await assert.rejects(
        createPermissionGrant(context, {
          permission: "universe.code.modify",
          resourcePath,
          reason: "OWNER test with excessive lifetime",
          ttlMs: 16 * 60 * 1000,
        }),
        (error) => error instanceof PermissionGrantError && error.code === "INVALID_TTL",
      );

      const revoked = await revokePermissionGrant(context, grant.id);
      assert.equal(revoked.id, grant.id);
      assert.ok(revoked.revokedAt);
      await assert.rejects(
        assertPermissionGrant(context, resourcePath),
        (error) => error instanceof PermissionGrantError && error.code === "PERMISSION_GRANT_REQUIRED",
      );
      await assert.rejects(
        revokePermissionGrant(context, grant.id),
        (error) => error instanceof PermissionGrantError && error.code === "GRANT_NOT_AVAILABLE",
      );

      const expiringGrant = await createPermissionGrant(context, {
        permission: "universe.code.modify",
        resourcePath: "artifacts/universo-hbg/src/modules/musicDirector.ts",
        reason: "OWNER-approved expiry integration test",
        ttlMs: 60_000,
      });
      const expiredAt = new Date(Date.now() - 1_000);
      await db
        .update(hbgPermissionGrants)
        .set({ expiresAt: expiredAt })
        .where(eq(hbgPermissionGrants.id, expiringGrant.id));
      await assert.rejects(
        assertPermissionGrant(context, expiringGrant.resourcePath),
        (error) => error instanceof PermissionGrantError && error.code === "PERMISSION_GRANT_REQUIRED",
      );
      await assert.rejects(
        revokePermissionGrant(context, expiringGrant.id),
        (error) => error instanceof PermissionGrantError && error.code === "GRANT_NOT_AVAILABLE",
      );

      const developmentBoundGrant = await createPermissionGrant(context, {
        permission: "universe.code.modify",
        resourcePath: "artifacts/universo-hbg/src/modules/moodEngine.ts",
        reason: "OWNER-approved development-session binding test",
        ttlMs: 60_000,
      });
      await revokeDevelopmentSession(developmentToken);
      await assert.rejects(
        assertPermissionGrant(context, developmentBoundGrant.resourcePath),
        (error) => error instanceof PermissionGrantError && error.code === "SESSION_INVALID",
      );

      const secondSessionToken = \`session-\${randomUUID()}\`;
      const secondDevelopmentToken = \`development-\${randomUUID()}\`;
      const secondSessionHash = hashSecret(secondSessionToken);
      const secondDevelopmentHash = hashSecret(secondDevelopmentToken);
      await db.insert(hbgSessions).values({
        tokenHash: secondSessionHash,
        userId: owner.id,
        expiresAt: sessionExpiresAt,
      });
      await db.insert(hbgDevelopmentSessions).values({
        tokenHash: secondDevelopmentHash,
        userId: owner.id,
        purpose: "permission grant session revocation test",
        expiresAt: sessionExpiresAt,
      });
      const secondContext = {
        ...context,
        sessionTokenHash: secondSessionHash,
        developmentSessionTokenHash: secondDevelopmentHash,
      };
      const sessionBoundGrant = await createPermissionGrant(secondContext, {
        permission: "universe.code.modify",
        resourcePath: "artifacts/universo-hbg/src/modules/autoDjAnalysisScheduler.ts",
        reason: "OWNER-approved session revocation test",
        ttlMs: 60_000,
      });
      await revokeSession(secondSessionToken);
      await assert.rejects(
        assertPermissionGrant(secondContext, sessionBoundGrant.resourcePath),
        (error) => error instanceof PermissionGrantError && error.code === "SESSION_INVALID",
      );

      const ownerWithoutDevelopment = { ...context, isDevelopment: false };
      await assert.rejects(
        createPermissionGrant(ownerWithoutDevelopment, {
          permission: "universe.code.modify",
          resourcePath,
          reason: "Must require development session",
        }),
        (error) => error instanceof PermissionGrantError && error.code === "DEVELOPMENT_SESSION_REQUIRED",
      );

      const userContext = {
        ...context,
        role: "user",
        user: { ...owner, role: "user" },
      };
      await assert.rejects(
        createPermissionGrant(userContext, {
          permission: "universe.code.modify",
          resourcePath,
          reason: "Must reject non-OWNER",
        }),
        (error) => error instanceof PermissionGrantError && error.code === "OWNER_REQUIRED",
      );

      const auditRows = await db
        .select({ action: hbgAuditEvents.action, resource: hbgAuditEvents.resource })
        .from(hbgAuditEvents)
        .where(
          and(
            eq(hbgAuditEvents.actorUserId, owner.id),
          ),
        );
      const auditActions = new Set(auditRows.map((row) => row.action));
      assert.equal(auditActions.has("authority.permission_grant.created"), true);
      assert.equal(auditActions.has("authority.permission_grant.revoked"), true);
      assert.equal(auditRows.some((row) => row.resource === resourcePath), true);
    } finally {
      await db.delete(hbgPermissionGrants).where(eq(hbgPermissionGrants.ownerUserId, owner.id));
      await db.delete(hbgDevelopmentSessions).where(eq(hbgDevelopmentSessions.userId, owner.id));
      await db.delete(hbgSessions).where(eq(hbgSessions.userId, owner.id));
      await db.delete(hbgUsers).where(eq(hbgUsers.id, owner.id));
      await pool.end();
    }
  },
);
