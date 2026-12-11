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
