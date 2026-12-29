-- Per-user HBG Core memory sync. No arbitrary namespaces or client-selected user IDs.
DO $$
BEGIN
  IF session_user <> 'hbg_migrator' OR current_user <> 'hbg_object_owner' THEN
    RAISE EXCEPTION '0006 requires session_user=hbg_migrator and current_user=hbg_object_owner';
  END IF;
  IF NOT pg_has_role('hbg_app_login', 'hbg_runtime', 'USAGE')
     OR pg_has_role('hbg_app_login', 'hbg_runtime', 'SET') THEN
    RAISE EXCEPTION 'hbg_app_login runtime membership is not valid';
  END IF;
END
$$;

CREATE TABLE public.hbg_sync_records (
  user_id uuid NOT NULL REFERENCES public.hbg_users(id) ON DELETE CASCADE,
  namespace text NOT NULL,
  payload jsonb NOT NULL,
  revision integer NOT NULL DEFAULT 1,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT hbg_sync_records_pkey PRIMARY KEY (user_id, namespace),
  CONSTRAINT hbg_sync_records_namespace_check CHECK (namespace = 'core-memory'),
  CONSTRAINT hbg_sync_records_payload_check CHECK (jsonb_typeof(payload) = 'object'),
  CONSTRAINT hbg_sync_records_revision_check CHECK (revision > 0)
);

REVOKE ALL PRIVILEGES ON TABLE public.hbg_sync_records FROM PUBLIC, hbg_runtime;
GRANT SELECT ON public.hbg_sync_records TO hbg_runtime;
GRANT INSERT (user_id, namespace, payload, revision) ON public.hbg_sync_records TO hbg_runtime;
GRANT UPDATE (payload, revision, updated_at) ON public.hbg_sync_records TO hbg_runtime;
REVOKE DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.hbg_sync_records FROM hbg_runtime;

DO $$
BEGIN
  IF (SELECT relowner FROM pg_class WHERE oid = 'public.hbg_sync_records'::regclass)
      <> 'hbg_object_owner'::regrole THEN
    RAISE EXCEPTION 'hbg_sync_records must be owned by hbg_object_owner';
  END IF;
  IF NOT has_table_privilege('hbg_runtime', 'public.hbg_sync_records', 'SELECT')
     OR NOT has_column_privilege('hbg_runtime', 'public.hbg_sync_records', 'user_id', 'INSERT')
     OR NOT has_column_privilege('hbg_runtime', 'public.hbg_sync_records', 'namespace', 'INSERT')
     OR NOT has_column_privilege('hbg_runtime', 'public.hbg_sync_records', 'payload', 'INSERT')
     OR NOT has_column_privilege('hbg_runtime', 'public.hbg_sync_records', 'revision', 'INSERT')
     OR NOT has_column_privilege('hbg_runtime', 'public.hbg_sync_records', 'payload', 'UPDATE')
     OR NOT has_column_privilege('hbg_runtime', 'public.hbg_sync_records', 'revision', 'UPDATE')
     OR NOT has_column_privilege('hbg_runtime', 'public.hbg_sync_records', 'updated_at', 'UPDATE')
     OR has_table_privilege('hbg_runtime', 'public.hbg_sync_records', 'DELETE')
     OR has_table_privilege('hbg_runtime', 'public.hbg_sync_records', 'TRUNCATE') THEN
    RAISE EXCEPTION 'hbg_sync_records runtime ACL is not least-privilege';
  END IF;
  IF has_column_privilege('hbg_runtime', 'public.hbg_sync_records', 'user_id', 'UPDATE')
     OR has_column_privilege('hbg_runtime', 'public.hbg_sync_records', 'namespace', 'UPDATE') THEN
    RAISE EXCEPTION 'runtime can unexpectedly change hbg_sync_records ownership columns';
  END IF;
END
$$;
