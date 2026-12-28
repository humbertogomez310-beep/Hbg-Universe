import assert from "node:assert/strict";
import test from "node:test";
import pg from "pg";
import {
  assertLeastPrivilegeRuntimeRole,
  RuntimeRoleViolationError,
  RUNTIME_ROLE_READINESS_SQL,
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
            (SELECT jsonb_build_object('login', jsonb_build_array(rolcanlogin, rolinherit, rolsuper, rolcreatedb, rolcreaterole, rolreplication, rolbypassrls)) FROM pg_roles WHERE rolname='hbg_app_login') AS login_attributes,
            (SELECT jsonb_build_object('runtime', jsonb_build_array(rolcanlogin, rolinherit, rolsuper, rolcreatedb, rolcreaterole, rolreplication, rolbypassrls)) FROM pg_roles WHERE rolname='hbg_runtime') AS runtime_attributes,
            (SELECT jsonb_build_object('object_owner', jsonb_build_array(rolcanlogin, rolinherit, rolsuper, rolcreatedb, rolcreaterole, rolreplication, rolbypassrls)) FROM pg_roles WHERE rolname='hbg_object_owner') AS object_owner_attributes,
            (SELECT jsonb_build_object('inherit', inherit_option, 'set', set_option, 'admin', admin_option) FROM pg_auth_members WHERE roleid='hbg_runtime'::regrole AND member='hbg_app_login'::regrole) AS runtime_membership_options,
            (SELECT count(*) FROM pg_auth_members WHERE member='hbg_app_login'::regrole AND roleid <> 'hbg_runtime'::regrole) AS extra_membership_count,
            (SELECT array_agg(rolname) FROM pg_roles p WHERE (p.rolsuper OR p.rolcreatedb OR p.rolcreaterole OR p.rolreplication OR p.rolbypassrls) AND pg_has_role(session_user,p.oid,'MEMBER')) AS privileged_memberships,
            (SELECT array_agg(c.relname) FROM pg_class c WHERE c.relnamespace='public'::regnamespace AND c.relname IN ('hbg_users','hbg_sessions','hbg_development_sessions','hbg_terminador_authorizations','hbg_permission_grants','hbg_applications','hbg_audit_events','hbg_schema_migrations') AND (c.relowner <> 'hbg_object_owner'::regrole OR c.relrowsecurity OR c.relforcerowsecurity)) AS invalid_core_objects,
            (SELECT count(*) FROM aclexplode(COALESCE((SELECT relacl FROM pg_class WHERE oid='public.hbg_audit_events'::regclass), acldefault('r',(SELECT relowner FROM pg_class WHERE oid='public.hbg_audit_events'::regclass)))) a WHERE a.grantee=0 AND a.privilege_type IN ('UPDATE','DELETE','TRUNCATE','TRIGGER')) AS audit_public_mutation_acl_count,
            (SELECT count(*) FROM aclexplode(COALESCE((SELECT relacl FROM pg_class WHERE oid='public.hbg_schema_migrations'::regclass), acldefault('r',(SELECT relowner FROM pg_class WHERE oid='public.hbg_schema_migrations'::regclass)))) a WHERE a.grantee=0) AS migration_public_acl_count,
            pg_has_role(session_user, 'hbg_runtime', 'MEMBER') AS runtime_member,
            pg_has_role(session_user, 'hbg_runtime', 'USAGE') AS runtime_usage,
            pg_has_role(session_user, 'hbg_runtime', 'SET') AS runtime_set,
            has_schema_privilege(session_user, 'public', 'USAGE') AS public_usage,
            has_schema_privilege(session_user, 'public', 'CREATE') AS public_create,
            has_database_privilege(session_user, current_database(), 'TEMP') AS database_temp,
            has_table_privilege(session_user, 'public.hbg_users', 'SELECT') AS users_select,
            has_table_privilege(session_user, 'public.hbg_users', 'INSERT') AS users_insert,
            has_table_privilege(session_user, 'public.hbg_users', 'DELETE') AS users_delete,
            has_table_privilege(session_user, 'public.hbg_users', 'UPDATE') AS users_update,
            has_column_privilege(session_user, 'public.hbg_users', 'active', 'UPDATE') AS users_active_update,
            has_column_privilege(session_user, 'public.hbg_users', 'role', 'UPDATE') AS users_role_update,
            has_table_privilege(session_user, 'public.hbg_sessions', 'SELECT') AS sessions_select,
            has_table_privilege(session_user, 'public.hbg_sessions', 'INSERT') AS sessions_insert,
            has_table_privilege(session_user, 'public.hbg_sessions', 'DELETE') AS sessions_delete,
            has_table_privilege(session_user, 'public.hbg_development_sessions', 'SELECT') AS dev_sessions_select,
            has_table_privilege(session_user, 'public.hbg_development_sessions', 'INSERT') AS dev_sessions_insert,
            has_table_privilege(session_user, 'public.hbg_development_sessions', 'DELETE') AS dev_sessions_delete,
            has_column_privilege(session_user, 'public.hbg_development_sessions', 'ended_at', 'UPDATE') AS dev_ended_update,
            has_table_privilege(session_user, 'public.hbg_terminador_authorizations', 'SELECT') AS auth_select,
            has_table_privilege(session_user, 'public.hbg_terminador_authorizations', 'INSERT') AS auth_insert,
            has_table_privilege(session_user, 'public.hbg_terminador_authorizations', 'UPDATE') AS auth_update,
            has_table_privilege(session_user, 'public.hbg_terminador_authorizations', 'DELETE') AS auth_delete,
            has_column_privilege(session_user, 'public.hbg_terminador_authorizations', 'state', 'UPDATE') AS auth_state_update,
            has_column_privilege(session_user, 'public.hbg_terminador_authorizations', 'proposal_hash', 'UPDATE') AS auth_proposal_update,
            has_table_privilege(session_user, 'public.hbg_permission_grants', 'SELECT') AS grants_select,
            has_table_privilege(session_user, 'public.hbg_permission_grants', 'INSERT') AS grants_insert,
            has_table_privilege(session_user, 'public.hbg_permission_grants', 'UPDATE') AS grants_update,
            has_column_privilege(session_user, 'public.hbg_permission_grants', 'revoked_at', 'UPDATE') AS grants_revoked_update,
            has_column_privilege(session_user, 'public.hbg_permission_grants', 'permission', 'UPDATE') AS grants_permission_update,
            has_table_privilege(session_user, 'public.hbg_applications', 'SELECT') AS applications_select,
            has_table_privilege(session_user, 'public.hbg_applications', 'INSERT') AS applications_insert,
            has_table_privilege(session_user, 'public.hbg_applications', 'UPDATE') AS applications_update,
            has_column_privilege(session_user, 'public.hbg_applications', 'status', 'UPDATE') AS applications_status_update,
            has_column_privilege(session_user, 'public.hbg_applications', 'updated_at', 'UPDATE') AS applications_updated_at_update,
            has_table_privilege(session_user, 'public.hbg_audit_events', 'SELECT') AS audit_select,
            has_table_privilege(session_user, 'public.hbg_audit_events', 'UPDATE') AS audit_update,
            has_table_privilege(session_user, 'public.hbg_audit_events', 'DELETE') AS audit_delete,
            has_table_privilege(session_user, 'public.hbg_audit_events', 'TRUNCATE') AS audit_truncate,
            has_table_privilege(session_user, 'public.hbg_audit_events', 'TRIGGER') AS audit_trigger,
            has_table_privilege(session_user, 'public.hbg_audit_events', 'INSERT') AS audit_insert,
            has_table_privilege(session_user, 'public.hbg_schema_migrations', 'SELECT') AS migrations_select,
            has_table_privilege(session_user, 'public.hbg_schema_migrations', 'INSERT') AS migrations_insert,
            has_table_privilege(session_user, 'public.hbg_schema_migrations', 'UPDATE') AS migrations_update,
            has_table_privilege(session_user, 'public.hbg_schema_migrations', 'DELETE') AS migrations_delete,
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
        const sql = RUNTIME_ROLE_READINESS_SQL.trim().replace(/^SELECT\\s+/i, "");
        let depth = 0;
        let quote = false;
        let fromIndex = -1;
        for (let index = 0; index < sql.length; index += 1) {
          const char = sql[index];
          if (char === "'" && sql[index + 1] === "'") { index += 1; continue; }
          if (char === "'") { quote = !quote; continue; }
          if (quote) continue;
          if (char === "(") depth += 1;
          else if (char === ")") depth -= 1;
          else if (depth === 0 && /^FROM\\s/i.test(sql.slice(index))) { fromIndex = index; break; }
        }
        if (fromIndex < 0) throw new Error("Could not split runtime readiness SQL for diagnostics.");
        const expression = sql.slice(0, fromIndex).trim();
        const fromAndWhere = sql.slice(fromIndex);
        const predicates = [];
        let start = 0;
        depth = 0;
        quote = false;
        for (let index = 0; index < expression.length; index += 1) {
          const char = expression[index];
          if (char === "'" && expression[index + 1] === "'") { index += 1; continue; }
          if (char === "'") { quote = !quote; continue; }
          if (quote) continue;
          if (char === "(") depth += 1;
          else if (char === ")") depth -= 1;
          else if (depth === 0 && /^\\s+AND\\s+/i.test(expression.slice(index))) {
            predicates.push(expression.slice(start, index).trim());
            const match = expression.slice(index).match(/^\\s+AND\\s+/i);
            index += match[0].length - 1;
            start = index + 1;
          }
        }
        predicates.push(expression.slice(start).trim());
        const predicateResults = await pool.query(`SELECT ${predicates.map((predicate, index) => `(${predicate}) AS check_${index + 1}`).join(",\\n")} ${fromAndWhere}`);
        process.stdout.write(`Runtime guard predicate diagnostics: ${JSON.stringify(predicateResults.rows[0])}\\n`);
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
