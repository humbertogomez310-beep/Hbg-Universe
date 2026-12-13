import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { rm } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import toolsRouter from "./tools.ts";

const protectedRoutes = [
  ["/tools/fs/list", "universe.code.inspect"],
  ["/tools/fs/read", "universe.code.inspect"],
  ["/tools/fs/write", "terminador.manage"],
  ["/tools/fs/delete", "terminador.manage"],
  ["/tools/run", "universe.command.execute"],
];

function invokeGuard(guard, request = {}) {
  const response = {
    statusCode: 200,
    body: undefined,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
  let nextCalled = false;
  guard(
    {
      hbgAuthUnavailable: false,
      log: { error() {} },
      ...request,
    },
    response,
    () => {
      nextCalled = true;
    },
  );
  return { ...response, nextCalled };
}

test("Code Tools mounts every filesystem and command route behind a development-permission guard", () => {
  for (const [routePath] of protectedRoutes) {
    const layer = (toolsRouter.stack ?? []).find(
      (candidate) => candidate.route?.path === routePath,
    );

    assert.ok(layer, `Expected ${routePath} to be mounted`);
    assert.equal(layer.route.methods.post, true, `${routePath} must use POST`);
    assert.equal(
      layer.route.stack.length,
      2,
      `${routePath} must have a permission guard and a route handler`,
    );
    assert.equal(typeof layer.route.stack[0].handle, "function");
    assert.equal(typeof layer.route.stack[1].handle, "function");
  }
});

test("Code Tools guards fail closed and require the exact OWNER development permission per route", () => {
  for (const [routePath, permission] of protectedRoutes) {
    const layer = (toolsRouter.stack ?? []).find(
      (candidate) => candidate.route?.path === routePath,
    );
    assert.ok(layer, `Expected ${routePath} to be mounted`);
    const guard = layer.route.stack[0].handle;

    const unavailable = invokeGuard(guard, { hbgAuthUnavailable: true });
    assert.equal(unavailable.statusCode, 503, routePath);
    assert.equal(unavailable.body.code, "AUTH_UNAVAILABLE", routePath);
    assert.equal(unavailable.nextCalled, false, routePath);

    const anonymous = invokeGuard(guard);
    assert.equal(anonymous.statusCode, 401, routePath);
    assert.equal(anonymous.body.code, "AUTH_REQUIRED", routePath);
    assert.equal(anonymous.nextCalled, false, routePath);

    const nonOwner = invokeGuard(guard, {
      hbgAuth: { role: "user", isDevelopment: true, permissions: new Set([permission]) },
    });
    assert.equal(nonOwner.statusCode, 403, routePath);
    assert.equal(nonOwner.nextCalled, false, routePath);

    const nonDevelopment = invokeGuard(guard, {
      hbgAuth: { role: "owner", isDevelopment: false, permissions: new Set([permission]) },
    });
    assert.equal(nonDevelopment.statusCode, 403, routePath);
    assert.equal(nonDevelopment.nextCalled, false, routePath);

    const missingPermission = invokeGuard(guard, {
      hbgAuth: { role: "owner", isDevelopment: true, permissions: new Set() },
    });
    assert.equal(missingPermission.statusCode, 403, routePath);
    assert.equal(missingPermission.body.code, "FORBIDDEN", routePath);
    assert.equal(missingPermission.nextCalled, false, routePath);

    const authorized = invokeGuard(guard, {
      hbgAuth: { role: "owner", isDevelopment: true, permissions: new Set([permission]) },
    });
    assert.equal(authorized.statusCode, 200, routePath);
    assert.equal(authorized.nextCalled, true, routePath);
  }
});


test(
  "HBG-16 E2E: OWNER development session, exact path grant, Code Tools write/read/revoke/delete over HTTP",
  { skip: !process.env.DATABASE_URL },
  async () => {
    const [
      { default: app },
      { db, hbgUsers, pool },
      {
        createSession,
        createDevelopmentSession,
        hashSecret,
        permissionsFor,
        revokeSession,
        revokeDevelopmentSession,
      },
      { createPermissionGrant, revokePermissionGrant },
    ] = await Promise.all([
      import("../app.ts"),
      import("@workspace/db"),
      import("../lib/hbgAuth.ts"),
      import("../lib/permissionGrants.ts"),
    ]);

    const username = `code_tools_e2e_${randomUUID().replaceAll("-", "")}`;
    const [owner] = await db
      .insert(hbgUsers)
      .values({ username, role: "owner" })
      .returning();
    assert.ok(owner);

    let sessionToken;
    let developmentToken;
    let server;
    const resourcePath = `.code-tools-e2e-${randomUUID()}.txt`;
    const absolutePath = path.resolve(process.cwd(), "../..", resourcePath);

    try {
      sessionToken = await createSession(owner.id);
      const developmentSession = await createDevelopmentSession(
        owner.id,
        "HBG-16 Code Tools HTTP integration test",
      );
      developmentToken = developmentSession.token;
      const context = {
        user: owner,
        role: "owner",
        permissions: permissionsFor(owner),
        isDevelopment: true,
        sessionTokenHash: hashSecret(sessionToken),
        sessionExpiresAt: new Date(Date.now() + 60 * 60 * 1000),
        developmentSessionTokenHash: hashSecret(developmentToken),
        developmentSessionExpiresAt: developmentSession.expiresAt,
      };

      await createPermissionGrant(context, {
        permission: "universe.code.modify",
        resourcePath,
        reason: "HBG-16 OWNER-approved HTTP write/delete integration test",
        ttlMs: 60_000,
      });

      server = app.listen(0, "127.0.0.1");
      await once(server, "listening");
      const address = server.address();
      assert.ok(address && typeof address === "object");
      const baseUrl = `http://127.0.0.1:${address.port}`;
      const headers = {
        Cookie: `hbg_session=${sessionToken}; hbg_development_session=${developmentToken}`,
        "Content-Type": "application/json",
      };

      const writeResponse = await fetch(`${baseUrl}/api/tools/fs/write`, {
        method: "POST",
        headers,
        body: JSON.stringify({ path: resourcePath, content: "OWNER-authorized content" }),
      });
      assert.equal(writeResponse.status, 200);
      assert.equal((await writeResponse.json()).success, true);

      const readResponse = await fetch(`${baseUrl}/api/tools/fs/read`, {
        method: "POST",
        headers,
        body: JSON.stringify({ path: resourcePath }),
      });
      assert.equal(readResponse.status, 200);
      assert.equal((await readResponse.json()).file.content, "OWNER-authorized content");

      const grant = await createPermissionGrant(context, {
        permission: "universe.code.modify",
        resourcePath: `${resourcePath}.other`,
        reason: "HBG-16 separate-path denial fixture",
        ttlMs: 60_000,
      });
      await revokePermissionGrant(context, grant.id);

      const [activeGrant] = await db
        .select()
        .from((await import("@workspace/db")).hbgPermissionGrants)
        .where((await import("drizzle-orm")).eq(
          (await import("@workspace/db")).hbgPermissionGrants.resourcePath,
          resourcePath,
        ))
        .limit(1);
      assert.ok(activeGrant);

      await revokePermissionGrant(context, activeGrant.id);
      const deniedDelete = await fetch(`${baseUrl}/api/tools/fs/delete`, {
        method: "POST",
        headers,
        body: JSON.stringify({ path: resourcePath }),
      });
      assert.equal(deniedDelete.status, 403);
      assert.equal((await deniedDelete.json()).code, "PERMISSION_GRANT_REQUIRED");

      const replacementGrant = await createPermissionGrant(context, {
        permission: "universe.code.modify",
        resourcePath,
        reason: "HBG-16 OWNER-approved delete after revoked grant",
        ttlMs: 60_000,
      });
      assert.ok(replacementGrant.id);

      const deleteResponse = await fetch(`${baseUrl}/api/tools/fs/delete`, {
        method: "POST",
        headers,
        body: JSON.stringify({ path: resourcePath }),
      });
      assert.equal(deleteResponse.status, 200);
      assert.equal((await deleteResponse.json()).success, true);
      await assert.rejects(rm(absolutePath, { force: false }).then(() => {
        throw new Error("Expected Code Tools delete to remove the fixture");
      }), /ENOENT|Expected Code Tools delete/);
    } finally {
      if (server) {
        await new Promise((resolve, reject) => {
          server.close((error) => error ? reject(error) : resolve());
        });
      }
      await rm(absolutePath, { force: true });
      await revokeSession(sessionToken);
      await revokeDevelopmentSession(developmentToken);
      await db.delete(hbgUsers).where((await import("drizzle-orm")).eq(hbgUsers.id, owner.id));
      await pool.end();
    }
  },
);
