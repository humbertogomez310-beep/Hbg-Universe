-- Administrative bootstrap for an isolated HBG PostgreSQL 16 database.
-- Run only as a database administrator. This file contains no credentials.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'hbg_owner') THEN
    CREATE ROLE hbg_owner LOGIN CREATEROLE CREATEDB REPLICATION BYPASSRLS;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'hbg_object_owner') THEN
    CREATE ROLE hbg_object_owner NOLOGIN INHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'hbg_migrator') THEN
    CREATE ROLE hbg_migrator LOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'hbg_runtime') THEN
    CREATE ROLE hbg_runtime NOLOGIN INHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'hbg_app_login') THEN
    CREATE ROLE hbg_app_login LOGIN INHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
  END IF;
END
$$;

ALTER ROLE hbg_owner LOGIN CREATEROLE CREATEDB REPLICATION BYPASSRLS NOSUPERUSER;
ALTER ROLE hbg_object_owner NOLOGIN INHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
ALTER ROLE hbg_migrator LOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
ALTER ROLE hbg_runtime NOLOGIN INHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
ALTER ROLE hbg_app_login LOGIN INHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;

REVOKE hbg_object_owner FROM hbg_migrator;
GRANT hbg_object_owner TO hbg_migrator WITH INHERIT FALSE, SET TRUE, ADMIN FALSE;
GRANT hbg_object_owner TO hbg_owner WITH INHERIT FALSE, SET TRUE, ADMIN TRUE;
REVOKE hbg_runtime FROM hbg_app_login;
GRANT hbg_runtime TO hbg_app_login WITH INHERIT TRUE, SET FALSE, ADMIN FALSE;

DO $ BEGIN EXECUTE format('ALTER DATABASE %I OWNER TO hbg_owner', current_database()); END $;

GRANT USAGE, CREATE ON SCHEMA public TO hbg_object_owner;
REVOKE CREATE ON SCHEMA public FROM PUBLIC, hbg_runtime, hbg_app_login;

-- The legacy 0001-0004 bootstrap created these objects under the admin login.
-- Transfer application objects and migration metadata to the dedicated NOLOGIN owner.
DO $$
DECLARE item record;
BEGIN
  FOR item IN
    SELECT c.oid::regclass AS object_name, c.relkind
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public'
      AND c.relkind IN ('r', 'p')
      AND c.relname IN (
        'hbg_users', 'hbg_sessions', 'hbg_development_sessions',
        'hbg_terminador_authorizations', 'hbg_permission_grants',
        'hbg_applications', 'hbg_audit_events', 'hbg_schema_migrations'
      )
  LOOP
    EXECUTE format('ALTER TABLE %s OWNER TO hbg_object_owner', item.object_name);
  END LOOP;

  FOR item IN
    SELECT c.oid::regclass AS object_name
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind = 'S'
  LOOP
    EXECUTE format('ALTER SEQUENCE %s OWNER TO hbg_object_owner', item.object_name);
  END LOOP;

  FOR item IN
    SELECT p.oid::regprocedure AS object_name
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
  LOOP
    EXECUTE format('ALTER FUNCTION %s OWNER TO hbg_object_owner', item.object_name);
  END LOOP;
END
$$;

-- No future object created by either administrative identity is automatically
-- granted to the runtime group. Function EXECUTE is revoked globally per creator.
ALTER DEFAULT PRIVILEGES FOR ROLE hbg_owner REVOKE ALL ON TABLES FROM hbg_runtime;
ALTER DEFAULT PRIVILEGES FOR ROLE hbg_owner REVOKE ALL ON SEQUENCES FROM hbg_runtime;
ALTER DEFAULT PRIVILEGES FOR ROLE hbg_owner REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;
ALTER DEFAULT PRIVILEGES FOR ROLE hbg_object_owner REVOKE ALL ON TABLES FROM hbg_runtime;
ALTER DEFAULT PRIVILEGES FOR ROLE hbg_object_owner REVOKE ALL ON SEQUENCES FROM hbg_runtime;
ALTER DEFAULT PRIVILEGES FOR ROLE hbg_object_owner REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;

DO $$
BEGIN
  EXECUTE format('REVOKE TEMP ON DATABASE %I FROM PUBLIC', current_database());
  EXECUTE format('REVOKE TEMP ON DATABASE %I FROM hbg_runtime', current_database());
  EXECUTE format('REVOKE TEMP ON DATABASE %I FROM hbg_app_login', current_database());
END
$$;

ALTER ROLE hbg_app_login SET search_path = pg_catalog, public, pg_temp;
ALTER ROLE hbg_migrator SET search_path = pg_catalog, public;
ALTER ROLE hbg_object_owner SET search_path = pg_catalog, public;
ALTER ROLE hbg_owner SET search_path = pg_catalog, public;

-- CI-only passwords are assigned by the workflow after this script runs.
