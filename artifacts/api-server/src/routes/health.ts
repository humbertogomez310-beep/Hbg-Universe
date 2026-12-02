import { Router, type IRouter } from "express";
import { HealthCheckResponse } from "@workspace/api-zod";
import { pool } from "@workspace/db";
import { logger } from "../lib/logger";

const router: IRouter = Router();

router.get("/healthz", async (_req, res) => {
  try {
    const result = await pool.query(`
      SELECT
        to_regclass('public.hbg_users') IS NOT NULL AS users,
        to_regclass('public.hbg_sessions') IS NOT NULL AS sessions,
        to_regclass('public.hbg_development_sessions') IS NOT NULL AS development_sessions,
        to_regclass('public.hbg_audit_events') IS NOT NULL AS audit_events,
        to_regclass('public.hbg_terminador_authorizations') IS NOT NULL AS terminador_authorizations,
        to_regclass('public.hbg_permission_grants') IS NOT NULL AS permission_grants,
        to_regclass('public.hbg_applications') IS NOT NULL AS applications,
        to_regclass('public.hbg_schema_migrations') IS NOT NULL AS schema_migrations,
        (
          SELECT EXISTS (
            SELECT 1 FROM hbg_schema_migrations
            WHERE version = '0001_hbg_core.sql'
          )
        ) AS core_migration_applied,
        (
          SELECT EXISTS (
            SELECT 1 FROM hbg_schema_migrations
            WHERE version = '0002_hbg_audit_append_only.sql'
          )
        ) AS audit_append_only_migration_applied,
        (
          SELECT EXISTS (
            SELECT 1 FROM hbg_schema_migrations
            WHERE version = '0003_hbg_audit_always_triggers.sql'
          )
        ) AS audit_always_migration_applied,
        (
          SELECT EXISTS (
            SELECT 1 FROM hbg_schema_migrations
            WHERE version = '0004_hbg_runtime_role.sql'
          )
        ) AS runtime_role_migration_applied,
        (
          SELECT EXISTS (
            SELECT 1
            FROM pg_roles
            WHERE rolname = 'hbg_runtime'
              AND NOT rolcanlogin
              AND NOT rolsuper
              AND NOT rolcreatedb
              AND NOT rolcreaterole
              AND NOT rolreplication
              AND NOT rolbypassrls
          )
        ) AS runtime_role_ready,
        (
          has_table_privilege('hbg_runtime', 'public.hbg_audit_events', 'SELECT')
          AND has_table_privilege('hbg_runtime', 'public.hbg_audit_events', 'INSERT')
          AND NOT has_table_privilege('hbg_runtime', 'public.hbg_audit_events', 'UPDATE')
          AND NOT has_table_privilege('hbg_runtime', 'public.hbg_audit_events', 'DELETE')
          AND NOT has_table_privilege('hbg_runtime', 'public.hbg_audit_events', 'TRUNCATE')
          AND NOT has_table_privilege('hbg_runtime', 'public.hbg_audit_events', 'TRIGGER')
          AND has_table_privilege('hbg_runtime', 'public.hbg_schema_migrations', 'SELECT')
          AND NOT has_table_privilege('hbg_runtime', 'public.hbg_schema_migrations', 'INSERT')
          AND NOT has_table_privilege('hbg_runtime', 'public.hbg_schema_migrations', 'UPDATE')
          AND NOT has_table_privilege('hbg_runtime', 'public.hbg_schema_migrations', 'DELETE')
          AND NOT has_schema_privilege('hbg_runtime', 'public', 'CREATE')
        ) AS runtime_privileges_ready,
        (
          SELECT count(*) = 2
          FROM pg_trigger
          WHERE tgrelid = 'public.hbg_audit_events'::regclass
            AND NOT tgisinternal
            AND tgenabled = 'A'
            AND tgname IN (
              'hbg_audit_events_reject_update_delete',
              'hbg_audit_events_reject_truncate'
            )
        ) AS audit_triggers_ready,
        (
          SELECT NOT EXISTS (
            SELECT 1
            FROM pg_class AS audit_table,
              LATERAL aclexplode(
                COALESCE(audit_table.relacl, acldefault('r', audit_table.relowner))
              ) AS privilege
            WHERE audit_table.oid = 'public.hbg_audit_events'::regclass
              AND privilege.grantee = 0
              AND privilege.privilege_type IN ('UPDATE', 'DELETE', 'TRUNCATE', 'TRIGGER')
          )
        ) AS audit_public_privileges_restricted,
        NOT EXISTS (
          SELECT 1
          FROM (VALUES
            ('hbg_users', 'id'), ('hbg_users', 'username'), ('hbg_users', 'role'),
            ('hbg_users', 'credential_hash'), ('hbg_users', 'active'),
            ('hbg_users', 'created_at'), ('hbg_users', 'updated_at'),
            ('hbg_sessions', 'token_hash'), ('hbg_sessions', 'user_id'),
            ('hbg_sessions', 'expires_at'), ('hbg_sessions', 'created_at'),
            ('hbg_development_sessions', 'token_hash'), ('hbg_development_sessions', 'user_id'),
            ('hbg_development_sessions', 'purpose'), ('hbg_development_sessions', 'started_at'),
            ('hbg_development_sessions', 'expires_at'), ('hbg_development_sessions', 'ended_at'),
            ('hbg_audit_events', 'id'), ('hbg_audit_events', 'actor_user_id'),
            ('hbg_audit_events', 'action'), ('hbg_audit_events', 'resource'),
            ('hbg_audit_events', 'result'), ('hbg_audit_events', 'error_code'),
            ('hbg_audit_events', 'metadata'), ('hbg_audit_events', 'created_at'),
            ('hbg_terminador_authorizations', 'id'), ('hbg_terminador_authorizations', 'owner_user_id'),
            ('hbg_terminador_authorizations', 'session_token_hash'),
            ('hbg_terminador_authorizations', 'development_session_token_hash'),
            ('hbg_terminador_authorizations', 'operation'), ('hbg_terminador_authorizations', 'resource'),
            ('hbg_terminador_authorizations', 'application_id'), ('hbg_terminador_authorizations', 'workspace'),
            ('hbg_terminador_authorizations', 'parameters'), ('hbg_terminador_authorizations', 'requested_permissions'),
            ('hbg_terminador_authorizations', 'content_hash'), ('hbg_terminador_authorizations', 'proposal_hash'),
            ('hbg_terminador_authorizations', 'reason'), ('hbg_terminador_authorizations', 'state'),
            ('hbg_terminador_authorizations', 'created_at'), ('hbg_terminador_authorizations', 'expires_at'),
            ('hbg_terminador_authorizations', 'approved_at'), ('hbg_terminador_authorizations', 'approved_by_user_id'),
            ('hbg_terminador_authorizations', 'approval_session_token_hash'),
            ('hbg_terminador_authorizations', 'denied_at'), ('hbg_terminador_authorizations', 'revoked_at'),
            ('hbg_terminador_authorizations', 'consumed_at'),
            ('hbg_permission_grants', 'id'), ('hbg_permission_grants', 'owner_user_id'),
            ('hbg_permission_grants', 'granted_by_user_id'),
            ('hbg_permission_grants', 'development_session_token_hash'),
            ('hbg_permission_grants', 'permission'), ('hbg_permission_grants', 'resource_path'),
            ('hbg_permission_grants', 'reason'), ('hbg_permission_grants', 'created_at'),
            ('hbg_permission_grants', 'expires_at'), ('hbg_permission_grants', 'revoked_at'),
            ('hbg_applications', 'id'), ('hbg_applications', 'name'), ('hbg_applications', 'version'),
            ('hbg_applications', 'status'), ('hbg_applications', 'capabilities'),
            ('hbg_applications', 'updated_at'),
            ('hbg_schema_migrations', 'version'), ('hbg_schema_migrations', 'checksum'),
            ('hbg_schema_migrations', 'applied_at')
          ) AS required(table_name, column_name)
          WHERE NOT EXISTS (
            SELECT 1 FROM information_schema.columns AS actual
            WHERE actual.table_schema = 'public'
              AND actual.table_name = required.table_name
              AND actual.column_name = required.column_name
          )
        ) AS required_columns,
        (
          SELECT count(*) >= 6
          FROM hbg_applications
          WHERE id IN ('hbg-core', 'hbg-auth', 'universo', 'instinto', 'vibra', 'terminador')
        ) AS registry_seeded
    `);
    const schemaRow = result.rows[0];
    const schemaReady =
      Boolean(schemaRow) &&
      Object.values(schemaRow).length === 18 &&
      Object.values(schemaRow).every((value) => value === true);
    let runtimeConnectionReady = true;
    if (process.env.HBG_DATABASE_URL) {
      const runtimeCheck = await pool.query(`
        SELECT
          pg_has_role(current_user, 'hbg_runtime', 'MEMBER')
          AND NOT role_info.rolsuper
          AND NOT role_info.rolcreatedb
          AND NOT role_info.rolcreaterole
          AND NOT role_info.rolreplication
          AND NOT role_info.rolbypassrls
          AND pg_get_userbyid(audit_table.relowner) <> current_user
          AND NOT pg_has_role(current_user, pg_get_userbyid(audit_table.relowner), 'MEMBER')
          AND NOT EXISTS (
            SELECT 1
            FROM pg_roles AS privileged_role
            WHERE (
              privileged_role.rolsuper
              OR privileged_role.rolcreatedb
              OR privileged_role.rolcreaterole
              OR privileged_role.rolreplication
              OR privileged_role.rolbypassrls
            )
              AND pg_has_role(current_user, privileged_role.oid, 'MEMBER')
          )
          AND NOT EXISTS (
            SELECT 1
            FROM pg_roles AS inherited_role
            WHERE inherited_role.rolname NOT IN (current_user, 'hbg_runtime')
              AND pg_has_role(current_user, inherited_role.oid, 'MEMBER')
          ) AS ready
        FROM pg_roles AS role_info
        CROSS JOIN pg_class AS audit_table
        WHERE role_info.rolname = current_user
          AND audit_table.oid = 'public.hbg_audit_events'::regclass
      `);
      runtimeConnectionReady = runtimeCheck.rows[0]?.ready === true;
    }
    if (!schemaReady || !runtimeConnectionReady) {
      res.status(503).json({ status: "unavailable", code: "DATABASE_SCHEMA_NOT_READY" });
      return;
    }

    const data = HealthCheckResponse.parse({ status: "ok" });
    res.json(data);
  } catch (error) {
    logger.error({ err: error }, "HBG health check failed");
    res.status(503).json({ status: "unavailable", code: "DATABASE_UNAVAILABLE" });
  }
});

export default router;
