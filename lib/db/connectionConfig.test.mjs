import assert from "node:assert/strict";
import test from "node:test";
import { migrationDatabaseUrl, runtimeDatabaseUrl } from "./connectionConfig.mjs";

test("runtime prefers its dedicated login over the legacy shared URL", () => {
  assert.equal(runtimeDatabaseUrl({ HBG_DATABASE_URL: "postgres://app", DATABASE_URL: "postgres://admin" }), "postgres://app");
});
test("runtime requires an explicit URL in production", () => {
  assert.throws(() => runtimeDatabaseUrl({ NODE_ENV: "production", DATABASE_URL: "postgres://admin" }), /HBG_DATABASE_URL is required/);
});
test("runtime does not infer identity from textual URL inequality", () => {
  assert.equal(runtimeDatabaseUrl({ NODE_ENV: "production", HBG_DATABASE_URL: "postgres://same", HBG_MIGRATION_DATABASE_URL: "postgres://same" }), "postgres://same");
});
test("development may use DATABASE_URL as a local runtime convenience", () => {
  assert.equal(runtimeDatabaseUrl({ DATABASE_URL: "postgres://local" }), "postgres://local");
});
test("production migrations require explicit HBG_MIGRATION_DATABASE_URL", () => {
  assert.throws(() => migrationDatabaseUrl({ NODE_ENV: "production", DATABASE_URL: "postgres://admin" }), /HBG_MIGRATION_DATABASE_URL is required/);
});
test("migration URL prefers the dedicated migrator credential", () => {
  assert.equal(migrationDatabaseUrl({ HBG_MIGRATION_DATABASE_URL: "postgres://migrator", DATABASE_URL: "postgres://admin" }), "postgres://migrator");
});
test("development migration may use DATABASE_URL", () => {
  assert.equal(migrationDatabaseUrl({ DATABASE_URL: "postgres://local" }), "postgres://local");
});
test("runtime credentials alone are not a migration fallback", () => {
  assert.throws(() => migrationDatabaseUrl({ HBG_DATABASE_URL: "postgres://app" }), /must be set/);
});
