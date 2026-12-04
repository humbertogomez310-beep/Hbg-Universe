import { and, asc, desc, eq, gt, isNull } from "drizzle-orm";
import { db, hbgDevelopmentSessions, hbgEntitlements, hbgSessions, hbgUsers } from "@workspace/db";
import { hasPermission, type HBGAuthContext } from "./hbgAuth";
import { recordAudit } from "./audit";

export const VIBRA_PARTY_MODE_PRO = "vibra.party_mode.pro" as const;
export type HBGEntitlementCapability = typeof VIBRA_PARTY_MODE_PRO;
const MAX_TTL_MS = 365 * 24 * 60 * 60 * 1000;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export class EntitlementError extends Error {
  constructor(message: string, readonly status: number, readonly code: string) {
    super(message);
    this.name = "EntitlementError";
  }
}

export interface CreateEntitlementInput {
  userId: string;
  capability: HBGEntitlementCapability;
  reason: string;
  expiresAt: string;
}

export interface EntitlementView {
  id: string;
  userId: string;
  username: string;
  capability: string;
  reason: string;
  grantedByUserId: string | null;
  createdAt: string;
  expiresAt: string;
  revokedAt: string | null;
}

function validateCapability(value: unknown): asserts value is HBGEntitlementCapability {
  if (value !== VIBRA_PARTY_MODE_PRO) {
    throw new EntitlementError("La capacidad solicitada no está registrada.", 400, "UNKNOWN_CAPABILITY");
  }
}

function parseExpiry(value: unknown): Date {
  if (typeof value !== "string") {
    throw new EntitlementError("expiresAt debe ser una fecha UTC ISO válida.", 400, "INVALID_EXPIRY");
  }
  const date = new Date(value);
  if (!Number.isFinite(date.getTime()) || date.toISOString() !== value) {
    throw new EntitlementError("expiresAt debe usar formato UTC ISO canónico.", 400, "INVALID_EXPIRY");
  }
  const remaining = date.getTime() - Date.now();
  if (remaining <= 0) throw new EntitlementError("La concesión debe expirar en el futuro.", 400, "EXPIRY_NOT_FUTURE");
  if (remaining > MAX_TTL_MS) throw new EntitlementError("La duración máxima de una concesión es de 365 días.", 400, "EXPIRY_TOO_FAR");
  return date;
}

function ownerBinding(context: HBGAuthContext) {
  if (context.role !== "owner") throw new EntitlementError("Solo el OWNER puede administrar derechos.", 403, "OWNER_REQUIRED");
  if (!hasPermission(context, "terminador.manage")) throw new EntitlementError("Falta el permiso administrativo de HBG Authority.", 403, "FORBIDDEN");
  if (!context.isDevelopment || !context.sessionTokenHash || !context.developmentSessionTokenHash) {
    throw new EntitlementError("Se requiere sesión OWNER y sesión de desarrollo activa.", 403, "DEVELOPMENT_SESSION_REQUIRED");
  }
  return { sessionTokenHash: context.sessionTokenHash, developmentSessionTokenHash: context.developmentSessionTokenHash };
}

async function assertLiveOwner(context: HBGAuthContext) {
  const binding = ownerBinding(context);
  const now = new Date();
  const [session] = await db.select({ tokenHash: hbgSessions.tokenHash })
    .from(hbgSessions)
    .innerJoin(hbgUsers, eq(hbgUsers.id, hbgSessions.userId))
    .where(and(
      eq(hbgSessions.tokenHash, binding.sessionTokenHash),
      eq(hbgSessions.userId, context.user.id),
      gt(hbgSessions.expiresAt, now),
      eq(hbgUsers.active, true),
      eq(hbgUsers.role, "owner"),
    )).limit(1);
  const [development] = await db.select({ tokenHash: hbgDevelopmentSessions.tokenHash })
    .from(hbgDevelopmentSessions)
    .where(and(
      eq(hbgDevelopmentSessions.tokenHash, binding.developmentSessionTokenHash),
      eq(hbgDevelopmentSessions.userId, context.user.id),
      gt(hbgDevelopmentSessions.expiresAt, now),
      isNull(hbgDevelopmentSessions.endedAt),
    )).limit(1);
  if (!session || !development) throw new EntitlementError("La sesión OWNER o la sesión de desarrollo expiró o fue revocada.", 401, "SESSION_INVALID");
  return binding;
}

async function assertLiveSession(context: HBGAuthContext): Promise<void> {
  const [session] = await db.select({ tokenHash: hbgSessions.tokenHash })
    .from(hbgSessions)
    .innerJoin(hbgUsers, eq(hbgUsers.id, hbgSessions.userId))
    .where(and(
      eq(hbgSessions.tokenHash, context.sessionTokenHash),
      eq(hbgSessions.userId, context.user.id),
      gt(hbgSessions.expiresAt, new Date()),
      eq(hbgUsers.active, true),
      eq(hbgUsers.role, context.role),
    )).limit(1);
  if (!session) throw new EntitlementError("La sesión no está vigente.", 401, "SESSION_INVALID");
}

export async function createEntitlement(context: HBGAuthContext, input: CreateEntitlementInput): Promise<EntitlementView> {
  const binding = await assertLiveOwner(context);
  if (!UUID_PATTERN.test(input.userId)) throw new EntitlementError("El identificador del usuario no es válido.", 400, "INVALID_USER_ID");
  validateCapability(input.capability);
  const expiresAt = parseExpiry(input.expiresAt);
  if (typeof input.reason !== "string" || input.reason.trim().length < 5 || input.reason.trim().length > 500) {
    throw new EntitlementError("La justificación debe tener entre 5 y 500 caracteres.", 400, "INVALID_REASON");
  }
  const reason = input.reason.trim();
  const createdAt = new Date();

  return db.transaction(async (tx) => {
    const now = new Date();
    const [session] = await tx.select({ tokenHash: hbgSessions.tokenHash })
      .from(hbgSessions)
      .innerJoin(hbgUsers, eq(hbgUsers.id, hbgSessions.userId))
      .where(and(
        eq(hbgSessions.tokenHash, binding.sessionTokenHash),
        eq(hbgSessions.userId, context.user.id),
        gt(hbgSessions.expiresAt, now),
        eq(hbgUsers.active, true),
        eq(hbgUsers.role, "owner"),
      )).limit(1);
    const [development] = await tx.select({ tokenHash: hbgDevelopmentSessions.tokenHash })
      .from(hbgDevelopmentSessions)
      .where(and(
        eq(hbgDevelopmentSessions.tokenHash, binding.developmentSessionTokenHash),
        eq(hbgDevelopmentSessions.userId, context.user.id),
        gt(hbgDevelopmentSessions.expiresAt, now),
        isNull(hbgDevelopmentSessions.endedAt),
      )).limit(1);
    if (!session || !development) throw new EntitlementError("La sesión dejó de estar vigente antes de conceder el derecho.", 401, "SESSION_INVALID");

    const [target] = await tx.select({ id: hbgUsers.id, username: hbgUsers.username })
      .from(hbgUsers)
      .where(and(eq(hbgUsers.id, input.userId), eq(hbgUsers.role, "user"), eq(hbgUsers.active, true)))
      .for("update").limit(1);
    if (!target) throw new EntitlementError("El usuario destino no existe, no está activo o no tiene rol user.", 404, "TARGET_USER_NOT_FOUND");

    const [row] = await tx.insert(hbgEntitlements).values({
      userId: target.id,
      capability: input.capability,
      grantedByUserId: context.user.id,
      reason,
      createdAt,
      expiresAt,
    }).returning();
    if (!row) throw new Error("No se pudo persistir la concesión.");

    await recordAudit({
      actorUserId: context.user.id,
      action: "authority.entitlement.granted",
      resource: "user:" + target.id,
      result: "success",
      metadata: { entitlementId: row.id, capability: row.capability, expiresAt: row.expiresAt.toISOString(), reason },
    }, tx);

    return {
      id: row.id, userId: row.userId, username: target.username,
      capability: row.capability, reason: row.reason,
      grantedByUserId: row.grantedByUserId,
      createdAt: row.createdAt.toISOString(), expiresAt: row.expiresAt.toISOString(), revokedAt: null,
    };
  });
}

export async function revokeEntitlement(context: HBGAuthContext, entitlementId: string): Promise<EntitlementView> {
  const binding = await assertLiveOwner(context);
  if (typeof entitlementId !== "string" || !UUID_PATTERN.test(entitlementId)) {
    throw new EntitlementError("El identificador de concesión no es válido.", 400, "INVALID_ENTITLEMENT_ID");
  }
  return db.transaction(async (tx) => {
    const now = new Date();
    const [session] = await tx.select({ tokenHash: hbgSessions.tokenHash })
      .from(hbgSessions).innerJoin(hbgUsers, eq(hbgUsers.id, hbgSessions.userId))
      .where(and(
        eq(hbgSessions.tokenHash, binding.sessionTokenHash),
        eq(hbgSessions.userId, context.user.id),
        gt(hbgSessions.expiresAt, now),
        eq(hbgUsers.active, true),
        eq(hbgUsers.role, "owner"),
      )).limit(1);
    const [development] = await tx.select({ tokenHash: hbgDevelopmentSessions.tokenHash })
      .from(hbgDevelopmentSessions)
      .where(and(
        eq(hbgDevelopmentSessions.tokenHash, binding.developmentSessionTokenHash),
        eq(hbgDevelopmentSessions.userId, context.user.id),
        gt(hbgDevelopmentSessions.expiresAt, now),
        isNull(hbgDevelopmentSessions.endedAt),
      )).limit(1);
    if (!session || !development) throw new EntitlementError("La sesión dejó de estar vigente antes de revocar el derecho.", 401, "SESSION_INVALID");

    const [row] = await tx.update(hbgEntitlements).set({ revokedAt: now })
      .where(and(eq(hbgEntitlements.id, entitlementId), isNull(hbgEntitlements.revokedAt)))
      .returning();
    if (!row) throw new EntitlementError("La concesión no existe o ya fue revocada.", 404, "ENTITLEMENT_NOT_FOUND");
    const [target] = await tx.select({ username: hbgUsers.username })
      .from(hbgUsers).where(eq(hbgUsers.id, row.userId)).limit(1);

    await recordAudit({
      actorUserId: context.user.id,
      action: "authority.entitlement.revoked",
      resource: "user:" + row.userId,
      result: "success",
      metadata: { entitlementId: row.id, capability: row.capability, wasExpired: row.expiresAt.getTime() <= now.getTime() },
    }, tx);

    return {
      id: row.id, userId: row.userId, username: target?.username ?? "usuario eliminado",
      capability: row.capability, reason: row.reason, grantedByUserId: row.grantedByUserId,
      createdAt: row.createdAt.toISOString(), expiresAt: row.expiresAt.toISOString(), revokedAt: now.toISOString(),
    };
  });
}

export async function listEntitlements(context: HBGAuthContext): Promise<EntitlementView[]> {
  await assertLiveOwner(context);
  const rows = await db.select({
    id: hbgEntitlements.id, userId: hbgEntitlements.userId, username: hbgUsers.username,
    capability: hbgEntitlements.capability, reason: hbgEntitlements.reason,
    grantedByUserId: hbgEntitlements.grantedByUserId, createdAt: hbgEntitlements.createdAt,
    expiresAt: hbgEntitlements.expiresAt, revokedAt: hbgEntitlements.revokedAt,
  }).from(hbgEntitlements)
    .innerJoin(hbgUsers, eq(hbgUsers.id, hbgEntitlements.userId))
    .orderBy(desc(hbgEntitlements.createdAt)).limit(100);
  return rows.map((row) => ({
    id: row.id, userId: row.userId, username: row.username, capability: row.capability,
    reason: row.reason, grantedByUserId: row.grantedByUserId,
    createdAt: row.createdAt.toISOString(), expiresAt: row.expiresAt.toISOString(),
    revokedAt: row.revokedAt?.toISOString() ?? null,
  }));
}

export async function listEligibleEntitlementUsers(context: HBGAuthContext): Promise<Array<{ id: string; username: string }>> {
  await assertLiveOwner(context);
  return db.select({ id: hbgUsers.id, username: hbgUsers.username })
    .from(hbgUsers)
    .where(and(eq(hbgUsers.role, "user"), eq(hbgUsers.active, true)))
    .orderBy(asc(hbgUsers.username))
    .limit(200);
}

export async function listMyEntitlements(context: HBGAuthContext): Promise<Array<{ capability: string; expiresAt: string }>> {
  await assertLiveSession(context);
  const rows = await db.select({
    capability: hbgEntitlements.capability, expiresAt: hbgEntitlements.expiresAt,
  }).from(hbgEntitlements).where(and(
    eq(hbgEntitlements.userId, context.user.id),
    isNull(hbgEntitlements.revokedAt),
    gt(hbgEntitlements.expiresAt, new Date()),
  )).orderBy(desc(hbgEntitlements.expiresAt));
  return rows.map((row) => ({ capability: row.capability, expiresAt: row.expiresAt.toISOString() }));
}

export async function checkEntitlement(context: HBGAuthContext, capability: HBGEntitlementCapability): Promise<{ granted: boolean; expiresAt?: string }> {
  validateCapability(capability);
  await assertLiveSession(context);
  const [grant] = await db.select({ expiresAt: hbgEntitlements.expiresAt })
    .from(hbgEntitlements).where(and(
      eq(hbgEntitlements.userId, context.user.id),
      eq(hbgEntitlements.capability, capability),
      isNull(hbgEntitlements.revokedAt),
      gt(hbgEntitlements.expiresAt, new Date()),
    )).orderBy(desc(hbgEntitlements.expiresAt)).limit(1);
  await recordAudit({
    actorUserId: context.user.id,
    action: "authority.entitlement.checked",
    resource: capability,
    result: grant ? "success" : "denied",
    errorCode: grant ? undefined : "ENTITLEMENT_REQUIRED",
    metadata: { expiresAt: grant?.expiresAt.toISOString() },
  });
  return grant ? { granted: true, expiresAt: grant.expiresAt.toISOString() } : { granted: false };
}
