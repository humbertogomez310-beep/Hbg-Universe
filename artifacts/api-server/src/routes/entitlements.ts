import { Router, type IRouter, type Request, type Response } from "express";
import { requireAuth, requireDevelopmentPermission } from "../lib/hbgAuth";
import {
  checkEntitlement, createEntitlement, EntitlementError, listEntitlements,
  listMyEntitlements, revokeEntitlement, VIBRA_PARTY_MODE_PRO,
} from "../lib/entitlements";

const router: IRouter = Router();
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function handleError(error: unknown, req: Request, res: Response): void {
  if (error instanceof EntitlementError) {
    res.status(error.status).json({ success: false, error: error.message, code: error.code });
    return;
  }
  req.log.error({ err: error }, "HBG entitlement operation failed");
  res.status(503).json({ success: false, error: "HBG Authority no pudo completar la operación.", code: "AUTHORITY_UNAVAILABLE" });
}

router.get("/authority/entitlements/me", requireAuth, async (req, res) => {
  try {
    const entitlements = await listMyEntitlements(req.hbgAuth!);
    res.setHeader("Cache-Control", "no-store");
    res.json({ success: true, entitlements });
  } catch (error) { handleError(error, req, res); }
});

router.get("/authority/entitlements", requireDevelopmentPermission("terminador.manage"), async (req, res) => {
  try {
    const entitlements = await listEntitlements(req.hbgAuth!);
    res.setHeader("Cache-Control", "no-store");
    res.json({ success: true, entitlements });
  } catch (error) { handleError(error, req, res); }
});

router.post("/authority/entitlements", requireDevelopmentPermission("terminador.manage"), async (req, res) => {
  const body = req.body;
  if (!isRecord(body)) {
    res.status(400).json({ success: false, error: "El cuerpo debe ser un objeto.", code: "INVALID_REQUEST_BODY" });
    return;
  }
  const allowed = new Set(["userId", "capability", "reason", "expiresAt"]);
  const unexpected = Object.keys(body).find((key) => !allowed.has(key));
  if (unexpected) {
    res.status(400).json({ success: false, error: "Campo no permitido: " + unexpected, code: "UNEXPECTED_FIELD" });
    return;
  }
  if (typeof body.userId !== "string" || typeof body.capability !== "string" ||
      typeof body.reason !== "string" || typeof body.expiresAt !== "string") {
    res.status(400).json({ success: false, error: "userId, capability, reason y expiresAt son obligatorios.", code: "INVALID_ENTITLEMENT_INPUT" });
    return;
  }
  try {
    const entitlement = await createEntitlement(req.hbgAuth!, {
      userId: body.userId,
      capability: body.capability as typeof VIBRA_PARTY_MODE_PRO,
      reason: body.reason,
      expiresAt: body.expiresAt,
    });
    res.status(201).json({ success: true, entitlement });
  } catch (error) { handleError(error, req, res); }
});

router.delete("/authority/entitlements/:id", requireDevelopmentPermission("terminador.manage"), async (req, res) => {
  try {
    const entitlement = await revokeEntitlement(req.hbgAuth!, String(req.params.id ?? ""));
    res.json({ success: true, entitlement });
  } catch (error) { handleError(error, req, res); }
});

router.post("/vibra/party-mode/authorize", requireAuth, async (req, res) => {
  try {
    const result = await checkEntitlement(req.hbgAuth!, VIBRA_PARTY_MODE_PRO);
    if (!result.granted) {
      res.status(403).json({
        success: false,
        error: "HBG Authority no ha concedido vibra.party_mode.pro a esta identidad.",
        code: "ENTITLEMENT_REQUIRED",
        capability: VIBRA_PARTY_MODE_PRO,
      });
      return;
    }
    res.setHeader("Cache-Control", "no-store");
    res.json({ success: true, capability: VIBRA_PARTY_MODE_PRO, expiresAt: result.expiresAt });
  } catch (error) { handleError(error, req, res); }
});

export default router;
