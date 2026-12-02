import { defineConfig } from "drizzle-kit";
import path from "path";

const migrationConnectionString =
  process.env.HBG_MIGRATION_DATABASE_URL ?? process.env.DATABASE_URL;

if (!migrationConnectionString) {
  throw new Error(
    "HBG_MIGRATION_DATABASE_URL or DATABASE_URL, ensure the migration database is provisioned",
  );
}

export default defineConfig({
  schema: path.join(__dirname, "./src/schema/index.ts"),
  dialect: "postgresql",
  dbCredentials: {
    url: migrationConnectionString,
  },
});
