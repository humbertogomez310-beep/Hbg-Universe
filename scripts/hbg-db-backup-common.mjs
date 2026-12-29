import { createReadStream } from "node:fs";
import { createHash } from "node:crypto";
import { mkdir, realpath } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";

const REPOSITORY_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const QUERY_ENV = Object.freeze({
  sslmode: "PGSSLMODE",
  sslrootcert: "PGSSLROOTCERT",
  sslcert: "PGSSLCERT",
  sslkey: "PGSSLKEY",
  sslpassword: "PGSSLPASSWORD",
  channel_binding: "PGCHANNELBINDING",
  connect_timeout: "PGCONNECT_TIMEOUT",
  application_name: "PGAPPNAME",
  options: "PGOPTIONS",
});
const PG_ENV_KEYS = [
  "PGHOST", "PGHOSTADDR", "PGSERVICE", "PGSERVICEFILE", "PGPASSFILE", "PGREQUIRESSL",
  "PGPORT", "PGUSER", "PGPASSWORD", "PGDATABASE", "PGAPPNAME",
  ...Object.values(QUERY_ENV),
];

export function parseDatabaseUrl(connectionString) {
  if (typeof connectionString !== "string" || !connectionString.trim()) {
    throw new Error("A PostgreSQL connection URL is required.");
  }

  let url;
  try {
    url = new URL(connectionString);
  } catch {
    throw new Error("The PostgreSQL connection URL is invalid.");
  }

  if (!["postgres:", "postgresql:"].includes(url.protocol)) {
    throw new Error("The connection URL must use postgres:// or postgresql://.");
  }
  if (!url.hostname || !url.username || !url.pathname || url.pathname === "/") {
    throw new Error("The connection URL must include a host, username, and database name.");
  }
  if (url.hash) throw new Error("The connection URL must not contain a fragment.");

  const parameters = {};
  for (const [key, value] of url.searchParams.entries()) {
    if (!Object.hasOwn(QUERY_ENV, key)) {
      throw new Error("Unsupported PostgreSQL URL parameter: " + key);
    }
    if (Object.hasOwn(parameters, key)) {
      throw new Error("Duplicate PostgreSQL URL parameter: " + key);
    }
    parameters[key] = value;
  }

  const host = url.hostname.replace(/^\[|\]$/g, "");
  return {
    host,
    port: url.port || "5432",
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    database: decodeURIComponent(url.pathname.slice(1)),
    parameters,
    remote: !isLoopbackHost(host),
  };
}

export function isLoopbackHost(host) {
  const normalized = String(host).toLowerCase().replace(/^\[|\]$/g, "");
  return normalized === "localhost" ||
    normalized === "::1" ||
    /^127(?:\.\d{1,3}){3}$/.test(normalized);
}

export function buildLibpqEnvironment(connectionString, applicationName, baseEnvironment = process.env) {
  const parsed = parseDatabaseUrl(connectionString);
  const env = { ...baseEnvironment };
  for (const key of PG_ENV_KEYS) delete env[key];

  env.PGHOST = parsed.host;
  env.PGPORT = parsed.port;
  env.PGUSER = parsed.user;
  env.PGDATABASE = parsed.database;
  if (parsed.password) env.PGPASSWORD = parsed.password;

  for (const [key, value] of Object.entries(parsed.parameters)) {
    const envName = QUERY_ENV[key];
    env[envName] = value;
  }
  if (applicationName) env.PGAPPNAME = applicationName;
  env.PGCONNECT_TIMEOUT ??= "10";

  return { parsed, env };
}

export function assertRestoreTarget(connectionString, expectedDatabase, options = {}) {
  const parsed = parseDatabaseUrl(connectionString);
  if (options.nodeEnv === "production") {
    throw new Error("Database restore is disabled when NODE_ENV=production.");
  }
  if (options.confirmEmpty !== true) {
    throw new Error("Set HBG_RESTORE_CONFIRM_EMPTY=true only after verifying the target is disposable and empty.");
  }
  if (!expectedDatabase || expectedDatabase !== parsed.database) {
    throw new Error("The target database URL does not match the explicitly supplied database name.");
  }
  if (!options.confirmDatabase || options.confirmDatabase !== expectedDatabase) {
    throw new Error("HBG_RESTORE_CONFIRM_DATABASE must exactly match the target database name.");
  }
  if (["hbg_app_login", "hbg_runtime"].includes(parsed.user)) {
    throw new Error("Restore requires an administrative database login, never the HBG runtime identity.");
  }
  if (parsed.remote && options.allowRemote !== true) {
    throw new Error("Remote restore is blocked by default. Use a disposable local database or obtain OWNER approval for a remote non-production target.");
  }
  return parsed;
}

export async function resolveBackupPathOutsideRepository(filename) {
  if (typeof filename !== "string" || !filename.trim()) {
    throw new Error("An output file path is required.");
  }
  const absolute = path.resolve(filename);
  await mkdir(path.dirname(absolute), { recursive: true });
  const parent = await realpath(path.dirname(absolute));
  const repositoryRoot = await realpath(REPOSITORY_ROOT);
  const resolved = path.join(parent, path.basename(absolute));
  const relative = path.relative(repositoryRoot, resolved);
  if (relative === "" || (!path.isAbsolute(relative) && relative !== ".." && !relative.startsWith(".." + path.sep))) {
    throw new Error("Backup files must be stored outside the repository.");
  }
  return resolved;
}

export function runPgCommand(binary, args, environment, options = {}) {
  return new Promise((resolve, reject) => {
    const captureStdout = options.captureStdout === true;
    const child = spawn(binary, args, {
      env: environment,
      stdio: ["ignore", captureStdout ? "pipe" : "ignore", "inherit"],
    });
    let stdout = "";
    if (captureStdout) child.stdout.setEncoding("utf8").on("data", chunk => { stdout += chunk; });
    child.once("error", error => reject(new Error(binary + " could not start: " + error.message)));
    child.once("close", code => {
      if (code === 0) resolve(stdout);
      else reject(new Error(binary + " exited with status " + code + "."));
    });
  });
}

export function sha256File(filename) {
  return new Promise((resolve, reject) => {
    const hash = createHash("sha256");
    const stream = createReadStream(filename);
    stream.on("error", reject);
    stream.on("data", chunk => hash.update(chunk));
    stream.on("end", () => resolve(hash.digest("hex")));
  });
}
