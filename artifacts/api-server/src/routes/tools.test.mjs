import assert from "node:assert/strict";
import test from "node:test";
import toolsRouter from "./tools.ts";

const protectedRoutes = [
  "/tools/fs/list",
  "/tools/fs/read",
  "/tools/fs/write",
  "/tools/fs/delete",
  "/tools/run",
];

test("Code Tools mounts every filesystem and command route behind a development-permission guard", () => {
  for (const routePath of protectedRoutes) {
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
