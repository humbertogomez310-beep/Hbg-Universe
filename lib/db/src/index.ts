import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import * as schema from "./schema";

const { Pool } = pg;

const runtimeConnectionString =
  process.env.HBG_DATABASE_URL ?? process.env.DATABASE_URL;

if (!runtimeConnectionString) {
  throw new Error(
    "HBG_DATABASE_URL or DATABASE_URL must be set for the HBG runtime database connection.",
  );
}

export const pool = new Pool({
  connectionString: runtimeConnectionString,
  connectionTimeoutMillis: 5_000,
  idleTimeoutMillis: 30_000,
  max: 10,
});
export const db = drizzle(pool, { schema });

export * from "./schema";
