import assert from "node:assert/strict";
import test from "node:test";
import pg from "pg";
import {
  assertLeastPrivilegeRuntimeRole,
  RuntimeRoleViolationError,
} from "./src/runtimeRoleGuard.ts";

test("production startup guard checks the actual runtime role and append-only privileges", async () => {
  let sql = "";
  await assertLeastPrivilegeRuntimeRole({
    async query(statement) {
      sql = statement;
      return { rows: [{ ready: true }] };
    },
  });
  assert.match(sql, /hbg_runtime/);
  assert.match(sql, /rolsuper/);
  assert.match(sql, /rolbypassrls/);
  assert.match(sql, /hbg_audit_events/);
  assert.match(sql, /TRUNCATE/);
  assert.match(sql, /hbg_schema_migrations/);
  assert.match(sql, /pg_database/);
  assert.match(sql, /pg_namespace/);
  assert.match(sql, /AS ready/);
  assert.match(sql, /regexp_replace\(current_setting\('search_path'\)/);
});

test("production startup guard blocks a connected but over-privileged login", async () => {
  await assert.rejects(
    assertLeastPrivilegeRuntimeRole({
      async query() { return { rows: [{ ready: false }] }; },
    }),
    RuntimeRoleViolationError,
  );
});

test("production startup guard blocks missing role/schema evidence", async () => {
  await assert.rejects(
    assertLeastPrivilegeRuntimeRole({
      async query() { return { rows: [] }; },
    }),
    RuntimeRoleViolationError,
  );
});

test(
  "restricted CI login passes the real PostgreSQL runtime-role guard",
  { skip: !process.env.HBG_DATABASE_URL },
  async () => {
    const { Pool } = pg;
    const pool = new Pool({ connectionString: process.env.HBG_DATABASE_URL });
    try {
      await assertLeastPrivilegeRuntimeRole(pool);
    } finally {
      await pool.end();
    }
  },
);

test("database connectivity failures remain distinguishable from role violations", async () => {
  const unavailable = new Error("connection refused");
  await assert.rejects(
    assertLeastPrivilegeRuntimeRole({
      async query() { throw unavailable; },
    }),
    (error) => error === unavailable,
  );
});
