#!/usr/bin/env node
import { randomUUID } from "node:crypto";
import { access, chmod, rename, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  buildLibpqEnvironment,
  resolveBackupPathOutsideRepository,
  runPgCommand,
  sha256File,
} from "./hbg-db-backup-common.mjs";

async function exists(filename) {
  try { await access(filename); return true; }
  catch (error) { if (error?.code === "ENOENT") return false; throw error; }
}

async function main() {
  const outputArgument = process.argv[2];
  if (!outputArgument) {
    throw new Error("Usage: HBG_BACKUP_DATABASE_URL=... node scripts/hbg-db-backup.mjs <absolute-output.dump>");
  }
  const connectionString = process.env.HBG_BACKUP_DATABASE_URL;
  if (!connectionString) {
    throw new Error("Set HBG_BACKUP_DATABASE_URL explicitly; DATABASE_URL fallback is intentionally disabled.");
  }

  const output = await resolveBackupPathOutsideRepository(outputArgument);
  const checksum = output + ".sha256";
  if (await exists(output) || await exists(checksum)) {
    throw new Error("Refusing to overwrite an existing backup or checksum file.");
  }

  const { env } = buildLibpqEnvironment(connectionString, "hbg-postgresql-backup");
  const suffix = ".partial-" + process.pid + "-" + randomUUID();
  const temporary = output + suffix;
  const temporaryChecksum = checksum + suffix;

  try {
    await runPgCommand("pg_dump", [
      "--no-password",
      "--format=custom",
      "--no-owner",
      "--no-acl",
      "--compress=6",
      "--file", temporary,
    ], env);

    const details = await stat(temporary);
    if (!details.isFile() || details.size === 0) {
      throw new Error("pg_dump did not produce a non-empty backup archive.");
    }

    await chmod(temporary, 0o600);
    const digest = await sha256File(temporary);
    await writeFile(temporaryChecksum, digest + "  " + path.basename(output) + "\n", {
      flag: "wx",
      mode: 0o600,
    });
    await rename(temporary, output);
    await rename(temporaryChecksum, checksum);
    process.stdout.write("PostgreSQL backup created outside the repository.\n");
    process.stdout.write("Archive: " + output + "\nSHA-256: " + digest + "\n");
  } catch (error) {
    await rm(temporary, { force: true }).catch(() => undefined);
    await rm(temporaryChecksum, { force: true }).catch(() => undefined);
    await rm(output, { force: true }).catch(() => undefined);
    throw error;
  }
}

main().catch(error => {
  process.stderr.write("HBG backup failed: " + error.message + "\n");
  process.exitCode = 1;
});
