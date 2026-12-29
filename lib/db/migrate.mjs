import { createHash } from "node:crypto";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { migrationDatabaseUrl } from "./connectionConfig.mjs";

const { Pool } = pg;
const connectionString = migrationDatabaseUrl();
const bootstrapMode = process.env.HBG_MIGRATION_BOOTSTRAP === "true";
const maxVersion = process.env.HBG_MIGRATION_MAX_VERSION?.trim();
if (process.env.NODE_ENV === "production" && bootstrapMode) {
  throw new Error("Administrative migration bootstrap mode is forbidden in production.");
}
if (bootstrapMode && !maxVersion) {
  throw new Error("HBG_MIGRATION_MAX_VERSION is required for bounded administrative bootstrap.");
}
if (!bootstrapMode && maxVersion) {
  throw new Error("HBG_MIGRATION_MAX_VERSION is allowed only in administrative bootstrap mode.");
}

const directory = path.join(path.dirname(fileURLToPath(import.meta.url)), "migrations");
const files = (await readdir(directory))
  .filter((name) => /^\d+_[a-z0-9_-]+\.sql$/.test(name))
  .sort()
  .filter((name) => !maxVersion || name.slice(0, 4) <= maxVersion);
if (files.length === 0) throw new Error("No versioned database migrations were found.");

const pool = new Pool({
  connectionString,
  connectionTimeoutMillis: 5_000,
  idleTimeoutMillis: 30_000,
  max: 1,
  options: "-c search_path=public,pg_catalog",
});

try {
  const identityClient = await pool.connect();
  try {
    const identity = await identityClient.query(`
      SELECT session_user, current_user, r.rolsuper
      FROM pg_roles r WHERE r.rolname = session_user
    `);
    const row = identity.rows[0];
    if (bootstrapMode) {
      if (row?.rolsuper !== true) throw new Error("Bootstrap mode requires a superuser session in the isolated administrative phase.");
    } else {
      if (row?.session_user !== "hbg_migrator" || row?.rolsuper !== false) {
        throw new Error("Migration connection must authenticate as non-superuser hbg_migrator.");
      }
      await identityClient.query("BEGIN");
      try {
        await identityClient.query("SET LOCAL ROLE hbg_object_owner");
        const effective = await identityClient.query("SELECT session_user, current_user");
        if (effective.rows[0]?.session_user !== "hbg_migrator" || effective.rows[0]?.current_user !== "hbg_object_owner") {
          throw new Error("Migration identity must be session_user=hbg_migrator and current_user=hbg_object_owner.");
        }
        await identityClient.query("ROLLBACK");
      } catch (error) {
        await identityClient.query("ROLLBACK").catch(() => undefined);
        throw error;
      }
    }
  } finally {
    identityClient.release();
  }

  for (const filename of files) {
    const sql = await readFile(path.join(directory, filename), "utf8");
    const checksum = createHash("sha256").update(sql, "utf8").digest("hex");
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      if (!bootstrapMode) await client.query("SET LOCAL ROLE hbg_object_owner");
      await client.query("SELECT pg_advisory_xact_lock(721904221)");
      await client.query(`
        CREATE TABLE IF NOT EXISTS public.hbg_schema_migrations (
          version text PRIMARY KEY,
          checksum text NOT NULL,
          applied_at timestamptz NOT NULL DEFAULT now()
        )
      `);
      const existing = await client.query(
        "SELECT checksum FROM public.hbg_schema_migrations WHERE version = $1",
        [filename],
      );
      if (existing.rowCount > 0) {
        if (existing.rows[0].checksum !== checksum) {
          throw new Error(`Applied migration ${filename} was modified; create a new migration instead.`);
        }
        await client.query("COMMIT");
        process.stdout.write(`Already applied: ${filename}\n`);
        continue;
      }
      if (!bootstrapMode) {
        const effective = await client.query("SELECT session_user, current_user");
        if (effective.rows[0]?.session_user !== "hbg_migrator" || effective.rows[0]?.current_user !== "hbg_object_owner") {
          throw new Error(`Migration ${filename} is not running under the expected identities.`);
        }
      }
      await client.query(sql);
      await client.query(
        "INSERT INTO public.hbg_schema_migrations (version, checksum) VALUES ($1, $2)",
        [filename, checksum],
      );
      await client.query("COMMIT");
      process.stdout.write(`Applied: ${filename}\n`);
    } catch (error) {
      await client.query("ROLLBACK").catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
  }
} finally {
  await pool.end();
}
