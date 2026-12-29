import assert from "node:assert/strict";
import { once } from "node:events";
import test from "node:test";
import { register } from "node:module";

// This test is also invoked directly by CI, outside the package test script.
// Register the same TypeScript/extensionless-import resolver before loading app code.
register("../../test-loader.mjs", import.meta.url);

const [{ default: app }, { pool }, { ensureDefaultApplications }] = await Promise.all([
  import("../app.ts"),
  import("@workspace/db"),
  import("../lib/registry.ts"),
]);

test(
  "health endpoint reports ready only after the versioned HBG schema and registry are present",
  { skip: !process.env.DATABASE_URL || process.env.HBG_SKIP_HEALTH_DB_TEST === "true" },
  async () => {
    await ensureDefaultApplications();
    const server = app.listen(0, "127.0.0.1");
    await once(server, "listening");
    try {
      const address = server.address();
      assert.ok(address && typeof address === "object");
      const response = await fetch(`http://127.0.0.1:${address.port}/api/healthz`);
      assert.equal(response.status, 200);
      assert.deepEqual(await response.json(), { status: "ok" });
    } finally {
      try {
        await new Promise((resolve, reject) => {
          server.close((error) => error ? reject(error) : resolve());
        });
      } finally {
        await pool.end();
      }
    }
  },
);
