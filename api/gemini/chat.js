const DEFAULT_MODEL = process.env.GEMINI_MODEL || "gemini-helium";
const GEMINI_URL = "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions";
const WINDOW_MS = 60_000;
const MAX_REQUESTS_PER_WINDOW = 20;
const MAX_MESSAGES = 12;
const MAX_MESSAGE_CHARS = 4_000;
const MAX_TOTAL_CHARS = 16_000;

// Best-effort per-instance protection. Vercel instances are ephemeral; this is
// not a substitute for platform-level rate limiting.
const requestWindows = new Map();

function allowedOrigins() {
  return new Set(
    (process.env.HBG_ALLOWED_ORIGINS || "")
      .split(",")
      .map((value) => value.trim().replace(/\/$/, ""))
      .filter(Boolean),
  );
}

function applyCors(req, res) {
  const origin = req.headers.origin;
  const allowed = allowedOrigins();
  if (typeof origin !== "string" || !allowed.has(origin.replace(/\/$/, ""))) {
    return false;
  }
  res.setHeader("Vary", "Origin");
  res.setHeader("Access-Control-Allow-Origin", origin);
  res.setHeader("Access-Control-Allow-Credentials", "true");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  res.setHeader("Access-Control-Max-Age", "600");
  return true;
}

function rateLimited(req) {
  const forwarded = req.headers["x-forwarded-for"];
  const ip = typeof forwarded === "string" ? forwarded.split(",")[0].trim() : "unknown";
  const now = Date.now();
  const window = requestWindows.get(ip);
  if (!window || now - window.startedAt >= WINDOW_MS) {
    requestWindows.set(ip, { startedAt: now, count: 1 });
    return false;
  }
  window.count += 1;
  return window.count > MAX_REQUESTS_PER_WINDOW;
}

function validateMessages(value) {
  if (!Array.isArray(value) || value.length < 1 || value.length > MAX_MESSAGES) {
    return { error: "messages debe contener entre 1 y 12 mensajes." };
  }
  let total = 0;
  const messages = [];
  for (const item of value) {
    if (
      !item ||
      typeof item !== "object" ||
      Array.isArray(item) ||
      !["user", "assistant"].includes(item.role) ||
      typeof item.content !== "string" ||
      !item.content.trim() ||
      item.content.length > MAX_MESSAGE_CHARS
    ) {
      return { error: "Cada mensaje debe tener role user/assistant y content de hasta 4000 caracteres." };
    }
    total += item.content.length;
    messages.push({ role: item.role, content: item.content.trim() });
  }
  if (total > MAX_TOTAL_CHARS) return { error: "La conversación supera el límite de 16000 caracteres." };
  if (messages[messages.length - 1].role !== "user") {
    return { error: "El último mensaje debe ser del usuario." };
  }
  return { messages };
}

function sendError(res, status, error) {
  return res.status(status).json({ success: false, error });
}

module.exports = async function handler(req, res) {
  if (!applyCors(req, res)) return sendError(res, 403, "Origen no autorizado.");
  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST, OPTIONS");
    return sendError(res, 405, "Método no permitido.");
  }
  if (rateLimited(req)) {
    res.setHeader("Retry-After", "60");
    return sendError(res, 429, "Se alcanzó el límite temporal de solicitudes. Inténtalo más tarde.");
  }
  if (!process.env.GEMINI_API_KEY) {
    return sendError(res, 503, "Gemini no está configurado en el servidor.");
  }

  const rawBody = typeof req.body === "string" ? req.body : JSON.stringify(req.body ?? {});
  if (rawBody.length > 20_000) return sendError(res, 413, "La solicitud es demasiado grande.");
  let body;
  try {
    body = typeof req.body === "string" ? JSON.parse(req.body) : req.body;
  } catch {
    return sendError(res, 400, "El cuerpo JSON no es válido.");
  }
  const validated = validateMessages(body?.messages);
  if (validated.error) return sendError(res, 400, validated.error);

  let upstream;
  try {
    upstream = await fetch(GEMINI_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.GEMINI_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: DEFAULT_MODEL,
        messages: [
          {
            role: "system",
            content: [
              "Eres HBG CORE, el asistente conversacional de Universo HBG.",
              "Responde en español con claridad y criterio.",
              "Puedes explicar, analizar y orientar; no afirmes haber ejecutado acciones.",
              "No puedes cambiar código, permisos, datos ni configuración.",
              "HBG Authority y los módulos autorizados son los únicos que validan y ejecutan operaciones protegidas.",
              "No solicites ni reveles claves API, contraseñas ni secretos.",
            ].join(" "),
          },
          ...validated.messages,
        ],
        max_tokens: 900,
      }),
      signal: AbortSignal.timeout(25_000),
    });
  } catch (error) {
    const timedOut = error?.name === "TimeoutError" || error?.name === "AbortError";
    return sendError(res, timedOut ? 504 : 502, timedOut
      ? "Gemini tardó demasiado en responder. Inténtalo de nuevo."
      : "No se pudo conectar con Gemini.");
  }

  if (upstream.status === 429) {
    res.setHeader("Retry-After", upstream.headers.get("retry-after") || "60");
    return sendError(res, 429, "Gemini alcanzó su límite temporal de solicitudes o cuota. Inténtalo más tarde.");
  }
  if (upstream.status === 401 || upstream.status === 403) {
    return sendError(res, 503, "La clave de Gemini no es válida o el proyecto no tiene acceso al modelo.");
  }
  if (!upstream.ok) return sendError(res, 502, "Gemini no pudo completar la respuesta.");

  const payload = await upstream.json().catch(() => null);
  const text = payload?.choices?.[0]?.message?.content;
  if (typeof text !== "string" || !text.trim()) {
    return sendError(res, 502, "Gemini devolvió una respuesta vacía o no válida.");
  }
  return res.status(200).json({ success: true, text: text.trim(), model: DEFAULT_MODEL });
};
