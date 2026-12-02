import { defineConfig } from "drizzle-kit";
import path from "path";
import { migrationDatabaseUrl } from "./connectionConfig.mjs";

const migrationConnectionString = migrationDatabaseUrl();

export default defineConfig({
  schema: path.join(__dirname, "./src/schema/index.ts"),
  dialect: "postgresql",
  dbCredentials: {
    url: migrationConnectionString,
  },
});
