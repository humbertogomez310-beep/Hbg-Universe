import assert from "node:assert/strict";
import test from "node:test";
import registryRouter, { isPublicRegistryApplication } from "../routes/registry.ts";

const isolatedTestDatabase =
  process.env.NODE_ENV === "test" &&
  /\/hbg_universe_test(?:\?|$)/.test(process.env.DATABASE_URL ?? "");

test(
  "HBG registry bootstrap is idempotent, audited, and preserves owner-managed state",
  { skip: !isolatedTestDatabase },
  async () => {
    const { inArray, eq } = await import("drizzle-orm");
    const {
      db,
      hbgApplications,
      hbgAuditEvents,
      pool,
    } = await import("@workspace/db");
    const { ensureDefaultApplications, isProtectedApplication } = await import("./registry.ts");
    const ids = ["hbg-core", "hbg-auth", "universo", "instinto", "vibra", "terminador"];
    const existingRows = await db
      .select()
      .from(hbgApplications)
      .where(inArray(hbgApplications.id, ids));
    const existingById = new Map(existingRows.map((application) => [application.id, application]));
    const existingAuditRows = await db
      .select({ id: hbgAuditEvents.id })
      .from(hbgAuditEvents)
      .where(eq(hbgAuditEvents.action, "registry.application.seeded"));
    let insertedIds = [];

    try {
      const firstSeed = await ensureDefaultApplications();
      insertedIds = firstSeed.map((application) => application.id);
      assert.equal(firstSeed.length, ids.length - existingRows.length);

      const [core] = await db.select().from(hbgApplications).where(eq(hbgApplications.id, "hbg-core"));
      const [auth] = await db.select().from(hbgApplications).where(eq(hbgApplications.id, "hbg-auth"));
      const [instinto] = await db.select().from(hbgApplications).where(eq(hbgApplications.id, "instinto"));
      const [terminador] = await db.select().from(hbgApplications).where(eq(hbgApplications.id, "terminador"));
      const [universo] = await db.select().from(hbgApplications).where(eq(hbgApplications.id, "universo"));
      assert.ok(core && isProtectedApplication(core));
      assert.ok(auth && isProtectedApplication(auth));
      assert.ok(terminador && isProtectedApplication(terminador));
      assert.ok(universo && isProtectedApplication(universo));
      assert.ok(instinto && !isProtectedApplication(instinto));

      const auditRows = await db
        .select({ id: hbgAuditEvents.id })
        .from(hbgAuditEvents)
        .where(eq(hbgAuditEvents.action, "registry.application.seeded"));
      assert.ok(auditRows.length >= existingAuditRows.length + firstSeed.length);

      await db
        .update(hbgApplications)
        .set({ status: "disabled" })
        .where(eq(hbgApplications.id, "instinto"));

      const secondSeed = await ensureDefaultApplications();
      assert.equal(secondSeed.length, 0);

      const [preserved] = await db
        .select({ status: hbgApplications.status })
        .from(hbgApplications)
        .where(eq(hbgApplications.id, "instinto"));
      assert.equal(preserved.status, "disabled");
    } finally {
      const previousInstinto = existingById.get("instinto");
      if (previousInstinto) {
        await db
          .update(hbgApplications)
          .set({ status: previousInstinto.status })
          .where(eq(hbgApplications.id, "instinto"));
      }
      if (insertedIds.length > 0) {
        await db.delete(hbgApplications).where(inArray(hbgApplications.id, insertedIds));
      }
      // Audit rows are append-only; keep test events as historical evidence.
      await pool.end();
    }
  },
);


test("public registry never exposes HBG Authority or OWNER-only Terminador", () => {
  const applications = [
    { id: "hbg-core", capabilities: ["core", "voice", "memory", "operator"] },
    { id: "universo", capabilities: ["dashboard", "pwa", "operator"] },
    { id: "instinto", capabilities: ["notes", "lyrics", "projects", "offline"] },
    { id: "vibra", capabilities: ["audio", "library", "playlists", "offline"] },
    { id: "hbg-auth", capabilities: ["authority", "code-tools", "development-sessions", "operator"] },
    // Terminador is OWNER-only even though its current manifest has no restricted capability marker.
    { id: "terminador", capabilities: ["automation", "registry", "operator"] },
    { id: "future-private", capabilities: ["notes", "development-sessions"] },
  ];
  const visible = applications.filter(isPublicRegistryApplication).map((application) => application.id);
  assert.deepEqual(visible, ["hbg-core", "universo", "instinto", "vibra"]);
});

test("registry routes keep the private registry behind the dedicated Authority permission", () => {
  const publicRoute = (registryRouter.stack ?? []).find(
    (layer) => layer.route?.path === "/registry",
  );
  const privateRoute = (registryRouter.stack ?? []).find(
    (layer) => layer.route?.path === "/registry/private",
  );
  assert.ok(publicRoute);
  assert.ok(privateRoute);
  assert.equal(publicRoute.route.methods.get, true);
  assert.equal(publicRoute.route.stack.length, 1);
  assert.equal(privateRoute.route.methods.get, true);
  assert.equal(privateRoute.route.stack.length, 2);

  const guard = privateRoute.route.stack[0].handle;
  const response = {
    statusCode: 200,
    body: undefined,
    status(code) { this.statusCode = code; return this; },
    json(value) { this.body = value; return this; },
  };
  let nextCalled = false;
  guard(
    {
      hbgAuthUnavailable: false,
      hbgAuth: { role: "user", permissions: new Set() },
    },
    response,
    () => { nextCalled = true; },
  );
  assert.equal(response.statusCode, 403);
  assert.equal(response.body.code, "FORBIDDEN");
  assert.equal(nextCalled, false);
});
