/**
 * Whether this PWA build is allowed to call the remote HBG API.
 *
 * Remote API access is opt-in. Static Local-first builds stay offline unless
 * VITE_HBG_API_ENABLED=true is explicitly configured at build time.
 */
export function remoteApiEnabled(
  configuredValue: string | undefined = import.meta.env?.VITE_HBG_API_ENABLED,
): boolean {
  return configuredValue === "true";
}

/** Remote device sync requires both the API and the dedicated feature flag. */
export function deviceSyncBuildEnabled(
  apiValue: string | undefined = import.meta.env?.VITE_HBG_API_ENABLED,
  syncValue: string | undefined = import.meta.env?.VITE_HBG_DEVICE_SYNC_ENABLED,
): boolean {
  return apiValue === "true" && syncValue === "true";
}

/**
 * Resolve an API path against the optional server origin.
 * VITE_HBG_API_URL is the preferred deployment setting; the previous
 * VITE_HBG_API_BASE_URL name remains supported for existing deployments.
 */
export function hbgApiUrl(
  path: string,
  configuredBaseUrl: string | undefined =
    import.meta.env?.VITE_HBG_API_URL ?? import.meta.env?.VITE_HBG_API_BASE_URL,
): string {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  if (!configuredBaseUrl?.trim()) return normalizedPath;

  let base: URL;
  try {
    base = new URL(configuredBaseUrl.trim());
  } catch {
    throw new Error("VITE_HBG_API_URL no contiene una URL válida.");
  }
  if (
    (base.protocol !== "https:" && base.protocol !== "http:") ||
    base.username ||
    base.password
  ) {
    throw new Error("La URL de HBG API debe usar HTTP(S) y no incluir credenciales.");
  }
  return new URL(normalizedPath, base.origin).toString();
}
