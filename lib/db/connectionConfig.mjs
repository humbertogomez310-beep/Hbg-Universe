export function runtimeDatabaseUrl(environment = process.env) {
  const runtimeUrl = environment.HBG_DATABASE_URL?.trim();
  if (environment.NODE_ENV === "production") {
    if (!runtimeUrl) {
      throw new Error(
        "HBG_DATABASE_URL is required in production; the API must never fall back to the migration or shared DATABASE_URL credential.",
      );
    }
    const migrationUrl =
      environment.HBG_MIGRATION_DATABASE_URL?.trim() ||
      environment.DATABASE_URL?.trim();
    if (migrationUrl && runtimeUrl === migrationUrl) {
      throw new Error(
        "Production HBG_DATABASE_URL must be different from the migration/shared database credential.",
      );
    }
    return runtimeUrl;
  }

  const connectionString = runtimeUrl || environment.DATABASE_URL?.trim();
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
