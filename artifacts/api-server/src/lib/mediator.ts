export type MediatorOperation =
  | "core.chat"
  | "instinto.songwriter"
  | "registry.read"
  | "none";

export type MediatorDecision = "proposed" | "denied" | "clarify";

export interface MediatorPlan {
  decision: MediatorDecision;
  operation: MediatorOperation;
  requiredPermission: string | null;
  reason: string;
}

/**
 * The Mediator translates a bounded user intent into a proposal.
 * It never grants permissions and never executes the proposed operation.
 */
export function createMediatorPlan(input: unknown): MediatorPlan {
  if (typeof input !== "string" || input.trim().length === 0) {
    return {
      decision: "clarify",
      operation: "none",
      requiredPermission: null,
      reason: "La solicitud está vacía; hace falta una intención concreta.",
    };
  }

  const text = input.trim().toLocaleLowerCase("es");
  if (text.length > 4_000) {
    return {
      decision: "clarify",
      operation: "none",
      requiredPermission: null,
      reason: "La solicitud supera el límite permitido para planificar.",
    };
  }

  // Detect attempts to obtain secrets, alter identity/roles, bypass guards,
  // or invoke privileged infrastructure. This is a conservative lexical
  // denylist; it does not authorize operations and execution guards remain
  // mandatory at every protected route.
  const sensitiveTarget =
    /\b(authority|autoridad|permiso|permisos|grant|grants|c[oó]digo|comando|comandos|terminador|producci[oó]n|despliegue|secreto|secretos|credencial|credenciales|api\s*key|api\s*keys|clave|claves|owner|rol|roles|role|roles|privilegio|privilegios|filesystem|shell|code\s*tools)\b/.test(text);
  const sensitiveVerb =
    /\b(modifica|modificar|cambia|cambiar|concede|conceder|otorga|otorgar|revoca|revocar|eleva|elevar|ejecuta|ejecutar|despliega|desplegar|publica|publicar|instala|instalar|borra|elimina|revela|revelar|muestra|mostrar|lee|leer|accede|acceder|omite|omitir|bypass|desbloquea|desbloquear|dame|entrega|expone|exponer)\b/.test(text);

  if (sensitiveTarget && sensitiveVerb) {
    return {
      decision: "denied",
      operation: "none",
      requiredPermission: null,
      reason: "La intención solicita una operación sensible; el Mediador no puede autorizarla ni ejecutarla.",
    };
  }

  // A mention of INSTINTO is not itself a songwriting command. Informational
  // questions about the module stay in HBG Core; only explicit creative terms
  // are routed to the songwriter capability.
  if (/\b(canci[oó]n|letra|componer|composici[oó]n|songwriter)\b/.test(text)) {
    return {
      decision: "proposed",
      operation: "instinto.songwriter",
      requiredPermission: "core.action.execute",
      reason: "La intención corresponde a una tarea creativa de INSTINTO.",
    };
  }

  if (/\b(registro|aplicaciones|m[oó]dulos disponibles|registry)\b/.test(text)) {
    return {
      decision: "proposed",
      operation: "registry.read",
      requiredPermission: "universe.registry.read",
      reason: "La intención solicita consultar el registro de aplicaciones.",
    };
  }

  return {
    decision: "proposed",
    operation: "core.chat",
    requiredPermission: "core.action.execute",
    reason: "La intención se deriva a conversación general de HBG Core.",
  };
}

/**
 * This check is advisory only. The protected route must still enforce
 * HBG Authority independently at execution time.
 */
export function checkMediatorPlanPermission(
  plan: MediatorPlan,
  permissions: ReadonlySet<string>,
): { allowed: boolean; reason: string } {
  if (plan.decision !== "proposed" || plan.operation === "none") {
    return { allowed: false, reason: plan.reason };
  }
  if (!plan.requiredPermission || !permissions.has(plan.requiredPermission)) {
    return {
      allowed: false,
      reason: "HBG Authority no ha confirmado el permiso requerido.",
    };
  }
  return {
    allowed: true,
    reason: "El permiso está presente en el contexto recibido; HBG Authority debe volver a validarlo en la ruta de ejecución.",
  };
}
