
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

import { sql } from "drizzle-orm";

export const hbgUsers = pgTable("hbg_users", {
  id: uuid("id").defaultRandom().primaryKey(),
  username: text("username").notNull().unique(),
  role: text("role").notNull(),
  credentialHash: text("credential_hash"),
  active: boolean("active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const hbgSessions = pgTable("hbg_sessions", {
  tokenHash: text("token_hash").primaryKey(),
  userId: uuid("user_id")
    .notNull()
    .references(() => hbgUsers.id, { onDelete: "cascade" }),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const hbgDevelopmentSessions = pgTable("hbg_development_sessions", {
  tokenHash: text("token_hash").primaryKey(),
  userId: uuid("user_id")
    .notNull()
    .references(() => hbgUsers.id, { onDelete: "cascade" }),
  purpose: text("purpose").notNull(),
  startedAt: timestamp("started_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  endedAt: timestamp("ended_at", { withTimezone: true }),
});

export const hbgAuditEvents = pgTable("hbg_audit_events", {
  id: uuid("id").defaultRandom().primaryKey(),
  // Preserve the original actor identifier even if that user is later removed.
  // Audit events are immutable and deliberately do not cascade with user records.
  actorUserId: uuid("actor_user_id"),
  action: text("action").notNull(),
  resource: text("resource").notNull(),
  result: text("result").notNull(),
  errorCode: text("error_code"),
  metadata: jsonb("metadata")
    .$type<Record<string, unknown>>()
    .notNull()
    .default({}),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const hbgTerminadorAuthorizations = pgTable(
  "hbg_terminador_authorizations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerUserId: uuid("owner_user_id")
      .notNull()
      .references(() => hbgUsers.id, { onDelete: "cascade" }),
    sessionTokenHash: text("session_token_hash").notNull(),
    developmentSessionTokenHash: text(
      "development_session_token_hash",
    ).notNull(),
    operation: text("operation").notNull(),
    resource: text("resource").notNull(),
    applicationId: text("application_id").notNull(),
    workspace: text("workspace").notNull(),
    parameters: jsonb("parameters")
      .$type<Record<string, unknown>>()
      .notNull(),
    requestedPermissions: jsonb("requested_permissions")
      .$type<string[]>()
      .notNull(),
    contentHash: text("content_hash"),
    proposalHash: text("proposal_hash").notNull(),
    reason: text("reason").notNull(),
    state: text("state").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    approvedAt: timestamp("approved_at", { withTimezone: true }),
    approvedByUserId: uuid("approved_by_user_id").references(
      () => hbgUsers.id,
      { onDelete: "set null" },
    ),
    approvalSessionTokenHash: text("approval_session_token_hash"),
    deniedAt: timestamp("denied_at", { withTimezone: true }),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    consumedAt: timestamp("consumed_at", { withTimezone: true }),
  },
);

export const hbgPermissionGrants = pgTable(
  "hbg_permission_grants",
  {
    id: uuid("id").defaultRandom().primaryKey(),

    ownerUserId: uuid("owner_user_id")
      .notNull()
      .references(() => hbgUsers.id, { onDelete: "cascade" }),

    grantedByUserId: uuid("granted_by_user_id")
      .notNull()
      .references(() => hbgUsers.id, { onDelete: "cascade" }),

    developmentSessionTokenHash: text("development_session_token_hash")
      .notNull()
      .references(() => hbgDevelopmentSessions.tokenHash, {
        onDelete: "cascade",
      }),

    permission: text("permission").notNull(),

    resourcePath: text("resource_path").notNull(),

    reason: text("reason").notNull(),

    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),

    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),

    revokedAt: timestamp("revoked_at", { withTimezone: true }),
  },
  (table) => [
    index("hbg_permission_grants_lookup_idx").on(
      table.ownerUserId,
      table.permission,
      table.resourcePath,
      table.developmentSessionTokenHash,
      table.revokedAt,
      table.expiresAt,
    ),

    check(
      "hbg_permission_grants_permission_check",
      sql`${table.permission} = 'universe.code.modify'`,
    ),

    check(
      "hbg_permission_grants_expiry_check",
      sql`${table.expiresAt} > ${table.createdAt}`,
    ),

    check(
      "hbg_permission_grants_resource_path_check",
      sql`
        ${table.resourcePath} <> ''
        AND left(${table.resourcePath}, 1) <> '/'
        AND right(${table.resourcePath}, 1) <> '/'
        AND position(chr(92) in ${table.resourcePath}) = 0
        AND position('/../' in '/' || ${table.resourcePath} || '/') = 0
        AND position('/./' in '/' || ${table.resourcePath} || '/') = 0
        AND position('//' in ${table.resourcePath}) = 0
        AND position('*' in ${table.resourcePath}) = 0
        AND position('?' in ${table.resourcePath}) = 0
      `,
    ),
  ],
);

export const hbgApplications = pgTable("hbg_applications", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  version: text("version").notNull(),
  status: text("status").notNull(),
  capabilities: jsonb("capabilities").$type<string[]>().notNull().default([]),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const hbgSyncRecords = pgTable("hbg_sync_records", {
  userId: uuid("user_id").notNull().references(() => hbgUsers.id, { onDelete: "cascade" }),
  namespace: text("namespace").notNull(),
  payload: jsonb("payload").$type<Record<string, unknown>>().notNull(),
  revision: integer("revision").notNull().default(1),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  primaryKey({ columns: [table.userId, table.namespace] }),
  check("hbg_sync_records_namespace_check", sql`${table.namespace} = 'core-memory'`),
  check("hbg_sync_records_payload_check", sql`jsonb_typeof(${table.payload}) = 'object'`),
  check("hbg_sync_records_revision_check", sql`${table.revision} > 0`),
]);

export type HBGUser = typeof hbgUsers.$inferSelect;
export type HBGSession = typeof hbgSessions.$inferSelect;
export type HBGDevelopmentSession =
  typeof hbgDevelopmentSessions.$inferSelect;
export type HBGAuditEvent = typeof hbgAuditEvents.$inferSelect;
export type HBGTerminadorAuthorization =
  typeof hbgTerminadorAuthorizations.$inferSelect;
export type HBGPermissionGrant = typeof hbgPermissionGrants.$inferSelect;
export type HBGApplication = typeof hbgApplications.$inferSelect;

export const hbgSchemaMigrations = pgTable("hbg_schema_migrations", {
  version: text("version").primaryKey(),
  checksum: text("checksum").notNull(),
  appliedAt: timestamp("applied_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});
