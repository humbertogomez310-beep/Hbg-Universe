import assert from "node:assert/strict";
import test from "node:test";
import { canAccessOwnerOnlyModule } from "./ownerModuleAccess.ts";

test("TERMINADOR remains hidden while OWNER identity is unresolved", () => {
  assert.equal(canAccessOwnerOnlyModule(true, true), false);
  assert.equal(canAccessOwnerOnlyModule(false, true), false);
});

test("TERMINADOR remains hidden for non-OWNER sessions", () => {
  assert.equal(canAccessOwnerOnlyModule(false, false), false);
});

test("TERMINADOR becomes visible only after a server-confirmed OWNER session", () => {
  assert.equal(canAccessOwnerOnlyModule(true, false), true);
});
