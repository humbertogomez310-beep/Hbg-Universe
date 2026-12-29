import { Router, type IRouter } from "express";
import { HealthCheckResponse } from "@workspace/api-zod";
import { assertRuntimeDatabaseRole, pool } from "@workspace/db";
import { logger } from "../lib/logger";
import { healthMonitor } from "../lib/healthMonitor";

const router: IRouter = Router();

router.get("/healthz", async (req, res) => {
  const startedAt = Date.now();
  try {
    // Startup and health share exactly the same identity/effective-privilege gate.
    await assertRuntimeDatabaseRole();

    const result = await pool.query(`
      SELECT
        true AS database_connected,
        to_regclass('public.hbg_users') IS NOT NULL AS users,
        to_regclass('public.hbg_sync_records') IS NOT NULL AS sync_records,
        to_regclass('public.hbg_sessions') IS NOT NULL AS sessions,
        to_regclass('public.hbg_development_sessions') IS NOT NULL AS development_sessions,
        to_regclass('public.hbg_audit_events') IS NOT NULL AS audit_events,
        to_regclass('public.hbg_terminador_authorizations') IS NOT NULL AS terminador_authorizations,
        to_regclass('public.hbg_permission_grants') IS NOT NULL AS permission_grants,
        to_regclass('public.hbg_applications') IS NOT NULL AS applications,
        to_regclass('public.hbg_schema_migrations') IS NOT NULL AS schema_migrations,
        EXISTS (SELECT 1 FROM public.hbg_schema_migrations WHERE version = '0001_hbg_core.sql') AS migration_0001,
        EXISTS (SELECT 1 FROM public.hbg_schema_migrations WHERE version = '0002_hbg_audit_append_only.sql') AS migration_0002,
        EXISTS (SELECT 1 FROM public.hbg_schema_migrations WHERE version = '0003_hbg_audit_always_triggers.sql') AS migration_0003,
        EXISTS (SELECT 1 FROM public.hbg_schema_migrations WHERE version = '0004_hbg_runtime_role.sql') AS migration_0004,
        EXISTS (SELECT 1 FROM public.hbg_schema_migrations WHERE version = '0005_hbg_role_architecture.sql') AS migration_0005,
        EXISTS (SELECT 1 FROM public.hbg_schema_migrations WHERE version = '0006_hbg_device_sync.sql') AS migration_0006,
        (
          SELECT count(*) = 2
          FROM pg_trigger
          WHERE tgrelid = 'public.hbg_audit_events'::regclass
            AND NOT tgisinternal AND tgenabled = 'A'
            AND tgname IN ('hbg_audit_events_reject_update_delete', 'hbg_audit_events_reject_truncate')
        ) AS audit_triggers,
        (
          SELECT count(*) >= 6 FROM public.hbg_applications
          WHERE id IN ('hbg-core','hbg-auth','universo','instinto','vibra','terminador')
        ) AS registry_seeded
    `);
    const schemaReady = Boolean(result.rows[0]) && Object.values(result.rows[0]).every((value) => value === true);
    const durationMs = Date.now() - startedAt;

    if (!schemaReady) {
      healthMonitor.record({ ok: false, code: "DATABASE_SCHEMA_NOT_READY" });
      logger.warn({
        event: "hbg.health.check_failed",
        code: "DATABASE_SCHEMA_NOT_READY",
        requestId: req.id,
        durationMs,
      }, "HBG database schema is not ready");
      res.status(503).json({ status: "unavailable", code: "DATABASE_SCHEMA_NOT_READY" });
      return;
    }

    healthMonitor.record({ ok: true });
    logger.debug({
      event: "hbg.health.check",
      status: "ok",
      requestId: req.id,
      durationMs,
    }, "HBG readiness check passed");
    res.json(HealthCheckResponse.parse({ status: "ok" }));
  } catch (error) {
    const durationMs = Date.now() - startedAt;
    healthMonitor.record({ ok: false, code: "DATABASE_UNAVAILABLE" });
    logger.warn({
      event: "hbg.health.check_failed",
      err: error,
      code: "DATABASE_UNAVAILABLE",
      requestId: req.id,
      durationMs,
    }, "HBG health check failed");
    res.status(503).json({ status: "unavailable", code: "DATABASE_UNAVAILABLE" });
  }
});

export default router;
