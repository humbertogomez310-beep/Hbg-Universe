#!/usr/bin/env node
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { timingSafeEqual } from "node:crypto";
import {
  assertRestoreTarget,
  buildLibpqEnvironment,
  runPgCommand,
  sha256File,
} from "./hbg-db-backup-common.mjs";

const EMPTY_TARGET_SQL = [
  "SELECT CASE WHEN current_user IN ('hbg_app_login', 'hbg_runtime') THEN 'forbidden' ELSE 'ok' END || ':' || (",
  "(SELECT count(*) FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname NOT IN ('pg_catalog', 'information_schema') AND n.nspname NOT LIKE 'pg_toast%') +",
  "(SELECT count(*) FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname NOT IN ('pg_catalog', 'information_schema') AND n.nspname NOT LIKE 'pg_toast%') +",
  "(SELECT count(*) FROM pg_catalog.pg_namespace WHERE nspname NOT IN ('pg_catalog', 'information_schema', 'public') AND nspname NOT LIKE 'pg_toast%') +",
  "(SELECT count(*) FROM pg_catalog.pg_type t JOIN pg_catalog.pg_namespace n ON n.oid = t.typnamespace WHERE n.nspname NOT IN ('pg_catalog', 'information_schema') AND t.typtype <> 'p' AND t.typrelid = 0 AND t.typelem = 0)",
  ")::text;",
].join(" ");

async function main() {
  const [archiveArgument, expectedDatabase] = process.argv.slice(2);
  if (!archiveArgument || !expectedDatabase) {
    throw new Error("Usage: HBG_RESTORE_DATABASE_URL=... HBG_RESTORE_CONFIRM_EMPTY=true HBG_RESTORE_CONFIRM_DATABASE=<db> node scripts/hbg-db-restore.mjs <backup.dump> <db>");
  }

  const connectionString = process.env.HBG_RESTORE_DATABASE_URL;
  if (!connectionString) {
    throw new Error("Set HBG_RESTORE_DATABASE_URL explicitly; DATABASE_URL fallback is intentionally disabled.");
  }
  assertRestoreTarget(connectionString, expectedDatabase, {
    nodeEnv: process.env.NODE_ENV,
    confirmEmpty: process.env.HBG_RESTORE_CONFIRM_EMPTY === "true",
    confirmDatabase: process.env.HBG_RESTORE_CONFIRM_DATABASE,
    allowRemote: process.env.HBG_RESTORE_ALLOW_REMOTE === "true",
  });

  const archive = path.resolve(archiveArgument);
  const archiveInfo = await stat(archive);
  if (!archiveInfo.isFile() || archiveInfo.size === 0) {
    throw new Error("The backup archive must be a non-empty regular file.");
  }

  const checksumFile = archive + ".sha256";
  const checksumContent = (await readFile(checksumFile, "utf8")).trim();
  const checksumMatch = /^([a-f0-9]{64})  (.+)$/.exec(checksumContent);
  if (!checksumMatch || checksumMatch[2] !== path.basename(archive)) {
    throw new Error("The backup SHA-256 sidecar is missing or malformed.");
  }
  const actualDigest = await sha256File(archive);
  const expectedDigest = Buffer.from(checksumMatch[1], "hex");
  const actualDigestBuffer = Buffer.from(actualDigest, "hex");
  if (!timingSafeEqual(expectedDigest, actualDigestBuffer)) {
    throw new Error("Backup checksum verification failed; restore was not started.");
  }

  const { env } = buildLibpqEnvironment(connectionString, "hbg-postgresql-restore");
  await runPgCommand("pg_restore", ["--no-password", "--list", archive], env);

  const preflight = await runPgCommand("psql", [
    "--no-psqlrc",
    "--no-password",
    "--set", "ON_ERROR_STOP=1",
    "--tuples-only",
    "--no-align",
    "--command", EMPTY_TARGET_SQL,
  ], env, { captureStdout: true });
  const match = /^ok:(\d+)$/.exec(preflight.trim());
  if (!match) {
    throw new Error("Target identity could not be verified or the target login is an HBG runtime identity.");
  }
  if (Number(match[1]) !== 0) {
    throw new Error("Restore target is not empty. No objects were dropped or overwritten.");
  }

  await runPgCommand("pg_restore", [
    "--no-password",
    "--exit-on-error",
    "--no-owner",
    "--no-acl",
    "--single-transaction",
    "--verbose",
    archive,
  ], env);
  process.stdout.write("PostgreSQL restore completed into the verified empty target database.\n");
  process.stdout.write("No existing objects were dropped or overwritten; database roles and credentials were not included.\n");
}

main().catch(error => {
  process.stderr.write("HBG restore refused or failed: " + error.message + "\n");
  process.exitCode = 1;
});
