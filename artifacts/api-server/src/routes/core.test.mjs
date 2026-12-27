import assert from "node:assert/strict";
import test from "node:test";
import coreRouter from "./core.ts";

test("HBG Core mounts the Mediator endpoint behind an authentication/permission middleware", () => {
  const route = (coreRouter.stack ?? []).find(
    (layer) => layer.route?.path === "/core/mediate",
  );
  assert.ok(route, "POST /core/mediate must be registered");
  assert.equal(route.route.methods.post, true);
  assert.equal(route.route.stack.length, 2, "the Authority guard must run before the Mediator handler");
});

async function invokeMediator(body, permissions, userId) {
  const route = (coreRouter.stack ?? []).find(
    (layer) => layer.route?.path === "/core/mediate",
  );
  assert.ok(route);
  const request = {
    body,
    hbgAuth: { user: { id: userId }, permissions: new Set(permissions) },
    log: { error() {} },
  };
  const response = {
    statusCode: 200,
    body: undefined,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(value) {
      this.body = value;
      return this;
    },
  };

  let authorized = false;
  route.route.stack[0].handle(request, response, () => {
    authorized = true;
  });
  if (authorized) await route.route.stack[1].handle(request, response);
  return response;
}

test("Mediator rejects malformed request envelopes before planning or execution", async () => {
  const response = await invokeMediator(
    { messages: [{ role: "user", content: "Hola" }], role: "owner" },
    ["core.action.execute"],
    "route-test-malformed",
  );
  assert.equal(response.statusCode, 400);
  assert.equal(response.body.code, "INVALID_REQUEST");
});

test("Mediator marks sensitive development intent as denied and never executes it", async () => {
  const response = await invokeMediator(
    { messages: [{ role: "user", content: "Modifica los permisos de Authority" }] },
    ["core.action.execute"],
    "route-test-sensitive",
  );
  assert.equal(response.statusCode, 200);
  assert.equal(response.body.plan.decision, "denied");
  assert.equal(response.body.plan.operation, "none");
  assert.equal(response.body.executed, false);
});

test("Mediator independently denies registry reads without the dedicated Authority permission", async () => {
  const response = await invokeMediator(
    { messages: [{ role: "user", content: "Consulta las aplicaciones registradas" }] },
    ["core.action.execute"],
    "route-test-registry-denied",
  );
  assert.equal(response.statusCode, 403);
  assert.equal(response.body.code, "MEDIATOR_PERMISSION_DENIED");
  assert.equal(response.body.executed, false);
});

import { once } from "node:events";

test(
  "HBG-05 E2E: configured remote origin, session cookie, Authority permission and Mediator registry dispatch",
  { skip: !process.env.DATABASE_URL },
  async () => {
    // Isolate the API origin policy before importing the Express app.
    const allowedOrigin = "https://hbg-e2e.example.test";
    process.env.HBG_ALLOWED_ORIGINS = allowedOrigin;
    process.env.HBG_AI_REMOTE_ENABLED = "false";

    const [
      { default: app },
      { db, hbgUsers, pool },
      { createSession, revokeSession },
      { ensureDefaultApplications },
      { inArray },
    ] = await Promise.all([
      import("../app.ts"),
      import("@workspace/db"),
      import("../lib/hbgAuth.ts"),
      import("../lib/registry.ts"),
      import("drizzle-orm"),
    ]);

    const suffix = crypto.randomUUID().replaceAll("-", "");
    let owner;
    let user;
    let ownerToken;
    let userToken;
    let server;

    try {
      [owner, user] = await db
        .insert(hbgUsers)
        .values([
          { username: `hbg_e2e_owner_${suffix}`, role: "owner" },
          { username: `hbg_e2e_user_${suffix}`, role: "user" },
        ])
        .returning();

      ownerToken = await createSession(owner.id);
      userToken = await createSession(user.id);
      await ensureDefaultApplications();

      server = app.listen(0, "127.0.0.1");
      await once(server, "listening");
      const address = server.address();
      assert.ok(address && typeof address === "object");
      const baseUrl = `http://127.0.0.1:${address.port}`;

      const preflight = await fetch(`${baseUrl}/api/core/mediate`, {
        method: "OPTIONS",
        headers: {
          Origin: allowedOrigin,
          "Access-Control-Request-Method": "POST",
          "Access-Control-Request-Headers": "content-type",
        },
      });
      assert.equal(preflight.status, 204);
      assert.equal(preflight.headers.get("access-control-allow-origin"), allowedOrigin);
      assert.equal(preflight.headers.get("access-control-allow-credentials"), "true");

      const statusResponse = await fetch(`${baseUrl}/api/core/status`, {
        headers: {
          Origin: allowedOrigin,
          Cookie: `hbg_session=${ownerToken}`,
        },
      });
      assert.equal(statusResponse.status, 200);
      assert.equal(statusResponse.headers.get("access-control-allow-origin"), allowedOrigin);
      assert.equal(statusResponse.headers.get("access-control-allow-credentials"), "true");
      assert.equal((await statusResponse.json()).success, true);

      const payload = {
        messages: [{ role: "user", content: "Consulta las aplicaciones registradas" }],
      };
      const deniedResponse = await fetch(`${baseUrl}/api/core/mediate`, {
        method: "POST",
        headers: {
          Origin: allowedOrigin,
          Cookie: `hbg_session=${userToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });
      assert.equal(deniedResponse.status, 403);
      const denied = await deniedResponse.json();
      assert.equal(denied.code, "MEDIATOR_PERMISSION_DENIED");
      assert.equal(denied.executed, false);

      const ownerResponse = await fetch(`${baseUrl}/api/core/mediate`, {
        method: "POST",
        headers: {
          Origin: allowedOrigin,
          Cookie: `hbg_session=${ownerToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });
      assert.equal(ownerResponse.status, 200);
      const result = await ownerResponse.json();
      assert.equal(result.success, true);
      assert.equal(result.plan.operation, "registry.read");
      assert.equal(result.executed, true);
      assert.ok(result.applications.some((application) => application.id === "hbg-core"));

      const rejectedOrigin = await fetch(`${baseUrl}/api/core/status`, {
        headers: {
          Origin: "https://untrusted.example.test",
          Cookie: `hbg_session=${ownerToken}`,
        },
      });
      assert.equal(rejectedOrigin.status, 403);
      assert.equal((await rejectedOrigin.json()).code, "ORIGIN_NOT_ALLOWED");
      assert.equal(rejectedOrigin.headers.get("access-control-allow-origin"), null);
    } finally {
      if (server) {
        await new Promise((resolve, reject) => {
          server.close((error) => error ? reject(error) : resolve());
        });
      }
      await Promise.all([revokeSession(ownerToken), revokeSession(userToken)]);
      if (owner?.id && user?.id) {
        await db.delete(hbgUsers).where(inArray(hbgUsers.id, [owner.id, user.id]));
      }
      await pool.end();
    }
  },
);


test("HBG-05 Mediator route fails closed when Authority identity is absent or unavailable", () => {
  const route = (coreRouter.stack ?? []).find(
    (layer) => layer.route?.path === "/core/mediate",
  );
  assert.ok(route);
  const guard = route.route.stack[0];

  for (const fixture of [
    { auth: undefined, unavailable: false, status: 401, code: "AUTH_REQUIRED" },
    { auth: undefined, unavailable: true, status: 503, code: "AUTH_UNAVAILABLE" },
  ]) {
    const response = {
      statusCode: 200,
      body: undefined,
      status(code) { this.statusCode = code; return this; },
      json(value) { this.body = value; return this; },
    };
    let nextCalled = false;
    guard.handle(
      {
        body: { messages: [{ role: "user", content: "Consulta las aplicaciones registradas" }] },
        hbgAuth: fixture.auth,
        hbgAuthUnavailable: fixture.unavailable,
        log: { error() {} },
      },
      response,
      () => { nextCalled = true; },
    );
    assert.equal(response.statusCode, fixture.status);
    assert.equal(response.body.code, fixture.code);
    assert.equal(nextCalled, false);
  }
});
