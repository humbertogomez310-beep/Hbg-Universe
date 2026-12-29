import { Router, type IRouter } from "express";
import { requirePermission } from "../lib/hbgAuth.ts";
import { createMediatorPlan, checkMediatorPlanPermission } from "../lib/mediator.ts";
import { listApplications } from "../lib/registry.ts";
import { getActiveProvider } from "../lib/aiProviders/index.ts";
import {
  coreAIStatus,
  CoreChatError,
  generateCoreReply,
  parseCoreChatMessages,
  parseCoreSongRequest,
  buildCoreSongPrompt,
  SONGWRITER_INSTRUCTIONS,
} from "../lib/coreChat.ts";

const router: IRouter = Router();
const requestsByUser = new Map<string, number[]>();
const MAX_REQUESTS_PER_MINUTE = 20;

function allowRequest(userId: string, now = Date.now()): boolean {
  const recent = (requestsByUser.get(userId) ?? []).filter((timestamp) => timestamp > now - 60_000);
  if (recent.length >= MAX_REQUESTS_PER_MINUTE) {
    requestsByUser.set(userId, recent);
    return false;
  }
  recent.push(now);
  requestsByUser.set(userId, recent);
  if (requestsByUser.size > 1_000) {
    const oldestKey = requestsByUser.keys().next().value;
    if (oldestKey) requestsByUser.delete(oldestKey);
  }
  return true;
}

/**
 * Mediator entry point. It plans from the last user message and delegates only
 * to existing server-side capabilities. HBG Authority remains the execution
 * boundary; this route never accepts client-supplied roles or permissions.
 */
router.post("/core/mediate", requirePermission("core.action.execute"), async (req, res) => {
  const body: unknown = req.body;
  if (
    typeof body !== "object" ||
    body === null ||
    Array.isArray(body) ||
    Object.keys(body).some((key) => key !== "messages")
  ) {
    res.status(400).json({
      success: false,
      error: "La solicitud del Mediador no tiene un formato válido.",
      code: "INVALID_REQUEST",
    });
    return;
  }

  const userId = req.hbgAuth!.user.id;
  if (!allowRequest(userId)) {
    res.status(429).json({
      success: false,
      error: "Alcanzaste el límite temporal de solicitudes con IA.",
      code: "RATE_LIMITED",
    });
    return;
  }

  try {
    const messages = parseCoreChatMessages((body as Record<string, unknown>).messages);
    const latestUserMessage = [...messages].reverse().find((message) => message.role === "user");
    const plan = createMediatorPlan(latestUserMessage?.content);
    if (plan.decision !== "proposed") {
      res.json({ success: true, plan, executed: false });
      return;
    }

    const permissionCheck = checkMediatorPlanPermission(plan, req.hbgAuth!.permissions);
    if (!permissionCheck.allowed) {
      res.status(403).json({
        success: false,
        plan,
        executed: false,
        error: permissionCheck.reason,
        code: "MEDIATOR_PERMISSION_DENIED",
      });
      return;
    }

    if (plan.operation === "core.chat") {
      const reply = await generateCoreReply(messages);
      res.json({ success: true, plan, executed: true, ...reply, provider: getActiveProvider().name });
      return;
    }

    if (plan.operation === "instinto.songwriter") {
      const reply = await generateCoreReply(messages, {
        additionalInstructions: SONGWRITER_INSTRUCTIONS,
        maxOutputTokens: 2_400,
      });
      res.json({ success: true, plan, executed: true, ...reply, provider: "openai", task: "songwriter" });
      return;
    }

    if (plan.operation === "registry.read") {
      // This read is gated by the explicit registry permission above.
      const applications = await listApplications();
      res.json({ success: true, plan, executed: true, applications });
      return;
    }

    res.status(400).json({
      success: false,
      plan,
      executed: false,
      error: "La operación propuesta no tiene un ejecutor conectado.",
      code: "MEDIATOR_OPERATION_UNAVAILABLE",
    });
  } catch (error) {
    if (error instanceof CoreChatError) {
      res.status(error.status).json({ success: false, error: error.message, code: error.code });
      return;
    }
    req.log.error({ err: error }, "HBG Mediator dispatch failed");
    res.status(502).json({
      success: false,
      error: "El Mediador no pudo completar la operación propuesta.",
      code: "MEDIATOR_EXECUTION_ERROR",
    });
  }
});

router.get("/core/status", requirePermission("core.action.execute"), (_req, res) => {
  res.json({ success: true, ...coreAIStatus() });
});

router.post("/core/songwriter", requirePermission("core.action.execute"), async (req, res) => {
  const body: unknown = req.body;
  const userId = req.hbgAuth!.user.id;
  if (!allowRequest(userId)) {
    res.status(429).json({
      success: false,
      error: "Alcanzaste el límite temporal de generación con IA.",
      code: "RATE_LIMITED",
    });
    return;
  }

  try {
    const request = parseCoreSongRequest(body);
    const reply = await generateCoreReply(
      [{ role: "user", content: buildCoreSongPrompt(request) }],
      { additionalInstructions: SONGWRITER_INSTRUCTIONS, maxOutputTokens: 2_400 },
    );
    res.json({ success: true, ...reply, provider: getActiveProvider().name, task: "songwriter" });
  } catch (error) {
    if (error instanceof CoreChatError) {
      res.status(error.status).json({ success: false, error: error.message, code: error.code });
      return;
    }
    req.log.error({ err: error }, "INSTINTO songwriter generation failed");
    res.status(502).json({
      success: false,
      error: "No se pudo generar la canción.",
      code: "SONGWRITER_PROVIDER_ERROR",
    });
  }
});

router.post("/core/chat", requirePermission("core.action.execute"), async (req, res) => {
  const body: unknown = req.body;
  if (
    typeof body !== "object" ||
    body === null ||
    Array.isArray(body) ||
    Object.keys(body).some((key) => key !== "messages")
  ) {
    res.status(400).json({
      success: false,
      error: "La solicitud de conversación no tiene un formato válido.",
      code: "INVALID_REQUEST",
    });
    return;
  }

  const userId = req.hbgAuth!.user.id;
  if (!allowRequest(userId)) {
    res.status(429).json({
      success: false,
      error: "Alcanzaste el límite temporal de conversaciones con IA.",
      code: "RATE_LIMITED",
    });
    return;
  }

  try {
    const messages = parseCoreChatMessages((body as Record<string, unknown>).messages);
    const reply = await generateCoreReply(messages);
    res.json({ success: true, ...reply, provider: getActiveProvider().name });
  } catch (error) {
    if (error instanceof CoreChatError) {
      res.status(error.status).json({
        success: false,
        error: error.message,
        code: error.code,
      });
      return;
    }
    req.log.error({ err: error }, "HBG Core remote chat failed");
    res.status(502).json({
      success: false,
      error: "No se pudo completar la conversación con IA.",
      code: "AI_PROVIDER_ERROR",
    });
  }
});

export default router;
