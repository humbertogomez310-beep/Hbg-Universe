import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import * as schema from "./schema";
import { runtimeDatabaseUrl } from "../connectionConfig.mjs";
import { assertLeastPrivilegeRuntimeRole, RuntimeRoleViolationError } from "./runtimeRoleGuard";

const { Pool } = pg;
const runtimeConnectionString = runtimeDatabaseUrl();

export const pool = new Pool({
  connectionString: runtimeConnectionString,
  connectionTimeoutMillis: 5_000,
  idleTimeoutMillis: 30_000,
  max: 10,
  options: "-c search_path=pg_catalog,public,pg_temp",
});
export const db = drizzle(pool, { schema });

export async function assertRuntimeDatabaseRole(): Promise<void> {
  await assertLeastPrivilegeRuntimeRole(pool);
}

export { RuntimeRoleViolationError };
export * from "./schema";
