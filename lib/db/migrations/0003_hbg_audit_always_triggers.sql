-- Strengthen the audit append-only boundary against replication-role trigger bypass.
-- ALWAYS triggers also fire when session_replication_role is set to replica.
-- A table owner can still disable/drop triggers and a superuser remains trusted.
ALTER TABLE public.hbg_audit_events
  ENABLE ALWAYS TRIGGER hbg_audit_events_reject_update_delete;
ALTER TABLE public.hbg_audit_events
  ENABLE ALWAYS TRIGGER hbg_audit_events_reject_truncate;

REVOKE UPDATE, DELETE, TRUNCATE, TRIGGER
  ON TABLE public.hbg_audit_events
  FROM PUBLIC;
