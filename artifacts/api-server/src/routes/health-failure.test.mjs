import assert from "node:assert/strict";
import { once } from "node:events";
import test from "node:test";
import { register } from "node:module";

register("../../test-loader.mjs", import.meta.url);

const [{ default: app }, { pool }] = await Promise.all([
  import("../app.ts"),
  import("@workspace/db"),
]);

test("health endpoint returns a safe 503 when PostgreSQL is unavailable", async () => {
  const originalQuery = pool.query;
  pool.query = async () => { throw new Error("simulated database outage"); };
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  try {
    const address = server.address();
    assert.ok(address && typeof address === "object");
    const response = await fetch("http://127.0.0.1:" + address.port + "/api/healthz");
    assert.equal(response.status, 503);
    const body = await response.json();
    assert.deepEqual(body, { status: "unavailable", code: "DATABASE_UNAVAILABLE" });
    assert.equal(JSON.stringify(body).includes("simulated database outage"), false);
  } finally {
    pool.query = originalQuery;
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    await pool.end();
  }
});
