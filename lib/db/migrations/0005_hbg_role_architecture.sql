-- HBG role architecture and least-privilege runtime ACL.
-- This migration must execute with session_user=hbg_migrator and
-- current_user=hbg_object_owner. Role creation is an administrative bootstrap.
DO $$
BEGIN
  IF session_user <> 'hbg_migrator' OR current_user <> 'hbg_object_owner' THEN
    RAISE EXCEPTION '0005 requires session_user=hbg_migrator and current_user=hbg_object_owner';
  END IF;
  IF (SELECT rolcanlogin FROM pg_roles WHERE rolname = 'hbg_runtime') IS DISTINCT FROM false THEN
    RAISE EXCEPTION 'hbg_runtime must be NOLOGIN before applying 0005';
  END IF;
  IF (SELECT rolcanlogin FROM pg_roles WHERE rolname = 'hbg_app_login') IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'hbg_app_login must exist as LOGIN before applying 0005';
  END IF;
  IF NOT pg_has_role('hbg_app_login', 'hbg_runtime', 'MEMBER')
     OR NOT pg_has_role('hbg_app_login', 'hbg_runtime', 'USAGE')
     OR pg_has_role('hbg_app_login', 'hbg_runtime', 'SET') THEN
    RAISE EXCEPTION 'hbg_app_login membership options do not match MEMBER/INHERIT/SET policy';
  END IF;
  IF NOT pg_has_role('hbg_migrator', 'hbg_object_owner', 'MEMBER')
     OR NOT pg_has_role('hbg_migrator', 'hbg_object_owner', 'SET')
     OR pg_has_role('hbg_migrator', 'hbg_object_owner', 'USAGE') THEN
    RAISE EXCEPTION 'hbg_migrator membership options do not match SET-only policy';
  END IF;
END
$$;

GRANT USAGE ON SCHEMA public TO hbg_runtime;
REVOKE CREATE ON SCHEMA public FROM PUBLIC, hbg_runtime, hbg_app_login;

REVOKE ALL PRIVILEGES ON TABLE
  public.hbg_users,
  public.hbg_sessions,
  public.hbg_development_sessions,
  public.hbg_terminador_authorizations,
  public.hbg_permission_grants,
  public.hbg_applications,
  public.hbg_audit_events,
  public.hbg_schema_migrations
FROM hbg_runtime;

REVOKE ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public FROM hbg_runtime;
REVOKE ALL PRIVILEGES ON ALL FUNCTIONS IN SCHEMA public FROM PUBLIC;

-- Read access is required by current Drizzle projections, joins, WHERE clauses,
-- RETURNING and SELECT FOR UPDATE queries. No column-level SELECT narrowing yet.
GRANT SELECT ON
  public.hbg_users,
  public.hbg_sessions,
  public.hbg_development_sessions,
  public.hbg_terminador_authorizations,
  public.hbg_permission_grants,
  public.hbg_applications,
  public.hbg_audit_events,
  public.hbg_schema_migrations
TO hbg_runtime;

GRANT INSERT ON
  public.hbg_sessions,
  public.hbg_development_sessions,
  public.hbg_terminador_authorizations,
  public.hbg_permission_grants,
  public.hbg_applications,
  public.hbg_audit_events
TO hbg_runtime;

GRANT DELETE ON public.hbg_sessions TO hbg_runtime;

REVOKE UPDATE ON public.hbg_users FROM hbg_runtime;
GRANT UPDATE (active, updated_at) ON public.hbg_users TO hbg_runtime;

REVOKE UPDATE ON public.hbg_development_sessions FROM hbg_runtime;
GRANT UPDATE (ended_at) ON public.hbg_development_sessions TO hbg_runtime;

REVOKE UPDATE ON public.hbg_terminador_authorizations FROM hbg_runtime;
GRANT UPDATE (
  state, approved_at, approved_by_user_id, approval_session_token_hash,
  denied_at, revoked_at, consumed_at
) ON public.hbg_terminador_authorizations TO hbg_runtime;

REVOKE UPDATE ON public.hbg_permission_grants FROM hbg_runtime;
GRANT UPDATE (revoked_at) ON public.hbg_permission_grants TO hbg_runtime;

REVOKE UPDATE ON public.hbg_applications FROM hbg_runtime;
GRANT UPDATE (status, updated_at) ON public.hbg_applications TO hbg_runtime;

-- Existing append-only triggers remain enabled ALWAYS. Runtime receives no
-- UPDATE/DELETE/TRUNCATE/TRIGGER privileges on the audit table.
REVOKE UPDATE, DELETE, TRUNCATE, TRIGGER ON public.hbg_audit_events FROM hbg_runtime;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, TRIGGER ON public.hbg_schema_migrations FROM hbg_runtime;

-- Defaults are creator-specific. Revoke runtime table/sequence defaults for
-- the effective object creator and PUBLIC EXECUTE on future routines.
ALTER DEFAULT PRIVILEGES FOR ROLE hbg_object_owner REVOKE ALL ON TABLES FROM hbg_runtime;
ALTER DEFAULT PRIVILEGES FOR ROLE hbg_object_owner REVOKE ALL ON SEQUENCES FROM hbg_runtime;
ALTER DEFAULT PRIVILEGES FOR ROLE hbg_object_owner REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;

DO $$
DECLARE item record;
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_default_acl d
    CROSS JOIN LATERAL aclexplode(d.defaclacl) a
    WHERE d.defaclrole = 'hbg_object_owner'::regrole
      AND a.grantee = 'hbg_runtime'::regrole
      AND a.privilege_type IN ('SELECT','INSERT','UPDATE','DELETE','USAGE')
  ) THEN
    RAISE EXCEPTION 'runtime default privileges remain for hbg_object_owner';
  END IF;
  IF EXISTS (
    SELECT 1 FROM pg_default_acl d
    CROSS JOIN LATERAL aclexplode(d.defaclacl) a
    WHERE d.defaclrole = 'hbg_object_owner'::regrole
      AND d.defaclobjtype = 'f'
      AND a.grantee = 0
      AND a.privilege_type = 'EXECUTE'
  ) THEN
    RAISE EXCEPTION 'PUBLIC EXECUTE default remains for hbg_object_owner';
  END IF;
  IF EXISTS (
    SELECT 1 FROM pg_class c
    WHERE c.oid IN (
      'public.hbg_users'::regclass, 'public.hbg_sessions'::regclass,
      'public.hbg_development_sessions'::regclass,
      'public.hbg_terminador_authorizations'::regclass,
      'public.hbg_permission_grants'::regclass, 'public.hbg_applications'::regclass,
      'public.hbg_audit_events'::regclass, 'public.hbg_schema_migrations'::regclass
    )
    AND c.relowner <> 'hbg_object_owner'::regrole
  ) THEN
    RAISE EXCEPTION 'one or more HBG tables are not owned by hbg_object_owner';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger
    WHERE tgrelid = 'public.hbg_audit_events'::regclass
      AND tgname = 'hbg_audit_events_reject_update_delete'
      AND tgenabled = 'A'
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_trigger
    WHERE tgrelid = 'public.hbg_audit_events'::regclass
      AND tgname = 'hbg_audit_events_reject_truncate'
      AND tgenabled = 'A'
  ) THEN
    RAISE EXCEPTION 'append-only audit triggers are missing or not ALWAYS enabled';
  END IF;
END
$$;

ALTER ROLE hbg_app_login SET search_path = pg_catalog, public, pg_temp;
