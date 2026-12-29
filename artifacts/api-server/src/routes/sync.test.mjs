import assert from "node:assert/strict";
import test from "node:test";
import syncRouter from "./sync.ts";
import { requireAuth } from "../lib/hbgAuth.ts";

test("cross-device memory sync exposes only authenticated GET and PUT routes", () => {
  const routes = (syncRouter.stack ?? []).filter((layer) => layer.route?.path === "/sync/core-memory");
  const getRoute = routes.find((layer) => layer.route.methods.get);
  const putRoute = routes.find((layer) => layer.route.methods.put);
  assert.ok(getRoute, "GET /sync/core-memory must be registered");
  assert.ok(putRoute, "PUT /sync/core-memory must be registered");
  assert.equal(getRoute.route.methods.post, undefined);
  assert.equal(putRoute.route.methods.post, undefined);
  assert.strictEqual(getRoute.route.stack[0].handle, requireAuth);
  assert.strictEqual(putRoute.route.stack[0].handle, requireAuth);
});
