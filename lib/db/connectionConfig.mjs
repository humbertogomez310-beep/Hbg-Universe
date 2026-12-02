export function runtimeDatabaseUrl(environment = process.env) {
  const connectionString =
    environment.HBG_DATABASE_URL ?? environment.DATABASE_URL;
  if (!connectionString) {
    throw new Error(
      "HBG_DATABASE_URL or DATABASE_URL must be set for the HBG runtime database connection.",
    );
  }
  return connectionString;
}

export function migrationDatabaseUrl(environment = process.env) {
  const connectionString =
    environment.HBG_MIGRATION_DATABASE_URL ?? environment.DATABASE_URL;
  if (!connectionString) {
    throw new Error(
      "HBG_MIGRATION_DATABASE_URL or DATABASE_URL must be set before running database migrations.",
    );
  }
  return connectionString;
}
