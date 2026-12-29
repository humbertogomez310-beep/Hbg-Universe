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
  -- Exercise the actual allowed DML paths under hbg_app_login.
  PERFORM id FROM public.hbg_users WHERE username = 'ci-owner-fixture' FOR UPDATE;
  UPDATE public.hbg_users SET active = true, updated_at = now()
    WHERE username = 'ci-owner-fixture';

  BEGIN
    UPDATE public.hbg_users SET role = 'system' WHERE username = 'ci-owner-fixture';
    RAISE EXCEPTION 'runtime unexpectedly updated hbg_users.role';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    UPDATE public.hbg_users SET credential_hash = 'forbidden' WHERE username = 'ci-owner-fixture';
    RAISE EXCEPTION 'runtime unexpectedly updated hbg_users.credential_hash';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  INSERT INTO public.hbg_sessions(token_hash, user_id, expires_at)
    VALUES ('ci-runtime-session', (SELECT id FROM public.hbg_users WHERE username='ci-owner-fixture'), now() + interval '1 hour');
  IF NOT EXISTS (
    SELECT 1 FROM public.hbg_sessions s JOIN public.hbg_users u ON u.id=s.user_id
    WHERE s.token_hash='ci-runtime-session' AND u.username='ci-owner-fixture'
  ) THEN RAISE EXCEPTION 'runtime session insert/join/select failed'; END IF;
  DELETE FROM public.hbg_sessions WHERE token_hash='ci-runtime-session';

  INSERT INTO public.hbg_development_sessions(token_hash,user_id,purpose,expires_at)
    VALUES ('ci-runtime-dev-session',(SELECT id FROM public.hbg_users WHERE username='ci-owner-fixture'),'CI ACL test',now()+interval '1 hour');
  UPDATE public.hbg_development_sessions SET ended_at=now() WHERE token_hash='ci-runtime-dev-session';

  INSERT INTO public.hbg_permission_grants(
    owner_user_id,granted_by_user_id,development_session_token_hash,
    permission,resource_path,reason,expires_at
  ) VALUES (
    (SELECT id FROM public.hbg_users WHERE username='ci-owner-fixture'),
    (SELECT id FROM public.hbg_users WHERE username='ci-owner-fixture'),
    'ci-runtime-dev-session','universe.code.modify','ci/fixture.ts','CI ACL test',now()+interval '1 hour'
  );
  UPDATE public.hbg_permission_grants SET revoked_at=now()
    WHERE resource_path='ci/fixture.ts';
  BEGIN
    UPDATE public.hbg_permission_grants SET permission='universe.read'
      WHERE resource_path='ci/fixture.ts';
    RAISE EXCEPTION 'runtime unexpectedly updated permission field';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  INSERT INTO public.hbg_terminador_authorizations(
    owner_user_id,session_token_hash,development_session_token_hash,
    operation,resource,application_id,workspace,parameters,requested_permissions,
    proposal_hash,reason,state,expires_at
  ) VALUES (
    (SELECT id FROM public.hbg_users WHERE username='ci-owner-fixture'),
    'ci-runtime-session-hash','ci-runtime-dev-session','ci.test','fixture',
    'ci-fixture-app','ci-workspace','{}'::jsonb,'[]'::jsonb,
    repeat('a',64),'CI ACL test','pending',now()+interval '1 hour'
  );
  UPDATE public.hbg_terminador_authorizations SET state='approved', approved_at=now()
    WHERE proposal_hash=repeat('a',64);
  BEGIN
    UPDATE public.hbg_terminador_authorizations SET proposal_hash=repeat('b',64)
      WHERE proposal_hash=repeat('a',64);
    RAISE EXCEPTION 'runtime unexpectedly updated proposal_hash';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  INSERT INTO public.hbg_applications(id,name,version,status,capabilities)
    VALUES ('ci-runtime-acl-app','CI ACL fixture','test','active','[]'::jsonb);
  UPDATE public.hbg_applications SET status='disabled',updated_at=now()
    WHERE id='ci-runtime-acl-app';
  BEGIN
    UPDATE public.hbg_applications SET name='forbidden'
      WHERE id='ci-runtime-acl-app';
    RAISE EXCEPTION 'runtime unexpectedly updated application name';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  INSERT INTO public.hbg_sync_records(user_id,namespace,payload,revision)
    VALUES ((SELECT id FROM public.hbg_users WHERE username='ci-owner-fixture'),
      'core-memory','{"version":2,"entries":{}}'::jsonb,1);
  UPDATE public.hbg_sync_records SET payload='{"version":2,"entries":{}}'::jsonb,
    revision=2,updated_at=now()
    WHERE user_id=(SELECT id FROM public.hbg_users WHERE username='ci-owner-fixture')
      AND namespace='core-memory';
  BEGIN
    UPDATE public.hbg_sync_records SET user_id=gen_random_uuid()
      WHERE namespace='core-memory';
    RAISE EXCEPTION 'runtime unexpectedly updated sync ownership';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    DELETE FROM public.hbg_sync_records WHERE namespace='core-memory';
    RAISE EXCEPTION 'runtime unexpectedly deleted sync record';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  INSERT INTO public.hbg_audit_events(action,resource,result)
    VALUES ('ci.runtime.acl.test','fixture','success');
  BEGIN
    UPDATE public.hbg_audit_events SET resource='tampered'
      WHERE action='ci.runtime.acl.test';
    RAISE EXCEPTION 'runtime unexpectedly updated audit row';
  EXCEPTION WHEN insufficient_privilege OR SQLSTATE '55000' THEN NULL;
  END;

  FOREACH item IN ARRAY ARRAY[
    'hbg_users','hbg_sessions','hbg_permission_grants','hbg_terminador_authorizations','hbg_sync_records'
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
