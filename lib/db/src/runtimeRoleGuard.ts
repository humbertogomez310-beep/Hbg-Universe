interface RuntimeRoleQueryResult { rows?: Array<{ ready?: boolean }> }
interface RuntimeRoleQueryable { query(sql: string): Promise<RuntimeRoleQueryResult> }

export const RUNTIME_ROLE_READINESS_SQL = `
  SELECT
    session_user = 'hbg_app_login'
    AND current_user = 'hbg_app_login'
    AND login_role.rolcanlogin
    AND login_role.rolinherit
    AND NOT login_role.rolsuper
    AND NOT login_role.rolcreatedb
    AND NOT login_role.rolcreaterole
    AND NOT login_role.rolreplication
    AND NOT login_role.rolbypassrls
    AND NOT runtime_role.rolcanlogin
    AND NOT runtime_role.rolsuper
    AND NOT runtime_role.rolcreatedb
    AND NOT runtime_role.rolcreaterole
    AND NOT runtime_role.rolreplication
    AND NOT runtime_role.rolbypassrls
    AND EXISTS (
      SELECT 1 FROM pg_roles object_owner
      WHERE object_owner.rolname = 'hbg_object_owner'
        AND NOT object_owner.rolcanlogin
        AND NOT object_owner.rolsuper
        AND NOT object_owner.rolcreatedb
        AND NOT object_owner.rolcreaterole
        AND NOT object_owner.rolreplication
        AND NOT object_owner.rolbypassrls
    )
    AND pg_has_role(session_user, runtime_role.oid, 'MEMBER')
    AND pg_has_role(session_user, runtime_role.oid, 'USAGE')
    AND NOT pg_has_role(session_user, runtime_role.oid, 'SET')
    AND EXISTS (
      SELECT 1 FROM pg_auth_members m
      WHERE m.roleid = runtime_role.oid
        AND m.member = login_role.oid
        AND m.inherit_option
        AND NOT m.set_option
        AND NOT m.admin_option
    )
    AND NOT EXISTS (
      SELECT 1 FROM pg_auth_members m
      WHERE m.member = login_role.oid AND m.roleid <> runtime_role.oid
    )
    AND NOT EXISTS (
      SELECT 1 FROM pg_roles privileged
      WHERE (privileged.rolsuper OR privileged.rolcreatedb OR privileged.rolcreaterole
        OR privileged.rolreplication OR privileged.rolbypassrls)
        AND pg_has_role(session_user, privileged.oid, 'MEMBER')
    )
    AND NOT EXISTS (
      SELECT 1 FROM pg_class c
      WHERE c.relowner IN (login_role.oid, runtime_role.oid)
    )
    AND NOT EXISTS (
      SELECT 1 FROM pg_namespace n
      WHERE n.nspowner IN (login_role.oid, runtime_role.oid)
    )
    AND NOT EXISTS (
      SELECT 1 FROM pg_database d
      WHERE d.datname = current_database()
        AND d.datdba IN (login_role.oid, runtime_role.oid)
    )
    AND NOT EXISTS (
      SELECT 1 FROM pg_class c
      WHERE c.relnamespace = 'public'::regnamespace
        AND c.relname IN ('hbg_users','hbg_sessions','hbg_development_sessions',
          'hbg_terminador_authorizations','hbg_permission_grants','hbg_applications',
          'hbg_audit_events','hbg_schema_migrations')
        AND (c.relowner <> 'hbg_object_owner'::regrole OR c.relrowsecurity OR c.relforcerowsecurity)
    )
    AND NOT EXISTS (
      SELECT 1 FROM pg_database d
      WHERE d.datname = current_database()
        AND d.datdba IN (login_role.oid, runtime_role.oid)
    )
    AND has_schema_privilege(session_user, 'public', 'USAGE')
    AND NOT has_schema_privilege(session_user, 'public', 'CREATE')
    AND has_table_privilege(session_user, 'public.hbg_users', 'SELECT')
    AND NOT has_table_privilege(session_user, 'public.hbg_users', 'UPDATE')
    AND NOT has_table_privilege(session_user, 'public.hbg_users', 'INSERT')
    AND NOT has_table_privilege(session_user, 'public.hbg_users', 'DELETE')
    AND has_column_privilege(session_user, 'public.hbg_users', 'active', 'UPDATE')
    AND has_column_privilege(session_user, 'public.hbg_users', 'updated_at', 'UPDATE')
    AND NOT has_column_privilege(session_user, 'public.hbg_users', 'role', 'UPDATE')
    AND NOT has_column_privilege(session_user, 'public.hbg_users', 'credential_hash', 'UPDATE')
    AND has_table_privilege(session_user, 'public.hbg_sessions', 'SELECT')
    AND has_table_privilege(session_user, 'public.hbg_sessions', 'INSERT')
    AND has_table_privilege(session_user, 'public.hbg_sessions', 'DELETE')
    AND has_table_privilege(session_user, 'public.hbg_development_sessions', 'SELECT')
    AND has_table_privilege(session_user, 'public.hbg_development_sessions', 'INSERT')
    AND NOT has_table_privilege(session_user, 'public.hbg_development_sessions', 'DELETE')
    AND has_column_privilege(session_user, 'public.hbg_development_sessions', 'ended_at', 'UPDATE')
    AND has_table_privilege(session_user, 'public.hbg_terminador_authorizations', 'SELECT')
    AND has_table_privilege(session_user, 'public.hbg_terminador_authorizations', 'INSERT')
    AND NOT has_table_privilege(session_user, 'public.hbg_terminador_authorizations', 'UPDATE')
    AND has_column_privilege(session_user, 'public.hbg_terminador_authorizations', 'state', 'UPDATE')
    AND NOT has_column_privilege(session_user, 'public.hbg_terminador_authorizations', 'proposal_hash', 'UPDATE')
    AND has_table_privilege(session_user, 'public.hbg_permission_grants', 'SELECT')
    AND has_table_privilege(session_user, 'public.hbg_permission_grants', 'INSERT')
    AND NOT has_table_privilege(session_user, 'public.hbg_permission_grants', 'UPDATE')
    AND has_column_privilege(session_user, 'public.hbg_permission_grants', 'revoked_at', 'UPDATE')
    AND NOT has_column_privilege(session_user, 'public.hbg_permission_grants', 'permission', 'UPDATE')
    AND has_table_privilege(session_user, 'public.hbg_applications', 'SELECT')
    AND has_table_privilege(session_user, 'public.hbg_applications', 'INSERT')
    AND NOT has_table_privilege(session_user, 'public.hbg_applications', 'UPDATE')
    AND has_column_privilege(session_user, 'public.hbg_applications', 'status', 'UPDATE')
    AND has_column_privilege(session_user, 'public.hbg_applications', 'updated_at', 'UPDATE')
    AND has_table_privilege(session_user, 'public.hbg_audit_events', 'SELECT')
    AND has_table_privilege(session_user, 'public.hbg_audit_events', 'INSERT')
    AND NOT has_table_privilege(session_user, 'public.hbg_audit_events', 'UPDATE')
    AND NOT has_table_privilege(session_user, 'public.hbg_audit_events', 'DELETE')
    AND NOT has_table_privilege(session_user, 'public.hbg_audit_events', 'TRUNCATE')
    AND NOT has_table_privilege(session_user, 'public.hbg_audit_events', 'TRIGGER')
    AND has_table_privilege(session_user, 'public.hbg_schema_migrations', 'SELECT')
    AND NOT has_table_privilege(session_user, 'public.hbg_schema_migrations', 'INSERT')
    AND NOT has_table_privilege(session_user, 'public.hbg_schema_migrations', 'UPDATE')
    AND NOT has_table_privilege(session_user, 'public.hbg_schema_migrations', 'DELETE')
    AND EXISTS (
      SELECT 1 FROM pg_trigger t
      WHERE t.tgrelid = 'public.hbg_audit_events'::regclass
        AND t.tgname = 'hbg_audit_events_reject_update_delete' AND t.tgenabled = 'A'
    )
    AND EXISTS (
      SELECT 1 FROM pg_trigger t
      WHERE t.tgrelid = 'public.hbg_audit_events'::regclass
        AND t.tgname = 'hbg_audit_events_reject_truncate' AND t.tgenabled = 'A'
    )
    AND NOT EXISTS (
      SELECT 1 FROM aclexplode(COALESCE(
        (SELECT relacl FROM pg_class WHERE oid = 'public.hbg_audit_events'::regclass),
        acldefault('r', (SELECT relowner FROM pg_class WHERE oid = 'public.hbg_audit_events'::regclass))
      )) acl
      WHERE acl.grantee = 0
        AND acl.privilege_type IN ('UPDATE','DELETE','TRUNCATE','TRIGGER')
    )
    AND NOT EXISTS (
      SELECT 1 FROM aclexplode(COALESCE(
        (SELECT relacl FROM pg_class WHERE oid = 'public.hbg_schema_migrations'::regclass),
        acldefault('r', (SELECT relowner FROM pg_class WHERE oid = 'public.hbg_schema_migrations'::regclass))
      )) acl WHERE acl.grantee = 0
    )
    AND NOT has_database_privilege(session_user, current_database(), 'TEMP')
    AND regexp_replace(current_setting('search_path'), '[[:space:]]+', '', 'g') = 'pg_catalog,public,pg_temp'
    AND NOT EXISTS (
      SELECT 1 FROM pg_default_acl d
      CROSS JOIN LATERAL aclexplode(d.defaclacl) a
      WHERE d.defaclrole IN ('hbg_object_owner'::regrole, 'hbg_owner'::regrole)
        AND a.grantee = 'hbg_runtime'::regrole
        AND a.privilege_type IN ('SELECT','INSERT','UPDATE','DELETE','USAGE')
    )
    AND NOT EXISTS (
      SELECT 1 FROM pg_default_acl d
      CROSS JOIN LATERAL aclexplode(d.defaclacl) a
      WHERE d.defaclrole IN ('hbg_object_owner'::regrole, 'hbg_owner'::regrole)
        AND d.defaclobjtype = 'f'
        AND a.grantee = 0 AND a.privilege_type = 'EXECUTE'
    )
    AND NOT EXISTS (
      SELECT 1 FROM pg_default_acl d
      CROSS JOIN LATERAL aclexplode(d.defaclacl) a
      WHERE d.defaclrole = 'hbg_object_owner'::regrole
        AND d.defaclobjtype IN ('r','S')
        AND a.grantee = 'hbg_runtime'::regrole
    )
    AS ready
  FROM pg_roles login_role
  CROSS JOIN pg_roles runtime_role
  WHERE login_role.rolname = session_user
    AND runtime_role.rolname = 'hbg_runtime'
`;

export class RuntimeRoleViolationError extends Error {
  constructor() {
    super("HBG API startup blocked: PostgreSQL identity, memberships, effective ACLs, default ACLs, TEMP, or search_path violate the runtime security policy.");
    this.name = "RuntimeRoleViolationError";
  }
}

export async function assertLeastPrivilegeRuntimeRole(database: RuntimeRoleQueryable): Promise<void> {
  const result = await database.query(RUNTIME_ROLE_READINESS_SQL);
  if (result.rows?.[0]?.ready !== true) throw new RuntimeRoleViolationError();
}
