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
    const { eq } = await import("drizzle-orm");
    const {
      hashSecret,
      permissionsFor,
      revokeSession,
      revokeDevelopmentSession,
    } = await import("./hbgAuth.ts");
    const {
      assertPermissionGrant,
      withPermissionGrant,
      createPermissionGrant,
      PermissionGrantError,
      revokePermissionGrant,
    } = await import("./permissionGrants.ts");

    const username = "permission_grant_test_" + randomUUID().replaceAll("-", "");
    const [owner] = await db
      .insert(hbgUsers)
      .values({ username, role: "owner" })
      .returning();
    assert.ok(owner);

    const sessionToken = "session-" + randomUUID();
    const developmentToken = "development-" + randomUUID();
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
        ttlMs: 1_000,
      });
      await new Promise((resolve) => setTimeout(resolve, 1_100));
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

      const secondSessionToken = "session-" + randomUUID();
      const secondDevelopmentToken = "development-" + randomUUID();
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

      // Use a fresh session: the preceding cases deliberately revoked the original session.
      const lockedSessionTokenHash = hashSecret(randomUUID());
      const lockedDevelopmentTokenHash = hashSecret(randomUUID());
      await db.insert(hbgSessions).values({
        tokenHash: lockedSessionTokenHash,
        userId: owner.id,
        expiresAt: sessionExpiresAt,
      });
      await db.insert(hbgDevelopmentSessions).values({
        tokenHash: lockedDevelopmentTokenHash,
        userId: owner.id,
        purpose: "concurrent grant revocation serialization test",
        expiresAt: sessionExpiresAt,
      });
      const lockedContext = {
        ...context,
        sessionTokenHash: lockedSessionTokenHash,
        developmentSessionTokenHash: lockedDevelopmentTokenHash,
      };

      // A revoke cannot pass an in-flight filesystem operation that holds the grant row lock.
      const lockedResourcePath = "artifacts/universo-hbg/src/modules/locked-grant-test.ts";
      const lockedGrant = await createPermissionGrant(lockedContext, {
        permission: "universe.code.modify",
        resourcePath: lockedResourcePath,
        reason: "OWNER-approved concurrent revoke serialization test",
        ttlMs: 60_000,
      });
      let releaseOperation;
      let markOperationStarted;
      const operationGate = new Promise((resolve) => { releaseOperation = resolve; });
      const operationStarted = new Promise((resolve) => { markOperationStarted = resolve; });
      let revokeCompleted = false;
      const protectedOperation = withPermissionGrant(
        lockedContext,
        lockedResourcePath,
        async () => {
          markOperationStarted();
          await operationGate;
          return "operation-completed";
        },
      );
      try {
        await operationStarted;
        const revokeInFlight = revokePermissionGrant(lockedContext, lockedGrant.id).then((value) => {
          revokeCompleted = true;
          return value;
        });
        await new Promise((resolve) => setTimeout(resolve, 40));
        assert.equal(revokeCompleted, false, "revocation must wait for the in-flight grant lease");
        releaseOperation();
        assert.equal(await protectedOperation, "operation-completed");
        const serializedRevoke = await revokeInFlight;
        assert.equal(serializedRevoke.id, lockedGrant.id);
        assert.ok(serializedRevoke.revokedAt);
      } finally {
        releaseOperation();
      }

      await assert.rejects(
        withPermissionGrant(lockedContext, lockedResourcePath, async () => "must-not-run"),
        (error) => error instanceof PermissionGrantError && error.code === "PERMISSION_GRANT_REQUIRED",
      );

      const auditRows = await db
        .select({ action: hbgAuditEvents.action, resource: hbgAuditEvents.resource })
        .from(hbgAuditEvents)
        .where(eq(hbgAuditEvents.actorUserId, owner.id));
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
