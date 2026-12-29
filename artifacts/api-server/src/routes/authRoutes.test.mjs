import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import test from "node:test";

test(
  "HBG Authority auth routes enforce server-derived roles and revoke rotated sessions",
  { skip: !process.env.DATABASE_URL },
  async () => {
    const [
      { default: app },
      { and, eq, inArray },
      { db, hbgAuditEvents, hbgDevelopmentSessions, hbgSessions, hbgUsers, pool },
      { hashSecret, revokeDevelopmentSession },
    ] = await Promise.all([
      import("../app.ts"),
      import("drizzle-orm"),
      import("@workspace/db"),
      import("../lib/hbgAuth.ts"),
    ]);

    const suffix = randomUUID().replaceAll("-", "");
    const ownerUsername = "auth_route_owner_" + suffix;
    const userUsername = "auth_route_user_" + suffix;
    const ownerCredential = "owner-route-fixture-" + suffix;
    const userCredential = "user-route-fixture-" + suffix;
    const [owner, user] = await db
      .insert(hbgUsers)
      .values([
        { username: ownerUsername, role: "owner", credentialHash: hashSecret(ownerCredential) },
        { username: userUsername, role: "user", credentialHash: hashSecret(userCredential) },
      ])
      .returning();

    assert.ok(owner);
    assert.ok(user);

    let server;
    let ownerSessionToken;
    let ownerRotatedSessionToken;
    let userSessionToken;
    let developmentSessionToken;

    const extractCookie = (headers, cookieName, requireNonEmpty = false) => {
      const cookieHeaders =
        typeof headers.getSetCookie === "function"
          ? headers.getSetCookie()
          : [headers.get("set-cookie") ?? ""];
      const expression = new RegExp("^" + cookieName + "=([^;]*)");
      let found;
      for (const cookieHeader of cookieHeaders) {
        const match = expression.exec(cookieHeader);
        if (match && (!requireNonEmpty || match[1])) found = match[1];
      }
      return found;
    };

    const request = async (baseUrl, method, path, body, cookie) => {
      const headers = { "Content-Type": "application/json" };
      if (cookie) headers.Cookie = cookie;
      return fetch(baseUrl + path, {
        method,
        headers,
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
    };

    try {
      server = app.listen(0, "127.0.0.1");
      await once(server, "listening");
      const address = server.address();
      assert.ok(address && typeof address === "object");
      const baseUrl = "http://127.0.0.1:" + address.port;

      const forgedLogin = await request(
        baseUrl,
        "POST",
        "/api/auth/login",
        { username: ownerUsername, credential: ownerCredential, role: "owner" },
      );
      assert.equal(forgedLogin.status, 400);
      assert.equal(extractCookie(forgedLogin.headers, "hbg_session"), undefined);

      const ownerLogin = await request(
        baseUrl,
        "POST",
        "/api/auth/login",
        { username: ownerUsername, credential: ownerCredential },
      );
      assert.equal(ownerLogin.status, 200);
      assert.equal((await ownerLogin.json()).success, true);
      ownerSessionToken = extractCookie(ownerLogin.headers, "hbg_session", true);
      assert.ok(ownerSessionToken);
      const ownerSetCookie = (typeof ownerLogin.headers.getSetCookie === "function"
        ? ownerLogin.headers.getSetCookie()
        : [ownerLogin.headers.get("set-cookie") ?? ""]).join("; ");
      assert.match(ownerSetCookie, /HttpOnly/i);
      assert.match(ownerSetCookie, /SameSite=Lax/i);
      if (process.env.NODE_ENV === "production") assert.match(ownerSetCookie, /Secure/i);

      const userLogin = await request(
        baseUrl,
        "POST",
        "/api/auth/login",
        { username: userUsername, credential: userCredential },
      );
      assert.equal(userLogin.status, 200);
      userSessionToken = extractCookie(userLogin.headers, "hbg_session", true);
      assert.ok(userSessionToken);

      const ownerCookie = "hbg_session=" + ownerSessionToken;
      const userCookie = "hbg_session=" + userSessionToken;
      const ownerMe = await request(baseUrl, "GET", "/api/auth/me", undefined, ownerCookie);
      const ownerIdentity = await ownerMe.json();
      assert.equal(ownerIdentity.authenticated, true);
      assert.equal(ownerIdentity.user.role, "owner");
      assert.ok(ownerIdentity.permissions.includes("terminador.manage"));
      assert.equal(ownerIdentity.permissions.includes("universe.code.modify"), false);

      const userMe = await request(baseUrl, "GET", "/api/auth/me", undefined, userCookie);
      const userIdentity = await userMe.json();
      assert.equal(userIdentity.authenticated, true);
      assert.equal(userIdentity.user.role, "user");
      assert.ok(userIdentity.permissions.includes("core.action.execute"));
      assert.equal(userIdentity.permissions.includes("terminador.manage"), false);

      const userDevelopmentStart = await request(
        baseUrl,
        "POST",
        "/api/auth/development/start",
        { purpose: "integration test user" },
        userCookie,
      );
      assert.equal(userDevelopmentStart.status, 403);

      const forgedDevelopmentStart = await request(
        baseUrl,
        "POST",
        "/api/auth/development/start",
        { purpose: "integration test owner", permissions: ["universe.code.modify"] },
        ownerCookie,
      );
      assert.equal(forgedDevelopmentStart.status, 400);

      const ownerDevelopmentStart = await request(
        baseUrl,
        "POST",
        "/api/auth/development/start",
        { purpose: "HBG Authority T2 auth route integration test" },
        ownerCookie,
      );
      assert.equal(ownerDevelopmentStart.status, 200);
      developmentSessionToken = extractCookie(
        ownerDevelopmentStart.headers,
        "hbg_development_session",
        true,
      );
      assert.ok(developmentSessionToken);
      const developmentCookie = ownerCookie + "; hbg_development_session=" + developmentSessionToken;

      const developmentMe = await request(
        baseUrl,
        "GET",
        "/api/auth/me",
        undefined,
        developmentCookie,
      );
      const developmentIdentity = await developmentMe.json();
      assert.equal(developmentIdentity.isDevelopment, true);
      assert.ok(developmentIdentity.developmentSessionExpiresAt);

      const developmentEnd = await request(
        baseUrl,
        "POST",
        "/api/auth/development/end",
        {},
        developmentCookie,
      );
      assert.equal(developmentEnd.status, 200);
      assert.equal((await developmentEnd.json()).success, true);
      ownerRotatedSessionToken = extractCookie(
        developmentEnd.headers,
        "hbg_session",
        true,
      );
      assert.ok(ownerRotatedSessionToken);
      assert.notEqual(ownerRotatedSessionToken, ownerSessionToken);

      const oldSessionRows = await db
        .select({ tokenHash: hbgSessions.tokenHash })
        .from(hbgSessions)
        .where(eq(hbgSessions.tokenHash, hashSecret(ownerSessionToken)));
      assert.equal(oldSessionRows.length, 0, "development end must revoke the previous auth session");

      const endedDevelopmentRows = await db
        .select({ endedAt: hbgDevelopmentSessions.endedAt })
        .from(hbgDevelopmentSessions)
        .where(eq(hbgDevelopmentSessions.tokenHash, hashSecret(developmentSessionToken)));
      assert.equal(endedDevelopmentRows.length, 1);
      assert.ok(endedDevelopmentRows[0].endedAt);

      const rotatedCookie = "hbg_session=" + ownerRotatedSessionToken;
      const afterDevelopmentEnd = await request(
        baseUrl,
        "GET",
        "/api/auth/me",
        undefined,
        rotatedCookie,
      );
      assert.equal((await afterDevelopmentEnd.json()).isDevelopment, false);

      const ownerLogout = await request(
        baseUrl,
        "POST",
        "/api/auth/logout",
        {},
        rotatedCookie,
      );
      assert.equal(ownerLogout.status, 200);
      assert.equal((await ownerLogout.json()).success, true);
      const afterLogout = await request(
        baseUrl,
        "GET",
        "/api/auth/me",
        undefined,
        rotatedCookie,
      );
      assert.equal((await afterLogout.json()).authenticated, false);

      const userLogout = await request(baseUrl, "POST", "/api/auth/logout", {}, userCookie);
      assert.equal(userLogout.status, 200);

      const auditRows = await db
        .select({ action: hbgAuditEvents.action, result: hbgAuditEvents.result })
        .from(hbgAuditEvents)
        .where(inArray(hbgAuditEvents.actorUserId, [owner.id, user.id]));
      const ownerActions = new Set(
        auditRows.filter((row) => row.result === "success").map((row) => row.action),
      );
      assert.ok(ownerActions.has("auth.login"));
      assert.ok(ownerActions.has("development.start"));
      assert.ok(ownerActions.has("development.end"));
      assert.ok(ownerActions.has("auth.logout"));
    } finally {
      if (developmentSessionToken) {
        await revokeDevelopmentSession(developmentSessionToken).catch(() => undefined);
      }
      if (server) {
        await new Promise((resolve, reject) => {
          server.close((error) => (error ? reject(error) : resolve()));
        });
      }
      await db
        .delete(hbgDevelopmentSessions)
        .where(inArray(hbgDevelopmentSessions.userId, [owner.id, user.id]));
      await db
        .delete(hbgSessions)
        .where(inArray(hbgSessions.userId, [owner.id, user.id]));
      await db
        .delete(hbgUsers)
        .where(inArray(hbgUsers.id, [owner.id, user.id]));
      await pool.end();
    }
  },
);
