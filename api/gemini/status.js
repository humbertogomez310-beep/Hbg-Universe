const DEFAULT_MODEL = process.env.GEMINI_MODEL || "gemini-helium";
const { isAllowedOrigin } = require("./originGuard");

module.exports = function handler(req, res) {
  if (!isAllowedOrigin(req, res, "GET, OPTIONS")) {
    return res.status(403).json({ success: false, available: false, error: "Origen no autorizado." });
  }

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
