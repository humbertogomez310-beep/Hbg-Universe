import test from "node:test";
import assert from "node:assert/strict";
import {
  assertRestoreTarget,
  buildLibpqEnvironment,
  isLoopbackHost,
  parseDatabaseUrl,
} from "./hbg-db-backup-common.mjs";

test("parses PostgreSQL URLs without exposing credentials in connection arguments", () => {
  const parsed = parseDatabaseUrl(
    "postgresql://backup%40user:p%40ss%3Aword@db.example.test:5433/hbg%20backup?sslmode=require&channel_binding=require",
  );
  assert.equal(parsed.user, "backup@user");
  assert.equal(parsed.password, "p@ss:word");
  assert.equal(parsed.database, "hbg backup");
  assert.equal(parsed.host, "db.example.test");
  assert.equal(parsed.port, "5433");
  assert.equal(parsed.remote, true);
});

test("maps connection secrets to child-process environment, not CLI arguments", () => {
  const base = { PATH: "/usr/bin", PGHOST: "stale", PGPASSWORD: "stale-secret", PGHOSTADDR: "stale-address", PGSERVICE: "stale-service" };
  const result = buildLibpqEnvironment(
    "postgres://backup:secret@localhost:5432/hbg?sslmode=require&channel_binding=require",
    "hbg-backup-test",
    base,
  );
  assert.equal(result.env.PGHOST, "localhost");
  assert.equal(result.env.PGDATABASE, "hbg");
  assert.equal(result.env.PGPASSWORD, "secret");
  assert.equal(result.env.PGSSLMODE, "require");
  assert.equal(result.env.PGCHANNELBINDING, "require");
  assert.equal(result.env.PGAPPNAME, "hbg-backup-test");
  assert.equal(base.PGHOST, "stale");
  assert.equal(base.PGPASSWORD, "stale-secret");
  assert.equal(result.env.PGHOSTADDR, undefined);
  assert.equal(result.env.PGSERVICE, undefined);
});

test("rejects unsupported or malformed connection URLs", () => {
  assert.throws(() => parseDatabaseUrl("https://example.test/hbg"), /postgres/);
  assert.throws(() => parseDatabaseUrl("postgres://user@host/"), /database name/);
  assert.throws(() => parseDatabaseUrl("postgres://user@host/hbg?sslmode=require&unknown=1"), /Unsupported/);
  assert.throws(() => parseDatabaseUrl("postgres://user@host/hbg?sslmode=require&sslmode=verify-full"), /Duplicate/);
});

test("recognizes only loopback hosts as local restore targets", () => {
  assert.equal(isLoopbackHost("localhost"), true);
  assert.equal(isLoopbackHost("127.0.0.1"), true);
  assert.equal(isLoopbackHost("::1"), true);
  assert.equal(isLoopbackHost("db.example.test"), false);
});

test("restore requires exact database confirmation and an explicitly empty target", () => {
  const url = "postgres://admin:secret@localhost:5432/hbg_restore_test";
  assert.throws(() => assertRestoreTarget(url, "hbg_restore_test", {
    nodeEnv: "test", confirmEmpty: false, confirmDatabase: "hbg_restore_test",
  }), /CONFIRM_EMPTY/);
  assert.throws(() => assertRestoreTarget(url, "other_database", {
    nodeEnv: "test", confirmEmpty: true, confirmDatabase: "other_database",
  }), /does not match/);
  assert.throws(() => assertRestoreTarget(url, "hbg_restore_test", {
    nodeEnv: "production", confirmEmpty: true, confirmDatabase: "hbg_restore_test",
  }), /production/);
  assert.throws(() => assertRestoreTarget(url, "hbg_restore_test", {
    nodeEnv: "test", confirmEmpty: true, confirmDatabase: "wrong",
  }), /exactly match/);
  assert.equal(assertRestoreTarget(url, "hbg_restore_test", {
    nodeEnv: "test", confirmEmpty: true, confirmDatabase: "hbg_restore_test",
  }).database, "hbg_restore_test");
});

test("remote restore requires a separate explicit opt-in", () => {
  const url = "postgres://admin:secret@db.example.test:5432/hbg_restore_test?sslmode=require";
  const options = {
    nodeEnv: "test", confirmEmpty: true, confirmDatabase: "hbg_restore_test",
  };
  assert.throws(() => assertRestoreTarget(url, "hbg_restore_test", options), /Remote restore is blocked/);
  assert.equal(assertRestoreTarget(url, "hbg_restore_test", {
    ...options, allowRemote: true,
  }).remote, true);
});

test("restore refuses the HBG runtime login", () => {
  const url = "postgres://hbg_app_login:secret@localhost:5432/hbg_restore_test";
  assert.throws(() => assertRestoreTarget(url, "hbg_restore_test", {
    nodeEnv: "test", confirmEmpty: true, confirmDatabase: "hbg_restore_test",
  }), /runtime identity/);
});
