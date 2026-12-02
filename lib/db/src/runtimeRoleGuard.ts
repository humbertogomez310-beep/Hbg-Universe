interface RuntimeRoleQueryResult {
  rows?: Array<{ ready?: boolean }>;
}

interface RuntimeRoleQueryable {
  query(sql: string): Promise<RuntimeRoleQueryResult>;
}

const RUNTIME_ROLE_READINESS_SQL = `
  SELECT
    role_info.rolcanlogin
    AND role_info.rolinherit
    AND NOT role_info.rolsuper
    AND NOT role_info.rolcreatedb
    AND NOT role_info.rolcreaterole
    AND NOT role_info.rolreplication
    AND NOT role_info.rolbypassrls
    AND EXISTS (
      SELECT 1
      FROM pg_roles AS runtime_role
      WHERE runtime_role.rolname = 'hbg_runtime'
        AND NOT runtime_role.rolcanlogin
        AND NOT runtime_role.rolsuper
        AND NOT runtime_role.rolcreatedb
        AND NOT runtime_role.rolcreaterole
        AND NOT runtime_role.rolreplication
        AND NOT runtime_role.rolbypassrls
        AND NOT EXISTS (
          SELECT 1 FROM pg_class AS owned_object
          WHERE owned_object.relowner = runtime_role.oid
        )
        AND NOT EXISTS (
          SELECT 1 FROM pg_namespace AS owned_schema
          WHERE owned_schema.nspowner = runtime_role.oid
        )
        AND NOT EXISTS (
          SELECT 1 FROM pg_database AS owned_database
          WHERE owned_database.datname = current_database()
            AND owned_database.datdba = runtime_role.oid
        )
    )
    AND EXISTS (
      SELECT 1
      FROM pg_roles AS runtime_membership
      WHERE runtime_membership.rolname = 'hbg_runtime'
        AND pg_has_role(current_user, runtime_membership.oid, 'MEMBER')
    )
    AND pg_get_userbyid(audit_table.relowner) <> current_user
    AND NOT pg_has_role(current_user, pg_get_userbyid(audit_table.relowner), 'MEMBER')
    AND NOT EXISTS (
      SELECT 1 FROM pg_class AS owned_object
      WHERE owned_object.relowner = role_info.oid
    )
    AND NOT EXISTS (
      SELECT 1 FROM pg_namespace AS owned_schema
      WHERE owned_schema.nspowner = role_info.oid
    )
    AND NOT EXISTS (
      SELECT 1 FROM pg_database AS owned_database
      WHERE owned_database.datname = current_database()
        AND owned_database.datdba = role_info.oid
    )
    AND has_table_privilege(current_user, audit_table.oid, 'SELECT')
    AND has_table_privilege(current_user, audit_table.oid, 'INSERT')
    AND NOT has_table_privilege(current_user, audit_table.oid, 'UPDATE')
    AND NOT has_table_privilege(current_user, audit_table.oid, 'DELETE')
    AND NOT has_table_privilege(current_user, audit_table.oid, 'TRUNCATE')
    AND NOT has_table_privilege(current_user, audit_table.oid, 'TRIGGER')
    AND NOT EXISTS (
      SELECT 1
      FROM aclexplode(COALESCE(
        audit_table.relacl,
        acldefault('r', audit_table.relowner)
      )) AS audit_acl
      WHERE audit_acl.grantee = 0
    )
    AND EXISTS (
      SELECT 1
      FROM pg_class AS migration_table
      WHERE migration_table.oid = to_regclass('public.hbg_schema_migrations')
        AND has_table_privilege(current_user, migration_table.oid, 'SELECT')
        AND NOT has_table_privilege(current_user, migration_table.oid, 'INSERT')
        AND NOT has_table_privilege(current_user, migration_table.oid, 'UPDATE')
        AND NOT has_table_privilege(current_user, migration_table.oid, 'DELETE')
        AND NOT EXISTS (
          SELECT 1
          FROM aclexplode(COALESCE(
            migration_table.relacl,
            acldefault('r', migration_table.relowner)
          )) AS migration_acl
          WHERE migration_acl.grantee = 0
        )
    )
    AND NOT has_schema_privilege(current_user, 'public', 'CREATE')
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
  JOIN pg_class AS audit_table
    ON audit_table.oid = to_regclass('public.hbg_audit_events')
  WHERE role_info.rolname = current_user
`;

export class RuntimeRoleViolationError extends Error {
  constructor() {
    super(
      "HBG API startup blocked: PostgreSQL login must be a non-owner, non-privileged member of hbg_runtime with append-only audit access.",
    );
    this.name = "RuntimeRoleViolationError";
  }
}

export async function assertLeastPrivilegeRuntimeRole(database: RuntimeRoleQueryable): Promise<void> {
  const result = await database.query(RUNTIME_ROLE_READINESS_SQL);
  if (result.rows?.[0]?.ready !== true) {
    throw new RuntimeRoleViolationError();
  }
}
