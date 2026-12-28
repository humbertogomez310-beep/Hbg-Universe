-- Verify defaults under both effective object creators. All objects are rolled back.
BEGIN;
SET LOCAL ROLE hbg_owner;
CREATE TABLE public.ci_default_acl_owner_table (id integer);
CREATE SEQUENCE public.ci_default_acl_owner_sequence;
CREATE FUNCTION public.ci_default_acl_owner_function() RETURNS integer
LANGUAGE sql AS $$ SELECT 1 $$;
DO $$
DECLARE table_oid regclass := 'public.ci_default_acl_owner_table'::regclass;
DECLARE sequence_oid regclass := 'public.ci_default_acl_owner_sequence'::regclass;
DECLARE function_oid regprocedure := 'public.ci_default_acl_owner_function()'::regprocedure;
BEGIN
  IF has_table_privilege('hbg_runtime', table_oid, 'SELECT')
     OR has_table_privilege('hbg_runtime', table_oid, 'INSERT')
     OR has_table_privilege('hbg_runtime', table_oid, 'UPDATE')
     OR has_table_privilege('hbg_runtime', table_oid, 'DELETE') THEN
    RAISE EXCEPTION 'hbg_owner future table received runtime privileges';
  END IF;
  IF has_sequence_privilege('hbg_runtime', sequence_oid, 'USAGE')
     OR has_sequence_privilege('hbg_runtime', sequence_oid, 'SELECT')
     OR has_sequence_privilege('hbg_runtime', sequence_oid, 'UPDATE') THEN
    RAISE EXCEPTION 'hbg_owner future sequence received runtime privileges';
  END IF;
  IF EXISTS (
    SELECT 1 FROM pg_proc p
    CROSS JOIN LATERAL aclexplode(COALESCE(p.proacl, acldefault('f', p.proowner))) a
    WHERE p.oid = function_oid AND a.grantee = 0 AND a.privilege_type = 'EXECUTE'
  ) THEN
    RAISE EXCEPTION 'hbg_owner future function retained PUBLIC EXECUTE';
  END IF;
END
$$;
ROLLBACK;

BEGIN;
SET LOCAL ROLE hbg_object_owner;
CREATE TABLE public.ci_default_acl_object_owner_table (id integer);
CREATE SEQUENCE public.ci_default_acl_object_owner_sequence;
CREATE FUNCTION public.ci_default_acl_object_owner_function() RETURNS integer
LANGUAGE sql AS $$ SELECT 1 $$;
DO $$
DECLARE table_oid regclass := 'public.ci_default_acl_object_owner_table'::regclass;
DECLARE sequence_oid regclass := 'public.ci_default_acl_object_owner_sequence'::regclass;
DECLARE function_oid regprocedure := 'public.ci_default_acl_object_owner_function()'::regprocedure;
BEGIN
  IF has_table_privilege('hbg_runtime', table_oid, 'SELECT')
     OR has_table_privilege('hbg_runtime', table_oid, 'INSERT')
     OR has_table_privilege('hbg_runtime', table_oid, 'UPDATE')
     OR has_table_privilege('hbg_runtime', table_oid, 'DELETE') THEN
    RAISE EXCEPTION 'hbg_object_owner future table received runtime privileges';
  END IF;
  IF has_sequence_privilege('hbg_runtime', sequence_oid, 'USAGE')
     OR has_sequence_privilege('hbg_runtime', sequence_oid, 'SELECT')
     OR has_sequence_privilege('hbg_runtime', sequence_oid, 'UPDATE') THEN
    RAISE EXCEPTION 'hbg_object_owner future sequence received runtime privileges';
  END IF;
  IF EXISTS (
    SELECT 1 FROM pg_proc p
    CROSS JOIN LATERAL aclexplode(COALESCE(p.proacl, acldefault('f', p.proowner))) a
    WHERE p.oid = function_oid AND a.grantee = 0 AND a.privilege_type = 'EXECUTE'
  ) THEN
    RAISE EXCEPTION 'hbg_object_owner future function retained PUBLIC EXECUTE';
  END IF;
END
$$;
ROLLBACK;
