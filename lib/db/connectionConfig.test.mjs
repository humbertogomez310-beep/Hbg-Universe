import assert from "node:assert/strict";
import test from "node:test";
import {
  migrationDatabaseUrl,
  runtimeDatabaseUrl,
} from "./connectionConfig.mjs";

test("runtime database prefers HBG_DATABASE_URL over the legacy shared URL", () => {
  assert.equal(
    runtimeDatabaseUrl({
      HBG_DATABASE_URL: "postgres://runtime",
      DATABASE_URL: "postgres://legacy",
    }),
    "postgres://runtime",
  );
});

test("runtime database retains DATABASE_URL fallback", () => {
  assert.equal(runtimeDatabaseUrl({ DATABASE_URL: "postgres://legacy" }), "postgres://legacy");
});

test("production runtime refuses the legacy shared DATABASE_URL fallback", () => {
  assert.throws(
    () => runtimeDatabaseUrl({
      NODE_ENV: "production",
      DATABASE_URL: "postgres://migration-admin",
    }),
    /HBG_DATABASE_URL is required in production/,
  );
});

test("production runtime refuses to share the migration credential", () => {
  assert.throws(
    () => runtimeDatabaseUrl({
      NODE_ENV: "production",
      HBG_DATABASE_URL: "postgres://migration-admin",
      HBG_MIGRATION_DATABASE_URL: "postgres://migration-admin",
    }),
    /must be different/,
  );
  assert.throws(
    () => runtimeDatabaseUrl({
      NODE_ENV: "production",
      HBG_DATABASE_URL: "postgres://shared",
      DATABASE_URL: "postgres://shared",
    }),
    /must be different/,
  );
});

test("production runtime accepts only an explicit credential distinct from migrations", () => {
  assert.equal(
    runtimeDatabaseUrl({
      NODE_ENV: "production",
      HBG_DATABASE_URL: "postgres://least-privilege-runtime",
      HBG_MIGRATION_DATABASE_URL: "postgres://migration-admin",
      DATABASE_URL: "postgres://legacy",
    }),
    "postgres://least-privilege-runtime",
  );
});

test("migrations prefer HBG_MIGRATION_DATABASE_URL over runtime and legacy URLs", () => {
  assert.equal(
    migrationDatabaseUrl({
      HBG_DATABASE_URL: "postgres://runtime",
      HBG_MIGRATION_DATABASE_URL: "postgres://migrator",
      DATABASE_URL: "postgres://legacy",
    }),
    "postgres://migrator",
  );
});

test("runtime credentials alone cannot be used as an implicit migration credential", () => {
  assert.throws(
    () => migrationDatabaseUrl({ HBG_DATABASE_URL: "postgres://runtime" }),
    /HBG_MIGRATION_DATABASE_URL or DATABASE_URL/,
  );
});

test("migrations retain DATABASE_URL fallback for current CI and existing deployments", () => {
  assert.equal(
    migrationDatabaseUrl({ DATABASE_URL: "postgres://legacy" }),
    "postgres://legacy",
  );
});
