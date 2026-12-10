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
