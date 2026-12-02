-- Non-login capability role for the HBG API process.
-- The deployment administrator creates a separate LOGIN role and grants it membership.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'hbg_runtime') THEN
    EXECUTE 'CREATE ROLE hbg_runtime NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS';
  END IF;
END
$$;

ALTER ROLE hbg_runtime
  NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS INHERIT;

GRANT USAGE ON SCHEMA public TO hbg_runtime;
REVOKE CREATE ON SCHEMA public FROM hbg_runtime;

-- Rebuild the capability set deterministically when the migration is applied.
REVOKE ALL PRIVILEGES ON ALL TABLES IN SCHEMA public FROM hbg_runtime;
REVOKE ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public FROM hbg_runtime;

GRANT SELECT, INSERT, UPDATE, DELETE
  ON TABLE
    public.hbg_users,
    public.hbg_sessions,
    public.hbg_development_sessions,
    public.hbg_terminador_authorizations,
    public.hbg_permission_grants,
    public.hbg_applications
  TO hbg_runtime;

-- Audit history is append-only for the runtime API: read and append only.
GRANT SELECT, INSERT ON TABLE public.hbg_audit_events TO hbg_runtime;
GRANT SELECT ON TABLE public.hbg_schema_migrations TO hbg_runtime;
