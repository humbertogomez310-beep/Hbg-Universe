import assert from "node:assert/strict";
import test from "node:test";
import syncRouter from "./sync.ts";
import { requireAuth } from "../lib/hbgAuth.ts";

test("cross-device memory sync exposes only authenticated GET and PUT routes", () => {
  const route = (syncRouter.stack ?? []).find((layer) => layer.route?.path === "/sync/core-memory");
  assert.ok(route, "GET/PUT /sync/core-memory must be registered");
  assert.equal(route.route.methods.get, true);
  assert.equal(route.route.methods.put, true);
  assert.equal(route.route.methods.post, undefined);
  assert.strictEqual(route.route.stack[0].handle, requireAuth);
});
