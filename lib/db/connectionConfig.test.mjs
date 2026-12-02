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
