import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";

const isAppendOnlyViolation = (error) =>
  /append-only/i.test(error?.message ?? "") ||
  /append-only/i.test(error?.cause?.message ?? "");

test(
  "audit metadata recursively removes sensitive keys in nested objects and arrays",
  { skip: !process.env.DATABASE_URL },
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
  { skip: !process.env.DATABASE_URL },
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
  { skip: !process.env.DATABASE_URL },
  async () => {
    const { eq } = await import("drizzle-orm");
    const { db, hbgAuditEvents, hbgUsers, pool } = await import("@workspace/db");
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

    await assert.rejects(
      db
        .update(hbgAuditEvents)
        .set({ resource: "tampered-resource" })
        .where(eq(hbgAuditEvents.id, event.id)),
      isAppendOnlyViolation,
    );
    await assert.rejects(
      db.delete(hbgAuditEvents).where(eq(hbgAuditEvents.id, event.id)),
      isAppendOnlyViolation,
    );

    // Historical audit actor IDs must survive user deletion without rewriting
    // the immutable event row.
    await db.delete(hbgUsers).where(eq(hbgUsers.id, user.id));
    const [persisted] = await db
      .select({ actorUserId: hbgAuditEvents.actorUserId })
      .from(hbgAuditEvents)
      .where(eq(hbgAuditEvents.id, event.id));
    assert.equal(persisted?.actorUserId, user.id);

    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query("SAVEPOINT before_audit_truncate");
      await assert.rejects(
        client.query("TRUNCATE TABLE public.hbg_audit_events"),
        /append-only/i,
      );
      await client.query("ROLLBACK TO SAVEPOINT before_audit_truncate");
      await client.query("ROLLBACK");
    } finally {
      client.release();
    }
  },
);

test(
  "audit mutation guards are ALWAYS enabled and PUBLIC has no mutation or trigger privileges",
  { skip: !process.env.DATABASE_URL },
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
