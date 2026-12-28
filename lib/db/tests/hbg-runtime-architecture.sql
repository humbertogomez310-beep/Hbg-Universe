-- Run with psql as hbg_app_login against the isolated PostgreSQL 16 CI database.
DO $$
DECLARE
  item text;
  membership record;
BEGIN
  IF session_user <> 'hbg_app_login' OR current_user <> 'hbg_app_login' THEN
    RAISE EXCEPTION 'runtime identity mismatch: session_user=%, current_user=%', session_user, current_user;
  END IF;
  IF NOT pg_has_role(current_user, 'hbg_runtime', 'MEMBER')
     OR NOT pg_has_role(current_user, 'hbg_runtime', 'USAGE')
     OR pg_has_role(current_user, 'hbg_runtime', 'SET') THEN
    RAISE EXCEPTION 'runtime membership options are incorrect';
  END IF;
  SELECT * INTO membership FROM pg_auth_members
  WHERE roleid = 'hbg_runtime'::regrole AND member = 'hbg_app_login'::regrole;
  IF NOT FOUND OR membership.inherit_option IS DISTINCT FROM true
     OR membership.set_option IS DISTINCT FROM false
     OR membership.admin_option IS DISTINCT FROM false THEN
    RAISE EXCEPTION 'runtime membership row options are incorrect';
  END IF;
  IF has_database_privilege(current_user, current_database(), 'TEMP') THEN
    RAISE EXCEPTION 'runtime unexpectedly has TEMP privilege';
  END IF;
  IF current_setting('search_path') <> 'pg_catalog, public, pg_temp' THEN
    RAISE EXCEPTION 'unexpected runtime search_path: %', current_setting('search_path');
  END IF;
  IF has_table_privilege(current_user, 'public.hbg_users', 'UPDATE')
     OR has_table_privilege(current_user, 'public.hbg_users', 'DELETE')
     OR NOT has_column_privilege(current_user, 'public.hbg_users', 'active', 'UPDATE')
     OR NOT has_column_privilege(current_user, 'public.hbg_users', 'updated_at', 'UPDATE')
     OR has_column_privilege(current_user, 'public.hbg_users', 'role', 'UPDATE')
     OR has_column_privilege(current_user, 'public.hbg_users', 'credential_hash', 'UPDATE') THEN
    RAISE EXCEPTION 'hbg_users ACL does not enforce column-level UPDATE';
  END IF;
  IF has_table_privilege(current_user, 'public.hbg_terminador_authorizations', 'UPDATE')
     OR has_table_privilege(current_user, 'public.hbg_terminador_authorizations', 'DELETE')
     OR has_column_privilege(current_user, 'public.hbg_terminador_authorizations', 'state', 'UPDATE') IS NOT TRUE
     OR has_column_privilege(current_user, 'public.hbg_terminador_authorizations', 'proposal_hash', 'UPDATE') THEN
    RAISE EXCEPTION 'authorization ACL does not enforce column-level UPDATE';
  END IF;
  IF has_table_privilege(current_user, 'public.hbg_permission_grants', 'UPDATE')
     OR has_column_privilege(current_user, 'public.hbg_permission_grants', 'revoked_at', 'UPDATE') IS NOT TRUE
     OR has_column_privilege(current_user, 'public.hbg_permission_grants', 'permission', 'UPDATE') THEN
    RAISE EXCEPTION 'permission grant ACL does not enforce column-level UPDATE';
  END IF;
  IF has_table_privilege(current_user, 'public.hbg_audit_events', 'UPDATE')
     OR has_table_privilege(current_user, 'public.hbg_audit_events', 'DELETE')
     OR has_table_privilege(current_user, 'public.hbg_audit_events', 'TRUNCATE')
     OR has_table_privilege(current_user, 'public.hbg_audit_events', 'TRIGGER')
     OR NOT has_table_privilege(current_user, 'public.hbg_audit_events', 'INSERT') THEN
    RAISE EXCEPTION 'audit ACL is not append-only';
  END IF;
  IF has_table_privilege(current_user, 'public.hbg_schema_migrations', 'INSERT')
     OR has_table_privilege(current_user, 'public.hbg_schema_migrations', 'UPDATE')
     OR has_table_privilege(current_user, 'public.hbg_schema_migrations', 'DELETE') THEN
    RAISE EXCEPTION 'runtime can mutate migration metadata';
  END IF;
  FOREACH item IN ARRAY ARRAY[
    'hbg_users','hbg_sessions','hbg_permission_grants','hbg_terminador_authorizations'
  ] LOOP
    BEGIN
      EXECUTE format('CREATE TEMP TABLE %I (shadowed boolean)', item);
      RAISE EXCEPTION 'runtime unexpectedly created temporary shadow table %', item;
    EXCEPTION WHEN insufficient_privilege THEN
      NULL;
    END;
    IF to_regclass(item) IS DISTINCT FROM to_regclass('public.' || item) THEN
      RAISE EXCEPTION 'unqualified relation % does not resolve to public schema', item;
    END IF;
  END LOOP;
END
$$;
SELECT session_user AS session_user, current_user AS current_user,
       current_setting('search_path') AS search_path,
       pg_has_role(current_user, 'hbg_runtime', 'USAGE') AS runtime_usage,
       pg_has_role(current_user, 'hbg_runtime', 'SET') AS runtime_set;
