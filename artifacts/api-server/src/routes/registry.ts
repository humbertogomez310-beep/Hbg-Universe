import { Router, type IRouter } from "express";
import { listApplications } from "../lib/registry";
import { requirePermission } from "../lib/hbgAuth";

const router: IRouter = Router();
const RESTRICTED_CAPABILITIES = new Set([
  "code-tools",
  "development-sessions",
]);
const PRIVATE_APPLICATION_IDS = new Set(["hbg-auth", "terminador"]);

export function isPublicRegistryApplication(application: {
  id: string;
  capabilities: unknown;
}): boolean {
  if (PRIVATE_APPLICATION_IDS.has(application.id)) return false;
  const capabilities = Array.isArray(application.capabilities)
    ? application.capabilities
    : [];
  return !capabilities.some((capability) =>
    typeof capability === "string" && RESTRICTED_CAPABILITIES.has(capability)
  );
}

async function getRegistryView() {
  const applications = await listApplications();
  return applications.map((application) => {
    const capabilities = Array.isArray(application.capabilities)
      ? application.capabilities
      : [];
    return {
      ...application,
      activeCapabilities: capabilities.filter(
        (capability) => !RESTRICTED_CAPABILITIES.has(capability),
      ),
      restrictedCapabilities: capabilities.filter((capability) =>
        RESTRICTED_CAPABILITIES.has(capability),
      ),
    };
  });
}

router.get("/registry", async (req, res) => {
  try {
    const applications = (await getRegistryView()).filter(
      (application) => isPublicRegistryApplication(application),
    );
    res.json({ success: true, applications });
  } catch (error) {
    req.log.error({ err: error }, "Application registry read failed");
    res.status(503).json({ success: false, error: "Registro no disponible." });
  }
});

router.get(
  "/registry/private",
  requirePermission("universe.registry.read"),
  async (req, res) => {
    const applications = await getRegistryView();
    res.json({ success: true, applications });
  },
);

export default router;