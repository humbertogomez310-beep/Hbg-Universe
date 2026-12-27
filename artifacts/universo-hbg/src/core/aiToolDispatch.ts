import { hbgCore } from "./hbgCore.ts";
import { isHBGActionName, type HBGActionName, type HBGActionResult } from "./types.ts";

export interface AIModelToolCall {
  id?: unknown;
  function?: {
    name?: unknown;
    arguments?: unknown;
  };
}

export interface AIToolExecutionResult {
  success: boolean;
  action?: HBGActionName;
  code?: string;
  response: string;
}

export interface AIToolDispatchOptions {
  confirm?: (message: string) => boolean;
  router?: Pick<typeof hbgCore, "getCapabilities" | "dispatchAction">;
}

const CONFIRMATION_ACTIONS = new Set<HBGActionName>([
  "music.favorite",
  "instinto.createLyricDraft",
  "instinto.createSong",
]);

const MOOD_MODES = new Set([
  "party", "focus", "creative", "chill", "nostalgia", "sad",
  "happy", "romantic", "dance", "sing", "ambient", "normal",
]);
// Terminador IA is OWNER-only infrastructure and must never be opened by public AI navigation.
const MODULE_IDS = new Set(["universo", "instinto", "vibra"]);

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function boundedString(value: unknown, maxLength: number): value is string {
  return typeof value === "string" && value.trim().length > 0 && value.length <= maxLength;
}

function validBoolean(value: unknown): value is boolean {
  return typeof value === "boolean";
}

function validIndex(value: unknown): value is number {
  return Number.isInteger(value) && typeof value === "number" && value >= 1;
}
function validZeroIndex(value: unknown): value is number {
  return Number.isInteger(value) && typeof value === "number" && value >= 0;
}

function validatePayload(action: HBGActionName, payload: Record<string, unknown>): string | null {
  const hasOnly = (allowed: string[]) => Object.keys(payload).every((key) => allowed.includes(key));
  const noArgs = ["music.play", "music.pause", "music.next", "music.previous", "instinto.generateHook"];
  if (noArgs.includes(action)) return Object.keys(payload).length === 0 ? null : "Esta acción no admite parámetros.";

  switch (action) {
    case "music.shuffle":
    case "music.autoDj":
    case "music.party":
      return hasOnly(["enabled"]) && validBoolean(payload.enabled) ? null : "Se requiere enabled booleano.";
    case "music.repeat":
      return hasOnly(["mode"]) && ["off", "all", "one"].includes(String(payload.mode)) ? null : "mode debe ser off, all u one.";
    case "music.mood":
      return hasOnly(["mode"]) && MOOD_MODES.has(String(payload.mode)) ? null : "El ambiente musical no es válido.";
    case "music.direct":
      return hasOnly(["text", "goal"]) &&
        (boundedString(payload.text, 240) || boundedString(payload.goal, 240))
        ? null
        : "Se requiere text o goal de hasta 240 caracteres.";
    case "music.search":
      return hasOnly(["query"]) && boundedString(payload.query, 180) ? null : "Se requiere query de hasta 180 caracteres.";
    case "music.playTrack":
      return hasOnly(["id", "index"]) &&
        ((boundedString(payload.id, 180) && payload.index === undefined) ||
          (validIndex(payload.index) && payload.id === undefined))
        ? null
        : "Se requiere un id de pista o un índice positivo de resultados.";
    case "music.volume":
      return hasOnly(["volume"]) &&
        (payload.volume === undefined || (typeof payload.volume === "number" && Number.isFinite(payload.volume) && payload.volume >= 0 && payload.volume <= 100))
        ? null
        : "volume debe estar entre 0 y 100.";
    case "music.favorite":
      return hasOnly(["id", "mode"]) &&
        (payload.id === undefined || boundedString(payload.id, 180)) &&
        (payload.mode === undefined || ["add", "remove", "toggle"].includes(String(payload.mode)))
        ? null
        : "Los parámetros de favorito no son válidos.";
    case "music.playlist": {
      if (!hasOnly(["mode", "name", "query", "id", "index"]) ||
          !["play", "create", "add", "remove", "move"].includes(String(payload.mode))) {
        return "La operación de playlist no es válida.";
      }
      const mode = String(payload.mode);
      if (mode === "create" && (!boundedString(payload.name, 100) ||
          (payload.query !== undefined && !boundedString(payload.query, 180)))) {
        return "Crear una playlist requiere name válido y query opcional.";
      }
      if (mode === "play" && !boundedString(payload.name, 100)) return "Reproducir una playlist requiere name.";
      if (["add", "remove", "move"].includes(mode) &&
          (!boundedString(payload.name, 100) || !boundedString(payload.id, 180))) {
        return "La operación requiere name e id de pista.";
      }
      if (mode === "move" && !validZeroIndex(payload.index)) return "move requiere index entero desde cero.";
      return null;
    }
    case "universe.navigate":
      return hasOnly(["module"]) && MODULE_IDS.has(String(payload.module)) ? null : "El módulo destino no es válido.";
    case "instinto.generateIdea":
      return hasOnly(["context"]) && (payload.context === undefined || boundedString(payload.context, 240))
        ? null
        : "context debe tener hasta 240 caracteres.";
    case "instinto.createLyricDraft":
      return hasOnly(["title"]) && boundedString(payload.title, 80) ? null : "createLyricDraft requiere title.";
    case "instinto.createSong":
      return hasOnly(["title", "concept"]) &&
        (payload.title === undefined || boundedString(payload.title, 100)) &&
        (payload.concept === undefined || boundedString(payload.concept, 1200))
        ? null
        : "Los parámetros de createSong no son válidos.";
    default:
      return "La acción no tiene una política de parámetros aprobada.";
  }
}

function requiresConfirmation(action: HBGActionName, payload: Record<string, unknown>): boolean {
  return CONFIRMATION_ACTIONS.has(action) ||
    (action === "music.playlist" && payload.mode !== "play");
}

function actionLabel(action: HBGActionName): string {
  const labels: Partial<Record<HBGActionName, string>> = {
    "music.favorite": "modificar favoritos",
    "music.playlist": "modificar una playlist",
    "instinto.createLyricDraft": "guardar un borrador de letra",
    "instinto.createSong": "crear una canción",
    "music.autoDj": "cambiar Auto DJ",
    "music.party": "cambiar Fiesta PRO",
    "music.volume": "cambiar el volumen",
    "music.direct": "cambiar la dirección musical",
    "music.mood": "cambiar el ambiente musical",
  };
  return labels[action] ?? action;
}

function confirmationMessage(action: HBGActionName, payload: Record<string, unknown>): string {
  const details = Object.entries(payload)
    .map(([key, value]) => `${key}: ${typeof value === "string" ? value.slice(0, 180) : String(value)}`)
    .join("\n");
  return `HBG CORE solicita ${actionLabel(action)}.\n${details || "Sin parámetros adicionales."}\n\n¿Confirmas esta acción?`;
}

function formatSuccess(action: HBGActionName, data: unknown): string {
  const result = isPlainObject(data) ? data : {};
  if (action === "music.autoDj") return result.enabled === true ? "Auto DJ está activado." : "Auto DJ está desactivado.";
  if (action === "music.party") return result.enabled === true ? "Fiesta PRO está activada." : "Fiesta PRO está desactivada.";
  if (action === "music.volume" && typeof result.volume === "number") return `Volumen de VIBRA: ${result.volume}%.`;
  if (action === "music.search" && Array.isArray(result.results)) return `Encontré ${result.results.length} coincidencias en la biblioteca local de VIBRA.`;
  if (action === "music.playTrack" && isPlainObject(result.track)) {
    const title = typeof result.track.title === "string" ? result.track.title : "La pista seleccionada";
    const artist = typeof result.track.artist === "string" ? ` — ${result.track.artist}` : "";
    return `Reproducción iniciada: ${title}${artist}.`;
  }
  if (action === "music.direct") return "La dirección musical de Auto DJ se actualizó.";
  if (action === "music.mood") return "El ambiente musical se actualizó.";
  if (action === "music.favorite") return "La acción de favoritos se completó.";
  if (action === "music.playlist") return "La operación de playlist se completó.";
  if (action.startsWith("instinto.")) return "INSTINTO completó la acción creativa solicitada.";
  if (action === "universe.navigate") return "Navegación del Universo HBG completada.";
  return `HBG CORE completó: ${actionLabel(action)}.`;
}

export function executeAIModelToolCall(
  call: AIModelToolCall,
  options: AIToolDispatchOptions = {},
): Promise<AIToolExecutionResult> {
  return executeAIModelToolCallInternal(call, options);
}

async function executeAIModelToolCallInternal(
  call: AIModelToolCall,
  options: AIToolDispatchOptions,
): Promise<AIToolExecutionResult> {
  const name = call?.function?.name;
  if (!isHBGActionName(name)) {
    return { success: false, code: "AI_TOOL_UNKNOWN_ACTION", response: "La IA solicitó una acción desconocida. No se ejecutó nada." };
  }

  let payload: Record<string, unknown>;
  const rawArguments = call.function?.arguments;
  try {
    const parsed = typeof rawArguments === "string"
      ? JSON.parse(rawArguments || "{}")
      : rawArguments ?? {};
    if (!isPlainObject(parsed)) throw new Error("Los argumentos deben ser un objeto JSON.");
    payload = parsed;
  } catch {
    return { success: false, action: name, code: "AI_TOOL_INVALID_ARGUMENTS", response: "La IA produjo argumentos inválidos. No se ejecutó nada." };
  }

  const router = options.router ?? hbgCore;
  const capability = router.getCapabilities().find((item) => item.action === name);
  if (!capability || capability.enabled !== true) {
    return { success: false, action: name, code: "AI_TOOL_CAPABILITY_DISABLED", response: "Esta capacidad HBG no está habilitada." };
  }
  if (capability.requiredPermission || capability.requiresUserAuth) {
    return { success: false, action: name, code: "AI_TOOL_PERMISSION_REQUIRED", response: "Esta acción requiere permisos o autenticación adicionales. No se ejecutó." };
  }

  const payloadError = validatePayload(name, payload);
  if (payloadError) {
    return { success: false, action: name, code: "AI_TOOL_INVALID_PAYLOAD", response: payloadError };
  }

  if (requiresConfirmation(name, payload)) {
    const confirm = options.confirm;
    if (typeof confirm !== "function" || !confirm(confirmationMessage(name, payload))) {
      return { success: false, action: name, code: "AI_TOOL_CONFIRMATION_DENIED", response: "Acción cancelada: no se confirmó." };
    }
  }

  let result: HBGActionResult;
  try {
    result = await router.dispatchAction(name, payload, { timeoutMs: 15_000, executionTimeoutMs: 30_000 });
  } catch {
    return { success: false, action: name, code: "AI_TOOL_DISPATCH_FAILED", response: "HBG CORE no pudo completar la acción. No se confirmó su ejecución." };
  }
  if (!result.success) {
    return {
      success: false,
      action: name,
      code: result.code ?? "AI_TOOL_ACTION_FAILED",
      response: result.error ?? "La aplicación no confirmó que la acción se completara.",
    };
  }
  return { success: true, action: name, response: formatSuccess(name, result.data) };
}
