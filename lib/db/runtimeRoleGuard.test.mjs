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
      try {
        await assertLeastPrivilegeRuntimeRole(pool);
      } catch (error) {
        const diagnostic = await pool.query(`
          SELECT
            session_user AS session_user,
            current_user AS current_user,
            current_setting('search_path') AS search_path,
            pg_has_role(session_user, 'hbg_runtime', 'MEMBER') AS runtime_member,
            pg_has_role(session_user, 'hbg_runtime', 'USAGE') AS runtime_usage,
            pg_has_role(session_user, 'hbg_runtime', 'SET') AS runtime_set,
            has_schema_privilege(session_user, 'public', 'USAGE') AS public_usage,
            has_schema_privilege(session_user, 'public', 'CREATE') AS public_create,
            has_database_privilege(session_user, current_database(), 'TEMP') AS database_temp,
            has_table_privilege(session_user, 'public.hbg_users', 'SELECT') AS users_select,
            has_table_privilege(session_user, 'public.hbg_users', 'UPDATE') AS users_update,
            has_column_privilege(session_user, 'public.hbg_users', 'active', 'UPDATE') AS users_active_update,
            has_column_privilege(session_user, 'public.hbg_users', 'role', 'UPDATE') AS users_role_update,
            has_table_privilege(session_user, 'public.hbg_sessions', 'INSERT') AS sessions_insert,
            has_table_privilege(session_user, 'public.hbg_development_sessions', 'DELETE') AS dev_sessions_delete,
            has_table_privilege(session_user, 'public.hbg_terminador_authorizations', 'UPDATE') AS auth_update,
            has_column_privilege(session_user, 'public.hbg_terminador_authorizations', 'state', 'UPDATE') AS auth_state_update,
            has_table_privilege(session_user, 'public.hbg_permission_grants', 'UPDATE') AS grants_update,
            has_column_privilege(session_user, 'public.hbg_permission_grants', 'revoked_at', 'UPDATE') AS grants_revoked_update,
            has_table_privilege(session_user, 'public.hbg_applications', 'UPDATE') AS applications_update,
            has_table_privilege(session_user, 'public.hbg_audit_events', 'UPDATE') AS audit_update,
            has_table_privilege(session_user, 'public.hbg_audit_events', 'INSERT') AS audit_insert,
            has_table_privilege(session_user, 'public.hbg_schema_migrations', 'INSERT') AS migrations_insert,
            EXISTS (SELECT 1 FROM pg_class c WHERE c.relowner IN ('hbg_app_login'::regrole, 'hbg_runtime'::regrole)) AS runtime_owns_relation,
            EXISTS (SELECT 1 FROM pg_namespace n WHERE n.nspowner IN ('hbg_app_login'::regrole, 'hbg_runtime'::regrole)) AS runtime_owns_schema,
            EXISTS (SELECT 1 FROM pg_database d WHERE d.datname=current_database() AND d.datdba IN ('hbg_app_login'::regrole, 'hbg_runtime'::regrole)) AS runtime_owns_database,
            EXISTS (SELECT 1 FROM pg_trigger t WHERE t.tgrelid='public.hbg_audit_events'::regclass AND t.tgname='hbg_audit_events_reject_update_delete' AND t.tgenabled='A') AS audit_update_trigger_always,
            EXISTS (SELECT 1 FROM pg_trigger t WHERE t.tgrelid='public.hbg_audit_events'::regclass AND t.tgname='hbg_audit_events_reject_truncate' AND t.tgenabled='A') AS audit_truncate_trigger_always,
            EXISTS (
              SELECT 1 FROM pg_default_acl d CROSS JOIN LATERAL aclexplode(d.defaclacl) a
              WHERE d.defaclrole IN ('hbg_object_owner'::regrole, 'hbg_owner'::regrole)
                AND a.grantee='hbg_runtime'::regrole
                AND a.privilege_type IN ('SELECT','INSERT','UPDATE','DELETE','USAGE')
            ) AS runtime_default_acl,
            EXISTS (
              SELECT 1 FROM pg_default_acl d CROSS JOIN LATERAL aclexplode(d.defaclacl) a
              WHERE d.defaclrole IN ('hbg_object_owner'::regrole, 'hbg_owner'::regrole)
                AND d.defaclobjtype='f' AND a.grantee=0 AND a.privilege_type='EXECUTE'
            ) AS public_execute_default_acl
        `);
        process.stdout.write(`Runtime guard diagnostic: ${JSON.stringify(diagnostic.rows[0])}\\n`);
        throw error;
      }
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
