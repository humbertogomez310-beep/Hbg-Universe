const DEFAULT_MODEL = process.env.GEMINI_MODEL || "gemini-helium";

module.exports = function handler(req, res) {
  const origin = req.headers.origin;
  const allowed = new Set(
    (process.env.HBG_ALLOWED_ORIGINS || "")
      .split(",")
      .map((value) => value.trim().replace(/\/$/, ""))
      .filter(Boolean),
  );
  if (typeof origin !== "string" || !allowed.has(origin.replace(/\/$/, ""))) {
    return res.status(403).json({ success: false, available: false, error: "Origen no autorizado." });
  }
  res.setHeader("Vary", "Origin");
  res.setHeader("Access-Control-Allow-Origin", origin);
  res.setHeader("Access-Control-Allow-Credentials", "true");
  res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET, OPTIONS");
    return res.status(405).json({ success: false, error: "Método no permitido." });
  }
  return res.status(200).json({
    success: true,
    available: Boolean(process.env.GEMINI_API_KEY),
    provider: "gemini",
    model: DEFAULT_MODEL,
  });
};
