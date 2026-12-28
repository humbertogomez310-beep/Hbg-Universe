export function runtimeDatabaseUrl(environment = process.env) {
  const runtimeUrl = environment.HBG_DATABASE_URL?.trim();
  if (environment.NODE_ENV === "production" && !runtimeUrl) {
    throw new Error("HBG_DATABASE_URL is required in production; the API must never use the migration or OWNER credential.");
  }
  const connectionString = runtimeUrl || environment.DATABASE_URL?.trim();
  if (!connectionString) {
    throw new Error("HBG_DATABASE_URL or DATABASE_URL must be set for the HBG runtime database connection.");
  }
  return connectionString;
}

export function migrationDatabaseUrl(environment = process.env) {
  const explicit = environment.HBG_MIGRATION_DATABASE_URL?.trim();
  if (environment.NODE_ENV === "production" && !explicit) {
    throw new Error("HBG_MIGRATION_DATABASE_URL is required in production; migration credentials cannot fall back to DATABASE_URL.");
  }
  const connectionString = explicit || environment.DATABASE_URL?.trim();
  if (!connectionString) {
    throw new Error("HBG_MIGRATION_DATABASE_URL or DATABASE_URL must be set before running database migrations.");
  }
  return connectionString;
}
