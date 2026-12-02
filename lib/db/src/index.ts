import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import * as schema from "./schema";
import { runtimeDatabaseUrl } from "../connectionConfig.mjs";

const { Pool } = pg;

const runtimeConnectionString = runtimeDatabaseUrl();

export const pool = new Pool({
  connectionString: runtimeConnectionString,
  connectionTimeoutMillis: 5_000,
  idleTimeoutMillis: 30_000,
  max: 10,
});
export const db = drizzle(pool, { schema });

export * from "./schema";
