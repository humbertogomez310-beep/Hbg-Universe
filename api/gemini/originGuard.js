/**
 * Strict allowlist for browser origins plus verified same-origin requests.
 * Same-origin GET fetches commonly omit the Origin header; in that case only
 * the exact Host + forwarded protocol from HBG_ALLOWED_ORIGINS is accepted.
 */
function allowedOrigins() {
  return (process.env.HBG_ALLOWED_ORIGINS || "")
    .split(",")
    .map((value) => value.trim().replace(/\/$/, ""))
    .filter(Boolean);
}

function isAllowedOrigin(req, res, methods) {
  const allowlist = allowedOrigins();
  const origin = req.headers.origin;
  const requestHost = req.headers.host;
  const forwardedProto = String(req.headers["x-forwarded-proto"] || "https")
    .split(",")[0]
    .trim()
    .toLowerCase();

  const normalizedOrigin = typeof origin === "string" ? origin.replace(/\/$/, "") : "";
  const originAllowed = normalizedOrigin && allowlist.includes(normalizedOrigin);
  const sameOriginAllowed = !normalizedOrigin &&
    typeof requestHost === "string" &&
    allowlist.some((allowed) => {
      try {
        const parsed = new URL(allowed);
        return parsed.host.toLowerCase() === requestHost.toLowerCase() &&
          parsed.protocol === `${forwardedProto}:`;
      } catch {
        return false;
      }
    });

  if (!originAllowed && !sameOriginAllowed) return false;

  res.setHeader("Vary", "Origin");
  if (normalizedOrigin) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Access-Control-Allow-Credentials", "true");
  }
  res.setHeader("Access-Control-Allow-Methods", methods);
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  if (methods.includes("POST")) res.setHeader("Access-Control-Max-Age", "600");
  return true;
}

module.exports = { isAllowedOrigin };
