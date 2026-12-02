-- Make HBG audit events append-only at the database boundary.
-- Keep actor_user_id as a historical identifier rather than a cascading user FK.
DO $$
DECLARE
  audit_actor_fk text;
BEGIN
  FOR audit_actor_fk IN
    SELECT c.conname
    FROM pg_constraint AS c
    JOIN pg_attribute AS a
      ON a.attrelid = c.conrelid
     AND a.attnum = ANY(c.conkey)
    WHERE c.conrelid = 'public.hbg_audit_events'::regclass
      AND c.confrelid = 'public.hbg_users'::regclass
      AND c.contype = 'f'
      AND a.attname = 'actor_user_id'
  LOOP
    EXECUTE format(
      'ALTER TABLE public.hbg_audit_events DROP CONSTRAINT %I',
      audit_actor_fk
    );
  END LOOP;
END $$;

CREATE OR REPLACE FUNCTION public.hbg_reject_audit_event_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION
    'hbg_audit_events is append-only; % is not permitted',
    TG_OP
    USING ERRCODE = '55000';
END;
$$;

DROP TRIGGER IF EXISTS hbg_audit_events_reject_update_delete
  ON public.hbg_audit_events;
CREATE TRIGGER hbg_audit_events_reject_update_delete
  BEFORE UPDATE OR DELETE ON public.hbg_audit_events
  FOR EACH ROW
  EXECUTE FUNCTION public.hbg_reject_audit_event_mutation();

DROP TRIGGER IF EXISTS hbg_audit_events_reject_truncate
  ON public.hbg_audit_events;
CREATE TRIGGER hbg_audit_events_reject_truncate
  BEFORE TRUNCATE ON public.hbg_audit_events
  FOR EACH STATEMENT
  EXECUTE FUNCTION public.hbg_reject_audit_event_mutation();

REVOKE UPDATE, DELETE, TRUNCATE ON TABLE public.hbg_audit_events FROM PUBLIC;
