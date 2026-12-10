import assert from "node:assert/strict";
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
