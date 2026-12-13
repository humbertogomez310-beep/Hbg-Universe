import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";

// Capture real database availability before setting a lazy-import fallback.
// Only the two injected-writer unit tests are database-independent.
const hasDatabaseUrl = Boolean(process.env.DATABASE_URL);
process.env.DATABASE_URL ??= "postgres://hbg_test:unused@127.0.0.1:5432/hbg_test";

const isAppendOnlyViolation = (error) =>
  /append-only/i.test(error?.message ?? "") ||
  /append-only/i.test(error?.cause?.message ?? "");

async function createMigrationPool() {
  const { default: pg } = await import("pg");
  return new pg.Pool({
    connectionString:
      process.env.HBG_MIGRATION_DATABASE_URL ?? process.env.DATABASE_URL,
    max: 1,
  });
}

test(
  "audit metadata recursively removes sensitive keys in nested objects and arrays",
  async () => {
    const { recordAudit } = await import("./audit.ts");
    let inserted;
    const writer = {
      insert() {
        return {
          values(value) {
            inserted = value;
            return Promise.resolve();
          },
        };
      },
    };

    const cyclic = { publicValue: "kept" };
    cyclic.self = cyclic;
    await recordAudit(
      {
        action: "authority.test",
        resource: "safe-fixture",
        result: "success",
        metadata: {
          publicValue: "kept",
          nested: {
            password: "fake-test-password",
            developmentSessionId: "fake-test-session-hash",
            child: { apiKey: "fake-test-key", publicValue: true },
          },
          entries: [
            { access_token: "fake-test-token", label: "kept" },
            { label: "token value should be redacted" },
          ],
          cyclic,
        },
      },
      writer,
    );

    assert.equal(Object.getPrototypeOf(inserted.metadata), Object.prototype);
    assert.equal(Object.getPrototypeOf(inserted.metadata.nested), Object.prototype);
    const { db, hbgAuditEvents } = await import("@workspace/db");
    assert.doesNotThrow(() => db.insert(hbgAuditEvents).values(inserted));

    const stored = JSON.parse(JSON.stringify(inserted.metadata));
    assert.deepEqual(stored, {
      publicValue: "kept",
      nested: { child: { publicValue: true } },
      entries: [{ label: "kept" }, { label: "[REDACTED]" }],
      cyclic: { publicValue: "kept", self: "[CIRCULAR]" },
    });
    assert.equal(JSON.stringify(stored).includes("fake-test"), false);
  },
);

test(
  "audit storage errors propagate to the caller for fail-closed handling",
  async () => {
    const { recordAudit } = await import("./audit.ts");
    const writer = {
      insert() {
        return {
          values() {
            throw new Error("audit test storage failure");
          },
        };
      },
    };

    await assert.rejects(
      recordAudit(
        {
          action: "authority.test",
          resource: "safe-fixture",
          result: "denied",
        },
        writer,
      ),
      /audit test storage failure/,
    );
  },
);

test(
  "audit events reject update, delete and truncate while preserving historical actor IDs",
  { skip: !hasDatabaseUrl },
  async () => {
    const { eq } = await import("drizzle-orm");
    const { db, hbgAuditEvents, hbgUsers } = await import("@workspace/db");
    const adminPool = await createMigrationPool();
    try {
      const username = `audit_append_only_${randomUUID().replaceAll("-", "")}`;
      const [user] = await db
        .insert(hbgUsers)
        .values({ username, role: "user" })
        .returning({ id: hbgUsers.id });
      assert.ok(user);

      const [event] = await db
        .insert(hbgAuditEvents)
        .values({
          actorUserId: user.id,
          action: "authority.audit.append_only.test",
          resource: "audit-fixture",
          result: "success",
          metadata: { fixture: true },
        })
        .returning({ id: hbgAuditEvents.id });
      assert.ok(event);

      const adminClient = await adminPool.connect();
      try {
        await assert.rejects(
          adminClient.query(
            "UPDATE public.hbg_audit_events SET resource = 'tampered-resource' WHERE id = $1",
            [event.id],
          ),
          isAppendOnlyViolation,
        );
        await assert.rejects(
          adminClient.query(
            "DELETE FROM public.hbg_audit_events WHERE id = $1",
            [event.id],
          ),
          isAppendOnlyViolation,
        );
      } finally {
        adminClient.release();
      }

      // Historical actor IDs must survive user deletion without rewriting audit rows.
      await db.delete(hbgUsers).where(eq(hbgUsers.id, user.id));
      const [persisted] = await db
        .select({ actorUserId: hbgAuditEvents.actorUserId })
        .from(hbgAuditEvents)
        .where(eq(hbgAuditEvents.id, event.id));
      assert.equal(persisted?.actorUserId, user.id);

      const truncateClient = await adminPool.connect();
      try {
        await truncateClient.query("BEGIN");
        await truncateClient.query("SAVEPOINT before_audit_truncate");
        await assert.rejects(
          truncateClient.query("TRUNCATE TABLE public.hbg_audit_events"),
          /append-only/i,
        );
        await truncateClient.query("ROLLBACK TO SAVEPOINT before_audit_truncate");
        await truncateClient.query("ROLLBACK");
      } finally {
        truncateClient.release();
      }
    } finally {
      await adminPool.end();
    }
  },
);

test(
  "audit mutation guards are ALWAYS enabled and PUBLIC has no mutation or trigger privileges",
  { skip: !hasDatabaseUrl },
  async () => {
    const { pool } = await import("@workspace/db");
    const { rows } = await pool.query(`
      SELECT
        c.relacl::text AS acl,
        COALESCE((
          SELECT json_agg(t.tgenabled ORDER BY t.tgname)
          FROM pg_trigger AS t
          WHERE t.tgrelid = c.oid
            AND NOT t.tgisinternal
        ), '[]'::json) AS trigger_states,
        (
          SELECT count(*)::int
          FROM pg_class AS sequence
          JOIN pg_depend AS dependency
            ON dependency.objid = sequence.oid
          WHERE sequence.relkind = 'S'
            AND dependency.refobjid = c.oid
        ) AS owned_sequence_count,
        EXISTS (
          SELECT 1
          FROM aclexplode(COALESCE(c.relacl, acldefault('r', c.relowner))) AS privilege
          WHERE privilege.grantee = 0
            AND privilege.privilege_type IN ('UPDATE', 'DELETE', 'TRUNCATE', 'TRIGGER')
        ) AS public_has_mutation_privilege
      FROM pg_class AS c
      WHERE c.oid = 'public.hbg_audit_events'::regclass
    `);

    assert.equal(rows.length, 1);
    assert.deepEqual(rows[0].trigger_states, ["A", "A"]);
    assert.equal(rows[0].public_has_mutation_privilege, false);
    // UUID defaults use gen_random_uuid(); the audit table has no owned sequence.
    assert.equal(rows[0].owned_sequence_count, 0);
  },
);

test(
  "HBG runtime role is non-login and audit grants are append-only",
  { skip: !hasDatabaseUrl },
  async () => {
    const { pool } = await import("@workspace/db");
    const { rows } = await pool.query(`
      SELECT
        EXISTS (
          SELECT 1 FROM pg_roles
          WHERE rolname = 'hbg_runtime'
            AND NOT rolcanlogin
            AND NOT rolsuper
            AND NOT rolcreatedb
            AND NOT rolcreaterole
            AND NOT rolreplication
            AND NOT rolbypassrls
        ) AS runtime_role_ready,
        has_table_privilege('hbg_runtime', 'public.hbg_audit_events', 'SELECT') AS audit_select,
        has_table_privilege('hbg_runtime', 'public.hbg_audit_events', 'INSERT') AS audit_insert,
        has_table_privilege('hbg_runtime', 'public.hbg_audit_events', 'UPDATE') AS audit_update,
        has_table_privilege('hbg_runtime', 'public.hbg_audit_events', 'DELETE') AS audit_delete,
        has_table_privilege('hbg_runtime', 'public.hbg_audit_events', 'TRUNCATE') AS audit_truncate,
        has_table_privilege('hbg_runtime', 'public.hbg_audit_events', 'TRIGGER') AS audit_trigger,
        has_table_privilege('hbg_runtime', 'public.hbg_schema_migrations', 'SELECT') AS migrations_select,
        has_table_privilege('hbg_runtime', 'public.hbg_schema_migrations', 'INSERT') AS migrations_insert,
        has_table_privilege('hbg_runtime', 'public.hbg_schema_migrations', 'UPDATE') AS migrations_update,
        has_table_privilege('hbg_runtime', 'public.hbg_schema_migrations', 'DELETE') AS migrations_delete,
        has_schema_privilege('hbg_runtime', 'public', 'CREATE') AS schema_create,
        pg_has_role(current_user, 'hbg_runtime', 'MEMBER') AS runtime_member,
        (SELECT rolsuper FROM pg_roles WHERE rolname = current_user) AS current_is_superuser,
        (
          SELECT pg_get_userbyid(relowner) = current_user
          FROM pg_class WHERE oid = 'public.hbg_audit_events'::regclass
        ) AS current_owns_audit,
        (
          SELECT NOT pg_has_role(
            current_user,
            pg_get_userbyid(relowner),
            'MEMBER'
          )
          FROM pg_class WHERE oid = 'public.hbg_audit_events'::regclass
        ) AS not_audit_owner_member,
        NOT EXISTS (
          SELECT 1
          FROM pg_roles AS privileged_role
          WHERE (
            privileged_role.rolsuper
            OR privileged_role.rolcreatedb
            OR privileged_role.rolcreaterole
            OR privileged_role.rolreplication
            OR privileged_role.rolbypassrls
          )
            AND pg_has_role(current_user, privileged_role.oid, 'MEMBER')
        ) AS no_privileged_memberships,
        NOT EXISTS (
          SELECT 1
          FROM pg_roles AS inherited_role
          WHERE inherited_role.rolname NOT IN (current_user, 'hbg_runtime')
            AND pg_has_role(current_user, inherited_role.oid, 'MEMBER')
        ) AS no_unexpected_role_memberships
    `);
    assert.equal(rows.length, 1);
    const row = rows[0];
    assert.equal(row.runtime_role_ready, true);
    assert.equal(row.audit_select, true);
    assert.equal(row.audit_insert, true);
    assert.equal(row.audit_update, false);
    assert.equal(row.audit_delete, false);
    assert.equal(row.audit_truncate, false);
    assert.equal(row.audit_trigger, false);
    assert.equal(row.migrations_select, true);
    assert.equal(row.migrations_insert, false);
    assert.equal(row.migrations_update, false);
    assert.equal(row.migrations_delete, false);
    assert.equal(row.schema_create, false);

    if (process.env.HBG_DATABASE_URL) {
      assert.equal(row.runtime_member, true);
      assert.equal(row.current_is_superuser, false);
      assert.equal(row.current_owns_audit, false);
      assert.equal(row.not_audit_owner_member, true);
      assert.equal(row.no_privileged_memberships, true);
      assert.equal(row.no_unexpected_role_memberships, true);
    }
  },
);

test(
  "privileged table owner or superuser can bypass triggers, while ALWAYS survives replica mode",
  {
    skip:
      !hasDatabaseUrl ||
      process.env.NODE_ENV !== "test" ||
      !/localhost|127\\.0\\.0\\.1/.test(process.env.DATABASE_URL),
  },
  async (t) => {
    const { eq } = await import("drizzle-orm");
    const { db, hbgAuditEvents } = await import("@workspace/db");
    const adminPool = await createMigrationPool();
    const [event] = await db
      .insert(hbgAuditEvents)
      .values({
        action: "authority.audit.privileged_boundary.test",
        resource: "original-resource",
        result: "success",
        metadata: { fixture: true },
      })
      .returning({ id: hbgAuditEvents.id });
    assert.ok(event);

    const client = await adminPool.connect();
    try {
      const { rows } = await client.query(`
        SELECT
          role_info.rolsuper AS is_superuser,
          pg_get_userbyid(audit_table.relowner) = current_user AS is_table_owner
        FROM pg_roles AS role_info
        CROSS JOIN pg_class AS audit_table
        WHERE role_info.rolname = current_user
          AND audit_table.oid = 'public.hbg_audit_events'::regclass
      `);
      assert.equal(rows.length, 1);
      if (!rows[0].is_superuser && !rows[0].is_table_owner) {
        t.skip("The test database role is neither table owner nor superuser.");
        return;
      }

      await client.query("BEGIN");
      await client.query("SAVEPOINT before_replica_mode");
      if (rows[0].is_superuser) {
        await client.query("SET LOCAL session_replication_role = 'replica'");
        await assert.rejects(
          client.query(
            "UPDATE public.hbg_audit_events SET resource = 'replica-bypass' WHERE id = $1",
            [event.id],
          ),
          isAppendOnlyViolation,
        );
        await client.query("ROLLBACK TO SAVEPOINT before_replica_mode");
      }

      // This deliberately demonstrates the remaining privileged boundary.
      // The transaction rollback restores both the trigger and the event row.
      await client.query("ALTER TABLE public.hbg_audit_events DISABLE TRIGGER ALL");
      const bypass = await client.query(
        "UPDATE public.hbg_audit_events SET resource = 'privileged-bypass' WHERE id = $1 RETURNING resource",
        [event.id],
      );
      assert.equal(bypass.rows[0]?.resource, "privileged-bypass");
      await client.query("ROLLBACK");

      const [restored] = await db
        .select({ resource: hbgAuditEvents.resource })
        .from(hbgAuditEvents)
        .where(eq(hbgAuditEvents.id, event.id));
      assert.equal(restored?.resource, "original-resource");
    } catch (error) {
      try {
        await client.query("ROLLBACK");
      } catch {
        // Preserve the original test failure if the transaction already ended.
      }
      throw error;
    } finally {
      client.release();
      await adminPool.end();
    }
  },
);


test("audit metadata has bounded depth, collections, strings, and serialized size", async () => {
  const { recordAudit } = await import("./audit.ts");
  let inserted;
  const writer = {
    insert() {
      return {
        values(value) {
          inserted = value;
          return Promise.resolve();
        },
      };
    },
  };
  let deeplyNested = { value: "bottom" };
  for (let index = 0; index < 30; index += 1) deeplyNested = { child: deeplyNested };
  const metadata = {
    longText: "x".repeat(50_000),
    deep: deeplyNested,
    largeArray: Array.from({ length: 1_000 }, (_, index) => ({ index, label: "item" })),
    largeObject: Object.fromEntries(
      Array.from({ length: 1_000 }, (_, index) => [`field_${index}`, index]),
    ),
  };
  await recordAudit({
    action: "authority.audit.bounded_metadata.test",
    resource: "bounded-metadata-fixture",
    result: "success",
    metadata,
  }, writer);

  const serialized = JSON.stringify(inserted.metadata);
  assert.ok(Buffer.byteLength(serialized, "utf8") <= 16 * 1024);
  assert.match(serialized, /TRUNCATED|__hbg_truncated__/);
  assert.equal(serialized.includes("x".repeat(2_000)), false);
});
